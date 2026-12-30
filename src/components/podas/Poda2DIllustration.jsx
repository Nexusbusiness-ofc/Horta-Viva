import { useI18n } from "@/lib/I18nContext";
import React, { useState } from "react";
import { Eye, Scissors, CheckCircle2, Sun } from "lucide-react";
import { getSpeciesVisual } from "./podaSpeciesVisuals";

// === PRIMITIVAS BOTÂNICAS SVG REUTILIZÁVEIS ===

function LeafCluster({ x, y, visual, scale = 1, count = 5, spread = 24, angleOffset = 0, faded = false }) {
  const fillMain = faded ? "#dc2626" : visual.leafColor;
  const fillLight = faded ? "#fca5a5" : visual.leafLight;
  const stroke = faded ? "#991b1b" : visual.leafDark;
  const opacity = faded ? 0.58 : 0.96;

  const leafPath = (shape) => {
    switch (shape) {
      case "lanceolate":
        return "M 0 0 Q 6 -12 0 -28 Q -6 -12 0 0 Z";
      case "lobed":
        return "M 0 0 C -10 -4 -14 -14 -8 -16 C -11 -22 -4 -26 0 -22 C 4 -26 11 -22 8 -16 C 14 -14 10 -4 0 0 Z";
      case "feathery":
        return "M 0 0 L 0 -24 M 0 -6 L -7 -10 M 0 -6 L 7 -10 M 0 -13 L -8 -17 M 0 -13 L 8 -17 M 0 -19 L -5 -22 M 0 -19 L 5 -22";
      case "needle":
        return "M 0 0 Q 2 -14 0 -28 Q -2 -14 0 0 Z";
      case "broad":
      case "rosette":
        return "M 0 0 C -12 -6 -14 -20 0 -26 C 14 -20 12 -6 0 0 Z";
      default:
        return "M 0 0 C -8 -6 -9 -18 0 -24 C 9 -18 8 -6 0 0 Z";
    }
  };

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} opacity={opacity}>
      {Array.from({ length: count }).map((_, i) => {
        const ang = angleOffset + (i - (count - 1) / 2) * (spread * 1.4);
        const isStrokeOnly = visual.leafShape === "feathery";
        return (
          <g key={i} transform={`rotate(${ang})`}>
            {isStrokeOnly ? (
              <path
                d={leafPath("feathery")}
                stroke={fillMain}
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={faded ? "3 2" : undefined}
              />
            ) : (
              <>
                <path
                  d={leafPath(visual.leafShape)}
                  fill={i % 2 === 0 ? fillMain : fillLight}
                  stroke={stroke}
                  strokeWidth="0.9"
                  strokeDasharray={faded ? "3 2" : undefined}
                />
                <line
                  x1="0"
                  y1="-2"
                  x2="0"
                  y2="-18"
                  stroke={stroke}
                  strokeWidth="0.6"
                  opacity="0.55"
                />
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

function SpeciesFruit({ x, y, visual, scale = 1 }) {
  const s = scale * (visual.fruitScale || 1);
  const c = visual.fruitColor;
  const hi = visual.fruitHighlight;
  const sec = visual.fruitSecondary || c;

  switch (visual.fruitType) {
    case "apple":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <line x1="0" y1="-8" x2="1" y2="-14" stroke="#5c3d24" strokeWidth="1.6" />
          <path d="M 1 -12 Q 6 -16 8 -11 Q 4 -9 1 -12 Z" fill="#22c55e" />
          <circle cx="-3" cy="0" r="6.8" fill={c} />
          <circle cx="3" cy="0" r="6.8" fill={c} />
          <ellipse cx="-2.5" cy="-2.5" rx="2" ry="3" fill={hi} opacity="0.55" />
        </g>
      );
    case "pear":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <line x1="0" y1="-10" x2="1" y2="-15" stroke="#5c3d24" strokeWidth="1.5" />
          <path d="M 0 -10 C -4 -9 -5 -3 -7 2 C -8 8 -4 11 0 11 C 4 11 8 8 7 2 C 5 -3 4 -9 0 -10 Z" fill={c} stroke="#6f7d1c" strokeWidth="0.7" />
          <ellipse cx="-2" cy="1" rx="2" ry="3.5" fill={hi} opacity="0.55" />
        </g>
      );
    case "quince":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <line x1="0" y1="-10" x2="0" y2="-14" stroke="#5c3d24" strokeWidth="1.8" />
          <path d="M 0 -9 C -6 -9 -9 -1 -7 5 C -5 10 5 10 7 5 C 9 -1 6 -9 0 -9 Z" fill={c} stroke={sec} strokeWidth="0.8" />
          <ellipse cx="-2.5" cy="-2" rx="2.2" ry="3.5" fill={hi} opacity="0.5" />
        </g>
      );
    case "peach":
    case "apricot":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="8" fill={c} />
          <path d="M 0 -8 A 8 8 0 0 1 6 5 A 8 8 0 0 1 -2 -7 Z" fill={sec} opacity="0.35" />
          <path d="M 0 -7 Q 2 0 0 7" stroke={sec} strokeWidth="0.8" fill="none" opacity="0.4" />
          <ellipse cx="-3" cy="-3" rx="2" ry="2.6" fill={hi} opacity="0.6" />
        </g>
      );
    case "cherry":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <path d="M -5 4 Q -3 -8 0 -12 Q 3 -8 5 4" stroke="#3f6212" strokeWidth="1.4" fill="none" />
          <circle cx="-5.5" cy="5" r="4.6" fill={c} />
          <circle cx="5.5" cy="5" r="4.6" fill={c} />
          <circle cx="-7" cy="3.3" r="1.4" fill={hi} opacity="0.7" />
          <circle cx="4" cy="3.3" r="1.4" fill={hi} opacity="0.7" />
        </g>
      );
    case "plum":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <line x1="0" y1="-8" x2="0" y2="-13" stroke="#5c3d24" strokeWidth="1.4" />
          <ellipse cx="0" cy="0" rx="6.2" ry="7.6" fill={c} stroke={sec} strokeWidth="0.7" />
          <ellipse cx="-2" cy="-2.5" rx="1.6" ry="2.8" fill={hi} opacity="0.45" />
        </g>
      );
    case "orange":
    case "clementine":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="8.2" fill={c} stroke={sec} strokeWidth="0.6" />
          <circle cx="-2.5" cy="-2.5" r="2.2" fill={hi} opacity="0.5" />
          <circle cx="0" cy="-7" r="1.1" fill="#14532d" />
          <circle cx="3" cy="2" r="0.6" fill={sec} opacity="0.5" />
          <circle cx="-3" cy="3" r="0.6" fill={sec} opacity="0.5" />
        </g>
      );
    case "lemon":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <ellipse cx="0" cy="0" rx="8.5" ry="6.2" fill={c} stroke={sec} strokeWidth="0.7" transform="rotate(-18)" />
          <ellipse cx="-2" cy="-2" rx="2.5" ry="1.4" fill={hi} opacity="0.7" transform="rotate(-18)" />
        </g>
      );
    case "olive":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <ellipse cx="-4" cy="2" rx="4.2" ry="6" fill={c} transform="rotate(-12)" />
          <ellipse cx="4" cy="5" rx="4" ry="5.5" fill={sec} transform="rotate(15)" />
          <circle cx="-5" cy="0" r="1.2" fill={hi} opacity="0.55" />
        </g>
      );
    case "almond":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <path d="M 0 -8 C 6 -4 6 6 0 9 C -6 6 -6 -4 0 -8 Z" fill={c} stroke={sec} strokeWidth="0.8" />
          <path d="M 0 -6 L 0 7" stroke={sec} strokeWidth="0.6" opacity="0.5" />
        </g>
      );
    case "chestnut":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="8" fill={sec} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line key={a} x1={Math.cos((a * Math.PI) / 180) * 6} y1={Math.sin((a * Math.PI) / 180) * 6} x2={Math.cos((a * Math.PI) / 180) * 10} y2={Math.sin((a * Math.PI) / 180) * 10} stroke={sec} strokeWidth="1.2" />
          ))}
          <path d="M -4 1 Q 0 -5 4 1 Q 4 5 0 6 Q -4 5 -4 1 Z" fill={c} />
        </g>
      );
    case "fig":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <path d="M 0 -9 C -3 -6 -7 -1 -6 5 C -5 9 5 9 6 5 C 7 -1 3 -6 0 -9 Z" fill={c} stroke={sec} strokeWidth="0.7" />
          <ellipse cx="-2" cy="1" rx="1.6" ry="3" fill={hi} opacity="0.45" />
        </g>
      );
    case "grape":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          {[
            [-5, -2], [0, -2], [5, -2],
            [-3.5, 2.5], [1.5, 2.5], [4.5, 2.5],
            [-2, 7], [2.5, 7],
            [0.2, 11.5],
          ].map(([gx, gy], idx) => (
            <g key={idx}>
              <circle cx={gx} cy={gy} r="3.4" fill={c} stroke="#4c1d95" strokeWidth="0.4" />
              <circle cx={gx - 1} cy={gy - 1} r="1" fill={hi} opacity="0.6" />
            </g>
          ))}
        </g>
      );
    case "raspberry":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          {[[-3, -2], [3, -2], [0, -3], [-3.5, 2], [0, 2.5], [3.5, 2], [0, 6]].map(([dx, dy], i) => (
            <circle key={i} cx={dx} cy={dy} r="2.7" fill={c} stroke={sec} strokeWidth="0.4" />
          ))}
          <circle cx="-1" cy="-2.5" r="0.9" fill={hi} opacity="0.65" />
        </g>
      );
    case "blueberry":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="-4" cy="0" r="3.8" fill={c} />
          <circle cx="3" cy="2" r="3.6" fill={sec} />
          <circle cx="0" cy="6" r="3.4" fill={c} />
          <circle cx="-5" cy="-1" r="1.2" fill={hi} opacity="0.7" />
        </g>
      );
    case "rose":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="9" fill={sec} />
          <circle cx="-3" cy="-2" r="6" fill={c} />
          <circle cx="3" cy="1" r="5.5" fill={c} />
          <circle cx="0" cy="-1" r="4" fill={hi} opacity="0.6" />
          <circle cx="0" cy="-1" r="2" fill={sec} />
        </g>
      );
    case "hydrangea":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="13" fill={sec} opacity="0.35" />
          {[
            [-6, -5], [0, -7], [6, -5],
            [-8, 1], [0, 0], [8, 1],
            [-5, 6], [2, 7], [6, 5],
          ].map(([hx, hy], i) => (
            <circle key={i} cx={hx} cy={hy} r="4.2" fill={i % 2 === 0 ? c : hi} stroke="#1d4ed8" strokeWidth="0.4" />
          ))}
        </g>
      );
    case "lavender":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          {[0, -5, -10, -15, -20].map((ly, i) => (
            <ellipse key={i} cx={i % 2 === 0 ? -1.5 : 1.5} cy={ly} rx="2.6" ry="3.2" fill={i % 2 === 0 ? c : hi} />
          ))}
        </g>
      );
    case "tomato":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <circle cx="0" cy="0" r="8" fill={c} />
          <path d="M -3 -8 L 0 -5 L 3 -8 M 0 -9 L 0 -5" stroke="#15803d" strokeWidth="1.4" fill="none" />
          <ellipse cx="-2.8" cy="-2.2" rx="2" ry="3" fill={hi} opacity="0.55" />
        </g>
      );
    case "pepper":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <path d="M -6 -5 Q -7 6 -2 9 L 0 7 L 2 9 Q 7 6 6 -5 Q 0 -7 -6 -5 Z" fill={c} />
          <path d="M 0 -6 L 1 -11" stroke={sec} strokeWidth="2" />
          <ellipse cx="-2.5" cy="-1" rx="1.4" ry="4" fill={hi} opacity="0.5" />
        </g>
      );
    case "eggplant":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <path d="M -2 -10 C -5 -5 -8 4 -5 9 C -2 12 4 12 6 8 C 8 3 4 -5 2 -10 Z" fill={c} />
          <path d="M -4 -8 Q 0 -13 4 -8 L 0 -6 Z" fill="#15803d" />
          <ellipse cx="-2" cy="1" rx="1.4" ry="4" fill={hi} opacity="0.4" />
        </g>
      );
    case "courgette":
      return (
        <g transform={`translate(${x},${y}) scale(${s}) rotate(12)`}>
          <rect x="-5" y="-12" width="10" height="24" rx="5" fill={c} stroke={sec} strokeWidth="0.7" />
          <ellipse cx="-2" cy="-3" rx="1.4" ry="7" fill={hi} opacity="0.45" />
        </g>
      );
    case "pumpkin":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <ellipse cx="-6" cy="0" rx="6.5" ry="9" fill={c} stroke={sec} strokeWidth="0.7" />
          <ellipse cx="6" cy="0" rx="6.5" ry="9" fill={c} stroke={sec} strokeWidth="0.7" />
          <ellipse cx="0" cy="0" rx="6" ry="9.5" fill={c} stroke={sec} strokeWidth="0.8" />
          <path d="M -1 -9 Q 2 -15 4 -14" stroke="#4d7c0f" strokeWidth="2.4" fill="none" />
          <ellipse cx="-2" cy="-3" rx="2" ry="4" fill={hi} opacity="0.4" />
        </g>
      );
    case "melon":
      return (
        <g transform={`translate(${x},${y}) scale(${s})`}>
          <ellipse cx="0" cy="0" rx="11" ry="9" fill={c} stroke={sec} strokeWidth="0.9" />
          <path d="M -7 -5 Q 0 0 7 -5 M -8 3 Q 0 -1 8 3" stroke={sec} strokeWidth="0.6" fill="none" opacity="0.5" />
          <ellipse cx="-3" cy="-3" rx="3" ry="2" fill={hi} opacity="0.55" />
        </g>
      );
    default:
      return null;
  }
}

function CutBadge({ x, y, label }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle cx="0" cy="0" r="10" fill="#dc2626" stroke="#ffffff" strokeWidth="2" />
      <text x="0" y="3.5" fontSize="10" textAnchor="middle" fill="#ffffff" fontWeight="bold">✂</text>
      {label && (
        <g transform="translate(14, -9)">
          <rect x="0" y="0" width={Math.max(46, label.length * 5.2 + 12)} height="18" rx="6" fill="#fef2f2" stroke="#fca5a5" strokeWidth="1" />
          <text x="6" y="12.5" fontSize="9.5" fontWeight="bold" fill="#b91c1c">{label}</text>
        </g>
      )}
    </g>
  );
}

function OrchardBackdrop({ idSuffix, visual, showSun = true }) {
  return (
    <>
      <defs>
        <linearGradient id={`sky-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={visual.skyTop} />
          <stop offset="72%" stopColor={visual.skyBottom} />
          <stop offset="100%" stopColor="#dcfce7" />
        </linearGradient>
        <linearGradient id={`bark-${idSuffix}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={visual.barkAccent} />
          <stop offset="35%" stopColor={visual.barkColor} />
          <stop offset="70%" stopColor={visual.barkColor} />
          <stop offset="100%" stopColor={visual.barkAccent} />
        </linearGradient>
        <linearGradient id={`soil-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6b4423" />
          <stop offset="100%" stopColor="#3e2412" />
        </linearGradient>
        <radialGradient id={`sunGlow-${idSuffix}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#facc15" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="420" height="230" fill={`url(#sky-${idSuffix})`} />
      {showSun && (
        <g>
          <circle cx="210" cy="30" r="46" fill={`url(#sunGlow-${idSuffix})`} />
          <circle cx="210" cy="26" r="14" fill="#fbbf24" />
        </g>
      )}
      {/* Solo e relva */}
      <path d="M 0 188 Q 105 182 210 188 T 420 188 L 420 230 L 0 230 Z" fill={`url(#soil-${idSuffix})`} />
      <path d="M 0 188 Q 105 181 210 188 T 420 188 L 420 198 Q 315 193 210 198 T 0 198 Z" fill={visual.soilTop} />
      {[36, 78, 128, 286, 338, 384].map((gx) => (
        <path key={gx} d={`M ${gx} 189 Q ${gx - 3} 180 ${gx - 6} 182 M ${gx} 189 Q ${gx + 2} 178 ${gx + 5} 181`} stroke="#166534" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      ))}
    </>
  );
}

// === CENA 2D ESPECÍFICA POR ARQUÉTIPO ===

function TreeCupScene({ visual, showPruned, idSuffix }) {
  const isCitrus = visual.archetype === "citrus_dome";
  const isOlive = visual.archetype === "olive_gnarled" || visual.archetype === "olive_suckers";
  const isFig = visual.archetype === "fig_tree";

  return (
    <svg viewBox="0 0 420 230" className="w-full h-full">
      <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />

      {/* Raios suaves de sol no centro aberto */}
      {!showPruned && (
        <g opacity="0.28">
          <polygon points="196,38 224,38 258,125 162,125" fill="#fef08a" />
        </g>
      )}

      {/* Raízes superficiais */}
      <path d="M 192 188 Q 175 192 162 198 M 228 188 Q 245 192 258 198" stroke={visual.barkAccent} strokeWidth="5" fill="none" strokeLinecap="round" />

      {/* Tronco orgânico */}
      <path
        d={
          isOlive
            ? "M 188 192 Q 196 155 190 128 Q 204 120 228 128 Q 222 158 232 192 Z"
            : "M 194 192 Q 198 156 196 125 L 224 125 Q 222 156 226 192 Z"
        }
        fill={`url(#bark-${idSuffix})`}
      />
      {/* Textura da casca */}
      <path d="M 205 135 Q 202 158 206 184 M 215 138 Q 218 160 214 185" stroke={visual.barkAccent} strokeWidth="1.2" opacity="0.55" fill="none" />

      {/* Silhueta suave da copa */}
      {isCitrus && (
        <ellipse cx="210" cy="100" rx="120" ry="60" fill={visual.leafColor} opacity="0.14" stroke={visual.leafColor} strokeWidth="1.5" strokeDasharray="5 4" />
      )}

      {/* Pernadas mestras (MANTER - Madeira saudável + folhagem + frutos) */}
      <path d="M 198 130 Q 152 110 105 78" stroke={`url(#bark-${idSuffix})`} strokeWidth="12" fill="none" strokeLinecap="round" />
      <path d="M 222 130 Q 268 110 315 78" stroke={`url(#bark-${idSuffix})`} strokeWidth="12" fill="none" strokeLinecap="round" />
      <path d="M 145 104 Q 112 108 78 120" stroke={visual.barkColor} strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <path d="M 275 104 Q 308 108 342 120" stroke={visual.barkColor} strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <path d="M 162 112 Q 140 78 124 58" stroke={visual.barkColor} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M 258 112 Q 280 78 296 58" stroke={visual.barkColor} strokeWidth="6" fill="none" strokeLinecap="round" />

      {/* Folhagem rica nas pontas */}
      <LeafCluster x={105} y={80} visual={visual} scale={isFig ? 1.25 : 1.05} count={6} spread={26} angleOffset={-20} />
      <LeafCluster x={78} y={120} visual={visual} scale={0.95} count={5} spread={24} angleOffset={-45} />
      <LeafCluster x={126} y={60} visual={visual} scale={0.9} count={5} spread={22} angleOffset={-8} />
      <LeafCluster x={315} y={80} visual={visual} scale={isFig ? 1.25 : 1.05} count={6} spread={26} angleOffset={20} />
      <LeafCluster x={342} y={120} visual={visual} scale={0.95} count={5} spread={24} angleOffset={45} />
      <LeafCluster x={294} y={60} visual={visual} scale={0.9} count={5} spread={22} angleOffset={8} />

      {/* Frutos reais da espécie */}
      <SpeciesFruit x={92} y={96} visual={visual} scale={0.95} />
      <SpeciesFruit x={128} y={118} visual={visual} scale={0.85} />
      <SpeciesFruit x={144} y={76} visual={visual} scale={0.85} />
      <SpeciesFruit x={324} y={96} visual={visual} scale={0.95} />
      <SpeciesFruit x={290} y={118} visual={visual} scale={0.85} />
      <SpeciesFruit x={274} y={76} visual={visual} scale={0.85} />

      {/* Linha de saia (citrinos/oliveira) */}
      {isCitrus && (
        <g>
          <line x1="55" y1="152" x2="365" y2="152" stroke="#0284c7" strokeWidth="1.2" strokeDasharray="4 4" />
          <text x="366" y="155" fontSize="9" fontWeight="bold" fill="#0369a1">35 cm</text>
        </g>
      )}

      {/* RAMOS A REMOVER (só visíveis no modo "Antes da Poda") */}
      {!showPruned && (
        <g>
          {visual.archetype !== "olive_suckers" && (
            <>
              {/* Ladrões verticais no centro */}
              <path d="M 206 128 Q 204 82 200 44" stroke="#dc2626" strokeWidth="5.5" strokeDasharray="6 3" fill="none" strokeLinecap="round" />
              <LeafCluster x={200} y={48} visual={visual} scale={0.7} count={4} faded={true} />
              <path d="M 216 128 Q 222 86 230 50" stroke="#dc2626" strokeWidth="4.8" strokeDasharray="6 3" fill="none" strokeLinecap="round" />
              <CutBadge x={206} y={120} label="Ladrão" />

              {/* Ramo cruzado ao interior */}
              <path d="M 148 100 Q 198 110 248 92" stroke="#ef4444" strokeWidth="4" strokeDasharray="5 3" fill="none" />
              <CutBadge x={165} y={102} label="Cruzado" />
            </>
          )}

          {/* Ramo rasteiro/baixo em citrinos */}
          {isCitrus && (
            <g>
              <path d="M 192 146 Q 150 162 118 184" stroke="#ef4444" strokeWidth="4.2" strokeDasharray="5 3" fill="none" />
              <LeafCluster x={122} y={180} visual={visual} scale={0.55} count={3} faded={true} />
              <CutBadge x={176} y={153} label="Saia baixa" />
            </g>
          )}

          {/* Rebentos basais de raiz (especialmente oliveira) */}
          <path d="M 196 182 Q 174 166 156 140" stroke="#ef4444" strokeWidth="4" strokeDasharray="5 3" fill="none" />
          <path d="M 224 182 Q 248 164 268 142" stroke="#ef4444" strokeWidth="4" strokeDasharray="5 3" fill="none" />
          <LeafCluster x={156} y={142} visual={visual} scale={0.55} count={3} faded={true} />
          <LeafCluster x={268} y={142} visual={visual} scale={0.55} count={3} faded={true} />
          <CutBadge x={182} y={175} label={visual.archetype === "olive_suckers" ? "Ladrão basal" : undefined} />
          <CutBadge x={238} y={175} />
        </g>
      )}
    </svg>
  );
}

function GrapevineScene({ visual, showPruned, idSuffix }) {
  return (
    <svg viewBox="0 0 420 230" className="w-full h-full">
      <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />

      {/* Postes e arames de condução */}
      <rect x="44" y="54" width="12" height="136" fill="#57534e" rx="2" />
      <rect x="364" y="54" width="12" height="136" fill="#57534e" rx="2" />
      <line x1="50" y1="118" x2="370" y2="118" stroke="#64748b" strokeWidth="2.2" />
      <line x1="50" y1="76" x2="370" y2="76" stroke="#94a3b8" strokeWidth="1.4" strokeDasharray="4 3" />

      {/* Tronco lenhoso retorcido + cordão horizontal */}
      <path d="M 96 190 Q 102 150 112 118 L 325 118" stroke={`url(#bark-${idSuffix})`} strokeWidth="13" fill="none" strokeLinecap="round" strokeLinejoin="round" />

      {/* Talões produtivos (2 gomos) + cachos de uvas */}
      {[155, 225, 295].map((x, idx) => (
        <g key={x} transform={`translate(${x}, 118)`}>
          <path d="M 0 0 L 4 -34" stroke={visual.barkColor} strokeWidth="6" strokeLinecap="round" />
          <circle cx="2" cy="-14" r="3.5" fill="#16a34a" stroke="#14532d" strokeWidth="0.9" />
          <circle cx="3.5" cy="-27" r="3.5" fill="#16a34a" stroke="#14532d" strokeWidth="0.9" />
          <LeafCluster x={idx % 2 === 0 ? -12 : 14} y={-28} visual={visual} scale={0.68} count={3} />
          <SpeciesFruit x={idx % 2 === 0 ? 12 : -12} y={18} visual={visual} scale={1.1} />
        </g>
      ))}

      {!showPruned && (
        <g>
          {/* Varas velhas compridas a eliminar */}
          {[188, 258].map((x) => (
            <g key={x}>
              <path d={`M ${x} 118 Q ${x - 8} 76 ${x + 14} 44`} stroke="#dc2626" strokeWidth="4.6" strokeDasharray="6 3" fill="none" />
              <LeafCluster x={x + 10} y={48} visual={visual} scale={0.65} count={3} faded={true} />
              <CutBadge x={x} y={108} label="Vara velha" />
            </g>
          ))}
          {/* Ladrões da base do tronco */}
          <path d="M 102 158 Q 76 144 64 128" stroke="#ef4444" strokeWidth="4" strokeDasharray="5 3" fill="none" />
          <CutBadge x={90} y={150} label="Ladrão" />
        </g>
      )}
    </svg>
  );
}

function HeavyBranch3CutScene({ visual, showPruned, idSuffix }) {
  return (
    <svg viewBox="0 0 420 230" className="w-full h-full">
      <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={false} />
      {/* Tronco principal */}
      <path d="M 42 18 L 106 18 Q 98 110 112 200 L 34 200 Q 48 110 42 18 Z" fill={`url(#bark-${idSuffix})`} />
      {/* Colar cicatrizante */}
      <path d="M 100 72 Q 118 104 102 138 L 116 128 L 116 82 Z" fill={visual.barkAccent} opacity="0.85" />
      <text x="74" y="160" fontSize="10" fontWeight="bold" fill="#fef3c7" textAnchor="middle">Tronco</text>

      {!showPruned ? (
        <g>
          {/* Ramo grosso a cortar */}
          <path d="M 108 82 L 352 76 L 358 114 L 108 128 Z" fill="#dc2626" opacity="0.22" stroke="#dc2626" strokeWidth="2" strokeDasharray="6 3" />
          <path d="M 108 82 L 352 76 L 358 114 L 108 128 Z" fill={`url(#bark-${idSuffix})`} opacity="0.65" />
          <LeafCluster x={335} y={76} visual={visual} scale={0.9} count={5} faded={true} />
          <SpeciesFruit x={300} y={114} visual={visual} scale={0.95} />

          {/* Corte 1 (alívio inferior) */}
          <line x1="210" y1="126" x2="210" y2="106" stroke="#16a34a" strokeWidth="4" />
          <circle cx="210" cy="146" r="10" fill="#16a34a" />
          <text x="210" y="149.5" fontSize="10" fontWeight="bold" fill="#fff" textAnchor="middle">1</text>
          <text x="210" y="168" fontSize="9.5" fontWeight="bold" fill="#15803d" textAnchor="middle">Alívio inferior</text>

          {/* Corte 2 (cima) */}
          <line x1="252" y1="74" x2="252" y2="112" stroke="#0284c7" strokeWidth="4" />
          <circle cx="252" cy="54" r="10" fill="#0284c7" />
          <text x="252" y="57.5" fontSize="10" fontWeight="bold" fill="#fff" textAnchor="middle">2</text>
          <text x="252" y="38" fontSize="9.5" fontWeight="bold" fill="#0369a1" textAnchor="middle">Queda limpa</text>

          {/* Corte 3 (colar) */}
          <line x1="122" y1="74" x2="122" y2="134" stroke="#dc2626" strokeWidth="4" strokeDasharray="4 2" />
          <circle cx="122" cy="54" r="10" fill="#dc2626" />
          <text x="122" y="57.5" fontSize="10" fontWeight="bold" fill="#fff" textAnchor="middle">3</text>
          <text x="122" y="38" fontSize="9.5" fontWeight="bold" fill="#b91c1c" textAnchor="middle">Final no colar</text>
        </g>
      ) : (
        <g>
          {/* Superfície limpa cicatrizada junto ao colar */}
          <ellipse cx="114" cy="105" rx="7" ry="22" fill={visual.woodInner} stroke={visual.barkAccent} strokeWidth="2" />
          <text x="180" y="108" fontSize="11" fontWeight="bold" fill="#15803d">✓ Corte limpo + pasta cicatrizante</text>
        </g>
      )}
    </svg>
  );
}

function ShrubOrCanesScene({ visual, showPruned, idSuffix }) {
  const isLavender = visual.archetype === "lavender_mound";
  const isRose = visual.archetype === "rose_shrub";
  const isHydrangea = visual.archetype === "hydrangea_shrub";

  if (isLavender) {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full">
        <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />
        {/* Base lenhosa (NUNCA cortar aqui) */}
        <path d="M 140 190 Q 210 155 280 190 Z" fill={visual.barkColor} />
        {/* Almofada verde-cinza (MANTER) */}
        <path d="M 118 190 Q 124 118 210 112 Q 296 118 302 190 Z" fill={visual.leafColor} />
        {[140, 165, 190, 215, 240, 265, 285].map((lx) => (
          <LeafCluster key={lx} x={lx} y={136} visual={visual} scale={0.75} count={4} spread={14} />
        ))}
        {/* Linha de corte 1/3 superior */}
        <line x1="95" y1="112" x2="325" y2="112" stroke="#dc2626" strokeWidth="2" strokeDasharray="5 4" />
        {!showPruned && (
          <g>
            {[150, 175, 198, 222, 246, 270].map((sx, i) => (
              <g key={sx}>
                <line x1={sx} y1="120" x2={sx + (i - 2.5) * 4} y2="66" stroke="#dc2626" strokeWidth="2" strokeDasharray="3 2" />
                <SpeciesFruit x={sx + (i - 2.5) * 4} y={68} visual={visual} scale={1.1} />
              </g>
            ))}
            <CutBadge x={312} y={112} label="Cortar 1/3" />
          </g>
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 420 230" className="w-full h-full">
      <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />

      {/* Canas verdes saudáveis (MANTER) */}
      {[168, 206, 244].map((cx, i) => (
        <g key={cx}>
          <path d={`M ${cx} 190 Q ${cx + (i - 1) * 14} 122 ${cx + (i - 1) * 28} ${isRose ? 72 : 56}`} stroke={isRose ? "#2f7a2c" : "#15803d"} strokeWidth="6" fill="none" strokeLinecap="round" />
          <LeafCluster x={cx + (i - 1) * 18} y={112} visual={visual} scale={0.78} count={4} />
          <SpeciesFruit x={cx + (i - 1) * 28} y={isRose ? 68 : 54} visual={visual} scale={isHydrangea ? 1.15 : 1.05} />
        </g>
      ))}

      {/* Canas velhas / secas / fracas (REMOVER) */}
      {!showPruned && (
        <g>
          <path d="M 136 190 Q 112 128 96 66" stroke="#dc2626" strokeWidth="5.2" strokeDasharray="6 3" fill="none" />
          <CutBadge x={128} y={176} label={isHydrangea ? "Seca" : "Velha (0 cm)"} />
          <path d="M 278 190 Q 302 126 322 70" stroke="#dc2626" strokeWidth="5.2" strokeDasharray="6 3" fill="none" />
          <CutBadge x={286} y={176} label="Rente" />
          {isRose && (
            <>
              <path d="M 176 130 Q 214 114 252 104" stroke="#ef4444" strokeWidth="3.8" strokeDasharray="5 3" fill="none" />
              <CutBadge x={205} y={118} label="Cruzado" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

function GardenThinningScene({ visual, showPruned, idSuffix }) {
  // === SOLANÁCEAS (Tomateiro, Pimenteiro, Beringela) ===
  if (visual.archetype === "solanaceae") {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full">
        <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />
        {/* Tutor de cana */}
        <rect x="192" y="28" width="9" height="164" fill="#a16207" rx="2" />
        {/* Haste principal */}
        <path d="M 210 190 Q 204 120 212 36" stroke={visual.barkColor} strokeWidth="9" fill="none" strokeLinecap="round" />
        {/* Ramos laterais com frutos */}
        <path d="M 209 112 L 138 96 M 209 90 L 282 76 M 210 64 L 154 50" stroke={visual.leafColor} strokeWidth="4.5" strokeLinecap="round" />
        <LeafCluster x={138} y={96} visual={visual} scale={0.85} count={4} angleOffset={-30} />
        <LeafCluster x={282} y={76} visual={visual} scale={0.85} count={4} angleOffset={30} />
        <LeafCluster x={154} y={50} visual={visual} scale={0.75} count={4} angleOffset={-20} />
        <SpeciesFruit x={170} y={108} visual={visual} scale={1.15} />
        <SpeciesFruit x={248} y={90} visual={visual} scale={1.15} />
        <SpeciesFruit x={180} y={64} visual={visual} scale={1.0} />

        {!showPruned && (
          <g>
            {/* Ladrões das axilas (45°) */}
            <path d="M 208 112 Q 238 86 258 48" stroke="#dc2626" strokeWidth="4.2" strokeDasharray="5 3" fill="none" />
            <LeafCluster x={256} y={52} visual={visual} scale={0.55} count={3} faded={true} />
            <CutBadge x={222} y={100} label="Ladrão (45°)" />
            {/* Folhas da base a tocar o solo */}
            <path d="M 210 166 L 146 184 M 210 160 L 274 182" stroke="#dc2626" strokeWidth="4" strokeDasharray="5 3" fill="none" />
            <LeafCluster x={148} y={182} visual={visual} scale={0.6} count={3} faded={true} />
            <LeafCluster x={274} y={180} visual={visual} scale={0.6} count={3} faded={true} />
            <CutBadge x={176} y={175} label="Folha baixa" />
          </g>
        )}
      </svg>
    );
  }

  // === RAÍZES E ALIÁCEAS ===
  if (visual.archetype === "root_row" || visual.archetype === "allium_row") {
    const keepXs = [86, 210, 334];
    const removeXs = [148, 272];
    const renderUnderground = (x, small = false, faded = false) => {
      const s = small ? 0.65 : 1.05;
      const op = faded ? 0.5 : 1;
      if (visual.fruitType === "carrot") {
        return <path transform={`translate(${x},186) scale(${s})`} d="M -9 0 L 9 0 L 0 38 Z" fill={faded ? "#dc2626" : visual.fruitColor} opacity={op} />;
      }
      if (visual.fruitType === "leek") {
        return <rect x={x - 6 * s} y="168" width={12 * s} height={36 * s} rx="3" fill={faded ? "#dc2626" : visual.fruitColor} stroke="#65a30d" strokeWidth="0.8" opacity={op} />;
      }
      return (
        <g transform={`translate(${x},198) scale(${s})`} opacity={op}>
          <ellipse cx="0" cy="0" rx="14" ry="12" fill={faded ? "#dc2626" : visual.fruitColor} stroke={visual.fruitSecondary || "#78350f"} strokeWidth="1" />
        </g>
      );
    };

    return (
      <svg viewBox="0 0 420 230" className="w-full h-full">
        <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={false} />
        {/* Corte transversal do solo mais alto para ver bem as raízes */}
        <rect x="0" y="176" width="420" height="54" fill={`url(#soil-${idSuffix})`} />
        <line x1="0" y1="176" x2="420" y2="176" stroke="#3f6a34" strokeWidth="6" />

        {keepXs.map((x) => (
          <g key={x}>
            {renderUnderground(x, false, false)}
            <LeafCluster x={x} y={176} visual={visual} scale={1.05} count={5} spread={16} />
          </g>
        ))}

        {!showPruned && removeXs.map((x) => (
          <g key={x}>
            {renderUnderground(x, true, true)}
            <LeafCluster x={x} y={176} visual={visual} scale={0.68} count={3} spread={14} faded={true} />
            <CutBadge x={x} y={136} label="Desbastar" />
          </g>
        ))}

        {/* Cota de espaçamento */}
        <line x1="86" y1="54" x2="210" y2="54" stroke="#0284c7" strokeWidth="1.6" strokeDasharray="3 3" />
        <text x="148" y="46" fontSize="10" fontWeight="bold" fill="#0369a1" textAnchor="middle">Espaçamento ideal</text>
      </svg>
    );
  }

  // === CUCURBITÁCEAS (Curgete, Abóbora, Melão) ===
  if (visual.archetype === "cucurbit") {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full">
        <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />
        <path d="M 55 186 Q 150 176 230 182 Q 305 188 370 172" stroke={visual.barkColor} strokeWidth="7" fill="none" strokeLinecap="round" />
        <LeafCluster x={112} y={174} visual={visual} scale={1.1} count={4} />
        <LeafCluster x={208} y={176} visual={visual} scale={1.1} count={4} />
        <SpeciesFruit x={156} y={172} visual={visual} scale={1.25} />
        <SpeciesFruit x={262} y={174} visual={visual} scale={1.15} />
        {!showPruned && (
          <g>
            {/* Folha velha / ponta excedente */}
            <path d="M 304 182 L 372 172" stroke="#dc2626" strokeWidth="5" strokeDasharray="5 3" />
            <LeafCluster x={358} y={164} visual={visual} scale={0.78} count={3} faded={true} />
            <CutBadge x={306} y={156} label="Desponte" />
            <LeafCluster x={66} y={178} visual={visual} scale={0.75} count={3} faded={true} />
            <CutBadge x={66} y={142} label="Velha" />
          </g>
        )}
      </svg>
    );
  }

  // === FOLHOSAS, BRÁSSICAS, AROMÁTICAS, MILHO/FAVAS ===
  return (
    <svg viewBox="0 0 420 230" className="w-full h-full">
      <OrchardBackdrop idSuffix={idSuffix} visual={visual} showSun={true} />
      {[96, 210, 324].map((x, idx) => (
        <g key={x}>
          {visual.archetype === "legume_cereal" ? (
            <>
              <path d={`M ${x} 190 L ${x} 58`} stroke={visual.barkColor} strokeWidth="7" strokeLinecap="round" />
              <LeafCluster x={x} y={118} visual={visual} scale={0.95} count={5} spread={26} />
              <ellipse cx={x + 11} cy="128" rx="6" ry="18" fill={visual.fruitColor} stroke={visual.fruitSecondary || "#4d7c0f"} strokeWidth="1" transform={`rotate(20 ${x + 11} 128)`} />
            </>
          ) : (
            <g>
              <circle cx={x} cy="166" r="24" fill={visual.leafColor} opacity="0.92" />
              <LeafCluster x={x} y={182} visual={visual} scale={1.15} count={7} spread={20} />
              {idx === 1 && !showPruned && visual.archetype === "herb_bush" && (
                <>
                  <path d={`M ${x} 142 L ${x} 84`} stroke="#dc2626" strokeWidth="3.5" strokeDasharray="4 3" />
                  <circle cx={x} cy="82" r="8" fill="#dc2626" opacity="0.65" />
                  <CutBadge x={x} y={116} label="Flor" />
                </>
              )}
            </g>
          )}
        </g>
      ))}
      {!showPruned && visual.archetype !== "herb_bush" && (
        <g>
          {[154, 266].map((x) => (
            <g key={x}>
              <LeafCluster x={x} y={186} visual={visual} scale={0.72} count={4} faded={true} />
              <CutBadge x={x} y={140} label="Monda" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

export default function Poda2DIllustration({ poda, diagramType = "cup_shape", name = "" }) {
  const { t: i18nT } = useI18n();
  const [showPruned, setShowPruned] = useState(false); // false = Antes (mostra o que cortar), true = Depois (limpo)
  const visual = getSpeciesVisual(poda, diagramType, name);
  const idSuffix = `${visual.id}-${showPruned ? "after" : "before"}`.replace(/[^a-zA-Z0-9-_]/g, "");

  const renderScene = () => {
    switch (visual.archetype) {
      case "grapevine_winter":
      case "grapevine_green":
        return <GrapevineScene visual={visual} showPruned={showPruned} idSuffix={idSuffix} />;
      case "heavy_branch_3cut":
        return <HeavyBranch3CutScene visual={visual} showPruned={showPruned} idSuffix={idSuffix} />;
      case "berry_canes":
      case "rose_shrub":
      case "hydrangea_shrub":
      case "lavender_mound":
        return <ShrubOrCanesScene visual={visual} showPruned={showPruned} idSuffix={idSuffix} />;
      case "solanaceae":
      case "cucurbit":
      case "root_row":
      case "allium_row":
      case "brassica":
      case "leaf_greens":
      case "herb_bush":
      case "legume_cereal":
        return <GardenThinningScene visual={visual} showPruned={showPruned} idSuffix={idSuffix} />;
      default:
        return <TreeCupScene visual={visual} showPruned={showPruned} idSuffix={idSuffix} />;
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-stone-200 p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs sm:text-sm font-extrabold text-stone-800">
            {i18nT("Ilustração Botânica 2D —")} {i18nT(name || visual.displayName)}
          </h4>
          <p className="text-[11px] text-stone-500">
            {i18nT("Espécie fiel com tronco, ramos, folhas, frutos e pontos exatos de corte")}
          </p>
        </div>

        {/* Toggle Antes / Depois da Poda */}
        <div className="flex items-center gap-1 rounded-2xl bg-stone-100 p-1 border border-stone-200/80">
          <button
            type="button"
            onClick={() => setShowPruned(false)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
              !showPruned ? "bg-rose-600 text-white shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>{i18nT("Antes (Cortar)")}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPruned(true)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
              showPruned ? "bg-emerald-600 text-white shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{i18nT("Depois (Ideal)")}</span>
          </button>
        </div>
      </div>

      <div className="relative w-full aspect-[420/230] rounded-2xl overflow-hidden border border-emerald-100 shadow-inner bg-emerald-50/40">
        {renderScene()}
      </div>

      {/* Legenda clara */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200/80 px-3 py-2 text-rose-900 font-semibold">
          <span className="w-3 h-3 rounded-full bg-rose-600 shrink-0" />
          <span>✂️ {i18nT(visual.legendCut)}</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2 text-emerald-900 font-semibold">
          <span className="w-3 h-3 rounded-full bg-emerald-600 shrink-0" />
          <span>🌿 {i18nT(visual.legendKeep)}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50/70 rounded-xl px-3 py-2 border border-amber-200/60">
        <Sun className="w-3.5 h-3.5 shrink-0 text-amber-600" />
        <span>
          <Eye className="w-3 h-3 inline mr-1" />
          {i18nT("Alterna entre «Antes» e «Depois» para veres o resultado final arejado e iluminado.")}
        </span>
      </div>
    </div>
  );
}
