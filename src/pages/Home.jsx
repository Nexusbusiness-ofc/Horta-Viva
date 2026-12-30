import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Filter, Sprout, Sparkles, ArrowRight, Scan, Scissors, LayoutGrid, Droplets, ChevronRight } from "lucide-react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import HomeMockupHeader from "@/components/home/HomeMockupHeader";
import MockupHeroCard from "@/components/home/MockupHeroCard";
import DailyCuriositiesCarousel from "@/components/home/DailyCuriositiesCarousel";
import CategoryFilterPills from "@/components/home/CategoryFilterPills";
import PlantCard from "@/components/plant/PlantCard";
import PlantDetail from "@/components/plant/PlantDetail";
import MonthSelector from "@/components/plant/MonthSelector";
import AIAssistant from "@/components/plant/AIAssistant";
import HomeExploreGrid from "@/components/home/HomeExploreGrid";
import OnboardingProfile from "@/components/profile/OnboardingProfile";
import { cachedList } from "@/lib/offlineCatalog";
import { ViewModeToggle, useViewMode } from "@/components/ui/ViewModeToggle";
import { getLunarPhaseInfo } from "@/lib/agronomicWisdom";
import { useSubscription } from "@/lib/subscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { useRegionalPreferences } from "@/lib/RegionalPreferencesContext";
import { useI18n, CatalogLanguageNote } from "@/lib/I18nContext";
import { getLocalMonth } from "@/lib/regionalClimate";
import WeatherCard from "@/components/weather/WeatherCard";
import RegionSummary from "@/components/regional/RegionSummary";
import MascotHomeCard from "@/components/mascot/MascotHomeCard";
import Emoji3D from "@/components/ui/Emoji3D";
import { Image } from "@/components/ui/image";
import { hapticTap } from "@/lib/nativeFeatures";

export default function Home() {
  const { preferences } = useRegionalPreferences();
  const { t, locale } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const monthName = (month) =>
    new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, month - 1, 15))
    );
  const navigate = useNavigate();
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [seasonActionFilter, setSeasonActionFilter] = useState("all"); // 'all' | 'sow_now' | 'harvest_now'
  const [selectedMonth, setSelectedMonth] = useState(0);
  const [showMonthFilter, setShowMonthFilter] = useState(false);
  const [selectedPlant, setSelectedPlant] = useState(null);
  const [aiQuery, setAiQuery] = useState(null);
  const [showProModal, setShowProModal] = useState(false);
  const [pendingTasksCount, setPendingTasksCount] = useState(1);
  const [viewMode, setViewMode] = useViewMode("hortaviva_plant_view_mode", "grid");
  const { isUltra, isPro, isPlus, isPaid } = useSubscription();

  // Separador rápido no topo: 'painel' por defeito (dashboard vivo da quinta) | 'catalogo'
  const [activeHomeTab, setActiveHomeTab] = useState(
    searchParams.get("tab") === "catalogo" ? "catalogo" : "painel"
  );

  useEffect(() => {
    cachedList("plants", () => base44.entities.Plant.list())
      .then(setPlants)
      .finally(() => setLoading(false));

    base44.entities.Planting.list("-planted_date")
      .then((plantings) => {
        if (plantings && plantings.length > 0) {
          setPendingTasksCount(Math.min(plantings.length, 9));
        }
      })
      .catch(() => {});
  }, []);

  const currentMonth = getLocalMonth(new Date(), preferences);

  // Contadores rápidos e destaque sazonal para o mês atual
  const sowNowPlants = useMemo(
    () => plants.filter((p) => (p.sow_months || []).includes(currentMonth)),
    [plants, currentMonth]
  );
  const sowNowCount = sowNowPlants.length;
  const harvestNowCount = useMemo(
    () => plants.filter((p) => (p.harvest_months || []).includes(currentMonth)).length,
    [plants, currentMonth]
  );

  // Filtragem de plantas por pesquisa, categoria, ação sazonal e mês
  const visiblePlants = useMemo(() => {
    let list = plants;

    // Filtro de pesquisa por texto
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return list.filter(
        (p) =>
          (p.name || "").toLowerCase().includes(q) ||
          t(p.name || "").toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.sow_instructions || "").toLowerCase().includes(q) ||
          (p.care_instructions || "").toLowerCase().includes(q)
      );
    }

    // Filtro por categoria
    if (activeCategory !== "all") {
      list = list.filter((p) => {
        const catName = (p.category || "").toLowerCase();
        const pName = (p.name || "").toLowerCase();
        if (activeCategory === "hortalicas") {
          return (
            catName.includes("hortaliça") ||
            catName.includes("hortalica") ||
            catName.includes("folha") ||
            pName.includes("alface") ||
            pName.includes("couve") ||
            pName.includes("espinafre") ||
            pName.includes("agrião") ||
            pName.includes("agriao")
          );
        }
        if (activeCategory === "frutos") {
          return (
            catName.includes("fruto") ||
            pName.includes("tomate") ||
            pName.includes("pimento") ||
            pName.includes("pepino") ||
            pName.includes("morango")
          );
        }
        if (activeCategory === "legumes") {
          return (
            catName.includes("legume") ||
            pName.includes("feijão") ||
            pName.includes("feijao") ||
            pName.includes("fava") ||
            pName.includes("ervilha") ||
            pName.includes("grão") ||
            pName.includes("tremoço") ||
            pName.includes("tremoco") ||
            pName.includes("amendoim") ||
            pName.includes("lentilha")
          );
        }
        if (activeCategory === "raizes") {
          return (
            catName.includes("raiz") ||
            catName.includes("tubérculo") ||
            catName.includes("tuberculo") ||
            pName.includes("cenoura") ||
            pName.includes("rabanete") ||
            pName.includes("alho") ||
            pName.includes("batata")
          );
        }
        if (activeCategory === "aromaticas") {
          return (
            catName.includes("aromática") ||
            catName.includes("aromatica") ||
            catName.includes("erva") ||
            pName.includes("salsa") ||
            pName.includes("coentros") ||
            pName.includes("alecrim") ||
            pName.includes("manjericão") ||
            pName.includes("salva")
          );
        }
        return true;
      });
    }

    // Filtro rápido "Semear Agora" / "Colher Agora"
    if (seasonActionFilter === "sow_now") {
      list = list.filter((p) => (p.sow_months || []).includes(currentMonth));
    } else if (seasonActionFilter === "harvest_now") {
      list = list.filter((p) => (p.harvest_months || []).includes(currentMonth));
    }

    // Filtro opcional por mês específico
    if (selectedMonth !== 0) {
      list = list.filter(
        (p) =>
          (p.sow_months || []).includes(selectedMonth) ||
          (p.plant_months || []).includes(selectedMonth) ||
          (p.harvest_months || []).includes(selectedMonth)
      );
    }

    return list;
  }, [plants, searchQuery, activeCategory, seasonActionFilter, selectedMonth, currentMonth, t]);

  const handleCategorySelect = (cat) => {
    if (cat.isSpecialLink) {
      navigate(cat.isSpecialLink);
      return;
    }
    setActiveCategory(cat.id);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
  };

  const handleSearchChange = (query) => {
    setSearchQuery(query);
    if (query.trim() && activeHomeTab !== "catalogo") {
      setActiveHomeTab("catalogo");
    }
  };

  const handleGoToAI = (text) => {
    if (text && text.trim()) {
      setAiQuery(text.trim());
      setSearchQuery("");
    }
    const el = document.getElementById("assistente-ia");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        const input = el.querySelector("input");
        if (input) input.focus();
      }, 500);
    }
  };

  const isSearching = searchQuery.trim().length > 0;
  const todayMoon = useMemo(() => getLunarPhaseInfo(new Date()), []);
  const currentMonthFormatted = (() => {
    const raw = monthName(currentMonth);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  })();

  return (
    <div className="hv-page-surface min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-[#f3f8f4] via-[#f7faf7] to-[#f4f7f3] text-stone-800">
      {/* 1. Topo Verde Floresta Arredondado com Barra de Pesquisa em Pílula */}
      <HomeMockupHeader
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onClearSearch={handleClearSearch}
        onGoToAI={handleGoToAI}
        pendingTasksCount={pendingTasksCount}
      />

      {/* Conteúdo Principal */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-28 space-y-5">
        {/* Barra de 4 Atalhos Rápidos de 1 Toque (sempre visíveis e intuitivos) */}
        <section aria-label={t("Atalhos Rápidos")} className="grid grid-cols-4 gap-2 sm:gap-3">
          {[
            {
              to: "/identificar",
              label: "Foto IA",
              sub: "Identificar",
              icon: Scan,
              bg: "from-emerald-500 to-teal-600",
              ring: "ring-emerald-500/20"
            },
            {
              to: "/podas-mondas",
              label: "Podas 3D",
              sub: "Guias 3D",
              icon: Scissors,
              bg: "from-green-600 to-emerald-700",
              ring: "ring-green-500/20"
            },
            {
              to: "/planeador",
              label: "Planeador",
              sub: "Canteiros",
              icon: LayoutGrid,
              bg: "from-teal-600 to-cyan-700",
              ring: "ring-teal-500/20"
            },
            {
              to: "/tarefas-hoje",
              label: "Tarefas",
              sub: "Hoje",
              icon: Droplets,
              bg: "from-sky-500 to-blue-600",
              ring: "ring-sky-500/20",
              badge: pendingTasksCount > 0 ? (pendingTasksCount > 9 ? "9+" : pendingTasksCount) : null
            }
          ].map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                onClick={() => hapticTap("light")}
                className="group relative flex flex-col items-center justify-center gap-1.5 rounded-2xl sm:rounded-3xl bg-white border border-stone-200/80 p-2.5 sm:p-3.5 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all text-center"
              >
                <div className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${action.bg} text-white flex items-center justify-center shadow-sm ring-4 ${action.ring} group-hover:scale-105 transition-transform`}>
                  <Icon className="w-5 h-5" />
                  {action.badge && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-white shadow-xs">
                      {action.badge}
                    </span>
                  )}
                </div>
                <div className="min-w-0 w-full">
                  <p className="text-[11px] sm:text-xs font-extrabold text-stone-800 leading-tight truncate">
                    {t(action.label)}
                  </p>
                  <p className="text-[10px] text-stone-400 font-medium leading-tight truncate hidden sm:block mt-0.5">
                    {t(action.sub)}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>

        {/* Alternador Rápido no Topo: Painel da Quinta vs. Catálogo */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 bg-white/95 backdrop-blur-md p-1.5 rounded-2xl sm:rounded-3xl border border-emerald-900/10 shadow-xs max-w-lg mx-auto overflow-hidden">
          <button
            type="button"
            onClick={() => { hapticTap("light"); setActiveHomeTab("painel"); }}
            className={`min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-4 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-black transition-all ${
              activeHomeTab === "painel"
                ? "bg-gradient-to-r from-emerald-700 via-green-700 to-teal-800 text-white shadow-md shadow-emerald-900/20"
                : "text-stone-600 hover:text-emerald-800 hover:bg-emerald-50/50"
            }`}
          >
            <span>🏡</span>
            <span className="truncate">{t("Painel da Quinta")}</span>
          </button>

          <button
            type="button"
            onClick={() => { hapticTap("light"); setActiveHomeTab("catalogo"); }}
            className={`min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-4 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-black transition-all ${
              activeHomeTab === "catalogo"
                ? "bg-gradient-to-r from-emerald-700 via-green-700 to-teal-800 text-white shadow-md shadow-emerald-900/20"
                : "text-stone-600 hover:text-emerald-800 hover:bg-emerald-50/50"
            }`}
          >
            <span>🌱</span>
            <span className="truncate">{t("Catálogo")}</span>
            <span
              className={`shrink-0 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-black ${
                activeHomeTab === "catalogo"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {visiblePlants.length}
            </span>
          </button>
        </div>

        {/* =========================================================================
            MODO 1: CATÁLOGO DE CULTURAS (Imediato no 1.º Ecrã!)
            ========================================================================= */}
        {activeHomeTab === "catalogo" && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Barra Compacta de Estado (Clima + Lua + Região) numa linha única */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-hide text-xs">
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-emerald-200/80 text-stone-700 font-bold shadow-2xs">
                  <span>📍</span>
                  <span className="truncate">{preferences.region || "Portugal"}</span>
                </span>
                <Link
                  to="/sabedoria-agricola"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-emerald-200/80 hover:border-emerald-300 text-stone-700 hover:text-emerald-800 font-bold shadow-2xs transition-all"
                  title={t("Fase Lunar de Hoje")}
                >
                  <span>{todayMoon.emoji}</span>
                  <span className="truncate">
                    {t(todayMoon.name)} · {todayMoon.illumination}%
                  </span>
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setActiveHomeTab("painel")}
                className="shrink-0 text-[11px] font-extrabold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1"
              >
                <span>{t("Ver Clima & Painel da Quinta")}</span>
                <span>➔</span>
              </button>
            </div>

            {/* Cabeçalho do Catálogo + Filtros */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-emerald-200/70 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 text-white flex items-center justify-center shadow-sm shadow-emerald-200">
                    <Sprout className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-black text-stone-800 leading-none">
                        {t("Catálogo de Alimentos")}
                      </h2>
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {visiblePlants.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 font-medium mt-0.5">
                      {t("Calendários de sementeira, plantação, colheita e cuidados")}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMonthFilter((prev) => !prev)}
                    className={`text-xs font-extrabold px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition-all ${
                      selectedMonth !== 0 || showMonthFilter
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-stone-50 hover:bg-emerald-50 text-stone-700 border-stone-200"
                    }`}
                    title={t("Filtrar por mês do ano")}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>{selectedMonth === 0 ? t("Filtrar Mês") : monthName(selectedMonth)}</span>
                  </button>

                  <ViewModeToggle mode={viewMode} onChange={setViewMode} />
                </div>
              </div>

              {/* Pílulas de Ação Rápida do Mês Atual (Semear Agora / Colher Agora) */}
              {!isSearching && (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
                  <button
                    type="button"
                    onClick={() => setSeasonActionFilter("all")}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                      seasonActionFilter === "all"
                        ? "bg-stone-900 text-white border-stone-900 shadow-2xs"
                        : "bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    <span>📋</span>
                    <span>{t("Todas as épocas")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSeasonActionFilter((prev) => (prev === "sow_now" ? "all" : "sow_now"))
                    }
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                      seasonActionFilter === "sow_now"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-200"
                        : "bg-emerald-50/80 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80"
                    }`}
                  >
                    <span>🌱</span>
                    <span>
                      {t("Semear em")} {currentMonthFormatted}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        seasonActionFilter === "sow_now"
                          ? "bg-white/25 text-white"
                          : "bg-emerald-200/80 text-emerald-900"
                      }`}
                    >
                      {sowNowCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSeasonActionFilter((prev) =>
                        prev === "harvest_now" ? "all" : "harvest_now"
                      )
                    }
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                      seasonActionFilter === "harvest_now"
                        ? "bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-200"
                        : "bg-amber-50/80 text-amber-900 border-amber-200 hover:bg-amber-100/80"
                    }`}
                  >
                    <span>🧺</span>
                    <span>
                      {t("Colher em")} {currentMonthFormatted}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        seasonActionFilter === "harvest_now"
                          ? "bg-white/25 text-white"
                          : "bg-amber-200/80 text-amber-900"
                      }`}
                    >
                      {harvestNowCount}
                    </span>
                  </button>
                </div>
              )}

              {/* Pílulas de Categorias */}
              {!isSearching && (
                <CategoryFilterPills
                  activeCategory={activeCategory}
                  onSelectCategory={handleCategorySelect}
                />
              )}

              {/* Seletor de Mês Expansível */}
              {showMonthFilter && (
                <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200/80 animate-in fade-in duration-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-stone-700">
                      📅 {t("Época de plantio / colheita:")}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedMonth(currentMonth)}
                        className="text-[11px] font-extrabold text-emerald-700 hover:underline"
                      >
                        {t("Mês atual")} ({monthName(currentMonth)})
                      </button>
                      {selectedMonth !== 0 && (
                        <button
                          onClick={() => setSelectedMonth(0)}
                          className="text-[11px] text-stone-600 font-bold hover:underline"
                        >
                          {t("Ver todos")}
                        </button>
                      )}
                    </div>
                  </div>
                  <MonthSelector selectedMonth={selectedMonth} onSelect={setSelectedMonth} />
                </div>
              )}
            </div>

            <CatalogLanguageNote />

            {/* Grelha de Plantas */}
            {loading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
              </div>
            ) : visiblePlants.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-3xl border border-stone-200/70 p-6 shadow-2xs">
                <div className="text-4xl mb-2">🌿</div>
                <p className="text-sm font-bold text-stone-700">
                  {t("Nenhum alimento encontrado nesta categoria.")}
                </p>
                <button
                  onClick={() => {
                    setActiveCategory("all");
                    setSeasonActionFilter("all");
                    setSelectedMonth(0);
                    setSearchQuery("");
                  }}
                  className="mt-3 text-xs text-emerald-700 font-extrabold underline"
                >
                  {t("Limpar filtros e ver todas as plantas")}
                </button>
              </div>
            ) : (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
                }
              >
                {visiblePlants.map((p) => (
                  <PlantCard
                    key={p.id}
                    plant={p}
                    onClick={() => setSelectedPlant(p)}
                    compact={viewMode === "grid"}
                  />
                ))}
              </div>
            )}

            {/* Banner de atalho para o Painel da Quinta */}
            <div className="mt-8 bg-gradient-to-r from-emerald-800 via-green-800 to-teal-900 rounded-3xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg border border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-3xl shrink-0">
                  🏡
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black leading-tight">
                    {t("Queres consultar o tempo e o estado da quinta?")}
                  </h3>
                  <p className="text-xs text-emerald-200/90 mt-0.5">
                    {t("Acede à meteorologia detalhada, fase da lua, mascote e curiosidades")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveHomeTab("painel")}
                className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-black shadow-md shrink-0 transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>{t("Abrir Painel da Quinta")}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODO 2: PAINEL DA QUINTA & FERRAMENTAS (Ecrã Inicial Vivo & Intuitivo)
            ========================================================================= */}
        {activeHomeTab === "painel" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Painel Bento Superior: Clima, Região, Destaque e Mascote */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-between gap-3">
                <RegionSummary />
                <MockupHeroCard />
              </div>
              <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                <WeatherCard compact />
                <MascotHomeCard />
              </div>
            </div>

            {/* Carrossel Horizontal: O Que Semear Este Mês */}
            {sowNowPlants.length > 0 && (
              <section aria-label={t("Semear este mês")} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-xl bg-emerald-100 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
                      <Sprout className="w-4 h-4" />
                    </div>
                    <h2 className="text-sm sm:text-base font-black text-stone-800 tracking-tight truncate">
                      {t("Semear em")} {currentMonthFormatted}
                    </h2>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                      {sowNowCount}
                    </span>
                  </div>
                  <Link
                    to="/catalogo"
                    onClick={() => hapticTap("light")}
                    className="shrink-0 inline-flex items-center gap-0.5 text-xs font-extrabold text-emerald-700 hover:underline"
                  >
                    <span>{t("Ver todas")}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-hide snap-x snap-mandatory">
                  {sowNowPlants.slice(0, 10).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { hapticTap("light"); setSelectedPlant(p); }}
                      className="snap-start shrink-0 w-36 sm:w-40 text-left group rounded-2xl bg-white border border-stone-200/80 overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                        {p.image_url ? (
                          <Image
                            src={p.image_url}
                            fittingType="fill"
                            alt={t(p.name)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-emerald-50">
                            <Emoji3D item={p} size="lg" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        <span className="absolute top-2 left-2 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-600/95 text-white shadow-xs">
                          🌱 {t("Semear")}
                        </span>
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-extrabold text-stone-800 truncate group-hover:text-emerald-700 transition-colors">
                          {t(p.name)}
                        </p>
                        <p className="text-[10px] text-stone-500 truncate mt-0.5">
                          {t(p.category)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Grelha em Destaque: 6 Áreas da App com Imagens Representativas */}
            <HomeExploreGrid />

            {/* Painel Interativo: Fase Lunar de Hoje + Centro de Sabedoria Agrícola */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <Link
                to="/sabedoria-agricola"
                className={`lg:col-span-5 rounded-3xl bg-gradient-to-br ${todayMoon.bg} text-white p-5 shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 border border-white/15`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-13 h-13 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center text-3xl shrink-0">
                      {todayMoon.emoji}
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20 text-emerald-100">
                        {t("Calendário Lunar de Hoje")} · {todayMoon.illumination}%
                      </span>
                      <h3 className="text-lg sm:text-xl font-black mt-0.5 leading-tight">
                        {t(todayMoon.name)}
                      </h3>
                      <p className="text-[11px] text-emerald-100/90">{t(todayMoon.sapFlow)}</p>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-white/90 leading-relaxed line-clamp-2">
                  {t(todayMoon.bestFor)}
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-white/15 text-xs font-extrabold text-amber-300">
                  <span>{t(todayMoon.recommendedTasks[0])}</span>
                  <span>{t("Ver 28 dias ➔")}</span>
                </div>
              </Link>

              <div className="lg:col-span-7 rounded-3xl bg-white border border-emerald-900/12 p-5 shadow-sm flex flex-col justify-between gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      ✨ {t("Novo · Ferramentas Avançadas")}
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-stone-800 mt-1">
                      🧭 {t("Centro de Sabedoria Agrícola")}
                    </h3>
                  </div>
                  <Link
                    to="/sabedoria-agricola"
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-xs transition-all shrink-0"
                  >
                    {t("Abrir Tudo ➔")}
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { emoji: "🤝", title: "Consociação", desc: "Plantas Amigas vs. Evitar" },
                    { emoji: "🌙", title: "Lua Agrícola", desc: "Fases de sementeira e poda" },
                    { emoji: "🔄", title: "Rotação 4 Anos", desc: "Saúde e azoto do solo" },
                    { emoji: "📐", title: "Calc. Canteiro", desc: "Quantas plantas cabem" },
                    { emoji: "🧪", title: "Caldas Bio", desc: "Urtiga, Bordalesa, Alho" },
                    { emoji: "🧺", title: "Diário & €", desc: "Colheitas e poupança" }
                  ].map((feat, i) => (
                    <Link
                      key={i}
                      to="/sabedoria-agricola"
                      className="rounded-2xl bg-stone-50 hover:bg-emerald-50/70 border border-stone-200/80 hover:border-emerald-300 p-2.5 transition-all flex items-start gap-2"
                    >
                      <span className="text-lg leading-none mt-0.5">{feat.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-stone-800 truncate">{t(feat.title)}</p>
                        <p className="text-[10px] text-stone-500 truncate">{t(feat.desc)}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {/* Carrossel Horizontal: Curiosidades Diárias da Horta */}
            <DailyCuriositiesCarousel />
          </div>
        )}

        {/* Assistente IA Integrado */}
        <section
          id="assistente-ia"
          className="bg-gradient-to-br from-white via-emerald-50/30 to-teal-50/30 rounded-3xl p-4 sm:p-6 border border-emerald-200/80 shadow-sm scroll-mt-20 mt-6"
        >
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4.5 h-4.5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-stone-800 leading-none">
                {t("Assistente Agrónomo IA")}
              </h2>
              <p className="text-[11px] text-stone-500 font-medium mt-0.5">
                {t("Tira dúvidas sobre cultivo, pragas, rega e calendário regional")}
              </p>
            </div>
          </div>
          <AIAssistant query={aiQuery} plants={plants} onClearQuery={() => setAiQuery(null)} />
        </section>
      </main>

      {/* Rodapé suave */}
      <footer className="text-center pt-2 pb-24 text-xs text-stone-400 font-medium">
        <span>🌱 Horta Viva — {t("Cultiva com sabedoria")}</span>
      </footer>

      {/* Modal de Detalhes da Planta ao Clicar */}
      {selectedPlant && (
        <PlantDetail plant={selectedPlant} onClose={() => setSelectedPlant(null)} />
      )}

      {/* Modal Pro */}
      <UpgradeModal
        isOpen={showProModal}
        onClose={() => setShowProModal(false)}
        reason="home"
      />

      <OnboardingProfile />
    </div>
  );
}
