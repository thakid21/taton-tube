/**
 * YT Pulse — YouTube Data API v3 (optional), Public Channel Stats & Autocomplete Client
 */

const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

export function normalizeChannelInput(raw) {
  let s = String(raw || "").trim();
  if (!s) return null;

  // Strip full YouTube URLs
  const urlMatch = s.match(/youtube\.com\/(channel\/(UC[a-zA-Z0-9_-]{22})|@([^/?#]+)|c\/([^/?#]+)|user\/([^/?#]+))/i);
  if (urlMatch) {
    if (urlMatch[2]) {
      return {
        kind: "id",
        value: urlMatch[2],
        url: `https://www.youtube.com/channel/${urlMatch[2]}`
      };
    }
    const handle = decodeURIComponent(urlMatch[3] || urlMatch[4] || urlMatch[5] || "").trim();
    if (handle) {
      return {
        kind: "handle",
        value: `@${handle}`,
        handle,
        url: `https://www.youtube.com/@${encodeURIComponent(handle)}`
      };
    }
  }

  // Raw channel ID (UC...)
  const cleaned = s.replace(/\s+/g, "").replace(/[/?#].*$/, "");
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(cleaned)) {
    return {
      kind: "id",
      value: cleaned,
      url: `https://www.youtube.com/channel/${cleaned}`
    };
  }

  const handle = cleaned.replace(/^@+/, "");
  if (!handle) return null;
  return {
    kind: "handle",
    value: `@${handle}`,
    handle,
    url: `https://www.youtube.com/@${encodeURIComponent(handle)}`
  };
}

export function parseCompactNumberText(text) {
  if (!text) return null;
  const raw = String(text).toLowerCase().replace(/\u00a0/g, " ").trim();
  if (/sin\s+vis|no\s+views|sin\s+suscriptores|no\s+subscribers/.test(raw)) return 0;

  const m = raw.match(/([\d.,]+)\s*(k|mil|m|mill(?:ón|on|ones)?|b|mm)?/i);
  if (!m) return null;
  let numStr = m[1];
  const unit = (m[2] || "").toLowerCase();

  if (unit) {
    numStr = numStr.replace(",", ".");
    const parts = numStr.split(".");
    if (parts.length > 2) numStr = parts.join("");
  } else {
    numStr = numStr.replace(/[.,]/g, "");
  }

  const n = parseFloat(numStr);
  if (Number.isNaN(n)) return null;

  if (unit === "k" || unit === "mil") return Math.round(n * 1e3);
  if (unit === "m" || unit.startsWith("mill")) return Math.round(n * 1e6);
  if (unit === "b" || unit === "mm") return Math.round(n * 1e9);
  return Math.round(n);
}

export async function fetchYouTubeAutocomplete(query, lang = "es") {
  const q = (query || "").trim();
  if (!q) return [];
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Autocomplete HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.[1]) ? data[1] : [];
}

export async function fetchVideosByIds(ids, apiKey) {
  if (!apiKey) throw new Error("Falta la API Key de YouTube Data API v3.");
  const uniqueIds = [...new Set((ids || []).filter(Boolean))];
  if (!uniqueIds.length) return [];

  const results = [];
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "snippet,statistics,contentDetails",
      id: chunk.join(","),
      key: apiKey
    });
    const res = await fetch(`${YT_API_BASE}/videos?${params}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `YouTube API HTTP ${res.status}`);
    }
    if (Array.isArray(data.items)) {
      results.push(...data.items);
    }
  }
  return results;
}

export async function fetchChannelsByIds(channelIds, apiKey) {
  if (!apiKey) throw new Error("Falta la API Key de YouTube Data API v3.");
  const uniqueIds = [...new Set((channelIds || []).filter(Boolean))];
  if (!uniqueIds.length) return {};

  const map = {};
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "snippet,statistics",
      id: chunk.join(","),
      key: apiKey
    });
    const res = await fetch(`${YT_API_BASE}/channels?${params}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `YouTube API HTTP ${res.status}`);
    }
    for (const item of data.items || []) {
      map[item.id] = {
        id: item.id,
        title: item.snippet?.title || "",
        subscriberCount: Number(item.statistics?.subscriberCount || 0),
        videoCount: Number(item.statistics?.videoCount || 0),
        viewCount: Number(item.statistics?.viewCount || 0)
      };
    }
  }
  return map;
}

async function fetchPublicChannelStats(norm) {
  const res = await fetch(norm.url, {
    headers: { "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" }
  });
  if (!res.ok) throw new Error(`Canal HTTP ${res.status}`);
  const html = await res.text();

  const idMatch =
    html.match(/"externalId":"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/"channelId":"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/"browseId":"(UC[a-zA-Z0-9_-]{22})"/);
  const resolvedChannelId = idMatch ? idMatch[1] : norm.kind === "id" ? norm.value : "";

  const titleMatch =
    html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i) ||
    html.match(/"channelMetadataRenderer":\{"title":"([^"]+)"/);
  const title = titleMatch ? titleMatch[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"') : "";

  const subMatch =
    html.match(/"subscriberCountText":\{"simpleText":"([^"]+)"/) ||
    html.match(/"content":"([\d.,]+\s*(?:K|M|B|mil|mill[^"]*)?\s*(?:suscriptores|subscribers))"/i);
  const subscribersText = subMatch ? subMatch[1] : "";
  const subscribers = parseCompactNumberText(subscribersText);

  const vidMatch =
    html.match(/"videosCountText":\{"runs":\[\{"text":"([^"]+)"/) ||
    html.match(/"content":"([\d.,]+\s*(?:K|mil)?)\s*(?:videos|vídeos)"/i);
  const videoCount = vidMatch ? parseCompactNumberText(vidMatch[1]) : null;

  return {
    resolvedChannelId,
    title,
    handle: norm.kind === "handle" ? norm.value : "",
    subscribers,
    subscribersText,
    totalViews: null,
    videoCount,
    avgViews: null,
    thumbnail: "",
    source: "public",
    updatedAt: Date.now()
  };
}

export async function fetchChannelStats(handleOrId, apiKey) {
  const norm = normalizeChannelInput(handleOrId);
  if (!norm) throw new Error("Handle o ID de canal inválido.");

  if (apiKey) {
    try {
      const params = new URLSearchParams({
        part: "snippet,statistics",
        key: apiKey
      });
      if (norm.kind === "id") {
        params.set("id", norm.value);
      } else {
        params.set("forHandle", norm.handle);
      }
      const res = await fetch(`${YT_API_BASE}/channels?${params}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.items) && data.items.length > 0) {
        const item = data.items[0];
        const subscribers = Number(item.statistics?.subscriberCount || 0);
        const totalViews = Number(item.statistics?.viewCount || 0);
        const videoCount = Number(item.statistics?.videoCount || 0);
        return {
          resolvedChannelId: item.id,
          title: item.snippet?.title || "",
          handle: item.snippet?.customUrl || (norm.kind === "handle" ? norm.value : ""),
          subscribers,
          subscribersText: "",
          totalViews,
          videoCount,
          avgViews: videoCount > 0 ? Math.round(totalViews / videoCount) : null,
          thumbnail: item.snippet?.thumbnails?.default?.url || "",
          source: "api",
          updatedAt: Date.now()
        };
      }
    } catch (_) {
      // Fallback to public HTML fetch below
    }
  }

  return fetchPublicChannelStats(norm);
}

export async function testApiKey(apiKey) {
  if (!apiKey) return { ok: false, error: "API Key vacía" };
  try {
    const params = new URLSearchParams({
      part: "id",
      id: "dQw4w9WgXcQ",
      key: apiKey
    });
    const res = await fetch(`${YT_API_BASE}/videos?${params}`);
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function searchTopVideosCount(query, apiKey, maxResults = 10) {
  if (!apiKey || !query) return null;
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    q: query,
    maxResults: String(maxResults),
    key: apiKey
  });
  const res = await fetch(`${YT_API_BASE}/search?${params}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return {
    totalResults: data?.pageInfo?.totalResults ?? null,
    items: (data.items || []).map((it) => ({
      id: it.id?.videoId,
      title: it.snippet?.title,
      channelTitle: it.snippet?.channelTitle,
      publishedAt: it.snippet?.publishedAt
    }))
  };
}
