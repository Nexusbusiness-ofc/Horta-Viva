import { useState, useEffect } from "react";

// Links de Checkout Stripe Oficiais
export const STRIPE_PLUS_PAYMENT_LINK = "https://buy.stripe.com/5kQ8wP8Oy1I5gvec5tfjG01"; // Plus: 1,99€ / mês
export const STRIPE_PAYMENT_LINK = "https://buy.stripe.com/eVqaEX0i272p92Mc5tfjG00"; // Pro: 2,99€ / mês
export const STRIPE_ULTRA_PAYMENT_LINK = "https://buy.stripe.com/eVqaEX0i272p92Mc5tfjG00"; // Ultra: 3,99€ / mês

// Limites do Plano Gratuito (Base - 0€)
export const FREE_AI_LIMIT = 10; // 10 chats/mês
export const FREE_PHOTO_LIMIT = 3; // 3 vezes/mês
export const FREE_IDENTIFICATION_LIMIT = 3;
export const FREE_PLANTATIONS_LIMIT = 3; // 3 plantações
export const FREE_ANIMALS_LIMIT = 2; // 2 animais

// Limites do Plano Plus (1,99€ / mês)
export const PLUS_AI_LIMIT = 20; // 20 chats/mês
export const PLUS_PHOTO_LIMIT = 10; // 10 vezes/mês
export const PLUS_PLANTATIONS_LIMIT = 5; // 5 plantações
export const PLUS_ANIMALS_LIMIT = 4; // 4 animais

// Limites do Plano Pro (2,99€ / mês)
export const PRO_AI_LIMIT = Infinity; // Ilimitada
export const PRO_PHOTO_LIMIT = 15; // 15 vezes/mês
export const PRO_PLANTATIONS_LIMIT = 8; // 8 plantações
export const PRO_ANIMALS_LIMIT = 7; // 7 animais

// Limites do Plano Ultra (3,99€ / mês)
export const ULTRA_AI_LIMIT = Infinity; // Ilimitada
export const ULTRA_PHOTO_LIMIT = Infinity; // Infinitas vezes/mês
export const ULTRA_PLANTATIONS_LIMIT = Infinity; // Infinitas plantações
export const ULTRA_ANIMALS_LIMIT = Infinity; // Infinitos animais

const STORAGE_KEYS = {
  AI_USAGE_COUNT: "hortaviva_ai_usage_count",
  USAGE_COUNT: "hortaviva_photo_identifications_count",
  PRO_SUBSCRIPTION: "hortaviva_pro_subscription",
  MONTHLY_USAGE: "hortaviva_monthly_usage_v2",
  LOGGED_OUT: "hortaviva_logged_out",
};

// Único código aceite para ativação do modo Administrador / Master: H_Viva
export const VALID_ADMIN_CODES = new Set([
  "h_viva",
]);

// Código para sair do modo Administrador / Master: H_VivaSem
export const EXIT_ADMIN_CODES = new Set([
  "h_vivasem",
  "h_viva_sem",
  "hvivasem",
]);





/**
 * Retorna a chave do mês atual no formato "AAAA-MM" (ex: "2026-09").
 */
export function getCurrentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Retorna o consumo de IA e fotos no mês corrente.
 * Reinicia automaticamente a contagem a zero se o mês mudar.
 */
export function getMonthlyUsage() {
  try {
    const currentMonth = getCurrentMonthKey();
    const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_USAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.month === currentMonth) {
        return {
          month: currentMonth,
          photos: Number(parsed.photos) || 0,
          ai: Number(parsed.ai) || 0,
        };
      }
    }
    const initial = { month: currentMonth, photos: 0, ai: 0 };
    localStorage.setItem(STORAGE_KEYS.MONTHLY_USAGE, JSON.stringify(initial));
    return initial;
  } catch {
    return { month: getCurrentMonthKey(), photos: 0, ai: 0 };
  }
}

/**
 * Retorna o número total de utilizações gratuitas de IA/fotos (retrocompatibilidade).
 */
export function getAIUsageCount() {
  try {
    const aiVal = localStorage.getItem(STORAGE_KEYS.AI_USAGE_COUNT);
    if (aiVal !== null) {
      return parseInt(aiVal, 10) || 0;
    }
    const legacyVal = localStorage.getItem(STORAGE_KEYS.USAGE_COUNT);
    return legacyVal ? parseInt(legacyVal, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

export function getPhotoUsageCount() {
  return getAIUsageCount();
}

function incrementLegacyCounts() {
  try {
    const current = getAIUsageCount();
    const updated = current + 1;
    localStorage.setItem(STORAGE_KEYS.AI_USAGE_COUNT, updated.toString());
    localStorage.setItem(STORAGE_KEYS.USAGE_COUNT, updated.toString());
  } catch {}
}

/**
 * Incrementa o número de fotos identificadas no mês atual.
 */
export function incrementPhotoUsage() {
  try {
    const currentMonth = getCurrentMonthKey();
    const usage = getMonthlyUsage();
    const updated = {
      month: currentMonth,
      photos: (usage.photos || 0) + 1,
      ai: usage.ai || 0,
    };
    localStorage.setItem(STORAGE_KEYS.MONTHLY_USAGE, JSON.stringify(updated));
    incrementLegacyCounts();
    emitSubscriptionChange();
    return updated.photos;
  } catch {
    return 1;
  }
}

/**
 * Incrementa o número de perguntas ao Assistente IA no mês atual.
 */
export function incrementAIUsage() {
  try {
    const currentMonth = getCurrentMonthKey();
    const usage = getMonthlyUsage();
    const updated = {
      month: currentMonth,
      photos: usage.photos || 0,
      ai: (usage.ai || 0) + 1,
    };
    localStorage.setItem(STORAGE_KEYS.MONTHLY_USAGE, JSON.stringify(updated));
    incrementLegacyCounts();
    emitSubscriptionChange();
    return updated.ai;
  } catch {
    return 1;
  }
}

/**
 * Retorna o email do utilizador autenticado ativo (Google ou Quinta).
 */
function getActiveUserEmail() {
  try {
    const rawGoogle = localStorage.getItem("hortaviva_google_user_info");
    if (rawGoogle) {
      const g = JSON.parse(rawGoogle);
      if (g && g.email) return g.email.toLowerCase().trim();
    }
  } catch {}
  try {
    const rawUser = localStorage.getItem("hortaviva_current_user");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      if (u && u.email) return u.email.toLowerCase().trim();
    }
  } catch {}
  return null;
}

/**
 * Retorna o ID Google do utilizador ativo.
 */
function getActiveGoogleId() {
  try {
    const rawGoogle = localStorage.getItem("hortaviva_google_user_info");
    if (rawGoogle) {
      const g = JSON.parse(rawGoogle);
      return g?.id || g?.sub || null;
    }
  } catch {}
  return null;
}

/**
 * Retorna o escalão atual do utilizador: "ultra", "pro", "plus" ou "free".
 */
export function getUserTier() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRO_SUBSCRIPTION);
    if (raw) {
      try {
        const sub = JSON.parse(raw);
        if (sub && sub.active === true && (sub.is_master === true || sub.plan === "lifetime")) {
          // Master / Administrador: desbloqueia Ultra incondicionalmente neste dispositivo
          localStorage.removeItem("hortaviva_logged_out");
          localStorage.removeItem(STORAGE_KEYS.LOGGED_OUT);
          return "ultra";
        }
      } catch {}
    }

    const isLoggedOut = localStorage.getItem("hortaviva_logged_out") === "true";
    if (isLoggedOut) return "free";

    if (!raw) return "free";
    const sub = JSON.parse(raw);
    if (!sub || sub.active !== true) return "free";

    // Validação de posse por conta autenticada (planos regulares Stripe/Google)
    const activeEmail = getActiveUserEmail();
    const activeGoogleId = getActiveGoogleId();
    const subEmail = (sub.google_email || sub.customer_email || "").toLowerCase().trim();
    const subGoogleId = sub.google_id || null;

    // Se temos um utilizador autenticado ativo (Google ou Quinta)
    if (activeEmail) {
      // A subscrição DEVE pertencer a este email. Se não coincidir, a conta não tem plano ativo!
      if (!subEmail || subEmail !== activeEmail) {
        return "free";
      }
      if (subGoogleId && activeGoogleId && subGoogleId !== activeGoogleId) {
        return "free";
      }
    } else {
      // Se não há utilizador autenticado ativo (sessão anónima ou desconectada)
      if (subEmail) {
        return "free";
      }
    }

    if (sub.tier === "ultra" || sub.plan === "ultra" || sub.price === "3.99€") return "ultra";
    if (sub.tier === "plus" || sub.plan === "plus" || sub.price === "1.99€") return "plus";
    return "pro";
  } catch {
    return "free";
  }
}

/**
 * Verifica se o utilizador possui o plano Ultra (3,99€ ou Vitalício Master) ativo.
 */
export function isUltraSubscriber() {
  return getUserTier() === "ultra";
}

/**
 * Verifica se o utilizador possui o plano Pro (2,99€) ativo.
 */
export function isProSubscriber() {
  return getUserTier() === "pro";
}

/**
 * Verifica se o utilizador possui o plano Plus (1,99€) ativo.
 */
export function isPlusSubscriber() {
  return getUserTier() === "plus";
}

/**
 * Verifica se o utilizador possui qualquer subscrição paga ativa (Ultra, Pro ou Plus).
 */
export function isPaidSubscriber() {
  const tier = getUserTier();
  return tier === "ultra" || tier === "pro" || tier === "plus";
}

/**
 * Retorna os detalhes da subscrição ativa ou null se inválida ou de outra conta.
 */
export function getSubscriptionDetails() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRO_SUBSCRIPTION);
    if (!raw) return null;
    const sub = JSON.parse(raw);
    if (!sub || !sub.active) return null;

    // Master / Administrador: sempre ativo enquanto existir
    if (sub.is_master === true || sub.plan === "lifetime") {
      return sub;
    }

    const isLoggedOut = localStorage.getItem("hortaviva_logged_out") === "true";
    if (isLoggedOut) return null;

    // Validação de titularidade da conta regular
    const activeEmail = getActiveUserEmail();
    const activeGoogleId = getActiveGoogleId();
    const subEmail = (sub.google_email || sub.customer_email || "").toLowerCase().trim();
    const subGoogleId = sub.google_id || null;

    if (activeEmail) {
      if (!subEmail || subEmail !== activeEmail) return null;
      if (subGoogleId && activeGoogleId && subGoogleId !== activeGoogleId) return null;
    } else {
      if (subEmail) return null;
    }

    return sub;
  } catch {
    return null;
  }
}

export const getProSubscriptionDetails = getSubscriptionDetails;

/**
 * Ativa o Plano Plus (1,99€ / mês).
 */
/**
 * Ativa o Plano Plus (1,99€ / mês).
 * Requer validação por checkout Stripe, sincronização Google ou chave master.
 */
export function activatePlusSubscription(details = {}) {
  try {
    const isVerified =
      details.verified === true ||
      details.source === "stripe_checkout" ||
      details.source === "google_play" ||
      details.source === "google_sync" ||
      details.source === "cloud_sync" ||
      Boolean(details.session_id);

    if (!isVerified) {
      console.warn("[Subscrição] Ativação rejeitada: introdução direta de email não verificada:", details.email);
      return false;
    }

    let googleUser = null;
    try {
      const rawUser = localStorage.getItem("hortaviva_google_user_info");
      if (rawUser) googleUser = JSON.parse(rawUser);
    } catch {}

    const subData = {
      active: true,
      plan: "plus",
      tier: "plus",
      price: "1.99€",
      currency: "eur",
      is_master: false,
      activated_at: details.activated_at || new Date().toISOString(),
      session_id: details.session_id || null,
      customer_email: details.email || googleUser?.email || null,
      google_id: details.google_id || googleUser?.id || null,
      google_email: details.google_email || googleUser?.email || null,
    };
    localStorage.setItem(STORAGE_KEYS.PRO_SUBSCRIPTION, JSON.stringify(subData));
    emitSubscriptionChange();
    return true;
  } catch {
    return false;
  }
}

/**
 * Ativa a subscrição Ultra (3,99€ / mês).
 * Requer validação por checkout Stripe, sincronização Google ou código master ("H_Viva").
 */
export function activateUltraSubscription(details = {}) {
  try {
    const isMaster =
      details.is_master === true ||
      details.source === "master_code";

    const isVerified =
      isMaster ||
      details.verified === true ||
      details.source === "stripe_checkout" ||
      details.source === "google_play" ||
      details.source === "google_sync" ||
      details.source === "cloud_sync" ||
      Boolean(details.session_id);

    if (!isVerified) {
      console.warn("[Subscrição] Ativação rejeitada: introdução direta de email não verificada:", details.email);
      return false;
    }

    let googleUser = null;
    try {
      const rawUser = localStorage.getItem("hortaviva_google_user_info");
      if (rawUser) googleUser = JSON.parse(rawUser);
    } catch {}

    const currentEmail = getActiveUserEmail();
    const googleId = details.google_id || googleUser?.id || googleUser?.sub || null;
    const targetEmail = details.email || googleUser?.email || currentEmail || (isMaster ? "master@hortaviva.local" : null);

    const subData = {
      active: true,
      plan: isMaster ? "lifetime" : "ultra",
      tier: "ultra",
      price: isMaster ? "0.00€" : "3.99€",
      currency: "eur",
      is_master: isMaster,
      activated_at: details.activated_at || new Date().toISOString(),
      session_id: details.session_id || (isMaster ? "master_admin" : null),
      customer_email: targetEmail,
      google_id: googleId,
      google_email: details.google_email || googleUser?.email || targetEmail,
    };
    localStorage.setItem(STORAGE_KEYS.PRO_SUBSCRIPTION, JSON.stringify(subData));
    localStorage.removeItem(STORAGE_KEYS.LOGGED_OUT);
    localStorage.removeItem("hortaviva_logged_out");
    emitSubscriptionChange();
    return true;
  } catch {
    return false;
  }
}

/**
 * Ativa a subscrição Pro (2,99€ / mês ou Vitalício para administrador).
 * Requer validação por checkout Stripe, sincronização Google ou código master ("H_Viva").
 */
export function activateProSubscription(details = {}) {
  try {
    const emailRaw = (details.email || "").trim().toLowerCase();
    const normalized = emailRaw.replace(/\s+/g, "");
    const isMaster =
      details.is_master === true ||
      details.source === "master_code" ||
      VALID_ADMIN_CODES.has(normalized);

    // Se for master, ativa Ultra incondicionalmente
    if (isMaster) {
      return activateUltraSubscription({ ...details, is_master: true, source: "master_code", verified: true });
    }

    // Se pedir expressamente ultra
    if (details.tier === "ultra" || details.plan === "ultra") {
      return activateUltraSubscription(details);
    }

    // Se pedir expressamente plus e não for master
    if (details.tier === "plus" || details.plan === "plus") {
      return activatePlusSubscription(details);
    }

    const isVerified =
      details.verified === true ||
      details.source === "stripe_checkout" ||
      details.source === "google_play" ||
      details.source === "google_sync" ||
      details.source === "cloud_sync" ||
      Boolean(details.session_id);

    if (!isVerified) {
      console.warn("[Subscrição] Ativação rejeitada: introdução direta de email não verificada:", details.email);
      return false;
    }

    let googleUser = null;
    try {
      const rawUser = localStorage.getItem("hortaviva_google_user_info");
      if (rawUser) googleUser = JSON.parse(rawUser);
    } catch {}

    const currentEmail = getActiveUserEmail();
    const googleId = details.google_id || googleUser?.id || googleUser?.sub || null;
    const targetEmail = details.email || googleUser?.email || currentEmail;

    const subData = {
      active: true,
      plan: details.plan || "pro",
      tier: "pro",
      price: "2.99€",
      currency: "eur",
      is_master: false,
      activated_at: details.activated_at || new Date().toISOString(),
      session_id: details.session_id || null,
      customer_email: targetEmail,
      google_id: googleId,
      google_email: details.google_email || googleUser?.email || targetEmail,
    };
    localStorage.setItem(STORAGE_KEYS.PRO_SUBSCRIPTION, JSON.stringify(subData));
    localStorage.removeItem(STORAGE_KEYS.LOGGED_OUT);
    localStorage.removeItem("hortaviva_logged_out");
    emitSubscriptionChange();
    return true;
  } catch {
    return false;
  }
}

/**
 * Cancela ou remove a subscrição no dispositivo local.
 */
export function cancelSubscription() {
  try {
    localStorage.removeItem(STORAGE_KEYS.PRO_SUBSCRIPTION);
    emitSubscriptionChange();
    return true;
  } catch {
    return false;
  }
}

export const cancelProSubscription = cancelSubscription;

/**
 * Redefine o plano atual para Gratuito tanto localmente como na nuvem Google Drive.
 */
export async function resetSubscriptionToFree() {
  try {
    localStorage.removeItem(STORAGE_KEYS.PRO_SUBSCRIPTION);
    emitSubscriptionChange();
    try {
      const { uploadToGoogleDrive, isGoogleConnected } = await import("./googleSync.js");
      if (isGoogleConnected()) {
        await uploadToGoogleDrive(false, { forceResetSubscription: true });
      }
    } catch {}
    return true;
  } catch {
    return false;
  }
}

/**
 * Verifica se o utilizador pode efetuar mais uma identificação por fotografia
 * (plantas, animais, podas e mondas).
 * - Ultra (3,99€): infinitas vezes/mês
 * - Pro (2,99€): até 15 vezes/mês
 * - Plus (1,99€): até 10 vezes/mês
 * - Gratuito: até 3 vezes/mês
 */
export function canUsePhotoIdentification() {
  const tier = getUserTier();
  if (tier === "ultra") return true;
  const monthly = getMonthlyUsage();
  if (tier === "pro") return monthly.photos < PRO_PHOTO_LIMIT;
  if (tier === "plus") return monthly.photos < PLUS_PHOTO_LIMIT;
  return monthly.photos < FREE_PHOTO_LIMIT;
}

/**
 * Verifica se o utilizador pode efetuar mais uma pergunta/chat com o Assistente IA.
 * - Ultra (3,99€): ilimitada
 * - Pro (2,99€): ilimitada
 * - Plus (1,99€): até 20 chats/mês
 * - Gratuito: até 10 chats/mês
 */
export function canUseAI() {
  const tier = getUserTier();
  if (tier === "ultra" || tier === "pro") return true;
  const monthly = getMonthlyUsage();
  if (tier === "plus") return monthly.ai < PLUS_AI_LIMIT;
  return monthly.ai < FREE_AI_LIMIT;
}

/**
 * Verifica se o utilizador pode adicionar mais uma plantação à Minha Quinta.
 * - Ultra (3,99€): infinitas plantações
 * - Pro (2,99€): até 8 plantações
 * - Plus (1,99€): até 5 plantações
 * - Gratuito: até 3 plantações
 */
export function canAddPlantation(currentCount = 0) {
  const tier = getUserTier();
  if (tier === "ultra") return true;
  if (tier === "pro") return currentCount < PRO_PLANTATIONS_LIMIT;
  if (tier === "plus") return currentCount < PLUS_PLANTATIONS_LIMIT;
  return currentCount < FREE_PLANTATIONS_LIMIT;
}

/**
 * Verifica se o utilizador pode adicionar mais um animal à Minha Quinta.
 * - Ultra (3,99€): infinitos animais
 * - Pro (2,99€): até 7 animais
 * - Plus (1,99€): até 4 animais
 * - Gratuito: até 2 animais
 */
export function canAddAnimal(currentCount = 0) {
  const tier = getUserTier();
  if (tier === "ultra") return true;
  if (tier === "pro") return currentCount < PRO_ANIMALS_LIMIT;
  if (tier === "plus") return currentCount < PLUS_ANIMALS_LIMIT;
  return currentCount < FREE_ANIMALS_LIMIT;
}

/**
 * Retorna o URL oficial de checkout Stripe, preenchendo automaticamente o email do utilizador Google se disponível.
 */
export function getCheckoutUrl(targetTier = "pro") {
  const base =
    targetTier === "ultra"
      ? STRIPE_ULTRA_PAYMENT_LINK
      : targetTier === "plus"
      ? STRIPE_PLUS_PAYMENT_LINK
      : STRIPE_PAYMENT_LINK;
  try {
    const rawGoogle = typeof window !== "undefined" ? localStorage.getItem("hortaviva_google_user_info") : null;
    if (rawGoogle) {
      const g = JSON.parse(rawGoogle);
      if (g && g.email) {
        const sep = base.includes("?") ? "&" : "?";
        return `${base}${sep}prefilled_email=${encodeURIComponent(g.email)}`;
      }
    }
  } catch {}
  return base;
}

/**
 * Notifica a aplicação de alterações na subscrição ou quota e sincroniza na nuvem.
 */
function emitSubscriptionChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hortaviva_subscription_changed"));
    window.dispatchEvent(new CustomEvent("hortaviva_auth_changed"));
    window.dispatchEvent(
      new CustomEvent("hortaviva_data_changed", {
        detail: { storageKey: STORAGE_KEYS.PRO_SUBSCRIPTION },
      })
    );
  }
}

/**
 * Validação segura de código de ativação.
 * Aceita códigos de administrador/master e ativa o plano Pro com acesso total.
 */
export function validateAndActivateSubscription(codeOrEmail) {
  const rawStr = (codeOrEmail || "").trim();
  const trimmed = rawStr.toLowerCase().replace(/\s+/g, "");
  if (!trimmed) {
    return { success: false, error: "Introduz um código de ativação válido." };
  }

  // Código para sair do modo Administrador / Master: H_VivaSem
  if (EXIT_ADMIN_CODES.has(trimmed)) {
    resetSubscriptionToFree();
    return {
      success: true,
      isExit: true,
      action: "exit_admin",
      tier: "free",
      isMaster: false,
      message: "🔒 Modo Administrador desativado com sucesso! A conta voltou ao Plano Base Gratuito.",
    };
  }

  // Código para ativar o modo Administrador / Master: H_Viva
  if (VALID_ADMIN_CODES.has(trimmed)) {
    const currentEmail = getActiveUserEmail() || "master@hortaviva.local";
    const googleId = getActiveGoogleId();
    const ok = activateUltraSubscription({
      email: currentEmail,
      google_id: googleId,
      is_master: true,
      source: "master_code",
      verified: true,
    });
    if (ok) {
      return {
        success: true,
        isExit: false,
        action: "activate_admin",
        tier: "ultra",
        isMaster: true,
        message: "⭐ Modo Administrador Ativado! Acesso ilimitado de Administrador desbloqueado com sucesso.",
      };
    }
  }

  return {
    success: false,
    needsGoogle: true,
    error: "Código de ativação inválido. Se subscreveste através da Stripe, utiliza o botão 'Sincronizar com a Conta Google'.",
  };
}

/**
 * Hook do React para acompanhar em tempo real o estado da subscrição e quota.
 */
export function useSubscription() {
  const [tier, setTier] = useState(getUserTier());
  const [subDetails, setSubDetails] = useState(getSubscriptionDetails());
  const [monthlyUsage, setMonthlyUsage] = useState(getMonthlyUsage());
  const [aiUsageCount, setAiUsageCount] = useState(getAIUsageCount());

  const syncState = () => {
    setTier(getUserTier());
    setSubDetails(getSubscriptionDetails());
    setMonthlyUsage(getMonthlyUsage());
    setAiUsageCount(getAIUsageCount());
  };

  useEffect(() => {
    syncState();
    window.addEventListener("hortaviva_subscription_changed", syncState);
    window.addEventListener("hortaviva_auth_changed", syncState);
    window.addEventListener("hortaviva_sync_change", syncState);
    window.addEventListener("storage", syncState);
    return () => {
      window.removeEventListener("hortaviva_subscription_changed", syncState);
      window.removeEventListener("hortaviva_auth_changed", syncState);
      window.removeEventListener("hortaviva_sync_change", syncState);
      window.removeEventListener("storage", syncState);
    };
  }, []);

  const isUltra = tier === "ultra";
  const isPro = tier === "pro";
  const isPlus = tier === "plus";
  const isPaid = isUltra || isPro || isPlus;

  const plantationsLimit = isUltra ? Infinity : isPro ? PRO_PLANTATIONS_LIMIT : isPlus ? PLUS_PLANTATIONS_LIMIT : FREE_PLANTATIONS_LIMIT;
  const animalsLimit = isUltra ? Infinity : isPro ? PRO_ANIMALS_LIMIT : isPlus ? PLUS_ANIMALS_LIMIT : FREE_ANIMALS_LIMIT;
  const photoLimit = isUltra ? Infinity : isPro ? PRO_PHOTO_LIMIT : isPlus ? PLUS_PHOTO_LIMIT : FREE_PHOTO_LIMIT;
  const aiLimit = (isUltra || isPro) ? Infinity : isPlus ? PLUS_AI_LIMIT : FREE_AI_LIMIT;

  const currentPhotosUsed = monthlyUsage.photos || 0;
  const currentAIUsed = monthlyUsage.ai || 0;

  const remainingPhotos = isUltra ? Infinity : Math.max(0, photoLimit - currentPhotosUsed);
  const remainingAI = (isUltra || isPro) ? Infinity : Math.max(0, aiLimit - currentAIUsed);

  const userCanIdentify = canUsePhotoIdentification();
  const userCanUseAI = canUseAI();

  // Permissões de Resumo Mensal
  // - Grátis: sem acesso ('none')
  // - Plus: resumo encurtado ('short')
  // - Pro / Ultra: resumo detalhado ('full')
  const monthlySummaryAccess = (isUltra || isPro) ? "full" : isPlus ? "short" : "none";
  const canAccessMonthlySummary = monthlySummaryAccess !== "none";

  // Permissões de Esquemas de Podas e Mondas
  // - Grátis: sem acesso a 2D nem 3D
  // - Plus: sem acesso a 3D (bloqueado com cadeado), mas com acesso a 2D
  // - Pro / Ultra: acesso a 3D e 2D
  const canAccessPruning2D = isUltra || isPro || isPlus;
  const canAccessPruning3D = isUltra || isPro;

  return {
    tier,
    isUltra,
    isPro,
    isPlus,
    isPaid,
    subDetails,
    monthlyUsage,

    // Limites de cada recurso
    plantationsLimit,
    animalsLimit,
    photoLimit,
    aiLimit,
    freePlantationsLimit: FREE_PLANTATIONS_LIMIT,
    freeAnimalsLimit: FREE_ANIMALS_LIMIT,
    freeAILimit: FREE_AI_LIMIT,
    freePhotoLimit: FREE_PHOTO_LIMIT,
    freeLimit: FREE_AI_LIMIT,
    plusPlantationsLimit: PLUS_PLANTATIONS_LIMIT,
    plusAnimalsLimit: PLUS_ANIMALS_LIMIT,
    plusPhotoLimit: PLUS_PHOTO_LIMIT,
    plusAILimit: PLUS_AI_LIMIT,
    proPlantationsLimit: PRO_PLANTATIONS_LIMIT,
    proAnimalsLimit: PRO_ANIMALS_LIMIT,
    proPhotoLimit: PRO_PHOTO_LIMIT,
    proAILimit: PRO_AI_LIMIT,
    ultraPlantationsLimit: ULTRA_PLANTATIONS_LIMIT,
    ultraAnimalsLimit: ULTRA_ANIMALS_LIMIT,
    ultraPhotoLimit: ULTRA_PHOTO_LIMIT,
    ultraAILimit: ULTRA_AI_LIMIT,

    // Contagens de uso
    currentPhotosUsed,
    currentAIUsed,
    aiUsageCount: currentAIUsed,
    usageCount: currentPhotosUsed,

    // Restantes
    remainingPhotos,
    remainingAI,
    remainingFreeAI: remainingAI,
    remainingFree: remainingPhotos,

    // Autorizações de ação
    canIdentify: userCanIdentify,
    canUseAI: userCanUseAI,
    canAddPlantation: (count = 0) => canAddPlantation(count),
    canAddAnimal: (count = 0) => canAddAnimal(count),

    // Permissões específicas de Resumo Mensal, Podas e Mondas
    monthlySummaryAccess,
    canAccessMonthlySummary,
    canAccessPruning2D,
    canAccessPruning3D,
    canAccessMonda2D: canAccessPruning2D,
    canAccessMonda3D: canAccessPruning3D,

    // Abertura de checkout Stripe
    openPlusCheckout: () => {
      window.open(getCheckoutUrl("plus"), "_blank", "noopener,noreferrer");
    },
    openProCheckout: () => {
      window.open(getCheckoutUrl("pro"), "_blank", "noopener,noreferrer");
    },
    openUltraCheckout: () => {
      window.open(getCheckoutUrl("ultra"), "_blank", "noopener,noreferrer");
    },
    openCheckout: (targetTier = "pro") => {
      window.open(getCheckoutUrl(targetTier), "_blank", "noopener,noreferrer");
    },

    // Ações de ativação / cancelamento
    activatePlus: activatePlusSubscription,
    activatePro: activateProSubscription,
    activateUltra: activateUltraSubscription,
    cancelSubscription: cancelProSubscription,
    cancelPro: cancelProSubscription,
    resetSubscriptionToFree,
  };
}
