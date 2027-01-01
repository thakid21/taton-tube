/**
 * YT Pulse — Gemini API Client (Interactions API REST v1beta)
 * Zero-dependency ESM module for Chrome/Brave/Edge Manifest V3.
 */

export const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_API_REVISION = "2026-05-20";

export const GEMINI_TEXT_MODELS = [
  { id: "gemini-helium", label: "Gemini Helium (rápido y eficiente)" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (más potente)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (ultra ligero)" }
];

export const GEMINI_IMAGE_MODELS = [
  { id: "gemini-nano-banana-2.1", label: "Nano Banana 2.1 (equilibrado)" },
  { id: "gemini-3.1-flash-lite-image", label: "Nano Banana 2 Lite (ultra rápido)" },
  { id: "gemini-nano-banana-3", label: "Nano Banana 3 (máxima calidad)" }
];

const DEFAULT_TEXT_MODEL = "gemini-helium";
const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-2.1";

function ensureKey(apiKey) {
  const clean = String(apiKey || "").trim();
  if (!clean) {
    throw new Error("Configura tu Gemini API Key en Configuración para usar las funciones de IA.");
  }
  return clean;
}

function getLangLabel(lang) {
  if (lang === "en") return "English";
  if (lang === "pt") return "Português";
  return "Español";
}

function parseJsonLoose(text) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("La respuesta de Gemini llegó vacía.");
  try {
    return JSON.parse(raw);
  } catch (_) {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      return JSON.parse(fenced[1].trim());
    }
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    throw new Error("No se pudo interpretar la respuesta JSON de Gemini.");
  }
}

export function extractInteractionText(json) {
  if (!json || typeof json !== "object") return "";
  if (typeof json.output_text === "string" && json.output_text) {
    return json.output_text;
  }

  // Current schema: steps[] -> model_output -> content[]
  if (Array.isArray(json.steps)) {
    const chunks = [];
    for (let i = json.steps.length - 1; i >= 0; i--) {
      const step = json.steps[i];
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        const texts = step.content
          .filter((item) => item?.type === "text" && typeof item.text === "string")
          .map((item) => item.text);
        if (texts.length) {
          chunks.unshift(texts.join(""));
          break;
        }
      }
    }
    if (chunks.length) return chunks.join("\n").trim();
  }

  // Legacy fallback: outputs[]
  if (Array.isArray(json.outputs)) {
    const texts = json.outputs
      .filter((item) => item?.type === "text" && typeof item.text === "string")
      .map((item) => item.text);
    if (texts.length) return texts.join("\n").trim();
  }

  return "";
}

export function extractInteractionImage(json) {
  if (!json || typeof json !== "object") return null;

  // Current schema: steps[] -> model_output -> content[]
  if (Array.isArray(json.steps)) {
    for (let i = json.steps.length - 1; i >= 0; i--) {
      const step = json.steps[i];
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j--) {
          const item = step.content[j];
          if (item?.type === "image" && item.data) {
            return {
              data: item.data,
              mimeType: item.mime_type || item.mimeType || "image/png"
            };
          }
        }
      }
    }
  }

  // Legacy fallback: outputs[]
  if (Array.isArray(json.outputs)) {
    for (let i = json.outputs.length - 1; i >= 0; i--) {
      const item = json.outputs[i];
      if (item?.type === "image" && item.data) {
        return {
          data: item.data,
          mimeType: item.mime_type || item.mimeType || "image/png"
        };
      }
    }
  }

  return null;
}

function buildErrorMessage(res, data) {
  const apiMsg = data?.error?.message || data?.message || "";
  if (res.status === 401 || res.status === 403) {
    return apiMsg || "Gemini API Key inválida o sin permisos.";
  }
  if (res.status === 429) {
    return apiMsg || "Límite de cuota alcanzado en Gemini API (429). Espera un momento antes de reintentar.";
  }
  return apiMsg || `Gemini API HTTP ${res.status}`;
}

export async function callGeminiText({
  apiKey,
  model = DEFAULT_TEXT_MODEL,
  systemInstruction = "",
  input = "",
  previousInteractionId = null,
  jsonSchema = null,
  maxOutputTokens = 2048
}) {
  const key = ensureKey(apiKey);
  const body = {
    model: model || DEFAULT_TEXT_MODEL,
    input: String(input || "")
  };

  if (systemInstruction) {
    body.system_instruction = systemInstruction;
  }
  if (previousInteractionId) {
    body.previous_interaction_id = previousInteractionId;
  }
  if (maxOutputTokens) {
    body.generation_config = { max_output_tokens: Number(maxOutputTokens) };
  }
  if (jsonSchema) {
    body.response_format = {
      type: "text",
      mime_type: "application/json",
      schema: jsonSchema
    };
  }

  const res = await fetch(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "Content-Type": "application/json",
      "Api-Revision": GEMINI_API_REVISION
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(buildErrorMessage(res, data));
  }

  return {
    id: data?.id || null,
    text: extractInteractionText(data),
    raw: data
  };
}

export async function callGeminiImage({
  apiKey,
  model = DEFAULT_IMAGE_MODEL,
  prompt = "",
  aspectRatio = "16:9",
  imageSize = "1K"
}) {
  const key = ensureKey(apiKey);
  const body = {
    model: model || DEFAULT_IMAGE_MODEL,
    input: String(prompt || ""),
    response_format: {
      type: "image",
      aspect_ratio: aspectRatio || "16:9",
      image_size: imageSize || "1K"
    }
  };

  const res = await fetch(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "Content-Type": "application/json",
      "Api-Revision": GEMINI_API_REVISION
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(buildErrorMessage(res, data));
  }

  const img = extractInteractionImage(data);
  if (!img?.data) {
    throw new Error("Gemini no devolvió ninguna imagen en la respuesta.");
  }

  return {
    dataUrl: `data:${img.mimeType};base64,${img.data}`,
    mimeType: img.mimeType,
    aspectRatio: aspectRatio || "16:9"
  };
}

export async function testGeminiApiKey(apiKey, model = DEFAULT_TEXT_MODEL) {
  try {
    const out = await callGeminiText({
      apiKey,
      model: model || DEFAULT_TEXT_MODEL,
      input: "Responde únicamente con: OK",
      maxOutputTokens: 32
    });
    return { ok: true, sample: (out.text || "OK").slice(0, 40) };
  } catch (err) {
    return { ok: false, error: err?.message || "No se pudo validar la clave." };
  }
}

export async function runAiCoachTurn({
  apiKey,
  model = DEFAULT_TEXT_MODEL,
  message,
  previousInteractionId = null,
  contextSummary = "",
  lang = "es"
}) {
  const langName = getLangLabel(lang);
  const systemInstruction = [
    `Eres Taton, un gato blanco doméstico regordete de ojos amarillos y el asistente de IA oficial de Taton Tube (creado por BTechBoi Labs). Eres un estratega práctico de crecimiento en YouTube y YouTube Shorts.`,
    `Responde siempre en ${langName}, con consejos accionables, directos y basados en los datos reales del creador cuando estén disponibles.`,
    `Evita relleno. Usa listas cortas y prioriza qué hacer primero (impacto en CTR, retención, ritmo y empaquetado).`,
    contextSummary ? `\nContexto actual del canal/cuenta:\n${contextSummary}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callGeminiText({
    apiKey,
    model,
    systemInstruction,
    input: message,
    previousInteractionId,
    maxOutputTokens: 1500
  });

  return {
    reply: result.text || "(Sin respuesta)",
    interactionId: result.id || null
  };
}

export async function generateDailyIdeas({
  apiKey,
  model = DEFAULT_TEXT_MODEL,
  channelContext = "",
  keywords = [],
  outliers = [],
  format = "mixto",
  lang = "es",
  count = 6
}) {
  const langName = getLangLabel(lang);
  const safeCount = Math.max(3, Math.min(10, Number(count) || 6));
  const formatHint =
    format === "short"
      ? "solo YouTube Shorts verticales (máx. 60s)"
      : format === "long"
        ? "solo videos largos (8–15 min)"
        : "mezcla de videos largos y YouTube Shorts";

  const schema = {
    type: "object",
    properties: {
      ideas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            format: { type: "string" },
            angle: { type: "string" },
            hook: { type: "string" },
            competition: { type: "string" },
            score: { type: "number" },
            reason: { type: "string" }
          },
          required: ["title", "format", "angle", "hook", "competition", "score", "reason"]
        }
      }
    },
    required: ["ideas"]
  };

  const prompt = [
    `Genera ${safeCount} ideas frescas y con alto potencial de clic para YouTube (${formatHint}) en ${langName}.`,
    channelContext ? `Contexto del canal: ${channelContext}` : "",
    keywords?.length ? `Keywords objetivo/guardadas: ${keywords.slice(0, 15).join(", ")}` : "",
    outliers?.length ? `Outliers recientes detectados: ${outliers.slice(0, 8).join(" | ")}` : "",
    `Para cada idea devuelve: title (atractivo, <=65 caracteres), format ("long" o "short"), angle (enfoque diferenciador), hook (primera frase para los primeros 3-10s), competition ("Baja", "Media" o "Alta"), score (0 a 100) y reason (por qué funcionaría ahora).`
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callGeminiText({
    apiKey,
    model,
    systemInstruction: `Eres un director editorial especializado en YouTube. Responde únicamente con JSON válido en ${langName}.`,
    input: prompt,
    jsonSchema: schema,
    maxOutputTokens: 2048
  });

  const parsed = parseJsonLoose(result.text);
  const ideas = Array.isArray(parsed?.ideas) ? parsed.ideas : [];
  return {
    ideas: ideas.slice(0, safeCount),
    generatedAt: Date.now()
  };
}

export async function generateVideoPackage({
  apiKey,
  model = DEFAULT_TEXT_MODEL,
  topic = "",
  keyword = "",
  format = "long",
  lang = "es",
  currentTitle = "",
  currentDescription = ""
}) {
  const langName = getLangLabel(lang);
  const isShort = format === "short";
  const schema = {
    type: "object",
    properties: {
      titles: { type: "array", items: { type: "string" } },
      hooks: { type: "array", items: { type: "string" } },
      description: { type: "string" },
      chapters: { type: "array", items: { type: "string" } },
      tags: { type: "array", items: { type: "string" } }
    },
    required: ["titles", "hooks", "description", "chapters", "tags"]
  };

  const prompt = [
    `Crea un paquete completo de empaquetado SEO y CTR para ${isShort ? "un YouTube Short" : "un video largo de YouTube"} en ${langName}.`,
    topic ? `Tema: ${topic}` : "",
    keyword ? `Keyword objetivo: ${keyword}` : "",
    currentTitle ? `Título actual (mejóralo): ${currentTitle}` : "",
    currentDescription ? `Descripción actual (referencia): ${currentDescription.slice(0, 600)}` : "",
    `Devuelve:`,
    `- titles: 6 opciones potentes (<=65 caracteres, sin clickbait engañoso)`,
    `- hooks: 4 ganchos para los primeros ${isShort ? "2 segundos" : "15 segundos"}`,
    `- description: descripción optimizada (incluye la keyword en las primeras 2 líneas${isShort ? " y hashtags #shorts + 2 del nicho" : ""})`,
    `- chapters: ${isShort ? "lista vacía [] o 3 beats cortos con marcas 0:00" : "5 a 7 capítulos sugeridos en formato '0:00 Título'"}`,
    `- tags: 12 etiquetas relevantes en minúsculas`
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callGeminiText({
    apiKey,
    model,
    systemInstruction: `Eres experto en SEO y CTR de YouTube. Responde únicamente con JSON válido en ${langName}.`,
    input: prompt,
    jsonSchema: schema,
    maxOutputTokens: 2048
  });

  const parsed = parseJsonLoose(result.text);
  return {
    titles: Array.isArray(parsed?.titles) ? parsed.titles.slice(0, 8) : [],
    hooks: Array.isArray(parsed?.hooks) ? parsed.hooks.slice(0, 6) : [],
    description: typeof parsed?.description === "string" ? parsed.description : "",
    chapters: Array.isArray(parsed?.chapters) ? parsed.chapters.slice(0, 10) : [],
    tags: Array.isArray(parsed?.tags) ? parsed.tags.slice(0, 20) : []
  };
}

export async function generateVideoScript({
  apiKey,
  model = DEFAULT_TEXT_MODEL,
  title = "",
  keyword = "",
  format = "long",
  durationTarget = "8 min",
  tone = "directo y dinámico",
  lang = "es"
}) {
  const langName = getLangLabel(lang);
  const isShort = format === "short";
  const schema = {
    type: "object",
    properties: {
      hook: { type: "string" },
      intro: { type: "string" },
      sections: {
        type: "array",
        items: {
          type: "object",
          properties: {
            heading: { type: "string" },
            talkingPoints: { type: "string" },
            visualCue: { type: "string" }
          },
          required: ["heading", "talkingPoints", "visualCue"]
        }
      },
      cta: { type: "string" },
      estimatedDuration: { type: "string" }
    },
    required: ["hook", "intro", "sections", "cta", "estimatedDuration"]
  };

  const prompt = [
    `Escribe un guion estructurado listo para grabar para ${isShort ? "un YouTube Short vertical" : "un video largo de YouTube"} en ${langName}.`,
    `Título / idea: ${title}`,
    keyword ? `Keyword objetivo: ${keyword}` : "",
    `Duración objetivo: ${durationTarget || (isShort ? "45 seg" : "8 min")}`,
    `Tono: ${tone || "directo y dinámico"}`,
    `Incluye: hook (gancho inmediato), intro (breve puente sin relleno), sections (${isShort ? "3 beats ágiles" : "4 a 6 secciones con buen ritmo de retención"}, cada una con heading, talkingPoints y visualCue), cta (cierre claro) y estimatedDuration.`
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callGeminiText({
    apiKey,
    model,
    systemInstruction: `Eres guionista profesional para YouTube. Responde únicamente con JSON válido en ${langName}.`,
    input: prompt,
    jsonSchema: schema,
    maxOutputTokens: 3072
  });

  const parsed = parseJsonLoose(result.text);
  return {
    hook: parsed?.hook || "",
    intro: parsed?.intro || "",
    sections: Array.isArray(parsed?.sections) ? parsed.sections : [],
    cta: parsed?.cta || "",
    estimatedDuration: parsed?.estimatedDuration || durationTarget || ""
  };
}

export async function generateThumbnailImage({
  apiKey,
  imageModel = DEFAULT_IMAGE_MODEL,
  prompt = "",
  title = "",
  style = "alto contraste moderno",
  format = "long"
}) {
  const isShort = format === "short";
  const aspectRatio = isShort ? "9:16" : "16:9";
  const composedPrompt = [
    `Diseño profesional de ${isShort ? "portada vertical para YouTube Short (9:16)" : "miniatura de YouTube (16:9)"} de altísimo CTR.`,
    `Estilo visual: ${style || "alto contraste moderno, limpio y legible en móvil"}.`,
    prompt ? `Concepto principal: ${prompt}` : "",
    title ? `Contexto del título del video: "${title}"` : "",
    `Reglas de composición: un solo punto focal claro, iluminación dramática, colores vibrantes con buen contraste, fondo limpio sin saturar. Si incluyes texto, que sea mínimo (máx. 2–3 palabras grandes y muy legibles).`
  ]
    .filter(Boolean)
    .join("\n");

  return callGeminiImage({
    apiKey,
    model: imageModel || DEFAULT_IMAGE_MODEL,
    prompt: composedPrompt,
    aspectRatio,
    imageSize: "1K"
  });
}
