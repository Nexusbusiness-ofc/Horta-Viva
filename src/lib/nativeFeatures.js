import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";

const REMINDER_PREFS_KEY = "hortaviva_native_reminder_prefs_v1";
const DAILY_REMINDER_ID = 41001;
const WEATHER_ALERT_ID = 41002;
const SEASONAL_TIP_ID = 41003;

export function isNativePlatform() {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.Capacitor?.isNativePlatform === "function" &&
      window.Capacitor.isNativePlatform()
    );
  } catch {
    return false;
  }
}

// === HAPTICS (Vibração tátil nativa no Android) ===
export async function hapticTap(style = "light") {
  if (!isNativePlatform()) return;
  try {
    const map = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy,
    };
    await Haptics.impact({ style: map[style] || ImpactStyle.Light });
  } catch {}
}

export async function hapticSuccess() {
  if (!isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {}
}

export async function hapticWarning() {
  if (!isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Warning });
  } catch {}
}

// === PARTILHA NATIVA (WhatsApp, Mensagens, etc.) ===
export async function shareContent({ title = "Horta Viva", text = "", url = "" }) {
  await hapticTap("light");
  if (isNativePlatform()) {
    try {
      await Share.share({
        title,
        text,
        url: url || "https://nexusbusiness-ofc.github.io/Horta-Viva/",
        dialogTitle: title,
      });
      return { shared: true, method: "native" };
    } catch (err) {
      if (String(err?.message || "").toLowerCase().includes("cancel")) {
        return { shared: false, canceled: true };
      }
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url: url || window.location.href });
      return { shared: true, method: "web_share" };
    } catch (err) {
      if (err?.name === "AbortError") return { shared: false, canceled: true };
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${text}${url ? `\n${url}` : ""}`);
      return { shared: true, method: "clipboard" };
    } catch {}
  }

  return { shared: false, method: "unsupported" };
}

// === PREFERÊNCIAS DE NOTIFICAÇÕES NATIVAS ===
export function readReminderPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(REMINDER_PREFS_KEY) || "{}");
    return {
      enabled: Boolean(raw.enabled),
      hour: Number.isInteger(raw.hour) && raw.hour >= 6 && raw.hour <= 22 ? raw.hour : 9,
      minute: Number.isInteger(raw.minute) && raw.minute >= 0 && raw.minute < 60 ? raw.minute : 0,
      weatherAlerts: raw.weatherAlerts !== false,
      seasonalTips: raw.seasonalTips !== false,
    };
  } catch {
    return { enabled: false, hour: 9, minute: 0, weatherAlerts: true, seasonalTips: true };
  }
}

export function writeReminderPrefs(patch) {
  const next = { ...readReminderPrefs(), ...patch };
  try {
    localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export async function getNativeNotificationPermission() {
  if (isNativePlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return res?.display || "prompt";
    } catch {
      return "denied";
    }
  }
  if (typeof window !== "undefined" && "Notification" in window) {
    return Notification.permission;
  }
  return "denied";
}

export async function requestNativeNotificationPermission() {
  if (isNativePlatform()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return res?.display || "denied";
    } catch {
      return "denied";
    }
  }
  if (typeof window !== "undefined" && "Notification" in window) {
    return await Notification.requestPermission();
  }
  return "denied";
}

export async function sendImmediateNativeNotification(title, body, id = Math.floor(Date.now() % 100000) + 5000) {
  if (isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm?.display !== "granted") return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            schedule: { at: new Date(Date.now() + 900) },
            channelId: "hortaviva_daily",
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(title, { body, tag: "hv-alert" });
      return true;
    } catch {}
  }
  return false;
}

export async function ensureNotificationChannel() {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel?.({
      id: "hortaviva_daily",
      name: "Lembretes da Horta Viva",
      description: "Alertas diários de rega, meteorologia, podas e cuidados com animais",
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {}
}

export async function cancelScheduledGardenReminders() {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [
        { id: DAILY_REMINDER_ID },
        { id: WEATHER_ALERT_ID },
        { id: SEASONAL_TIP_ID },
      ],
    });
  } catch {}
}

export async function scheduleDailyGardenReminders(customPrefs = null) {
  const prefs = customPrefs ? writeReminderPrefs(customPrefs) : readReminderPrefs();
  if (!prefs.enabled) {
    await cancelScheduledGardenReminders();
    return { scheduled: false };
  }

  const perm = await requestNativeNotificationPermission();
  if (perm !== "granted") {
    writeReminderPrefs({ enabled: false });
    return { scheduled: false, permission: perm };
  }

  if (!isNativePlatform()) {
    return { scheduled: true, platform: "web" };
  }

  try {
    await ensureNotificationChannel();
    await cancelScheduledGardenReminders();

    const notifications = [
      {
        id: DAILY_REMINDER_ID,
        title: "Horta Viva 🌱 Hora de cuidar da quinta!",
        body: "Verifica a rega de hoje, as tarefas pendentes e o estado dos teus canteiros e animais.",
        schedule: {
          on: { hour: prefs.hour, minute: prefs.minute },
          repeats: true,
          allowWhileIdle: true,
        },
        channelId: "hortaviva_daily",
      },
    ];

    if (prefs.seasonalTips) {
      notifications.push({
        id: SEASONAL_TIP_ID,
        title: "✂️ Dica Agrícola da Semana — Horta Viva",
        body: "Confere o calendário lunar, as podas do mês e o planeador de canteiros para melhorar a colheita.",
        schedule: {
          on: { weekday: 7, hour: Math.min(20, prefs.hour + 1), minute: 0 },
          repeats: true,
          allowWhileIdle: true,
        },
        channelId: "hortaviva_daily",
      });
    }

    await LocalNotifications.schedule({ notifications });
    await hapticSuccess();
    return { scheduled: true, count: notifications.length };
  } catch (err) {
    console.warn("[NativeFeatures] Erro ao agendar notificações:", err);
    return { scheduled: false, error: String(err?.message || err) };
  }
}
