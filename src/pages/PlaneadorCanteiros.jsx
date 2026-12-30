import React, { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Grid3X3,
  Plus,
  Trash2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Share2,
  RotateCcw,
  Leaf,
  Search,
  Recycle,
  X,
  Wand2
} from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import NavigationDrawer from "@/components/home/NavigationDrawer";
import { DEFAULT_PLANTS } from "@/lib/plantsData";
import { getPlantAgronomyProfile, ROTATION_GROUPS } from "@/lib/agronomicWisdom";
import { hapticTap, hapticSuccess, hapticWarning, shareContent } from "@/lib/nativeFeatures";
import { useToast } from "@/components/ui/use-toast";

const STORAGE_KEY = "hortaviva_bed_planner_v1";

const GRID_SIZES = [
  { id: "3x3", label: "3 × 3 (9 m²)", cols: 3, rows: 3 },
  { id: "4x3", label: "4 × 3 (12 m²)", cols: 4, rows: 3 },
  { id: "4x4", label: "4 × 4 (16 m²)", cols: 4, rows: 4 },
  { id: "5x3", label: "5 × 3 (15 m²)", cols: 5, rows: 3 },
];

const PRESET_LAYOUTS = [
  {
    name: "Verão Mediterrânico",
    emoji: "☀️",
    cols: 4,
    rows: 3,
    names: ["Tomate", "Manjericão", "Cenoura", "Alface", "Pimento", "Manjericão", "Cebola", "Cenoura", "Tomate", "Salsa", "Alho", "Rabanete"],
  },
  {
    name: "Três Irmãs + Aromáticas",
    emoji: "🌽",
    cols: 3,
    rows: 3,
    names: ["Milho", "Feijão", "Milho", "Abóbora", "Feijão", "Abóbora", "Manjericão", "Cenoura", "Alface"],
  },
  {
    name: "Horta de Inverno",
    emoji: "❄️",
    cols: 4,
    rows: 3,
    names: ["Couve-galega", "Fava", "Alecrim", "Alho", "Espinafre", "Fava", "Alho-porro", "Cenoura", "Couve-flor", "Ervilha", "Alface", "Rabanete"],
  },
];

const COMPOST_MATERIALS = [
  { id: "kitchen", name: "Restos de frutas e legumes", type: "green", cn: 18, emoji: "🥕" },
  { id: "grass", name: "Aparas de relva fresca", type: "green", cn: 15, emoji: "🌿" },
  { id: "coffee", name: "Borras de café", type: "green", cn: 20, emoji: "☕" },
  { id: "manure", name: "Estrume de galinha / quinta", type: "green", cn: 10, emoji: "🐔" },
  { id: "leaves", name: "Folhas secas de outono", type: "brown", cn: 60, emoji: "🍂" },
  { id: "straw", name: "Palha seca / feno", type: "brown", cn: 75, emoji: "🌾" },
  { id: "cardboard", name: "Cartão sem tinta rasgado", type: "brown", cn: 150, emoji: "📦" },
  { id: "woodchips", name: "Ramos triturados / serradura", type: "brown", cn: 110, emoji: "🪵" },
];

function findPlantByName(name) {
  const q = String(name || "").toLowerCase();
  return (
    DEFAULT_PLANTS.find((p) => p.name.toLowerCase() === q) ||
    DEFAULT_PLANTS.find((p) => p.name.toLowerCase().includes(q)) ||
    null
  );
}

function defaultBeds() {
  const preset = PRESET_LAYOUTS[0];
  const cells = preset.names.map((n) => findPlantByName(n)?.id || null);
  return [
    {
      id: "bed_1",
      name: "Canteiro Principal",
      cols: preset.cols,
      rows: preset.rows,
      cells,
    },
  ];
}

function loadBeds() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(raw) && raw.length > 0) return raw;
  } catch {}
  return defaultBeds();
}

function checkPairRelation(plantA, plantB) {
  if (!plantA || !plantB || plantA.id === plantB.id) return { status: "neutral", reason: "" };
  const profA = getPlantAgronomyProfile(plantA);
  const profB = getPlantAgronomyProfile(plantB);
  const nameA = (plantA.name || "").toLowerCase();
  const nameB = (plantB.name || "").toLowerCase();

  const badAB = (profA.bad || []).find(
    (b) => b.id === plantB.id || nameB.includes((b.name || "").toLowerCase()) || (b.name || "").toLowerCase().includes(nameB)
  );
  if (badAB) return { status: "bad", reason: badAB.reason || `${plantA.name} e ${plantB.name} competem ou atraem pragas comuns.` };

  const badBA = (profB.bad || []).find(
    (b) => b.id === plantA.id || nameA.includes((b.name || "").toLowerCase()) || (b.name || "").toLowerCase().includes(nameA)
  );
  if (badBA) return { status: "bad", reason: badBA.reason || `${plantB.name} e ${plantA.name} não devem ficar lado a lado.` };

  const goodAB = (profA.good || []).find(
    (g) => g.id === plantB.id || nameB.includes((g.name || "").toLowerCase()) || (g.name || "").toLowerCase().includes(nameB)
  );
  if (goodAB) return { status: "good", reason: goodAB.reason || `${plantA.name} + ${plantB.name} formam uma excelente consociação!` };

  const goodBA = (profB.good || []).find(
    (g) => g.id === plantA.id || nameA.includes((g.name || "").toLowerCase()) || (g.name || "").toLowerCase().includes(nameA)
  );
  if (goodBA) return { status: "good", reason: goodBA.reason || `${plantB.name} beneficia ${plantA.name}.` };

  return { status: "neutral", reason: "" };
}

export default function PlaneadorCanteiros() {
  const { t: i18nT } = useI18n();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("grid"); // 'grid' | 'compost'
  const [beds, setBeds] = useState(loadBeds);
  const [activeBedId, setActiveBedId] = useState(() => loadBeds()[0]?.id || "bed_1");
  const [selectedCell, setSelectedCell] = useState(null);
  const [plantQuery, setPlantQuery] = useState("");
  const [compostBuckets, setCompostBuckets] = useState({
    kitchen: 2,
    grass: 1,
    coffee: 1,
    manure: 0,
    leaves: 2,
    straw: 1,
    cardboard: 0,
    woodchips: 0,
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(beds));
    } catch {}
  }, [beds]);

  const activeBed = beds.find((b) => b.id === activeBedId) || beds[0];
  const plantsById = useMemo(() => {
    const map = new Map();
    for (const p of DEFAULT_PLANTS) map.set(p.id, p);
    return map;
  }, []);

  const filteredPlants = useMemo(() => {
    const q = plantQuery.trim().toLowerCase();
    if (!q) return DEFAULT_PLANTS;
    return DEFAULT_PLANTS.filter(
      (p) =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q)
    );
  }, [plantQuery]);

  // Análise em tempo real de vizinhança (consociação) e rotação de culturas
  const analysis = useMemo(() => {
    if (!activeBed) return { cellStatus: [], synergies: [], conflicts: [], score: 100, rotationCounts: {} };
    const { cols, rows, cells } = activeBed;
    const cellStatus = cells.map(() => ({ good: 0, bad: 0, notes: [] }));
    const synergies = [];
    const conflicts = [];
    const seenPairs = new Set();
    const rotationCounts = {};

    for (let idx = 0; idx < cells.length; idx++) {
      const pA = plantsById.get(cells[idx]);
      if (!pA) continue;
      const prof = getPlantAgronomyProfile(pA);
      const rotKey = prof.rotationGroup?.id || "folhas";
      rotationCounts[rotKey] = (rotationCounts[rotKey] || 0) + 1;

      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const neighbors = [];
      if (c + 1 < cols) neighbors.push(idx + 1);
      if (r + 1 < rows) neighbors.push(idx + cols);

      for (const nIdx of neighbors) {
        const pB = plantsById.get(cells[nIdx]);
        if (!pB) continue;
        const rel = checkPairRelation(pA, pB);
        const pairKey = [pA.name, pB.name].sort().join("|");
        if (rel.status === "good") {
          cellStatus[idx].good += 1;
          cellStatus[nIdx].good += 1;
          if (!seenPairs.has("G:" + pairKey)) {
            seenPairs.add("G:" + pairKey);
            synergies.push({ a: pA, b: pB, reason: rel.reason });
          }
        } else if (rel.status === "bad") {
          cellStatus[idx].bad += 1;
          cellStatus[nIdx].bad += 1;
          if (!seenPairs.has("B:" + pairKey)) {
            seenPairs.add("B:" + pairKey);
            conflicts.push({ a: pA, b: pB, reason: rel.reason });
          }
        }
      }
    }

    const filled = cells.filter(Boolean).length;
    const rawScore = filled === 0 ? 100 : Math.max(20, Math.min(100, 75 + synergies.length * 8 - conflicts.length * 22));
    return { cellStatus, synergies, conflicts, score: rawScore, rotationCounts, filled };
  }, [activeBed, plantsById]);

  const dominantRotation = useMemo(() => {
    const entries = Object.entries(analysis.rotationCounts || {});
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return ROTATION_GROUPS[entries[0][0]] || null;
  }, [analysis.rotationCounts]);

  const updateActiveBed = (updater) => {
    setBeds((prev) => prev.map((b) => (b.id === activeBed.id ? updater(b) : b)));
  };

  const assignPlantToCell = (plantId) => {
    if (selectedCell === null) return;
    hapticTap("light");
    updateActiveBed((b) => {
      const nextCells = [...b.cells];
      nextCells[selectedCell] = plantId;
      return { ...b, cells: nextCells };
    });
    setSelectedCell(null);
    setPlantQuery("");
  };

  const resizeBed = (cols, rows) => {
    hapticTap("medium");
    updateActiveBed((b) => {
      const nextCells = Array.from({ length: cols * rows }, (_, i) => b.cells[i] || null);
      return { ...b, cols, rows, cells: nextCells };
    });
    setSelectedCell(null);
  };

  const applyPreset = (preset) => {
    hapticSuccess();
    const cells = preset.names.map((n) => findPlantByName(n)?.id || null);
    updateActiveBed((b) => ({
      ...b,
      cols: preset.cols,
      rows: preset.rows,
      cells,
    }));
    toast({
      title: `✨ Modelo «${preset.name}» aplicado!`,
      description: "As plantas foram distribuídas com consociações equilibradas.",
    });
  };

  const addNewBed = () => {
    hapticTap("medium");
    const newId = `bed_${Date.now()}`;
    const nextBed = {
      id: newId,
      name: `Canteiro ${beds.length + 1}`,
      cols: 3,
      rows: 3,
      cells: Array(9).fill(null),
    };
    setBeds((prev) => [...prev, nextBed]);
    setActiveBedId(newId);
  };

  const deleteBed = (id) => {
    if (beds.length <= 1) return;
    hapticWarning();
    const remaining = beds.filter((b) => b.id !== id);
    setBeds(remaining);
    setActiveBedId(remaining[0].id);
  };

  const handleShareBed = async () => {
    const lines = [];
    for (let r = 0; r < activeBed.rows; r++) {
      const rowItems = [];
      for (let c = 0; c < activeBed.cols; c++) {
        const p = plantsById.get(activeBed.cells[r * activeBed.cols + c]);
        rowItems.push(p ? `${p.emoji || "🌱"} ${p.name}` : "⬜ Vazio");
      }
      lines.push(rowItems.join(" | "));
    }
    const text = `🌱 ${activeBed.name} (${activeBed.cols}×${activeBed.rows} — Harmonia ${analysis.score}%)\n\n${lines.join("\n")}\n\nCriado na app Horta Viva`;
    const res = await shareContent({ title: `Plano de Horta — ${activeBed.name}`, text });
    if (res.method === "clipboard") {
      toast({ title: "Plano copiado! 📋", description: "Cola no WhatsApp ou notas para partilhares." });
    }
  };

  // Cálculo da relação Carbono/Azoto (C:N) da Compostagem
  const compostStats = useMemo(() => {
    let totalBuckets = 0;
    let weightedCN = 0;
    let greens = 0;
    let browns = 0;
    for (const m of COMPOST_MATERIALS) {
      const qty = Number(compostBuckets[m.id] || 0);
      if (qty > 0) {
        totalBuckets += qty;
        weightedCN += qty * m.cn;
        if (m.type === "green") greens += qty;
        else browns += qty;
      }
    }
    const ratio = totalBuckets > 0 ? Math.round(weightedCN / totalBuckets) : 0;
    let status = "empty";
    let advice = "Adiciona baldes de materiais verdes e castanhos para calcular a mistura perfeita.";
    if (totalBuckets > 0) {
      if (ratio >= 25 && ratio <= 35) {
        status = "ideal";
        advice = "Mistura de ouro! Vai aquecer rápido, sem maus cheiros e criar composto rico em 2–3 meses.";
      } else if (ratio < 25) {
        status = "too_green";
        advice = "Demasiado azoto (húmido/cheiro forte). Junta mais folhas secas, palha ou cartão rasgado.";
      } else {
        status = "too_brown";
        advice = "Demasiado carbono (decomposição lenta). Junta restos de cozinha, borras de café ou relva fresca.";
      }
    }
    return { totalBuckets, ratio, greens, browns, status, advice };
  }, [compostBuckets]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-emerald-50/70 via-stone-50 to-lime-50/50 pb-28">
      {/* Header */}
      <header className="hv-app-header sticky top-0 z-30 text-white shadow-lg border-b border-emerald-400/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center gap-3">
          <Link
            to="/"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-all active:scale-95"
            aria-label={i18nT("Voltar")}
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-black leading-none truncate flex items-center gap-2">
              <span>🗺️</span>
              <span>{i18nT("Planeador de Canteiros")}</span>
            </h1>
            <p className="text-[11px] sm:text-xs text-emerald-200 font-medium truncate mt-0.5">
              {i18nT("Consociação ao vivo, rotação a 4 anos e compostagem")}
            </p>
          </div>
          <button
            type="button"
            onClick={handleShareBed}
            className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline">{i18nT("Partilhar")}</span>
          </button>
          <NavigationDrawer triggerClassName="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white transition-colors" />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Separadores */}
        <div className="grid grid-cols-2 gap-1.5 bg-white/90 p-1.5 rounded-2xl border border-emerald-900/10 shadow-xs">
          <button
            type="button"
            onClick={() => { hapticTap("light"); setActiveTab("grid"); }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
              activeTab === "grid"
                ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md"
                : "text-stone-600 hover:bg-emerald-50/70"
            }`}
          >
            <Grid3X3 className="w-4 h-4" />
            <span>{i18nT("Desenhar Canteiro")}</span>
          </button>
          <button
            type="button"
            onClick={() => { hapticTap("light"); setActiveTab("compost"); }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
              activeTab === "compost"
                ? "bg-gradient-to-r from-amber-600 to-emerald-600 text-white shadow-md"
                : "text-stone-600 hover:bg-emerald-50/70"
            }`}
          >
            <Recycle className="w-4 h-4" />
            <span>{i18nT("Calculadora de Composto")}</span>
          </button>
        </div>

        {activeTab === "grid" ? (
          <>
            {/* Barra de Canteiros */}
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1">
              {beds.map((bed) => (
                <div
                  key={bed.id}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold transition-all ${
                    bed.id === activeBed.id
                      ? "bg-emerald-700 text-white border-emerald-700 shadow-sm"
                      : "bg-white text-stone-700 border-stone-200 hover:border-emerald-300"
                  }`}
                >
                  <button type="button" onClick={() => { hapticTap("light"); setActiveBedId(bed.id); }}>
                    🌱 {bed.name}
                  </button>
                  {beds.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteBed(bed.id)}
                      className="opacity-70 hover:opacity-100 ml-1"
                      aria-label={i18nT("Eliminar canteiro")}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addNewBed}
                className="shrink-0 inline-flex items-center gap-1 rounded-2xl border border-dashed border-emerald-400 bg-emerald-50/70 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{i18nT("Novo Canteiro")}</span>
              </button>
            </div>

            {/* Cartão principal da Grelha + Indicador de Harmonia */}
            <section className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black text-stone-800">{activeBed.name}</h2>
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${
                        analysis.conflicts.length > 0
                          ? "bg-amber-50 text-amber-800 border-amber-300"
                          : "bg-emerald-50 text-emerald-800 border-emerald-300"
                      }`}
                    >
                      {i18nT("Harmonia")}: {analysis.score}%
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {i18nT("Toca em qualquer quadrado para escolher ou trocar a cultura.")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {GRID_SIZES.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => resizeBed(sz.cols, sz.rows)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                        activeBed.cols === sz.cols && activeBed.rows === sz.rows
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-stone-50 text-stone-600 border-stone-200 hover:border-emerald-300"
                      }`}
                    >
                      {sz.cols}×{sz.rows}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      hapticTap("medium");
                      updateActiveBed((b) => ({ ...b, cells: Array(b.cols * b.rows).fill(null) }));
                    }}
                    className="p-1.5 rounded-xl bg-stone-100 hover:bg-rose-50 text-stone-500 hover:text-rose-600 border border-stone-200"
                    title={i18nT("Limpar canteiro")}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Grelha visual do canteiro em terra fértil */}
              <div className="rounded-2xl bg-gradient-to-br from-[#5c3d24] via-[#4d331d] to-[#3f2815] p-3 sm:p-4 shadow-inner border-4 border-[#785334]/70">
                <div
                  className="grid gap-2 sm:gap-2.5"
                  style={{ gridTemplateColumns: `repeat(${activeBed.cols}, minmax(0, 1fr))` }}
                >
                  {activeBed.cells.map((plantId, idx) => {
                    const plant = plantsById.get(plantId);
                    const st = analysis.cellStatus[idx] || { good: 0, bad: 0 };
                    const hasConflict = st.bad > 0;
                    const hasSynergy = st.good > 0 && !hasConflict;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          hapticTap("light");
                          setSelectedCell(idx);
                        }}
                        className={`group relative aspect-square rounded-2xl p-1.5 sm:p-2 flex flex-col items-center justify-center text-center transition-all active:scale-95 border-2 ${
                          plant
                            ? hasConflict
                              ? "bg-rose-50/95 border-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.28)]"
                              : hasSynergy
                                ? "bg-emerald-50/95 border-emerald-400 shadow-[0_0_0_3px_rgba(16,185,129,0.28)]"
                                : "bg-white/95 border-stone-200 hover:border-emerald-300"
                            : "bg-black/20 border-dashed border-amber-200/35 hover:bg-black/30 hover:border-emerald-300/70 text-amber-100/80"
                        }`}
                      >
                        {plant ? (
                          <>
                            <span className="text-2xl sm:text-3xl leading-none drop-shadow-xs group-hover:scale-110 transition-transform">
                              {plant.emoji || "🌱"}
                            </span>
                            <span className="mt-1 text-[10px] sm:text-xs font-extrabold text-stone-800 line-clamp-1 leading-tight">
                              {plant.name}
                            </span>
                            {hasConflict && (
                              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow">
                                !
                              </span>
                            )}
                            {hasSynergy && (
                              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shadow">
                                ✓
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4 opacity-70" />
                            <span className="text-[9px] font-bold opacity-75 mt-0.5">{i18nT("Plantar")}</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Modelos Prontos (1 clique) */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-stone-600 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{i18nT("Modelos Prontos Inteligentes (1 toque)")}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PRESET_LAYOUTS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 hover:bg-emerald-100/70 px-3 py-2.5 text-left transition-all active:scale-[0.98]"
                    >
                      <span className="text-xl">{p.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-emerald-950 truncate">{p.name}</p>
                        <p className="text-[10px] text-emerald-700">{p.cols}×{p.rows} culturas combinadas</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Diagnóstico de Consociações & Conflitos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-3xl border border-emerald-200/80 p-4 sm:p-5 space-y-2.5 shadow-xs">
                <h3 className="text-sm font-black text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{i18nT("Boas Associações Ativas")} ({analysis.synergies.length})</span>
                </h3>
                {analysis.synergies.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    {i18nT("Coloca culturas amigas lado a lado (ex.: Tomate + Manjericão ou Cenoura + Cebola) para ganhar proteção natural contra pragas.")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {analysis.synergies.map((s, i) => (
                      <div key={i} className="rounded-2xl bg-emerald-50/80 border border-emerald-200/70 p-2.5 text-xs">
                        <p className="font-extrabold text-emerald-950">
                          {s.a.emoji} {s.a.name} + {s.b.emoji} {s.b.name}
                        </p>
                        <p className="text-emerald-800/90 mt-0.5 leading-snug">{s.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-rose-200/80 p-4 sm:p-5 space-y-2.5 shadow-xs">
                <h3 className="text-sm font-black text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>{i18nT("Conflitos a Evitar")} ({analysis.conflicts.length})</span>
                </h3>
                {analysis.conflicts.length === 0 ? (
                  <p className="text-xs text-emerald-700 font-semibold">
                    ✅ {i18nT("Zero conflitos! Nenhuma planta está a prejudicar a vizinha neste canteiro.")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {analysis.conflicts.map((c, i) => (
                      <div key={i} className="rounded-2xl bg-rose-50/90 border border-rose-200 p-2.5 text-xs">
                        <p className="font-extrabold text-rose-950">
                          {c.a.emoji} {c.a.name} × {c.b.emoji} {c.b.name}
                        </p>
                        <p className="text-rose-800 mt-0.5 leading-snug">{c.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sugestão de Rotação de Culturas para a Próxima Época */}
            {dominantRotation && (
              <section className="bg-gradient-to-r from-emerald-900 via-teal-900 to-emerald-950 text-white rounded-3xl p-5 shadow-md space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  <Sparkles className="w-4 h-4" />
                  <span>{i18nT("Rotação de Culturas Recomendada")}</span>
                </div>
                <p className="text-sm sm:text-base font-black">
                  {dominantRotation.emoji} Grupo dominante agora: {dominantRotation.title}
                </p>
                <p className="text-xs text-emerald-100/90 leading-relaxed">
                  <b>{i18nT("Na próxima época neste canteiro, planta:")}</b> {dominantRotation.nextGroup}. Assim o solo regenera os nutrientes naturalmente e interrompes o ciclo das pragas!
                </p>
              </section>
            )}
          </>
        ) : (
          /* CALCULADORA DE COMPOSTAGEM C:N */
          <section className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-black text-stone-800 flex items-center gap-2">
                  <Recycle className="w-5 h-5 text-emerald-600" />
                  <span>{i18nT("Equilíbrio do Composto (Relação Carbono / Azoto)")}</span>
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {i18nT("Indica quantos baldes colocaste no compostor para atingir o rácio ideal (25:1 a 35:1).")}
                </p>
              </div>
              <div
                className={`px-4 py-2 rounded-2xl text-center border ${
                  compostStats.status === "ideal"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : compostStats.status === "empty"
                      ? "bg-stone-50 border-stone-200 text-stone-600"
                      : "bg-amber-50 border-amber-300 text-amber-900"
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider">{i18nT("Rácio C:N")}</p>
                <p className="text-xl font-black">{compostStats.ratio > 0 ? `${compostStats.ratio}:1` : "—"}</p>
              </div>
            </div>

            {/* Medidor visual */}
            <div
              className={`rounded-2xl p-3.5 text-xs font-semibold border ${
                compostStats.status === "ideal"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : compostStats.status === "empty"
                    ? "bg-stone-50 border-stone-200 text-stone-600"
                    : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5 font-extrabold">
                <span>🟢 Verdes (Azoto): {compostStats.greens} baldes</span>
                <span>🟤 Castanhos (Carbono): {compostStats.browns} baldes</span>
              </div>
              <p className="leading-relaxed">{compostStats.advice}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COMPOST_MATERIALS.map((mat) => {
                const qty = compostBuckets[mat.id] || 0;
                return (
                  <div
                    key={mat.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                      mat.type === "green"
                        ? "bg-emerald-50/40 border-emerald-200/70"
                        : "bg-amber-50/40 border-amber-200/70"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-2xl">{mat.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-stone-800 truncate">{mat.name}</p>
                        <p className="text-[10px] text-stone-500">
                          {mat.type === "green" ? "🟢 Verde (Azoto)" : "🟤 Castanho (Carbono)"} · C:N {mat.cn}:1
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          hapticTap("light");
                          setCompostBuckets((prev) => ({ ...prev, [mat.id]: Math.max(0, (prev[mat.id] || 0) - 1) }));
                        }}
                        className="w-7 h-7 rounded-xl bg-white border border-stone-200 font-black text-stone-700 hover:bg-stone-100"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-xs font-black text-stone-800">{qty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          hapticTap("light");
                          setCompostBuckets((prev) => ({ ...prev, [mat.id]: (prev[mat.id] || 0) + 1 }));
                        }}
                        className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-black hover:bg-emerald-700"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Modal de escolha de planta para a célula */}
      {selectedCell !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[82dvh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-stone-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Leaf className="w-5 h-5 text-emerald-600" />
                <h3 className="font-black text-stone-800 text-sm">{i18nT("Escolher Cultura para este Quadrado")}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-stone-100 flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={plantQuery}
                  onChange={(e) => setPlantQuery(e.target.value)}
                  placeholder={i18nT("Procurar tomate, alface, cenoura...")}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
              {activeBed.cells[selectedCell] && (
                <button
                  type="button"
                  onClick={() => assignPlantToCell(null)}
                  className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{i18nT("Limpar")}</span>
                </button>
              )}
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2">
              {filteredPlants.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => assignPlantToCell(p.id)}
                  className="flex flex-col items-center justify-center p-2.5 rounded-2xl border border-stone-200 bg-stone-50/50 hover:bg-emerald-50 hover:border-emerald-300 transition-all text-center"
                >
                  <span className="text-2xl">{p.emoji || "🌱"}</span>
                  <span className="text-[11px] font-bold text-stone-800 mt-1 line-clamp-1">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
