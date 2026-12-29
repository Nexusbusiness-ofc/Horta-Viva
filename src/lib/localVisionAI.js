import { DEFAULT_PLANTS } from "./plantsData.js";
import { DEFAULT_ANIMALS, DEFAULT_MUSHROOMS, DEFAULT_PODAS } from "./catalogData.js";
import { findPlantInCatalog } from "./aiService.js";
import { resolveAssetUrl } from "./utils.js";

let mobilenetModelPromise = null;
let embeddingsIndexPromise = null;

// Mapa de classes ImageNet para espécies agrícolas, hortícolas e animais da Horta Viva
const IMAGENET_HORTAVIVA_MAP = [
  // Aves e animais de capoeira
  { pattern: /\b(hen|cock|rooster)\b/i, name: "Galinhas Poedeiras", subject_type: "animal", query: "galinha" },
  { pattern: /\b(drake|duck|mallard)\b/i, name: "Patos", subject_type: "animal", query: "pato" },
  { pattern: /\bgoose\b/i, name: "Gansos", subject_type: "animal", query: "ganso" },
  { pattern: /\bpeacock\b/i, name: "Pavões", subject_type: "animal", query: "pavão" },
  { pattern: /\bquail|partridge\b/i, name: "Codornizes", subject_type: "animal", query: "codorniz" },
  { pattern: /\bturkey\b/i, name: "Perus", subject_type: "animal", query: "peru" },

  // Mamíferos da quinta
  { pattern: /\b(hog|pig|squealer|wild boar|boar)\b/i, name: "Porcos", subject_type: "animal", query: "porco" },
  { pattern: /\b(ram|bighorn|sheep|ewe|lamb)\b/i, name: "Ovelhas", subject_type: "animal", query: "ovelha" },
  { pattern: /\b(ibex|goat)\b/i, name: "Cabras", subject_type: "animal", query: "cabra" },
  { pattern: /\b(ox|water buffalo|bull|cow|bison)\b/i, name: "Vacas / Bovinos", subject_type: "animal", query: "vaca" },
  { pattern: /\b(sorrel|horse|pony)\b/i, name: "Cavalos", subject_type: "animal", query: "cavalo" },
  { pattern: /\b(wood rabbit|cottontail|hare|angora)\b/i, name: "Coelhos", subject_type: "animal", query: "coelho" },
  { pattern: /\b(sheepdog|retriever|spaniel|terrier|hound|boxer|collie|beagle|labrador)\b/i, name: "Cão de Quinta / Guarda", subject_type: "animal", query: "cão" },
  { pattern: /\b(tabby|tiger cat|persian cat|siamese cat|egyptian cat)\b/i, name: "Gato da Quinta", subject_type: "animal", query: "gato" },

  // Polinizadores e pragas
  { pattern: /\b(bee|honeybee|apiary)\b/i, name: "Abelhas", subject_type: "animal", query: "abelha" },
  { pattern: /\b(ladybug|ladybeetle|ladybird)\b/i, name: "Joaninha (Inseto Benéfico)", subject_type: "animal", query: "joaninha", beneficial: true },
  { pattern: /\b(snail|slug)\b/i, name: "Caracol / Lesma (Praga da Horta)", subject_type: "animal", query: "lesma", pest: true, minProb: 0.45 },
  { pattern: /\b(cabbage butterfly|monarch|sulphur butterfly|ringlet|lycaenid)\b/i, name: "Borboleta Polinizadora", subject_type: "animal", query: "borboleta" },
  { pattern: /\b(beetle|weevil|cricket|grasshopper|mantis|aphid)\b/i, name: "Inseto / Possível Praga de Horta", subject_type: "animal", query: "praga", pest: true, minProb: 0.45 },

  // Cogumelos (apenas classes inequívocas para evitar falsos positivos com frutos/tubérculos)
  { pattern: /\b(bolete|mushroom|agaric|hen-of-the-woods)\b/i, name: "Cogumelo Silvestre", subject_type: "planta", query: "cogumelo", isMushroom: true, minProb: 0.35 },

  // Hortícolas & Legumes
  { pattern: /\bhead cabbage\b/i, name: "Couve", subject_type: "planta", query: "couve" },
  { pattern: /\bbroccoli\b/i, name: "Brócolos", subject_type: "planta", query: "brócolos" },
  { pattern: /\bcauliflower\b/i, name: "Couve-flor", subject_type: "planta", query: "couve-flor" },
  { pattern: /\b(zucchini|courgette)\b/i, name: "Curgete", subject_type: "planta", query: "curgete" },
  { pattern: /\bcucumber\b/i, name: "Pepino", subject_type: "planta", query: "pepino" },
  { pattern: /\bbell pepper\b/i, name: "Pimento", subject_type: "planta", query: "pimento" },
  { pattern: /\b(artichoke|cardoon)\b/i, name: "Alcachofra", subject_type: "planta", query: "alcachofra" },
  { pattern: /\b(butternut squash|acorn squash|spaghetti squash|pumpkin)\b/i, name: "Abóbora", subject_type: "planta", query: "abóbora" },
  { pattern: /\b(corn|ear)\b/i, name: "Milho", subject_type: "planta", query: "milho" },
  { pattern: /\bsweet potato\b/i, name: "Batata-doce", subject_type: "planta", query: "batata-doce" },
  { pattern: /\brapeseed\b/i, name: "Nabiça / Couve", subject_type: "planta", query: "couve" },
  { pattern: /\bpot, flowerpot|greenhouse\b/i, name: "Planta de Horta / Vaso", subject_type: "planta", query: "manjericão" },

  // Frutos e Árvores
  { pattern: /\bstrawberry\b/i, name: "Morango", subject_type: "planta", query: "morango" },
  { pattern: /\borange\b/i, name: "Laranja", subject_type: "planta", query: "laranja" },
  { pattern: /\blemon\b/i, name: "Limão", subject_type: "planta", query: "limão" },
  { pattern: /\bfig\b/i, name: "Figo", subject_type: "planta", query: "figo" },
  { pattern: /\bpomegranate\b/i, name: "Romã", subject_type: "planta", query: "romã" },
  { pattern: /\bgranny smith\b/i, name: "Maçã", subject_type: "planta", query: "maçã" },
  { pattern: /\bpineapple\b/i, name: "Ananás", subject_type: "planta", query: "ananás" },
  { pattern: /\bbanana\b/i, name: "Banana", subject_type: "planta", query: "banana" },
  { pattern: /\bchestnut\b/i, name: "Castanha", subject_type: "planta", query: "castanheiro" },
  { pattern: /\bsunflower|daisy\b/i, name: "Girassol / Flor de Horta", subject_type: "planta", query: "girassol" },
];

async function getMobileNetModel() {
  if (!mobilenetModelPromise) {
    mobilenetModelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const mobilenet = await import("@tensorflow-models/mobilenet");
      const localUrl = resolveAssetUrl("models/mobilenet/model.json");
      try {
        return await mobilenet.load({
          version: 2,
          alpha: 1.0,
          modelUrl: localUrl,
          inputRange: [0, 1],
        });
      } catch (err) {
        console.warn("Falha ao carregar modelo local, a tentar fallback remoto:", err);
        return await mobilenet.load({
          version: 2,
          alpha: 1.0,
          modelUrl: "https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json",
          inputRange: [0, 1],
        });
      }
    })().catch((err) => {
      mobilenetModelPromise = null;
      throw err;
    });
  }
  return mobilenetModelPromise;
}

function decodeInt8Base64(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const vec = new Float32Array(len);
  let norm = 0;
  for (let i = 0; i < len; i++) {
    const byte = binary.charCodeAt(i);
    const signed = byte > 127 ? byte - 256 : byte;
    vec[i] = signed;
    norm += signed * signed;
  }
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < len; i++) {
    vec[i] /= norm;
  }
  return vec;
}

async function getEmbeddingsIndex() {
  if (!embeddingsIndexPromise) {
    embeddingsIndexPromise = (async () => {
      try {
        const res = await fetch(resolveAssetUrl("models/hortaviva-embeddings.json"));
        if (!res.ok) return [];
        const json = await res.json();
        return (json.entries || []).map((entry) => ({
          id: entry.id,
          name: entry.name,
          type: entry.type,
          vec: decodeInt8Base64(entry.emb),
        }));
      } catch {
        return [];
      }
    })();
  }
  return embeddingsIndexPromise;
}

function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

/**
 * Converte File/Blob para Canvas 224x224 + extrai estatísticas visuais de cor/saúde foliar
 */
async function drawFileOntoCanvas(file, ctx, size) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      ctx.drawImage(bitmap, 0, 0, size, size);
      bitmap.close?.();
      return;
    } catch {
      // Fallback via <img> para WebViews antigos
    }
  }
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, size, size);
        resolve();
      };
      img.onerror = reject;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadFileToCanvasAndStats(file) {
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  await drawFileOntoCanvas(file, ctx, 224);

  const { data } = ctx.getImageData(0, 0, 224, 224);
  let greenPx = 0;
  let yellowPx = 0;
  let brownSpotPx = 0;
  let palePowderyPx = 0;
  let totalPx = 224 * 224;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;

    // Verde vegetal saudável
    if (g > r + 10 && g > b + 12 && g > 45) {
      greenPx++;
    }
    // Amarelecimento / clorose (R e G altos, B baixo)
    else if (r > 135 && g > 125 && b < 95 && Math.abs(r - g) < 50 && sat > 0.3) {
      yellowPx++;
    }
    // Manchas escuras/necróticas ou acastanhadas em tecidos
    else if (r > g + 8 && g >= b && r > 55 && r < 145 && b < 75 && sat > 0.25) {
      brownSpotPx++;
    }
    // Esbranquiçado de baixa saturação sobre folhagem (oídio / reflexo)
    else if (r > 195 && g > 195 && b > 195 && sat < 0.14) {
      palePowderyPx++;
    }
  }

  const vegPx = greenPx + yellowPx + brownSpotPx;
  const yellowRatio = vegPx > 200 ? yellowPx / vegPx : 0;
  const brownRatio = vegPx > 200 ? brownSpotPx / vegPx : 0;
  const greenRatio = greenPx / totalPx;
  const paleRatio = palePowderyPx / totalPx;

  return {
    canvas,
    stats: { greenRatio, yellowRatio, brownRatio, paleRatio, hasVegetation: greenRatio > 0.12 },
  };
}

function analyzeVisualPlantHealth(stats, speciesName) {
  if (!stats.hasVegetation) {
    return {
      health_status: "saudavel",
      detected_diseases: "Sem manchas foliares evidentes detetadas na análise local",
      health_assessment: `Identificação local concluída para ${speciesName}. Não foram detetados sinais cromáticos óbvios de clorose severa ou necrose na imagem analisada.`,
    };
  }
  if (stats.brownRatio > 0.22 && stats.yellowRatio > 0.16) {
    return {
      health_status: "doente",
      detected_diseases: "Possíveis manchas foliares / necrose ou stresse avançado observados pelas tonalidades amarelas e acastanhadas",
      health_assessment: `A análise visual local de ${speciesName} detetou áreas significativas amareladas e acastanhadas na folhagem, compatíveis com fungos foliares (ex.: míldio/alternariose), queimadura ou deficiência nutricional.`,
    };
  }
  if (stats.yellowRatio > 0.24) {
    return {
      health_status: "alerta",
      detected_diseases: "Sinais visuais de amarelecimento (clorose ligeira ou falta de azoto/rega irregular)",
      health_assessment: `A análise cromática da imagem de ${speciesName} indica zonas amareladas na folhagem. Verifica a drenagem do solo, frequência de rega e eventual carência de azoto ou ferro.`,
    };
  }
  return {
    health_status: "saudavel",
    detected_diseases: "Nenhuma doença ou praga óbvia detetada pela análise visual local",
    health_assessment: `Folhagem e tons predominantes de ${speciesName} apresentam aspeto vigoroso e coloração natural equilibrada.`,
  };
}

function mapImageNetClass(className) {
  for (const entry of IMAGENET_HORTAVIVA_MAP) {
    if (entry.pattern.test(className)) {
      return entry;
    }
  }
  return null;
}

function buildAnimalResult(animalRecord, fallbackName, confidence, extraNote) {
  const isPest = fallbackName?.toLowerCase().includes("lesma") || fallbackName?.toLowerCase().includes("praga");
  const isBeneficial = fallbackName?.toLowerCase().includes("joaninha") || fallbackName?.toLowerCase().includes("abelha");
  const a = animalRecord || {};

  return {
    identified: true,
    subject_type: "animal",
    farm_animal_id: a.id,
    name: a.name || fallbackName || "Animal da Quinta",
    scientific_name: a.scientific_name || (isBeneficial ? "Inseto auxiliar da horta" : "Espécie de quinta"),
    category: a.category || (isPest ? "Praga de Horta" : isBeneficial ? "Polinizador / Auxiliar" : "Animais da Quinta"),
    confidence,
    description: `${a.name || fallbackName} identificado por IA local no dispositivo.${extraNote ? ` (${extraNote})` : ""}`,
    health_status: isPest ? "alerta" : "saudavel",
    health_assessment: isPest
      ? "Organismo detetado na imagem que pode causar danos em folhas tenras ou frutos se estiver em excesso na horta."
      : "Animal identificado com sucesso pela análise visual local no dispositivo.",
    detected_diseases: isPest
      ? "Presença de organismo potencialmente prejudicial às culturas."
      : "Nenhum sinal clínico grave visível na análise local.",
    diet: a.feeding || (isBeneficial ? "Néctar, pólen ou pulgões/pragas da horta." : "Alimentação equilibrada, pastagem fresca e água limpa diária."),
    housing_space: a.shelter || (isBeneficial ? "Hotéis de insetos, flores melíferas e zonas sem pesticidas químicos." : "Abrigo seco, arejado, cama limpa de palha e proteção contra predadores."),
    farm_benefit: a.garden_role || a.products || "Contribui para o equilíbrio ecológico e fertilidade da quinta.",
    behavior_tips: a.fun_fact || "Observar comportamento diário, apetite e vitalidade.",
    common_diseases: "Parasitoses externas/internas e infeções respiratórias em condições de humidade excessiva.",
    animal_pests: "Ácaros, piolhos, carraças ou moscas.",
    prevention_and_care: "Manter comedouros, bebedouros e camas limpos; inspecionar regularmente pelagem/plumagem.",
    immediate_actions: isPest
      ? [
          "Recolher manualmente ao amanhecer ou fim do dia se estiver em excesso.",
          "Usar barreiras naturais (cinza, casca de ovo triturada ou armadilhas de cerveja para lesmas).",
          "Inspecionar as folhas vizinhas em busca de posturas."
        ]
      : [
          "Confirmar disponibilidade de água fresca e limpa.",
          "Observar vitalidade, plumagem/pelagem e apetite.",
          "Consultar a ficha completa na secção Animais da Quinta."
        ],
  };
}

function buildPlantResult(catalogData, fallbackName, confidence, healthInfo, extraNote) {
  const c = catalogData || {};
  return {
    identified: true,
    subject_type: "planta",
    name: c.name || fallbackName,
    scientific_name: c.scientific_name || "",
    category: c.category || "Cultura da Horta",
    confidence,
    description: c.description || `${c.name || fallbackName} identificado através da visão computacional integrada da Horta Viva.${extraNote ? ` (${extraNote})` : ""}`,
    health_status: healthInfo.health_status,
    health_assessment: healthInfo.health_assessment,
    detected_diseases: healthInfo.detected_diseases,
    action_water: c.water
      ? `Rega recomendada: ${c.water}. Mantém o solo húmido sem encharcar as raízes.`
      : "Regar preferencialmente ao início da manhã ou fim da tarde diretamente na base.",
    action_harvest: c.when_to_harvest || "Colher no ponto ótimo de maturação quando o tamanho e a cor forem uniformes.",
    action_treatment:
      healthInfo.health_status === "saudavel"
        ? "Preventivamente, manter boa ventilação e aplicar extrato de urtiga ou cavalinha a cada 15 dias."
        : "Retirar folhas muito afetadas e aplicar tratamento biológico (calda de alho, sabão potássico ou calda bordalesa conforme o caso).",
    action_pruning: "Remover folhas secas, amarelas ou em contacto com o solo para melhorar o arejamento.",
    immediate_actions:
      healthInfo.health_status === "saudavel"
        ? [
            "Manter o ritmo regular de rega junto à raiz.",
            "Inspecionar a página inferior das folhas semanalmente.",
            "Consultar os melhores companheiros no Centro de Sabedoria Agrícola."
          ]
        : [
            "Isolar/remover as folhas mais afetadas (não colocar no compostor se houver fungos).",
            "Evitar molhar as folhas durante a rega.",
            "Aplicar calda biológica preventiva (urtiga, alho ou sabão potássico)."
          ],
    sun: c.sun || "Sol pleno",
    water: c.water || "Moderada",
    soil: c.soil || "Solo fértil e bem drenado com matéria orgânica",
    when_to_plant: c.when_to_plant || "Primavera / Outono conforme clima regional",
    when_to_harvest: c.when_to_harvest || "Após maturação da cultura",
    common_pests: c.common_pests || "Pulgões, mosca-branca, lesmas e míldio.",
    tips: c.tips || "Associa esta cultura com aromáticas como manjericão ou calêndula para afastar pragas naturalmente.",
  };
}

/**
 * Identificação visual 100% local (sem chave API), usando TensorFlow.js MobileNet V2
 * + base vetorial das espécies da Horta Viva + análise cromática foliar.
 */
export async function identifyWithLocalAI(file, farmAnimals = []) {
  const [{ canvas, stats }, model, index] = await Promise.all([
    loadFileToCanvasAndStats(file),
    getMobileNetModel(),
    getEmbeddingsIndex(),
  ]);

  const predictions = await model.classify(canvas, 6);
  let bestMapped = null;
  let bestMappedProb = 0;

  for (const pred of predictions) {
    const mapped = mapImageNetClass(pred.className);
    if (mapped && pred.probability > bestMappedProb) {
      bestMapped = mapped;
      bestMappedProb = pred.probability;
      break;
    }
  }

  // Comparar embedding visual com todas as 157 espécies da Horta Viva
  let bestEmbedMatch = null;
  let bestEmbedScore = 0;

  if (index.length > 0) {
    const embTensor = model.infer(canvas, true);
    const raw = await embTensor.data();
    embTensor.dispose();

    let norm = 0;
    for (let i = 0; i < raw.length; i++) norm += raw[i] * raw[i];
    norm = Math.sqrt(norm) || 1;
    const vec = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) vec[i] = raw[i] / norm;

    for (const item of index) {
      const score = cosineSimilarity(vec, item.vec);
      if (score > bestEmbedScore) {
        bestEmbedScore = score;
        bestEmbedMatch = item;
      }
    }
  }

  const allAnimals = farmAnimals && farmAnimals.length > 0 ? farmAnimals : DEFAULT_ANIMALS;

  // Decisão híbrida: dar prioridade a correspondência visual exata do catálogo da Horta Viva
  // quando o MobileNet não tem confiança muito alta, evitando falsos positivos (ex.: feijão -> lesma).
  const minMappedProb = bestMapped?.minProb || 0.28;
  const preferEmbed = bestEmbedMatch && bestEmbedScore >= 0.72 && bestMappedProb < 0.55;

  if (bestMapped && bestMappedProb >= minMappedProb && !preferEmbed) {
    const conf = bestMappedProb >= 0.45 ? "alta" : bestMappedProb >= 0.22 ? "média" : "baixa";
    const note = `IA Local · ${Math.round(bestMappedProb * 100)}%`;

    if (bestMapped.subject_type === "animal") {
      const q = (bestMapped.query || bestMapped.name).toLowerCase();
      const animalRec = allAnimals.find((a) => a.name.toLowerCase().includes(q));
      return buildAnimalResult(animalRec, bestMapped.name, conf, note);
    }

    if (bestMapped.isMushroom) {
      const m = DEFAULT_MUSHROOMS[0];
      return buildPlantResult(
        {
          name: "Cogumelo Silvestre",
          scientific_name: m?.scientific_name || "Fungi / Basidiomycota",
          category: "Cogumelos",
          description: "Cogumelo detetado por visão computacional. Atenção máxima: nunca consumas cogumelos silvestres sem validação presencial de um micologista experiente!",
          sun: "Sombra / Sub-bosque húmido",
          water: "Humidade elevada",
          soil: "Matéria orgânica / Floresta",
          when_to_plant: "Outono após as primeiras chuvas",
          when_to_harvest: "Outono / Primavera",
          common_pests: "Lesmas e larvas de dípteros",
          tips: "Consulta o Guia Micológico da Horta Viva para comparar características de comestibilidade e toxicidade.",
        },
        "Cogumelo Silvestre",
        conf,
        {
          health_status: "alerta",
          detected_diseases: "Verificar rigorosamente comestibilidade vs. espécies tóxicas semelhantes.",
          health_assessment: "Identificado como cogumelo. Confirma lâminas, anel, volva e habitat antes de qualquer recolha.",
        },
        note
      );
    }

    const catalogPlant = findPlantInCatalog(bestMapped.query || bestMapped.name);
    const displayName = catalogPlant?.name || bestMapped.name;
    const healthInfo = analyzeVisualPlantHealth(stats, displayName);
    return buildPlantResult(catalogPlant, displayName, conf, healthInfo, note);
  }

  // Caso contrário, usar correspondência vetorial com o catálogo oficial da Horta Viva
  if (bestEmbedMatch && bestEmbedScore >= 0.42) {
    const conf = bestEmbedScore >= 0.68 ? "alta" : bestEmbedScore >= 0.54 ? "média" : "baixa";
    const note = `IA Visual Local · ${Math.round(bestEmbedScore * 100)}% semelhança`;

    if (bestEmbedMatch.type === "animal") {
      const animalRec =
        allAnimals.find((a) => a.id === bestEmbedMatch.id || a.name === bestEmbedMatch.name) ||
        allAnimals.find((a) => bestEmbedMatch.name.toLowerCase().includes(a.name.toLowerCase()));
      return buildAnimalResult(animalRec, bestEmbedMatch.name, conf, note);
    }

    if (bestEmbedMatch.type === "cogumelo") {
      const m = DEFAULT_MUSHROOMS.find((x) => x.id === bestEmbedMatch.id || x.name === bestEmbedMatch.name) || DEFAULT_MUSHROOMS[0];
      return buildPlantResult(
        {
          name: m.name,
          scientific_name: m.scientific_name,
          category: "Cogumelos Silvestres",
          description: `${m.name} (${m.scientific_name || ""}). Habitat: ${m.habitat || "Bosques e prados"}. ${m.safety_warning || "Validar sempre com especialista antes de consumir."}`,
          sun: "Sombra / Sub-bosque",
          water: "Humidade ambiente elevada",
          soil: m.habitat || "Solo rico em húmus florestal",
          when_to_harvest: m.season || "Outono",
          tips: m.safety_warning || "Consulta a página Cogumelos da app para segurança alimentar.",
        },
        m.name,
        conf,
        {
          health_status: m.edibility === "Tóxico" || m.edibility === "Mortal" ? "doente" : "alerta",
          detected_diseases: `Classificação micológica de referência: ${m.edibility || "Verificar"}`,
          health_assessment: m.lookalikes ? `Espécies parecidas a ter atenção: ${m.lookalikes}` : "Confirmar sempre as características físicas antes do consumo.",
        },
        note
      );
    }

    const catalogPlant = findPlantInCatalog(bestEmbedMatch.name);
    const displayName = catalogPlant?.name || bestEmbedMatch.name;
    const healthInfo = analyzeVisualPlantHealth(stats, displayName);
    return buildPlantResult(catalogPlant, displayName, conf, healthInfo, note);
  }

  return {
    identified: false,
    subject_type: "nenhum",
    name: "Não identificado",
    health_assessment: "Não foi possível reconhecer claramente uma planta ou animal nesta fotografia. Experimenta aproximar a câmara ao sujeito com boa iluminação natural.",
  };
}

/**
 * Gera resposta local inteligente baseada na ficha identificada e catálogo
 * quando não há chave Gemini ou internet.
 */
export function answerPhotoQuestionLocally(question, result) {
  const q = (question || "").toLowerCase();
  const name = result?.name || "esta espécie";

  if (result?.subject_type === "animal") {
    if (/doen|sintom|apatia|pena|ferid|parasit|ácaro|carraç|piolho/.test(q)) {
      return `🐾 **Saúde e Doenças de ${name}:**\n• **Doenças comuns:** ${result.common_diseases || "Infeções respiratórias e parasitoses."}\n• **Parasitas frequentes:** ${result.animal_pests || "Ácaros, piolhos e carraças."}\n• **Prevenção:** ${result.prevention_and_care || "Manter abrigo seco, limpo e desparasitação regular."}\n\n⚠️ Se o animal apresentar apatia prolongada ou febre, consulta um médico veterinário.`;
    }
    if (/aliment|comer|ração|comida|dieta|água/.test(q)) {
      return `🌾 **Alimentação ideal para ${name}:**\n${result.diet || "Ração equilibrada, forragem/pastagem fresca e água limpa renovada todos os dias."}`;
    }
    if (/abrig|capoeir|espaç|cerca|dormir/.test(q)) {
      return `🏡 **Alojamento para ${name}:**\n${result.housing_space || "Abrigo seco, sem correntes de ar, com cama de palha limpa e área exterior protegida."}`;
    }
    return `🐾 **Sobre ${name}:**\n• **Alimentação:** ${result.diet || "—"}\n• **Benefício na quinta:** ${result.farm_benefit || "—"}\n• **Ações recomendadas:** ${(result.immediate_actions || []).join(" · ")}`;
  }

  if (/rega|água|seco|humidade|murcho/.test(q)) {
    return `💧 **Rega recomendada para ${name}:**\n${result.action_water || result.water || "Manter humidade regular junto às raízes, regando de manhã ou ao fim da tarde sem molhar as folhas."}`;
  }
  if (/praga|doen|fung|amarel|mancha|trat|químic|pulg|míldio|oídio/.test(q)) {
    return `🛡️ **Tratamento biológico para ${name}:**\n${result.action_treatment || "Remove folhas afetadas e aplica calda de urtiga, alho ou sabão potássico."}\n\n🐛 **Pragas habituais:** ${result.common_pests || "Pulgões, lesmas e ácaros."}`;
  }
  if (/colh|madur|quando|apanhar|plantar|seme/.test(q)) {
    return `🧺 **Épocas de ${name}:**\n• **Plantação/Sementeira:** ${result.when_to_plant || "Primavera/Outono"}\n• **Colheita:** ${result.when_to_harvest || result.action_harvest || "Quando atingir maturação uniforme."}`;
  }
  return `🌱 **Plano de cuidados para ${name}:**\n• **Sol:** ${result.sun || "Sol pleno"}\n• **Solo:** ${result.soil || "Fértil e bem drenado"}\n• **Passos imediatos:** ${(result.immediate_actions || []).join(" · ") || result.tips || "Manter rega e vigilância regular."}`;
}

/**
 * Análise local de Poda ou Monda a partir da fotografia + catálogo DEFAULT_PODAS/DEFAULT_MONDAS
 */
export async function analyzePodaMondaLocally(file, userPreference = "auto") {
  const vision = await identifyWithLocalAI(file, []);
  const plantName = vision?.name && vision.name !== "Não identificado" ? vision.name : "Árvore de Fruto / Cultura da Horta";
  const q = plantName.toLowerCase();

  const matchedPoda = DEFAULT_PODAS.find((p) => p.name.toLowerCase().includes(q) || q.includes(p.name.split("-")[0].trim().toLowerCase()));
  const opType = userPreference === "monda" ? "monda" : "poda";

  if (opType === "monda") {
    return {
      plant_name: plantName,
      scientific_name: vision?.scientific_name || "",
      detected_subject: "Frutos / flores ou plântulas para desbaste",
      operation_type: "monda",
      operation_subtype: "Monda de Desbaste e Equilíbrio",
      user_preference_match: "Análise local orientada para monda e seleção dos frutos/plantas mais vigorosos.",
      visual_assessment: vision?.health_assessment || `Análise local concluída para ${plantName}. Recomenda-se desbastar excessos para concentrar seiva nos exemplares principais.`,
      urgency: "ideal_agora",
      season_timing_advice: "Realiza a monda quando os frutos ainda estiverem pequenos (tamanho de avelã/noz) ou quando as plântulas tiverem 2-3 folhas verdadeiras.",
      what_to_do: [
        "1. Remover frutos muito juntos, pequenos, deformados ou tocados por pragas.",
        "2. Manter apenas 1 a 2 frutos saudáveis por corimbo ou nó, espaçados ~10–15 cm.",
        "3. Garantir circulação de ar e exposição solar uniforme nos restantes."
      ],
      how_to_do: [
        "Segurar o pedúnculo entre os dedos e cortar ou destacar suavemente sem arrancar a casca do ramo.",
        "Começar sempre pelos exemplares interiores ou mais sombreados."
      ],
      tools_needed: "Tesoura de ponta fina bem desinfetada ou desbaste manual cuidadoso.",
      cut_technique: "Corte limpo no pedúnculo preservando os restantes frutos do mesmo cacho.",
      cautions_and_healing: "Não deixar restos de frutos caídos no chão junto ao tronco para evitar pragas.",
      pro_tip: "Menos frutos por ramo significa frutos maiores, mais doces e evita a alternância de produção no ano seguinte.",
    };
  }

  return {
    plant_name: matchedPoda?.name || plantName,
    scientific_name: vision?.scientific_name || "",
    detected_subject: "Ramos e copa analisados localmente",
    operation_type: "poda",
    operation_subtype: matchedPoda ? "Poda Sazonal / Formação & Limpeza" : "Poda de Limpeza e Arejamento",
    user_preference_match: "Análise local de poda baseada no catálogo de fruteiras e árvores da Horta Viva.",
    visual_assessment: matchedPoda?.why || vision?.health_assessment || `Análise visual local para ${plantName}. Foca em abrir o centro da copa à luz solar e remover ramos secos ou cruzados.`,
    urgency: "ideal_agora",
    season_timing_advice: matchedPoda
      ? `Poda de Produção: ${matchedPoda.production_how || matchedPoda.how || "No repouso vegetativo / época recomendada."} | Limpeza: ${matchedPoda.cleaning_how || "Ramos secos em qualquer altura sem geadas."}`
      : "Realizar cortes principais fora de períodos de geada intensa ou chuva forte.",
    what_to_do: [
      "1. Eliminar primeiro todos os ramos secos, partidos ou com sinais de doença (poda de limpeza).",
      "2. Cortar rebentos ladrões (verticais e muito vigorosos sem flores) junto à base.",
      "3. Remover ramos que crescem para o interior da copa ou se cruzam entre si."
    ],
    how_to_do: [
      matchedPoda?.how || "Usar tesoura bypass bem afiada e desinfetada com álcool a 70°.",
      "Fazer o corte em bisel inclinado a 45°, cerca de 0,5 cm acima de um gomo virado para fora."
    ],
    tools_needed: "Tesoura de poda bypass afiada, tesourão de duas mãos e serrote de poda (para ramos > 2,5 cm).",
    cut_technique: "Corte inclinado a 45° para escoar a água da chuva, preservando o anel cicatricial do ramo sem deixar tocos.",
    cautions_and_healing: "Desinfetar a lâmina entre árvores e aplicar pasta cicatrizante em cortes com diâmetro superior a 2 cm.",
    pro_tip: matchedPoda?.tip || "Uma copa bem arejada em formato de taça aberta reduz drasticamente fungos como o míldio e o pedrado.",
  };
}
