/**
 * Taton Tube — BTechBoi Labs
 * Con amor hasta el cielo de tu amigo que te quiere y extraña <3
 */
import {
  MAX_CHANNELS,
  getSettings,
  saveSettings,
  getChannels,
  saveChannels,
  upsertChannel,
  removeChannel,
  getActiveChannelId,
  setActiveChannelId,
  getTrackedVideos,
  upsertTrackedVideo,
  removeTrackedVideo,
  getSavedKeywordsForChannel,
  saveKeywordsForChannel,
  getStudioChecklist,
  saveStudioChecklist,
  getChannelOAuthToken,
  saveChannelOAuthToken,
  removeChannelOAuthToken,
  getChannelAnalyticsMap,
  saveChannelAnalytics,
  removeChannelAnalytics,
  MAX_COMPETITORS,
  DEFAULT_COMMENT_TEMPLATES,
  getCompetitors,
  saveCompetitors,
  upsertCompetitor,
  removeCompetitor,
  getRecentUploadsMap,
  saveRecentUploads,
  getChannelAuditsMap,
  saveChannelAudit,
  getChannelGoalsMap,
  saveChannelGoals,
  getCommentTemplates,
  saveCommentTemplates,
  getCustomChecklists,
  saveCustomChecklists,
  getDailyIdeasMap,
  saveDailyIdeas,
  getAiCoachHistoryMap,
  saveAiCoachHistory,
  clearAiCoachHistory,
  DEFAULT_THUMB_CHECKLIST,
  getThumbPretests,
  upsertThumbPretest,
  removeThumbPretest,
  computeVPH
} from "../shared/storage.js";
import {
  analyzeCompetitor,
  fetchChannelRecentVideos,
  searchNicheOutliers,
  runChannelAudit,
  computeAchievements
} from "../shared/analytics-tools.js";
import {
  testGeminiApiKey,
  runAiCoachTurn,
  generateDailyIdeas,
  generateVideoPackage,
  generateVideoScript,
  generateThumbnailImage
} from "../shared/gemini-ai.js";
import {
  fetchYouTubeAutocomplete,
  fetchVideosByIds,
  fetchChannelsByIds,
  fetchChannelStats,
  normalizeChannelInput,
  testApiKey,
  searchTopVideosCount
} from "../shared/youtube-api.js";
import {
  getOAuthRedirectUri,
  launchChannelOAuth,
  refreshOAuthAccessToken,
  revokeOAuthToken,
  fetchOwnChannelIdentity,
  fetchVideosByIdsWithToken,
  fetchChannelAnalyticsBundle
} from "../shared/oauth.js";

const ALARM_NAME = "yt-pulse-refresh-tracked";
const VIDEO_CACHE_TTL_MS = 10 * 60 * 1000;
const apiVideoCache = new Map();

function parseIsoDurationToSeconds(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  return h * 3600 + min * 60 + sec;
}

async function ensureAlarm() {
  const settings = await getSettings();
  const minutes = Math.max(15, Number(settings.refreshIntervalMinutes) || 60);
  await chrome.alarms.clear(ALARM_NAME);
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: minutes });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    try {
      await refreshAllTrackedVideos();
    } catch (_) {
      // Keep alarm resilient
    }
    try {
      await refreshAllChannels();
    } catch (_) {
      // Keep alarm resilient
    }
    try {
      await syncAllConnectedChannelsAnalytics(28);
    } catch (_) {
      // Keep alarm resilient
    }
  }
});

async function getValidAccessToken(slotId) {
  const tokenObj = await getChannelOAuthToken(slotId);
  if (!tokenObj) {
    const err = new Error("Este canal no tiene sesión OAuth conectada.");
    err.needsReconnect = true;
    throw err;
  }

  if (tokenObj.accessToken && tokenObj.expiresAt && tokenObj.expiresAt - Date.now() > 60000) {
    return tokenObj.accessToken;
  }

  const settings = await getSettings();
  try {
    const refreshed = await refreshOAuthAccessToken({
      clientId: settings.oauthClientId,
      clientSecret: settings.oauthClientSecret,
      refreshToken: tokenObj.refreshToken
    });
    await saveChannelOAuthToken(slotId, refreshed);
    const channels = await getChannels();
    const target = channels.find((c) => c.id === slotId);
    if (target && target.oauthNeedsReconnect) {
      await upsertChannel({ ...target, oauthNeedsReconnect: false });
    }
    return refreshed.accessToken;
  } catch (err) {
    if (err?.needsReconnect) {
      const channels = await getChannels();
      const target = channels.find((c) => c.id === slotId);
      if (target) {
        await upsertChannel({ ...target, oauthNeedsReconnect: true });
      }
    }
    throw err;
  }
}

async function syncChannelAnalytics(slotId, days = 28) {
  const channels = await getChannels();
  const target = channels.find((c) => c.id === slotId);
  if (!target) throw new Error("Canal no encontrado.");

  const accessToken = await getValidAccessToken(slotId);
  const channelInfo = await fetchOwnChannelIdentity(accessToken);
  const analytics = await fetchChannelAnalyticsBundle(accessToken, days);

  await upsertChannel({
    ...target,
    resolvedChannelId: channelInfo.resolvedChannelId || target.resolvedChannelId || "",
    stats: channelInfo,
    oauthConnected: true,
    oauthNeedsReconnect: false,
    oauthChannelId: channelInfo.resolvedChannelId || target.oauthChannelId || "",
    oauthChannelTitle: channelInfo.title || target.oauthChannelTitle || ""
  });
  await saveChannelAnalytics(slotId, analytics);
  return analytics;
}

async function syncAllConnectedChannelsAnalytics(days = 28) {
  const channels = await getChannels();
  const connected = channels.filter((c) => c.oauthConnected && !c.oauthNeedsReconnect);
  let updated = 0;
  const errors = [];

  for (const ch of connected) {
    try {
      await syncChannelAnalytics(ch.id, days);
      updated++;
    } catch (err) {
      errors.push({ channelId: ch.id, name: ch.name, error: err?.message || String(err) });
    }
  }

  const [nextChannels, analyticsByChannel] = await Promise.all([
    getChannels(),
    getChannelAnalyticsMap()
  ]);
  return { updated, errors, channels: nextChannels, analyticsByChannel };
}

async function refreshAllChannels() {
  const settings = await getSettings();
  const channels = await getChannels();
  if (!channels.length) return [];

  const updated = [];
  for (const ch of channels) {
    try {
      if (ch.oauthConnected && !ch.oauthNeedsReconnect) {
        try {
          const token = await getValidAccessToken(ch.id);
          const oauthStats = await fetchOwnChannelIdentity(token);
          updated.push({
            ...ch,
            resolvedChannelId: oauthStats.resolvedChannelId || ch.resolvedChannelId || "",
            stats: oauthStats,
            oauthChannelId: oauthStats.resolvedChannelId || ch.oauthChannelId || "",
            oauthChannelTitle: oauthStats.title || ch.oauthChannelTitle || "",
            oauthNeedsReconnect: false,
            updatedAt: Date.now()
          });
          continue;
        } catch (_) {
          // Fall back to API Key / public stats below
        }
      }
      const stats = await fetchChannelStats(ch.handleOrId, settings.apiKey);
      updated.push({
        ...ch,
        resolvedChannelId: stats.resolvedChannelId || ch.resolvedChannelId || "",
        stats,
        updatedAt: Date.now()
      });
    } catch (_) {
      updated.push(ch);
    }
  }
  await saveChannels(updated);
  return updated;
}

async function upsertVideoItemsIntoTracker(items, channelsMap, tracked) {
  for (const item of items) {
    const ch = channelsMap[item.snippet?.channelId];
    const durationSec = parseIsoDurationToSeconds(item.contentDetails?.duration);
    const prev = tracked[item.id];
    const inferredShort =
      Boolean(prev?.isShort) ||
      (durationSec > 0 && durationSec <= 180 && /#shorts?/i.test(`${item.snippet?.title || ""} ${item.snippet?.description || ""}`));

    await upsertTrackedVideo({
      id: item.id,
      title: item.snippet?.title,
      channelTitle: item.snippet?.channelTitle,
      channelId: item.snippet?.channelId,
      publishedAt: item.snippet?.publishedAt,
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
      views: Number(item.statistics?.viewCount ?? 0),
      likes: item.statistics?.likeCount != null ? Number(item.statistics.likeCount) : null,
      comments: item.statistics?.commentCount != null ? Number(item.statistics.commentCount) : null,
      subscriberCount: ch ? ch.subscriberCount : null,
      isShort: inferredShort
    });
  }
}

async function refreshAllTrackedVideos() {
  const settings = await getSettings();
  const tracked = await getTrackedVideos();
  const ids = Object.keys(tracked);
  if (!ids.length) return { ok: true, updated: 0 };

  if (settings.apiKey) {
    const items = await fetchVideosByIds(ids, settings.apiKey);
    const channelIds = items.map((v) => v.snippet?.channelId).filter(Boolean);
    let channelsMap = {};
    try {
      channelsMap = await fetchChannelsByIds(channelIds, settings.apiKey);
    } catch (_) {
      // Channel stats are optional
    }
    await upsertVideoItemsIntoTracker(items, channelsMap, tracked);
    return { ok: true, updated: items.length };
  }

  // Fallback without API Key: refresh videos belonging to OAuth-connected channels
  const channels = await getChannels();
  const connected = channels.filter((c) => c.oauthConnected && !c.oauthNeedsReconnect);
  if (!connected.length) {
    return { ok: false, reason: "no_api_key", updated: 0 };
  }

  let updatedCount = 0;
  for (const ch of connected) {
    const matchingIds = ids.filter((id) => {
      const v = tracked[id];
      return (
        v?.ownerChannelSlotId === ch.id ||
        (ch.resolvedChannelId && v?.channelId === ch.resolvedChannelId)
      );
    });
    if (!matchingIds.length) continue;
    try {
      const accessToken = await getValidAccessToken(ch.id);
      const items = await fetchVideosByIdsWithToken(matchingIds, accessToken);
      await upsertVideoItemsIntoTracker(items, {}, tracked);
      updatedCount += items.length;
    } catch (_) {
      // Keep loop resilient across channels
    }
  }

  return { ok: true, updated: updatedCount };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      switch (msg?.type) {
        case "GET_SETTINGS": {
          sendResponse({ ok: true, data: await getSettings() });
          break;
        }
        case "SAVE_SETTINGS": {
          const next = await saveSettings(msg.payload || {});
          await ensureAlarm();
          sendResponse({ ok: true, data: next });
          break;
        }
        case "TEST_API_KEY": {
          sendResponse(await testApiKey(msg.apiKey));
          break;
        }
        case "GET_CHANNELS": {
          const [channels, activeChannelId] = await Promise.all([
            getChannels(),
            getActiveChannelId()
          ]);
          sendResponse({ ok: true, data: { channels, activeChannelId, maxChannels: MAX_CHANNELS } });
          break;
        }
        case "UPSERT_CHANNEL": {
          const incoming = msg.channel || {};
          const norm = normalizeChannelInput(incoming.handleOrId);
          if (!norm) {
            sendResponse({ ok: false, error: "Introduce un @handle, ID UC... o URL de canal válida." });
            break;
          }
          const saved = await upsertChannel({
            ...incoming,
            name: (incoming.name || "").trim() || norm.value,
            handleOrId: norm.value
          });
          let enriched = saved;
          try {
            const settings = await getSettings();
            const stats = await fetchChannelStats(saved.handleOrId, settings.apiKey);
            enriched = await upsertChannel({
              ...saved,
              resolvedChannelId: stats.resolvedChannelId || saved.resolvedChannelId || "",
              stats
            });
          } catch (_) {
            // Non-fatal if stats fetch fails (offline or handle not found)
          }
          const [channels, activeChannelId] = await Promise.all([
            getChannels(),
            getActiveChannelId()
          ]);
          sendResponse({ ok: true, data: { channel: enriched, channels, activeChannelId, maxChannels: MAX_CHANNELS } });
          break;
        }
        case "REMOVE_CHANNEL": {
          const channels = await removeChannel(msg.channelId);
          const activeChannelId = await getActiveChannelId();
          sendResponse({ ok: true, data: { channels, activeChannelId, maxChannels: MAX_CHANNELS } });
          break;
        }
        case "SET_ACTIVE_CHANNEL": {
          const activeChannelId = await setActiveChannelId(msg.channelId);
          sendResponse({ ok: true, data: activeChannelId });
          break;
        }
        case "REFRESH_CHANNELS": {
          const channels = await refreshAllChannels();
          const activeChannelId = await getActiveChannelId();
          sendResponse({ ok: true, data: { channels, activeChannelId, maxChannels: MAX_CHANNELS } });
          break;
        }
        case "FETCH_AUTOCOMPLETE": {
          const settings = await getSettings();
          const suggestions = await fetchYouTubeAutocomplete(msg.query, msg.lang || settings.keywordLang || "es");
          sendResponse({ ok: true, data: suggestions });
          break;
        }
        case "GET_SAVED_KEYWORDS": {
          const data = await getSavedKeywordsForChannel(msg.channelSlotId || "all");
          sendResponse({ ok: true, data });
          break;
        }
        case "SAVE_SAVED_KEYWORDS": {
          await saveKeywordsForChannel(msg.channelSlotId || "all", msg.list || []);
          sendResponse({ ok: true });
          break;
        }
        case "API_KEYWORD_CHECK": {
          const settings = await getSettings();
          if (!settings.apiKey) {
            sendResponse({ ok: false, error: "Configura tu YouTube Data API key en Config." });
            break;
          }
          const result = await searchTopVideosCount(msg.query, settings.apiKey, 10);
          sendResponse({ ok: true, data: result });
          break;
        }
        case "GET_VIDEO_ENRICHMENT": {
          const videoId = msg.videoId;
          const settings = await getSettings();
          if (!settings.apiKey || !videoId) {
            sendResponse({ ok: false, reason: "no_api_key" });
            break;
          }
          const cached = apiVideoCache.get(videoId);
          if (cached && Date.now() - cached.ts < VIDEO_CACHE_TTL_MS) {
            sendResponse({ ok: true, data: cached.data, cached: true });
            break;
          }
          const items = await fetchVideosByIds([videoId], settings.apiKey);
          if (!items.length) {
            sendResponse({ ok: false, reason: "not_found" });
            break;
          }
          const item = items[0];
          const chId = item.snippet?.channelId;
          let channel = null;
          if (chId) {
            const chMap = await fetchChannelsByIds([chId], settings.apiKey);
            channel = chMap[chId] || null;
          }
          const views = Number(item.statistics?.viewCount ?? 0);
          const avgViewsPerVideo =
            channel && channel.videoCount > 0 ? channel.viewCount / channel.videoCount : null;
          const durationSec = parseIsoDurationToSeconds(item.contentDetails?.duration);
          const payload = {
            id: item.id,
            title: item.snippet?.title || "",
            description: item.snippet?.description || "",
            tags: item.snippet?.tags || [],
            channelId: chId,
            channelTitle: item.snippet?.channelTitle || "",
            publishedAt: item.snippet?.publishedAt || null,
            durationSec,
            views,
            likes: item.statistics?.likeCount != null ? Number(item.statistics.likeCount) : null,
            comments: item.statistics?.commentCount != null ? Number(item.statistics.commentCount) : null,
            channel,
            outlierVsChannelAvg: avgViewsPerVideo ? views / avgViewsPerVideo : null
          };
          apiVideoCache.set(videoId, { ts: Date.now(), data: payload });
          sendResponse({ ok: true, data: payload });
          break;
        }
        case "TRACK_VIDEO": {
          const saved = await upsertTrackedVideo(msg.video);
          sendResponse({ ok: true, data: saved });
          break;
        }
        case "REMOVE_TRACKED_VIDEO": {
          await removeTrackedVideo(msg.videoId);
          sendResponse({ ok: true });
          break;
        }
        case "GET_TRACKED_VIDEOS": {
          const map = await getTrackedVideos();
          const list = Object.values(map)
            .map((v) => ({ ...v, vphInfo: computeVPH(v) }))
            .sort((a, b) => (b.vphInfo.vph ?? -1) - (a.vphInfo.vph ?? -1));
          sendResponse({ ok: true, data: list });
          break;
        }
        case "REFRESH_TRACKED_VIDEOS": {
          const res = await refreshAllTrackedVideos();
          const map = await getTrackedVideos();
          const list = Object.values(map)
            .map((v) => ({ ...v, vphInfo: computeVPH(v) }))
            .sort((a, b) => (b.vphInfo.vph ?? -1) - (a.vphInfo.vph ?? -1));
          sendResponse({ ok: res.ok, reason: res.reason, updated: res.updated, data: list });
          break;
        }
        case "GET_STUDIO_CHECKLIST": {
          sendResponse({ ok: true, data: await getStudioChecklist(msg.videoId) });
          break;
        }
        case "SAVE_STUDIO_CHECKLIST": {
          await saveStudioChecklist(msg.videoId, msg.data);
          sendResponse({ ok: true });
          break;
        }
        case "OPEN_DASHBOARD": {
          const section = msg.section ? `#${encodeURIComponent(msg.section)}` : "";
          let query = "";
          if (msg.params && typeof msg.params === "object") {
            const usp = new URLSearchParams();
            for (const [k, v] of Object.entries(msg.params)) {
              if (v !== undefined && v !== null && String(v).trim() !== "") {
                usp.set(k, String(v));
              }
            }
            const qs = usp.toString();
            if (qs) query = `?${qs}`;
          }
          const url = chrome.runtime.getURL(`src/dashboard/dashboard.html${query}${section}`);
          await chrome.tabs.create({ url });
          sendResponse({ ok: true });
          break;
        }
        case "GET_THUMB_PRETESTS": {
          const pretests = await getThumbPretests();
          sendResponse({
            ok: true,
            data: { pretests, defaultChecklist: DEFAULT_THUMB_CHECKLIST }
          });
          break;
        }
        case "UPSERT_THUMB_PRETEST": {
          const result = await upsertThumbPretest(msg.pretest || {});
          sendResponse({ ok: true, data: result });
          break;
        }
        case "REMOVE_THUMB_PRETEST": {
          const pretests = await removeThumbPretest(msg.id);
          sendResponse({ ok: true, data: { pretests } });
          break;
        }
        case "GET_OAUTH_META": {
          const settings = await getSettings();
          sendResponse({
            ok: true,
            data: {
              redirectUri: getOAuthRedirectUri(),
              extensionId: chrome.runtime.id,
              configured: Boolean(settings.oauthClientId)
            }
          });
          break;
        }
        case "CONNECT_CHANNEL_OAUTH": {
          const settings = await getSettings();
          if (!settings.oauthClientId) {
            sendResponse({
              ok: false,
              error: "Configura primero tu OAuth 2.0 Client ID en Configuración."
            });
            break;
          }
          const { tokens, channelInfo } = await launchChannelOAuth({
            clientId: settings.oauthClientId,
            clientSecret: settings.oauthClientSecret
          });

          const existingChannels = await getChannels();
          let target = msg.channelId
            ? existingChannels.find((c) => c.id === msg.channelId)
            : existingChannels.find(
                (c) =>
                  (c.resolvedChannelId && c.resolvedChannelId === channelInfo.resolvedChannelId) ||
                  (c.oauthChannelId && c.oauthChannelId === channelInfo.resolvedChannelId)
              );

          const saved = await upsertChannel({
            ...(target || {}),
            name: target?.name || channelInfo.title || channelInfo.handle || channelInfo.resolvedChannelId,
            handleOrId: target?.handleOrId || channelInfo.handle || channelInfo.resolvedChannelId,
            resolvedChannelId: channelInfo.resolvedChannelId,
            stats: channelInfo,
            oauthConnected: true,
            oauthNeedsReconnect: false,
            oauthChannelId: channelInfo.resolvedChannelId,
            oauthChannelTitle: channelInfo.title,
            oauthConnectedAt: Date.now()
          });

          await saveChannelOAuthToken(saved.id, tokens);

          let analyticsWarning = "";
          try {
            const analytics = await fetchChannelAnalyticsBundle(tokens.accessToken, 28);
            await saveChannelAnalytics(saved.id, analytics);
          } catch (err) {
            analyticsWarning =
              err?.message || "No se pudo leer YouTube Analytics API. Verifica que esté habilitada en Google Cloud Console.";
          }

          const [channels, activeChannelId, analyticsByChannel] = await Promise.all([
            getChannels(),
            getActiveChannelId(),
            getChannelAnalyticsMap()
          ]);
          sendResponse({
            ok: true,
            data: {
              channel: saved,
              channels,
              activeChannelId,
              analyticsByChannel,
              analyticsWarning
            }
          });
          break;
        }
        case "DISCONNECT_CHANNEL_OAUTH": {
          const slotId = msg.channelId;
          if (!slotId) {
            sendResponse({ ok: false, error: "ID de canal requerido." });
            break;
          }
          const existingToken = await getChannelOAuthToken(slotId);
          if (existingToken?.refreshToken || existingToken?.accessToken) {
            await revokeOAuthToken(existingToken.refreshToken || existingToken.accessToken);
          }
          await removeChannelOAuthToken(slotId);
          await removeChannelAnalytics(slotId);
          const existingChannels = await getChannels();
          const target = existingChannels.find((c) => c.id === slotId);
          if (target) {
            await upsertChannel({
              ...target,
              oauthConnected: false,
              oauthNeedsReconnect: false,
              oauthConnectedAt: null
            });
          }
          const [channels, activeChannelId, analyticsByChannel] = await Promise.all([
            getChannels(),
            getActiveChannelId(),
            getChannelAnalyticsMap()
          ]);
          sendResponse({ ok: true, data: { channels, activeChannelId, analyticsByChannel } });
          break;
        }
        case "GET_ANALYTICS_DATA": {
          const [analyticsByChannel, channels, activeChannelId] = await Promise.all([
            getChannelAnalyticsMap(),
            getChannels(),
            getActiveChannelId()
          ]);
          sendResponse({ ok: true, data: { analyticsByChannel, channels, activeChannelId } });
          break;
        }
        case "REFRESH_CHANNEL_ANALYTICS": {
          const days = Number(msg.days) || 28;
          if (msg.channelId && msg.channelId !== "all") {
            await syncChannelAnalytics(msg.channelId, days);
            const [channels, analyticsByChannel] = await Promise.all([
              getChannels(),
              getChannelAnalyticsMap()
            ]);
            sendResponse({
              ok: true,
              data: { updated: 1, errors: [], channels, analyticsByChannel }
            });
          } else {
            const result = await syncAllConnectedChannelsAnalytics(days);
            sendResponse({ ok: true, data: result });
          }
          break;
        }

        // ==================== v1.4.0 COMPETITORS ====================
        case "GET_COMPETITORS": {
          const competitors = await getCompetitors();
          sendResponse({ ok: true, data: { competitors, maxCompetitors: MAX_COMPETITORS } });
          break;
        }
        case "ADD_COMPETITOR": {
          const settings = await getSettings();
          const analyzed = await analyzeCompetitor({
            handleOrId: msg.handleOrId,
            apiKey: settings.apiKey,
            existing: msg.name ? { name: msg.name } : null
          });
          const saved = await upsertCompetitor(analyzed);
          const competitors = await getCompetitors();
          sendResponse({ ok: true, data: { competitor: saved, competitors, maxCompetitors: MAX_COMPETITORS } });
          break;
        }
        case "REMOVE_COMPETITOR": {
          const competitors = await removeCompetitor(msg.competitorId);
          sendResponse({ ok: true, data: { competitors, maxCompetitors: MAX_COMPETITORS } });
          break;
        }
        case "REFRESH_COMPETITORS": {
          const settings = await getSettings();
          const list = await getCompetitors();
          const updated = [];
          for (const comp of list) {
            try {
              const refreshed = await analyzeCompetitor({
                handleOrId: comp.handleOrId,
                apiKey: settings.apiKey,
                existing: comp
              });
              updated.push(refreshed);
            } catch (_) {
              updated.push(comp);
            }
          }
          await saveCompetitors(updated);
          sendResponse({ ok: true, data: { competitors: updated, maxCompetitors: MAX_COMPETITORS } });
          break;
        }

        // ==================== v1.4.0 NICHE OUTLIERS ====================
        case "SEARCH_NICHE_OUTLIERS": {
          const settings = await getSettings();
          const result = await searchNicheOutliers({
            query: msg.query,
            apiKey: settings.apiKey,
            formatFilter: msg.formatFilter || "all",
            maxResults: Number(msg.maxResults) || 18
          });
          sendResponse({ ok: true, data: result });
          break;
        }

        // ==================== v1.4.0 AUDIT, HEATMAP & ACHIEVEMENTS ====================
        case "GET_AUDIT_BUNDLE": {
          const [channels, analyticsByChannel, auditsByChannel, recentUploadsByChannel, goalsByChannel, activeChannelId] = await Promise.all([
            getChannels(),
            getChannelAnalyticsMap(),
            getChannelAuditsMap(),
            getRecentUploadsMap(),
            getChannelGoalsMap(),
            getActiveChannelId()
          ]);
          const scopeId = msg.channelId || activeChannelId || "all";
          const achievements = computeAchievements({
            channels,
            analyticsByChannel,
            recentUploadsByChannel,
            goalsByChannel,
            activeChannelId: scopeId
          });
          sendResponse({
            ok: true,
            data: { auditsByChannel, recentUploadsByChannel, goalsByChannel, achievements }
          });
          break;
        }
        case "RUN_CHANNEL_AUDIT": {
          const settings = await getSettings();
          const [channels, analyticsByChannel, goalsByChannel, activeChannelId] = await Promise.all([
            getChannels(),
            getChannelAnalyticsMap(),
            getChannelGoalsMap(),
            getActiveChannelId()
          ]);
          const targetId = msg.channelId && msg.channelId !== "all"
            ? msg.channelId
            : (activeChannelId !== "all" ? activeChannelId : channels[0]?.id);
          const target = channels.find((c) => c.id === targetId);
          if (!target) {
            sendResponse({ ok: false, error: "Añade o selecciona un canal primero para auditar." });
            break;
          }

          let resolvedId = target.resolvedChannelId || target.oauthChannelId || "";
          if (!resolvedId) {
            try {
              const st = await fetchChannelStats(target.handleOrId, settings.apiKey);
              resolvedId = st.resolvedChannelId || "";
              if (resolvedId) {
                await upsertChannel({ ...target, resolvedChannelId: resolvedId, stats: st });
              }
            } catch (_) {
              // Proceed without resolvedId
            }
          }

          let accessToken = "";
          if (target.oauthConnected && !target.oauthNeedsReconnect) {
            try {
              accessToken = await getValidAccessToken(target.id);
            } catch (_) {
              accessToken = "";
            }
          }

          const recentRes = await fetchChannelRecentVideos({
            channelId: resolvedId,
            accessToken,
            apiKey: settings.apiKey,
            maxResults: 30
          });
          await saveRecentUploads(target.id, {
            source: recentRes.source,
            videos: recentRes.videos || [],
            updatedAt: Date.now()
          });

          const audit = runChannelAudit({
            channel: target,
            videos: recentRes.videos || [],
            analytics: analyticsByChannel[target.id] || null
          });
          audit.source = recentRes.source;
          await saveChannelAudit(target.id, audit);

          const [auditsByChannel, recentUploadsByChannel] = await Promise.all([
            getChannelAuditsMap(),
            getRecentUploadsMap()
          ]);
          const achievements = computeAchievements({
            channels,
            analyticsByChannel,
            recentUploadsByChannel,
            goalsByChannel,
            activeChannelId: target.id
          });
          sendResponse({
            ok: true,
            data: { audit, auditsByChannel, recentUploadsByChannel, achievements }
          });
          break;
        }
        case "SAVE_CHANNEL_GOALS": {
          const scopeKey = msg.channelId || "all";
          const goals = {
            targetSubs: Math.max(1, Number(msg.goals?.targetSubs) || 1000),
            targetMonthlyViews: Math.max(1, Number(msg.goals?.targetMonthlyViews) || 10000),
            targetUploadsPerMonth: Math.max(1, Number(msg.goals?.targetUploadsPerMonth) || 8)
          };
          await saveChannelGoals(scopeKey, goals);
          const [channels, analyticsByChannel, recentUploadsByChannel, goalsByChannel] = await Promise.all([
            getChannels(),
            getChannelAnalyticsMap(),
            getRecentUploadsMap(),
            getChannelGoalsMap()
          ]);
          const achievements = computeAchievements({
            channels,
            analyticsByChannel,
            recentUploadsByChannel,
            goalsByChannel,
            activeChannelId: scopeKey
          });
          sendResponse({ ok: true, data: { goalsByChannel, achievements } });
          break;
        }

        // ==================== v1.4.0 PRODUCTIVITY ====================
        case "GET_PRODUCTIVITY_DATA": {
          const [commentTemplates, customChecklists] = await Promise.all([
            getCommentTemplates(),
            getCustomChecklists()
          ]);
          sendResponse({
            ok: true,
            data: { commentTemplates, customChecklists, defaultTemplates: DEFAULT_COMMENT_TEMPLATES }
          });
          break;
        }
        case "SAVE_COMMENT_TEMPLATES": {
          const saved = await saveCommentTemplates(msg.templates || []);
          sendResponse({ ok: true, data: saved });
          break;
        }
        case "SAVE_CUSTOM_CHECKLISTS": {
          const saved = await saveCustomChecklists(msg.checklists || {});
          sendResponse({ ok: true, data: saved });
          break;
        }

        // ==================== v1.4.0 GEMINI AI STUDIO ====================
        case "TEST_GEMINI_KEY": {
          const settings = await getSettings();
          const res = await testGeminiApiKey(msg.apiKey, msg.model || settings.geminiTextModel);
          sendResponse(res);
          break;
        }
        case "GET_AI_STATE": {
          const [settings, dailyIdeasByChannel, aiCoachHistoryByChannel] = await Promise.all([
            getSettings(),
            getDailyIdeasMap(),
            getAiCoachHistoryMap()
          ]);
          sendResponse({
            ok: true,
            data: {
              configured: Boolean(settings.geminiApiKey),
              textModel: settings.geminiTextModel || "gemini-helium",
              imageModel: settings.geminiImageModel || "gemini-nano-banana-2.1",
              dailyIdeasByChannel,
              aiCoachHistoryByChannel
            }
          });
          break;
        }
        case "AI_COACH_CHAT": {
          const settings = await getSettings();
          const channelKey = msg.channelId || "all";
          const [channels, analyticsByChannel, auditsByChannel, keywords, historyMap] = await Promise.all([
            getChannels(),
            getChannelAnalyticsMap(),
            getChannelAuditsMap(),
            getSavedKeywordsForChannel(channelKey),
            getAiCoachHistoryMap()
          ]);
          const ch = channelKey !== "all" ? channels.find((c) => c.id === channelKey) : null;
          const an = ch ? analyticsByChannel[ch.id] : null;
          const au = ch ? auditsByChannel[ch.id] : null;

          const ctxParts = [];
          if (ch) {
            ctxParts.push(`Canal: ${ch.name} (${ch.handleOrId}, idioma: ${ch.lang}, formato: ${ch.defaultFormat})`);
            if (ch.stats) {
              ctxParts.push(`Stats: ${ch.stats.subscribers ?? "N/D"} subs, ${ch.stats.totalViews ?? "N/D"} vistas totales, ${ch.stats.videoCount ?? "N/D"} videos.`);
            }
          } else {
            ctxParts.push(`Vista global de ${channels.length} canal(es): ${channels.map((c) => `${c.name} (${c.stats?.subscribers ?? "?"} subs)`).join(", ")}.`);
          }
          if (an?.summary) {
            ctxParts.push(`Analytics (${an.range?.days || 28}d): ${an.summary.views} vistas, ${an.summary.estimatedMinutesWatched ? Math.round(an.summary.estimatedMinutesWatched / 60) : 0}h vistas, retención ${an.summary.averageViewPercentage?.toFixed?.(1) ?? "N/D"}%, subs netos ${an.summary.subscribersNet}.`);
            if (an.topVideos?.length) {
              ctxParts.push(`Top videos: ${an.topVideos.slice(0, 3).map((v) => `"${v.title}" (${v.views} v)`).join(" | ")}`);
            }
          }
          if (au) {
            ctxParts.push(`Auditoría: score ${au.score}/100, ${au.uploadsLast30d} subidas últimos 30d, títulos ok ${au.titleHealthPct}%, descripciones ok ${au.descHealthPct}%.`);
          }
          if (keywords?.length) {
            ctxParts.push(`Keywords guardadas: ${keywords.slice(0, 12).join(", ")}`);
          }

          const prev = historyMap[channelKey];
          await saveAiCoachHistory(channelKey, { role: "user", text: msg.message, ts: Date.now() });
          const turn = await runAiCoachTurn({
            apiKey: settings.geminiApiKey,
            model: settings.geminiTextModel,
            message: msg.message,
            previousInteractionId: prev?.lastInteractionId || null,
            contextSummary: ctxParts.join("\n"),
            lang: ch?.lang || settings.keywordLang || "es"
          });
          const nextHistory = await saveAiCoachHistory(channelKey, {
            role: "model",
            text: turn.reply,
            interactionId: turn.interactionId,
            ts: Date.now()
          });
          sendResponse({ ok: true, data: { reply: turn.reply, history: nextHistory } });
          break;
        }
        case "AI_COACH_CLEAR": {
          await clearAiCoachHistory(msg.channelId || "all");
          sendResponse({ ok: true });
          break;
        }
        case "AI_GENERATE_DAILY_IDEAS": {
          const settings = await getSettings();
          const channelKey = msg.channelId || "all";
          const [channels, keywords, competitors] = await Promise.all([
            getChannels(),
            getSavedKeywordsForChannel(channelKey),
            getCompetitors()
          ]);
          const ch = channelKey !== "all" ? channels.find((c) => c.id === channelKey) : null;
          const outlierTitles = competitors
            .flatMap((c) => (c.outliers || []).map((o) => `${o.title} (${o.outlierRatio}x)`))
            .slice(0, 8);
          const channelContext = ch
            ? `Canal "${ch.name}" (${ch.handleOrId}), formato principal: ${ch.defaultFormat}, subs: ${ch.stats?.subscribers ?? "N/D"}`
            : `Red de ${channels.length} canales: ${channels.map((c) => c.name).join(", ")}`;

          const bundle = await generateDailyIdeas({
            apiKey: settings.geminiApiKey,
            model: settings.geminiTextModel,
            channelContext,
            keywords,
            outliers: outlierTitles,
            format: msg.format || ch?.defaultFormat || "mixto",
            lang: msg.lang || ch?.lang || settings.keywordLang || "es",
            count: Number(msg.count) || 6
          });
          await saveDailyIdeas(channelKey, bundle);
          sendResponse({ ok: true, data: bundle });
          break;
        }
        case "AI_GENERATE_PACKAGE": {
          const settings = await getSettings();
          const pkg = await generateVideoPackage({
            apiKey: settings.geminiApiKey,
            model: settings.geminiTextModel,
            topic: msg.topic || "",
            keyword: msg.keyword || "",
            format: msg.format || "long",
            lang: msg.lang || settings.keywordLang || "es",
            currentTitle: msg.currentTitle || "",
            currentDescription: msg.currentDescription || ""
          });
          sendResponse({ ok: true, data: pkg });
          break;
        }
        case "AI_GENERATE_SCRIPT": {
          const settings = await getSettings();
          const script = await generateVideoScript({
            apiKey: settings.geminiApiKey,
            model: settings.geminiTextModel,
            title: msg.title || "",
            keyword: msg.keyword || "",
            format: msg.format || "long",
            durationTarget: msg.durationTarget || "",
            tone: msg.tone || "",
            lang: msg.lang || settings.keywordLang || "es"
          });
          sendResponse({ ok: true, data: script });
          break;
        }
        case "AI_GENERATE_THUMBNAIL": {
          const settings = await getSettings();
          const img = await generateThumbnailImage({
            apiKey: settings.geminiApiKey,
            imageModel: msg.imageModel || settings.geminiImageModel,
            prompt: msg.prompt || "",
            title: msg.title || "",
            style: msg.style || "",
            format: msg.format || "long"
          });
          sendResponse({ ok: true, data: img });
          break;
        }
        default:
          sendResponse({ ok: false, error: "Unknown message type" });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});
