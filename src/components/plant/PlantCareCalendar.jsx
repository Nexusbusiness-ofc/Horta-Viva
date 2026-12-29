import { getLocalMonth } from '@/lib/regionalClimate';
import { readRegionalPreferences } from '@/lib/regionalPreferences';
import { useI18n } from "@/lib/I18nContext";
import { translatedMonth } from "@/lib/i18n";
import React, { useEffect } from "react";
import { getPlantCurasGuide, SEASON_LABEL, seasonOf } from "@/lib/careSchedule";
import { Bug, ShieldCheck, Clock, FlaskConical, X, Sprout } from "lucide-react";
import ReminderForm from "@/components/quinta/ReminderForm";
import Emoji3D from "@/components/ui/Emoji3D";
const SEASON_STYLES = {
  inverno: {
    bg: "#e0f2fe",
    fg: "#0284c7",
    label: "Inverno"
  },
  primavera: {
    bg: "#dcfce7",
    fg: "#16a34a",
    label: "Primavera"
  },
  verao: {
    bg: "#fef3c7",
    fg: "#d97706",
    label: "Verão"
  },
  outono: {
    bg: "#ffedd5",
    fg: "#ea580c",
    label: "Outono"
  }
};
export default function PlantCareCalendar({
  plant,
  onClose
}) {
  const {
    t: i18nT,
    language
  } = useI18n();

  useEffect(() => {
    if (!onClose) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!plant) return null;
  const guide = getPlantCurasGuide(plant);
  const currentMonth = getLocalMonth(new Date(), readRegionalPreferences());
  const currentSeason = seasonOf(currentMonth);
  const today = new Date().toISOString().split("T")[0];
  const monthSeason = Array.from({
    length: 12
  }, (_, i) => seasonOf(i + 1));
  const currentSeasonGuide = guide.filter(t => t.season === currentSeason);

  const content = (
    <div className="space-y-4">
      <p className="rounded-xl bg-amber-50 border border-amber-200/70 p-3 text-xs leading-relaxed text-amber-900">
        {i18nT("Referência técnica: confirma a autorização local dos produtos e o rótulo antes de qualquer aplicação.")}
      </p>
      {/* Calendário sazonal */}
      <div>
        <h3 className="text-xs font-bold text-stone-700 uppercase tracking-wide mb-2">{i18nT("🧪 Curas por estação")}</h3>
        <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">
          {i18nT(monthSeason.map((s, i) => {
          const m = i + 1;
          const isCurrent = m === currentMonth;
          const st = SEASON_STYLES[s] || {bg:"#f5f5f4",fg:"#57534e",label:s === "tropical" ? "Tropical" : s === "arid" ? "Árido" : "Clima local"};
          return <div key={m} className={`flex-1 min-w-[40px] rounded-lg p-1.5 text-center border ${isCurrent ? "border-emerald-400 ring-1 ring-emerald-300" : "border-stone-100"}`} style={{
            backgroundColor: st.bg
          }}>
                <p className="text-[10px] font-medium text-stone-400">{translatedMonth(m - 1, language, 'short')}</p>
                <p className="text-[9px] font-bold mt-0.5" style={{
              color: st.fg
            }}>{i18nT(st.label).slice(0, 3)}</p>
              </div>;
        }))}
        </div>
      </div>

      {/* Tratamentos da estação atual */}
      <div>
        <h3 className="text-xs font-bold text-stone-700 uppercase tracking-wide mb-2">{i18nT("Tratamentos preventivos · agora: ")}{i18nT(SEASON_LABEL[currentSeason] || (currentSeason === "tropical" ? "Tropical" : currentSeason === "arid" ? "Árido" : "Clima local"))}
        </h3>
        <div className="space-y-2">
          {i18nT(currentSeasonGuide.map(t => <TreatmentCard key={t.key} t={t} plant={plant} highlight today={today} />))}
          {currentSeasonGuide.length === 0 && <p className="text-xs text-stone-400 italic">{i18nT("Sem tratamentos preventivos nesta estação.")}</p>}
        </div>
      </div>

      {/* Todos os tratamentos */}
      <div>
        <h3 className="text-xs font-bold text-stone-700 uppercase tracking-wide mb-2">{i18nT("Todos os tratamentos do ano")}</h3>
        <div className="space-y-2">
          {i18nT(guide.map((t, i) => <TreatmentCard key={`${t.key}-${t.season}-${i}`} t={t} plant={plant} today={today} />))}
        </div>
      </div>

      {/* Aviso período de segurança */}
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
        <p className="text-xs text-amber-700 leading-relaxed flex items-start gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span><b>{i18nT("Período de segurança:")}</b>{i18nT(" nunca colher antes de passar o número de dias indicado em cada produto. Aplica ao entardecer e evita horas de calor.")}</span>
        </p>
      </div>
    </div>
  );

  if (!onClose) return content;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={i18nT("Curas, Adubação e Cuidados do Dia a Dia")}
    >
      <div
        className="w-full sm:max-w-xl sm:rounded-3xl rounded-t-3xl bg-[#f7faf7] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho fixo com botão fechar */}
        <div className="shrink-0 bg-gradient-to-r from-emerald-700 via-green-700 to-teal-700 text-white px-4 sm:px-5 py-3.5 flex items-center gap-3 shadow-sm">
          <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <Emoji3D item={plant} size="md" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm sm:text-base font-extrabold leading-tight truncate flex items-center gap-1.5">
              <Sprout className="w-4 h-4 text-emerald-200 shrink-0" />
              <span className="truncate">{i18nT(plant.name)}</span>
            </h2>
            <p className="text-[11px] text-emerald-100/95 truncate">
              {i18nT("Curas, Adubação e Cuidados do Dia a Dia")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={i18nT("Fechar")}
            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 active:scale-95 flex items-center justify-center text-white transition-all shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com scroll próprio */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {content}
        </div>

        {/* Rodapé fixo para fechar facilmente no telemóvel */}
        <div className="shrink-0 border-t border-stone-200/80 bg-white px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-sm font-bold transition-all"
          >
            {i18nT("Fechar")}
          </button>
        </div>
      </div>
    </div>
  );
}
function TreatmentCard({
  t,
  plant,
  highlight,
  today
}) {
  const {
    t: i18nT
  } = useI18n();
  return <div className={`bg-white rounded-xl border overflow-hidden ${highlight ? "border-emerald-200 ring-1 ring-emerald-100" : "border-stone-200/80"}`}>
      <div className="flex items-stretch">
        <div className="w-1.5 shrink-0" style={{
        background: t.color
      }} />
        <div className="flex-1 p-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">{i18nT(t.emoji)}</span>
            <span className="font-semibold text-stone-800 text-sm">{i18nT(t.label)}</span>
            {highlight && <span className="ml-auto text-[10px] font-bold text-emerald-600 bg-emerald-50 rounded-full px-2 py-0.5">{i18nT("AGORA")}</span>}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            <span className="text-xs text-stone-500">{i18nT(t.type)}</span>
            <span className="text-xs text-stone-300">·</span>
            <span className="text-xs" style={{
            color: t.color
          }}>{i18nT(SEASON_LABEL[t.season])}</span>
            {t.organic ? <span className="text-xs bg-green-50 text-green-700 rounded-full px-1.5 py-0.5 flex items-center gap-0.5">
                <ShieldCheck className="w-3 h-3" />{i18nT(" Biológico")}</span> : <span className="text-xs bg-stone-100 text-stone-500 rounded-full px-1.5 py-0.5">{i18nT("Químico")}</span>}
          </div>
          <div className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <Bug className="w-3 h-3" /> {i18nT(t.targets)}
          </div>
          <p className="text-xs text-stone-500 mt-1"><b className="text-stone-600">{i18nT("Quando:")}</b> {i18nT(t.when)}</p>
          <p className="text-xs text-stone-600 leading-relaxed mt-1">{i18nT(t.how)}</p>
          <div className="mt-1.5 text-xs text-amber-600 flex items-center gap-1">
            <Clock className="w-3 h-3" /> {i18nT(t.safetyDays)}{i18nT(" dia")}{t.safetyDays !== 1 ? i18nT("s") : i18nT("")}{i18nT(" de segurança até colher")}</div>

          {/* Produtos fitofarmacêuticos */}
          {t.products?.length > 0 && <div className="mt-2 space-y-1">
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1">
                <FlaskConical className="w-3.5 h-3.5 text-stone-500" />{i18nT(" Produtos fitofarmacêuticos")}</p>
              {i18nT(t.products.map((p, i) => <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 bg-blue-50/50 rounded-lg px-2.5 py-1.5">
                  <span className="text-xs sm:text-sm font-medium text-stone-800">{i18nT(p.name)}</span>
                  <span className="text-[11px] text-stone-400">· {i18nT(p.active)}</span>
                  <span className="ml-auto text-xs font-semibold text-blue-600 whitespace-nowrap">{i18nT(p.dose)}</span>
                </div>))}
            </div>}

          {/* Lembrete */}
          <ReminderForm treatment={t} plantName={plant.name} plantEmoji={plant.emoji} defaultDate={today} />
        </div>
      </div>
    </div>;
}
