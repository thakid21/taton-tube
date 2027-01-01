/**
 * YT Pulse — Local SEO Score & Pre-Publish Checklist Evaluator
 * Works as a classic script in both content scripts and popup pages.
 */
(function (root) {
  "use strict";

  const POWER_WORDS = [
    // ES
    "cómo", "como", "mejor", "mejores", "guía", "guia", "tutorial", "secreto",
    "secretos", "error", "errores", "gratis", "nuevo", "nueva", "paso a paso",
    "rápido", "rapido", "definitivo", "definitiva", "verdad", "nunca", "siempre",
    "truco", "trucos", "fácil", "facil", "completo", "completa", "vs", "probé",
    "probe", "comparativa", "review", "vale la pena", "evita", "antes de",
    // EN
    "how to", "best", "guide", "secret", "mistake", "mistakes", "free", "new",
    "step by step", "fast", "ultimate", "truth", "never", "hack", "easy",
    "complete", "worth it", "stop", "explained", "tips"
  ];

  const DEFAULT_CHECKLIST = [
    { id: "thumb_contrast", label: "Miniatura legible en móvil (alto contraste, máx. 3-4 palabras)" },
    { id: "thumb_no_spoiler", label: "Miniatura sin spoilers y coherente con el título" },
    { id: "hook_first_15s", label: "Gancho claro en los primeros 10–15 segundos" },
    { id: "end_screen", label: "Pantalla final configurada (próximo video/playlist)" },
    { id: "cards_pinned", label: "Tarjetas o comentario fijado con CTA" },
    { id: "captions_checked", label: "Subtítulos revisados y categoría correcta" }
  ];

  const SHORTS_CHECKLIST = [
    { id: "short_hook_2s", label: "Gancho visual/verbal inmediato en los primeros 1–2 segundos" },
    { id: "short_pacing", label: "Ritmo ágil con cortes o cambios visuales frecuentes" },
    { id: "short_safe_subs", label: "Subtítulos grandes en zona segura (lejos de botones/descripción)" },
    { id: "short_loop_cta", label: "Cierre con loop fluido o CTA breve al final" },
    { id: "short_related_video", label: "Video relacionado vinculado en YouTube Studio" },
    { id: "short_hashtags", label: "Incluye #shorts y 2 hashtags específicos del nicho" }
  ];

  function normalizeText(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function hasChapters(description) {
    if (!description) return false;
    const lines = description.split(/\r?\n/);
    const matches = lines.filter((l) => /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+\S+/.test(l));
    return matches.length >= 3;
  }

  function evaluateKeywordAlignment({ normTitle, normDesc, normTags, cleanKw, normKw }) {
    if (normKw) {
      const inTitle = normTitle.includes(normKw);
      const inFirstDesc = normDesc.slice(0, 220).includes(normKw);
      const inTags = normTags.some((t) => t.includes(normKw));
      let kwPts = 0;
      if (inTitle) kwPts += 7;
      if (inFirstDesc) kwPts += 5;
      if (inTags) kwPts += 3;
      return {
        points: kwPts,
        check: {
          id: "kw_match",
          status: kwPts === 15 ? "ok" : kwPts >= 7 ? "warn" : "bad",
          points: kwPts,
          max: 15,
          label:
            kwPts === 15
              ? `Keyword "${cleanKw}" presente en título, inicio de descripción y tags`
              : `Keyword "${cleanKw}" falta en: ${[!inTitle ? "título" : "", !inFirstDesc ? "inicio desc." : "", !inTags ? "tags" : ""].filter(Boolean).join(", ")}`
        }
      };
    }

    const firstWords = normTitle.split(/\s+/).filter((w) => w.length >= 4).slice(0, 4);
    const overlap = firstWords.filter((w) => normTags.some((t) => t.includes(w)));
    const kwPts = overlap.length >= 2 ? 12 : overlap.length === 1 ? 7 : 0;
    return {
      points: kwPts,
      check: {
        id: "kw_match",
        status: kwPts >= 12 ? "ok" : kwPts > 0 ? "warn" : "bad",
        points: kwPts,
        max: 15,
        label:
          kwPts >= 12
            ? "Buena coherencia entre palabras clave del título y tags"
            : "Define una palabra clave objetivo para validar título/desc/tags"
      }
    };
  }

  function evaluateShortsSEO({ cleanTitle, cleanDesc, cleanTags, cleanKw, normTitle, normDesc, normTags, normKw }) {
    const checks = [];
    let score = 0;

    // 1. Title length (25 pts) — Shorts look best concise
    const tLen = cleanTitle.length;
    if (tLen >= 20 && tLen <= 60) {
      score += 25;
      checks.push({ id: "title_len", status: "ok", points: 25, max: 25, label: `Título ideal para Short (${tLen} chars; óptimo: 20–60)` });
    } else if (tLen >= 10 && tLen <= 80) {
      score += 15;
      checks.push({ id: "title_len", status: "warn", points: 15, max: 25, label: `Título aceptable para Short (${tLen} chars; óptimo: 20–60)` });
    } else {
      checks.push({ id: "title_len", status: "bad", points: 0, max: 25, label: `Título muy corto o largo para Short (${tLen} chars; óptimo: 20–60)` });
    }

    // 2. Title hook (20 pts)
    const hasPower = POWER_WORDS.some((w) => normTitle.includes(normalizeText(w)));
    const hasNumber = /\d/.test(cleanTitle);
    const hasHookPunct = /[?!¿¡\[\]()]/.test(cleanTitle);
    let hookPts = 0;
    if (hasPower) hookPts += 10;
    if (hasNumber || hasHookPunct) hookPts += 10;
    score += hookPts;
    checks.push({
      id: "title_hook",
      status: hookPts === 20 ? "ok" : hookPts > 0 ? "warn" : "bad",
      points: hookPts,
      max: 20,
      label:
        hookPts === 20
          ? "Gancho fuerte en el título del Short (palabra de poder + número/signo)"
          : "Refuerza el título con un número, pregunta o palabra de poder"
    });

    // 3. Hashtags in title or description (15 pts)
    const combined = `${cleanTitle} ${cleanDesc}`;
    const rawTags = combined.match(/#[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]+/g) || [];
    const normHash = [...new Set(rawTags.map((h) => normalizeText(h)))];
    const hasShortsTag = normHash.some((h) => h === "#shorts" || h === "#short");
    const hasNicheTag = normHash.some((h) => h !== "#shorts" && h !== "#short");
    let hashPts = 0;
    if (hasShortsTag) hashPts += 8;
    if (hasNicheTag) hashPts += 7;
    score += hashPts;
    checks.push({
      id: "short_hashtags",
      status: hashPts === 15 ? "ok" : hashPts > 0 ? "warn" : "bad",
      points: hashPts,
      max: 15,
      label:
        hashPts === 15
          ? `Hashtags correctos (${normHash.length} detectados, incluye #shorts)`
          : `Falta: ${[!hasShortsTag ? "#shorts" : "", !hasNicheTag ? "hashtag de nicho" : ""].filter(Boolean).join(" y ")} en título o desc.`
    });

    // 4. Brief description / CTA (10 pts) — no chapters required for Shorts
    const dLen = cleanDesc.length;
    if (dLen >= 50) {
      score += 10;
      checks.push({ id: "desc_len", status: "ok", points: 10, max: 10, label: `Descripción breve/CTA lista (${dLen} caracteres)` });
    } else if (dLen >= 15) {
      score += 5;
      checks.push({ id: "desc_len", status: "warn", points: 5, max: 10, label: `Descripción muy corta (${dLen} chars; ideal ≥ 50 con CTA)` });
    } else {
      checks.push({ id: "desc_len", status: "bad", points: 0, max: 10, label: `Sin descripción/CTA (${dLen} chars; ideal ≥ 50)` });
    }

    // 5. Tags (15 pts)
    const tagChars = cleanTags.join(",").length;
    if (cleanTags.length >= 3 && tagChars <= 500) {
      score += 15;
      checks.push({ id: "tags_qty", status: "ok", points: 15, max: 15, label: `Etiquetas adecuadas para Short (${cleanTags.length} tags, ${tagChars}/500 chars)` });
    } else if (cleanTags.length >= 1 && tagChars <= 500) {
      score += 8;
      checks.push({ id: "tags_qty", status: "warn", points: 8, max: 15, label: `Añade al menos 3 etiquetas (${cleanTags.length} tags, ${tagChars}/500 chars)` });
    } else {
      checks.push({
        id: "tags_qty",
        status: "bad",
        points: 0,
        max: 15,
        label: tagChars > 500 ? `Excede el límite de tags (${tagChars}/500 chars)` : "No hay etiquetas cargadas"
      });
    }

    // 6. Target keyword alignment (15 pts)
    const kwRes = evaluateKeywordAlignment({ normTitle, normDesc, normTags, cleanKw, normKw });
    score += kwRes.points;
    checks.push(kwRes.check);

    return {
      score: Math.min(100, Math.round(score)),
      isShort: true,
      checks,
      meta: {
        titleLength: tLen,
        descriptionLength: dLen,
        tagCount: cleanTags.length,
        tagChars,
        hashtagCount: normHash.length
      }
    };
  }

  function evaluateSEO({ title = "", description = "", tags = [], targetKeyword = "", isShort = false }) {
    const cleanTitle = (title || "").trim();
    const cleanDesc = (description || "").trim();
    const cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : String(tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
    const cleanKw = (targetKeyword || "").trim();

    const normTitle = normalizeText(cleanTitle);
    const normDesc = normalizeText(cleanDesc);
    const normKw = normalizeText(cleanKw);
    const normTags = cleanTags.map(normalizeText);

    if (isShort) {
      return evaluateShortsSEO({
        cleanTitle,
        cleanDesc,
        cleanTags,
        cleanKw,
        normTitle,
        normDesc,
        normTags,
        normKw
      });
    }

    const checks = [];
    let score = 0;

    // 1. Title length (20 pts)
    const tLen = cleanTitle.length;
    if (tLen >= 40 && tLen <= 70) {
      score += 20;
      checks.push({ id: "title_len", status: "ok", points: 20, max: 20, label: `Longitud de título ideal (${tLen} caracteres)` });
    } else if (tLen >= 25 && tLen <= 90) {
      score += 12;
      checks.push({ id: "title_len", status: "warn", points: 12, max: 20, label: `Título aceptable (${tLen} chars; óptimo: 40–70)` });
    } else {
      checks.push({ id: "title_len", status: "bad", points: 0, max: 20, label: `Título muy corto o largo (${tLen} chars; óptimo: 40–70)` });
    }

    // 2. Title hook elements: power word / number / brackets / question (15 pts)
    const hasPower = POWER_WORDS.some((w) => normTitle.includes(normalizeText(w)));
    const hasNumber = /\d/.test(cleanTitle);
    const hasHookPunct = /[?!¿¡\[\]()]/.test(cleanTitle);
    let hookPts = 0;
    if (hasPower) hookPts += 7;
    if (hasNumber || hasHookPunct) hookPts += 8;
    score += hookPts;
    checks.push({
      id: "title_hook",
      status: hookPts === 15 ? "ok" : hookPts > 0 ? "warn" : "bad",
      points: hookPts,
      max: 15,
      label:
        hookPts === 15
          ? "Título con gancho (palabra de poder + número/signo)"
          : "Añade un número, pregunta o palabra de poder al título"
    });

    // 3. Description length (15 pts)
    const dLen = cleanDesc.length;
    if (dLen >= 300) {
      score += 15;
      checks.push({ id: "desc_len", status: "ok", points: 15, max: 15, label: `Descripción completa (${dLen} caracteres)` });
    } else if (dLen >= 100) {
      score += 8;
      checks.push({ id: "desc_len", status: "warn", points: 8, max: 15, label: `Descripción media (${dLen} chars; ideal ≥ 300)` });
    } else {
      checks.push({ id: "desc_len", status: "bad", points: 0, max: 15, label: `Descripción corta (${dLen} chars; ideal ≥ 300)` });
    }

    // 4. Chapters in description (10 pts)
    if (hasChapters(cleanDesc)) {
      score += 10;
      checks.push({ id: "chapters", status: "ok", points: 10, max: 10, label: "Capítulos detectados (≥ 3 marcas de tiempo)" });
    } else {
      checks.push({ id: "chapters", status: "warn", points: 0, max: 10, label: "Sin capítulos (añade 00:00 y al menos 3 marcas)" });
    }

    // 5. Links / CTA / Hashtags in description (10 pts)
    const hasLink = /https?:\/\//i.test(cleanDesc);
    const hasHashtag = /#[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]+/.test(cleanDesc);
    let extraPts = 0;
    if (hasLink) extraPts += 5;
    if (hasHashtag) extraPts += 5;
    score += extraPts;
    checks.push({
      id: "desc_extras",
      status: extraPts === 10 ? "ok" : extraPts > 0 ? "warn" : "bad",
      points: extraPts,
      max: 10,
      label:
        extraPts === 10
          ? "Descripción incluye enlace/CTA y hashtags"
          : `Falta en descripción: ${[!hasLink ? "enlace/CTA" : "", !hasHashtag ? "hashtags (1–3)" : ""].filter(Boolean).join(" y ")}`
    });

    // 6. Tags count & total characters (15 pts)
    const tagChars = cleanTags.join(",").length;
    if (cleanTags.length >= 5 && tagChars <= 500 && tagChars >= 80) {
      score += 15;
      checks.push({ id: "tags_qty", status: "ok", points: 15, max: 15, label: `Etiquetas bien cubiertas (${cleanTags.length} tags, ${tagChars}/500 chars)` });
    } else if (cleanTags.length >= 1 && tagChars <= 500) {
      score += 8;
      checks.push({ id: "tags_qty", status: "warn", points: 8, max: 15, label: `Etiquetas mejorables (${cleanTags.length} tags, ${tagChars}/500 chars)` });
    } else {
      checks.push({
        id: "tags_qty",
        status: "bad",
        points: 0,
        max: 15,
        label: tagChars > 500 ? `Excede el límite de tags (${tagChars}/500 chars)` : "No hay etiquetas cargadas"
      });
    }

    // 7. Target keyword alignment (15 pts)
    const kwRes = evaluateKeywordAlignment({ normTitle, normDesc, normTags, cleanKw, normKw });
    score += kwRes.points;
    checks.push(kwRes.check);

    return {
      score: Math.min(100, Math.round(score)),
      isShort: false,
      checks,
      meta: {
        titleLength: tLen,
        descriptionLength: dLen,
        tagCount: cleanTags.length,
        tagChars
      }
    };
  }

  function formatCompactNumber(num) {
    if (num == null || isNaN(num)) return "—";
    const abs = Math.abs(num);
    if (abs >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
    if (abs >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (abs >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return Math.round(num).toString();
  }

  root.YTPulseSEO = {
    evaluateSEO,
    formatCompactNumber,
    hasChapters,
    DEFAULT_CHECKLIST,
    SHORTS_CHECKLIST
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
