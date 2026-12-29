import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { applyUpdateNow, subscribeAutoUpdater } from '@/lib/autoUpdater';
import { useI18n } from '@/lib/I18nContext';

export default function AutoUpdateBanner() {
  const { t } = useI18n();
  const [updaterState, setUpdaterState] = useState(null);
  const [dismissedVersion, setDismissedVersion] = useState(null);

  useEffect(() => {
    return subscribeAutoUpdater(setUpdaterState);
  }, []);

  if (!updaterState || updaterState.platform !== 'android') return null;
  if (updaterState.status !== 'ready') return null;
  if (dismissedVersion && dismissedVersion === updaterState.availableVersion) return null;

  return (
    <div className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-50 animate-in fade-in slide-in-from-top-3 duration-300">
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-white/95 p-3 shadow-xl backdrop-blur-md">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <RefreshCw className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-stone-800 leading-tight">
            {t('Nova atualização pronta')}
          </p>
          <p className="text-[11px] text-stone-500 leading-snug mt-0.5">
            {t('Será aplicada sozinha ao reabrir, ou já agora.')}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => applyUpdateNow()}
            className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm active:scale-95 transition-all"
          >
            {t('Atualizar')}
          </button>
          <button
            type="button"
            onClick={() => setDismissedVersion(updaterState.availableVersion)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label={t('Fechar')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
