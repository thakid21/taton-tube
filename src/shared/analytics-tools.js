/**
 * YT Pulse — Competitors, Niche Outliers, Channel Audit, Best Time Heatmap & Achievements
 * MV3 Service-Worker safe (no DOMParser dependency).
 */

import {
  fetchChannelStats,
  fetchChannelsByIds,
  fetchVideosByIds,
  normalizeChannelInput,
  parseCompactNumberText
} from "./youtube-api.js";

const YT_API_BASE = "https://www.googleapis.com/youtube/v3";
const DAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const SLOT_LABELS = ["00–03", "03–06", "06–09", "09–12", "12–15", "15–18", "18–21", "21–24"];

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function parseIsoDurationToSeconds(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function median(values) {
  const nums = (values || []).filter((n) => typeof n === "number" && !Number.isNaN(n) && n >= 0).sort((a, b) => a - b);
  if (!nums.length) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
}

function computeApproxVph(views, publishedAt) {
  if (typeof views !== "number" || Number.isNaN(views) || !publishedAt) return null;
  const pubMs = new Date(publishedAt).getTime();
  if (Number.isNaN(pubMs)) return null;
  const ageHours = Math.max(1, (Date.now() - pubMs) / (1000 * 60 * 60));
  return Math.round(views / ageHours);
}

function hasChapters(description) {
  if (!description) return false;
  const lines = String(description).split(/\r?\n/);
  return lines.filter((l) => /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+\S+/.test(l)).length >= 3;
}

export function parseYouTubeRssXml(xml) {
  if (!xml || typeof xml !== "string") return [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const out = [];

  for (const entry of entries) {
    const id = (entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1] || "";
    if (!id) continue;
    const title = decodeXmlEntities((entry.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || id).trim();
    const publishedAt = (entry.match(/<published>([^<]+)<\/published>/) || [])[1] || null;
    const channelTitle = decodeXmlEntities((entry.match(/<name>([\s\S]*?)<\/name>/) || [])[1] || "").trim();
    const viewsRaw = (entry.match(/<media:statistics\s+[^>]*views="(\d+)"/) || [])[1];
    const views = viewsRaw != null ? Number(viewsRaw) : 0;
    const desc = decodeXmlEntities((entry.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || "");
    const isShort = /#shorts?/i.test(`${title} ${desc}`);

    out.push({
      id,
      title,
      description: desc,
      tags: [],
      channelTitle,
      publishedAt,
      views,
      likes: null,
      comments: null,
      durationSec: 0,
      thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      isShort,
      vph: computeApproxVph(views, publishedAt),
      source: "rss"
    });
  }

  return out;
}

async function fetchPlaylistVideosWithAuth({ playlistId, apiKey, accessToken, maxResults = 30 }) {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
  const listParams = new URLSearchParams({
    part: "contentDetails",
    playlistId,
    maxResults: String(Math.min(50, Math.max(1, maxResults)))
  });
  if (apiKey && !accessToken) listParams.set("key", apiKey);

  const listRes = await fetch(`${YT_API_BASE}/playlistItems?${listParams}`, { headers });
  const listData = await listRes.json().catch(() => ({}));
  if (!listRes.ok) {
    throw new Error(listData?.error?.message || `playlistItems HTTP ${listRes.status}`);
  }

  const videoIds = (listData.items || [])
    .map((it) => it.contentDetails?.videoId)
    .filter(Boolean);
  if (!videoIds.length) return [];

  let videoItems = [];
  if (accessToken) {
    for (let i = 0; i < videoIds.length; i += 50) {
      const chunk = videoIds.slice(i, i + 50);
      const vp = new URLSearchParams({
        part: "snippet,statistics,contentDetails",
        id: chunk.join(",")
      });
      const vr = await fetch(`${YT_API_BASE}/videos?${vp}`, { headers });
      const vd = await vr.json().catch(() => ({}));
      if (!vr.ok) throw new Error(vd?.error?.message || `videos HTTP ${vr.status}`);
      if (Array.isArray(vd.items)) videoItems.push(...vd.items);
    }
  } else {
    videoItems = await fetchVideosByIds(videoIds, apiKey);
  }

  return videoItems.map((item) => {
    const durationSec = parseIsoDurationToSeconds(item.contentDetails?.duration);
    const title = item.snippet?.title || item.id;
    const description = item.snippet?.description || "";
    const views = Number(item.statistics?.viewCount ?? 0);
    const publishedAt = item.snippet?.publishedAt || null;
    const isShort =
      durationSec > 0 &&
      durationSec <= 180 &&
      (/#shorts?/i.test(`${title} ${description}`) || durationSec <= 61);

    return {
      id: item.id,
      title,
      description,
      tags: Array.isArray(item.snippet?.tags) ? item.snippet.tags : [],
      channelId: item.snippet?.channelId || "",
      channelTitle: item.snippet?.channelTitle || "",
      publishedAt,
      views,
      likes: item.statistics?.likeCount != null ? Number(item.statistics.likeCount) : null,
      comments: item.statistics?.commentCount != null ? Number(item.statistics.commentCount) : null,
      durationSec,
      thumbnail: item.snippet?.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
      isShort,
      vph: computeApproxVph(views, publishedAt),
      source: accessToken ? "oauth" : "api"
    };
  });
}

export async function fetchChannelRecentVideos({ channelId, accessToken = "", apiKey = "", maxResults = 30 }) {
  const cleanId = String(channelId || "").trim();
  if (!cleanId) return { videos: [], source: "none" };

  const uploadsPlaylistId = cleanId.startsWith("UC") && cleanId.length === 24
    ? `UU${cleanId.slice(2)}`
    : "";

  if ((accessToken || apiKey) && uploadsPlaylistId) {
    try {
      const videos = await fetchPlaylistVideosWithAuth({
        playlistId: uploadsPlaylistId,
        apiKey,
        accessToken,
        maxResults
      });
      if (videos.length) {
        return { videos, source: accessToken ? "oauth" : "api" };
      }
    } catch (_) {
      // Fallback to RSS feed below
    }
  }

  try {
    const rssRes = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cleanId)}`);
    if (!rssRes.ok) throw new Error(`RSS HTTP ${rssRes.status}`);
    const xml = await rssRes.text();
    return { videos: parseYouTubeRssXml(xml).slice(0, maxResults), source: "rss" };
  } catch (err) {
    return { videos: [], source: "none", error: err?.message || "No se pudieron obtener videos recientes." };
  }
}

export async function analyzeCompetitor({ handleOrId, apiKey = "", existing = null }) {
  const norm = normalizeChannelInput(handleOrId);
  if (!norm) throw new Error("Introduce un @handle, ID UC... o URL de canal válida.");

  const stats = await fetchChannelStats(norm.value, apiKey);
  const resolvedChannelId = stats.resolvedChannelId || existing?.resolvedChannelId || "";
  const recentRes = resolvedChannelId
    ? await fetchChannelRecentVideos({ channelId: resolvedChannelId, apiKey, maxResults: 20 })
    : { videos: [], source: "none" };

  const videos = recentRes.videos || [];
  const med = Math.round(median(videos.map((v) => v.views)));
  const enrichedVideos = videos.map((v) => ({
    ...v,
    outlierRatio: med > 0 ? Number((v.views / med).toFixed(2)) : null
  }));
  const outliers = enrichedVideos
    .filter((v) => v.outlierRatio != null && v.outlierRatio >= 1.8)
    .sort((a, b) => (b.outlierRatio || 0) - (a.outlierRatio || 0))
    .slice(0, 8);

  return {
    ...(existing || {}),
    name: existing?.name || stats.title || norm.value,
    handleOrId: norm.value,
    resolvedChannelId,
    stats,
    medianViews: med || null,
    videosSource: recentRes.source,
    recentVideos: enrichedVideos,
    outliers,
    updatedAt: Date.now()
  };
}

function parseAgeLabelToHours(text) {
  if (!text) return null;
  const s = String(text).toLowerCase();
  const m = s.match(/(\d+)\s*(min|minut|h|hor|hour|d[ií]a|day|sem|week|mes|month|a[ñn]o|year)/i);
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2];
  if (u.startsWith("min")) return Math.max(0.5, n / 60);
  if (u.startsWith("h")) return n;
  if (u.startsWith("d")) return n * 24;
  if (u.startsWith("sem") || u.startsWith("week")) return n * 168;
  if (u.startsWith("mes") || u.startsWith("month")) return n * 720;
  if (u.startsWith("a") || u.startsWith("year")) return n * 8760;
  return null;
}

function extractVideoRenderers(obj, acc = [], limit = 24) {
  if (!obj || typeof obj !== "object" || acc.length >= limit) return acc;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      extractVideoRenderers(item, acc, limit);
      if (acc.length >= limit) break;
    }
    return acc;
  }
  if (obj.videoRenderer && obj.videoRenderer.videoId) {
    acc.push(obj.videoRenderer);
    return acc;
  }
  for (const key of Object.keys(obj)) {
    extractVideoRenderers(obj[key], acc, limit);
    if (acc.length >= limit) break;
  }
  return acc;
}

export async function searchNicheOutliers({ query, apiKey = "", formatFilter = "all", maxResults = 18 }) {
  const q = String(query || "").trim();
  if (!q) throw new Error("Escribe un tema o keyword para buscar outliers.");

  if (apiKey) {
    const searchParams = new URLSearchParams({
      part: "snippet",
      type: "video",
      q,
      maxResults: String(Math.min(25, Math.max(5, maxResults))),
      order: "relevance",
      key: apiKey
    });
    const sr = await fetch(`${YT_API_BASE}/search?${searchParams}`);
    const sd = await sr.json().catch(() => ({}));
    if (!sr.ok) throw new Error(sd?.error?.message || `Search API HTTP ${sr.status}`);

    const ids = (sd.items || []).map((it) => it.id?.videoId).filter(Boolean);
    if (!ids.length) return { items: [], source: "api", medianViews: 0 };

    const items = await fetchVideosByIds(ids, apiKey);
    const chIds = [...new Set(items.map((v) => v.snippet?.channelId).filter(Boolean))];
    const chMap = await fetchChannelsByIds(chIds, apiKey).catch(() => ({}));
    const med = median(items.map((v) => Number(v.statistics?.viewCount ?? 0)));

    let results = items.map((item) => {
      const views = Number(item.statistics?.viewCount ?? 0);
      const ch = chMap[item.snippet?.channelId] || null;
      const chAvg = ch && ch.videoCount > 0 ? ch.viewCount / ch.videoCount : null;
      const subs = ch?.subscriberCount || null;
      const durationSec = parseIsoDurationToSeconds(item.contentDetails?.duration);
      const title = item.snippet?.title || item.id;
      const desc = item.snippet?.description || "";
      const isShort =
        durationSec > 0 &&
        durationSec <= 180 &&
        (/#shorts?/i.test(`${title} ${desc}`) || durationSec <= 61);
      const publishedAt = item.snippet?.publishedAt || null;

      return {
        id: item.id,
        title,
        channelId: item.snippet?.channelId || "",
        channelTitle: item.snippet?.channelTitle || "",
        publishedAt,
        views,
        likes: item.statistics?.likeCount != null ? Number(item.statistics.likeCount) : null,
        comments: item.statistics?.commentCount != null ? Number(item.statistics.commentCount) : null,
        subscriberCount: subs,
        durationSec,
        isShort,
        thumbnail: item.snippet?.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
        vph: computeApproxVph(views, publishedAt),
        outlierVsChannelAvg: chAvg ? Number((views / chAvg).toFixed(2)) : null,
        outlierVsSubs: subs && subs > 0 ? Number((views / subs).toFixed(2)) : null,
        outlierVsSearchMedian: med > 0 ? Number((views / med).toFixed(2)) : null,
        outlierScore: chAvg
          ? Number((views / chAvg).toFixed(2))
          : med > 0
            ? Number((views / med).toFixed(2))
            : 1,
        source: "api"
      };
    });

    if (formatFilter === "short") results = results.filter((r) => r.isShort);
    else if (formatFilter === "long") results = results.filter((r) => !r.isShort);

    results.sort((a, b) => (b.outlierScore || 0) - (a.outlierScore || 0));
    return { items: results, source: "api", medianViews: Math.round(med) };
  }

  // Public HTML search fallback (no API Key)
  const searchQuery = formatFilter === "short" ? `${q} #shorts` : q;
  const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`, {
    headers: { "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" }
  });
  if (!res.ok) throw new Error(`Búsqueda pública HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!m) {
    throw new Error("No se pudo extraer resultados públicos de YouTube. Añade una YouTube Data API Key para mejores resultados.");
  }

  const data = JSON.parse(m[1]);
  const renderers = extractVideoRenderers(data, [], maxResults + 6);
  const rawList = renderers
    .map((vr) => {
      const id = vr.videoId;
      const title = vr.title?.runs?.map((r) => r.text).join("") || vr.title?.simpleText || id;
      const channelTitle = vr.ownerText?.runs?.[0]?.text || "";
      const viewsText = vr.viewCountText?.simpleText || vr.shortViewCountText?.simpleText || "";
      const views = parseCompactNumberText(viewsText) ?? 0;
      const ageText = vr.publishedTimeText?.simpleText || "";
      const ageHours = parseAgeLabelToHours(ageText);
      const lenText = vr.lengthText?.simpleText || "";
      const isShort =
        /#shorts?/i.test(title) ||
        (lenText && /^\d{1,2}$/.test(lenText.replace(/0:/, "").trim()));

      return {
        id,
        title,
        channelId: "",
        channelTitle,
        publishedAt: ageHours ? new Date(Date.now() - ageHours * 3600 * 1000).toISOString() : null,
        views,
        likes: null,
        comments: null,
        subscriberCount: null,
        durationSec: 0,
        isShort: Boolean(isShort),
        thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        vph: ageHours ? Math.round(views / ageHours) : null,
        outlierVsChannelAvg: null,
        outlierVsSubs: null,
        source: "public"
      };
    })
    .filter((it) => it.views > 0);

  const med = median(rawList.map((r) => r.views));
  let results = rawList.map((r) => {
    const ratio = med > 0 ? Number((r.views / med).toFixed(2)) : 1;
    return {
      ...r,
      outlierVsSearchMedian: ratio,
      outlierScore: ratio
    };
  });

  if (formatFilter === "short") results = results.filter((r) => r.isShort);
  else if (formatFilter === "long") results = results.filter((r) => !r.isShort);

  results.sort((a, b) => (b.outlierScore || 0) - (a.outlierScore || 0));
  return { items: results.slice(0, maxResults), source: "public", medianViews: Math.round(med) };
}

export function computeBestTimeHeatmap(videos = []) {
  const grid = Array.from({ length: 7 }, () =>
    Array.from({ length: 8 }, () => ({ count: 0, totalViews: 0, totalVph: 0, avgViews: 0, avgVph: 0, score: 0 }))
  );

  let analyzed = 0;
  for (const v of videos || []) {
    if (!v?.publishedAt) continue;
    const d = new Date(v.publishedAt);
    if (Number.isNaN(d.getTime())) continue;
    const dayIdx = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const slotIdx = Math.floor(d.getHours() / 3);
    const cell = grid[dayIdx][slotIdx];
    cell.count += 1;
    cell.totalViews += Number(v.views || 0);
    cell.totalVph += Number(v.vph || 0);
    analyzed += 1;
  }

  let maxAvg = 0;
  const flatSlots = [];
  for (let d = 0; d < 7; d++) {
    for (let s = 0; s < 8; s++) {
      const cell = grid[d][s];
      if (cell.count > 0) {
        cell.avgViews = Math.round(cell.totalViews / cell.count);
        cell.avgVph = Math.round(cell.totalVph / cell.count);
        if (cell.avgViews > maxAvg) maxAvg = cell.avgViews;
      }
    }
  }

  for (let d = 0; d < 7; d++) {
    for (let s = 0; s < 8; s++) {
      const cell = grid[d][s];
      cell.score = maxAvg > 0 && cell.count > 0 ? Math.round((cell.avgViews / maxAvg) * 100) : 0;
      if (cell.count > 0) {
        flatSlots.push({
          dayIdx: d,
          slotIdx: s,
          dayLabel: DAY_LABELS[d],
          slotLabel: SLOT_LABELS[s],
          count: cell.count,
          avgViews: cell.avgViews,
          avgVph: cell.avgVph,
          score: cell.score
        });
      }
    }
  }

  flatSlots.sort((a, b) => b.score - a.score || b.count - a.count);
  return {
    dayLabels: DAY_LABELS,
    slotLabels: SLOT_LABELS,
    grid,
    topSlots: flatSlots.slice(0, 3),
    totalAnalyzed: analyzed
  };
}

function computeWeeklyStreak(videos = []) {
  const weeks = new Set();
  for (const v of videos || []) {
    if (!v?.publishedAt) continue;
    const d = new Date(v.publishedAt);
    if (Number.isNaN(d.getTime())) continue;
    const dayStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = (dayStart.getUTCDay() + 6) % 7;
    dayStart.setUTCDate(dayStart.getUTCDate() - dayNum);
    weeks.add(dayStart.toISOString().slice(0, 10));
  }
  if (!weeks.size) return 0;

  let streak = 0;
  const cursor = new Date();
  const cStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate()));
  const cDay = (cStart.getUTCDay() + 6) % 7;
  cStart.setUTCDate(cStart.getUTCDate() - cDay);

  // Allow current week to be empty if previous week has an upload
  if (!weeks.has(cStart.toISOString().slice(0, 10))) {
    cStart.setUTCDate(cStart.getUTCDate() - 7);
  }

  while (weeks.has(cStart.toISOString().slice(0, 10))) {
    streak += 1;
    cStart.setUTCDate(cStart.getUTCDate() - 7);
  }
  return streak;
}

export function runChannelAudit({ channel = {}, videos = [], analytics = null }) {
  const list = Array.isArray(videos) ? videos : [];
  const findings = [];
  let score = 0;

  const titleCount = list.length || 1;
  const goodTitles = list.filter((v) => {
    const len = (v.title || "").trim().length;
    return len >= 30 && len <= 70;
  }).length;
  const titleRatio = list.length ? goodTitles / titleCount : 0;

  const goodDescs = list.filter((v) => (v.description || "").trim().length >= 200).length;
  const descRatio = list.length ? goodDescs / titleCount : 0;

  const hasTagsField = list.some((v) => Array.isArray(v.tags) && v.tags.length > 0);
  const taggedVideos = hasTagsField ? list.filter((v) => Array.isArray(v.tags) && v.tags.length >= 3).length : 0;
  const tagRatio = hasTagsField && list.length ? taggedVideos / list.length : null;

  const longVideos = list.filter((v) => !v.isShort);
  const withChapters = longVideos.filter((v) => hasChapters(v.description)).length;

  const now = Date.now();
  const last30d = list.filter((v) => {
    if (!v.publishedAt) return false;
    const ms = new Date(v.publishedAt).getTime();
    return !Number.isNaN(ms) && now - ms <= 30 * 24 * 3600 * 1000;
  }).length;
  const weeklyStreak = computeWeeklyStreak(list);

  // Sorted dates for average days between uploads
  const dates = list
    .map((v) => new Date(v.publishedAt || 0).getTime())
    .filter((t) => t > 0)
    .sort((a, b) => b - a);
  let avgDaysBetween = null;
  if (dates.length >= 2) {
    const totalSpanDays = (dates[0] - dates[dates.length - 1]) / (24 * 3600 * 1000);
    avgDaysBetween = Number((totalSpanDays / (dates.length - 1)).toFixed(1));
  }

  // Engagement
  const withStats = list.filter((v) => v.views > 0 && v.likes != null);
  const avgEngagement = withStats.length
    ? Number(
        (
          (withStats.reduce((s, v) => s + ((v.likes || 0) + (v.comments || 0)) / v.views, 0) /
            withStats.length) *
          100
        ).toFixed(2)
      )
    : null;

  const retentionPct = analytics?.summary?.averageViewPercentage ?? null;
  const subsConversion =
    analytics?.summary?.views > 0
      ? Number(((analytics.summary.subscribersNet / analytics.summary.views) * 100).toFixed(3))
      : null;

  // Score calculation (0-100)
  score += Math.round(titleRatio * 20);
  score += Math.round(descRatio * 20);
  score += tagRatio != null ? Math.round(tagRatio * 15) : 10;
  score += Math.min(20, last30d * 5);
  score += avgEngagement != null ? Math.min(15, Math.round(avgEngagement * 2.5)) : 8;
  score += retentionPct != null ? Math.min(10, Math.round(retentionPct / 6)) : 5;
  score = Math.max(0, Math.min(100, score));

  // Findings
  if (!list.length) {
    findings.push({
      severity: "medium",
      title: "Sin videos recientes para auditar",
      detail: "Añade un @handle/UC... válido, conecta OAuth o configura tu YouTube Data API Key."
    });
  } else {
    if (titleRatio < 0.7) {
      findings.push({
        severity: "high",
        title: `Títulos fuera de rango (${list.length - goodTitles}/${list.length})`,
        detail: "Apunta a 30–70 caracteres con keyword principal y promesa clara para mejorar CTR."
      });
    } else {
      findings.push({ severity: "ok", title: "Longitud de títulos saludable", detail: `${goodTitles}/${list.length} títulos están entre 30–70 caracteres.` });
    }

    if (descRatio < 0.65) {
      findings.push({
        severity: "high",
        title: `Descripciones cortas (${list.length - goodDescs}/${list.length})`,
        detail: "Amplía las primeras 2 líneas con la keyword objetivo y resume el valor del video (≥200 caracteres)."
      });
    } else {
      findings.push({ severity: "ok", title: "Descripciones bien trabajadas", detail: `${goodDescs}/${list.length} videos superan los 200 caracteres.` });
    }

    if (tagRatio != null) {
      if (tagRatio < 0.7) {
        findings.push({
          severity: "medium",
          title: `Pocos tags en ${list.length - taggedVideos} video(s)`,
          detail: "Añade entre 5 y 12 tags específicos y variaciones de búsqueda en tus subidas."
        });
      } else {
        findings.push({ severity: "ok", title: "Buena cobertura de tags", detail: `${taggedVideos}/${list.length} videos tienen al menos 3 tags.` });
      }
    }

    if (longVideos.length >= 2 && withChapters / longVideos.length < 0.4) {
      findings.push({
        severity: "medium",
        title: "Pocos videos largos con capítulos",
        detail: `Solo ${withChapters}/${longVideos.length} videos largos incluyen marcas de tiempo (0:00).`
      });
    }

    if (last30d < 2) {
      findings.push({
        severity: "high",
        title: "Frecuencia de publicación baja",
        detail: `Solo ${last30d} subida(s) en los últimos 30 días. La constancia ayuda al algoritmo a testar tu audiencia.`
      });
    } else {
      findings.push({
        severity: "ok",
        title: "Buen ritmo de publicación",
        detail: `${last30d} subida(s) en los últimos 30 días${avgDaysBetween != null ? ` (cada ~${avgDaysBetween} días)` : ""}.`
      });
    }

    if (retentionPct != null && retentionPct < 35) {
      findings.push({
        severity: "high",
        title: `Retención media baja (${retentionPct.toFixed(1)}%)`,
        detail: "Refuerza los primeros 15 segundos y elimina introducciones largas."
      });
    }
  }

  const byViews = [...list].sort((a, b) => (b.views || 0) - (a.views || 0));
  const bestVideo = byViews[0] || null;
  const worstVideo = byViews.length > 1 ? byViews[byViews.length - 1] : null;
  const heatmap = computeBestTimeHeatmap(list);

  return {
    channelId: channel?.id || "",
    channelName: channel?.name || "",
    score,
    analyzedCount: list.length,
    uploadsLast30d: last30d,
    avgDaysBetween,
    weeklyStreak,
    titleHealthPct: Math.round(titleRatio * 100),
    descHealthPct: Math.round(descRatio * 100),
    tagsHealthPct: tagRatio != null ? Math.round(tagRatio * 100) : null,
    chaptersCount: withChapters,
    longVideosCount: longVideos.length,
    avgEngagementPct: avgEngagement,
    retentionPct,
    subsConversionPct: subsConversion,
    bestVideo: bestVideo
      ? { id: bestVideo.id, title: bestVideo.title, views: bestVideo.views, vph: bestVideo.vph }
      : null,
    worstVideo: worstVideo
      ? { id: worstVideo.id, title: worstVideo.title, views: worstVideo.views, vph: worstVideo.vph }
      : null,
    findings,
    heatmap,
    updatedAt: Date.now()
  };
}

export function computeAchievements({
  channels = [],
  analyticsByChannel = {},
  recentUploadsByChannel = {},
  goalsByChannel = {},
  activeChannelId = "all"
}) {
  const scope =
    activeChannelId && activeChannelId !== "all"
      ? channels.filter((c) => c.id === activeChannelId)
      : channels;

  const subs = scope.reduce((s, c) => s + Number(c.stats?.subscribers || 0), 0);
  const totalViews = scope.reduce((s, c) => s + Number(c.stats?.totalViews || 0), 0);
  const totalVideos = scope.reduce((s, c) => s + Number(c.stats?.videoCount || 0), 0);
  const monthlyViews = scope.reduce(
    (s, c) => s + Number(analyticsByChannel[c.id]?.summary?.views || 0),
    0
  );

  const allUploads = scope.flatMap((c) => recentUploadsByChannel[c.id]?.videos || []);
  const now = Date.now();
  const uploadsLast30d = allUploads.filter((v) => {
    const ms = new Date(v.publishedAt || 0).getTime();
    return ms > 0 && now - ms <= 30 * 24 * 3600 * 1000;
  }).length;
  const maxStreak = scope.reduce((mx, c) => {
    const st = computeWeeklyStreak(recentUploadsByChannel[c.id]?.videos || []);
    return Math.max(mx, st);
  }, 0);

  const subMilestones = [100, 500, 1000, 5000, 10000, 50000, 100000, 1000000];
  const viewMilestones = [1000, 10000, 50000, 100000, 500000, 1000000, 10000000];
  const videoMilestones = [10, 25, 50, 100, 250];

  const badges = [
    ...subMilestones.map((m) => ({
      id: `subs_${m}`,
      category: "Suscriptores",
      label: `${m >= 1000 ? `${m / 1000}K` : m} subs`,
      target: m,
      current: subs,
      unlocked: subs >= m
    })),
    ...viewMilestones.map((m) => ({
      id: `views_${m}`,
      category: "Vistas totales",
      label: `${m >= 1000000 ? `${m / 1000000}M` : `${m / 1000}K`} vistas`,
      target: m,
      current: totalViews,
      unlocked: totalViews >= m
    })),
    ...videoMilestones.map((m) => ({
      id: `vids_${m}`,
      category: "Constancia",
      label: `${m} videos`,
      target: m,
      current: totalVideos,
      unlocked: totalVideos >= m
    })),
    {
      id: "streak_4w",
      category: "Racha",
      label: "4 semanas seguidas",
      target: 4,
      current: maxStreak,
      unlocked: maxStreak >= 4
    }
  ];

  const goalKey = activeChannelId && activeChannelId !== "all" ? activeChannelId : "all";
  const goals = goalsByChannel[goalKey] || {
    targetSubs: 1000,
    targetMonthlyViews: 10000,
    targetUploadsPerMonth: 8
  };

  return {
    scope: goalKey,
    subs,
    totalViews,
    totalVideos,
    monthlyViews,
    uploadsLast30d,
    weeklyStreak: maxStreak,
    unlockedCount: badges.filter((b) => b.unlocked).length,
    totalBadges: badges.length,
    badges,
    goals
  };
}
