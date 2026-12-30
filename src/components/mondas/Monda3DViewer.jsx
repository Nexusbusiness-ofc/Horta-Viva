import { useI18n } from "@/lib/I18nContext";
import React from "react";
import Poda3DViewer from "@/components/podas/Poda3DViewer";

/**
 * Visualizador 3D dedicado para as Mondas — usa os 22 modelos botânicos reais
 * criados no Blender 5.2 (.glb) com corte transversal do solo, anéis amarelos de
 * corte exato e botão Antes / Depois em 360°.
 */
export default function Monda3DViewer({
  monda = null,
  diagramType = "root_thinning",
  name = "Cultura",
  spacingCm = "5 cm",
}) {
  const { t: i18nT } = useI18n();
  const effectiveMonda = monda || { id: "", name };

  return (
    <div className="space-y-2.5">
      {spacingCm && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-lime-200 bg-lime-50/80 px-3.5 py-2 text-xs text-lime-950">
          <span className="font-bold">📏 {i18nT("Espaçamento recomendado após a monda:")}</span>
          <span className="rounded-xl bg-lime-600 px-2.5 py-0.5 font-extrabold text-white shadow-2xs">
            {spacingCm}
          </span>
        </div>
      )}
      <Poda3DViewer
        poda={effectiveMonda}
        diagramType={diagramType}
        name={name || effectiveMonda?.name || "Cultura"}
      />
    </div>
  );
}
