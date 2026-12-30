import { readRegionalPreferences } from '@/lib/regionalPreferences';
import { useI18n } from "@/lib/I18nContext";
import React, { useState, useRef, useEffect } from "react";
import { Sparkles, Send, Loader2, Camera, KeyRound, Mic, MicOff } from "lucide-react";
import { Link } from "react-router-dom";
import { askGeminiAgriculturalAI, hasGeminiApiKey, getGeminiApiKey, setGeminiApiKey } from "@/api/geminiClient";
import { useSubscription, incrementAIUsage, PLUS_AI_LIMIT, FREE_AI_LIMIT } from "@/lib/subscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { useToast } from "@/components/ui/use-toast";
import { hapticTap } from "@/lib/nativeFeatures";
export default function AIAssistant({
  query,
  plants,
  onClearQuery
}) {
  const {
    t: i18nT
  } = useI18n();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyInput, setKeyInput] = useState(() => getGeminiApiKey());
  const [geminiActive, setGeminiActive] = useState(() => hasGeminiApiKey());
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const { toast } = useToast();
  const scrollRef = useRef(null);
  const voiceSupported = typeof window !== "undefined" && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const toggleVoiceInput = () => {
    if (!voiceSupported) return;
    hapticTap("light");
    if (listening) {
      try { recognitionRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = readRegionalPreferences().language || "pt-PT";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) {
          setInput(transcript.trim());
        }
        setListening(false);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };
  useEffect(() => {
    const syncKey = () => {
      setGeminiActive(hasGeminiApiKey());
      setKeyInput(getGeminiApiKey());
    };
    window.addEventListener("hortaviva_gemini_key_changed", syncKey);
    return () => window.removeEventListener("hortaviva_gemini_key_changed", syncKey);
  }, []);
  const {
    isUltra,
    isPro,
    isPlus,
    remainingAI,
    remainingFreeAI,
    canUseAI,
    aiLimit
  } = useSubscription();
  useEffect(() => {
    if (query) {
      askAI(query);
      onClearQuery();
    }
  }, [query]);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);
  const buildContext = () => {
    return (plants || []).map(p => `${p.emoji || "🌱"} ${p.name} (${p.category || "Geral"}) — Sementeira: ${(p.sow_months || []).join(",")}; Plantação: ${(p.plant_months || []).join(",")}; Colheita: ${(p.harvest_months || []).join(",")}. Sol: ${p.sun_requirements || "Sol pleno"}; Rega: ${p.water_requirements || "Moderada"}; Dificuldade: ${p.difficulty || "Fácil"}. Semear: ${p.sow_instructions || ""} Plantar: ${p.plant_instructions || ""} Cuidados: ${p.care_instructions || ""} Armazenar: ${p.storage_instructions || ""}`).join("\n");
  };
  const askAI = async question => {
    if (!canUseAI) {
      setShowUpgradeModal(true);
      setMessages(prev => [...prev, {
        role: "user",
        text: question
      }, {
        role: "assistant",
        text: isPlus ? `⭐ **Limite mensal de ${PLUS_AI_LIMIT} chats com a IA atingido.**\n\nJá utilizaste os teus ${PLUS_AI_LIMIT} chats com a IA deste mês no Plano Plus. Para conversares com o Assistente IA sem restrições, atualiza para o **Horta Viva Pro** (2,99€/mês) ou **Ultra** (3,99€/mês)!` : `⭐ **Limite mensal de ${FREE_AI_LIMIT} chats com a IA atingido.**\n\nJá utilizaste as tuas ${FREE_AI_LIMIT} conversas gratuitas com a IA deste mês. Escolhe o **Plano Plus** (1,99€/mês com 20 chats) ou o **Horta Viva Pro** (2,99€/mês com IA ilimitada)!`
      }]);
      return;
    }
    const userMsg = {
      role: "user",
      text: question
    };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    try {
      const currentMonth = new Date().toLocaleDateString(readRegionalPreferences().language, {
        timeZone: readRegionalPreferences().timeZone,
        month: "long"
      });
      const normalize = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const plantContext = buildContext();
      const prompt = `És o Engenheiro Agrónomo da Horta Viva especializado em hortas e agricultura na região configurada pelo utilizador. O mês atual é ${currentMonth}.

Base de dados de plantas disponíveis na horta:
${plantContext}

Pergunta do utilizador: "${question}"

Responde diretamente à pergunta específica do utilizador, de forma clara, prática e completa na língua configurada na app. Usa os dados acima quando aplicável e complementa com conhecimento agronómico fiável.`;
      let res = "";
      if (hasGeminiApiKey()) {
        res = await askGeminiAgriculturalAI(prompt);
      } else {
        const currentMonthNum = new Date().getMonth() + 1;
        const qLower = normalize(question);
        const matched = (plants || []).find(p => qLower.includes(normalize(p.name)));
        if (matched) {
          res = `🌱 **${matched.name}** (${matched.category || "Hortícola"}):\n\n• **Sementeira (meses):** ${(matched.sow_months || []).join(", ") || "—"}\n• **Plantação (meses):** ${(matched.plant_months || []).join(", ") || "—"}\n• **Colheita (meses):** ${(matched.harvest_months || []).join(", ") || "—"}\n• **Sol:** ${matched.sun_requirements || "Sol pleno"}\n• **Rega:** ${matched.water_requirements || "Moderada"}\n• **Instruções:** ${matched.sow_instructions || matched.plant_instructions || "Manter solo fértil e regado."}\n• **Armazenamento:** ${matched.storage_instructions || "Guardar em local fresco e seco."}\n\n💡 *Ativa a chave Gemini (ícone 🔑 acima) para respostas livres sobre qualquer pergunta.*`;
        } else if (/este mes|agora|plantar|semear|epoca/.test(qLower)) {
          const sowNow = (plants || []).filter(p => (p.sow_months || []).includes(currentMonthNum)).slice(0, 8);
          res = `📅 **Sugestões para ${currentMonth}:**\n\n${sowNow.map(p => `• ${p.emoji || "🌱"} **${p.name}** (${p.category || "Horta"}) — ${p.water_requirements || "Rega moderada"}`).join("\n")}\n\n💡 *Carrega em qualquer cultura no Catálogo para ver o plano completo.*`;
        } else {
          res = "⚠️ **A IA Google Gemini ainda não está ativa neste dispositivo.**\n\nSem a chave Gemini, só consigo procurar fichas pelo nome exato da planta (ex.: *tomate*, *alface*, *cebola*) ou dizer o que plantar este mês.\n\nClica no botão **🔑 Gemini** no topo deste chat para colares a tua chave da Google AI Studio e obteres respostas completas a qualquer pergunta!";
        }
      }
      setMessages(prev => [...prev, {
        role: "assistant",
        text: res
      }]);
      if (!isPro && !isUltra) {
        incrementAIUsage();
      }
    } catch (e) {
      const errDetail = String(e?.message || e);
      setMessages(prev => [...prev, {
        role: "assistant",
        text: `⚠️ **Erro ao contactar a IA Google Gemini:**\n${errDetail}\n\nVerifica a ligação à internet ou confirma a tua chave clicando em **🔑 Gemini** no topo deste chat.`
      }]);
    } finally {
      setLoading(false);
    }
  };
  const handleSubmit = e => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    if (!canUseAI) {
      setShowUpgradeModal(true);
      return;
    }
    askAI(input.trim());
  };
  const suggestions = ["O que devo plantar este mês?", "Como plantar tomate?", "Como armazenar cebola?"];
  return <div className="bg-gradient-to-br from-white to-emerald-50/20 rounded-3xl border border-emerald-100 shadow-md shadow-emerald-100/30 overflow-hidden flex flex-col" style={{
    maxHeight: "540px"
  }}>
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-500 via-green-600 to-teal-600 px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-5 h-5 text-white shrink-0" />
          <h3 className="text-white font-semibold text-sm truncate">{i18nT("Assistente IA da Horta")}</h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isUltra ? <span className="flex items-center gap-1 bg-white/20 text-white text-xs font-bold px-2.5 py-1 rounded-xl shadow-2xs" title={i18nT("Plano Ultra ativo")}>{i18nT("🚀 Ultra Ilimitado")}</span> : isPro ? <span className="flex items-center gap-1 bg-white/20 text-white text-xs font-bold px-2.5 py-1 rounded-xl shadow-2xs" title={i18nT("Plano Pro ativo")}>{i18nT("⭐ Pro Ilimitado")}</span> : isPlus ? <button type="button" onClick={() => setShowUpgradeModal(true)} className="flex items-center gap-1 bg-white/20 hover:bg-white/30 text-white text-xs font-medium px-2.5 py-1 rounded-xl transition-all shadow-2xs" title={i18nT("Quota de IA mensal do Plano Plus")}>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{i18nT(remainingAI)}{i18nT(" de ")}{i18nT(PLUS_AI_LIMIT)}{i18nT(" chats/mês")}</span>
            </button> : <button type="button" onClick={() => setShowUpgradeModal(true)} className="flex items-center gap-1 bg-white/20 hover:bg-white/30 text-white text-xs font-medium px-2.5 py-1 rounded-xl transition-all shadow-2xs" title={i18nT("Quota de IA gratuita")}>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              {remainingFreeAI > 0 ? <span>{i18nT(remainingFreeAI)}{i18nT(" de ")}{i18nT(FREE_AI_LIMIT)}{i18nT(" chats grátis")}</span> : <span className="font-bold text-amber-200">{i18nT("Planos (1,99€)")}</span>}
            </button>}

          <button type="button" onClick={() => setShowKeyBox(v => !v)} className="flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-xl transition-all shadow-sm bg-emerald-400/25 text-white hover:bg-emerald-400/40" title={i18nT("IA Google Gemini ativa — opção para usar chave própria")}>
            <KeyRound className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{i18nT("Gemini ✓")}</span>
          </button>

          <Link to="/identificar" className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3 py-1 rounded-xl transition-all shadow-sm" title={i18nT("Identificador IA (plantas e animais por foto)")}>
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{i18nT("Foto")}</span>
          </Link>
        </div>
      </div>

      {/* Configuração rápida da chave Gemini */}
      {showKeyBox && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setGeminiApiKey(keyInput);
            const active = hasGeminiApiKey();
            setGeminiActive(active);
            setShowKeyBox(false);
            toast({
              title: active ? "Chave Gemini ativa ✅" : "Chave Gemini removida",
              description: active ? "O chat e a identificação por foto passam a usar a API oficial do Google Gemini." : "O chat voltou ao modo local."
            });
          }}
          className="flex flex-col sm:flex-row gap-2 px-4 py-2.5 bg-emerald-50/90 border-b border-emerald-200/80"
        >
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={i18nT("Cola aqui a tua chave Gemini (AQ... ou AIza...)...")}
            className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs text-stone-800 outline-none focus:ring-2 focus:ring-emerald-400"
          />
          <div className="flex gap-1.5">
            <button type="submit" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">
              {i18nT("Guardar")}
            </button>
            {geminiActive && (
              <button type="button" onClick={() => { setKeyInput(""); setGeminiApiKey(""); setGeminiActive(false); setShowKeyBox(false); }} className="rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-700 text-xs font-bold px-3 py-1.5">
                {i18nT("Limpar")}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-[200px]">
        {messages.length === 0 && <div className="text-center py-6">
            <div className="text-4xl mb-2">🌱🤖</div>
            <p className="text-sm text-stone-500 mb-4">{i18nT("Pergunta-me qualquer coisa sobre a tua horta!")}</p>
            <div className="flex flex-col gap-2 max-w-xs mx-auto">
              {i18nT(suggestions.map(s => <button key={s} onClick={() => askAI(s)} className="text-xs bg-gradient-to-br from-stone-50 to-emerald-50/30 hover:from-emerald-50 hover:to-green-50 text-stone-600 hover:text-emerald-700 rounded-xl px-3 py-2 transition-all duration-200 border border-emerald-100/50 hover:border-emerald-200 hover:shadow-sm">
                  {i18nT(s)}
                </button>))}
            </div>
          </div>}
        {i18nT(messages.map((m, i) => <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-emerald-500 text-white rounded-br-md" : "bg-stone-100 text-stone-700 rounded-bl-md"}`}>
              <p className="whitespace-pre-wrap">{i18nT(m.text)}</p>
            </div>
          </div>))}
        {loading && <div className="flex justify-start">
            <div className="bg-stone-100 rounded-2xl rounded-bl-md px-4 py-3">
              <Loader2 className="w-4 h-4 text-stone-400 animate-spin" />
            </div>
          </div>}
      </div>

      {/* Banner de limite de IA atingido */}
      {!isPro && !isUltra && remainingAI === 0 && <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-emerald-50 border-t border-amber-200/80 px-4 py-3 flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-amber-600 text-lg">⭐</span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-stone-800 leading-tight">
                {isPlus ? i18nT("Limite mensal de IA atingido ({v0}/{v1})", {
              v0: PLUS_AI_LIMIT,
              v1: PLUS_AI_LIMIT
            }) : i18nT("Limite mensal de IA atingido ({v0}/{v1})", {
              v0: FREE_AI_LIMIT,
              v1: FREE_AI_LIMIT
            })}
              </p>
              <p className="text-[11px] text-stone-500 truncate">
                {isPlus ? i18nT("Atualiza para o Horta Viva Pro (2,99€/mês) para conversas sem limites.") : i18nT("Ativa o Plano Plus (1,99€ com 20 chats) ou Pro (2,99€ com IA ilimitada).")}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setShowUpgradeModal(true)} className="shrink-0 bg-gradient-to-r from-amber-500 to-emerald-600 hover:from-amber-600 hover:to-emerald-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap">
            {isPlus ? i18nT("Upgrade Pro (2,99€)") : i18nT("Ver Planos (1,99€)")}
          </button>
        </div>}

      {/* Input form */}
      <form onSubmit={handleSubmit} className="border-t border-stone-100 p-3 flex gap-2">
        <input type="text" value={input} onChange={e => setInput(e.target.value)} placeholder={listening ? i18nT("🎤 A ouvir a tua pergunta...") : !canUseAI ? i18nT("Ativa o Pro para continuar a perguntar à IA...") : i18nT("Escreve ou fala a tua pergunta...")} className="flex-1 bg-gradient-to-br from-stone-50 to-emerald-50/20 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-300 text-stone-700 placeholder:text-stone-400" />
        {voiceSupported && (
          <button type="button" onClick={toggleVoiceInput} aria-label={i18nT("Perguntar por voz")} title={i18nT("Falar com a IA (mãos livres na horta)")} className={`rounded-xl w-10 h-10 flex items-center justify-center transition-all shadow-sm ${listening ? "bg-rose-600 text-white animate-pulse" : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"}`}>
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}
        <button type="submit" disabled={loading || !input.trim()} className="bg-gradient-to-br from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 disabled:opacity-40 disabled:from-stone-300 disabled:to-stone-400 text-white rounded-xl w-10 h-10 flex items-center justify-center transition-all duration-200 shadow-sm shadow-emerald-200/50">
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Upgrade Modal */}
      <UpgradeModal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} reason="ai" />
    </div>;
}
