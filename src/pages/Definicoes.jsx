import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Settings2,
  RefreshCw,
  CheckCircle2,
  DownloadCloud,
  Bell,
  Moon,
  Sun,
  Monitor,
  Send,
  Sparkles
} from 'lucide-react';
import { useRegionalPreferences } from '@/lib/RegionalPreferencesContext';
import { useAppearance } from '@/lib/AppearanceContext';
import { regionalMessage } from '@/lib/regionalMessages';
import RegionalSettingsForm from '@/components/regional/RegionalSettingsForm';
import SyncBackupModal from '@/components/quinta/SyncBackupModal';
import { subscribeAutoUpdater, checkForUpdates, applyUpdateNow } from '@/lib/autoUpdater';
import {
  readReminderPrefs,
  scheduleDailyGardenReminders,
  sendImmediateNativeNotification,
  getNativeNotificationPermission,
  hapticTap,
  hapticSuccess
} from '@/lib/nativeFeatures';
import { useToast } from '@/components/ui/use-toast';

export default function Definicoes() {
  const [showSync, setShowSync] = useState(false);
  const [updater, setUpdater] = useState(null);
  const [reminders, setReminders] = useState(readReminderPrefs);
  const [notifPerm, setNotifPerm] = useState('prompt');
  const [savingNotif, setSavingNotif] = useState(false);
  const { preferences } = useRegionalPreferences();
  const { appearance, saveAppearance } = useAppearance();
  const { toast } = useToast();
  const t = key => regionalMessage(key, preferences.language);

  useEffect(() => subscribeAutoUpdater(setUpdater), []);
  useEffect(() => {
    getNativeNotificationPermission().then(setNotifPerm).catch(() => {});
  }, []);

  const handleColorMode = mode => {
    hapticTap('light');
    saveAppearance({ ...appearance, colorMode: mode });
  };

  const handleUpdateReminders = async patch => {
    setSavingNotif(true);
    hapticTap('light');
    const next = { ...reminders, ...patch };
    setReminders(next);
    try {
      const res = await scheduleDailyGardenReminders(next);
      const perm = await getNativeNotificationPermission();
      setNotifPerm(perm);
      if (next.enabled && !res.scheduled) {
        setReminders(prev => ({ ...prev, enabled: false }));
        toast({
          title: 'Permissão de notificações necessária',
          description: 'Ativa as notificações da Horta Viva nas definições do telemóvel para receber lembretes diários.',
          variant: 'destructive'
        });
      } else if (next.enabled && res.scheduled) {
        hapticSuccess();
        toast({
          title: '🔔 Lembretes diários agendados!',
          description: `Vais receber o aviso da horta todos os dias às ${String(next.hour).padStart(2, '0')}:00.`
        });
      } else if (!next.enabled) {
        toast({
          title: 'Lembretes desativados',
          description: 'Os avisos diários agendados foram cancelados.'
        });
      }
    } finally {
      setSavingNotif(false);
    }
  };

  const handleTestNotification = async () => {
    hapticTap('medium');
    if (notifPerm !== 'granted') {
      await handleUpdateReminders({ enabled: true });
    }
    const ok = await sendImmediateNativeNotification(
      'Horta Viva 🌱 Notificação de Teste',
      'Perfeito! Os teus alertas de rega, podas e cuidados da quinta estão a funcionar.'
    );
    toast({
      title: ok ? '✅ Notificação enviada!' : 'ℹ️ Ativa primeiro as notificações',
      description: ok
        ? 'Confere a barra de notificações do teu dispositivo.'
        : 'Permite as notificações quando o sistema perguntar.'
    });
  };

  const statusLabel =
    updater?.status === 'checking'
      ? 'A verificar atualizações...'
      : updater?.status === 'downloading'
        ? `A transferir novidades (${updater.availableVersion || ''})...`
        : updater?.status === 'ready'
          ? 'Atualização pronta! Podes aplicar agora ou ao reabrir a app.'
          : updater?.status === 'error'
            ? updater.error || 'Não foi possível verificar agora.'
            : 'App atualizada automaticamente com as últimas alterações.';

  return (
    <div className="hv-page-surface min-h-screen bg-[#f5f7f2] pb-28">
      <header className="hv-app-header relative overflow-hidden text-white rounded-b-[28px] sm:rounded-b-[34px] shadow-xl shadow-emerald-950/15 border-b border-emerald-400/15">
        <div className="pointer-events-none absolute -top-16 -right-12 w-48 h-48 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto flex max-w-3xl items-center gap-3 px-4 py-4 sm:py-5">
          <Link
            to="/"
            onClick={() => hapticTap('light')}
            aria-label={t('back')}
            className="w-10 h-10 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white backdrop-blur-md active:scale-95 transition-all shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-lg sm:text-xl font-black text-white leading-tight">
              <Settings2 className="h-5 w-5 text-emerald-300 shrink-0" />
              <span className="truncate">{t('settings')}</span>
            </h1>
            <p className="mt-0.5 text-xs text-emerald-100/90 font-medium truncate">{t('subtitle')}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900">
          {t('device')}
        </div>

        {/* MODO CLARO / ESCURO / AUTOMÁTICO */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-bold text-stone-800">
                <Sparkles className="h-4 w-4 text-emerald-700" />
                Modo de Ecrã (Claro / Escuro)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Escolhe o aspeto ideal para usar a Horta Viva de dia ao sol ou à noite com conforto visual.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'light', label: 'Claro', icon: Sun, desc: 'Sol & Dia' },
              { id: 'dark', label: 'Escuro', icon: Moon, desc: 'Noite Botânica' },
              { id: 'system', label: 'Automático', icon: Monitor, desc: 'Telemóvel' }
            ].map(opt => {
              const Icon = opt.icon;
              const active = (appearance.colorMode || 'light') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleColorMode(opt.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-center transition-all active:scale-95 ${
                    active
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm ring-2 ring-emerald-500/20'
                      : 'border-stone-200 bg-stone-50/70 text-stone-600 hover:border-emerald-300'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'text-emerald-700' : 'text-stone-400'}`} />
                  <span className="text-xs font-extrabold">{opt.label}</span>
                  <span className="text-[10px] text-stone-500">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* NOTIFICAÇÕES NATIVAS AGENDADAS NO TELEMÓVEL */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-bold text-stone-800">
                <Bell className="h-4 w-4 text-emerald-700" />
                Lembretes Reais no Telemóvel
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Recebe um aviso diário no Android para não esqueceres a rega, as tarefas da horta e a dica semanal de podas.
              </p>
            </div>
            <button
              type="button"
              disabled={savingNotif}
              onClick={() => handleUpdateReminders({ enabled: !reminders.enabled })}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                reminders.enabled ? 'bg-emerald-600' : 'bg-stone-300'
              }`}
              aria-label="Ativar lembretes diários"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  reminders.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Hora do Lembrete Diário
              </label>
              <select
                value={reminders.hour}
                disabled={savingNotif}
                onChange={e => handleUpdateReminders({ hour: Number(e.target.value), enabled: true })}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold text-stone-800 outline-none focus:ring-2 focus:ring-emerald-400"
              >
                {[7, 8, 9, 10, 11, 12, 16, 17, 18, 19, 20, 21].map(h => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00 {h <= 11 ? '(Manhã)' : h <= 17 ? '(Tarde)' : '(Final do dia)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-stone-800">Dica Semanal de Podas</p>
                <p className="text-[11px] text-stone-500">Lembrete ao fim de semana</p>
              </div>
              <input
                type="checkbox"
                checked={reminders.seasonalTips}
                disabled={savingNotif}
                onChange={e => handleUpdateReminders({ seasonalTips: e.target.checked })}
                className="h-5 w-5 accent-emerald-600 rounded"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {reminders.enabled
                ? `Ativo · Todos os dias às ${String(reminders.hour).padStart(2, '0')}:00`
                : 'Desativado'}
            </span>
            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 active:scale-95 transition-all"
            >
              <Send className="h-3.5 w-3.5" />
              Testar Notificação
            </button>
          </div>
        </section>

        {/* ATUALIZAÇÕES OTA */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-bold text-stone-800">
            <RefreshCw
              className={`h-4 w-4 text-emerald-700 ${
                updater?.status === 'checking' || updater?.status === 'downloading' ? 'animate-spin' : ''
              }`}
            />
            Atualizações Automáticas (Sem Play Store)
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">
            Novos visuais, melhorias e plantações adicionadas são transferidos e aplicados sozinhos em segundo plano sempre que há internet.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-700">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {statusLabel}
            </span>
            {updater?.currentVersion && (
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">
                Versão: {updater.currentVersion}
              </span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {updater?.status === 'ready' && (
              <button
                type="button"
                onClick={() => applyUpdateNow()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm"
              >
                <DownloadCloud className="h-4 w-4" />
                Aplicar agora
              </button>
            )}
            <button
              type="button"
              onClick={() => checkForUpdates({ manual: true })}
              disabled={updater?.status === 'checking' || updater?.status === 'downloading'}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 disabled:opacity-60"
            >
              Verificar agora
            </button>
          </div>
        </section>

        {/* SINCRONIZAÇÃO GOOGLE DRIVE */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-stone-800">☁️ {t('syncTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">{t('syncBody')}</p>
          <button
            type="button"
            onClick={() => setShowSync(true)}
            className="mt-4 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white active:scale-95 transition-transform"
          >
            {t('syncManage')}
          </button>
        </section>

        <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
          <RegionalSettingsForm />
        </div>
      </main>
      <SyncBackupModal isOpen={showSync} onClose={() => setShowSync(false)} />
    </div>
  );
}
