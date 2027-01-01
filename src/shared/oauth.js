/**
 * YT Pulse — OAuth 2.0 (PKCE S256 via chrome.identity.launchWebAuthFlow)
 * & YouTube Analytics API v2 Client
 *
 * Compatible with Chrome, Brave, Edge and other Chromium browsers.
 */

export const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
export const YT_DATA_BASE = "https://www.googleapis.com/youtube/v3";
export const YT_ANALYTICS_BASE = "https://youtubeanalytics.googleapis.com/v2/reports";

export const OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly"
];

export const TRAFFIC_SOURCE_LABELS = {
  YT_SEARCH: "Búsqueda YouTube",
  SUGGESTED: "Videos sugeridos",
  SHORTS: "Feed de Shorts",
  SUBSCRIBER: "Explorar / Suscriptores",
  EXT_URL: "Externo",
  PLAYLIST: "Playlists",
  YT_CHANNEL: "Página del canal",
  NO_LINK_OTHER: "Directo / Desconocido",
  NO_LINK_EMBEDDED: "Reproductor incrustado",
  NOTIFICATION: "Notificaciones",
  END_SCREEN: "Pantalla final",
  RELATED_VIDEO: "Videos relacionados",
  ADVERTISING: "Publicidad",
  ANNOTATION: "Tarjetas / Anotaciones",
  CAMPAIGN_CARD: "Campaña",
  HASHTAGS: "Hashtags",
  PRODUCT_PAGE: "Página de producto",
  PROMOTED: "Promocionado",
  SOUND_PAGE: "Página de audio",
  LIVE_REDIRECT: "Redirección de directo",
  YT_OTHER_PAGE: "Otras páginas de YT",
  VIDEO_REMIXES: "Remixes de video",
  SHORTS_CONTENT_LINKS: "Enlaces de Shorts"
};

export function base64UrlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const binary = Array.from(arr, (b) => String.fromCharCode(b)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function generatePkcePair() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = base64UrlEncode(verifierBytes);

  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const challenge = base64UrlEncode(new Uint8Array(digest));

  return { verifier, challenge };
}

export function generateState() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export function getDateRange(days = 28) {
  const safeDays = Math.max(1, Math.min(365, Math.round(Number(days) || 28)));
  const end = new Date();
  const start = new Date(end.getTime());
  start.setUTCDate(start.getUTCDate() - safeDays);

  const fmt = (d) => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  return {
    startDate: fmt(start),
    endDate: fmt(end),
    days: safeDays
  };
}

export function parseAnalyticsReport(json) {
  const headers = Array.isArray(json?.columnHeaders) ? json.columnHeaders : [];
  const rows = Array.isArray(json?.rows) ? json.rows : [];
  if (!headers.length || !rows.length) return [];

  return rows.map((row) => {
    const obj = {};
    for (let i = 0; i < headers.length; i++) {
      const name = headers[i]?.name || `col_${i}`;
      obj[name] = row[i] ?? null;
    }
    return obj;
  });
}

export function formatTrafficSourceLabel(code) {
  if (!code) return "Otro";
  return TRAFFIC_SOURCE_LABELS[code] || String(code).replace(/_/g, " ");
}

export function getOAuthRedirectUri() {
  if (typeof chrome !== "undefined" && chrome?.identity?.getRedirectURL) {
    return chrome.identity.getRedirectURL("oauth2");
  }
  return "";
}

function parseIsoDurationToSeconds(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  return h * 3600 + min * 60 + sec;
}

function launchWebAuthFlowAsync(options) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === "undefined" || !chrome?.identity?.launchWebAuthFlow) {
      reject(new Error("La API chrome.identity no está disponible. Recarga la extensión en chrome://extensions o brave://extensions."));
      return;
    }
    chrome.identity.launchWebAuthFlow(options, (redirectUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message || "Flujo OAuth cancelado o bloqueado."));
        return;
      }
      if (!redirectUrl) {
        reject(new Error("No se recibió URL de respuesta de Google OAuth."));
        return;
      }
      resolve(redirectUrl);
    });
  });
}

async function fetchJsonWithBearer(url, accessToken) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    data = null;
  }
  if (!res.ok) {
    const errMsg = data?.error?.message || data?.error_description || `HTTP ${res.status}`;
    const err = new Error(errMsg);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data || {};
}

export async function fetchOwnChannelIdentity(accessToken) {
  const params = new URLSearchParams({
    part: "snippet,statistics",
    mine: "true"
  });
  const data = await fetchJsonWithBearer(`${YT_DATA_BASE}/channels?${params}`, accessToken);
  const item = Array.isArray(data.items) ? data.items[0] : null;
  if (!item) {
    throw new Error("La cuenta de Google seleccionada no tiene un canal de YouTube creado.");
  }

  const subscribers = Number(item.statistics?.subscriberCount || 0);
  const totalViews = Number(item.statistics?.viewCount || 0);
  const videoCount = Number(item.statistics?.videoCount || 0);

  return {
    resolvedChannelId: item.id,
    title: item.snippet?.title || "",
    handle: item.snippet?.customUrl || "",
    subscribers,
    subscribersText: "",
    totalViews,
    videoCount,
    avgViews: videoCount > 0 ? Math.round(totalViews / videoCount) : null,
    thumbnail: item.snippet?.thumbnails?.default?.url || "",
    source: "oauth",
    updatedAt: Date.now()
  };
}

export async function fetchVideosByIdsWithToken(ids, accessToken) {
  const uniqueIds = [...new Set((ids || []).filter(Boolean))];
  if (!uniqueIds.length || !accessToken) return [];

  const results = [];
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "snippet,statistics,contentDetails",
      id: chunk.join(",")
    });
    const data = await fetchJsonWithBearer(`${YT_DATA_BASE}/videos?${params}`, accessToken);
    if (Array.isArray(data.items)) {
      results.push(...data.items);
    }
  }
  return results;
}

export async function launchChannelOAuth({ clientId, clientSecret } = {}) {
  const cleanClientId = String(clientId || "").trim();
  const cleanSecret = String(clientSecret || "").trim();
  if (!cleanClientId) {
    throw new Error("Configura primero tu OAuth 2.0 Client ID en Configuración.");
  }

  const redirectUri = getOAuthRedirectUri();
  const { verifier, challenge } = await generatePkcePair();
  const state = generateState();

  const authUrl = new URL(OAUTH_AUTH_URL);
  authUrl.searchParams.set("client_id", cleanClientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", OAUTH_SCOPES.join(" "));
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "select_account consent");
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("state", state);

  const returnedUrl = await launchWebAuthFlowAsync({
    url: authUrl.toString(),
    interactive: true
  });

  const parsed = new URL(returnedUrl);
  const errorParam = parsed.searchParams.get("error");
  if (errorParam) {
    const errDesc = parsed.searchParams.get("error_description") || errorParam;
    throw new Error(`Google OAuth rechazó el acceso: ${errDesc}`);
  }

  const returnedState = parsed.searchParams.get("state");
  if (returnedState !== state) {
    throw new Error("Error de validación OAuth (state no coincide). Inténtalo de nuevo.");
  }

  const code = parsed.searchParams.get("code");
  if (!code) {
    throw new Error("Google OAuth no devolvió código de autorización.");
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: cleanClientId,
    redirect_uri: redirectUri,
    code_verifier: verifier
  });
  if (cleanSecret) {
    body.set("client_secret", cleanSecret);
  }

  const tokenRes = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok) {
    const msg = tokenData?.error_description || tokenData?.error || `HTTP ${tokenRes.status}`;
    if (/client_secret is missing/i.test(msg)) {
      throw new Error(
        "Google exige el OAuth 2.0 Client Secret para clientes tipo 'Aplicación web'. Pégalo en Configuración → OAuth 2.0 y guarda."
      );
    }
    throw new Error(`Error al intercambiar token OAuth: ${msg}`);
  }

  const accessToken = tokenData.access_token;
  if (!accessToken) {
    throw new Error("Google OAuth no devolvió access_token.");
  }

  const channelInfo = await fetchOwnChannelIdentity(accessToken);

  return {
    tokens: {
      accessToken,
      refreshToken: tokenData.refresh_token || "",
      expiresAt: Date.now() + Number(tokenData.expires_in || 3600) * 1000,
      scope: tokenData.scope || OAUTH_SCOPES.join(" "),
      updatedAt: Date.now()
    },
    channelInfo
  };
}

export async function refreshOAuthAccessToken({ clientId, clientSecret, refreshToken } = {}) {
  const cleanClientId = String(clientId || "").trim();
  const cleanSecret = String(clientSecret || "").trim();
  const cleanRefresh = String(refreshToken || "").trim();

  if (!cleanClientId) {
    throw new Error("Falta el OAuth 2.0 Client ID en Configuración.");
  }
  if (!cleanRefresh) {
    const err = new Error("No hay refresh_token guardado para este canal. Pulsa 'Reconectar OAuth'.");
    err.needsReconnect = true;
    throw err;
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: cleanClientId,
    refresh_token: cleanRefresh
  });
  if (cleanSecret) {
    body.set("client_secret", cleanSecret);
  }

  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error || "";
    const msg = data?.error_description || code || `HTTP ${res.status}`;
    if (code === "invalid_grant") {
      const err = new Error("Sesión OAuth expirada o revocada. Pulsa 'Reconectar OAuth' en este canal.");
      err.needsReconnect = true;
      throw err;
    }
    if (/client_secret is missing/i.test(msg)) {
      throw new Error("Falta el OAuth 2.0 Client Secret en Configuración para renovar el token.");
    }
    throw new Error(`No se pudo renovar el token OAuth: ${msg}`);
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || cleanRefresh,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    scope: data.scope || OAUTH_SCOPES.join(" "),
    updatedAt: Date.now()
  };
}

export async function revokeOAuthToken(token) {
  if (!token) return;
  try {
    await fetch(OAUTH_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token })
    });
  } catch (_) {
    // Best-effort revocation
  }
}

async function queryAnalyticsReport(accessToken, paramsObj) {
  const params = new URLSearchParams({
    ids: "channel==MINE",
    ...paramsObj
  });
  const json = await fetchJsonWithBearer(`${YT_ANALYTICS_BASE}?${params}`, accessToken);
  return parseAnalyticsReport(json);
}

export async function fetchChannelAnalyticsBundle(accessToken, days = 28) {
  const range = getDateRange(days);

  // 1. Core summary metrics (always supported)
  const summaryRows = await queryAnalyticsReport(accessToken, {
    startDate: range.startDate,
    endDate: range.endDate,
    metrics:
      "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares"
  });
  const sRow = summaryRows[0] || {};
  const views = Number(sRow.views || 0);
  const estimatedMinutesWatched = Number(sRow.estimatedMinutesWatched || 0);
  const subscribersGained = Number(sRow.subscribersGained || 0);
  const subscribersLost = Number(sRow.subscribersLost || 0);

  // 2. Optional reach metrics (impressions & CTR) — gracefully skipped if unsupported
  let impressions = null;
  let ctr = null;
  try {
    const reachRows = await queryAnalyticsReport(accessToken, {
      startDate: range.startDate,
      endDate: range.endDate,
      metrics: "videoThumbnailImpressions,videoThumbnailImpressionsClickRate"
    });
    const rRow = reachRows[0];
    if (rRow) {
      if (rRow.videoThumbnailImpressions != null) {
        impressions = Number(rRow.videoThumbnailImpressions);
      }
      if (rRow.videoThumbnailImpressionsClickRate != null) {
        const rawCtr = Number(rRow.videoThumbnailImpressionsClickRate);
        ctr = rawCtr <= 1 ? Number((rawCtr * 100).toFixed(2)) : Number(rawCtr.toFixed(2));
      }
    }
  } catch (_) {
    impressions = null;
    ctr = null;
  }

  // 3. Daily series
  let daily = [];
  try {
    const dailyRows = await queryAnalyticsReport(accessToken, {
      startDate: range.startDate,
      endDate: range.endDate,
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      sort: "day"
    });
    daily = dailyRows.map((r) => ({
      day: String(r.day || ""),
      views: Number(r.views || 0),
      estimatedMinutesWatched: Number(r.estimatedMinutesWatched || 0),
      subscribersGained: Number(r.subscribersGained || 0),
      subscribersLost: Number(r.subscribersLost || 0)
    }));
  } catch (_) {
    daily = [];
  }

  // 4. Traffic sources
  let trafficSources = [];
  try {
    const tfRows = await queryAnalyticsReport(accessToken, {
      startDate: range.startDate,
      endDate: range.endDate,
      dimensions: "insightTrafficSourceType",
      metrics: "views,estimatedMinutesWatched",
      sort: "-views"
    });
    trafficSources = tfRows.map((r) => ({
      source: String(r.insightTrafficSourceType || "OTHER"),
      label: formatTrafficSourceLabel(r.insightTrafficSourceType),
      views: Number(r.views || 0),
      estimatedMinutesWatched: Number(r.estimatedMinutesWatched || 0)
    }));
  } catch (_) {
    trafficSources = [];
  }

  // 5. Top 10 videos/Shorts enriched with metadata
  let topVideos = [];
  try {
    const topRows = await queryAnalyticsReport(accessToken, {
      startDate: range.startDate,
      endDate: range.endDate,
      dimensions: "video",
      metrics:
        "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,subscribersGained",
      sort: "-views",
      maxResults: "10"
    });
    const ids = topRows.map((r) => r.video).filter(Boolean);
    const metaMap = {};
    if (ids.length) {
      try {
        const items = await fetchVideosByIdsWithToken(ids, accessToken);
        for (const it of items) {
          metaMap[it.id] = it;
        }
      } catch (_) {
        // Metadata enrichment is optional
      }
    }

    topVideos = topRows.map((r) => {
      const id = String(r.video || "");
      const meta = metaMap[id];
      const durationSec = parseIsoDurationToSeconds(meta?.contentDetails?.duration);
      const isShort = durationSec > 0 && durationSec <= 180;
      return {
        id,
        title: meta?.snippet?.title || id,
        publishedAt: meta?.snippet?.publishedAt || null,
        thumbnail:
          meta?.snippet?.thumbnails?.medium?.url ||
          meta?.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        durationSec,
        isShort,
        views: Number(r.views || 0),
        estimatedMinutesWatched: Number(r.estimatedMinutesWatched || 0),
        watchHours: Number((Number(r.estimatedMinutesWatched || 0) / 60).toFixed(1)),
        averageViewDuration: Number(r.averageViewDuration || 0),
        averageViewPercentage: Number(r.averageViewPercentage || 0),
        likes: Number(r.likes || 0),
        subscribersGained: Number(r.subscribersGained || 0)
      };
    });
  } catch (_) {
    topVideos = [];
  }

  return {
    days: range.days,
    startDate: range.startDate,
    endDate: range.endDate,
    updatedAt: Date.now(),
    summary: {
      views,
      estimatedMinutesWatched,
      watchHours: Number((estimatedMinutesWatched / 60).toFixed(1)),
      averageViewDuration: Number(sRow.averageViewDuration || 0),
      averageViewPercentage: Number(sRow.averageViewPercentage || 0),
      subscribersGained,
      subscribersLost,
      netSubscribers: subscribersGained - subscribersLost,
      likes: Number(sRow.likes || 0),
      comments: Number(sRow.comments || 0),
      shares: Number(sRow.shares || 0),
      impressions,
      ctr
    },
    daily,
    trafficSources,
    topVideos
  };
}
