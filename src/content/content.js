/**
 * YT Pulse — Content Script for www.youtube.com & studio.youtube.com
 * Supports /watch, /shorts/<id>, feeds (videos & Shorts), and YouTube Studio.
 */
(function () {
  "use strict";

  const SEO = globalThis.YTPulseSEO;
  const IS_STUDIO = location.hostname === "studio.youtube.com";

  let settings = {
    showWatchPanel: true,
    showFeedBadges: true,
    showStudioPanel: true,
    outlierThreshold: 2.0
  };
  let channels = [];
  let activeChannelId = "all";
  let currentUrl = location.href;
  let currentWatchId = null;
  let panelMinimized = false;
  let watchMountRetries = 0;
  let watchMountInFlight = null;
  let feedTimer = null;
  let studioTimer = null;
  let studioChecklistState = { targetKeyword: "", isShort: false, channelSlotId: "", items: {} };
  let studioVideoId = null;
  let customChecklists = { long: null, short: null };
  let commentTemplates = [];

  function sendMsg(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (res) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(res || { ok: false });
          }
        });
      } catch (err) {
        resolve({ ok: false, error: err.message });
      }
    });
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function scoreColor(score) {
    if (score >= 75) return "#22c55e";
    if (score >= 50) return "#f59e0b";
    return "#ef4444";
  }

  function isShortsPage() {
    return /^\/shorts\/[a-zA-Z0-9_-]{11}/.test(location.pathname);
  }

  function getWatchVideoId() {
    if (location.pathname === "/watch") {
      return new URLSearchParams(location.search).get("v");
    }
    const shortsMatch = location.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
    return shortsMatch ? shortsMatch[1] : null;
  }

  function getActiveChannel() {
    if (!activeChannelId || activeChannelId === "all") return null;
    return channels.find((c) => c.id === activeChannelId) || null;
  }

  function findMatchingOwnChannel(ytChannelId) {
    if (!ytChannelId) return null;
    return channels.find((c) => c.resolvedChannelId && c.resolvedChannelId === ytChannelId) || null;
  }

  function parseCompactCount(text) {
    if (!text) return null;
    const raw = text.toLowerCase().replace(/\u00a0/g, " ").trim();
    if (/sin\s+vis|no\s+views/.test(raw)) return 0;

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

  function parseAgeToHours(text) {
    if (!text) return null;
    const raw = text.toLowerCase().replace(/\u00a0/g, " ");
    const m = raw.match(/(\d+)\s*(minuto|minute|hora|hour|d[ií]a|day|semana|week|mes|month|a[nñ]o|year)/i);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    const u = m[2];
    if (/min/.test(u)) return Math.max(0.25, n / 60);
    if (/hora|hour/.test(u)) return n;
    if (/d[ií]a|day/.test(u)) return n * 24;
    if (/semana|week/.test(u)) return n * 24 * 7;
    if (/mes|month/.test(u)) return n * 24 * 30;
    if (/a[nñ]o|year/.test(u)) return n * 24 * 365;
    return null;
  }

  function extractJsonObject(html, marker) {
    const idx = html.indexOf(marker);
    if (idx === -1) return null;
    const start = html.indexOf("{", idx);
    if (start === -1) return null;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inStr) {
        if (esc) {
          esc = false;
        } else if (ch === "\\") {
          esc = true;
        } else if (ch === '"') {
          inStr = false;
        }
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1));
          } catch (_) {
            return null;
          }
        }
      }
    }
    return null;
  }

  function readActiveShortTitle() {
    const el =
      document.querySelector("ytd-reel-video-renderer[is-active] h2") ||
      document.querySelector("ytd-reel-video-renderer[is-active] yt-shorts-video-title-view-model") ||
      document.querySelector("yt-shorts-video-title-view-model h2");
    return (el?.textContent || "").trim();
  }

  async function extractPublicWatchData(videoId, isShortHint = false) {
    try {
      const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
        credentials: "same-origin"
      });
      const html = await res.text();
      const player = extractJsonObject(html, "var ytInitialPlayerResponse =");
      const details = player?.videoDetails || {};
      const micro = player?.microformat?.playerMicroformatRenderer || {};

      const views = details.viewCount != null ? Number(details.viewCount) : null;
      const publishedAt = micro.publishDate || micro.uploadDate || null;
      const durationSec = Number(details.lengthSeconds || 0);
      const title =
        details.title ||
        (isShortHint ? readActiveShortTitle() : "") ||
        document.title.replace(/ - YouTube$/, "");
      const description = details.shortDescription || "";
      const isShort = Boolean(
        isShortHint ||
          (durationSec > 0 && durationSec <= 180 && /#shorts?/i.test(`${title} ${description}`))
      );

      let likes = null;
      const likeMatch =
        html.match(/"likeCount":"(\d+)"/) ||
        html.match(/"defaultText":\{"accessibility":\{"accessibilityData":\{"label":"[^"]*?([\d.,]+)\s*(?:me gusta|likes)/i);
      if (likeMatch) {
        const cleaned = likeMatch[1].replace(/[.,]/g, "");
        likes = cleaned ? Number(cleaned) : null;
      }

      return {
        id: videoId,
        title,
        description,
        tags: Array.isArray(details.keywords) ? details.keywords : [],
        channelId: details.channelId || "",
        channelTitle: details.author || "",
        publishedAt,
        durationSec,
        isShort,
        views,
        likes,
        comments: null,
        thumbnail: isShort
          ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
          : `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
        source: "public"
      };
    } catch (_) {
      return {
        id: videoId,
        title: (isShortHint ? readActiveShortTitle() : "") || document.title.replace(/ - YouTube$/, ""),
        description: "",
        tags: [],
        channelId: "",
        channelTitle: "",
        publishedAt: null,
        durationSec: 0,
        isShort: Boolean(isShortHint),
        views: null,
        likes: null,
        comments: null,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        source: "public"
      };
    }
  }

  function computeLocalVPH(views, publishedAt) {
    if (views == null || !publishedAt) return null;
    const ms = new Date(publishedAt).getTime();
    if (Number.isNaN(ms)) return null;
    const hours = Math.max(1, (Date.now() - ms) / (1000 * 60 * 60));
    return Math.round(views / hours);
  }

  async function copyText(text, toastEl, msg) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (toastEl) {
      toastEl.textContent = msg;
      setTimeout(() => {
        if (toastEl.textContent === msg) toastEl.textContent = "";
      }, 2200);
    }
  }

  // ==================== WATCH & SHORTS SIDE PANEL ====================

  function isVisibleSidebar(el) {
    if (!el || !el.isConnected) return false;
    if (el.offsetParent === null) return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 220;
  }

  function findWatchHost() {
    const selectors = [
      "ytd-watch-flexy:not([hidden]) #secondary #secondary-inner",
      "ytd-watch-grid:not([hidden]) #secondary #secondary-inner",
      "#columns #secondary #secondary-inner",
      "#secondary-inner",
      "#secondary"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (isVisibleSidebar(el)) return el;
    }
    return null;
  }

  function ensureDockFab() {
    let fab = document.getElementById("yt-pulse-dock-fab");
    if (!panelMinimized || IS_STUDIO || !settings.showWatchPanel || !getWatchVideoId()) {
      fab?.remove();
      return;
    }
    if (!fab) {
      fab = document.createElement("button");
      fab.id = "yt-pulse-dock-fab";
      const tatonSrc = chrome.runtime.getURL("assets/taton-avatar.png");
      fab.innerHTML = `<img class="ytp-taton-mini" src="${tatonSrc}" alt="" /><span>Taton Tube${isShortsPage() ? " · Short" : ""}</span>`;
      fab.addEventListener("click", () => {
        panelMinimized = false;
        fab.remove();
        currentWatchId = null;
        mountWatchPanel(true);
      });
      document.body.appendChild(fab);
    }
  }

  function placePanelElement(panel, forceFloating = false) {
    const shortMode = isShortsPage();
    const host = !shortMode && !forceFloating ? findWatchHost() : null;

    if (host) {
      panel.classList.remove("ytp-floating");
      const related = host.querySelector("#related");
      if (related && related.parentElement === host) {
        host.insertBefore(panel, related);
      } else {
        host.prepend(panel);
      }
      return "inline";
    }

    panel.classList.add("ytp-floating");
    document.body.appendChild(panel);
    return "floating";
  }

  async function mountWatchPanel(force = false) {
    if (IS_STUDIO || !settings.showWatchPanel) {
      document.getElementById("yt-pulse-watch-panel")?.remove();
      document.getElementById("yt-pulse-dock-fab")?.remove();
      return;
    }
    const videoId = getWatchVideoId();
    if (!videoId) {
      document.getElementById("yt-pulse-watch-panel")?.remove();
      document.getElementById("yt-pulse-dock-fab")?.remove();
      currentWatchId = null;
      watchMountRetries = 0;
      return;
    }

    if (panelMinimized) {
      document.getElementById("yt-pulse-watch-panel")?.remove();
      ensureDockFab();
      return;
    }
    document.getElementById("yt-pulse-dock-fab")?.remove();

    const existing = document.getElementById("yt-pulse-watch-panel");
    if (!force && videoId === currentWatchId && existing) {
      // Self-heal if inline panel became hidden (e.g. Theater mode)
      if (!existing.classList.contains("ytp-floating") && existing.offsetParent === null) {
        placePanelElement(existing, true);
      }
      return;
    }

    if (watchMountInFlight === videoId && !force) return;
    watchMountInFlight = videoId;

    const shortHint = isShortsPage();
    // On /watch, give YouTube up to 2 short retries to paint #secondary before falling back to floating dock
    if (!shortHint && !findWatchHost() && watchMountRetries < 2) {
      watchMountRetries++;
      watchMountInFlight = null;
      setTimeout(() => mountWatchPanel(false), 600);
      return;
    }
    watchMountRetries = 0;
    currentWatchId = videoId;

    document.getElementById("yt-pulse-watch-panel")?.remove();
    const panel = document.createElement("div");
    panel.id = "yt-pulse-watch-panel";
    panel.innerHTML = `
      <div class="ytp-header">
        <div class="ytp-brand">
          <img class="ytp-taton-mini" src="${chrome.runtime.getURL("assets/taton-avatar.png")}" alt="" />
          <span>Taton Tube</span>
          ${shortHint ? `<span class="ytp-short-pill">SHORT</span>` : ""}
        </div>
        <div class="ytp-header-right">
          <span class="ytp-source-pill">Cargando...</span>
          <button class="ytp-icon-btn" id="ytp-btn-dashboard" title="Abrir vista ampliada">⤢</button>
          <button class="ytp-icon-btn" id="ytp-btn-minimize" title="Minimizar">—</button>
        </div>
      </div>
      <div class="ytp-body">
        <div style="color:#9ca3af;">Leyendo métricas y etiquetas...</div>
      </div>
    `;
    placePanelElement(panel);
    panel.querySelector("#ytp-btn-dashboard")?.addEventListener("click", (e) => {
      e.stopPropagation();
      sendMsg({ type: "OPEN_DASHBOARD" });
    });
    panel.querySelector("#ytp-btn-minimize")?.addEventListener("click", (e) => {
      e.stopPropagation();
      panelMinimized = true;
      panel.remove();
      ensureDockFab();
    });

    const [pubData, trackedRes] = await Promise.all([
      extractPublicWatchData(videoId, shortHint),
      sendMsg({ type: "GET_TRACKED_VIDEOS" })
    ]);
    if (currentWatchId !== videoId) {
      watchMountInFlight = null;
      return;
    }

    let data = pubData;
    const apiRes = await sendMsg({ type: "GET_VIDEO_ENRICHMENT", videoId });
    if (apiRes.ok && apiRes.data) {
      data = {
        ...pubData,
        ...apiRes.data,
        tags: apiRes.data.tags?.length ? apiRes.data.tags : pubData.tags,
        description: apiRes.data.description || pubData.description,
        isShort: pubData.isShort || Boolean(apiRes.data.durationSec > 0 && apiRes.data.durationSec <= 180 && /#shorts?/i.test(`${apiRes.data.title || ""} ${apiRes.data.description || ""}`)),
        source: "api"
      };
    }

    const trackedList = trackedRes.ok && Array.isArray(trackedRes.data) ? trackedRes.data : [];
    const isTracked = trackedList.some((v) => v.id === videoId);

    watchMountInFlight = null;
    if (currentWatchId !== videoId) return;
    renderWatchPanel(panel, data, isTracked);
  }

  function renderWatchPanel(panel, data, isTracked) {
    const vph = computeLocalVPH(data.views, data.publishedAt);
    const engRatio =
      data.views > 0 && data.likes != null
        ? ((data.likes / data.views) * 100).toFixed(2) + "%"
        : "—";
    const outlier =
      data.outlierVsChannelAvg != null ? data.outlierVsChannelAvg.toFixed(2) + "×" : "—";
    const outlierClass =
      data.outlierVsChannelAvg >= 3 ? "hot" : data.outlierVsChannelAvg >= 1.5 ? "good" : "";

    const seo = SEO.evaluateSEO({
      title: data.title,
      description: data.description,
      tags: data.tags,
      isShort: data.isShort
    });

    const ownChannel = findMatchingOwnChannel(data.channelId);
    const activeChannel = getActiveChannel();
    const channelBannerHtml = ownChannel
      ? `<div class="ytp-own-channel"><span class="ytp-ch-dot" style="background:${escapeHtml(ownChannel.color || "#ff1e2d")}"></span>Tu canal: <b>${escapeHtml(ownChannel.name)}</b></div>`
      : activeChannel
        ? `<div class="ytp-own-channel subtle"><span class="ytp-ch-dot" style="background:${escapeHtml(activeChannel.color || "#ff1e2d")}"></span>Asignar seguimiento a: <b>${escapeHtml(activeChannel.name)}</b></div>`
        : "";

    const tagsHtml = data.tags.length
      ? data.tags
          .map(
            (t) =>
              `<span class="ytp-tag" data-tag="${escapeHtml(t)}" title="Clic para copiar">${escapeHtml(t)}</span>`
          )
          .join("")
      : `<span style="color:#9ca3af;font-size:11px;">Sin etiquetas públicas detectadas.</span>`;

    const trackLabel = data.isShort ? "+ Seguir Short" : "+ Seguir video";
    const isFloating = panel.classList.contains("ytp-floating");

    panel.innerHTML = `
      <div class="ytp-header" id="ytp-watch-toggle">
        <div class="ytp-brand">
          <img class="ytp-taton-mini" src="${chrome.runtime.getURL("assets/taton-avatar.png")}" alt="" />
          <span>Taton Tube</span>
          ${data.isShort ? `<span class="ytp-short-pill">SHORT</span>` : ""}
        </div>
        <div class="ytp-header-right">
          <span class="ytp-source-pill ${data.source === "api" ? "api" : ""}">
            ${data.source === "api" ? "API v3" : "Datos públicos"}
          </span>
          <button class="ytp-icon-btn" id="ytp-btn-dashboard" title="Abrir vista ampliada">⤢</button>
          <button class="ytp-icon-btn" id="ytp-btn-minimize" title="Minimizar">—</button>
        </div>
      </div>
      <div class="ytp-body ${isFloating ? "ytp-body-scroll" : ""}" id="ytp-watch-body">
        ${channelBannerHtml}
        <div class="ytp-grid">
          <div class="ytp-metric">
            <div class="ytp-metric-label">Vistas</div>
            <div class="ytp-metric-val">${SEO.formatCompactNumber(data.views)}</div>
            <div class="ytp-metric-sub">${data.publishedAt ? new Date(data.publishedAt).toLocaleDateString() : "—"}</div>
          </div>
          <div class="ytp-metric">
            <div class="ytp-metric-label">VPH est.</div>
            <div class="ytp-metric-val">${vph != null ? SEO.formatCompactNumber(vph) + "/h" : "—"}</div>
            <div class="ytp-metric-sub">Promedio histórico</div>
          </div>
          <div class="ytp-metric">
            <div class="ytp-metric-label">Engagement</div>
            <div class="ytp-metric-val">${engRatio}</div>
            <div class="ytp-metric-sub">${data.likes != null ? SEO.formatCompactNumber(data.likes) + " likes" : "Sin dato"}</div>
          </div>
          <div class="ytp-metric">
            <div class="ytp-metric-label">Outlier canal</div>
            <div class="ytp-metric-val ${outlierClass}">${outlier}</div>
            <div class="ytp-metric-sub">${data.source === "api" ? "vs media canal" : "Añade API Key"}</div>
          </div>
        </div>

        <div class="ytp-seo-bar-wrap">
          <div class="ytp-seo-row">
            <span>${data.isShort ? "Score SEO Short" : "Score SEO local"}</span>
            <span style="color:${scoreColor(seo.score)}">${seo.score}/100</span>
          </div>
          <div class="ytp-bar-track">
            <div class="ytp-bar-fill" style="width:${seo.score}%;background:${scoreColor(seo.score)};"></div>
          </div>
        </div>

        <div class="ytp-actions">
          <button class="ytp-btn ${isTracked ? "tracked" : "primary"}" id="ytp-btn-track">
            ${isTracked ? "✓ Siguiendo (VPH)" : trackLabel}
          </button>
          <button class="ytp-btn" id="ytp-btn-copy-title">Copiar título</button>
          <button class="ytp-btn" id="ytp-btn-copy-desc">Copiar desc.</button>
          <button class="ytp-btn" id="ytp-btn-thumb">Miniatura</button>
          ${isShortsPage() ? `<button class="ytp-btn" id="ytp-btn-open-watch">Abrir /watch</button>` : ""}
        </div>

        <div>
          <div class="ytp-tags-head">
            <span>Etiquetas (${data.tags.length})</span>
            ${data.tags.length ? `<button class="ytp-btn" id="ytp-btn-copy-tags" style="padding:2px 7px;font-size:10px;">Copiar todas</button>` : ""}
          </div>
          <div class="ytp-tags-list">${tagsHtml}</div>
        </div>

        <div class="ytp-toast" id="ytp-watch-toast"></div>
      </div>
    `;

    const toast = panel.querySelector("#ytp-watch-toast");
    const body = panel.querySelector("#ytp-watch-body");
    panel.querySelector("#ytp-watch-toggle")?.addEventListener("click", () => {
      body.classList.toggle("collapsed");
    });
    panel.querySelector("#ytp-btn-dashboard")?.addEventListener("click", (e) => {
      e.stopPropagation();
      sendMsg({ type: "OPEN_DASHBOARD" });
    });
    panel.querySelector("#ytp-btn-minimize")?.addEventListener("click", (e) => {
      e.stopPropagation();
      panelMinimized = true;
      panel.remove();
      ensureDockFab();
    });

    panel.querySelector("#ytp-btn-copy-title")?.addEventListener("click", () => {
      copyText(data.title, toast, "Título copiado.");
    });
    panel.querySelector("#ytp-btn-copy-desc")?.addEventListener("click", () => {
      copyText(data.description, toast, "Descripción copiada.");
    });
    panel.querySelector("#ytp-btn-copy-tags")?.addEventListener("click", () => {
      copyText(data.tags.join(", "), toast, `${data.tags.length} etiquetas copiadas.`);
    });
    panel.querySelector("#ytp-btn-thumb")?.addEventListener("click", () => {
      const thumbUrl = data.isShort
        ? `https://i.ytimg.com/vi/${data.id}/hqdefault.jpg`
        : `https://i.ytimg.com/vi/${data.id}/maxresdefault.jpg`;
      window.open(thumbUrl, "_blank");
    });
    panel.querySelector("#ytp-btn-open-watch")?.addEventListener("click", () => {
      window.open(`https://www.youtube.com/watch?v=${data.id}`, "_blank");
    });

    panel.querySelectorAll(".ytp-tag").forEach((el) => {
      el.addEventListener("click", () => {
        copyText(el.getAttribute("data-tag") || "", toast, "Etiqueta copiada.");
      });
    });

    const trackBtn = panel.querySelector("#ytp-btn-track");
    let tracking = isTracked;
    trackBtn?.addEventListener("click", async () => {
      if (tracking) {
        const res = await sendMsg({ type: "REMOVE_TRACKED_VIDEO", videoId: data.id });
        if (res.ok) {
          tracking = false;
          trackBtn.textContent = trackLabel;
          trackBtn.classList.remove("tracked");
          trackBtn.classList.add("primary");
          toast.textContent = "Quitado del tracker.";
        }
      } else {
        const ownerSlotId = ownChannel?.id || (activeChannelId !== "all" ? activeChannelId : "");
        const res = await sendMsg({
          type: "TRACK_VIDEO",
          video: {
            id: data.id,
            title: data.title,
            channelTitle: data.channelTitle,
            channelId: data.channelId,
            publishedAt: data.publishedAt,
            thumbnail: data.thumbnail,
            views: data.views,
            likes: data.likes,
            comments: data.comments,
            subscriberCount: data.channel?.subscriberCount ?? null,
            isShort: Boolean(data.isShort),
            ownerChannelSlotId: ownerSlotId
          }
        });
        if (res.ok) {
          tracking = true;
          trackBtn.textContent = "✓ Siguiendo (VPH)";
          trackBtn.classList.remove("primary");
          trackBtn.classList.add("tracked");
          toast.textContent = data.isShort ? "Short añadido al tracker." : "Añadido al tracker de VPH.";
        }
      }
    });
  }

  // ==================== FEED OUTLIER & VPH BADGES (VIDEOS + SHORTS) ====================

  function computeMedian(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  function applyBadgesToGroup(parsed, threshold, isShortGroup = false) {
    if (parsed.length < 2) return;
    const median = computeMedian(parsed.map((p) => p.views));

    for (const item of parsed) {
      const vph = item.ageHours ? Math.round(item.views / item.ageHours) : null;
      const ratio = median > 0 ? item.views / median : 1;
      const isOutlier = median >= 100 && ratio >= threshold;
      const badgeKey = `${vph ?? "x"}_${isOutlier ? ratio.toFixed(1) : "n"}`;

      let container = item.card.querySelector(".ytp-feed-badges");
      if (container && container.dataset.ytpKey === badgeKey) continue;

      const parts = [];
      if (vph != null && vph >= 1) {
        parts.push(`<span class="ytp-badge">⚡ ${SEO.formatCompactNumber(vph)} VPH</span>`);
      }
      if (isOutlier) {
        const cls = ratio >= 5 ? "mega" : "outlier";
        parts.push(`<span class="ytp-badge ${cls}">🔥 ${ratio.toFixed(1)}× outlier</span>`);
      }

      if (!parts.length) {
        container?.remove();
        continue;
      }

      if (!container) {
        container = document.createElement("div");
        container.className = isShortGroup ? "ytp-feed-badges ytp-short-badges" : "ytp-feed-badges";
        item.anchor.insertAdjacentElement("afterend", container);
      }
      container.dataset.ytpKey = badgeKey;
      container.innerHTML = parts.join("");
    }
  }

  function scanFeedBadges() {
    if (IS_STUDIO || !settings.showFeedBadges) {
      document.querySelectorAll(".ytp-feed-badges").forEach((el) => el.remove());
      return;
    }

    const threshold = Number(settings.outlierThreshold) || 2.0;

    // 1. Regular videos (skip cards that wrap a Short lockup)
    const videoCards = Array.from(
      document.querySelectorAll(
        "ytd-video-renderer, ytd-rich-item-renderer, ytd-grid-video-renderer, yt-lockup-view-model"
      )
    );
    const parsedVideos = [];
    for (const card of videoCards) {
      if (card.querySelector("ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-reel-item-renderer")) {
        continue;
      }
      const metaEl =
        card.querySelector("#metadata-line") ||
        card.querySelector(".yt-content-metadata-view-model-wiz__metadata-row");
      if (!metaEl) continue;

      const spans = Array.from(metaEl.querySelectorAll("span.inline-metadata-item, span"));
      const texts = spans.map((s) => (s.textContent || "").trim()).filter(Boolean);
      if (!texts.length) continue;

      const viewsText = texts.find((t) => /vis|view/i.test(t)) || texts[0];
      const ageText = texts.find((t) => /hace|ago/i.test(t)) || texts[1];
      const views = parseCompactCount(viewsText);
      const ageHours = parseAgeToHours(ageText);
      if (views == null) continue;

      parsedVideos.push({ card, anchor: metaEl, views, ageHours });
    }
    applyBadgesToGroup(parsedVideos, threshold, false);

    // 2. Shorts cards
    const shortCards = Array.from(
      document.querySelectorAll(
        "ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-reel-item-renderer"
      )
    );
    const parsedShorts = [];
    for (const card of shortCards) {
      const subEl =
        card.querySelector(".shortsLockupViewModelHostOutsideMetadataSubhead") ||
        card.querySelector(".shortsLockupViewModelHostMetadataSubhead") ||
        card.querySelector("#metadata-line");
      let views = null;
      let ageHours = null;

      if (subEl) {
        const txt = (subEl.textContent || "").trim();
        views = parseCompactCount(txt);
        ageHours = parseAgeToHours(txt);
      }
      if (views == null) {
        const link = card.querySelector('a[href*="/shorts/"]');
        const aria = link?.getAttribute("aria-label") || "";
        const m = aria.match(/([\d.,]+\s*(?:k|mil|m|mill(?:ón|on|ones)?|b|mm)?)\s*(?:vis|view)/i);
        if (m) views = parseCompactCount(m[1]);
      }
      if (views == null) continue;

      const anchor = subEl || card.querySelector("h3") || card.querySelector('a[href*="/shorts/"]');
      if (!anchor) continue;
      parsedShorts.push({ card, anchor, views, ageHours });
    }
    applyBadgesToGroup(parsedShorts, threshold, true);
  }

  // ==================== YOUTUBE STUDIO SEO PANEL ====================

  function getStudioVideoId() {
    const m = location.pathname.match(/\/video\/([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function detectStudioChannelId() {
    const fromUrl = location.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
    if (fromUrl) return fromUrl[1];
    const link = document.querySelector('a[href*="/channel/UC"]');
    const hrefMatch = link?.getAttribute("href")?.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
    return hrefMatch ? hrefMatch[1] : "";
  }

  function readStudioFields() {
    const titleEl =
      document.querySelector("#title-textarea #textbox") ||
      document.querySelector("ytcp-social-suggestions-textbox[label*='Title'] #textbox") ||
      document.querySelector("ytcp-social-suggestions-textbox[label*='Título'] #textbox");
    const descEl =
      document.querySelector("#description-textarea #textbox") ||
      document.querySelector("ytcp-social-suggestions-textbox[label*='Description'] #textbox") ||
      document.querySelector("ytcp-social-suggestions-textbox[label*='Descripción'] #textbox");
    const tagEls = Array.from(
      document.querySelectorAll("#tags-container ytcp-chip #chip-text, ytcp-chip-bar ytcp-chip #chip-text")
    );

    return {
      title: (titleEl?.innerText || titleEl?.textContent || "").trim(),
      description: (descEl?.innerText || descEl?.textContent || "").trim(),
      tags: tagEls.map((el) => (el.textContent || "").trim()).filter(Boolean)
    };
  }

  function renderStudioChecklistItems(panel) {
    const clContainer = panel.querySelector("#ytp-studio-checklist");
    if (!clContainer) return;
    const customList = studioChecklistState.isShort ? customChecklists.short : customChecklists.long;
    const list = Array.isArray(customList) && customList.length
      ? customList
      : (studioChecklistState.isShort ? SEO.SHORTS_CHECKLIST : SEO.DEFAULT_CHECKLIST);
    clContainer.innerHTML = list
      .map((item) => {
        const checked = !!studioChecklistState.items?.[item.id];
        return `<label><input type="checkbox" data-cl="${item.id}" ${checked ? "checked" : ""} /><span>${escapeHtml(item.label)}</span></label>`;
      })
      .join("");
    clContainer.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.addEventListener("change", () => {
        studioChecklistState.items = studioChecklistState.items || {};
        studioChecklistState.items[cb.dataset.cl] = cb.checked;
        sendMsg({ type: "SAVE_STUDIO_CHECKLIST", videoId: studioVideoId, data: studioChecklistState });
      });
    });
  }

  function populateStudioChannelSelect(panel) {
    const sel = panel.querySelector("#ytp-studio-channel");
    if (!sel) return;
    const options = [`<option value="">Sin asignar</option>`].concat(
      channels.map(
        (ch) =>
          `<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.name)} (${escapeHtml((ch.lang || "es").toUpperCase())})</option>`
      )
    );
    sel.innerHTML = options.join("");
    sel.value = studioChecklistState.channelSlotId || "";
  }

  function syncStudioFormatToggle(panel) {
    const isShort = Boolean(studioChecklistState.isShort);
    panel.querySelector("#ytp-fmt-long")?.classList.toggle("active", !isShort);
    panel.querySelector("#ytp-fmt-short")?.classList.toggle("active", isShort);
  }

  async function mountStudioPanel() {
    if (!IS_STUDIO || !settings.showStudioPanel) {
      document.getElementById("yt-pulse-studio-fab")?.remove();
      document.getElementById("yt-pulse-studio-panel")?.remove();
      return;
    }

    const vid = getStudioVideoId();
    if (!vid) {
      document.getElementById("yt-pulse-studio-fab")?.remove();
      document.getElementById("yt-pulse-studio-panel")?.remove();
      studioVideoId = null;
      return;
    }

    if (vid !== studioVideoId) {
      studioVideoId = vid;
      const res = await sendMsg({ type: "GET_STUDIO_CHECKLIST", videoId: vid });
      const loaded = res.ok && res.data ? res.data : { targetKeyword: "", isShort: false, channelSlotId: "", items: {} };
      const fields = readStudioFields();
      const detectedChannelId = detectStudioChannelId();
      const matchedSlot = findMatchingOwnChannel(detectedChannelId);
      const inferredShort =
        loaded.isShort === true ||
        (/#shorts?/i.test(`${fields.title} ${fields.description}`));

      studioChecklistState = {
        targetKeyword: loaded.targetKeyword || "",
        isShort: Boolean(inferredShort),
        channelSlotId: loaded.channelSlotId || matchedSlot?.id || (activeChannelId !== "all" ? activeChannelId : ""),
        items: loaded.items || {}
      };
    }

    let fab = document.getElementById("yt-pulse-studio-fab");
    let panel = document.getElementById("yt-pulse-studio-panel");
    if (!fab) {
      fab = document.createElement("button");
      fab.id = "yt-pulse-studio-fab";
      fab.innerHTML = `<img class="ytp-taton-mini" src="${chrome.runtime.getURL("assets/taton-avatar.png")}" alt="" /><span id="ytp-fab-label">Taton Tube SEO</span>`;
      document.body.appendChild(fab);
    }

    if (!panel) {
      panel = document.createElement("div");
      panel.id = "yt-pulse-studio-panel";
      panel.innerHTML = `
        <div class="ytp-header">
          <div class="ytp-brand"><img class="ytp-taton-mini" src="${chrome.runtime.getURL("assets/taton-avatar.png")}" alt="" /><span>Taton Tube — Studio SEO</span></div>
          <div class="ytp-header-right">
            <button class="ytp-icon-btn" id="ytp-studio-dashboard" title="Abrir vista ampliada">⤢</button>
            <button class="ytp-btn" id="ytp-studio-close" style="padding:2px 7px;font-size:10px;">✕</button>
          </div>
        </div>
        <div class="ytp-studio-scroll">
          <div class="ytp-studio-row">
            <select class="ytp-input" id="ytp-studio-channel" title="Canal asignado"></select>
            <div class="ytp-seg-toggle">
              <button type="button" id="ytp-fmt-long" class="active">Video</button>
              <button type="button" id="ytp-fmt-short">Short</button>
            </div>
          </div>
          <div>
            <label style="font-size:10px;color:#9ca3af;text-transform:uppercase;display:block;margin-bottom:4px;">Keyword objetivo</label>
            <input class="ytp-input" id="ytp-studio-kw" placeholder="Ej. tutorial editing capcut" />
          </div>
          <div class="ytp-seo-bar-wrap">
            <div class="ytp-seo-row">
              <span id="ytp-studio-seo-label">Score SEO en vivo</span>
              <span id="ytp-studio-score">—</span>
            </div>
            <div class="ytp-bar-track">
              <div class="ytp-bar-fill" id="ytp-studio-bar" style="width:0%;"></div>
            </div>
          </div>
          <div class="ytp-checks" id="ytp-studio-checks"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;font-weight:700;color:#d1d5db;">Checklist pre-publicación</span>
            <button class="ytp-btn" id="ytp-studio-copy-tags" style="padding:2px 7px;font-size:10px;">Copiar tags</button>
          </div>
          <div class="ytp-checklist" id="ytp-studio-checklist"></div>
          <div class="ytp-studio-ai-bar">
            <button class="ytp-btn" id="ytp-studio-ai-btn" style="flex:1;padding:5px 8px;font-size:11px;">✨ Sugerencias IA</button>
            <select class="ytp-input" id="ytp-studio-tpl-select" style="flex:1;padding:4px 6px;font-size:10.5px;">
              <option value="">💬 Plantillas...</option>
            </select>
          </div>
          <button class="ytp-btn" id="ytp-studio-thumb-test" style="width:100%;margin-top:6px;padding:5px 8px;font-size:11px;">🖼️ Pre-test Miniaturas A/B (local)</button>
          <div id="ytp-studio-ai-box" class="ytp-ai-box hidden"></div>
          <div class="ytp-toast" id="ytp-studio-toast"></div>
        </div>
      `;
      document.body.appendChild(panel);

      fab.addEventListener("click", () => panel.classList.toggle("hidden"));
      panel.querySelector("#ytp-studio-dashboard")?.addEventListener("click", (e) => {
        e.stopPropagation();
        sendMsg({ type: "OPEN_DASHBOARD", section: "seo" });
      });
      panel.querySelector("#ytp-studio-close")?.addEventListener("click", () => panel.classList.add("hidden"));

      panel.querySelector("#ytp-studio-channel")?.addEventListener("change", (e) => {
        studioChecklistState.channelSlotId = e.target.value;
        sendMsg({ type: "SAVE_STUDIO_CHECKLIST", videoId: studioVideoId, data: studioChecklistState });
      });

      panel.querySelector("#ytp-fmt-long")?.addEventListener("click", () => {
        studioChecklistState.isShort = false;
        syncStudioFormatToggle(panel);
        renderStudioChecklistItems(panel);
        sendMsg({ type: "SAVE_STUDIO_CHECKLIST", videoId: studioVideoId, data: studioChecklistState });
        updateStudioSEO();
      });

      panel.querySelector("#ytp-fmt-short")?.addEventListener("click", () => {
        studioChecklistState.isShort = true;
        syncStudioFormatToggle(panel);
        renderStudioChecklistItems(panel);
        sendMsg({ type: "SAVE_STUDIO_CHECKLIST", videoId: studioVideoId, data: studioChecklistState });
        updateStudioSEO();
      });

      const kwInput = panel.querySelector("#ytp-studio-kw");
      kwInput.addEventListener("input", () => {
        studioChecklistState.targetKeyword = kwInput.value;
        sendMsg({ type: "SAVE_STUDIO_CHECKLIST", videoId: studioVideoId, data: studioChecklistState });
        updateStudioSEO();
      });

      panel.querySelector("#ytp-studio-copy-tags")?.addEventListener("click", () => {
        const fields = readStudioFields();
        const toast = panel.querySelector("#ytp-studio-toast");
        copyText(fields.tags.join(", "), toast, `${fields.tags.length} tags copiados.`);
      });

      panel.querySelector("#ytp-studio-thumb-test")?.addEventListener("click", () => {
        const fields = readStudioFields();
        sendMsg({
          type: "OPEN_DASHBOARD",
          section: "thumb-test",
          params: {
            videoId: studioVideoId || "",
            format: studioChecklistState.isShort ? "short" : "long",
            title: fields.title || ""
          }
        });
      });

      panel.querySelector("#ytp-studio-tpl-select")?.addEventListener("change", (e) => {
        const tpl = commentTemplates.find((t) => t.id === e.target.value);
        if (!tpl) return;
        const toast = panel.querySelector("#ytp-studio-toast");
        copyText(tpl.body, toast, `Plantilla "${tpl.title}" copiada.`);
        e.target.value = "";
      });

      panel.querySelector("#ytp-studio-ai-btn")?.addEventListener("click", async () => {
        const box = panel.querySelector("#ytp-studio-ai-box");
        const toast = panel.querySelector("#ytp-studio-toast");
        if (!box) return;
        box.classList.remove("hidden");
        box.innerHTML = `<div style="color:#9ca3af;font-size:11px;">Generando títulos y ganchos con Gemini...</div>`;
        const fields = readStudioFields();
        const res = await sendMsg({
          type: "AI_GENERATE_PACKAGE",
          topic: fields.title || studioChecklistState.targetKeyword || "Video de YouTube",
          keyword: studioChecklistState.targetKeyword || "",
          format: studioChecklistState.isShort ? "short" : "long",
          currentTitle: fields.title,
          currentDescription: fields.description
        });
        if (!res.ok) {
          box.innerHTML = `<div style="color:#fca5a5;font-size:11px;">${escapeHtml(res.error || "Configura tu Gemini API Key en el Dashboard.")}</div>`;
          return;
        }
        const titles = res.data?.titles || [];
        const tags = res.data?.tags || [];
        box.innerHTML = `
          <div style="font-size:10.5px;font-weight:700;color:#ffffff;margin-bottom:4px;">Títulos IA (clic para copiar)</div>
          ${titles.slice(0, 4).map((t) => `<div class="ytp-ai-item" data-ai-copy="${escapeHtml(t)}">${escapeHtml(t)}</div>`).join("")}
          ${tags.length ? `<button class="ytp-btn" id="ytp-ai-copy-tags" style="margin-top:6px;width:100%;font-size:10px;">Copiar ${tags.length} tags IA</button>` : ""}
        `;
        box.querySelectorAll("[data-ai-copy]").forEach((el) => {
          el.addEventListener("click", () => copyText(el.dataset.aiCopy, toast, "Título IA copiado."));
        });
        box.querySelector("#ytp-ai-copy-tags")?.addEventListener("click", () => {
          copyText(tags.join(", "), toast, `${tags.length} tags IA copiados.`);
        });
      });
    }

    const tplSel = panel.querySelector("#ytp-studio-tpl-select");
    if (tplSel) {
      tplSel.innerHTML = [`<option value="">💬 Plantillas...</option>`]
        .concat(commentTemplates.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`))
        .join("");
    }

    populateStudioChannelSelect(panel);
    syncStudioFormatToggle(panel);

    const kwInput = panel.querySelector("#ytp-studio-kw");
    if (document.activeElement !== kwInput) {
      kwInput.value = studioChecklistState.targetKeyword || "";
    }

    renderStudioChecklistItems(panel);
    updateStudioSEO();
  }

  function updateStudioSEO() {
    const panel = document.getElementById("yt-pulse-studio-panel");
    const fabLabel = document.getElementById("ytp-fab-label");
    if (!panel || !studioVideoId) return;

    const fields = readStudioFields();
    const seo = SEO.evaluateSEO({
      ...fields,
      targetKeyword: studioChecklistState.targetKeyword || "",
      isShort: Boolean(studioChecklistState.isShort)
    });

    const color = scoreColor(seo.score);
    const labelEl = panel.querySelector("#ytp-studio-seo-label");
    const scoreEl = panel.querySelector("#ytp-studio-score");
    const barEl = panel.querySelector("#ytp-studio-bar");
    const checksEl = panel.querySelector("#ytp-studio-checks");

    if (labelEl) {
      labelEl.textContent = studioChecklistState.isShort ? "Score SEO Short" : "Score SEO en vivo";
    }
    if (scoreEl) {
      scoreEl.textContent = `${seo.score}/100`;
      scoreEl.style.color = color;
    }
    if (barEl) {
      barEl.style.width = `${seo.score}%`;
      barEl.style.background = color;
    }
    if (fabLabel) {
      fabLabel.textContent = `${studioChecklistState.isShort ? "Short" : "SEO"} ${seo.score}/100`;
    }
    if (checksEl) {
      checksEl.innerHTML = seo.checks
        .map(
          (c) =>
            `<div class="ytp-check-item"><span class="ytp-check-dot ${c.status}"></span><span>${escapeHtml(c.label)}</span></div>`
        )
        .join("");
    }
  }

  // ==================== BOOTSTRAP & NAVIGATION ====================

  async function refreshState() {
    const [settingsRes, channelsRes, prodRes] = await Promise.all([
      sendMsg({ type: "GET_SETTINGS" }),
      sendMsg({ type: "GET_CHANNELS" }),
      sendMsg({ type: "GET_PRODUCTIVITY_DATA" })
    ]);
    if (settingsRes.ok && settingsRes.data) {
      settings = { ...settings, ...settingsRes.data };
    }
    if (channelsRes.ok && channelsRes.data) {
      channels = Array.isArray(channelsRes.data.channels) ? channelsRes.data.channels : [];
      activeChannelId = channelsRes.data.activeChannelId || "all";
    }
    if (prodRes.ok && prodRes.data) {
      customChecklists = prodRes.data.customChecklists || { long: null, short: null };
      commentTemplates = Array.isArray(prodRes.data.commentTemplates) ? prodRes.data.commentTemplates : [];
    }
  }

  function handleRouteChange() {
    if (IS_STUDIO) {
      mountStudioPanel();
    } else {
      mountWatchPanel();
      setTimeout(scanFeedBadges, 800);
    }
  }

  async function init() {
    await refreshState();
    handleRouteChange();

    if (IS_STUDIO) {
      studioTimer = setInterval(() => {
        if (location.href !== currentUrl) {
          currentUrl = location.href;
          mountStudioPanel();
        } else if (getStudioVideoId()) {
          updateStudioSEO();
        }
      }, 1300);
    } else {
      window.addEventListener("yt-navigate-finish", () => {
        currentUrl = location.href;
        currentWatchId = null;
        watchMountRetries = 0;
        handleRouteChange();
      });

      // Self-healing interval (1000ms) for Shorts scrolling, Polymer re-renders & Theater mode
      feedTimer = setInterval(() => {
        const urlChanged = location.href !== currentUrl;
        if (urlChanged) {
          currentUrl = location.href;
          currentWatchId = null;
          watchMountRetries = 0;
          handleRouteChange();
        } else if (getWatchVideoId() && settings.showWatchPanel) {
          const panel = document.getElementById("yt-pulse-watch-panel");
          if (!panel && !panelMinimized) {
            mountWatchPanel(false);
          } else if (panel && !panel.classList.contains("ytp-floating") && panel.offsetParent === null) {
            placePanelElement(panel, true);
          }
        }
        scanFeedBadges();
      }, 1000);
    }

    chrome.storage.onChanged.addListener((changes) => {
      let needsRefresh = false;
      if (changes.settings?.newValue) {
        settings = { ...settings, ...changes.settings.newValue };
        needsRefresh = true;
      }
      if (changes.channels?.newValue) {
        channels = Array.isArray(changes.channels.newValue) ? changes.channels.newValue : [];
        needsRefresh = true;
      }
      if (changes.activeChannelId?.newValue !== undefined) {
        activeChannelId = changes.activeChannelId.newValue || "all";
        needsRefresh = true;
      }
      if (needsRefresh) {
        currentWatchId = null;
        if (IS_STUDIO) {
          const panel = document.getElementById("yt-pulse-studio-panel");
          if (panel) populateStudioChannelSelect(panel);
        }
        handleRouteChange();
      }
    });
  }

  init();
})();
