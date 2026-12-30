import { getRegionalAIContext } from "../lib/regionalClimate.js";

const GEMINI_KEY_STORAGE = "hortaviva_gemini_api_key";

// Proxy seguro Cloudflare Worker (a chave Gemini AQ./AIza fica apenas no Cloudflare, nunca no código da app!)
export const DEFAULT_GEMINI_PROXY_URL = "https://horta-viva-ai.andresantosalves2008.workers.dev/";

export function getGeminiProxyUrl() {
  const envProxy = (import.meta.env?.VITE_GEMINI_PROXY_URL || "").trim();
  return envProxy || DEFAULT_GEMINI_PROXY_URL;
}

export function getGeminiApiKey() {
  if (typeof window !== "undefined") {
    const stored = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    if (stored) return stored;
  }
  return (import.meta.env?.VITE_GEMINI_API_KEY || "").trim();
}

export function setGeminiApiKey(key) {
  if (typeof window === "undefined") return;
  if (!key || !key.trim()) {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  } else {
    localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
  }
  window.dispatchEvent(new CustomEvent("hortaviva_gemini_key_changed"));
}

// Sempre ativo por defeito através do proxy seguro Cloudflare Worker (sem exigir chave ao utilizador)
export function hasGeminiApiKey() {
  return Boolean(getGeminiApiKey() || getGeminiProxyUrl());
}

export function isUsingCustomGeminiKey() {
  return Boolean(typeof window !== "undefined" && (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim());
}

// Apenas modelos ativos na API Gemini (gemini-2.5-flash e gemini-2.0-flash foram descontinuados)
// gemini-flash-latest mapeia automaticamente para gemini-3.8-flash no Worker atual
const GEMINI_MODELS = [
  "gemini-flash-latest",
  "gemini-3.8-flash",
];

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function getDirectApiUrl(model) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

function extractCandidateText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return "";
  // Ignorar blocos internos de raciocínio ("thought: true") devolvidos por modelos Gemini Flash recentes
  const answerParts = parts.filter((p) => !p?.thought && typeof p?.text === "string");
  if (answerParts.length > 0) {
    return answerParts.map((p) => p.text).join("\n").trim();
  }
  return parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("\n").trim();
}

async function callModelEndpoint(model, bodyToSend) {
  const customKey = isUsingCustomGeminiKey() ? getGeminiApiKey() : "";
  const proxyUrl = getGeminiProxyUrl();

  // Preferir o proxy Cloudflare seguro (exceto se o utilizador configurou manualmente a sua própria chave)
  if (!customKey && proxyUrl) {
    return fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, payload: bodyToSend }),
    });
  }

  const keyToUse = customKey || getGeminiApiKey();
  if (!keyToUse) {
    const err = new Error("Serviço Google Gemini indisponível.");
    err.code = "API_KEY_MISSING";
    throw err;
  }

  return fetch(getDirectApiUrl(model), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": keyToUse,
    },
    body: JSON.stringify(bodyToSend),
  });
}

async function generateContent(payload) {
  const regionalPayload = {
    ...payload,
    systemInstruction: {
      parts: [
        ...(payload.systemInstruction?.parts || []),
        { text: getRegionalAIContext() },
      ],
    },
  };

  let lastError = null;
  let primaryError = null;

  for (const model of GEMINI_MODELS) {
    let bodyToSend = regionalPayload;
    let strippedSchema = false;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await callModelEndpoint(model, bodyToSend);

        if (response.ok) {
          return await response.json();
        }

        const errText = await response.text();
        let detail = errText;
        try {
          detail = JSON.parse(errText)?.error?.message || JSON.parse(errText)?.error || errText;
        } catch {}

        lastError = new Error(`Erro na API Google Gemini (${response.status}): ${detail}`);
        if (!primaryError) primaryError = lastError;

        if (response.status === 401 || (response.status === 403 && /api key|expired|invalid|permission/i.test(String(detail)))) {
          throw lastError;
        }

        if (
          response.status === 400 &&
          !strippedSchema &&
          bodyToSend?.generationConfig?.responseSchema
        ) {
          strippedSchema = true;
          const { responseSchema: _ignored, ...restGenConfig } = bodyToSend.generationConfig;
          bodyToSend = { ...bodyToSend, generationConfig: restGenConfig };
          continue;
        }

        if (response.status === 404 || response.status === 400) {
          break;
        }

        const transient = [429, 500, 502, 503, 504].includes(response.status);
        if (transient && attempt === 0) {
          await wait(700);
          continue;
        }
        break;
      } catch (error) {
        lastError = error;
        if (!primaryError) primaryError = error;
        if (error?.message?.includes("(401)") || error?.message?.includes("(403)")) {
          throw error;
        }
        if (attempt === 0) {
          await wait(500);
          continue;
        }
      }
    }
  }

  throw primaryError || lastError || new Error("Não foi possível contactar a IA da Google.");
}

export async function fileToBase64(file) {
  if (typeof document !== "undefined" && typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1280;
      let width = bitmap.width;
      let height = bitmap.height;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, width, height);
        bitmap.close?.();
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        const comma = dataUrl.indexOf(",");
        if (comma !== -1) return { base64: dataUrl.slice(comma + 1), mimeType: "image/jpeg" };
      }
      bitmap.close?.();
    } catch {
      // Fallback para FileReader
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = reader.result;
        if (typeof result === "string") {
          const base64Data = result.includes(",") ? result.split(",")[1] : result;
          resolve({ base64: base64Data, mimeType: file.type || "image/jpeg" });
        } else {
          reject(new Error("Formato de leitura de imagem inválido."));
        }
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

function cleanJsonText(raw) {
  if (!raw) return "{}";
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned.trim();
}

export async function testGeminiApiKey(candidateKey) {
  const payload = {
    contents: [{ parts: [{ text: "Responde apenas: OK" }] }],
    generationConfig: { maxOutputTokens: 256, temperature: 0 },
  };
  const target = (candidateKey || "").trim();
  const response = target
    ? await fetch(getDirectApiUrl("gemini-flash-latest"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": target },
        body: JSON.stringify(payload),
      })
    : await fetch(getGeminiProxyUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gemini-flash-latest", payload }),
      });

  if (response.ok) return true;
  const txt = await response.text();
  throw new Error(`Chave/serviço recusado (${response.status}): ${txt}`);
}

export async function identifyPlantWithGemini(file, prompt, schema) {
  const encoded = await fileToBase64(file);
  const base64 = typeof encoded === "string" ? encoded : encoded.base64;
  const mimeType = (typeof encoded === "object" && encoded.mimeType) || file.type || "image/jpeg";

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      ...(schema ? { responseSchema: schema } : {}),
      temperature: 0.2,
    },
  };

  const data = await generateContent(payload);
  const rawText = extractCandidateText(data);

  if (!rawText) {
    throw new Error("A IA do Google não retornou conteúdo para esta fotografia.");
  }

  return JSON.parse(cleanJsonText(rawText));
}

export async function askGeminiAgriculturalAI(prompt) {
  const data = await generateContent({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4 },
  });
  const rawText = extractCandidateText(data);
  if (!rawText) {
    throw new Error("A IA não gerou uma resposta.");
  }
  return rawText;
}

export async function askGeminiAboutPhoto(file, prompt) {
  const encoded = await fileToBase64(file);
  const base64 = typeof encoded === "string" ? encoded : encoded.base64;
  const mimeType = (typeof encoded === "object" && encoded.mimeType) || file.type || "image/jpeg";
  const data = await generateContent({
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: { temperature: 0.35 },
  });
  const answer = extractCandidateText(data);
  if (!answer) {
    throw new Error("A IA não gerou uma resposta para esta fotografia.");
  }
  return answer;
}

const PODA_MONDA_SCHEMA = {
  type: "object",
  properties: {
    plant_name: { type: "string" },
    scientific_name: { type: "string" },
    detected_subject: { type: "string" },
    operation_type: { type: "string", enum: ["poda", "monda"] },
    operation_subtype: { type: "string" },
    user_preference_match: { type: "string" },
    visual_assessment: { type: "string" },
    urgency: { type: "string", enum: ["ideal_agora", "pode_esperar", "atencao_epoca_errada"] },
    season_timing_advice: { type: "string" },
    what_to_do: { type: "array", items: { type: "string" } },
    how_to_do: { type: "array", items: { type: "string" } },
    tools_needed: { type: "string" },
    cut_technique: { type: "string" },
    cautions_and_healing: { type: "string" },
    pro_tip: { type: "string" },
  },
  required: [
    "plant_name",
    "operation_type",
    "operation_subtype",
    "visual_assessment",
    "urgency",
    "season_timing_advice",
    "what_to_do",
    "how_to_do",
    "tools_needed",
    "cut_technique",
  ],
};

export async function analyzePodaMondaWithGemini(file, userPreference = "auto") {
  const preferenceText =
    userPreference === "poda"
      ? "Pretendo fazer PODA (cortar ramos, rebentos ladrões, limpeza, arejamento ou condução)"
      : userPreference === "monda"
      ? "Pretendo fazer MONDA (desbaste de frutos em excesso, flores, botões ou desbaste de sementeiras/ervas)"
      : "Não tenho a certeza, pretendo que a IA analise a foto e determine se a planta precisa de Poda ou de Monda";

  const prompt = `És um assistente agronómico com experiência em pomares, vinhas e hortas, atento às limitações da análise por fotografia.
Analisa atentamente esta fotografia enviada por um agricultor/jardineiro.

INTENÇÃO DO UTILIZADOR:
${preferenceText}.

A TUA MISSÃO É FORNECER UMA AVALIAÇÃO VISUAL PRÁTICA, DISTINGUINDO OBSERVAÇÕES DE HIPÓTESES:
1. IDENTIFICAR a planta/árvore visível (ex.: Laranjeira, Macieira, Oliveira, Tomateiro, Videira, Pereira, Couve, etc.).
2. CONFIRMAR a operação adequada ("poda" ou "monda") e validar a escolha em user_preference_match.
3. VISUAL_ASSESSMENT: Diagnóstico minucioso do que está visível na foto.
4. URGÊNCIA & ÉPOCA: Usa o contexto regional do sistema e a fase observada. Define urgency ("ideal_agora", "pode_esperar", ou "atencao_epoca_errada") e explica em season_timing_advice.
5. WHAT_TO_DO: 2 a 5 ações concretas e imediatas.
6. HOW_TO_DO: Passo a passo técnico adaptado à foto.
7. TOOLS_NEEDED: Ferramentas exatas recomendadas.
8. CUT_TECHNIQUE: Técnica do corte (bisel a 45°, preservar anel cicatricial).
9. CAUTIONS_AND_HEALING: Desinfeção e pasta cicatrizante.
10. PRO_TIP: Dica prática profissional.

Responde segundo o esquema JSON solicitado, usando a língua escolhida no contexto regional e mantendo os valores enum do esquema.`;

  return identifyPlantWithGemini(file, prompt, PODA_MONDA_SCHEMA);
}
