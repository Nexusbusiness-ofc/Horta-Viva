import {
  isNativePlatform,
  requestNativeNotificationPermission,
  sendImmediateNativeNotification,
  scheduleDailyGardenReminders,
  readReminderPrefs,
} from "./nativeFeatures.js";

// Notificações nativas (Android LocalNotifications) e do navegador para lembretes diários da quinta.
const LAST_KEY = "hv_last_notify";

export function notifySupported() {
  return isNativePlatform() || (typeof window !== "undefined" && "Notification" in window);
}

export function notifyPermission() {
  if (isNativePlatform()) {
    return readReminderPrefs().enabled ? "granted" : "default";
  }
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "denied";
}

export async function requestNotifyPermission() {
  const res = await requestNativeNotificationPermission();
  if (res === "granted" && isNativePlatform()) {
    await scheduleDailyGardenReminders({ enabled: true }).catch(() => {});
  }
  return res;
}

export function sendNotify(title, body) {
  if (isNativePlatform()) {
    sendImmediateNativeNotification(title, body).catch(() => {});
    return;
  }
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, tag: "hv-tarefas" });
  } catch {}
}

// Garante que a notificação automática só dispara uma vez por dia
export function shouldNotifyToday() {
  const today = new Date().toISOString().split("T")[0];
  const last = localStorage.getItem(LAST_KEY);
  if (last === today) return false;
  localStorage.setItem(LAST_KEY, today);
  return true;
}

export function sendSmartAlertSummary(counts, alerts = []) {
  if (!notifySupported()) return;
  if (!isNativePlatform() && notifyPermission() !== "granted") return;
  const parts = [];
  if (counts.watering > 0) parts.push(`💧 ${counts.watering} rega(s)`);
  if (counts.pruning > 0) parts.push(`✂️ ${counts.pruning} poda(s)`);
  if (counts.thinning > 0) parts.push(`🌱 ${counts.thinning} monda(s)`);
  if (counts.animals > 0) parts.push(`🐾 ${counts.animals} animal(is)`);
  if (counts.harvest > 0) parts.push(`🌾 ${counts.harvest} colheita(s)`);

  if (parts.length === 0) return;

  const title = `Horta Viva 🌱 ${counts.totalDueToday} alerta(s) hoje!`;
  const body = `Atenção à tua quinta: ${parts.join(" · ")}. Toca para verificar!`;
  sendNotify(title, body);
}
