/**
 * Taton Tube — BTechBoi Labs
 * Con amor hasta el cielo de tu amigo que te quiere y extraña <3
 */
(function () {
  "use strict";

  const SEO = globalThis.YTPulseSEO;
  const CHANNEL_COLORS = ["#ff1e2d", "#ffffff", "#22c55e", "#f59e0b", "#a1a1aa"];
  let activeHubCategory = "recommended";
  const MAX_CHANNELS = 5;
  const VALID_VIEWS = [
    "overview",
    "analytics",
    "channels",
    "tracker",
    "keywords",
    "seo",
    "competitors",
    "outliers",
    "thumb-test",
    "audit",
    "schedule",
    "ai-coach",
    "ai-studio",
    "productivity",
    "config"
  ];

  let channels = [];
  let activeChannelId = "all";
  let analyticsByChannel = {};
  let trackedVideos = [];
  let savedKeywords = [];
  let lastSuggestions = [];
  let globalLang = "es";
  let selectedColor = CHANNEL_COLORS[0];
  let trackerFormatFilter = "all";
  let seoIsShort = false;
  let seoChecklistState = {};
  let customChecklists = { long: null, short: null };
  let hasApiKey = false;
  let hasGeminiKey = false;
  let oauthClientId = "";

  function sendMsg(msg) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(res || { ok: false });
        }
      });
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

  function getActiveChannel() {
    if (!activeChannelId || activeChannelId === "all") return null;
    return channels.find((c) => c.id === activeChannelId) || null;
  }

  function formatFormatLabel(fmt) {
    if (fmt === "short") return "Shorts";
    if (fmt === "long") return "Largo";
    return "Mixto";
  }

  function formatDurationSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  }

  function formatSigned(n) {
    const val = Number(n || 0);
    return val > 0 ? `+${SEO.formatCompactNumber(val)}` : SEO.formatCompactNumber(val);
  }

  function setMsg(id, text, cls = "") {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = `hint ${cls}`.trim();
    el.textContent = text;
  }

  function setView(viewName, updateHash = true) {
    const target = VALID_VIEWS.includes(viewName) ? viewName : "overview";
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === target);
    });
    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${target}`);
    });
    if (updateHash && location.hash !== `#${target}`) {
      history.replaceState(null, "", `#${target}`);
    }
    globalThis.TatonCompanion?.onViewChange?.(target);
  }

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });
  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.jump));
  });
  window.addEventListener("hashchange", () => {
    const h = location.hash.replace(/^#/, "");
    if (VALID_VIEWS.includes(h)) setView(h, false);
  });

  // ==================== SIDEBAR & ACTIVE CHANNEL ====================
  function renderSidebar() {
    const sel = document.getElementById("dash-channel-select");
    const dot = document.getElementById("dash-active-dot");
    const listEl = document.getElementById("dash-sidebar-channels");

    const options = [`<option value="all">Todos los canales (${channels.length}/${MAX_CHANNELS})</option>`].concat(
      channels.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml((c.lang || "es").toUpperCase())})</option>`
      )
    );
    sel.innerHTML = options.join("");
    sel.value =
      activeChannelId && (activeChannelId === "all" || channels.some((c) => c.id === activeChannelId))
        ? activeChannelId
        : "all";

    const active = getActiveChannel();
    dot.style.background = active?.color || "#ff1e2d";

    document.getElementById("nav-ch-count").textContent = `${channels.length}/${MAX_CHANNELS}`;
    document.getElementById("nav-tr-count").textContent = String(trackedVideos.length);
    const oauthCount = channels.filter((c) => c.oauthConnected).length;
    const oauthCountEl = document.getElementById("nav-oauth-count");
    if (oauthCountEl) oauthCountEl.textContent = `${oauthCount}/${MAX_CHANNELS}`;
    updateApiBadge();

    listEl.innerHTML = channels
      .map((ch) => {
        const subs = ch.stats?.subscribers != null ? SEO.formatCompactNumber(ch.stats.subscribers) : "—";
        const isAct = ch.id === activeChannelId;
        return `
          <button type="button" class="sidebar-ch-btn ${isAct ? "active" : ""}" data-sb-ch="${escapeHtml(ch.id)}">
            <span class="sidebar-ch-left">
              <span class="ch-dot" style="background:${escapeHtml(ch.color || "#ff1e2d")};"></span>
              <span class="sidebar-ch-name">${escapeHtml(ch.name)}</span>
            </span>
            <span style="font-size:11px;">${subs}</span>
          </button>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-sb-ch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.sbCh;
        setActiveChannel(id === activeChannelId ? "all" : id);
      });
    });
  }

  async function setActiveChannel(id) {
    activeChannelId = id || "all";
    await sendMsg({ type: "SET_ACTIVE_CHANNEL", channelId: activeChannelId });
    const active = getActiveChannel();
    if (active) {
      setSeoFormat(active.defaultFormat === "short");
    }
    await loadSavedKeywords();
    renderAll();
  }

  document.getElementById("dash-channel-select").addEventListener("change", (e) => {
    setActiveChannel(e.target.value);
  });

  // ==================== OVERVIEW ====================
  function renderOverview() {
    const active = getActiveChannel();
    document.getElementById("overview-subtitle").textContent = active
      ? `Mostrando ámbito del canal: ${active.name} (${(active.lang || "es").toUpperCase()} · ${formatFormatLabel(active.defaultFormat)})`
      : "Vista consolidada de tus canales, videos, Shorts y keywords.";

    const totalSubs = channels.reduce((sum, c) => sum + (c.stats?.subscribers || 0), 0);
    const hasSubs = channels.some((c) => c.stats?.subscribers != null);
    const shortsCount = trackedVideos.filter((v) => v.isShort).length;
    const longsCount = trackedVideos.length - shortsCount;
    const topVideo = trackedVideos[0];

    document.getElementById("kpi-channels").textContent = `${channels.length}/${MAX_CHANNELS}`;
    document.getElementById("kpi-subs").textContent = hasSubs ? SEO.formatCompactNumber(totalSubs) : "—";
    document.getElementById("kpi-subs-sub").textContent = hasSubs
      ? `${channels.filter((c) => c.stats?.subscribers != null).length} canal(es) con dato`
      : "Actualiza canales para leer suscriptores";
    document.getElementById("kpi-tracked").textContent = String(trackedVideos.length);
    document.getElementById("kpi-tracked-sub").textContent = `${longsCount} largos · ${shortsCount} Shorts`;
    document.getElementById("kpi-best-vph").textContent =
      topVideo?.vphInfo?.vph != null ? `${SEO.formatCompactNumber(topVideo.vphInfo.vph)}/h` : "—";
    document.getElementById("kpi-best-vph-title").textContent = topVideo
      ? topVideo.title
      : "Sin videos seguidos aún";

    // Overview private analytics card (28d)
    const ovAnCard = document.getElementById("ov-analytics-card");
    const scopedOauth = (active ? [active] : channels).filter((c) => c.oauthConnected && analyticsByChannel[c.id]?.summary);
    if (ovAnCard) {
      if (scopedOauth.length) {
        ovAnCard.classList.remove("hidden");
        const sumViews = scopedOauth.reduce((a, c) => a + (analyticsByChannel[c.id].summary.views || 0), 0);
        const sumHours = scopedOauth.reduce((a, c) => a + (analyticsByChannel[c.id].summary.watchHours || 0), 0);
        const sumNet = scopedOauth.reduce((a, c) => a + (analyticsByChannel[c.id].summary.netSubscribers || 0), 0);
        document.getElementById("ov-an-views").textContent = SEO.formatCompactNumber(sumViews);
        document.getElementById("ov-an-hours").textContent = `${sumHours.toFixed(1)} h`;
        document.getElementById("ov-an-subs").textContent = formatSigned(sumNet);
      } else {
        ovAnCard.classList.add("hidden");
      }
    }

    // Overview channels list
    const chList = document.getElementById("ov-channels-list");
    if (!channels.length) {
      chList.innerHTML = `<div class="empty-state">Aún no has añadido canales. Pulsa <b>"+ Añadir canal"</b> para empezar (máx. 5).</div>`;
    } else {
      chList.innerHTML = channels
        .map((ch) => {
          const subs = ch.stats?.subscribers != null ? SEO.formatCompactNumber(ch.stats.subscribers) : "—";
          const isAct = ch.id === activeChannelId;
          return `
            <div class="ch-row">
              <div class="ch-title-wrap">
                <span class="ch-dot" style="background:${escapeHtml(ch.color || "#ff1e2d")};"></span>
                <div style="min-width:0;">
                  <div class="ch-name" style="font-size:13px;">${escapeHtml(ch.name)}</div>
                  <div class="ch-handle">${subs} subs · ${formatFormatLabel(ch.defaultFormat)}</div>
                </div>
              </div>
              <div class="btn-row">
                <button class="btn small ${isAct ? "active-pill" : ""}" data-ov-act="${escapeHtml(ch.id)}">${isAct ? "Activo" : "Activar"}</button>
                <button class="btn small" data-ov-studio="${escapeHtml(ch.id)}">Studio ↗</button>
              </div>
            </div>
          `;
        })
        .join("");

      chList.querySelectorAll("[data-ov-act]").forEach((b) =>
        b.addEventListener("click", () => setActiveChannel(b.dataset.ovAct === activeChannelId ? "all" : b.dataset.ovAct))
      );
      chList.querySelectorAll("[data-ov-studio]").forEach((b) =>
        b.addEventListener("click", () => openChannelStudio(b.dataset.ovStudio))
      );
    }

    // Overview top tracker
    const trList = document.getElementById("ov-tracker-list");
    const topItems = getFilteredTracker().slice(0, 6);
    if (!topItems.length) {
      trList.innerHTML = `<div class="empty-state">No hay videos o Shorts seguidos en este ámbito.</div>`;
    } else {
      trList.innerHTML = topItems
        .map((v) => {
          const vph = v.vphInfo?.vph != null ? `${SEO.formatCompactNumber(v.vphInfo.vph)} VPH` : "VPH —";
          return `
            <div class="ch-row">
              <img class="tr-thumb sm" src="${escapeHtml(v.thumbnail)}" alt="" />
              <div class="tr-info">
                <div class="tr-title-row">
                  ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
                  <div class="tr-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
                </div>
                <div class="tr-sub">${escapeHtml(v.channelTitle || "Canal")} · ${SEO.formatCompactNumber(v.views)} vistas</div>
                <div class="tr-stats"><span>⚡ ${vph}</span></div>
              </div>
              <button class="btn small" data-ov-open="${escapeHtml(v.id)}" data-short="${v.isShort ? "1" : "0"}">↗</button>
            </div>
          `;
        })
        .join("");

      trList.querySelectorAll("[data-ov-open]").forEach((b) =>
        b.addEventListener("click", () => openVideoTab(b.dataset.ovOpen, b.dataset.short === "1"))
      );
    }

    // Overview saved keywords
    document.getElementById("ov-kw-title").textContent = active
      ? `Keywords guardadas — ${active.name} (${savedKeywords.length})`
      : `Keywords guardadas — Global (${savedKeywords.length})`;
    const kwWrap = document.getElementById("ov-kw-list");
    kwWrap.innerHTML = savedKeywords.length
      ? savedKeywords.map((kw) => `<span class="kw-pill"><span>${escapeHtml(kw)}</span></span>`).join("")
      : `<span class="hint">Sin keywords guardadas en este ámbito.</span>`;
  }

  document.getElementById("ov-btn-add-channel").addEventListener("click", () => {
    setView("channels");
    openChannelForm(null);
  });
  document.getElementById("ov-btn-go-seo").addEventListener("click", () => setView("seo"));
  document.getElementById("ov-btn-copy-kw").addEventListener("click", async () => {
    if (!savedKeywords.length) return;
    await navigator.clipboard.writeText(savedKeywords.join(", "));
    setMsg("dash-global-msg", "Keywords copiadas.", "ok");
  });

  // ==================== OAUTH ANALYTICS ====================
  function getConnectedChannels() {
    return channels.filter((c) => c.oauthConnected);
  }

  async function handleConnectOAuth(channelSlotId = null, msgId = "an-msg") {
    if (!oauthClientId) {
      setMsg(msgId, "Configura primero tu OAuth 2.0 Client ID en Configuración.", "err");
      setView("config");
      return;
    }
    setMsg(msgId, "Abriendo inicio de sesión de Google OAuth...");
    const res = await sendMsg({ type: "CONNECT_CHANNEL_OAUTH", channelId: channelSlotId || undefined });
    if (!res.ok) {
      setMsg(msgId, res.error || "No se pudo conectar con Google OAuth.", "err");
      return;
    }
    channels = res.data.channels || channels;
    activeChannelId = res.data.activeChannelId || activeChannelId;
    analyticsByChannel = res.data.analyticsByChannel || analyticsByChannel;
    renderAll();
    if (res.data.analyticsWarning) {
      setMsg(
        msgId,
        `Canal conectado (${res.data.channel?.name || ""}), pero Analytics falló: ${res.data.analyticsWarning}`,
        "err"
      );
    } else {
      setMsg(msgId, `✓ Canal conectado con OAuth: ${res.data.channel?.name || ""}`, "ok");
    }
  }

  async function handleDisconnectOAuth(channelSlotId, msgId = "ch-msg") {
    const ch = channels.find((c) => c.id === channelSlotId);
    if (!confirm(`¿Desconectar OAuth de "${ch?.name || ""}"? Se borrarán su token y analíticas privadas locales.`)) return;
    setMsg(msgId, "Desconectando OAuth...");
    const res = await sendMsg({ type: "DISCONNECT_CHANNEL_OAUTH", channelId: channelSlotId });
    if (res.ok && res.data) {
      channels = res.data.channels || [];
      activeChannelId = res.data.activeChannelId || "all";
      analyticsByChannel = res.data.analyticsByChannel || {};
      renderAll();
      setMsg(msgId, "OAuth desconectado.", "ok");
    } else {
      setMsg(msgId, res.error || "No se pudo desconectar.", "err");
    }
  }

  function renderDailyChartSvg(daily) {
    const wrap = document.getElementById("an-daily-chart");
    if (!wrap) return;
    if (!daily.length) {
      wrap.innerHTML = `<div class="empty-state" style="width:100%;">Sin serie diaria disponible aún. Pulsa <b>"Actualizar Analytics"</b>.</div>`;
      return;
    }
    const maxV = Math.max(1, ...daily.map((d) => d.views || 0));
    const width = 640;
    const height = 180;
    const padX = 8;
    const padTop = 10;
    const padBottom = 22;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;
    const step = plotW / daily.length;
    const barW = Math.max(3, step * 0.72);

    const bars = daily
      .map((d, i) => {
        const h = Math.max(2, Math.round(((d.views || 0) / maxV) * plotH));
        const x = padX + i * step + (step - barW) / 2;
        const y = padTop + plotH - h;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h}" rx="2" fill="url(#ytpBarGrad)"><title>${escapeHtml(d.day)}: ${SEO.formatCompactNumber(d.views)} vistas · ${((d.estimatedMinutesWatched || 0) / 60).toFixed(1)} h</title></rect>`;
      })
      .join("");

    const firstDay = daily[0]?.day?.slice(5) || "";
    const lastDay = daily[daily.length - 1]?.day?.slice(5) || "";

    wrap.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ytpBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ff1e2d" />
            <stop offset="100%" stop-color="#6366f1" stop-opacity="0.7" />
          </linearGradient>
        </defs>
        ${bars}
        <text x="${padX}" y="${height - 4}" fill="#94a3b8" font-size="11">${escapeHtml(firstDay)}</text>
        <text x="${width - padX}" y="${height - 4}" fill="#94a3b8" font-size="11" text-anchor="end">${escapeHtml(lastDay)}</text>
      </svg>
    `;
  }

  function renderAnalyticsView() {
    const connected = getConnectedChannels();
    const active = getActiveChannel();
    const emptyEl = document.getElementById("an-empty");
    const contentEl = document.getElementById("an-content");
    const subtitleEl = document.getElementById("an-subtitle");

    if (!emptyEl || !contentEl) return;

    if (!connected.length) {
      emptyEl.classList.remove("hidden");
      contentEl.classList.add("hidden");
      subtitleEl.textContent = "Conecta tus canales con OAuth 2.0 para desbloquear analíticas privadas.";
      return;
    }

    emptyEl.classList.add("hidden");
    contentEl.classList.remove("hidden");

    const scoped = active
      ? connected.filter((c) => c.id === active.id)
      : connected;

    subtitleEl.textContent = active
      ? active.oauthConnected
        ? `Analíticas privadas de ${active.name}`
        : `${active.name} aún no tiene OAuth conectado.`
      : `Vista consolidada de ${connected.length} canal(es) conectado(s) sin cambiar de cuenta.`;

    const bundles = scoped
      .map((ch) => ({ ch, data: analyticsByChannel[ch.id] }))
      .filter((x) => x.data && x.data.summary);

    const daysVal = bundles[0]?.data?.days || Number(document.getElementById("an-days")?.value) || 28;
    const sumViews = bundles.reduce((a, x) => a + (x.data.summary.views || 0), 0);
    const sumMinutes = bundles.reduce((a, x) => a + (x.data.summary.estimatedMinutesWatched || 0), 0);
    const sumHours = sumMinutes / 60;
    const sumGained = bundles.reduce((a, x) => a + (x.data.summary.subscribersGained || 0), 0);
    const sumLost = bundles.reduce((a, x) => a + (x.data.summary.subscribersLost || 0), 0);
    const sumLikes = bundles.reduce((a, x) => a + (x.data.summary.likes || 0), 0);
    const sumComments = bundles.reduce((a, x) => a + (x.data.summary.comments || 0), 0);
    const sumShares = bundles.reduce((a, x) => a + (x.data.summary.shares || 0), 0);

    const totalWeight = bundles.reduce((a, x) => a + (x.data.summary.views || 0), 0);
    const weightedRet =
      totalWeight > 0
        ? bundles.reduce((a, x) => a + (x.data.summary.averageViewPercentage || 0) * (x.data.summary.views || 0), 0) / totalWeight
        : bundles.length
          ? bundles.reduce((a, x) => a + (x.data.summary.averageViewPercentage || 0), 0) / bundles.length
          : 0;
    const weightedDur =
      totalWeight > 0
        ? bundles.reduce((a, x) => a + (x.data.summary.averageViewDuration || 0) * (x.data.summary.views || 0), 0) / totalWeight
        : 0;

    document.getElementById("an-kpi-views").textContent = bundles.length ? SEO.formatCompactNumber(sumViews) : "—";
    document.getElementById("an-kpi-range").textContent = `Últimos ${daysVal} días`;
    document.getElementById("an-kpi-hours").textContent = bundles.length ? `${sumHours.toFixed(1)} h` : "—";
    document.getElementById("an-kpi-minutes").textContent = bundles.length
      ? `${SEO.formatCompactNumber(Math.round(sumMinutes))} min`
      : "— min";
    document.getElementById("an-kpi-ret").textContent = bundles.length ? `${weightedRet.toFixed(1)}%` : "—";
    document.getElementById("an-kpi-avgdur").textContent = bundles.length
      ? `Duración media: ${formatDurationSec(weightedDur)}`
      : "Duración media: —";
    document.getElementById("an-kpi-subs").textContent = bundles.length ? formatSigned(sumGained - sumLost) : "—";
    document.getElementById("an-kpi-subs-detail").textContent = `+${SEO.formatCompactNumber(sumGained)} / -${SEO.formatCompactNumber(sumLost)}`;
    document.getElementById("an-kpi-likes").textContent = bundles.length ? SEO.formatCompactNumber(sumLikes) : "—";
    document.getElementById("an-kpi-eng-detail").textContent = `${SEO.formatCompactNumber(sumComments)} com. · ${SEO.formatCompactNumber(sumShares)} comp.`;

    // Optional Impressions / CTR card
    const reachCard = document.getElementById("an-kpi-reach-card");
    const withImpr = bundles.filter((x) => x.data.summary.impressions != null);
    if (withImpr.length) {
      reachCard.classList.remove("hidden");
      const totImpr = withImpr.reduce((a, x) => a + (x.data.summary.impressions || 0), 0);
      const avgCtr =
        totImpr > 0
          ? withImpr.reduce((a, x) => a + (x.data.summary.ctr || 0) * (x.data.summary.impressions || 0), 0) / totImpr
          : 0;
      document.getElementById("an-kpi-impr").textContent = SEO.formatCompactNumber(totImpr);
      document.getElementById("an-kpi-ctr").textContent = `CTR: ${avgCtr.toFixed(2)}%`;
    } else {
      reachCard.classList.add("hidden");
    }

    // Multi-channel comparison table
    const compareCard = document.getElementById("an-compare-card");
    const compareBody = document.getElementById("an-compare-body");
    if (!active && connected.length >= 1) {
      compareCard.classList.remove("hidden");
      compareBody.innerHTML = connected
        .map((ch) => {
          const s = analyticsByChannel[ch.id]?.summary;
          return `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:7px;">
                  <span class="ch-dot" style="background:${escapeHtml(ch.color || "#ff1e2d")};"></span>
                  <strong>${escapeHtml(ch.name)}</strong>
                  ${ch.oauthNeedsReconnect ? `<span class="oauth-pill warn">Reconectar</span>` : ""}
                </div>
              </td>
              <td>${s ? SEO.formatCompactNumber(s.views) : "—"}</td>
              <td>${s ? `${s.watchHours.toFixed(1)} h` : "—"}</td>
              <td>${s ? `${Number(s.averageViewPercentage || 0).toFixed(1)}%` : "—"}</td>
              <td style="color:${(s?.netSubscribers || 0) >= 0 ? "#4ade80" : "#f87171"};">${s ? formatSigned(s.netSubscribers) : "—"}</td>
              <td>${s ? SEO.formatCompactNumber(s.likes) : "—"}</td>
              <td>
                <div class="btn-row">
                  <button class="btn small" data-an-focus="${escapeHtml(ch.id)}">Filtrar</button>
                  ${ch.oauthNeedsReconnect ? `<button class="btn primary small" data-an-reconn="${escapeHtml(ch.id)}">Reconectar</button>` : ""}
                </div>
              </td>
            </tr>
          `;
        })
        .join("");

      compareBody.querySelectorAll("[data-an-focus]").forEach((b) =>
        b.addEventListener("click", () => setActiveChannel(b.dataset.anFocus))
      );
      compareBody.querySelectorAll("[data-an-reconn]").forEach((b) =>
        b.addEventListener("click", () => handleConnectOAuth(b.dataset.anReconn, "an-msg"))
      );
    } else {
      compareCard.classList.add("hidden");
    }

    // Aggregate daily chart
    const dailyMap = new Map();
    for (const x of bundles) {
      for (const row of x.data.daily || []) {
        const cur = dailyMap.get(row.day) || {
          day: row.day,
          views: 0,
          estimatedMinutesWatched: 0
        };
        cur.views += row.views || 0;
        cur.estimatedMinutesWatched += row.estimatedMinutesWatched || 0;
        dailyMap.set(row.day, cur);
      }
    }
    const dailySorted = Array.from(dailyMap.values()).sort((a, b) => a.day.localeCompare(b.day));
    document.getElementById("an-daily-meta").textContent = dailySorted.length
      ? `${dailySorted.length} días`
      : "";
    renderDailyChartSvg(dailySorted);

    // Aggregate traffic sources
    const tfMap = new Map();
    for (const x of bundles) {
      for (const tf of x.data.trafficSources || []) {
        const cur = tfMap.get(tf.source) || {
          source: tf.source,
          label: tf.label,
          views: 0
        };
        cur.views += tf.views || 0;
        tfMap.set(tf.source, cur);
      }
    }
    const tfList = Array.from(tfMap.values()).sort((a, b) => b.views - a.views).slice(0, 8);
    const tfTotal = tfList.reduce((a, t) => a + t.views, 0) || 1;
    const tfWrap = document.getElementById("an-traffic-list");
    tfWrap.innerHTML = tfList.length
      ? tfList
          .map((t) => {
            const pct = ((t.views / tfTotal) * 100).toFixed(1);
            return `
              <div class="traffic-item">
                <div class="traffic-head">
                  <span>${escapeHtml(t.label)}</span>
                  <strong>${SEO.formatCompactNumber(t.views)} (${pct}%)</strong>
                </div>
                <div class="traffic-bar-bg"><div class="traffic-bar-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          })
          .join("")
      : `<div class="empty-state">Sin datos de tráfico todavía.</div>`;

    // Aggregate top videos
    const topItems = [];
    for (const x of bundles) {
      for (const v of x.data.topVideos || []) {
        topItems.push({ ...v, ownerChannel: x.ch });
      }
    }
    topItems.sort((a, b) => (b.views || 0) - (a.views || 0));
    const topWrap = document.getElementById("an-top-videos");
    topWrap.innerHTML = topItems.length
      ? topItems
          .slice(0, 12)
          .map(
            (v) => `
            <div class="an-top-row">
              <img class="tr-thumb sm" src="${escapeHtml(v.thumbnail)}" alt="" />
              <div class="tr-info">
                <div class="tr-title-row">
                  ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
                  <div class="tr-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
                </div>
                <div class="an-top-metrics">
                  <span><span class="ch-dot" style="display:inline-block;width:7px;height:7px;background:${escapeHtml(v.ownerChannel.color || "#ff1e2d")};vertical-align:middle;margin-right:4px;"></span>${escapeHtml(v.ownerChannel.name)}</span>
                  <span>👁 ${SEO.formatCompactNumber(v.views)}</span>
                  <span>⏱ ${v.watchHours.toFixed(1)} h</span>
                  <span>📈 ${Number(v.averageViewPercentage || 0).toFixed(1)}%</span>
                  <span>+ ${SEO.formatCompactNumber(v.subscribersGained)} subs</span>
                </div>
              </div>
              <div class="btn-row">
                <button class="btn small" data-an-track="${escapeHtml(v.id)}" data-an-ch="${escapeHtml(v.ownerChannel.id)}" data-an-short="${v.isShort ? "1" : "0"}">+ Seguir</button>
                <button class="btn small" data-an-open="${escapeHtml(v.id)}" data-an-short="${v.isShort ? "1" : "0"}">↗</button>
              </div>
            </div>
          `
          )
          .join("")
      : `<div class="empty-state">Sin top videos en este periodo.</div>`;

    topWrap.querySelectorAll("[data-an-open]").forEach((b) =>
      b.addEventListener("click", () => openVideoTab(b.dataset.anOpen, b.dataset.anShort === "1"))
    );
    topWrap.querySelectorAll("[data-an-track]").forEach((b) =>
      b.addEventListener("click", async () => {
        const vidId = b.dataset.anTrack;
        const found = topItems.find((x) => x.id === vidId);
        if (!found) return;
        const res = await sendMsg({
          type: "TRACK_VIDEO",
          video: {
            id: found.id,
            title: found.title,
            channelTitle: found.ownerChannel?.name || "",
            channelId: found.ownerChannel?.resolvedChannelId || "",
            publishedAt: found.publishedAt,
            thumbnail: found.thumbnail,
            views: found.views,
            likes: found.likes,
            isShort: found.isShort,
            ownerChannelSlotId: found.ownerChannel?.id || ""
          }
        });
        if (res.ok) {
          await loadTracker();
          renderAll();
          setMsg("an-msg", `Añadido al Tracker VPH: ${found.title}`, "ok");
        }
      })
    );
  }

  document.getElementById("an-btn-connect").addEventListener("click", () => handleConnectOAuth(null, "an-msg"));
  document.getElementById("an-empty-connect").addEventListener("click", () => handleConnectOAuth(null, "an-msg"));
  document.getElementById("an-empty-config").addEventListener("click", () => setView("config"));
  document.getElementById("an-btn-refresh").addEventListener("click", async () => {
    const days = Number(document.getElementById("an-days").value) || 28;
    const scope = activeChannelId && activeChannelId !== "all" ? activeChannelId : "all";
    setMsg("an-msg", `Actualizando YouTube Analytics (${days}d)...`);
    const res = await sendMsg({ type: "REFRESH_CHANNEL_ANALYTICS", channelId: scope, days });
    if (res.ok && res.data) {
      channels = res.data.channels || channels;
      analyticsByChannel = res.data.analyticsByChannel || analyticsByChannel;
      renderAll();
      if (res.data.errors?.length) {
        setMsg(
          "an-msg",
          `Actualizados: ${res.data.updated}. Errores: ${res.data.errors.map((e) => `${e.name}: ${e.error}`).join(" | ")}`,
          "err"
        );
      } else {
        setMsg("an-msg", `Analytics actualizados (${res.data.updated} canal/es).`, "ok");
      }
    } else {
      setMsg("an-msg", res.error || "Error actualizando Analytics.", "err");
    }
  });
  document.getElementById("an-days").addEventListener("change", () => {
    if (getConnectedChannels().length) {
      document.getElementById("an-btn-refresh").click();
    }
  });

  // ==================== CHANNELS ====================
  function openChannelStudio(slotId) {
    const ch = channels.find((c) => c.id === slotId);
    const url = ch?.resolvedChannelId
      ? `https://studio.youtube.com/channel/${ch.resolvedChannelId}`
      : "https://studio.youtube.com/";
    chrome.tabs.create({ url });
  }

  function openChannelPage(slotId, shorts = false) {
    const ch = channels.find((c) => c.id === slotId);
    if (!ch) return;
    const base = /^UC[a-zA-Z0-9_-]{22}$/.test(ch.handleOrId)
      ? `https://www.youtube.com/channel/${ch.handleOrId}`
      : `https://www.youtube.com/${ch.handleOrId.startsWith("@") ? ch.handleOrId : "@" + ch.handleOrId}`;
    chrome.tabs.create({ url: shorts ? `${base}/shorts` : base });
  }

  function renderColorSwatches() {
    const wrap = document.getElementById("dch-swatches");
    wrap.innerHTML = CHANNEL_COLORS.map(
      (c) => `<button type="button" class="swatch ${c === selectedColor ? "selected" : ""}" data-color="${c}" style="background:${c};"></button>`
    ).join("");
    wrap.querySelectorAll(".swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedColor = btn.dataset.color;
        renderColorSwatches();
      });
    });
  }

  function openChannelForm(existing = null) {
    if (!existing && channels.length >= MAX_CHANNELS) {
      setMsg("ch-msg", "Límite de 5 canales alcanzado.", "err");
      return;
    }
    setMsg("ch-msg", "");
    document.getElementById("ch-form-title").textContent = existing ? `Editar: ${existing.name}` : "Añadir canal";
    document.getElementById("dch-id").value = existing?.id || "";
    document.getElementById("dch-name").value = existing?.name || "";
    document.getElementById("dch-handle").value = existing?.handleOrId || "";
    document.getElementById("dch-lang").value = existing?.lang || globalLang || "es";
    document.getElementById("dch-format").value = existing?.defaultFormat || "mixto";
    selectedColor = existing?.color || CHANNEL_COLORS[channels.length % CHANNEL_COLORS.length];
    renderColorSwatches();
    document.getElementById("dash-channel-form").classList.remove("hidden");
    document.getElementById("dch-name").focus();
  }

  function closeChannelForm() {
    document.getElementById("dash-channel-form").classList.add("hidden");
  }

  function renderChannelsView() {
    document.getElementById("ch-header-count").textContent = `(${channels.length}/${MAX_CHANNELS})`;
    document.getElementById("ch-btn-new").disabled = channels.length >= MAX_CHANNELS;

    const grid = document.getElementById("dash-channels-grid");
    if (!channels.length) {
      const msg = `No hay canales configurados todavía.<br/>Pulsa <b>"+ Añadir canal"</b> para conectar hasta 5 canales.`;
      grid.innerHTML = `<div class="empty-state">${globalThis.TatonMascot ? globalThis.TatonMascot.createEmptyHtml(msg, "curious") : msg}</div>`;
      return;
    }

    grid.innerHTML = channels
      .map((ch) => {
        const isAct = ch.id === activeChannelId;
        const subs = ch.stats?.subscribers != null ? SEO.formatCompactNumber(ch.stats.subscribers) : "—";
        const vids = ch.stats?.videoCount != null ? SEO.formatCompactNumber(ch.stats.videoCount) : "—";
        const totalViews = ch.stats?.totalViews != null ? SEO.formatCompactNumber(ch.stats.totalViews) : "—";
        const avg = ch.stats?.avgViews != null ? SEO.formatCompactNumber(ch.stats.avgViews) : "—";
        const src =
          ch.stats?.source === "oauth"
            ? "OAuth v2"
            : ch.stats?.source === "api"
              ? "API v3"
              : ch.stats?.source === "public"
                ? "Público"
                : "Sin sync";
        const anSum = analyticsByChannel[ch.id]?.summary;
        const oauthPill = ch.oauthConnected
          ? ch.oauthNeedsReconnect
            ? `<span class="oauth-pill warn">⚠ Reconectar OAuth</span>`
            : `<span class="oauth-pill connected">● OAuth conectado</span>`
          : `<span class="oauth-pill">Sin OAuth</span>`;

        return `
          <div class="ch-card ${isAct ? "is-active" : ""}">
            <div class="ch-head">
              <div class="ch-title-wrap">
                <span class="ch-dot" style="background:${escapeHtml(ch.color || "#ff1e2d")};width:11px;height:11px;"></span>
                <div style="min-width:0;">
                  <div class="ch-name">${escapeHtml(ch.name)}</div>
                  <div class="ch-handle">${escapeHtml(ch.handleOrId)} · ${src}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                ${oauthPill}
                <span class="ch-pill">${escapeHtml((ch.lang || "es").toUpperCase())} · ${formatFormatLabel(ch.defaultFormat)}</span>
              </div>
            </div>

            ${
              anSum
                ? `<div class="ch-analytics-strip">28d: <b>${SEO.formatCompactNumber(anSum.views)}</b> vistas · <b>${anSum.watchHours.toFixed(1)} h</b> · <b>${Number(anSum.averageViewPercentage || 0).toFixed(1)}%</b> ret. · <b>${formatSigned(anSum.netSubscribers)}</b> subs</div>`
                : ""
            }

            <div class="ch-stats-grid">
              <div class="ch-stat">Subs<strong>${subs}</strong></div>
              <div class="ch-stat">Videos<strong>${vids}</strong></div>
              <div class="ch-stat">Vistas tot.<strong>${totalViews}</strong></div>
              <div class="ch-stat">Media/vid<strong>${avg}</strong></div>
            </div>

            <div class="btn-row" style="justify-content:space-between;">
              <div class="btn-row">
                <button class="btn small ${isAct ? "active-pill" : "primary"}" data-ch-act="${escapeHtml(ch.id)}">${isAct ? "✓ Activo" : "Activar"}</button>
                ${
                  ch.oauthConnected
                    ? `<button class="btn small" data-ch-analytics="${escapeHtml(ch.id)}">Analytics →</button>`
                    : `<button class="btn small" data-ch-oauth="${escapeHtml(ch.id)}">Conectar OAuth</button>`
                }
                ${
                  ch.oauthConnected && ch.oauthNeedsReconnect
                    ? `<button class="btn primary small" data-ch-oauth="${escapeHtml(ch.id)}">Reconectar</button>`
                    : ""
                }
              </div>
              <div class="btn-row">
                ${ch.oauthConnected ? `<button class="btn small" data-ch-oauth-off="${escapeHtml(ch.id)}">Desconectar</button>` : ""}
                <button class="btn small" data-ch-studio="${escapeHtml(ch.id)}">Studio ↗</button>
                <button class="btn small" data-ch-open="${escapeHtml(ch.id)}">Canal ↗</button>
                <button class="btn small" data-ch-shorts="${escapeHtml(ch.id)}">Shorts ↗</button>
                <button class="btn small" data-ch-edit="${escapeHtml(ch.id)}">Editar</button>
                <button class="btn danger small" data-ch-del="${escapeHtml(ch.id)}">Eliminar</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-ch-act]").forEach((b) =>
      b.addEventListener("click", () => setActiveChannel(b.dataset.chAct === activeChannelId ? "all" : b.dataset.chAct))
    );
    grid.querySelectorAll("[data-ch-oauth]").forEach((b) =>
      b.addEventListener("click", () => handleConnectOAuth(b.dataset.chOauth, "ch-msg"))
    );
    grid.querySelectorAll("[data-ch-oauth-off]").forEach((b) =>
      b.addEventListener("click", () => handleDisconnectOAuth(b.dataset.chOauthOff, "ch-msg"))
    );
    grid.querySelectorAll("[data-ch-analytics]").forEach((b) =>
      b.addEventListener("click", async () => {
        await setActiveChannel(b.dataset.chAnalytics);
        setView("analytics");
      })
    );
    grid.querySelectorAll("[data-ch-studio]").forEach((b) =>
      b.addEventListener("click", () => openChannelStudio(b.dataset.chStudio))
    );
    grid.querySelectorAll("[data-ch-open]").forEach((b) =>
      b.addEventListener("click", () => openChannelPage(b.dataset.chOpen, false))
    );
    grid.querySelectorAll("[data-ch-shorts]").forEach((b) =>
      b.addEventListener("click", () => openChannelPage(b.dataset.chShorts, true))
    );
    grid.querySelectorAll("[data-ch-edit]").forEach((b) =>
      b.addEventListener("click", () => {
        const ch = channels.find((c) => c.id === b.dataset.chEdit);
        if (ch) openChannelForm(ch);
      })
    );
    grid.querySelectorAll("[data-ch-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        const ch = channels.find((c) => c.id === b.dataset.chDel);
        if (!confirm(`¿Eliminar el canal "${ch?.name || ""}"?`)) return;
        const res = await sendMsg({ type: "REMOVE_CHANNEL", channelId: b.dataset.chDel });
        if (res.ok && res.data) {
          channels = res.data.channels;
          activeChannelId = res.data.activeChannelId;
          await loadSavedKeywords();
          renderAll();
        }
      })
    );
  }

  document.getElementById("ch-btn-new").addEventListener("click", () => openChannelForm(null));
  document.getElementById("ch-btn-oauth-new").addEventListener("click", () => handleConnectOAuth(null, "ch-msg"));
  document.getElementById("ch-btn-cancel").addEventListener("click", closeChannelForm);
  document.getElementById("dch-cancel-btn").addEventListener("click", closeChannelForm);
  document.getElementById("ch-btn-refresh").addEventListener("click", async () => {
    if (!channels.length) return;
    setMsg("ch-msg", "Actualizando estadísticas de canales...");
    const res = await sendMsg({ type: "REFRESH_CHANNELS" });
    if (res.ok && res.data) {
      channels = res.data.channels || [];
      activeChannelId = res.data.activeChannelId || "all";
      renderAll();
      setMsg("ch-msg", `${channels.length} canal(es) actualizados.`, "ok");
    } else {
      setMsg("ch-msg", res.error || "Error actualizando canales.", "err");
    }
  });

  document.getElementById("dash-channel-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById("dch-save-btn");
    saveBtn.disabled = true;
    setMsg("ch-msg", "Guardando canal y obteniendo métricas...");
    const res = await sendMsg({
      type: "UPSERT_CHANNEL",
      channel: {
        id: document.getElementById("dch-id").value || undefined,
        name: document.getElementById("dch-name").value.trim(),
        handleOrId: document.getElementById("dch-handle").value.trim(),
        lang: document.getElementById("dch-lang").value,
        defaultFormat: document.getElementById("dch-format").value,
        color: selectedColor
      }
    });
    saveBtn.disabled = false;
    if (!res.ok) {
      setMsg("ch-msg", res.error || "No se pudo guardar el canal.", "err");
      return;
    }
    channels = res.data.channels || [];
    activeChannelId = res.data.activeChannelId || "all";
    closeChannelForm();
    renderAll();
    setMsg("ch-msg", "Canal guardado correctamente.", "ok");
  });

  // ==================== TRACKER ====================
  function openVideoTab(id, isShort, forceWatch = false) {
    const url = isShort && !forceWatch
      ? `https://www.youtube.com/shorts/${id}`
      : `https://www.youtube.com/watch?v=${id}`;
    chrome.tabs.create({ url });
  }

  function getFilteredTracker() {
    const active = getActiveChannel();
    const ignoreCh = document.getElementById("tr-ignore-channel")?.checked;
    const search = (document.getElementById("tr-search")?.value || "").trim().toLowerCase();
    const sortBy = document.getElementById("tr-sort")?.value || "vph";

    let list = [...trackedVideos];
    if (active && !ignoreCh) {
      list = list.filter(
        (v) =>
          v.ownerChannelSlotId === active.id ||
          (active.resolvedChannelId && v.channelId === active.resolvedChannelId)
      );
    }
    if (trackerFormatFilter === "short") list = list.filter((v) => v.isShort);
    if (trackerFormatFilter === "long") list = list.filter((v) => !v.isShort);
    if (search) {
      list = list.filter(
        (v) =>
          (v.title || "").toLowerCase().includes(search) ||
          (v.channelTitle || "").toLowerCase().includes(search)
      );
    }

    if (sortBy === "views") list.sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
    else if (sortBy === "recent") list.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
    else list.sort((a, b) => (b.vphInfo?.vph ?? -1) - (a.vphInfo?.vph ?? -1));

    return list;
  }

  function renderTrackerView() {
    const list = getFilteredTracker();
    const grid = document.getElementById("dash-tracker-list");
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state">No hay videos o Shorts que coincidan con el filtro actual.</div>`;
      return;
    }

    grid.innerHTML = list
      .map((v) => {
        const vph =
          v.vphInfo?.vph != null
            ? `${SEO.formatCompactNumber(v.vphInfo.vph)} VPH (${v.vphInfo.source === "tracked" ? "real" : "est."})`
            : "VPH —";
        const delta =
          v.vphInfo?.deltaViews != null && v.vphInfo.deltaViews > 0
            ? `+${SEO.formatCompactNumber(v.vphInfo.deltaViews)} en ${v.vphInfo.deltaHours}h`
            : "";
        const owner = channels.find(
          (c) =>
            c.id === v.ownerChannelSlotId ||
            (c.resolvedChannelId && v.channelId === c.resolvedChannelId)
        );
        const snaps = Array.isArray(v.snapshots) ? v.snapshots.length : 0;

        return `
          <div class="tr-card">
            <img class="tr-thumb" src="${escapeHtml(v.thumbnail)}" alt="" />
            <div class="tr-info">
              <div class="tr-title-row">
                ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
                <div class="tr-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
              </div>
              <div class="tr-sub">
                ${owner ? `<span class="ch-dot" style="width:7px;height:7px;background:${escapeHtml(owner.color)};"></span>` : ""}
                <span>${escapeHtml(v.channelTitle || "Canal")}</span>
              </div>
              <div class="tr-stats">
                <span>⚡ ${vph}</span>
                <span>${SEO.formatCompactNumber(v.views)} vistas</span>
                ${v.likes != null ? `<span>${SEO.formatCompactNumber(v.likes)} likes</span>` : ""}
                ${delta ? `<span style="color:#4ade80;">${delta}</span>` : ""}
              </div>
              <div class="tr-meta">${snaps} snapshot(s) guardados</div>
              <div class="btn-row" style="margin-top:4px;">
                <button class="btn small" data-tr-curve="${escapeHtml(v.id)}">📈 Curva</button>
                <button class="btn small" data-tr-open="${escapeHtml(v.id)}" data-short="${v.isShort ? "1" : "0"}">Abrir ↗</button>
                ${v.isShort ? `<button class="btn small" data-tr-watch="${escapeHtml(v.id)}">Abrir /watch</button>` : ""}
                <button class="btn danger small" data-tr-del="${escapeHtml(v.id)}">Quitar</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-tr-curve]").forEach((b) =>
      b.addEventListener("click", () => {
        const video = trackedVideos.find((x) => x.id === b.dataset.trCurve);
        if (video && globalThis.YTPulseDashHooks?.showTrackerCurve) {
          globalThis.YTPulseDashHooks.showTrackerCurve(video);
        }
      })
    );
    grid.querySelectorAll("[data-tr-open]").forEach((b) =>
      b.addEventListener("click", () => openVideoTab(b.dataset.trOpen, b.dataset.short === "1"))
    );
    grid.querySelectorAll("[data-tr-watch]").forEach((b) =>
      b.addEventListener("click", () => openVideoTab(b.dataset.trWatch, false, true))
    );
    grid.querySelectorAll("[data-tr-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        await sendMsg({ type: "REMOVE_TRACKED_VIDEO", videoId: b.dataset.trDel });
        await loadTracker();
        renderAll();
      })
    );
  }

  document.getElementById("tr-search").addEventListener("input", renderTrackerView);
  document.getElementById("tr-sort").addEventListener("change", renderTrackerView);
  document.getElementById("tr-ignore-channel").addEventListener("change", renderTrackerView);
  document.querySelectorAll("[data-tr-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      trackerFormatFilter = btn.dataset.trFmt;
      document.querySelectorAll("[data-tr-fmt]").forEach((b) => b.classList.toggle("active", b === btn));
      renderTrackerView();
    });
  });

  document.getElementById("tr-btn-refresh").addEventListener("click", async () => {
    setMsg("tr-msg", "Actualizando snapshots...");
    const res = await sendMsg({ type: "REFRESH_TRACKED_VIDEOS" });
    if (res.ok) {
      trackedVideos = res.data || [];
      renderAll();
      setMsg("tr-msg", `${res.updated || 0} video(s)/Short(s) actualizados.`, "ok");
    } else {
      setMsg(
        "tr-msg",
        res.reason === "no_api_key"
          ? "Configura tu YouTube Data API key en Configuración."
          : res.error || "No se pudo actualizar.",
        "err"
      );
    }
  });

  // ==================== KEYWORDS ====================
  function renderKeywordsView() {
    const active = getActiveChannel();
    const lang = (active?.lang || globalLang || "es").toUpperCase();
    document.getElementById("kw-view-subtitle").textContent = active
      ? `Ámbito activo: ${active.name} (${lang}) · Guardadas por canal`
      : `Ámbito activo: Global (${lang}) · Selecciona un canal en el lateral para listas separadas`;
    document.getElementById("dkw-saved-title").textContent = `Guardadas (${savedKeywords.length})`;

    const wrap = document.getElementById("dkw-saved");
    if (!savedKeywords.length) {
      wrap.innerHTML = `<span class="hint">Sin keywords guardadas todavía.</span>`;
      return;
    }
    wrap.innerHTML = savedKeywords
      .map((kw, i) => `<span class="kw-pill"><span>${escapeHtml(kw)}</span><button data-kw-rm="${i}">×</button></span>`)
      .join("");
    wrap.querySelectorAll("[data-kw-rm]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        savedKeywords.splice(Number(btn.dataset.kwRm), 1);
        await persistSavedKeywords();
      });
    });
  }

  async function persistSavedKeywords() {
    await sendMsg({
      type: "SAVE_SAVED_KEYWORDS",
      channelSlotId: activeChannelId || "all",
      list: savedKeywords
    });
    renderKeywordsView();
    renderOverview();
  }

  async function runKeywordSearch() {
    const q = document.getElementById("dkw-input").value.trim();
    const resEl = document.getElementById("dkw-results");
    if (!q) return;

    const lang = getActiveChannel()?.lang || globalLang || "es";
    setMsg("dkw-meta", "Consultando autocompletado de YouTube...");
    const res = await sendMsg({ type: "FETCH_AUTOCOMPLETE", query: q, lang });
    if (!res.ok) {
      setMsg("dkw-meta", res.error || "Error consultando sugerencias.", "err");
      return;
    }

    lastSuggestions = res.data || [];
    setMsg("dkw-meta", `${lastSuggestions.length} sugerencias (${lang.toUpperCase()}).`, "ok");

    const apiRes = await sendMsg({ type: "API_KEYWORD_CHECK", query: q });
    if (apiRes.ok && apiRes.data?.totalResults != null) {
      setMsg(
        "dkw-meta",
        `${lastSuggestions.length} sugerencias (${lang.toUpperCase()}) · ~${SEO.formatCompactNumber(apiRes.data.totalResults)} resultados (API)`,
        "ok"
      );
    }

    resEl.innerHTML = lastSuggestions.length
      ? lastSuggestions
          .map(
            (s) => `
          <div class="kw-item">
            <span>${escapeHtml(s)}</span>
            <button class="btn small primary" data-kw-add="${escapeHtml(s)}">+ Guardar</button>
          </div>
        `
          )
          .join("")
      : `<div class="empty-state">No hubo sugerencias para esa búsqueda.</div>`;

    resEl.querySelectorAll("[data-kw-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const kw = btn.dataset.kwAdd;
        if (kw && !savedKeywords.includes(kw)) {
          savedKeywords.push(kw);
          await persistSavedKeywords();
        }
      });
    });
  }

  document.getElementById("dkw-btn-search").addEventListener("click", runKeywordSearch);
  document.getElementById("dkw-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runKeywordSearch();
  });
  document.querySelectorAll(".chip-mod").forEach((chip) => {
    chip.addEventListener("click", () => {
      const input = document.getElementById("dkw-input");
      const mod = chip.dataset.mod;
      const cur = input.value.trim();
      input.value = mod.startsWith(" ")
        ? cur ? cur + mod : mod.trim()
        : cur.startsWith(mod.trim()) ? cur : mod + cur;
      runKeywordSearch();
    });
  });
  document.getElementById("kw-btn-copy-sug").addEventListener("click", async () => {
    if (!lastSuggestions.length) return;
    await navigator.clipboard.writeText(lastSuggestions.join(", "));
    setMsg("dkw-meta", "Sugerencias copiadas al portapapeles.", "ok");
  });
  document.getElementById("dkw-btn-copy-saved").addEventListener("click", async () => {
    if (!savedKeywords.length) return;
    await navigator.clipboard.writeText(savedKeywords.join(", "));
    setMsg("dkw-meta", "Keywords guardadas copiadas.", "ok");
  });
  document.getElementById("dkw-btn-send-seo").addEventListener("click", () => {
    if (!savedKeywords.length) return;
    document.getElementById("dseo-kw").value = savedKeywords[0];
    document.getElementById("dseo-tags").value = savedKeywords.join(", ");
    updateSeoLab();
    setView("seo");
  });

  // ==================== SEO LAB ====================
  function renderSeoChecklist() {
    const customList = seoIsShort ? customChecklists.short : customChecklists.long;
    const list = Array.isArray(customList) && customList.length
      ? customList
      : (seoIsShort ? SEO.SHORTS_CHECKLIST : SEO.DEFAULT_CHECKLIST);
    document.getElementById("dseo-cl-title").textContent = seoIsShort
      ? "Checklist pre-publicación (Shorts)"
      : "Checklist pre-publicación (Video largo)";
    const wrap = document.getElementById("dseo-checklist");
    wrap.innerHTML = list
      .map(
        (item) =>
          `<label><input type="checkbox" data-cl="${item.id}" ${seoChecklistState[item.id] ? "checked" : ""} /><span>${escapeHtml(item.label)}</span></label>`
      )
      .join("");
    wrap.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.addEventListener("change", () => {
        seoChecklistState[cb.dataset.cl] = cb.checked;
      });
    });
  }

  function setSeoFormat(isShort) {
    seoIsShort = Boolean(isShort);
    document.getElementById("dseo-fmt-long").classList.toggle("active", !seoIsShort);
    document.getElementById("dseo-fmt-short").classList.toggle("active", seoIsShort);
    document.getElementById("dseo-score-label").textContent = seoIsShort
      ? "Score SEO Short"
      : "Score SEO local";
    renderSeoChecklist();
    updateSeoLab();
  }

  function updateSeoLab() {
    const seo = SEO.evaluateSEO({
      targetKeyword: document.getElementById("dseo-kw").value,
      title: document.getElementById("dseo-title").value,
      description: document.getElementById("dseo-desc").value,
      tags: document.getElementById("dseo-tags").value,
      isShort: seoIsShort
    });

    document.getElementById("dseo-title-count").textContent = seo.meta.titleLength;
    document.getElementById("dseo-desc-count").textContent = seo.meta.descriptionLength;
    document.getElementById("dseo-tags-count").textContent = seo.meta.tagChars;

    const color = scoreColor(seo.score);
    const scoreEl = document.getElementById("dseo-score");
    scoreEl.textContent = `${seo.score}/100`;
    scoreEl.style.color = color;
    const bar = document.getElementById("dseo-bar");
    bar.style.width = `${seo.score}%`;
    bar.style.background = color;

    document.getElementById("dseo-checks").innerHTML = seo.checks
      .map(
        (c) => `
        <div class="check-item">
          <div class="check-left">
            <span class="check-dot ${c.status}"></span>
            <span>${escapeHtml(c.label)}</span>
          </div>
          <span class="check-pts">${c.points}/${c.max}</span>
        </div>
      `
      )
      .join("");
  }

  document.getElementById("dseo-fmt-long").addEventListener("click", () => setSeoFormat(false));
  document.getElementById("dseo-fmt-short").addEventListener("click", () => setSeoFormat(true));
  document.getElementById("dseo-cl-reset").addEventListener("click", () => {
    seoChecklistState = {};
    renderSeoChecklist();
  });
  ["dseo-kw", "dseo-title", "dseo-desc", "dseo-tags"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateSeoLab);
  });

  // ==================== CONFIG & EXPORT ====================
  function updateApiBadge() {
    const badge = document.getElementById("dash-api-badge");
    const oauthCount = channels.filter((c) => c.oauthConnected).length;
    const parts = [];
    if (oauthCount) parts.push(`OAuth (${oauthCount})`);
    if (hasApiKey) parts.push("API v3");
    if (hasGeminiKey) parts.push("IA");
    if (parts.length) {
      badge.textContent = parts.join(" · ");
      badge.classList.add("active");
    } else {
      badge.textContent = "Modo público";
      badge.classList.remove("active");
    }
  }

  async function loadConfig() {
    const [res, metaRes] = await Promise.all([
      sendMsg({ type: "GET_SETTINGS" }),
      sendMsg({ type: "GET_OAUTH_META" })
    ]);
    if (metaRes.ok && metaRes.data?.redirectUri) {
      const redEl = document.getElementById("dcfg-oauth-redirect");
      if (redEl) redEl.value = metaRes.data.redirectUri;
    }
    if (!res.ok || !res.data) return;
    const s = res.data;
    globalLang = s.keywordLang || "es";
    hasApiKey = Boolean(s.apiKey);
    hasGeminiKey = Boolean(s.geminiApiKey);
    oauthClientId = s.oauthClientId || "";
    document.getElementById("dcfg-api-key").value = s.apiKey || "";
    document.getElementById("dcfg-oauth-client-id").value = s.oauthClientId || "";
    document.getElementById("dcfg-oauth-client-secret").value = s.oauthClientSecret || "";
    const gKeyEl = document.getElementById("dcfg-gemini-key");
    if (gKeyEl) gKeyEl.value = s.geminiApiKey || "";
    const gTextEl = document.getElementById("dcfg-gemini-text-model");
    if (gTextEl) gTextEl.value = s.geminiTextModel || "gemini-helium";
    const gImgEl = document.getElementById("dcfg-gemini-image-model");
    if (gImgEl) gImgEl.value = s.geminiImageModel || "gemini-nano-banana-2.1";
    document.getElementById("dcfg-watch").checked = !!s.showWatchPanel;
    document.getElementById("dcfg-feed").checked = !!s.showFeedBadges;
    document.getElementById("dcfg-studio").checked = !!s.showStudioPanel;
    document.getElementById("dcfg-outlier").value = s.outlierThreshold ?? 2.0;
    document.getElementById("dcfg-lang").value = globalLang;
    document.getElementById("dcfg-interval").value = s.refreshIntervalMinutes || 60;
    updateApiBadge();
  }

  async function exportBackupJson() {
    const raw = await chrome.storage.local.get(null);
    const safe = { ...raw };
    delete safe.oauthTokensByChannel;
    if (safe.settings) {
      safe.settings = { ...safe.settings, oauthClientSecret: "", geminiApiKey: "" };
    }
    const blob = new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yt-pulse-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById("dcfg-copy-redirect").addEventListener("click", async () => {
    const val = document.getElementById("dcfg-oauth-redirect").value;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    setMsg("dcfg-msg", "Redirect URI copiada al portapapeles.", "ok");
  });

  function bindSecretControls() {
    document.querySelectorAll("[data-toggle-secret]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.toggleSecret);
        if (!input) return;
        const hidden = input.type === "password";
        input.type = hidden ? "text" : "password";
        btn.textContent = hidden ? "Ocultar" : "Ver";
      });
    });

    document.querySelectorAll("[data-copy-secret]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const input = document.getElementById(btn.dataset.copySecret);
        if (!input || !input.value.trim()) {
          setMsg("dcfg-msg", "El campo está vacío.", "err");
          return;
        }
        try {
          await navigator.clipboard.writeText(input.value.trim());
          setMsg("dcfg-msg", "Copiado al portapapeles.", "ok");
        } catch {
          input.type = "text";
          input.focus();
          input.select();
          setMsg("dcfg-msg", "Campo visible: pulsa Ctrl+C para copiar.");
        }
      });
    });

    document.querySelectorAll("[data-paste-secret]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const input = document.getElementById(btn.dataset.pasteSecret);
        if (!input) return;
        try {
          const text = (await navigator.clipboard.readText()).trim();
          if (!text) {
            setMsg("dcfg-msg", "El portapapeles está vacío.", "err");
            return;
          }
          input.value = text;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          setMsg("dcfg-msg", "Pegado. Pulsa «Guardar configuración».", "ok");
        } catch {
          input.focus();
          input.select();
          setMsg("dcfg-msg", "Pulsa Ctrl+V para pegar.");
        }
      });
    });
  }

  bindSecretControls();

  document.getElementById("btn-dash-export").addEventListener("click", exportBackupJson);
  document.getElementById("dcfg-export").addEventListener("click", exportBackupJson);

  document.getElementById("dcfg-test-key").addEventListener("click", async () => {
    const key = document.getElementById("dcfg-api-key").value.trim();
    setMsg("dcfg-key-status", "Probando...");
    const res = await sendMsg({ type: "TEST_API_KEY", apiKey: key });
    if (res.ok) setMsg("dcfg-key-status", "✓ API Key válida", "ok");
    else setMsg("dcfg-key-status", `✕ ${res.error || "Inválida"}`, "err");
  });

  document.getElementById("dcfg-save").addEventListener("click", async () => {
    const payload = {
      apiKey: document.getElementById("dcfg-api-key").value.trim(),
      geminiApiKey: (document.getElementById("dcfg-gemini-key")?.value || "").trim(),
      geminiTextModel: document.getElementById("dcfg-gemini-text-model")?.value || "gemini-helium",
      geminiImageModel: document.getElementById("dcfg-gemini-image-model")?.value || "gemini-nano-banana-2.1",
      oauthClientId: document.getElementById("dcfg-oauth-client-id").value.trim(),
      oauthClientSecret: document.getElementById("dcfg-oauth-client-secret").value.trim(),
      showWatchPanel: document.getElementById("dcfg-watch").checked,
      showFeedBadges: document.getElementById("dcfg-feed").checked,
      showStudioPanel: document.getElementById("dcfg-studio").checked,
      outlierThreshold: Number(document.getElementById("dcfg-outlier").value) || 2.0,
      keywordLang: document.getElementById("dcfg-lang").value,
      refreshIntervalMinutes: Math.max(15, Number(document.getElementById("dcfg-interval").value) || 60)
    };
    const res = await sendMsg({ type: "SAVE_SETTINGS", payload });
    if (res.ok) {
      globalLang = payload.keywordLang;
      hasApiKey = Boolean(payload.apiKey);
      hasGeminiKey = Boolean(payload.geminiApiKey);
      oauthClientId = payload.oauthClientId;
      updateApiBadge();
      renderKeywordsView();
      globalThis.YTPulseDashHooks?.onStateChange?.();
      setMsg("dcfg-msg", "Configuración guardada.", "ok");
    } else {
      setMsg("dcfg-msg", res.error || "Error guardando.", "err");
    }
  });

  document.getElementById("dcfg-clear").addEventListener("click", async () => {
    if (!confirm("¿Borrar videos/Shorts seguidos, keywords guardadas, analíticas y checklists locales? (Tus canales y sesiones OAuth se conservarán).")) return;
    await chrome.storage.local.remove(["trackedVideos", "savedKeywords", "savedKeywordsByChannel", "studioChecklists", "channelAnalyticsByChannel"]);
    analyticsByChannel = {};
    await loadTracker();
    await loadSavedKeywords();
    renderAll();
    setMsg("dcfg-msg", "Métricas y keywords borradas.", "ok");
  });

  document.getElementById("btn-dash-refresh-all").addEventListener("click", async () => {
    setMsg("dash-global-msg", "Actualizando canales, analytics y tracker...");
    const chRes = await sendMsg({ type: "REFRESH_CHANNELS" });
    if (chRes.ok && chRes.data) {
      channels = chRes.data.channels || [];
      activeChannelId = chRes.data.activeChannelId || "all";
    }
    if (getConnectedChannels().length) {
      const anRes = await sendMsg({ type: "REFRESH_CHANNEL_ANALYTICS", channelId: "all", days: 28 });
      if (anRes.ok && anRes.data) {
        channels = anRes.data.channels || channels;
        analyticsByChannel = anRes.data.analyticsByChannel || analyticsByChannel;
      }
    }
    const trRes = await sendMsg({ type: "REFRESH_TRACKED_VIDEOS" });
    if (trRes.ok) {
      trackedVideos = trRes.data || [];
      setMsg("dash-global-msg", "Todo actualizado.", "ok");
    } else {
      setMsg(
        "dash-global-msg",
        trRes.reason === "no_api_key"
          ? "Canales actualizados (API Key o OAuth requerido para tracker)."
          : "Canales actualizados.",
        "ok"
      );
    }
    renderAll();
  });

  // ==================== LOADERS & SYNC ====================
  async function loadChannels() {
    const res = await sendMsg({ type: "GET_CHANNELS" });
    if (res.ok && res.data) {
      channels = Array.isArray(res.data.channels) ? res.data.channels : [];
      activeChannelId = res.data.activeChannelId || "all";
    }
  }

  async function loadAnalytics() {
    const res = await sendMsg({ type: "GET_ANALYTICS_DATA" });
    if (res.ok && res.data) {
      analyticsByChannel = res.data.analyticsByChannel || {};
    }
  }

  async function loadTracker() {
    const res = await sendMsg({ type: "GET_TRACKED_VIDEOS" });
    trackedVideos = res.ok && Array.isArray(res.data) ? res.data : [];
  }

  async function loadSavedKeywords() {
    const res = await sendMsg({ type: "GET_SAVED_KEYWORDS", channelSlotId: activeChannelId || "all" });
    savedKeywords = res.ok && Array.isArray(res.data) ? res.data : [];
  }

  function renderFeatureHub() {
    const container = document.getElementById("ov-hub-panels");
    if (!container) return;
    const oauthCount = channels.filter((c) => c.oauthConnected).length;
    const catalog = [
      { view: "analytics", cat: "analytics", rec: true, badge: `${oauthCount}/${MAX_CHANNELS} OAuth`, title: "Analytics OAuth", desc: "Vistas, horas vistas, retención, fuentes de tráfico y comparativa multi-canal." },
      { view: "thumb-test", cat: "growth", rec: true, badge: "LOCAL A/B/C", title: "Pre-test Miniaturas", desc: "Compara hasta 3 miniaturas en feed real, zona segura y chequeos canvas antes de Studio." },
      { view: "ai-coach", cat: "ai", rec: true, badge: hasGeminiKey ? "IA ACTIVA" : "OPCIONAL IA", title: "AI Coach e Ideas", desc: "Estratega con los datos reales de tu canal y generador diario de ideas." },
      { view: "outliers", cat: "growth", rec: true, badge: "NICHO", title: "Buscador de Outliers", desc: "Detecta videos y Shorts que superan con creces la media de su canal." },
      { view: "channels", cat: "analytics", rec: false, badge: `${channels.length}/${MAX_CHANNELS}`, title: "Mis canales", desc: "Gestiona hasta 5 canales con idioma, formato, handle y conexión OAuth." },
      { view: "tracker", cat: "analytics", rec: false, badge: `${trackedVideos.length} videos`, title: "Tracker VPH", desc: "Sigue videos largos y Shorts con curvas históricas de crecimiento por hora." },
      { view: "audit", cat: "analytics", rec: false, badge: "0–100 + 7×8", title: "Auditoría y Horario", desc: "Score de salud SEO, mejor hora para publicar, logros y metas mensuales." },
      { view: "schedule", cat: "analytics", rec: true, badge: "PRIME + ENG/ESP", title: "Horarios ENG / ESP", desc: "Tablas globales ENG/ESP y ventanas PRIME de máxima audiencia convertidas a tu zona horaria." },
      { view: "competitors", cat: "growth", rec: false, badge: "RIVALES", title: "Competidores", desc: "Monitorea canales de tu nicho y captura sus videos outlier recientes." },
      { view: "keywords", cat: "growth", rec: false, badge: `${savedKeywords.length} guard.`, title: "Keywords", desc: "Autocompletado de YouTube en vivo y listas segmentadas por canal." },
      { view: "seo", cat: "growth", rec: false, badge: "LARGO / SHORT", title: "Laboratorio SEO", desc: "Evalúa título, descripción, tags y checklist pre-publicación al instante." },
      { view: "ai-studio", cat: "ai", rec: false, badge: hasGeminiKey ? "GEMINI" : "SIN CLAVE", title: "Estudio IA", desc: "Genera títulos, ganchos, guiones y miniaturas con simulador de feed." },
      { view: "productivity", cat: "ai", rec: false, badge: "CSV + TPL", title: "Productividad", desc: "Plantillas de comentarios, checklists editables y exportación CSV." }
    ];

    const items = activeHubCategory === "recommended"
      ? catalog.filter((x) => x.rec)
      : activeHubCategory === "all"
        ? catalog
        : catalog.filter((x) => x.cat === activeHubCategory);

    container.innerHTML = items
      .map((item) => `
        <button type="button" class="feature-panel-card ${item.rec ? "is-recommended" : ""}" data-hub-go="${item.view}">
          <div class="feature-panel-top">
            <span class="feature-badge ${item.rec ? "tag-rec" : ""}">${item.rec ? "RECOMENDADO" : escapeHtml(item.cat.toUpperCase())}</span>
            <span class="feature-meta-pill">${escapeHtml(item.badge)}</span>
          </div>
          <div class="feature-panel-title">${escapeHtml(item.title)}</div>
          <div class="feature-panel-desc">${escapeHtml(item.desc)}</div>
          <span class="feature-panel-cta">Abrir panel →</span>
        </button>
      `)
      .join("");

    container.querySelectorAll("[data-hub-go]").forEach((btn) => {
      btn.addEventListener("click", () => setView(btn.dataset.hubGo));
    });
  }

  document.querySelectorAll("[data-hub-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeHubCategory = btn.dataset.hubCat;
      document.querySelectorAll("[data-hub-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      renderFeatureHub();
    });
  });

  function renderAll() {
    renderSidebar();
    renderOverview();
    renderFeatureHub();
    renderAnalyticsView();
    renderChannelsView();
    renderTrackerView();
    renderKeywordsView();
    globalThis.YTPulseDashHooks?.onStateChange?.();
    globalThis.YTPulseSchedulePanel?.updateStudioLink?.();
  }

  async function loadCustomChecklists() {
    const res = await sendMsg({ type: "GET_PRODUCTIVITY_DATA" });
    if (res.ok && res.data?.customChecklists) {
      customChecklists = res.data.customChecklists;
    }
  }

  globalThis.YTPulseDash = {
    sendMsg,
    escapeHtml,
    setMsg,
    setView,
    SEO,
    formatSigned,
    formatDurationSec,
    getState: () => ({
      channels,
      activeChannelId,
      analyticsByChannel,
      trackedVideos,
      savedKeywords,
      globalLang,
      hasApiKey,
      hasGeminiKey
    }),
    refreshTracker: async () => {
      await loadTracker();
      renderAll();
    },
    reloadChecklists: async () => {
      await loadCustomChecklists();
      renderSeoChecklist();
    },
    loadIntoSeoLab: ({ title = "", description = "", tags = "", keyword = "", isShort = false }) => {
      if (title) document.getElementById("dseo-title").value = title;
      if (description) document.getElementById("dseo-desc").value = description;
      if (tags) document.getElementById("dseo-tags").value = Array.isArray(tags) ? tags.join(", ") : tags;
      if (keyword) document.getElementById("dseo-kw").value = keyword;
      setSeoFormat(Boolean(isShort));
      setView("seo");
    }
  };

  chrome.storage.onChanged.addListener(async (changes) => {
    let changed = false;
    if (changes.settings) {
      await loadConfig();
      changed = true;
    }
    if (changes.channels || changes.activeChannelId) {
      await loadChannels();
      await loadSavedKeywords();
      changed = true;
    }
    if (changes.channelAnalyticsByChannel || changes.oauthTokensByChannel) {
      await loadAnalytics();
      changed = true;
    }
    if (changes.trackedVideos) {
      await loadTracker();
      changed = true;
    }
    if (changes.savedKeywords || changes.savedKeywordsByChannel) {
      await loadSavedKeywords();
      changed = true;
    }
    if (changes.customChecklists) {
      await loadCustomChecklists();
      renderSeoChecklist();
    }
    if (changed) renderAll();
  });

  // ==================== EASTER EGG: PARA TATON ====================
  (() => {
    const trigger = document.getElementById("taton-egg-trigger");
    const modal = document.getElementById("taton-egg-modal");
    const closeBtn = document.getElementById("taton-egg-close");
    if (!trigger || !modal) return;
    let taps = 0;
    let resetTimer = null;
    trigger.addEventListener("click", () => {
      taps += 1;
      clearTimeout(resetTimer);
      if (taps >= 5) {
        taps = 0;
        modal.classList.remove("hidden");
      } else {
        resetTimer = setTimeout(() => { taps = 0; }, 1800);
      }
    });
    closeBtn?.addEventListener("click", () => modal.classList.add("hidden"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") modal.classList.add("hidden");
    });
  })();

  (async function init() {
    renderColorSwatches();
    const h = location.hash.replace(/^#/, "");
    if (VALID_VIEWS.includes(h)) setView(h, false);
    await loadConfig();
    await loadChannels();
    await loadAnalytics();
    await loadTracker();
    await loadSavedKeywords();
    await loadCustomChecklists();
    renderAll();
    const active = getActiveChannel();
    setSeoFormat(active?.defaultFormat === "short");
  })();
})();
