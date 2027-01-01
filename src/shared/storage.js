/**
 * YT Pulse — Local Storage Helpers (chrome.storage.local)
 */

export const MAX_CHANNELS = 5;
export const MAX_COMPETITORS = 15;
export const CHANNEL_COLORS = ["#ff1e2d", "#ffffff", "#22c55e", "#f59e0b", "#a1a1aa"];

export const DEFAULT_COMMENT_TEMPLATES = [
  {
    id: "tpl_welcome_cta",
    title: "Bienvenida + CTA",
    body: "¡Gracias por ver! Si te sirvió este video, suscríbete y dime en los comentarios qué tema quieres en el próximo."
  },
  {
    id: "tpl_question",
    title: "Pregunta de engagement",
    body: "¿Cuál fue el punto que más te llamó la atención? Leo y respondo todos los comentarios."
  },
  {
    id: "tpl_related",
    title: "Video relacionado",
    body: "Si quieres profundizar en esto, aquí te dejo la siguiente parte que encaja perfecto con este video."
  },
  {
    id: "tpl_thanks",
    title: "Agradecimiento rápido",
    body: "¡Muchas gracias por el apoyo y por comentar! Nos vemos en el próximo video."
  },
  {
    id: "tpl_short_pin",
    title: "Fijado para Short",
    body: "¿Te pasó algo parecido? Comenta tu opinión 👇 y mira el video relacionado en el enlace de abajo."
  }
];

export const DEFAULT_SETTINGS = {
  apiKey: "",
  geminiApiKey: "",
  geminiTextModel: "gemini-helium",
  geminiImageModel: "gemini-nano-banana-2.1",
  oauthClientId: "",
  oauthClientSecret: "",
  showWatchPanel: true,
  showFeedBadges: true,
  showStudioPanel: true,
  refreshIntervalMinutes: 60,
  outlierThreshold: 2.0,
  keywordLang: "es"
};

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ settings: next });
  return next;
}

// ==================== CHANNELS (MAX 5) ====================

export async function getChannels() {
  const { channels } = await chrome.storage.local.get("channels");
  return Array.isArray(channels) ? channels.slice(0, MAX_CHANNELS) : [];
}

export async function saveChannels(list) {
  const clean = Array.isArray(list) ? list.slice(0, MAX_CHANNELS) : [];
  await chrome.storage.local.set({ channels: clean });
  return clean;
}

export async function getActiveChannelId() {
  const { activeChannelId } = await chrome.storage.local.get("activeChannelId");
  return activeChannelId || "all";
}

export async function setActiveChannelId(id) {
  const next = id || "all";
  await chrome.storage.local.set({ activeChannelId: next });
  return next;
}

export async function upsertChannel(ch) {
  const list = await getChannels();
  const now = Date.now();
  const existingIdx = ch?.id ? list.findIndex((c) => c.id === ch.id) : -1;

  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    const updated = {
      ...existing,
      name: (ch.name ?? existing.name ?? "").trim(),
      handleOrId: (ch.handleOrId ?? existing.handleOrId ?? "").trim(),
      lang: ch.lang || existing.lang || "es",
      defaultFormat: ch.defaultFormat || existing.defaultFormat || "mixto",
      color: ch.color || existing.color || CHANNEL_COLORS[existingIdx % CHANNEL_COLORS.length],
      resolvedChannelId: ch.resolvedChannelId ?? existing.resolvedChannelId ?? "",
      stats: ch.stats !== undefined ? ch.stats : existing.stats ?? null,
      oauthConnected: Boolean(ch.oauthConnected ?? existing.oauthConnected ?? false),
      oauthChannelId: ch.oauthChannelId ?? existing.oauthChannelId ?? "",
      oauthChannelTitle: ch.oauthChannelTitle ?? existing.oauthChannelTitle ?? "",
      oauthNeedsReconnect: Boolean(ch.oauthNeedsReconnect ?? existing.oauthNeedsReconnect ?? false),
      oauthConnectedAt: ch.oauthConnectedAt !== undefined ? ch.oauthConnectedAt : (existing.oauthConnectedAt ?? null),
      updatedAt: now
    };
    list[existingIdx] = updated;
    await saveChannels(list);
    return updated;
  }

  if (list.length >= MAX_CHANNELS) {
    throw new Error("Máximo 5 canales permitidos.");
  }

  const created = {
    id: `ch_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: (ch?.name || "").trim(),
    handleOrId: (ch?.handleOrId || "").trim(),
    lang: ch?.lang || "es",
    defaultFormat: ch?.defaultFormat || "mixto",
    color: ch?.color || CHANNEL_COLORS[list.length % CHANNEL_COLORS.length],
    resolvedChannelId: ch?.resolvedChannelId || "",
    stats: ch?.stats || null,
    oauthConnected: Boolean(ch?.oauthConnected),
    oauthChannelId: ch?.oauthChannelId || "",
    oauthChannelTitle: ch?.oauthChannelTitle || "",
    oauthNeedsReconnect: Boolean(ch?.oauthNeedsReconnect),
    oauthConnectedAt: ch?.oauthConnectedAt ?? null,
    createdAt: now,
    updatedAt: now
  };
  list.push(created);
  await saveChannels(list);
  return created;
}

export async function removeChannel(slotId) {
  const list = await getChannels();
  const next = list.filter((c) => c.id !== slotId);
  await saveChannels(next);
  await removeChannelOAuthToken(slotId);
  await removeChannelAnalytics(slotId);
  await removeKeyFromMap("recentUploadsByChannel", slotId);
  await removeKeyFromMap("channelAuditsByChannel", slotId);
  await removeKeyFromMap("channelGoalsByChannel", slotId);
  await removeKeyFromMap("dailyIdeasByChannel", slotId);
  await removeKeyFromMap("aiCoachHistoryByChannel", slotId);
  const active = await getActiveChannelId();
  if (active === slotId) {
    await setActiveChannelId("all");
  }
  return next;
}

async function getStorageMap(storageKey) {
  const res = await chrome.storage.local.get(storageKey);
  const map = res[storageKey];
  return map && typeof map === "object" && !Array.isArray(map) ? map : {};
}

async function setMapEntry(storageKey, entryKey, value) {
  if (!entryKey) return null;
  const map = await getStorageMap(storageKey);
  const next = { ...map, [entryKey]: value };
  await chrome.storage.local.set({ [storageKey]: next });
  return value;
}

async function removeKeyFromMap(storageKey, entryKey) {
  if (!entryKey) return;
  const map = await getStorageMap(storageKey);
  if (!(entryKey in map)) return;
  const next = { ...map };
  delete next[entryKey];
  await chrome.storage.local.set({ [storageKey]: next });
}

// ==================== OAUTH TOKENS & PRIVATE ANALYTICS ====================

export async function getOAuthTokensMap() {
  const { oauthTokensByChannel } = await chrome.storage.local.get("oauthTokensByChannel");
  return oauthTokensByChannel && typeof oauthTokensByChannel === "object"
    ? oauthTokensByChannel
    : {};
}

export async function getChannelOAuthToken(slotId) {
  const map = await getOAuthTokensMap();
  return map[slotId] || null;
}

export async function saveChannelOAuthToken(slotId, tokenObj) {
  if (!slotId) return null;
  const map = await getOAuthTokensMap();
  const next = { ...map, [slotId]: tokenObj };
  await chrome.storage.local.set({ oauthTokensByChannel: next });
  return tokenObj;
}

export async function removeChannelOAuthToken(slotId) {
  if (!slotId) return;
  const map = await getOAuthTokensMap();
  if (!(slotId in map)) return;
  const next = { ...map };
  delete next[slotId];
  await chrome.storage.local.set({ oauthTokensByChannel: next });
}

export async function getChannelAnalyticsMap() {
  const { channelAnalyticsByChannel } = await chrome.storage.local.get("channelAnalyticsByChannel");
  return channelAnalyticsByChannel && typeof channelAnalyticsByChannel === "object"
    ? channelAnalyticsByChannel
    : {};
}

export async function getChannelAnalytics(slotId) {
  const map = await getChannelAnalyticsMap();
  return map[slotId] || null;
}

export async function saveChannelAnalytics(slotId, data) {
  if (!slotId) return null;
  const map = await getChannelAnalyticsMap();
  const next = { ...map, [slotId]: data };
  await chrome.storage.local.set({ channelAnalyticsByChannel: next });
  return data;
}

export async function removeChannelAnalytics(slotId) {
  if (!slotId) return;
  const map = await getChannelAnalyticsMap();
  if (!(slotId in map)) return;
  const next = { ...map };
  delete next[slotId];
  await chrome.storage.local.set({ channelAnalyticsByChannel: next });
}

// ==================== TRACKED VIDEOS ====================

export async function getTrackedVideos() {
  const { trackedVideos } = await chrome.storage.local.get("trackedVideos");
  return trackedVideos || {};
}

export async function saveTrackedVideos(map) {
  await chrome.storage.local.set({ trackedVideos: map });
}

export async function upsertTrackedVideo(video) {
  const map = await getTrackedVideos();
  const now = Date.now();
  const existing = map[video.id];
  const snapshots = existing ? [...existing.snapshots] : [];

  if (typeof video.views === "number" && !Number.isNaN(video.views)) {
    const last = snapshots[snapshots.length - 1];
    // Avoid duplicate snapshots within 5 minutes unless views changed meaningfully
    if (!last || now - last.ts >= 5 * 60 * 1000 || last.views !== video.views) {
      snapshots.push({ ts: now, views: video.views, likes: video.likes ?? null });
    }
    // Keep last 96 snapshots per video for richer VPH curves
    if (snapshots.length > 96) {
      snapshots.splice(0, snapshots.length - 96);
    }
  }

  map[video.id] = {
    id: video.id,
    title: video.title || existing?.title || video.id,
    channelTitle: video.channelTitle || existing?.channelTitle || "",
    channelId: video.channelId || existing?.channelId || "",
    publishedAt: video.publishedAt || existing?.publishedAt || null,
    thumbnail: video.thumbnail || existing?.thumbnail || `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
    views: video.views ?? existing?.views ?? null,
    likes: video.likes ?? existing?.likes ?? null,
    comments: video.comments ?? existing?.comments ?? null,
    subscriberCount: video.subscriberCount ?? existing?.subscriberCount ?? null,
    isShort: Boolean(video.isShort ?? existing?.isShort ?? false),
    ownerChannelSlotId: video.ownerChannelSlotId ?? existing?.ownerChannelSlotId ?? "",
    addedAt: existing?.addedAt || now,
    updatedAt: now,
    snapshots
  };

  await saveTrackedVideos(map);
  return map[video.id];
}

export async function removeTrackedVideo(videoId) {
  const map = await getTrackedVideos();
  delete map[videoId];
  await saveTrackedVideos(map);
  return map;
}

// ==================== KEYWORDS (PER CHANNEL) ====================

export async function getSavedKeywords() {
  const { savedKeywords } = await chrome.storage.local.get("savedKeywords");
  return Array.isArray(savedKeywords) ? savedKeywords : [];
}

export async function saveKeywordsList(list) {
  await chrome.storage.local.set({ savedKeywords: list });
}

export async function getSavedKeywordsForChannel(slotId = "all") {
  const key = !slotId || slotId === "all" ? "global" : slotId;
  const { savedKeywordsByChannel, savedKeywords } = await chrome.storage.local.get([
    "savedKeywordsByChannel",
    "savedKeywords"
  ]);

  if (!savedKeywordsByChannel || typeof savedKeywordsByChannel !== "object") {
    const legacy = Array.isArray(savedKeywords) ? savedKeywords : [];
    const migrated = { global: legacy };
    await chrome.storage.local.set({ savedKeywordsByChannel: migrated });
    return key === "global" ? legacy : [];
  }

  return Array.isArray(savedKeywordsByChannel[key]) ? savedKeywordsByChannel[key] : [];
}

export async function saveKeywordsForChannel(slotId = "all", list = []) {
  const key = !slotId || slotId === "all" ? "global" : slotId;
  const clean = Array.isArray(list) ? list : [];
  const { savedKeywordsByChannel } = await chrome.storage.local.get("savedKeywordsByChannel");
  const map =
    savedKeywordsByChannel && typeof savedKeywordsByChannel === "object"
      ? { ...savedKeywordsByChannel }
      : {};
  map[key] = clean;

  const payload = { savedKeywordsByChannel: map };
  if (key === "global") {
    payload.savedKeywords = clean;
  }
  await chrome.storage.local.set(payload);
  return clean;
}

// ==================== STUDIO CHECKLISTS ====================

export async function getStudioChecklist(videoId) {
  const { studioChecklists } = await chrome.storage.local.get("studioChecklists");
  return (
    (studioChecklists && studioChecklists[videoId]) || {
      targetKeyword: "",
      isShort: false,
      channelSlotId: "",
      items: {}
    }
  );
}

export async function saveStudioChecklist(videoId, data) {
  const { studioChecklists } = await chrome.storage.local.get("studioChecklists");
  const all = studioChecklists || {};
  all[videoId] = data;
  await chrome.storage.local.set({ studioChecklists: all });
}

export function computeVPH(tracked) {
  if (!tracked) return { vph: null, source: "none", deltaViews: null, deltaHours: null };

  const snaps = tracked.snapshots || [];
  if (snaps.length >= 2) {
    const newest = snaps[snaps.length - 1];
    const prev = snaps[0];
    const diffHours = (newest.ts - prev.ts) / (1000 * 60 * 60);
    if (diffHours >= 0.08 && newest.views != null && prev.views != null) {
      const deltaViews = newest.views - prev.views;
      return {
        vph: Math.max(0, Math.round(deltaViews / diffHours)),
        source: "tracked",
        deltaViews,
        deltaHours: Number(diffHours.toFixed(1))
      };
    }
  }

  if (tracked.views != null && tracked.publishedAt) {
    const pubMs = new Date(tracked.publishedAt).getTime();
    if (!Number.isNaN(pubMs)) {
      const ageHours = Math.max(1, (Date.now() - pubMs) / (1000 * 60 * 60));
      return {
        vph: Math.round(tracked.views / ageHours),
        source: "age_avg",
        deltaViews: null,
        deltaHours: Number(ageHours.toFixed(1))
      };
    }
  }

  return { vph: null, source: "none", deltaViews: null, deltaHours: null };
}

// ==================== COMPETITORS (v1.4.0) ====================

export async function getCompetitors() {
  const { competitors } = await chrome.storage.local.get("competitors");
  return Array.isArray(competitors) ? competitors.slice(0, MAX_COMPETITORS) : [];
}

export async function saveCompetitors(list) {
  const clean = Array.isArray(list) ? list.slice(0, MAX_COMPETITORS) : [];
  await chrome.storage.local.set({ competitors: clean });
  return clean;
}

export async function upsertCompetitor(comp) {
  const list = await getCompetitors();
  const now = Date.now();
  const idx = comp?.id
    ? list.findIndex((c) => c.id === comp.id)
    : list.findIndex(
        (c) =>
          (comp?.resolvedChannelId && c.resolvedChannelId === comp.resolvedChannelId) ||
          (comp?.handleOrId && c.handleOrId.toLowerCase() === String(comp.handleOrId).toLowerCase())
      );

  if (idx >= 0) {
    const updated = {
      ...list[idx],
      ...comp,
      id: list[idx].id,
      updatedAt: now
    };
    list[idx] = updated;
    await saveCompetitors(list);
    return updated;
  }

  if (list.length >= MAX_COMPETITORS) {
    throw new Error(`Máximo ${MAX_COMPETITORS} competidores permitidos.`);
  }

  const created = {
    id: `comp_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: (comp?.name || comp?.handleOrId || "Competidor").trim(),
    handleOrId: (comp?.handleOrId || "").trim(),
    resolvedChannelId: comp?.resolvedChannelId || "",
    stats: comp?.stats || null,
    medianViews: comp?.medianViews ?? null,
    recentVideos: Array.isArray(comp?.recentVideos) ? comp.recentVideos : [],
    outliers: Array.isArray(comp?.outliers) ? comp.outliers : [],
    createdAt: now,
    updatedAt: now
  };
  list.push(created);
  await saveCompetitors(list);
  return created;
}

export async function removeCompetitor(id) {
  const list = await getCompetitors();
  const next = list.filter((c) => c.id !== id);
  await saveCompetitors(next);
  return next;
}

// ==================== AUDITS, UPLOADS & GOALS (v1.4.0) ====================

export async function getRecentUploadsMap() {
  return getStorageMap("recentUploadsByChannel");
}

export async function saveRecentUploads(slotId, payload) {
  return setMapEntry("recentUploadsByChannel", slotId, payload);
}

export async function getChannelAuditsMap() {
  return getStorageMap("channelAuditsByChannel");
}

export async function saveChannelAudit(slotId, audit) {
  return setMapEntry("channelAuditsByChannel", slotId, audit);
}

export async function getChannelGoalsMap() {
  return getStorageMap("channelGoalsByChannel");
}

export async function saveChannelGoals(slotId, goals) {
  return setMapEntry("channelGoalsByChannel", slotId, goals);
}

// ==================== PRODUCTIVITY (v1.4.0) ====================

export async function getCommentTemplates() {
  const { commentTemplates } = await chrome.storage.local.get("commentTemplates");
  if (!Array.isArray(commentTemplates)) {
    return DEFAULT_COMMENT_TEMPLATES.map((t) => ({ ...t }));
  }
  return commentTemplates;
}

export async function saveCommentTemplates(list) {
  const clean = Array.isArray(list) ? list : [];
  await chrome.storage.local.set({ commentTemplates: clean });
  return clean;
}

export async function getCustomChecklists() {
  const { customChecklists } = await chrome.storage.local.get("customChecklists");
  if (!customChecklists || typeof customChecklists !== "object") {
    return { long: null, short: null };
  }
  return {
    long: Array.isArray(customChecklists.long) ? customChecklists.long : null,
    short: Array.isArray(customChecklists.short) ? customChecklists.short : null
  };
}

export async function saveCustomChecklists(obj) {
  const clean = {
    long: Array.isArray(obj?.long) && obj.long.length ? obj.long : null,
    short: Array.isArray(obj?.short) && obj.short.length ? obj.short : null
  };
  await chrome.storage.local.set({ customChecklists: clean });
  return clean;
}

// ==================== AI IDEAS & COACH HISTORY (v1.4.0) ====================

export async function getDailyIdeasMap() {
  return getStorageMap("dailyIdeasByChannel");
}

export async function saveDailyIdeas(key, payload) {
  return setMapEntry("dailyIdeasByChannel", key || "all", payload);
}

export async function getAiCoachHistoryMap() {
  return getStorageMap("aiCoachHistoryByChannel");
}

export async function saveAiCoachHistory(key, entry) {
  const safeKey = key || "all";
  const map = await getAiCoachHistoryMap();
  const current = map[safeKey] && typeof map[safeKey] === "object"
    ? map[safeKey]
    : { messages: [], lastInteractionId: null };
  const nextMessages = [...(Array.isArray(current.messages) ? current.messages : []), entry].slice(-20);
  const next = {
    messages: nextMessages,
    lastInteractionId: entry?.interactionId !== undefined ? entry.interactionId : current.lastInteractionId || null,
    updatedAt: Date.now()
  };
  await setMapEntry("aiCoachHistoryByChannel", safeKey, next);
  return next;
}

export async function clearAiCoachHistory(key) {
  await removeKeyFromMap("aiCoachHistoryByChannel", key || "all");
}

// ==================== THUMBNAIL PRE-TESTS (A/B VISUAL) ====================

export const MAX_THUMB_PRETESTS = 20;

export const DEFAULT_THUMB_CHECKLIST = [
  { id: "legible_mobile", label: "Legible en tamaño móvil (sin texto pequeño ni saturación)" },
  { id: "max_words", label: "Máximo 3–4 palabras grandes y de alto contraste" },
  { id: "safe_zone_clear", label: "Rostro / punto focal fuera de la zona segura (duración o UI Shorts)" },
  { id: "no_spoiler", label: "Genera curiosidad sin hacer spoiler del desenlace" },
  { id: "stands_out", label: "Destaca visualmente junto a la competencia al mezclar el feed" }
];

export async function getThumbPretests() {
  const { thumbPretests } = await chrome.storage.local.get("thumbPretests");
  if (!Array.isArray(thumbPretests)) return [];
  return [...thumbPretests]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_THUMB_PRETESTS);
}

export async function saveThumbPretests(list) {
  const clean = Array.isArray(list) ? list.slice(0, MAX_THUMB_PRETESTS) : [];
  await chrome.storage.local.set({ thumbPretests: clean });
  return clean;
}

export async function upsertThumbPretest(entry) {
  const list = await getThumbPretests();
  const now = Date.now();
  const id = entry?.id || `tpt_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const idx = list.findIndex((item) => item.id === id);

  const normalizeVariant = (v) => ({
    title: String(v?.title || "").trim(),
    fileName: String(v?.fileName || ""),
    width: Number(v?.width || 0),
    height: Number(v?.height || 0),
    bytes: Number(v?.bytes || 0),
    score: v?.score != null ? Number(v.score) : null,
    checks: Array.isArray(v?.checks) ? v.checks : [],
    previewDataUrl: entry?.saveThumbs && typeof v?.previewDataUrl === "string" ? v.previewDataUrl : ""
  });

  const normalized = {
    id,
    videoId: String(entry?.videoId || "").trim(),
    channelSlotId: String(entry?.channelSlotId || "").trim(),
    format: entry?.format === "short" ? "short" : "long",
    winner: ["A", "B", "C"].includes(entry?.winner) ? entry.winner : "",
    resultNote: String(entry?.resultNote || "").trim(),
    notes: String(entry?.notes || "").trim(),
    saveThumbs: Boolean(entry?.saveThumbs),
    checklist: entry?.checklist && typeof entry.checklist === "object" ? entry.checklist : {},
    variants: {
      A: normalizeVariant(entry?.variants?.A),
      B: normalizeVariant(entry?.variants?.B),
      C: normalizeVariant(entry?.variants?.C)
    },
    createdAt: idx >= 0 ? (list[idx].createdAt || now) : now,
    updatedAt: now
  };

  if (idx >= 0) {
    list[idx] = normalized;
  } else {
    list.unshift(normalized);
  }

  const saved = await saveThumbPretests(
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  );
  return { pretest: normalized, pretests: saved };
}

export async function removeThumbPretest(id) {
  const list = await getThumbPretests();
  const next = list.filter((item) => item.id !== id);
  await saveThumbPretests(next);
  return next;
}
