(function () {
  "use strict";

  const SEO = globalThis.YTPulseSEO;
  const CHANNEL_COLORS = ["#ff1e2d", "#ffffff", "#22c55e", "#f59e0b", "#a1a1aa"];
  const MAX_CHANNELS = 5;

  let channels = [];
  let activeChannelId = "all";
  let analyticsByChannel = {};
  let trackedCache = [];
  let lastSuggestions = [];
  let savedKeywords = [];
  let selectedFormColor = CHANNEL_COLORS[0];
  let seoIsShort = false;
  let globalLang = "es";
  let hasApiKey = false;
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

  function activateTab(tabName) {
    document.querySelectorAll(".tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabName);
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
  }

  // ==================== TABS ====================
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });

  document.getElementById("btn-open-dashboard").addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/dashboard/dashboard.html") });
  });

  // ==================== CHANNELS (MAX 5) ====================
  function renderColorSwatches() {
    const wrap = document.getElementById("ch-color-swatches");
    wrap.innerHTML = CHANNEL_COLORS.map(
      (c) => `<button type="button" class="swatch ${c === selectedFormColor ? "selected" : ""}" data-color="${c}" style="background:${c};"></button>`
    ).join("");
    wrap.querySelectorAll(".swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedFormColor = btn.dataset.color;
        renderColorSwatches();
      });
    });
  }

  function renderChannelBar() {
    const sel = document.getElementById("active-channel-select");
    const dot = document.getElementById("active-channel-dot");
    const addBtn = document.getElementById("btn-quick-add-ch");

    const options = [`<option value="all">Todos los canales (${channels.length}/${MAX_CHANNELS})</option>`].concat(
      channels.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml((c.lang || "es").toUpperCase())})</option>`
      )
    );
    sel.innerHTML = options.join("");
    sel.value = activeChannelId && (activeChannelId === "all" || channels.some((c) => c.id === activeChannelId))
      ? activeChannelId
      : "all";

    const active = getActiveChannel();
    dot.style.background = active?.color || "#ff1e2d";
    addBtn.disabled = channels.length >= MAX_CHANNELS;
  }

  function renderChannels() {
    renderChannelBar();
    updateApiBadge();

    const countEl = document.getElementById("channels-count-label");
    const openBtn = document.getElementById("btn-open-ch-form");
    const summaryEl = document.getElementById("channels-summary");
    const listEl = document.getElementById("channels-list");

    countEl.textContent = `Mis canales (${channels.length}/${MAX_CHANNELS})`;
    openBtn.disabled = channels.length >= MAX_CHANNELS;
    if (channels.length >= MAX_CHANNELS) {
      openBtn.title = "Límite de 5 canales alcanzado";
    } else {
      openBtn.title = "";
    }

    if (!channels.length) {
      summaryEl.classList.add("hidden");
      const emptyMsg = `Aún no has configurado ningún canal.<br/>Pulsa <b>"+ Añadir"</b> para gestionar hasta 5 canales (videos largos y Shorts).`;
      listEl.innerHTML = `<div class="empty-state">${globalThis.TatonMascot ? globalThis.TatonMascot.createEmptyHtml(emptyMsg, "sleeping") : emptyMsg}</div>`;
      return;
    }

    // Combined summary
    const totalSubs = channels.reduce((acc, c) => acc + (c.stats?.subscribers || 0), 0);
    const hasAnySubs = channels.some((c) => c.stats?.subscribers != null);
    const totalShorts = trackedCache.filter((v) => v.isShort).length;

    summaryEl.classList.remove("hidden");
    document.getElementById("sum-subs").textContent = hasAnySubs ? SEO.formatCompactNumber(totalSubs) : "—";
    document.getElementById("sum-tracked").textContent = String(trackedCache.length);
    document.getElementById("sum-shorts").textContent = String(totalShorts);

    listEl.innerHTML = channels
      .map((ch) => {
        const isActive = ch.id === activeChannelId;
        const subs = ch.stats?.subscribers != null ? SEO.formatCompactNumber(ch.stats.subscribers) : "—";
        const vids = ch.stats?.videoCount != null ? SEO.formatCompactNumber(ch.stats.videoCount) : "—";
        const avg = ch.stats?.avgViews != null ? SEO.formatCompactNumber(ch.stats.avgViews) : "—";
        const srcTag =
          ch.stats?.source === "oauth"
            ? "OAuth"
            : ch.stats?.source === "api"
              ? "API"
              : ch.stats?.source === "public"
                ? "Público"
                : "";
        const anSum = analyticsByChannel[ch.id]?.summary;
        const oauthPill = ch.oauthConnected
          ? ch.oauthNeedsReconnect
            ? `<span class="oauth-pill warn">Reconectar</span>`
            : `<span class="oauth-pill connected">OAuth ✓</span>`
          : "";

        return `
          <div class="channel-card ${isActive ? "is-active" : ""}">
            <div class="ch-card-head">
              <div class="ch-card-title">
                <span class="ch-dot" style="background:${escapeHtml(ch.color || "#ff1e2d")};"></span>
                <div style="min-width:0;">
                  <div class="ch-card-name" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}</div>
                  <div class="ch-card-handle">${escapeHtml(ch.handleOrId)}${srcTag ? ` · ${srcTag}` : ""}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                ${oauthPill}
                <span class="ch-pill">${escapeHtml((ch.lang || "es").toUpperCase())} · ${formatFormatLabel(ch.defaultFormat)}</span>
              </div>
            </div>
            ${
              anSum
                ? `<div class="ch-an-mini">28d: <b>${SEO.formatCompactNumber(anSum.views)}</b> vistas · <b>${anSum.watchHours.toFixed(1)} h</b> · <b>${Number(anSum.averageViewPercentage || 0).toFixed(1)}%</b> ret.</div>`
                : ""
            }
            <div class="ch-stats-row">
              <div>Subs<strong>${subs}</strong></div>
              <div>Videos<strong>${vids}</strong></div>
              <div>Media/vid<strong>${avg}</strong></div>
            </div>
            <div class="ch-actions-row">
              <div class="btn-row">
                <button class="btn small ${isActive ? "active-pill" : "primary"}" data-ch-activate="${escapeHtml(ch.id)}">
                  ${isActive ? "✓ Activo" : "Activar"}
                </button>
                ${
                  ch.oauthConnected && !ch.oauthNeedsReconnect
                    ? `<button class="btn small" data-ch-analytics="${escapeHtml(ch.id)}" title="Abrir Analytics OAuth">Analytics ⤢</button>`
                    : `<button class="btn small" data-ch-oauth="${escapeHtml(ch.id)}" title="Conectar Google OAuth">${ch.oauthNeedsReconnect ? "Reconectar" : "OAuth"}</button>`
                }
              </div>
              <div class="btn-row">
                <button class="btn small" data-ch-studio="${escapeHtml(ch.id)}" title="Abrir YouTube Studio">Studio ↗</button>
                <button class="btn small" data-ch-open="${escapeHtml(ch.id)}" title="Abrir canal">Canal ↗</button>
                <button class="btn small" data-ch-edit="${escapeHtml(ch.id)}" title="Editar">✎</button>
                <button class="btn danger small" data-ch-del="${escapeHtml(ch.id)}" title="Eliminar">✕</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-ch-activate]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.chActivate;
        await setActiveChannel(id === activeChannelId ? "all" : id);
      });
    });

    listEl.querySelectorAll("[data-ch-oauth]").forEach((btn) => {
      btn.addEventListener("click", () => connectOAuthFromPopup(btn.dataset.chOauth));
    });

    listEl.querySelectorAll("[data-ch-analytics]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await setActiveChannel(btn.dataset.chAnalytics);
        chrome.tabs.create({ url: chrome.runtime.getURL("src/dashboard/dashboard.html#analytics") });
      });
    });

    listEl.querySelectorAll("[data-ch-studio]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = channels.find((c) => c.id === btn.dataset.chStudio);
        const url = ch?.resolvedChannelId
          ? `https://studio.youtube.com/channel/${ch.resolvedChannelId}`
          : "https://studio.youtube.com/";
        chrome.tabs.create({ url });
      });
    });

    listEl.querySelectorAll("[data-ch-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = channels.find((c) => c.id === btn.dataset.chOpen);
        if (!ch) return;
        const url = /^UC[a-zA-Z0-9_-]{22}$/.test(ch.handleOrId)
          ? `https://www.youtube.com/channel/${ch.handleOrId}`
          : `https://www.youtube.com/${ch.handleOrId.startsWith("@") ? ch.handleOrId : "@" + ch.handleOrId}`;
        chrome.tabs.create({ url });
      });
    });

    listEl.querySelectorAll("[data-ch-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = channels.find((c) => c.id === btn.dataset.chEdit);
        if (ch) openChannelForm(ch);
      });
    });

    listEl.querySelectorAll("[data-ch-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.chDel;
        const ch = channels.find((c) => c.id === id);
        if (!confirm(`¿Eliminar el canal "${ch?.name || ""}" de Taton Tube?`)) return;
        const res = await sendMsg({ type: "REMOVE_CHANNEL", channelId: id });
        if (res.ok && res.data) {
          channels = res.data.channels;
          activeChannelId = res.data.activeChannelId;
          renderChannels();
          renderTracker(trackedCache);
          await loadSavedKeywords();
        }
      });
    });
  }

  function openChannelForm(existing = null) {
    const form = document.getElementById("channel-form");
    const msgEl = document.getElementById("channels-msg");
    msgEl.textContent = "";

    if (!existing && channels.length >= MAX_CHANNELS) {
      msgEl.className = "hint err";
      msgEl.textContent = "Límite de 5 canales alcanzado.";
      return;
    }

    document.getElementById("ch-form-id").value = existing?.id || "";
    document.getElementById("ch-form-name").value = existing?.name || "";
    document.getElementById("ch-form-handle").value = existing?.handleOrId || "";
    document.getElementById("ch-form-lang").value = existing?.lang || globalLang || "es";
    document.getElementById("ch-form-format").value = existing?.defaultFormat || "mixto";
    selectedFormColor = existing?.color || CHANNEL_COLORS[channels.length % CHANNEL_COLORS.length];
    renderColorSwatches();
    form.classList.remove("hidden");
    document.getElementById("ch-form-name").focus();
  }

  function closeChannelForm() {
    document.getElementById("channel-form").classList.add("hidden");
  }

  async function setActiveChannel(id) {
    activeChannelId = id || "all";
    await sendMsg({ type: "SET_ACTIVE_CHANNEL", channelId: activeChannelId });
    const active = getActiveChannel();
    if (active) {
      setSeoFormat(active.defaultFormat === "short");
    }
    renderChannels();
    renderTracker(trackedCache);
    await loadSavedKeywords();
  }

  async function loadChannels() {
    const res = await sendMsg({ type: "GET_CHANNELS" });
    if (res.ok && res.data) {
      channels = Array.isArray(res.data.channels) ? res.data.channels : [];
      activeChannelId = res.data.activeChannelId || "all";
    }
    renderChannels();
  }

  document.getElementById("active-channel-select").addEventListener("change", (e) => {
    setActiveChannel(e.target.value);
  });

  document.getElementById("btn-quick-add-ch").addEventListener("click", () => {
    activateTab("channels");
    openChannelForm(null);
  });

  async function connectOAuthFromPopup(channelSlotId = null) {
    const msgEl = document.getElementById("channels-msg");
    if (!oauthClientId) {
      activateTab("config");
      const cfgMsg = document.getElementById("cfg-msg");
      cfgMsg.className = "hint err";
      cfgMsg.textContent = "Configura primero tu OAuth 2.0 Client ID.";
      return;
    }
    msgEl.className = "hint";
    msgEl.textContent = "Abriendo Google OAuth...";
    const res = await sendMsg({ type: "CONNECT_CHANNEL_OAUTH", channelId: channelSlotId || undefined });
    if (!res.ok) {
      msgEl.className = "hint err";
      msgEl.textContent = res.error || "No se pudo conectar OAuth.";
      return;
    }
    channels = res.data.channels || channels;
    activeChannelId = res.data.activeChannelId || activeChannelId;
    analyticsByChannel = res.data.analyticsByChannel || analyticsByChannel;
    renderChannels();
    msgEl.className = res.data.analyticsWarning ? "hint err" : "hint ok";
    msgEl.textContent = res.data.analyticsWarning
      ? `Conectado, pero Analytics avisó: ${res.data.analyticsWarning}`
      : `✓ Conectado con OAuth: ${res.data.channel?.name || ""}`;
  }

  async function loadAnalyticsData() {
    const res = await sendMsg({ type: "GET_ANALYTICS_DATA" });
    if (res.ok && res.data) {
      analyticsByChannel = res.data.analyticsByChannel || {};
    }
  }

  document.getElementById("btn-oauth-add-ch").addEventListener("click", () => connectOAuthFromPopup(null));
  document.getElementById("btn-open-ch-form").addEventListener("click", () => openChannelForm(null));
  document.getElementById("btn-cancel-ch-form").addEventListener("click", closeChannelForm);

  document.getElementById("channel-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById("channels-msg");
    const saveBtn = document.getElementById("btn-save-ch-form");
    const payload = {
      id: document.getElementById("ch-form-id").value || undefined,
      name: document.getElementById("ch-form-name").value.trim(),
      handleOrId: document.getElementById("ch-form-handle").value.trim(),
      lang: document.getElementById("ch-form-lang").value,
      defaultFormat: document.getElementById("ch-form-format").value,
      color: selectedFormColor
    };

    saveBtn.disabled = true;
    msgEl.className = "hint";
    msgEl.textContent = "Guardando canal y obteniendo métricas...";
    const res = await sendMsg({ type: "UPSERT_CHANNEL", channel: payload });
    saveBtn.disabled = false;

    if (!res.ok) {
      msgEl.className = "hint err";
      msgEl.textContent = res.error || "No se pudo guardar el canal.";
      return;
    }

    channels = res.data.channels || [];
    activeChannelId = res.data.activeChannelId || "all";
    closeChannelForm();
    msgEl.className = "hint ok";
    const statsSrc = res.data.channel?.stats?.source;
    msgEl.textContent = statsSrc
      ? `Canal guardado (${statsSrc === "api" ? "API v3" : "datos públicos"}).`
      : "Canal guardado. Podrás actualizar métricas luego.";
    renderChannels();
  });

  document.getElementById("btn-refresh-channels").addEventListener("click", async () => {
    const msgEl = document.getElementById("channels-msg");
    if (!channels.length) return;
    msgEl.className = "hint";
    msgEl.textContent = "Actualizando estadísticas de canales...";
    const res = await sendMsg({ type: "REFRESH_CHANNELS" });
    if (res.ok && res.data) {
      channels = res.data.channels || [];
      activeChannelId = res.data.activeChannelId || "all";
      renderChannels();
      msgEl.className = "hint ok";
      msgEl.textContent = `${channels.length} canal(es) actualizados.`;
    } else {
      msgEl.className = "hint err";
      msgEl.textContent = res.error || "Error actualizando canales.";
    }
  });

  // ==================== TRACKER ====================
  function renderTracker(list) {
    trackedCache = Array.isArray(list) ? list : [];
    const container = document.getElementById("tracker-list");
    const filterRow = document.getElementById("tracker-filter-row");
    const filterLabel = document.getElementById("tracker-filter-label");
    const showAllCb = document.getElementById("chk-tracker-show-all");

    const active = getActiveChannel();
    let visible = trackedCache;
    if (active) {
      filterRow.classList.remove("hidden");
      filterLabel.textContent = showAllCb.checked
        ? `Mostrando todos (${trackedCache.length})`
        : `Filtrado por: ${active.name}`;
      if (!showAllCb.checked) {
        visible = trackedCache.filter(
          (v) =>
            v.ownerChannelSlotId === active.id ||
            (active.resolvedChannelId && v.channelId === active.resolvedChannelId)
        );
      }
    } else {
      filterRow.classList.add("hidden");
    }

    if (!visible.length) {
      container.innerHTML = `<div class="empty-state">${
        active && !showAllCb.checked && trackedCache.length
          ? `No hay videos/Shorts asignados a <b>${escapeHtml(active.name)}</b>.<br/>Activa "Mostrar todos" arriba para ver los demás.`
          : `Aún no sigues ningún video o Short.<br/>Abre uno en YouTube y pulsa <b>"+ Seguir"</b> en el panel lateral de Taton Tube.`
      }</div>`;
      return;
    }

    container.innerHTML = visible
      .map((v) => {
        const vph = v.vphInfo?.vph;
        const vphLabel =
          vph != null
            ? `${SEO.formatCompactNumber(vph)} VPH (${v.vphInfo.source === "tracked" ? "real" : "est."})`
            : "VPH —";
        const delta =
          v.vphInfo?.deltaViews != null && v.vphInfo.deltaViews > 0
            ? `+${SEO.formatCompactNumber(v.vphInfo.deltaViews)} en ${v.vphInfo.deltaHours}h`
            : "";
        const ownerCh = channels.find(
          (c) =>
            c.id === v.ownerChannelSlotId ||
            (c.resolvedChannelId && v.channelId === c.resolvedChannelId)
        );

        return `
          <div class="tracked-card">
            <img class="tracked-thumb" src="${escapeHtml(v.thumbnail)}" alt="" />
            <div class="tracked-info">
              <div class="tracked-title-row">
                ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
                <div class="tracked-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
              </div>
              <div class="tracked-sub">
                ${ownerCh ? `<span class="ch-dot" style="width:7px;height:7px;background:${escapeHtml(ownerCh.color)};"></span>` : ""}
                <span>${escapeHtml(v.channelTitle || "Canal")} · ${SEO.formatCompactNumber(v.views)} vistas</span>
              </div>
              <div class="tracked-stats">
                <span>⚡ ${vphLabel}</span>
                ${delta ? `<span style="color:#4ade80;">${delta}</span>` : ""}
              </div>
            </div>
            <div class="tracked-actions">
              <button class="btn small" data-open="${escapeHtml(v.id)}" data-short="${v.isShort ? "1" : "0"}" title="Abrir">↗</button>
              <button class="btn danger small" data-del="${escapeHtml(v.id)}" title="Quitar">✕</button>
            </div>
          </div>
        `;
      })
      .join("");

    container.querySelectorAll("[data-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isShort = btn.dataset.short === "1";
        const url = isShort
          ? `https://www.youtube.com/shorts/${btn.dataset.open}`
          : `https://www.youtube.com/watch?v=${btn.dataset.open}`;
        chrome.tabs.create({ url });
      });
    });

    container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sendMsg({ type: "REMOVE_TRACKED_VIDEO", videoId: btn.dataset.del });
        await loadTracker();
        renderChannels();
      });
    });
  }

  document.getElementById("chk-tracker-show-all").addEventListener("change", () => {
    renderTracker(trackedCache);
  });

  async function loadTracker() {
    const res = await sendMsg({ type: "GET_TRACKED_VIDEOS" });
    renderTracker(res.ok ? res.data : []);
  }

  document.getElementById("btn-refresh-tracker").addEventListener("click", async () => {
    const msgEl = document.getElementById("tracker-msg");
    msgEl.className = "hint";
    msgEl.textContent = "Actualizando snapshots...";
    const res = await sendMsg({ type: "REFRESH_TRACKED_VIDEOS" });
    if (res.ok) {
      msgEl.className = "hint ok";
      msgEl.textContent = `${res.updated || 0} video(s)/Short(s) actualizados.`;
      renderTracker(res.data || []);
      renderChannels();
    } else {
      msgEl.className = "hint err";
      msgEl.textContent =
        res.reason === "no_api_key"
          ? "Configura tu YouTube Data API key en la pestaña Config."
          : res.error || "No se pudo actualizar.";
    }
  });

  // ==================== KEYWORDS (PER CHANNEL) ====================
  function updateKwScopeLabel() {
    const active = getActiveChannel();
    const lang = (active?.lang || globalLang || "es").toUpperCase();
    document.getElementById("kw-scope-label").textContent = active
      ? `Canal: ${active.name} (${lang}) · Guardadas por canal`
      : `Ámbito: Global (${lang})`;
  }

  async function loadSavedKeywords() {
    updateKwScopeLabel();
    const res = await sendMsg({ type: "GET_SAVED_KEYWORDS", channelSlotId: activeChannelId || "all" });
    savedKeywords = res.ok && Array.isArray(res.data) ? res.data : [];
    renderSavedKeywords();
  }

  async function persistSavedKeywords() {
    await sendMsg({
      type: "SAVE_SAVED_KEYWORDS",
      channelSlotId: activeChannelId || "all",
      list: savedKeywords
    });
    renderSavedKeywords();
  }

  function renderSavedKeywords() {
    const el = document.getElementById("kw-saved");
    if (!savedKeywords.length) {
      el.innerHTML = `<span class="hint">Sin keywords guardadas en este canal.</span>`;
      return;
    }
    el.innerHTML = savedKeywords
      .map(
        (kw, idx) =>
          `<span class="kw-pill"><span>${escapeHtml(kw)}</span><button data-rm="${idx}" title="Quitar">×</button></span>`
      )
      .join("");
    el.querySelectorAll("[data-rm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        savedKeywords.splice(Number(btn.dataset.rm), 1);
        persistSavedKeywords();
      });
    });
  }

  async function runKeywordSearch() {
    const input = document.getElementById("kw-input");
    const q = input.value.trim();
    const metaEl = document.getElementById("kw-meta");
    const resEl = document.getElementById("kw-results");
    if (!q) return;

    const active = getActiveChannel();
    const lang = active?.lang || globalLang || "es";

    metaEl.className = "hint";
    metaEl.textContent = "Consultando autocompletado de YouTube...";
    const res = await sendMsg({ type: "FETCH_AUTOCOMPLETE", query: q, lang });
    if (!res.ok) {
      metaEl.className = "hint err";
      metaEl.textContent = res.error || "Error consultando sugerencias.";
      return;
    }

    lastSuggestions = res.data || [];
    metaEl.className = "hint ok";
    metaEl.textContent = `${lastSuggestions.length} sugerencias (${lang.toUpperCase()}).`;

    const apiRes = await sendMsg({ type: "API_KEYWORD_CHECK", query: q });
    if (apiRes.ok && apiRes.data?.totalResults != null) {
      metaEl.textContent += ` · ~${SEO.formatCompactNumber(apiRes.data.totalResults)} resultados (API)`;
    }

    resEl.innerHTML = lastSuggestions.length
      ? lastSuggestions
          .map(
            (s) => `
          <div class="kw-item">
            <span>${escapeHtml(s)}</span>
            <button class="btn small" data-save-kw="${escapeHtml(s)}">+</button>
          </div>
        `
          )
          .join("")
      : `<div class="empty-state">No hubo sugerencias para esa búsqueda.</div>`;

    resEl.querySelectorAll("[data-save-kw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kw = btn.dataset.saveKw;
        if (kw && !savedKeywords.includes(kw)) {
          savedKeywords.push(kw);
          persistSavedKeywords();
        }
      });
    });
  }

  document.getElementById("btn-kw-search").addEventListener("click", runKeywordSearch);
  document.getElementById("kw-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runKeywordSearch();
  });

  document.querySelectorAll(".chip-mod").forEach((chip) => {
    chip.addEventListener("click", () => {
      const input = document.getElementById("kw-input");
      const mod = chip.dataset.mod;
      const cur = input.value.trim();
      if (mod.startsWith(" ")) {
        input.value = cur ? cur + mod : mod.trim();
      } else {
        input.value = cur.startsWith(mod.trim()) ? cur : mod + cur;
      }
      runKeywordSearch();
    });
  });

  document.getElementById("btn-kw-copy-all").addEventListener("click", async () => {
    if (!lastSuggestions.length) return;
    await navigator.clipboard.writeText(lastSuggestions.join(", "));
    const metaEl = document.getElementById("kw-meta");
    metaEl.className = "hint ok";
    metaEl.textContent = "Sugerencias copiadas al portapapeles.";
  });

  document.getElementById("btn-kw-copy-saved").addEventListener("click", async () => {
    if (!savedKeywords.length) return;
    await navigator.clipboard.writeText(savedKeywords.join(", "));
    const metaEl = document.getElementById("kw-meta");
    metaEl.className = "hint ok";
    metaEl.textContent = "Keywords guardadas copiadas.";
  });

  // ==================== SEO ANALYZER ====================
  function setSeoFormat(isShort) {
    seoIsShort = Boolean(isShort);
    document.getElementById("seo-fmt-long").classList.toggle("active", !seoIsShort);
    document.getElementById("seo-fmt-short").classList.toggle("active", seoIsShort);
    document.getElementById("seo-score-label").textContent = seoIsShort
      ? "Score SEO Short"
      : "Score SEO local";
    updatePopupSEO();
  }

  document.getElementById("seo-fmt-long").addEventListener("click", () => setSeoFormat(false));
  document.getElementById("seo-fmt-short").addEventListener("click", () => setSeoFormat(true));

  function updatePopupSEO() {
    const title = document.getElementById("seo-title").value;
    const description = document.getElementById("seo-desc").value;
    const tagsRaw = document.getElementById("seo-tags").value;
    const targetKeyword = document.getElementById("seo-kw").value;

    const seo = SEO.evaluateSEO({
      title,
      description,
      tags: tagsRaw,
      targetKeyword,
      isShort: seoIsShort
    });
    document.getElementById("seo-title-count").textContent = seo.meta.titleLength;
    document.getElementById("seo-desc-count").textContent = seo.meta.descriptionLength;
    document.getElementById("seo-tags-count").textContent = seo.meta.tagChars;

    const scoreEl = document.getElementById("seo-score");
    const barEl = document.getElementById("seo-bar");
    const color = scoreColor(seo.score);
    scoreEl.textContent = `${seo.score}/100`;
    scoreEl.style.color = color;
    barEl.style.width = `${seo.score}%`;
    barEl.style.background = color;

    document.getElementById("seo-checks").innerHTML = seo.checks
      .map(
        (c) =>
          `<div class="check-item"><span class="check-dot ${c.status}"></span><span>${escapeHtml(c.label)}</span></div>`
      )
      .join("");
  }

  ["seo-kw", "seo-title", "seo-desc", "seo-tags"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updatePopupSEO);
  });

  // ==================== CONFIG ====================
  function updateApiBadge() {
    const badge = document.getElementById("api-status-badge");
    const oauthCount = channels.filter((c) => c.oauthConnected).length;
    const parts = [];
    if (oauthCount) parts.push(`OAuth (${oauthCount})`);
    if (hasApiKey) parts.push("API");
    if (document.getElementById("cfg-gemini-key")?.value?.trim()) parts.push("IA");
    if (parts.length) {
      badge.textContent = parts.join(" · ");
      badge.classList.add("active");
    } else {
      badge.textContent = "Modo público";
      badge.classList.remove("active");
    }
  }

  document.getElementById("btn-open-analytics")?.addEventListener("click", () => {
    sendMsg({ type: "OPEN_DASHBOARD", section: "analytics" });
  });
  document.getElementById("btn-open-thumb-test")?.addEventListener("click", () => {
    sendMsg({ type: "OPEN_DASHBOARD", section: "thumb-test" });
  });
  document.getElementById("btn-open-ai")?.addEventListener("click", () => {
    sendMsg({ type: "OPEN_DASHBOARD", section: "ai-coach" });
  });
  document.getElementById("btn-open-outliers")?.addEventListener("click", () => {
    sendMsg({ type: "OPEN_DASHBOARD", section: "outliers" });
  });

  async function loadConfig() {
    const [res, metaRes] = await Promise.all([
      sendMsg({ type: "GET_SETTINGS" }),
      sendMsg({ type: "GET_OAUTH_META" })
    ]);
    if (metaRes.ok && metaRes.data?.redirectUri) {
      document.getElementById("cfg-oauth-redirect").value = metaRes.data.redirectUri;
    }
    if (!res.ok || !res.data) return;
    const s = res.data;
    globalLang = s.keywordLang || "es";
    hasApiKey = Boolean(s.apiKey);
    oauthClientId = s.oauthClientId || "";
    document.getElementById("cfg-api-key").value = s.apiKey || "";
    const gKeyEl = document.getElementById("cfg-gemini-key");
    if (gKeyEl) gKeyEl.value = s.geminiApiKey || "";
    document.getElementById("cfg-oauth-client-id").value = s.oauthClientId || "";
    document.getElementById("cfg-oauth-client-secret").value = s.oauthClientSecret || "";
    document.getElementById("cfg-watch").checked = !!s.showWatchPanel;
    document.getElementById("cfg-feed").checked = !!s.showFeedBadges;
    document.getElementById("cfg-studio").checked = !!s.showStudioPanel;
    document.getElementById("cfg-outlier").value = s.outlierThreshold ?? 2.0;
    document.getElementById("cfg-lang").value = globalLang;
    document.getElementById("cfg-interval").value = s.refreshIntervalMinutes || 60;
    updateApiBadge();
    updateKwScopeLabel();
  }

  document.getElementById("btn-copy-redirect").addEventListener("click", async () => {
    const val = document.getElementById("cfg-oauth-redirect").value;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    const msg = document.getElementById("cfg-msg");
    msg.className = "hint ok";
    msg.textContent = "Redirect URI copiada.";
  });

  function bindSecretControls() {
    const msg = document.getElementById("cfg-msg");
    const showHint = (text, kind = "ok") => {
      msg.className = kind ? `hint ${kind}` : "hint";
      msg.textContent = text;
    };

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
          showHint("El campo está vacío.", "err");
          return;
        }
        try {
          await navigator.clipboard.writeText(input.value.trim());
          showHint("Copiado al portapapeles.");
        } catch {
          input.type = "text";
          input.focus();
          input.select();
          showHint("Campo visible: pulsa Ctrl+C para copiar.", "");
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
            showHint("El portapapeles está vacío.", "err");
            return;
          }
          input.value = text;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          showHint("Pegado. Pulsa «Guardar configuración».");
        } catch {
          input.focus();
          input.select();
          showHint("Pulsa Ctrl+V para pegar.", "");
        }
      });
    });
  }

  bindSecretControls();

  document.getElementById("btn-test-key").addEventListener("click", async () => {
    const key = document.getElementById("cfg-api-key").value.trim();
    const st = document.getElementById("cfg-key-status");
    st.className = "hint";
    st.textContent = "Probando...";
    const res = await sendMsg({ type: "TEST_API_KEY", apiKey: key });
    if (res.ok) {
      st.className = "hint ok";
      st.textContent = "✓ API Key válida";
    } else {
      st.className = "hint err";
      st.textContent = `✕ ${res.error || "Inválida"}`;
    }
  });

  document.getElementById("btn-test-gemini")?.addEventListener("click", async () => {
    const key = (document.getElementById("cfg-gemini-key")?.value || "").trim();
    const st = document.getElementById("cfg-gemini-status");
    st.className = "hint";
    st.textContent = "Probando...";
    const res = await sendMsg({ type: "TEST_GEMINI_KEY", apiKey: key });
    if (res.ok) {
      st.className = "hint ok";
      st.textContent = "✓ Gemini Key válida";
    } else {
      st.className = "hint err";
      st.textContent = `✕ ${res.error || "Inválida"}`;
    }
  });

  document.getElementById("btn-save-cfg").addEventListener("click", async () => {
    const payload = {
      apiKey: document.getElementById("cfg-api-key").value.trim(),
      geminiApiKey: (document.getElementById("cfg-gemini-key")?.value || "").trim(),
      oauthClientId: document.getElementById("cfg-oauth-client-id").value.trim(),
      oauthClientSecret: document.getElementById("cfg-oauth-client-secret").value.trim(),
      showWatchPanel: document.getElementById("cfg-watch").checked,
      showFeedBadges: document.getElementById("cfg-feed").checked,
      showStudioPanel: document.getElementById("cfg-studio").checked,
      outlierThreshold: Number(document.getElementById("cfg-outlier").value) || 2.0,
      keywordLang: document.getElementById("cfg-lang").value,
      refreshIntervalMinutes: Math.max(15, Number(document.getElementById("cfg-interval").value) || 60)
    };
    const res = await sendMsg({ type: "SAVE_SETTINGS", payload });
    const msg = document.getElementById("cfg-msg");
    if (res.ok) {
      globalLang = payload.keywordLang;
      hasApiKey = Boolean(payload.apiKey);
      oauthClientId = payload.oauthClientId;
      msg.className = "hint ok";
      msg.textContent = "Configuración guardada.";
      updateApiBadge();
      updateKwScopeLabel();
    } else {
      msg.className = "hint err";
      msg.textContent = res.error || "Error guardando.";
    }
  });

  document.getElementById("btn-export-data").addEventListener("click", async () => {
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
  });

  document.getElementById("btn-clear-data").addEventListener("click", async () => {
    if (!confirm("¿Borrar videos/Shorts seguidos, keywords guardadas, analíticas y checklists locales? (Tus canales y sesiones OAuth se conservarán).")) return;
    await chrome.storage.local.remove(["trackedVideos", "savedKeywords", "savedKeywordsByChannel", "studioChecklists", "channelAnalyticsByChannel"]);
    analyticsByChannel = {};
    await loadTracker();
    await loadSavedKeywords();
    renderChannels();
    const msg = document.getElementById("cfg-msg");
    msg.className = "hint ok";
    msg.textContent = "Métricas y keywords borradas.";
  });

  // Init
  (async function init() {
    globalThis.TatonMascot?.hydrateSlots?.(document);
    renderColorSwatches();
    await loadConfig();
    await loadChannels();
    await loadAnalyticsData();
    await loadTracker();
    renderChannels();
    await loadSavedKeywords();
    const active = getActiveChannel();
    if (active?.defaultFormat === "short") {
      setSeoFormat(true);
    } else {
      updatePopupSEO();
    }
  })();
})();
