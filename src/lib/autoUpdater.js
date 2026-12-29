import { App as CapacitorApp } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const OTA_BASE_URL = 'https://nexusbusiness-ofc.github.io/Horta-Viva/ota';
const OTA_VERSION_URL = `${OTA_BASE_URL}/version.json`;
const OTA_MANIFEST_URL = `${OTA_BASE_URL}/manifest.json`;
const PLACEHOLDER_ZIP_URL = `${OTA_BASE_URL}/bundle-placeholder.zip`;

const CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutos
const STORAGE_KEY_LAST_CHECK = 'hortaviva_ota_last_check';
const STORAGE_KEY_APPLIED_VERSION = 'hortaviva_ota_applied_version';
const STORAGE_KEY_PENDING_BUNDLE = 'hortaviva_ota_pending_bundle';

const listeners = new Set();

let initialized = false;
let checking = false;
let pendingBundle = null; // { id, version }
let intervalId = null;
let appStateHandle = null;

let state = {
  platform: 'web',
  status: 'idle', // idle | checking | up_to_date | downloading | ready | error
  currentVersion: null,
  availableVersion: null,
  lastCheckedAt: readStorage(STORAGE_KEY_LAST_CHECK),
  error: null,
};

function readStorage(key) {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof window === 'undefined') return;
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, String(value));
  } catch {}
}

function isNativePlatform() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.Capacitor?.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
    );
  } catch {
    return false;
  }
}

function emitState(patch = {}) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {}
  });
}

export function getAutoUpdaterState() {
  return state;
}

export function subscribeAutoUpdater(listener) {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

async function readLocalBuildMeta() {
  try {
    const res = await fetch(`./ota-build-meta.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function getCurrentNativeVersion() {
  try {
    const current = await CapacitorUpdater.current();
    const bundleVersion = current?.bundle?.version;
    if (bundleVersion && current?.bundle?.id !== 'builtin') {
      return bundleVersion;
    }
  } catch {}

  const localMeta = await readLocalBuildMeta();
  if (localMeta?.version) return localMeta.version;

  return readStorage(STORAGE_KEY_APPLIED_VERSION) || null;
}

async function fetchJsonNoCache(url) {
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return await res.json();
}

/**
 * Aplica imediatamente a atualização já transferida (recarrega a app com o novo visual/catálogo).
 */
export async function applyUpdateNow() {
  if (!isNativePlatform()) {
    if (typeof window !== 'undefined') window.location.reload();
    return;
  }
  if (!pendingBundle?.id) return;
  try {
    writeStorage(STORAGE_KEY_APPLIED_VERSION, pendingBundle.version);
    writeStorage(STORAGE_KEY_PENDING_BUNDLE, null);
    await CapacitorUpdater.set({ id: pendingBundle.id });
  } catch (err) {
    emitState({ status: 'error', error: String(err?.message || err) });
  }
}

/**
 * Verifica automaticamente se existe uma nova versão (visual, funcionalidades ou plantações)
 * publicada no GitHub Pages. Se existir, descarrega apenas os ficheiros alterados em segundo
 * plano e agenda a ativação automática (sem precisar da Play Store).
 */
export async function checkForUpdates({ manual = false } = {}) {
  if (checking) return state;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (manual) emitState({ status: 'error', error: 'Sem ligação à internet.' });
    return state;
  }

  checking = true;
  const native = isNativePlatform();
  emitState({ platform: native ? 'android' : 'web', status: 'checking', error: null });

  try {
    const nowIso = new Date().toISOString();
    writeStorage(STORAGE_KEY_LAST_CHECK, nowIso);

    if (!native) {
      // No browser/PWA, força verificação do Service Worker para receber a versão mais recente
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
        if (reg) await reg.update().catch(() => {});
      }
      const remoteInfo = await fetchJsonNoCache(OTA_VERSION_URL).catch(() => null);
      emitState({
        status: 'up_to_date',
        currentVersion: remoteInfo?.version || state.currentVersion,
        availableVersion: null,
        lastCheckedAt: nowIso,
      });
      return state;
    }

    // 1. Verificar versão local vs remota (pedido leve de ~200 bytes)
    const currentVersion = await getCurrentNativeVersion();
    const remoteInfo = await fetchJsonNoCache(OTA_VERSION_URL);

    if (!remoteInfo?.version) {
      emitState({ status: 'up_to_date', currentVersion, lastCheckedAt: nowIso });
      return state;
    }

    if (currentVersion && remoteInfo.version === currentVersion) {
      emitState({
        status: 'up_to_date',
        currentVersion,
        availableVersion: null,
        lastCheckedAt: nowIso,
      });
      return state;
    }

    // Se já transferimos exatamente esta versão e está em espera para aplicar, não descarrega de novo
    if (pendingBundle?.version === remoteInfo.version) {
      emitState({
        status: 'ready',
        currentVersion,
        availableVersion: remoteInfo.version,
        lastCheckedAt: nowIso,
      });
      return state;
    }

    // 2. Descarregar apenas os ficheiros alterados (delta manifest com validação SHA-256)
    emitState({
      status: 'downloading',
      currentVersion,
      availableVersion: remoteInfo.version,
      lastCheckedAt: nowIso,
    });

    const manifestPayload = await fetchJsonNoCache(OTA_MANIFEST_URL);
    const entries = manifestPayload?.manifest;
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error('Manifesto de atualização inválido.');
    }

    const bundle = await CapacitorUpdater.download({
      url: PLACEHOLDER_ZIP_URL,
      version: manifestPayload.version || remoteInfo.version,
      manifest: entries,
    });

    // 3. Agendar aplicação automática silenciosa ao passar para segundo plano ou reabrir a app
    await CapacitorUpdater.next({ id: bundle.id });

    pendingBundle = { id: bundle.id, version: manifestPayload.version || remoteInfo.version };
    writeStorage(STORAGE_KEY_PENDING_BUNDLE, JSON.stringify(pendingBundle));

    emitState({
      status: 'ready',
      currentVersion,
      availableVersion: pendingBundle.version,
      lastCheckedAt: nowIso,
      error: null,
    });
  } catch (err) {
    console.warn('[AutoUpdater] Falha silenciosa ao verificar atualização:', err);
    emitState({
      status: manual ? 'error' : 'idle',
      error: manual ? String(err?.message || err) : null,
    });
  } finally {
    checking = false;
  }

  return state;
}

/**
 * Inicializa o sistema de atualização automática logo no arranque da app.
 * No Android chama `notifyAppReady()` imediatamente para impedir rollbacks indevidos.
 */
export function initAutoUpdater() {
  if (initialized) return () => {};
  initialized = true;

  const native = isNativePlatform();
  emitState({ platform: native ? 'android' : 'web' });

  if (native) {
    // Obrigatório e imediato: confirma ao plugin nativo que o bundle atual abriu sem crash
    CapacitorUpdater.notifyAppReady().catch(() => {});

    // Recuperar estado de bundle pendente guardado (se o utilizador ainda não saiu da app)
    try {
      const saved = readStorage(STORAGE_KEY_PENDING_BUNDLE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.id && parsed?.version) {
          pendingBundle = parsed;
        }
      }
    } catch {}

    getCurrentNativeVersion().then((v) => {
      if (v) {
        writeStorage(STORAGE_KEY_APPLIED_VERSION, v);
        if (pendingBundle?.version === v) {
          pendingBundle = null;
          writeStorage(STORAGE_KEY_PENDING_BUNDLE, null);
        }
        emitState({ currentVersion: v });
      }
    });

    // Verificar ao regressar do segundo plano
    try {
      appStateHandle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          checkForUpdates({ manual: false });
        }
      });
    } catch {}
  }

  // Primeira verificação silenciosa logo após o arranque (sem atrasar o ecrã inicial)
  const startupTimer = setTimeout(() => {
    checkForUpdates({ manual: false });
  }, 2000);

  // Verificações periódicas a cada 30 min enquanto a app estiver aberta
  intervalId = setInterval(() => {
    checkForUpdates({ manual: false });
  }, CHECK_INTERVAL_MS);

  return () => {
    clearTimeout(startupTimer);
    if (intervalId) clearInterval(intervalId);
    if (appStateHandle && typeof appStateHandle.then === 'function') {
      appStateHandle.then((h) => h?.remove?.()).catch(() => {});
    }
    initialized = false;
  };
}
