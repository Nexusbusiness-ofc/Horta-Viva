import { registerPlugin } from "@capacitor/core";
import { exportFarmData, importFarmData, mergeFarmData, localAuth, prepareGoogleAccountState, preserveCurrentGoogleAccount } from "./localStorageStore.js";

const NativeGoogleAuth = registerPlugin("NativeGoogleAuth");

const STORAGE_KEYS = {
  CLIENT_ID: "hortaviva_google_client_id",
  ACCESS_TOKEN: "hortaviva_google_access_token",
  TOKEN_EXPIRES_AT: "hortaviva_google_token_expires_at",
  LAST_SYNC: "hortaviva_google_last_sync",
  DRIVE_FILE_ID: "hortaviva_google_app_data_file_id",
  LEGACY_DRIVE_FILE_ID: "hortaviva_google_drive_file_id",
  GRANTED_SCOPES: "hortaviva_google_granted_scopes",
  GOOGLE_USER: "hortaviva_google_user_info",
};

const DRIVE_FILE_NAME = "horta_viva_quinta.json";
const DRIVE_APP_DATA_SPACE = "appDataFolder";
const SCOPES_LIST = [
  "https://www.googleapis.com/auth/drive.appdata",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid",
];
const NATIVE_ANDROID_SCOPES = [
  "https://www.googleapis.com/auth/drive.appdata",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/userinfo.email",
];
const SCOPES = SCOPES_LIST.join(" ");

function isNativeAndroid() {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.Capacitor?.isNativePlatform === "function" &&
      window.Capacitor.isNativePlatform() &&
      typeof window.Capacitor?.getPlatform === "function" &&
      window.Capacitor.getPlatform() === "android"
    );
  } catch {
    return false;
  }
}

function getNativeGoogleAuthPlugin() {
  if (typeof window !== "undefined" && window.Capacitor?.Plugins?.NativeGoogleAuth) {
    return window.Capacitor.Plugins.NativeGoogleAuth;
  }
  return NativeGoogleAuth;
}

let tokenClientInstance = null;
let gisScriptLoaded = false;
let accountTransitionInProgress = false;
let applyingDriveSnapshot = false;

function applyDriveSnapshot(data) {
  applyingDriveSnapshot = true;
  try { return importFarmData(data, false); }
  finally { applyingDriveSnapshot = false; }
}

function assertSyncAccount(token) {
  if (accountTransitionInProgress || !isGoogleConnected() || localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) !== token) {
    const error = new Error('A conta Google mudou durante a sincronização. Repete a operação na conta atual.');
    error.code = 'GOOGLE_ACCOUNT_CHANGED';
    throw error;
  }
}

export const DEFAULT_GOOGLE_CLIENT_ID =
  "112974039146-pndij5p4she2jd23vbqcqknhh2vn65m2.apps.googleusercontent.com";

// Obter o Client ID configurado (via localStorage, env ou ID padrao do projeto)
export function getGoogleClientId() {
  return (
    localStorage.getItem(STORAGE_KEYS.CLIENT_ID) ||
    import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
    DEFAULT_GOOGLE_CLIENT_ID
  );
}

export function setGoogleClientId(clientId) {
  if (!clientId || !clientId.trim()) {
    localStorage.removeItem(STORAGE_KEYS.CLIENT_ID);
  } else {
    localStorage.setItem(STORAGE_KEYS.CLIENT_ID, clientId.trim());
  }
  tokenClientInstance = null;
  notifySyncState();
}

export function isGoogleConfigured() {
  return !!getGoogleClientId();
}

export function getSyncStatus() {
  if (!isGoogleConnected()) return "disconnected";
  if (!hasValidGoogleToken()) return "needs_reconnect";
  return "connected";
}

// O utilizador tem a conta Google ligada se os dados do perfil existirem e nao tiver feito logout
export function isGoogleConnected() {
  return (
    !!localStorage.getItem(STORAGE_KEYS.GOOGLE_USER) &&
    localStorage.getItem("hortaviva_logged_out") !== "true"
  );
}

export function hasValidGoogleToken() {
  const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRES_AT) || 0);
  return !!token && Date.now() < expiresAt;
}

function hasAppDataAccess() {
  const scopes = localStorage.getItem(STORAGE_KEYS.GRANTED_SCOPES) || "";
  return scopes.split(/\s+/).includes("https://www.googleapis.com/auth/drive.appdata");
}

export function getGoogleUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GOOGLE_USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getLastSyncTime() {
  return localStorage.getItem(STORAGE_KEYS.LAST_SYNC) || null;
}

// Carregar dinamicamente a biblioteca Google Identity Services
export function loadGisScript() {
  if (gisScriptLoaded || window.google?.accounts?.oauth2) {
    gisScriptLoaded = true;
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", () => {
        gisScriptLoaded = true;
        resolve();
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      gisScriptLoaded = true;
      resolve();
    };
    script.onerror = (e) => reject(new Error("Falha ao carregar a biblioteca Google Identity Services"));
    document.head.appendChild(script);
  });
}

function notifySyncState(status = "idle", detail = "") {
  window.dispatchEvent(
    new CustomEvent("hortaviva_sync_change", {
      detail: {
        status,
        detail,
        connected: isGoogleConnected(),
        hasToken: hasValidGoogleToken(),
        syncStatus: getSyncStatus(),
        lastSync: getLastSyncTime(),
        user: getGoogleUser(),
        isConfigured: isGoogleConfigured(),
      },
    })
  );
}

// Iniciar sessão com a conta Google e obter permissão para o Google Drive
async function finalizeGoogleTokenResponse(tokenResponse) {
  if (tokenResponse.error) {
    notifySyncState("error", tokenResponse.error);
    throw new Error(tokenResponse.error_description || tokenResponse.error);
  }

  accountTransitionInProgress = true;
  let prepared = false;
  try {
    const accessToken = tokenResponse.access_token;
    const expiresIn = Number(tokenResponse.expires_in || 3600);
    const expiresAt = Date.now() + (expiresIn - 60) * 1000;

    const prevGoogleUser = getGoogleUser();

    // Carregar o perfil real a partir do endpoint userinfo da Google
    let profile = null;
    try {
      const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (userRes.ok) {
        profile = await userRes.json();
      }
    } catch (e) {
      console.warn("Não foi possível carregar o perfil Google detalhado:", e);
    }

    if (!profile?.email || !(profile.sub || profile.id) || !accessToken) {
      throw new Error('Não foi possível confirmar a identidade Google. A conta e os dados anteriores foram mantidos.');
    }
    const account = prepareGoogleAccountState(profile);
    prepared = true;
    // Activate credentials only after the old farm has a recovery copy.
    localStorage.removeItem('hortaviva_logged_out');
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    localStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRES_AT, String(expiresAt));
    localStorage.setItem(STORAGE_KEYS.GRANTED_SCOPES, tokenResponse.scope || SCOPES);
    const newEmail = (profile?.email || "").toLowerCase().trim();
    const prevEmail = (prevGoogleUser?.email || "").toLowerCase().trim();
    const isAccountSwitch = Boolean(prevEmail && newEmail && prevEmail !== newEmail);

    if (account.changed || isAccountSwitch || !prevEmail || prevEmail !== newEmail) {
      localStorage.removeItem(STORAGE_KEYS.DRIVE_FILE_ID);
      localStorage.removeItem(STORAGE_KEYS.LEGACY_DRIVE_FILE_ID);
      localStorage.removeItem(STORAGE_KEYS.LAST_SYNC);
    }

    try {
      const rawSub = localStorage.getItem("hortaviva_pro_subscription");
      if (rawSub) {
        const sub = JSON.parse(rawSub);
        const subEmail = (sub.google_email || sub.customer_email || "").toLowerCase().trim();
        if (!newEmail || !subEmail || subEmail !== newEmail) {
          console.info("[GoogleSync] Subscrição local não pertence a esta conta. Removendo:", subEmail, "vs", newEmail);
          localStorage.removeItem("hortaviva_pro_subscription");
          window.dispatchEvent(new CustomEvent("hortaviva_subscription_changed"));
        }
      }
    } catch {
      localStorage.removeItem("hortaviva_pro_subscription");
    }

    const googleUser = {
      id: profile?.sub || profile?.id || (isAccountSwitch ? `google_${Date.now()}` : prevGoogleUser?.id) || `google_${Date.now()}`,
      email: profile?.email || (isAccountSwitch ? "agricultor@gmail.com" : prevGoogleUser?.email) || "agricultor@gmail.com",
      name: profile?.name || (isAccountSwitch ? "Agricultor Google" : prevGoogleUser?.name) || "Agricultor Google",
      full_name: profile?.name || (isAccountSwitch ? "Agricultor Google" : prevGoogleUser?.full_name) || "Agricultor Google",
      picture: profile?.picture || (isAccountSwitch ? "" : prevGoogleUser?.picture) || "",
      avatar_url: profile?.picture || (isAccountSwitch ? "" : prevGoogleUser?.avatar_url) || "",
      avatar_emoji: "🌾",
      auth_provider: "google",
    };

    localStorage.setItem(STORAGE_KEYS.GOOGLE_USER, JSON.stringify(googleUser));
    accountTransitionInProgress = false;
    activeAutomaticSync = null;
    automaticSyncQueued = false;
    localAuth.loginWithGoogleUser(googleUser, accessToken, { accountPrepared: true, accountChanged: account.changed });

    notifySyncState("synced", "Ligado com sucesso à conta Google.");
    return accessToken;
  } catch (error) {
    accountTransitionInProgress = false;
    if (prepared) {
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRES_AT);
      localStorage.removeItem(STORAGE_KEYS.GOOGLE_USER);
      localStorage.removeItem('base44_access_token');
      localStorage.setItem('hortaviva_logged_out', 'true');
      window.dispatchEvent(new CustomEvent('hortaviva_auth_changed'));
    }
    notifySyncState('error', error.message);
    throw error;
  }
}

export async function connectGoogleDrive(options = {}) {
  const promptMode = options.prompt !== undefined ? options.prompt : "select_account";
  const loginHint = options.login_hint || getGoogleUser()?.email || undefined;

  // No Android nativo, usa seletor nativo de contas + Google Play Services AuthorizationClient (OAuth 2.0 oficial)
  if (isNativeAndroid()) {
    try {
      const nativePlugin = getNativeGoogleAuthPlugin();
      const allowResolution = promptMode !== "";
      const authRes = await nativePlugin.authorize({
        scopes: NATIVE_ANDROID_SCOPES,
        allowResolution,
        selectAccount: allowResolution && promptMode === "select_account",
        loginHint: loginHint || null,
      });
      const granted = Array.isArray(authRes?.grantedScopes) && authRes.grantedScopes.length > 0
        ? authRes.grantedScopes.join(" ")
        : SCOPES;
      return await finalizeGoogleTokenResponse({
        access_token: authRes.accessToken,
        expires_in: authRes.expiresIn || 3500,
        scope: granted,
      });
    } catch (err) {
      const message = err?.message || String(err || "Não foi possível iniciar sessão com a Google.");
      notifySyncState("error", message);
      throw new Error(message);
    }
  }

  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error("ID de Cliente Google não configurado.");
  }

  await loadGisScript();

  return new Promise((resolve, reject) => {
    try {
      tokenClientInstance = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPES,
        login_hint: loginHint,
        error_callback: (err) => {
          notifySyncState("error", err?.message || "Autorização cancelada");
          reject(new Error(err?.message || "Autorização Google cancelada."));
        },
        callback: async (tokenResponse) => {
          try {
            const token = await finalizeGoogleTokenResponse(tokenResponse);
            resolve(token);
          } catch (error) {
            reject(error);
          }
        },
      });

      tokenClientInstance.requestAccessToken({ prompt: promptMode });
    } catch (e) {
      notifySyncState("error", e.message);
      reject(e);
    }
  });
}

export function disconnectGoogleDrive() {
  preserveCurrentGoogleAccount();
  const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (isNativeAndroid()) {
    if (token) {
      try {
        Promise.resolve(getNativeGoogleAuthPlugin().revokeAccess({ token })).catch(() => {});
      } catch {}
    }
  } else if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token, () => {});
    } catch {}
  }

  // Desconectar limpa sempre a subscrição deste dispositivo
  localStorage.removeItem("hortaviva_pro_subscription");
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRES_AT);
  localStorage.removeItem(STORAGE_KEYS.GOOGLE_USER);
  localStorage.removeItem(STORAGE_KEYS.DRIVE_FILE_ID);
  localStorage.removeItem(STORAGE_KEYS.LEGACY_DRIVE_FILE_ID);
  localStorage.removeItem(STORAGE_KEYS.GRANTED_SCOPES);
  localStorage.removeItem(STORAGE_KEYS.LAST_SYNC);
  notifySyncState("idle", "Desconectado do Google Drive");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hortaviva_subscription_changed"));
  }
}

export async function getValidAccessToken(interactive = false) {
  if (accountTransitionInProgress) throw new Error('A ligação à conta Google ainda está em curso.');
  if (hasValidGoogleToken()) {
    return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  }
  if (!interactive) {
    // Renova para a conta já conhecida sem trocar de utilizador. Se a Google exigir
    // interação, esta tentativa falha e a app mantém a sessão local intacta.
    try {
      return await connectGoogleDrive({ prompt: "", login_hint: getGoogleUser()?.email });
    } catch (error) {
      notifySyncState("needs_reconnect", "Sessão Google expirada");
      throw error;
    }
  }
  return connectGoogleDrive({ prompt: "select_account" });
}

async function getCachedDriveFile(token, storageKey) {
  assertSyncAccount(token);
  const cachedId = localStorage.getItem(storageKey);
  if (!cachedId) return null;

  try {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${cachedId}?fields=id,name,trashed`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) {
      const data = await response.json();
      assertSyncAccount(token);
      if (!data.trashed) return cachedId;
    }
  } catch {}

  assertSyncAccount(token);
  localStorage.removeItem(storageKey);
  return null;
}

// Procurar o ficheiro principal no espaço privado da app, partilhado pela mesma
// conta Google em todos os dispositivos.
async function findDriveFile(token) {
  assertSyncAccount(token);
  if (!hasAppDataAccess()) return null;
  const cachedId = await getCachedDriveFile(token, STORAGE_KEYS.DRIVE_FILE_ID);
  if (cachedId) return cachedId;

  const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?spaces=${DRIVE_APP_DATA_SPACE}&q=${query}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new Error("Falha ao pesquisar ficheiro no Google Drive.");
  const data = await res.json();
  assertSyncAccount(token);
  if (data.files && data.files.length > 0) {
    const fileId = data.files[0].id;
    localStorage.setItem(STORAGE_KEYS.DRIVE_FILE_ID, fileId);
    return fileId;
  }
  return null;
}

// Mantém acesso às cópias criadas por versões anteriores da app no Meu Drive.
async function findLegacyDriveFile(token) {
  assertSyncAccount(token);
  const cachedId = await getCachedDriveFile(token, STORAGE_KEYS.LEGACY_DRIVE_FILE_ID);
  if (cachedId) return cachedId;

  const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?spaces=drive&q=${query}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new Error("Falha ao pesquisar cópia anterior no Google Drive.");
  const data = await res.json();
  assertSyncAccount(token);
  if (data.files && data.files.length > 0) {
    const fileId = data.files[0].id;
    localStorage.setItem(STORAGE_KEYS.LEGACY_DRIVE_FILE_ID, fileId);
    return fileId;
  }
  return null;
}

function getSyncComparableData(data = {}) {
  const sortRecords = (records) =>
    (Array.isArray(records) ? records : [])
      .map((record) => sortValue(record))
      .sort((a, b) => String(a.id || JSON.stringify(a)).localeCompare(String(b.id || JSON.stringify(b))));

  const sortValue = (value) => {
    if (Array.isArray(value)) return value.map(sortValue);
    if (!value || typeof value !== "object") return value;
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        result[key] = sortValue(value[key]);
        return result;
      }, {});
  };

  return sortValue({
    version: data.version || 4,
    appName: data.appName || "Horta Viva",
    user: data.user || null,
    regionalPreferences: data.regionalPreferences || null,
    appearance: data.appearance || null,
    mascot: data.mascot || null,
    lastWatered: data.lastWatered || {},
    subscription: data.subscription || null,
    deletedIds: data.deletedIds || {},
    plantings: sortRecords(data.plantings),
    myAnimals: sortRecords(data.myAnimals),
    reminders: sortRecords(data.reminders),
  });
}

function syncDataDiffers(first, second) {
  return JSON.stringify(getSyncComparableData(first)) !== JSON.stringify(getSyncComparableData(second));
}

// Enviar dados locais para o Google Drive
export async function uploadToGoogleDrive(interactive = false, options = {}) {
  if (!isGoogleConnected()) return { skipped: true };
  notifySyncState("syncing", "A enviar quinta para o Google Drive...");
  try {
    const token = await getValidAccessToken(interactive);
    const existingFileId = await findDriveFile(token);
    const legacyFileId = existingFileId ? null : await findLegacyDriveFile(token);
    const sourceFileId = existingFileId || legacyFileId;
    const updateFileId = existingFileId || (!hasAppDataAccess() ? legacyFileId : null);

    assertSyncAccount(token);

    let farmData = exportFarmData(options);

    // Se já existe ficheiro remoto, descarrega e funde antes de gravar para nunca perder dados de outro dispositivo
    if (sourceFileId) {
      try {
        const remoteRes = await fetch(`https://www.googleapis.com/drive/v3/files/${sourceFileId}?alt=media`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (remoteRes.ok) {
          const remoteData = await remoteRes.json();
          assertSyncAccount(token);
          farmData = mergeFarmData(farmData, remoteData, options);
          if (options.forceResetSubscription) {
            farmData.subscription = null;
          }
          applyDriveSnapshot(farmData);
        }
      } catch (mergeErr) {
        if (mergeErr.code === 'GOOGLE_ACCOUNT_CHANGED') throw mergeErr;
        console.warn("[GoogleSync] Aviso ao fundir dados remotos antes do upload:", mergeErr);
      }
    }

    if (options.forceResetSubscription) {
      farmData.subscription = null;
    }

    const jsonContent = JSON.stringify(farmData, null, 2);
    assertSyncAccount(token);

    if (updateFileId) {
      const updateRes = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${updateFileId}?uploadType=media`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: jsonContent,
        }
      );
      if (!updateRes.ok) throw new Error("Erro ao atualizar ficheiro no Google Drive.");
    } else {
      const metadata = {
        name: DRIVE_FILE_NAME,
        mimeType: "application/json",
        description: "Cópia de segurança sincronizada da Minha Horta (Horta Viva)",
        parents: [DRIVE_APP_DATA_SPACE],
      };

      const boundary = "-------314159265358979323846";
      const delimiter = "\r\n--" + boundary + "\r\n";
      const closeDelim = "\r\n--" + boundary + "--";

      const multipartRequestBody =
        delimiter +
        "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(metadata) +
        delimiter +
        "Content-Type: application/json\r\n\r\n" +
        jsonContent +
        closeDelim;

      const createRes = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body: multipartRequestBody,
        }
      );
      if (!createRes.ok) throw new Error("Erro ao criar ficheiro no Google Drive.");
      const created = await createRes.json();
      assertSyncAccount(token);
      if (created.id) {
        localStorage.setItem(STORAGE_KEYS.DRIVE_FILE_ID, created.id);
      }
    }

    assertSyncAccount(token);
    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.LAST_SYNC, now);
    notifySyncState("synced", "Quinta guardada no Google Drive automaticamente.");
    return { success: true, syncedAt: now };
  } catch (e) {
    if (e.code === 'GOOGLE_ACCOUNT_CHANGED') throw e;
    notifySyncState(hasValidGoogleToken() ? "error" : "needs_reconnect", e.message);
    throw e;
  }
}

// Descarregar e sincronizar dados do Google Drive para o dispositivo local
export async function downloadFromGoogleDrive(interactive = false) {
  if (!isGoogleConnected()) return { skipped: true };
  notifySyncState("syncing", "A carregar dados do Google Drive...");
  try {
    const token = await getValidAccessToken(interactive);
    const fileId = await findDriveFile(token);
    const legacyFileId = fileId ? null : await findLegacyDriveFile(token);
    const sourceFileId = fileId || legacyFileId;

    if (!sourceFileId) {
      notifySyncState("idle", "Ainda não existe ficheiro da quinta no Google Drive.");
      return { success: false, notFound: true };
    }

    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${sourceFileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) throw new Error("Erro ao ler ficheiro do Google Drive.");
    const remoteData = await res.json();
    assertSyncAccount(token);

    const localData = exportFarmData();
    const mergedData = mergeFarmData(localData, remoteData);
    const result = applyDriveSnapshot(mergedData);

    // Migra a cópia anterior para o espaço privado da app sem perder os dados.
    if (legacyFileId) {
      await uploadToGoogleDrive(false).catch(() => {});
    }

    assertSyncAccount(token);
    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.LAST_SYNC, now);
    notifySyncState("synced", "Dados da quinta sincronizados com o Google Drive.");
    return { success: true, ...result, syncedAt: now };
  } catch (e) {
    if (e.code === 'GOOGLE_ACCOUNT_CHANGED') throw e;
    notifySyncState(hasValidGoogleToken() ? "error" : "needs_reconnect", e.message);
    throw e;
  }
}

// Sincronização bidirecional inteligente
let activeAutomaticSync = null;
let automaticSyncQueued = false;
export function autoSyncGoogleDrive(interactive = false) {
  // An explicit/current sync already includes the debounced edits.
  if (autoSyncDebounceTimer) { clearTimeout(autoSyncDebounceTimer); autoSyncDebounceTimer = null; }
  if (accountTransitionInProgress) return Promise.resolve({ skipped: true });
  if (activeAutomaticSync) { automaticSyncQueued = true; return activeAutomaticSync; }
  const operation = runAutomaticSync(interactive).finally(() => {
    if (activeAutomaticSync !== operation) return;
    activeAutomaticSync = null;
    if (automaticSyncQueued) {
      automaticSyncQueued = false;
      if (isGoogleConnected()) return autoSyncGoogleDrive(false);
    }
  });
  activeAutomaticSync = operation;
  return operation;
}
async function runAutomaticSync(interactive = false) {
  if (!isGoogleConfigured() || !isGoogleConnected()) return { skipped: true };
  try {
    const token = await getValidAccessToken(interactive);
    const fileId = await findDriveFile(token);
    const legacyFileId = fileId ? null : await findLegacyDriveFile(token);
    const sourceFileId = fileId || legacyFileId;

    if (sourceFileId) {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${sourceFileId}?alt=media`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const remoteData = await res.json();
        assertSyncAccount(token);
        const localData = exportFarmData();
        const mergedData = mergeFarmData(localData, remoteData);

        applyDriveSnapshot(mergedData);

        // Atualiza sempre que existir uma diferença real: criações, edições,
        // eliminações, lembretes ou qualquer alteração de plano.
        if (legacyFileId || syncDataDiffers(remoteData, mergedData)) {
          if (legacyFileId) {
            await uploadToGoogleDrive(interactive);
          } else {
            const jsonContent = JSON.stringify(mergedData, null, 2);
            const updateRes = await fetch(
              `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
              {
                method: "PATCH",
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
                body: jsonContent,
              }
            );
            if (!updateRes.ok) throw new Error("Erro ao atualizar ficheiro no Google Drive.");
          }
        }

        assertSyncAccount(token);
        const now = new Date().toISOString();
        localStorage.setItem(STORAGE_KEYS.LAST_SYNC, now);
        notifySyncState("synced", "Quinta sincronizada automaticamente.");

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("hortaviva_remote_updated"));
        }
        return { success: true, syncedAt: now };
      }
    }

    // Se ainda não existe ficheiro no Drive, cria o primeiro ficheiro
    return await uploadToGoogleDrive(interactive);
  } catch (e) {
    if (e.code === 'GOOGLE_ACCOUNT_CHANGED') throw e;
    console.warn("[GoogleSync] Sincronização em segundo plano pausada:", e?.message);
    if (!hasValidGoogleToken()) {
      notifySyncState("needs_reconnect", "Sessão expirada. Clica para sincronizar.");
    } else {
      notifySyncState("error", e?.message || "Erro na sincronização.");
    }
    if (interactive) throw e;
  }
}

/**
 * Sincroniza e restaura a subscrição Pro/Plus vinculada à Conta Google
 */
export async function syncSubscriptionWithGoogleAccount(interactive = true) {
  try {
    notifySyncState("syncing", "A sincronizar subscrição com a Conta Google...");
    if (!isGoogleConnected() || !hasValidGoogleToken()) {
      await connectGoogleDrive({ prompt: interactive ? "select_account" : "" });
    }
    await downloadFromGoogleDrive(interactive);

    const subRaw = localStorage.getItem("hortaviva_pro_subscription");
    const sub = subRaw ? JSON.parse(subRaw) : null;
    const googleUser = getGoogleUser();

    // Validar se a subscrição pertence realmente à conta autenticada
    const activeEmail = (googleUser?.email || "").toLowerCase().trim();
    const subEmail = (sub?.google_email || sub?.customer_email || "").toLowerCase().trim();
    const isOwner = Boolean(activeEmail && subEmail && activeEmail === subEmail);

    const isUltra = isOwner && sub && sub.active && (sub.tier === "ultra" || sub.plan === "ultra");
    const isPro = isOwner && sub && sub.active && (sub.tier === "pro" || sub.plan === "pro") && !sub.is_master;
    const isPlus = isOwner && sub && sub.active && (sub.tier === "plus" || sub.plan === "plus");

    if (isUltra || isPro || isPlus) {
      await uploadToGoogleDrive(false).catch(() => {});
      return {
        success: true,
        restored: true,
        tier: isUltra ? "ultra" : isPro ? "pro" : "plus",
        email: googleUser?.email || sub.customer_email,
      };
    }

    return {
      success: false,
      restored: false,
      reason: "not_found",
      email: googleUser?.email || "desconhecido",
    };
  } catch (err) {
    return {
      success: false,
      restored: false,
      error: err?.message || String(err),
    };
  }
}

// Auto-gravação automática em segundo plano a cada alteração na quinta ou subscrição
let autoSyncDebounceTimer = null;
if (typeof window !== "undefined") {
  window.addEventListener("hortaviva_data_changed", () => {
    if (applyingDriveSnapshot) return;
    if (!isGoogleConnected()) return;
    if (autoSyncDebounceTimer) clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = setTimeout(() => {
      autoSyncGoogleDrive(false).catch((err) => {
        console.warn("[GoogleSync] Falha na auto-gravação:", err);
      });
    }, 1200);
  });

  window.addEventListener("hortaviva_subscription_changed", () => {
    if (applyingDriveSnapshot) return;
    if (!isGoogleConnected()) return;
    if (autoSyncDebounceTimer) clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = setTimeout(() => {
      autoSyncGoogleDrive(false).catch((err) => {
        console.warn("[GoogleSync] Falha na sincronização de subscrição:", err);
      });
    }, 600);
  });
}
