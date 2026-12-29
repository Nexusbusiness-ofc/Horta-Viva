import { registerPlugin } from "@capacitor/core";

const PlayBilling = registerPlugin("PlayBilling");

export const PLAY_BILLING_PRODUCTS = {
  plus: "hortaviva_plus",
  pro: "hortaviva_pro",
  ultra: "hortaviva_ultra",
};

const PRODUCT_TO_TIER = {
  hortaviva_plus: "plus",
  hortaviva_pro: "pro",
  hortaviva_ultra: "ultra",
};

const TIER_PRIORITY = {
  plus: 1,
  pro: 2,
  ultra: 3,
};

export function isPlayBillingAvailable() {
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

export async function fetchPlaySubscriptions() {
  if (!isPlayBillingAvailable()) return {};
  try {
    const productIds = Object.values(PLAY_BILLING_PRODUCTS);
    const { products = [] } = await PlayBilling.getSubscriptions({ productIds });
    const map = {};
    for (const p of products) {
      const tier = PRODUCT_TO_TIER[p.productId];
      if (tier) {
        map[tier] = p;
      }
    }
    return map;
  } catch (err) {
    console.warn("[PlayBilling] Erro ao obter subscrições da Play Store:", err);
    return {};
  }
}

export async function purchasePlaySubscription(tier) {
  if (!isPlayBillingAvailable()) {
    throw new Error("Google Play Billing só está disponível na app Android.");
  }
  const productId = PLAY_BILLING_PRODUCTS[tier];
  if (!productId) {
    throw new Error(`Plano inválido: ${tier}`);
  }
  const purchase = await PlayBilling.purchaseSubscription({ productId });
  return {
    tier,
    productId,
    orderId: purchase?.orderId || null,
    purchaseToken: purchase?.purchaseToken || null,
    purchaseTime: purchase?.purchaseTime || Date.now(),
  };
}

export async function restorePlaySubscriptions() {
  if (!isPlayBillingAvailable()) {
    return { success: false, restored: false, tier: null };
  }
  const { purchases = [] } = await PlayBilling.getActiveSubscriptions();
  let bestTier = null;
  let bestPurchase = null;

  for (const purchase of purchases) {
    const ids = Array.isArray(purchase?.productIds) ? purchase.productIds : [];
    for (const id of ids) {
      const tier = PRODUCT_TO_TIER[id];
      if (tier && (!bestTier || TIER_PRIORITY[tier] > TIER_PRIORITY[bestTier])) {
        bestTier = tier;
        bestPurchase = purchase;
      }
    }
  }

  if (!bestTier || !bestPurchase) {
    return { success: true, restored: false, tier: null };
  }

  return {
    success: true,
    restored: true,
    tier: bestTier,
    orderId: bestPurchase.orderId || null,
    purchaseToken: bestPurchase.purchaseToken || null,
  };
}

export async function syncPlayBillingEntitlements(subscriptionModule) {
  if (!isPlayBillingAvailable()) return null;
  try {
    const res = await restorePlaySubscriptions();
    if (res.success && res.restored && res.tier) {
      const details = {
        verified: true,
        source: "google_play",
        session_id: res.orderId || res.purchaseToken || `play_${Date.now()}`,
        tier: res.tier,
      };
      if (res.tier === "ultra") {
        subscriptionModule.activateUltraSubscription(details);
      } else if (res.tier === "pro") {
        subscriptionModule.activateProSubscription(details);
      } else if (res.tier === "plus") {
        subscriptionModule.activatePlusSubscription(details);
      }
      return res;
    }
    return res;
  } catch (err) {
    console.warn("[PlayBilling] Falha ao sincronizar subscrições:", err);
    return null;
  }
}
