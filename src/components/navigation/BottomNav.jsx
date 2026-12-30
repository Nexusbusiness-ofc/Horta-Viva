import { useI18n } from "@/lib/I18nContext";
import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ClipboardList, Home, Sprout, BookOpen } from "lucide-react";
import { hapticTap } from "@/lib/nativeFeatures";

const NAV_ITEMS = [
  {
    to: "/",
    label: "Início",
    icon: Home
  },
  {
    to: "/catalogo",
    label: "Catálogo",
    icon: BookOpen
  },
  {
    to: "/minha-quinta",
    label: "Quinta",
    icon: Sprout
  },
  {
    to: "/tarefas-hoje",
    label: "Tarefas",
    icon: ClipboardList
  }
];

const HIDDEN_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/oauth-consent"];
const CENTER_LOGO_URL = `${import.meta.env.BASE_URL}images/horta-viva-logo.png`;

export default function BottomNav() {
  const { t: i18nT } = useI18n();
  const location = useLocation();
  if (HIDDEN_ROUTES.includes(location.pathname)) {
    return null;
  }

  const renderNavItem = (item) => {
    const isActive = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
    const Icon = item.icon;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => hapticTap("light")}
        aria-current={isActive ? "page" : undefined}
        className={`group relative flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition-all duration-200 active:scale-95 ${
          isActive ? "text-emerald-800" : "text-stone-500 hover:text-emerald-700"
        }`}
      >
        <div
          className={`relative flex items-center justify-center rounded-2xl px-3.5 py-1.5 transition-all duration-250 ${
            isActive
              ? "bg-gradient-to-br from-emerald-500/18 via-emerald-400/15 to-teal-500/20 text-emerald-800 ring-1 ring-emerald-500/25 shadow-[0_3px_10px_rgba(5,150,105,0.16)]"
              : "group-hover:bg-emerald-50/70"
          }`}
        >
          <Icon
            className={`h-[19px] w-[19px] transition-transform duration-200 group-hover:scale-110 ${
              isActive ? "stroke-[2.5]" : "stroke-[1.9]"
            }`}
            aria-hidden="true"
          />
        </div>
        <span
          className={`truncate text-[10px] leading-tight tracking-tight sm:text-[11px] ${
            isActive ? "font-extrabold text-emerald-900" : "font-semibold text-stone-500 group-hover:text-emerald-700"
          }`}
        >
          {i18nT(item.label)}
        </span>
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute bottom-1 h-1 w-4 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]"
          />
        )}
      </Link>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 select-none px-3 pb-3 sm:px-5 sm:pb-4">
      <nav
        aria-label={i18nT("Navegação rápida")}
        className="hv-floating-dock pointer-events-auto relative mx-auto h-[68px] w-full max-w-[460px] rounded-[28px] border border-emerald-950/10 bg-white/90 px-1.5 shadow-[0_14px_40px_rgba(6,78,59,0.22),0_2px_10px_rgba(6,78,59,0.08)] backdrop-blur-2xl ring-1 ring-white/80 transition-all"
      >
        {/* Brilho superior sutil estilo vidro moderno */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent"
        />

        <div className="grid h-full grid-cols-[1fr_1fr_76px_1fr_1fr] items-center">
          {NAV_ITEMS.slice(0, 2).map(renderNavItem)}

          <Link
            to="/"
            onClick={() => hapticTap("medium")}
            aria-label={i18nT("Horta Viva - Início")}
            className="group relative flex h-full items-center justify-center"
          >
            <span
              aria-hidden="true"
              className="hv-floating-dock-center absolute -top-6 h-[68px] w-[68px] rounded-full bg-gradient-to-br from-emerald-400/25 via-white/85 to-teal-400/20 shadow-[0_8px_24px_rgba(6,78,59,0.22)] ring-2 ring-white backdrop-blur-xl transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
            />
            <img
              src={CENTER_LOGO_URL}
              alt=""
              className="absolute -top-8 h-[82px] w-[82px] object-contain drop-shadow-[0_8px_14px_rgba(6,78,59,0.28)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
            />
          </Link>

          {NAV_ITEMS.slice(2).map(renderNavItem)}
        </div>
      </nav>
    </div>
  );
}
