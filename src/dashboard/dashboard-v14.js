(function () {
  "use strict";

  const D = globalThis.YTPulseDash;
  if (!D) return;
  const { sendMsg, escapeHtml, setMsg, setView, SEO, getState } = D;

  let competitors = [];
  let outlierResults = [];
  let outlierFormat = "all";
  let auditBundle = { auditsByChannel: {}, recentUploadsByChannel: {}, goalsByChannel: {}, achievements: null };
  let aiState = { configured: false, dailyIdeasByChannel: {}, aiCoachHistoryByChannel: {} };
  let lastPackage = null;
  let lastScript = null;
  let currentThumbDataUrl = "";
  let currentThumbIsShort = false;
  let simLight = false;
  let simMobile = false;
  let commentTemplates = [];
  let customChecklists = { long: null, short: null };

  // ==================== CSV HELPER ====================
  function csvCell(val) {
    const s = String(val ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  }

  function downloadText(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(",")];
    for (const r of rows) lines.push(r.map(csvCell).join(","));
    downloadText(filename, "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
  }

  function exportTrackerCsv() {
    const { trackedVideos } = getState();
    const rows = trackedVideos.map((v) => [
      v.id,
      v.title,
      v.channelTitle,
      v.isShort ? "Short" : "Largo",
      v.views ?? "",
      v.likes ?? "",
      v.comments ?? "",
      v.vphInfo?.vph ?? "",
      v.publishedAt ?? "",
      Array.isArray(v.snapshots) ? v.snapshots.length : 0
    ]);
    exportCsv("yt-pulse-tracker.csv", ["ID", "Titulo", "Canal", "Formato", "Vistas", "Likes", "Comentarios", "VPH", "Publicado", "Snapshots"], rows);
  }

  function exportKeywordsCsv() {
    const { savedKeywords, activeChannelId } = getState();
    const rows = savedKeywords.map((kw, i) => [i + 1, kw, activeChannelId || "all"]);
    exportCsv("yt-pulse-keywords.csv", ["#", "Keyword", "Canal"], rows);
  }

  function exportAnalyticsCsv() {
    const { channels, activeChannelId, analyticsByChannel } = getState();
    const scope = activeChannelId && activeChannelId !== "all"
      ? channels.filter((c) => c.id === activeChannelId)
      : channels;
    const rows = [];
    for (const c of scope) {
      const an = analyticsByChannel[c.id];
      if (!an?.summary) continue;
      rows.push([
        c.name,
        an.range?.days ?? 28,
        an.summary.views ?? 0,
        an.summary.estimatedMinutesWatched ? Math.round(an.summary.estimatedMinutesWatched / 60) : 0,
        an.summary.averageViewPercentage != null ? an.summary.averageViewPercentage.toFixed(1) : "",
        an.summary.subscribersNet ?? 0,
        an.summary.likes ?? 0,
        an.summary.comments ?? 0,
        an.summary.shares ?? 0
      ]);
    }
    exportCsv("yt-pulse-analytics.csv", ["Canal", "Dias", "Vistas", "Horas", "Retencion%", "SubsNetos", "Likes", "Comentarios", "Compartidos"], rows);
  }

  function exportCompetitorsCsv() {
    const rows = competitors.map((c) => [
      c.name,
      c.handleOrId,
      c.stats?.subscribers ?? "",
      c.stats?.totalViews ?? "",
      c.stats?.videoCount ?? "",
      c.medianViews ?? "",
      Array.isArray(c.outliers) ? c.outliers.length : 0
    ]);
    exportCsv("yt-pulse-competitors.csv", ["Nombre", "Handle/ID", "Subs", "VistasTotales", "Videos", "MedianaReciente", "Outliers"], rows);
  }

  document.getElementById("btn-tr-export-csv")?.addEventListener("click", exportTrackerCsv);
  document.getElementById("dkw-btn-export-csv")?.addEventListener("click", exportKeywordsCsv);
  document.getElementById("an-btn-export-csv")?.addEventListener("click", exportAnalyticsCsv);
  document.getElementById("comp-btn-csv")?.addEventListener("click", exportCompetitorsCsv);
  document.getElementById("prod-csv-tracker")?.addEventListener("click", () => { exportTrackerCsv(); setMsg("prod-csv-msg", "Tracker exportado a CSV.", "ok"); });
  document.getElementById("prod-csv-keywords")?.addEventListener("click", () => { exportKeywordsCsv(); setMsg("prod-csv-msg", "Keywords exportadas a CSV.", "ok"); });
  document.getElementById("prod-csv-analytics")?.addEventListener("click", () => { exportAnalyticsCsv(); setMsg("prod-csv-msg", "Analytics exportado a CSV.", "ok"); });
  document.getElementById("prod-csv-competitors")?.addEventListener("click", () => { exportCompetitorsCsv(); setMsg("prod-csv-msg", "Competidores exportados a CSV.", "ok"); });

  // ==================== TRACKER VPH HISTORY SVG ====================
  function showTrackerCurve(video) {
    const panel = document.getElementById("tracker-history-panel");
    const titleEl = document.getElementById("tr-hist-title");
    const metaEl = document.getElementById("tr-hist-meta");
    const chartEl = document.getElementById("tr-hist-chart");
    if (!panel || !chartEl) return;

    panel.classList.remove("hidden");
    titleEl.textContent = `Curva histórica: ${video.title}`;
    const snaps = Array.isArray(video.snapshots) ? video.snapshots : [];

    if (snaps.length < 2) {
      metaEl.textContent = `${snaps.length} snapshot(s). Se necesitan al menos 2 mediciones separadas para dibujar la curva.`;
      chartEl.innerHTML = `<p class="hint">Pulsa «Actualizar con API» más adelante o deja activa la auto-actualización.</p>`;
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    const minV = Math.min(...snaps.map((s) => s.views || 0));
    const maxV = Math.max(...snaps.map((s) => s.views || 0));
    const spanV = Math.max(1, maxV - minV);
    const W = 720;
    const H = 190;
    const padX = 44;
    const padY = 20;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    const pts = snaps.map((s, idx) => {
      const x = padX + (idx / (snaps.length - 1)) * innerW;
      const y = padY + innerH - (((s.views || 0) - minV) / spanV) * innerH;
      return { x, y, views: s.views || 0, ts: s.ts };
    });

    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const area = `${padX},${padY + innerH} ${poly} ${padX + innerW},${padY + innerH}`;
    const deltaViews = snaps[snaps.length - 1].views - snaps[0].views;
    const deltaHours = Math.max(0.1, (snaps[snaps.length - 1].ts - snaps[0].ts) / 3600000);
    const avgVph = Math.round(deltaViews / deltaHours);
    metaEl.textContent = `${snaps.length} snapshots · +${SEO.formatCompactNumber(deltaViews)} vistas en ${deltaHours.toFixed(1)} h (~${SEO.formatCompactNumber(avgVph)} VPH medio)`;

    chartEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:190px;display:block;">
        <defs>
          <linearGradient id="ytpCurveGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ff1e2d" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#ff1e2d" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${padY}" x2="${padX + innerW}" y2="${padY}" stroke="rgba(255,255,255,0.08)" />
        <line x1="${padX}" y1="${padY + innerH}" x2="${padX + innerW}" y2="${padY + innerH}" stroke="rgba(255,255,255,0.12)" />
        <text x="${padX - 6}" y="${padY + 4}" text-anchor="end" fill="#8e8e93" font-size="10">${SEO.formatCompactNumber(maxV)}</text>
        <text x="${padX - 6}" y="${padY + innerH}" text-anchor="end" fill="#8e8e93" font-size="10">${SEO.formatCompactNumber(minV)}</text>
        <polygon points="${area}" fill="url(#ytpCurveGrad)" />
        <polyline points="${poly}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round" />
        ${pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="#ff1e2d"><title>${SEO.formatCompactNumber(p.views)} vistas</title></circle>`).join("")}
      </svg>
    `;
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  document.getElementById("tr-hist-close")?.addEventListener("click", () => {
    document.getElementById("tracker-history-panel")?.classList.add("hidden");
  });

  // ==================== COMPETITORS ====================
  async function loadCompetitors() {
    const res = await sendMsg({ type: "GET_COMPETITORS" });
    competitors = res.ok && Array.isArray(res.data?.competitors) ? res.data.competitors : [];
    renderCompetitors();
    renderFeedSimulator();
  }

  function renderCompetitors() {
    const countEl = document.getElementById("comp-kpi-count");
    const outCountEl = document.getElementById("comp-kpi-outliers");
    const medEl = document.getElementById("comp-kpi-med");
    const listEl = document.getElementById("comp-list");
    const outEl = document.getElementById("comp-outliers-list");
    if (!listEl || !outEl) return;

    const allOutliers = competitors
      .flatMap((c) => (c.outliers || []).map((o) => ({ ...o, compName: c.name })))
      .sort((a, b) => (b.outlierRatio || 0) - (a.outlierRatio || 0));
    const maxMed = competitors.reduce((mx, c) => Math.max(mx, Number(c.medianViews || 0)), 0);

    countEl.textContent = `${competitors.length}/15`;
    outCountEl.textContent = String(allOutliers.length);
    medEl.textContent = maxMed > 0 ? SEO.formatCompactNumber(maxMed) : "—";

    if (!competitors.length) {
      listEl.innerHTML = `<div class="card"><p class="hint">Aún no has añadido canales competidores. Pega un @handle, ID UC... o URL arriba.</p></div>`;
    } else {
      listEl.innerHTML = competitors
        .map((c) => `
          <div class="card stack">
            <div class="row-between">
              <strong style="font-size:14px;">${escapeHtml(c.name)}</strong>
              <span class="pill">${escapeHtml(c.videosSource || "public")}</span>
            </div>
            <div class="hint" style="margin:0;">${escapeHtml(c.handleOrId)}</div>
            <div class="tr-stats">
              <span>${c.stats?.subscribers != null ? `${SEO.formatCompactNumber(c.stats.subscribers)} subs` : "Subs N/D"}</span>
              <span>${c.medianViews != null ? `Mediana ${SEO.formatCompactNumber(c.medianViews)}` : "Mediana N/D"}</span>
              <span>${(c.outliers || []).length} outlier(s)</span>
            </div>
            <div class="btn-row">
              <button class="btn small" data-comp-open="${escapeHtml(c.resolvedChannelId || c.handleOrId)}">Abrir canal ↗</button>
              <button class="btn danger small" data-comp-del="${escapeHtml(c.id)}">Quitar</button>
            </div>
          </div>
        `)
        .join("");

      listEl.querySelectorAll("[data-comp-open]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.compOpen;
          const url = val.startsWith("UC")
            ? `https://www.youtube.com/channel/${encodeURIComponent(val)}`
            : `https://www.youtube.com/${encodeURIComponent(val)}`;
          chrome.tabs.create({ url });
        });
      });
      listEl.querySelectorAll("[data-comp-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const res = await sendMsg({ type: "REMOVE_COMPETITOR", competitorId: btn.dataset.compDel });
          if (res.ok) {
            competitors = res.data?.competitors || [];
            renderCompetitors();
          }
        });
      });
    }

    if (!allOutliers.length) {
      outEl.innerHTML = `<p class="hint">Sin outliers ≥1.8× detectados todavía. Añade competidores o pulsa «Actualizar todos».</p>`;
    } else {
      outEl.innerHTML = allOutliers
        .slice(0, 18)
        .map((v) => `
          <div class="tr-card">
            <img class="tr-thumb" src="${escapeHtml(v.thumbnail)}" alt="" />
            <div class="tr-info">
              <div class="tr-title-row">
                <span class="outlier-badge">🔥 ${v.outlierRatio}×</span>
                ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
              </div>
              <div class="tr-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
              <div class="tr-sub">${escapeHtml(v.compName || v.channelTitle || "")}</div>
              <div class="tr-stats">
                <span>${SEO.formatCompactNumber(v.views)} vistas</span>
                ${v.vph != null ? `<span>⚡ ${SEO.formatCompactNumber(v.vph)} VPH</span>` : ""}
              </div>
              <div class="btn-row" style="margin-top:4px;">
                <button class="btn small" data-co-track="${escapeHtml(v.id)}">+ Seguir</button>
                <button class="btn small" data-co-studio="${escapeHtml(v.id)}">Idea IA</button>
              </div>
            </div>
          </div>
        `)
        .join("");

      outEl.querySelectorAll("[data-co-track]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const v = allOutliers.find((x) => x.id === btn.dataset.coTrack);
          if (!v) return;
          await sendMsg({ type: "TRACK_VIDEO", video: v });
          await D.refreshTracker();
          setMsg("comp-msg", `Siguiendo "${v.title}" en Tracker.`, "ok");
        });
      });
      outEl.querySelectorAll("[data-co-studio]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const v = allOutliers.find((x) => x.id === btn.dataset.coStudio);
          if (!v) return;
          document.getElementById("pkg-topic").value = v.title;
          document.getElementById("pkg-format").value = v.isShort ? "short" : "long";
          setView("ai-studio");
        });
      });
    }
  }

  document.getElementById("comp-btn-add")?.addEventListener("click", async () => {
    const handleOrId = document.getElementById("comp-input").value.trim();
    const name = document.getElementById("comp-name-input").value.trim();
    if (!handleOrId) return;
    setMsg("comp-msg", "Analizando competidor y últimos videos...");
    const res = await sendMsg({ type: "ADD_COMPETITOR", handleOrId, name });
    if (!res.ok) {
      setMsg("comp-msg", res.error || "No se pudo añadir.", "err");
      return;
    }
    competitors = res.data?.competitors || [];
    document.getElementById("comp-input").value = "";
    document.getElementById("comp-name-input").value = "";
    renderCompetitors();
    renderFeedSimulator();
    setMsg("comp-msg", `Competidor añadido (${res.data?.competitor?.recentVideos?.length || 0} videos analizados).`, "ok");
  });

  document.getElementById("comp-btn-refresh")?.addEventListener("click", async () => {
    if (!competitors.length) return;
    setMsg("comp-msg", "Actualizando competidores...");
    const res = await sendMsg({ type: "REFRESH_COMPETITORS" });
    if (res.ok) {
      competitors = res.data?.competitors || [];
      renderCompetitors();
      renderFeedSimulator();
      setMsg("comp-msg", `${competitors.length} competidor(es) actualizados.`, "ok");
    } else {
      setMsg("comp-msg", res.error || "Error actualizando.", "err");
    }
  });

  // ==================== NICHE OUTLIERS ====================
  document.querySelectorAll("[data-out-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      outlierFormat = btn.dataset.outFmt;
      document.querySelectorAll("[data-out-fmt]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  async function runOutlierSearch() {
    const query = document.getElementById("out-input").value.trim();
    if (!query) return;
    setMsg("out-msg", "Buscando outliers del nicho...");
    const res = await sendMsg({ type: "SEARCH_NICHE_OUTLIERS", query, formatFilter: outlierFormat, maxResults: 18 });
    if (!res.ok) {
      setMsg("out-msg", res.error || "No se pudo completar la búsqueda.", "err");
      return;
    }
    outlierResults = res.data?.items || [];
    const srcLabel = res.data?.source === "api" ? "API v3 (media del canal)" : "modo público (mediana búsqueda)";
    setMsg("out-msg", `${outlierResults.length} resultado(s) · Fuente: ${srcLabel} · Mediana: ${SEO.formatCompactNumber(res.data?.medianViews || 0)}`, "ok");
    renderOutlierResults();
  }

  function renderOutlierResults() {
    const wrap = document.getElementById("out-results");
    if (!wrap) return;
    if (!outlierResults.length) {
      wrap.innerHTML = `<p class="hint">Sin resultados para ese filtro.</p>`;
      return;
    }
    wrap.innerHTML = outlierResults
      .map((v) => `
        <div class="tr-card">
          <img class="tr-thumb" src="${escapeHtml(v.thumbnail)}" alt="" />
          <div class="tr-info">
            <div class="tr-title-row">
              <span class="outlier-badge">🔥 ${v.outlierScore}×</span>
              ${v.isShort ? `<span class="short-badge">SHORT</span>` : ""}
            </div>
            <div class="tr-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
            <div class="tr-sub">${escapeHtml(v.channelTitle || "Canal")}</div>
            <div class="tr-stats">
              <span>${SEO.formatCompactNumber(v.views)} vistas</span>
              ${v.vph != null ? `<span>⚡ ${SEO.formatCompactNumber(v.vph)} VPH</span>` : ""}
              ${v.outlierVsSubs != null ? `<span>${v.outlierVsSubs}× subs</span>` : ""}
            </div>
            <div class="btn-row" style="margin-top:4px;">
              <button class="btn small" data-out-track="${escapeHtml(v.id)}">+ Seguir</button>
              <button class="btn small" data-out-ai="${escapeHtml(v.id)}">Estudio IA</button>
              <button class="btn small" data-out-open="${escapeHtml(v.id)}" data-short="${v.isShort ? "1" : "0"}">Abrir ↗</button>
            </div>
          </div>
        </div>
      `)
      .join("");

    wrap.querySelectorAll("[data-out-track]").forEach((b) => {
      b.addEventListener("click", async () => {
        const v = outlierResults.find((x) => x.id === b.dataset.outTrack);
        if (!v) return;
        await sendMsg({ type: "TRACK_VIDEO", video: v });
        await D.refreshTracker();
        setMsg("out-msg", `Siguiendo "${v.title}".`, "ok");
      });
    });
    wrap.querySelectorAll("[data-out-ai]").forEach((b) => {
      b.addEventListener("click", () => {
        const v = outlierResults.find((x) => x.id === b.dataset.outAi);
        if (!v) return;
        document.getElementById("pkg-topic").value = v.title;
        document.getElementById("pkg-kw").value = document.getElementById("out-input").value.trim();
        document.getElementById("pkg-format").value = v.isShort ? "short" : "long";
        setView("ai-studio");
      });
    });
    wrap.querySelectorAll("[data-out-open]").forEach((b) => {
      b.addEventListener("click", () => {
        const url = b.dataset.short === "1"
          ? `https://www.youtube.com/shorts/${b.dataset.outOpen}`
          : `https://www.youtube.com/watch?v=${b.dataset.outOpen}`;
        chrome.tabs.create({ url });
      });
    });
  }

  document.getElementById("out-btn-search")?.addEventListener("click", runOutlierSearch);
  document.getElementById("out-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runOutlierSearch();
  });

  // ==================== AUDIT, HEATMAP & ACHIEVEMENTS ====================
  async function loadAuditBundle() {
    const { activeChannelId } = getState();
    const res = await sendMsg({ type: "GET_AUDIT_BUNDLE", channelId: activeChannelId || "all" });
    if (res.ok && res.data) {
      auditBundle = res.data;
      renderAuditView();
    }
  }

  function renderHeatmap(heatmap) {
    const wrap = document.getElementById("audit-heatmap");
    const slotsEl = document.getElementById("audit-top-slots");
    const countEl = document.getElementById("audit-hm-count");
    if (!wrap) return;

    if (!heatmap || !heatmap.totalAnalyzed) {
      countEl.textContent = "";
      slotsEl.innerHTML = "";
      wrap.innerHTML = `<p class="hint">Ejecuta una auditoría para calcular tu mapa de calor día/hora con tus videos recientes.</p>`;
      return;
    }

    countEl.textContent = `${heatmap.totalAnalyzed} video(s) analizados`;
    slotsEl.innerHTML = (heatmap.topSlots || [])
      .map((s) => `<span class="pill">★ ${s.dayLabel} ${s.slotLabel}h (${SEO.formatCompactNumber(s.avgViews)} v med.)</span>`)
      .join("");

    let html = `<div class="heatmap-grid"><div></div>`;
    for (const lbl of heatmap.slotLabels) html += `<div class="heatmap-label">${lbl}</div>`;
    for (let d = 0; d < 7; d++) {
      html += `<div class="heatmap-label" style="text-align:left;">${heatmap.dayLabels[d]}</div>`;
      for (let s = 0; s < 8; s++) {
        const cell = heatmap.grid[d][s];
        const alpha = cell.count > 0 ? Math.max(0.18, cell.score / 100) : 0.04;
        const bg = cell.count > 0 ? `rgba(255, 30, 45, ${alpha.toFixed(2)})` : "rgba(255,255,255,0.03)";
        const title = cell.count > 0
          ? `${heatmap.dayLabels[d]} ${heatmap.slotLabels[s]}h: ${cell.count} video(s), media ${SEO.formatCompactNumber(cell.avgViews)} vistas`
          : `${heatmap.dayLabels[d]} ${heatmap.slotLabels[s]}h: sin datos`;
        html += `<div class="heatmap-cell" style="background:${bg};" title="${escapeHtml(title)}">${cell.count > 0 ? cell.count : ""}</div>`;
      }
    }
    html += `</div>`;
    wrap.innerHTML = html;
  }

  function renderAuditView() {
    const { channels, activeChannelId } = getState();
    const targetId = activeChannelId && activeChannelId !== "all" ? activeChannelId : channels[0]?.id;
    const audit = targetId ? auditBundle.auditsByChannel?.[targetId] : null;
    const ring = document.getElementById("audit-score-ring");
    const pill = document.getElementById("audit-source-pill");
    const summaryEl = document.getElementById("audit-metrics-summary");
    const findEl = document.getElementById("audit-findings");

    if (!audit) {
      ring.textContent = "—";
      ring.style.borderColor = "#475569";
      pill.textContent = "Sin auditar";
      summaryEl.innerHTML = `<p class="hint">Pulsa «Ejecutar auditoría» para analizar títulos, descripciones, tags, frecuencia y mejores horarios.</p>`;
      findEl.innerHTML = "";
      renderHeatmap(null);
    } else {
      const color = audit.score >= 75 ? "#22c55e" : audit.score >= 50 ? "#f59e0b" : "#ef4444";
      ring.textContent = String(audit.score);
      ring.style.borderColor = color;
      ring.style.color = color;
      pill.textContent = `${audit.channelName || "Canal"} · ${audit.source || "rss"}`;
      summaryEl.innerHTML = `
        <div class="tr-stats">
          <span><strong>${audit.analyzedCount}</strong> videos</span>
          <span><strong>${audit.uploadsLast30d}</strong> últimos 30d</span>
          <span>Racha: <strong>${audit.weeklyStreak}</strong> sem.</span>
        </div>
        <div class="tr-stats">
          <span>Títulos OK: <strong>${audit.titleHealthPct}%</strong></span>
          <span>Desc. OK: <strong>${audit.descHealthPct}%</strong></span>
          ${audit.tagsHealthPct != null ? `<span>Tags OK: <strong>${audit.tagsHealthPct}%</strong></span>` : ""}
          ${audit.avgEngagementPct != null ? `<span>Eng.: <strong>${audit.avgEngagementPct}%</strong></span>` : ""}
        </div>
      `;
      findEl.innerHTML = (audit.findings || [])
        .map((f) => `
          <div class="finding-item">
            <span class="finding-dot ${escapeHtml(f.severity)}"></span>
            <div><strong>${escapeHtml(f.title)}</strong><div class="hint" style="margin:2px 0 0;">${escapeHtml(f.detail)}</div></div>
          </div>
        `)
        .join("");
      renderHeatmap(audit.heatmap);
    }

    // Achievements & Goals
    const ach = auditBundle.achievements;
    if (!ach) return;
    document.getElementById("ach-count-pill").textContent = `${ach.unlockedCount}/${ach.totalBadges} desbloqueados`;
    document.getElementById("goal-subs").value = ach.goals.targetSubs;
    document.getElementById("goal-views").value = ach.goals.targetMonthlyViews;
    document.getElementById("goal-uploads").value = ach.goals.targetUploadsPerMonth;

    const bars = [
      { label: "Suscriptores", cur: ach.subs, target: ach.goals.targetSubs },
      { label: "Vistas 28d (OAuth)", cur: ach.monthlyViews, target: ach.goals.targetMonthlyViews },
      { label: "Subidas últimos 30d", cur: ach.uploadsLast30d, target: ach.goals.targetUploadsPerMonth }
    ];
    document.getElementById("goal-progress-bars").innerHTML = bars
      .map((b) => {
        const pct = Math.min(100, Math.round((b.cur / Math.max(1, b.target)) * 100));
        return `
          <div>
            <div class="row-between" style="font-size:12px;margin-bottom:4px;">
              <span>${b.label}</span>
              <span><strong>${SEO.formatCompactNumber(b.cur)}</strong> / ${SEO.formatCompactNumber(b.target)} (${pct}%)</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${pct >= 100 ? "#22c55e" : "#ffffff"};"></div></div>
          </div>
        `;
      })
      .join("");

    document.getElementById("ach-badges-grid").innerHTML = (ach.badges || [])
      .map((b) => `
        <div class="milestone-card ${b.unlocked ? "unlocked" : ""}">
          <div class="milestone-cat">${escapeHtml(b.category)}</div>
          <div class="milestone-label">${b.unlocked ? "🏆 " : "🔒 "}${escapeHtml(b.label)}</div>
        </div>
      `)
      .join("");
  }

  document.getElementById("audit-btn-run")?.addEventListener("click", async () => {
    const { activeChannelId } = getState();
    setMsg("audit-msg", "Analizando subidas recientes del canal...");
    const res = await sendMsg({ type: "RUN_CHANNEL_AUDIT", channelId: activeChannelId });
    if (!res.ok) {
      setMsg("audit-msg", res.error || "No se pudo ejecutar la auditoría.", "err");
      return;
    }
    auditBundle = {
      auditsByChannel: res.data.auditsByChannel,
      recentUploadsByChannel: res.data.recentUploadsByChannel,
      goalsByChannel: auditBundle.goalsByChannel,
      achievements: res.data.achievements
    };
    renderAuditView();
    setMsg("audit-msg", `Auditoría completada: ${res.data.audit.score}/100 (${res.data.audit.analyzedCount} videos).`, "ok");
  });

  document.getElementById("goal-btn-save")?.addEventListener("click", async () => {
    const { activeChannelId } = getState();
    const goals = {
      targetSubs: Number(document.getElementById("goal-subs").value) || 1000,
      targetMonthlyViews: Number(document.getElementById("goal-views").value) || 10000,
      targetUploadsPerMonth: Number(document.getElementById("goal-uploads").value) || 8
    };
    const res = await sendMsg({ type: "SAVE_CHANNEL_GOALS", channelId: activeChannelId || "all", goals });
    if (res.ok) {
      auditBundle.goalsByChannel = res.data.goalsByChannel;
      auditBundle.achievements = res.data.achievements;
      renderAuditView();
      setMsg("goal-msg", "Metas guardadas.", "ok");
    }
  });

  // ==================== AI COACH & DAILY IDEAS ====================
  async function loadAiState() {
    const res = await sendMsg({ type: "GET_AI_STATE" });
    if (res.ok && res.data) {
      aiState = res.data;
      renderAiCoachAndIdeas();
    }
  }

  function renderAiCoachAndIdeas() {
    const { activeChannelId } = getState();
    const key = activeChannelId || "all";
    const statusPill = document.getElementById("ai-status-pill");
    if (statusPill) {
      statusPill.textContent = aiState.configured ? `Gemini activo` : "Sin Gemini Key";
    }

    const box = document.getElementById("coach-messages");
    if (box) {
      const history = aiState.aiCoachHistoryByChannel?.[key]?.messages || [];
      if (!history.length) {
        box.innerHTML = `<div class="taton-chat-welcome"><img src="../../assets/taton-avatar.png" alt="Taton" /><div><strong>¡Miau! Soy Taton, tu asistente IA.</strong><p class="hint" style="margin:3px 0 0;">Pregúntame sobre tu canal: usaré automáticamente tus stats, Analytics OAuth, auditoría y keywords reales.</p></div></div>`;
      } else {
        box.innerHTML = history
          .map((m) => m.role === "user"
            ? `<div class="chat-msg user">${escapeHtml(m.text)}</div>`
            : `<div class="chat-row model"><img class="chat-taton-ico" src="../../assets/taton-avatar.png" alt="Taton" /><div class="chat-msg model">${escapeHtml(m.text)}</div></div>`)
          .join("");
        box.scrollTop = box.scrollHeight;
      }
    }

    const ideasList = document.getElementById("ideas-list");
    if (ideasList) {
      const bundle = aiState.dailyIdeasByChannel?.[key];
      const ideas = bundle?.ideas || [];
      if (!ideas.length) {
        ideasList.innerHTML = `<p class="hint">Pulsa «Generar ideas» para obtener un lote personalizado con tus keywords y outliers de competidores.</p>`;
      } else {
        ideasList.innerHTML = ideas
          .map((idea, idx) => `
            <div class="idea-card">
              <div class="row-between">
                <strong>${escapeHtml(idea.title)}</strong>
                <span class="pill">${idea.format === "short" ? "Short" : "Largo"} · ${escapeHtml(idea.score ?? "—")}/100</span>
              </div>
              <div class="hint" style="margin:0;"><strong>Ángulo:</strong> ${escapeHtml(idea.angle)}</div>
              <div class="hint" style="margin:0;"><strong>Gancho:</strong> ${escapeHtml(idea.hook)}</div>
              <div class="hint" style="margin:0;"><strong>Competencia:</strong> ${escapeHtml(idea.competition)} · ${escapeHtml(idea.reason)}</div>
              <div class="btn-row" style="margin-top:4px;">
                <button class="btn small" data-idea-pkg="${idx}">Paquete SEO</button>
                <button class="btn small" data-idea-scr="${idx}">Crear guion</button>
              </div>
            </div>
          `)
          .join("");

        ideasList.querySelectorAll("[data-idea-pkg]").forEach((b) => {
          b.addEventListener("click", () => {
            const idea = ideas[Number(b.dataset.ideaPkg)];
            if (!idea) return;
            document.getElementById("pkg-topic").value = idea.title;
            document.getElementById("pkg-format").value = idea.format === "short" ? "short" : "long";
            activateAisTab("package");
            setView("ai-studio");
          });
        });
        ideasList.querySelectorAll("[data-idea-scr]").forEach((b) => {
          b.addEventListener("click", () => {
            const idea = ideas[Number(b.dataset.ideaScr)];
            if (!idea) return;
            document.getElementById("scr-title").value = idea.title;
            document.getElementById("scr-format").value = idea.format === "short" ? "short" : "long";
            document.getElementById("scr-duration").value = idea.format === "short" ? "45 seg" : "8 min";
            activateAisTab("script");
            setView("ai-studio");
          });
        });
      }
    }
  }

  async function sendCoachMessage(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const { activeChannelId } = getState();
    const key = activeChannelId || "all";
    setMsg("coach-msg", "Consultando a Taton (Gemini)...");
    globalThis.TatonCompanion?.setThinking?.(true, "Pensando estrategia…");
    document.getElementById("coach-input").value = "";
    const res = await sendMsg({ type: "AI_COACH_CHAT", channelId: key, message: clean });
    globalThis.TatonCompanion?.setThinking?.(false);
    if (!res.ok) {
      setMsg("coach-msg", res.error || "Error en AI Coach.", "err");
      return;
    }
    aiState.aiCoachHistoryByChannel = { ...aiState.aiCoachHistoryByChannel, [key]: res.data.history };
    renderAiCoachAndIdeas();
    setMsg("coach-msg", "Respuesta lista.", "ok");
  }

  document.getElementById("coach-btn-send")?.addEventListener("click", () => sendCoachMessage(document.getElementById("coach-input").value));
  document.getElementById("coach-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendCoachMessage(e.target.value);
  });
  document.querySelectorAll("[data-coach-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => sendCoachMessage(btn.dataset.coachPrompt));
  });
  document.getElementById("coach-btn-clear")?.addEventListener("click", async () => {
    const { activeChannelId } = getState();
    const key = activeChannelId || "all";
    await sendMsg({ type: "AI_COACH_CLEAR", channelId: key });
    delete aiState.aiCoachHistoryByChannel[key];
    renderAiCoachAndIdeas();
    setMsg("coach-msg", "Historial limpiado.", "ok");
  });

  document.getElementById("ideas-btn-gen")?.addEventListener("click", async () => {
    const { activeChannelId } = getState();
    const key = activeChannelId || "all";
    const format = document.getElementById("ideas-format").value;
    setMsg("ideas-msg", "Generando Daily Ideas con Taton...");
    globalThis.TatonCompanion?.setThinking?.(true, "Buscando ideas frescas…");
    const res = await sendMsg({ type: "AI_GENERATE_DAILY_IDEAS", channelId: key, format, count: 6 });
    globalThis.TatonCompanion?.setThinking?.(false);
    if (!res.ok) {
      setMsg("ideas-msg", res.error || "Error generando ideas.", "err");
      return;
    }
    aiState.dailyIdeasByChannel = { ...aiState.dailyIdeasByChannel, [key]: res.data };
    renderAiCoachAndIdeas();
    setMsg("ideas-msg", `${res.data.ideas.length} ideas generadas.`, "ok");
  });

  // ==================== AI STUDIO (SUBTABS) ====================
  function activateAisTab(tabName) {
    document.querySelectorAll("[data-ais-tab]").forEach((b) => b.classList.toggle("active", b.dataset.aisTab === tabName));
    document.querySelectorAll(".ais-panel").forEach((p) => p.classList.toggle("active", p.id === `ais-panel-${tabName}`));
  }

  document.querySelectorAll("[data-ais-tab]").forEach((btn) => {
    btn.addEventListener("click", () => activateAisTab(btn.dataset.aisTab));
  });

  // Package Generator
  document.getElementById("pkg-btn-gen")?.addEventListener("click", async () => {
    const topic = document.getElementById("pkg-topic").value.trim();
    const keyword = document.getElementById("pkg-kw").value.trim();
    const format = document.getElementById("pkg-format").value;
    if (!topic && !keyword) {
      setMsg("pkg-msg", "Escribe un tema o keyword.", "err");
      return;
    }
    setMsg("pkg-msg", "Generando títulos, ganchos, descripción y tags...");
    const res = await sendMsg({ type: "AI_GENERATE_PACKAGE", topic, keyword, format });
    if (!res.ok) {
      setMsg("pkg-msg", res.error || "Error generando paquete.", "err");
      return;
    }
    lastPackage = { ...res.data, keyword, format };
    const wrap = document.getElementById("pkg-results");
    wrap.classList.remove("hidden");
    wrap.innerHTML = `
      <div class="card stack">
        <h2>Títulos sugeridos</h2>
        ${(lastPackage.titles || []).map((t) => `<div class="finding-item" style="justify-content:space-between;"><span>${escapeHtml(t)}</span><button class="btn small" data-copy-txt="${escapeHtml(t)}">Copiar</button></div>`).join("")}
        <h2 style="margin-top:8px;">Ganchos (Hooks)</h2>
        ${(lastPackage.hooks || []).map((h) => `<div class="finding-item" style="justify-content:space-between;"><span>${escapeHtml(h)}</span><button class="btn small" data-copy-txt="${escapeHtml(h)}">Copiar</button></div>`).join("")}
      </div>
      <div class="card stack">
        <div class="row-between"><h2>Descripción SEO</h2><button class="btn small" id="pkg-copy-desc">Copiar</button></div>
        <textarea class="input" rows="6" readonly>${escapeHtml(lastPackage.description || "")}</textarea>
        ${lastPackage.chapters?.length ? `<h2>Capítulos</h2><pre style="margin:0;white-space:pre-wrap;font-size:12px;color:#cbd5e1;">${escapeHtml(lastPackage.chapters.join("\n"))}</pre>` : ""}
        <div class="row-between"><h2>Tags (${(lastPackage.tags || []).length})</h2><button class="btn small" id="pkg-copy-tags">Copiar tags</button></div>
        <div class="kw-pills">${(lastPackage.tags || []).map((t) => `<span class="kw-pill">${escapeHtml(t)}</span>`).join("")}</div>
      </div>
    `;
    wrap.querySelectorAll("[data-copy-txt]").forEach((b) => b.addEventListener("click", () => {
      navigator.clipboard.writeText(b.dataset.copyTxt);
      setMsg("pkg-msg", "Copiado al portapapeles.", "ok");
    }));
    document.getElementById("pkg-copy-desc")?.addEventListener("click", () => {
      navigator.clipboard.writeText(lastPackage.description || "");
      setMsg("pkg-msg", "Descripción copiada.", "ok");
    });
    document.getElementById("pkg-copy-tags")?.addEventListener("click", () => {
      navigator.clipboard.writeText((lastPackage.tags || []).join(", "));
      setMsg("pkg-msg", "Tags copiados.", "ok");
    });
    setMsg("pkg-msg", "Paquete SEO generado.", "ok");
  });

  document.getElementById("pkg-btn-send-seo")?.addEventListener("click", () => {
    if (!lastPackage) {
      setMsg("pkg-msg", "Genera un paquete primero.", "err");
      return;
    }
    const descFull = lastPackage.chapters?.length
      ? `${lastPackage.description}\n\n${lastPackage.chapters.join("\n")}`
      : lastPackage.description;
    D.loadIntoSeoLab({
      title: lastPackage.titles?.[0] || "",
      description: descFull,
      tags: lastPackage.tags || [],
      keyword: lastPackage.keyword || "",
      isShort: lastPackage.format === "short"
    });
  });

  // Script Writer
  function scriptToMarkdown(scr, title) {
    const lines = [`# ${title || "Guion Taton Tube"}`, `Duración estimada: ${scr.estimatedDuration || ""}`, "", "## Gancho", scr.hook || "", "", "## Intro", scr.intro || "", ""];
    for (const sec of scr.sections || []) {
      lines.push(`## ${sec.heading || "Sección"}`);
      lines.push(sec.talkingPoints || "");
      if (sec.visualCue) lines.push(`[Visual: ${sec.visualCue}]`);
      lines.push("");
    }
    lines.push("## CTA / Cierre", scr.cta || "");
    return lines.join("\n");
  }

  document.getElementById("scr-btn-gen")?.addEventListener("click", async () => {
    const title = document.getElementById("scr-title").value.trim();
    if (!title) { setMsg("scr-msg", "Escribe un título o idea.", "err"); return; }
    setMsg("scr-msg", "Escribiendo guion...");
    const res = await sendMsg({
      type: "AI_GENERATE_SCRIPT",
      title,
      keyword: document.getElementById("scr-kw").value.trim(),
      format: document.getElementById("scr-format").value,
      durationTarget: document.getElementById("scr-duration").value.trim(),
      tone: document.getElementById("scr-tone").value.trim()
    });
    if (!res.ok) { setMsg("scr-msg", res.error || "Error escribiendo guion.", "err"); return; }
    lastScript = { ...res.data, title };
    const wrap = document.getElementById("scr-results");
    wrap.classList.remove("hidden");
    wrap.innerHTML = `
      <div class="row-between" style="margin-bottom:10px;">
        <h2>${escapeHtml(title)}</h2>
        <span class="pill">${escapeHtml(lastScript.estimatedDuration || "")}</span>
      </div>
      <div class="script-sec"><strong>Gancho:</strong><p style="margin:4px 0 0;">${escapeHtml(lastScript.hook)}</p></div>
      <div class="script-sec"><strong>Intro:</strong><p style="margin:4px 0 0;">${escapeHtml(lastScript.intro)}</p></div>
      ${(lastScript.sections || []).map((s) => `
        <div class="script-sec">
          <strong>${escapeHtml(s.heading)}</strong>
          <p style="margin:4px 0;">${escapeHtml(s.talkingPoints)}</p>
          ${s.visualCue ? `<div class="hint" style="margin:0;">🎬 ${escapeHtml(s.visualCue)}</div>` : ""}
        </div>
      `).join("")}
      <div class="script-sec"><strong>CTA / Cierre:</strong><p style="margin:4px 0 0;">${escapeHtml(lastScript.cta)}</p></div>
    `;
    setMsg("scr-msg", "Guion listo.", "ok");
  });

  document.getElementById("scr-btn-copy")?.addEventListener("click", () => {
    if (!lastScript) return;
    navigator.clipboard.writeText(scriptToMarkdown(lastScript, lastScript.title));
    setMsg("scr-msg", "Guion copiado en Markdown.", "ok");
  });
  document.getElementById("scr-btn-download")?.addEventListener("click", () => {
    if (!lastScript) return;
    downloadText("guion-yt-pulse.txt", scriptToMarkdown(lastScript, lastScript.title));
  });

  // Thumbnail Generator + Feed Simulator
  function renderFeedSimulator() {
    const grid = document.getElementById("feed-sim-grid");
    if (!grid) return;
    grid.classList.toggle("light-mode", simLight);
    grid.classList.toggle("mobile-mode", simMobile);

    const { trackedVideos } = getState();
    const myTitle = document.getElementById("th-title")?.value.trim() || "Tu próximo video de alto CTR";
    const others = [
      ...trackedVideos.slice(0, 3).map((v) => ({ title: v.title, thumb: v.thumbnail, channel: v.channelTitle, views: `${SEO.formatCompactNumber(v.views)} vistas`, isShort: v.isShort })),
      ...competitors.flatMap((c) => (c.outliers || []).slice(0, 2).map((o) => ({ title: o.title, thumb: o.thumbnail, channel: c.name, views: `${SEO.formatCompactNumber(o.views)} vistas`, isShort: o.isShort })))
    ].slice(0, 3);

    const myCard = `
      <div class="sim-video-card mine">
        ${currentThumbDataUrl
          ? `<img class="sim-thumb ${currentThumbIsShort ? "short" : ""}" src="${currentThumbDataUrl}" alt="Tu miniatura" />`
          : `<div class="sim-thumb ${currentThumbIsShort ? "short" : ""}" style="display:flex;align-items:center;justify-content:center;font-size:11px;color:#94a3b8;">Tu miniatura aquí</div>`}
        <div class="sim-title">${escapeHtml(myTitle)}</div>
        <div class="sim-meta">Tu canal · Vista previa</div>
      </div>
    `;
    const otherCards = others
      .map((o) => `
        <div class="sim-video-card">
          <img class="sim-thumb ${o.isShort ? "short" : ""}" src="${escapeHtml(o.thumb)}" alt="" />
          <div class="sim-title">${escapeHtml(o.title)}</div>
          <div class="sim-meta">${escapeHtml(o.channel)} · ${escapeHtml(o.views)}</div>
        </div>
      `)
      .join("");
    grid.innerHTML = myCard + otherCards;
  }

  document.getElementById("th-title")?.addEventListener("input", renderFeedSimulator);
  document.getElementById("sim-toggle-theme")?.addEventListener("click", (e) => {
    simLight = !simLight;
    e.target.textContent = simLight ? "Tema: Claro" : "Tema: Oscuro";
    renderFeedSimulator();
  });
  document.getElementById("sim-toggle-device")?.addEventListener("click", (e) => {
    simMobile = !simMobile;
    e.target.textContent = simMobile ? "Vista: Móvil" : "Vista: Escritorio";
    renderFeedSimulator();
  });

  document.getElementById("th-file-input")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      currentThumbDataUrl = String(reader.result || "");
      currentThumbIsShort = document.getElementById("th-format").value === "short";
      document.getElementById("th-preview-wrap").innerHTML = `<img src="${currentThumbDataUrl}" alt="Miniatura local" />`;
      renderFeedSimulator();
      setMsg("th-msg", "Imagen local cargada en el simulador.", "ok");
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("th-btn-gen")?.addEventListener("click", async () => {
    const prompt = document.getElementById("th-prompt").value.trim();
    const title = document.getElementById("th-title").value.trim();
    const style = document.getElementById("th-style").value.trim();
    const format = document.getElementById("th-format").value;
    if (!prompt && !title) { setMsg("th-msg", "Describe el concepto visual o el título.", "err"); return; }
    setMsg("th-msg", "Generando miniatura con Nano Banana...");
    const res = await sendMsg({ type: "AI_GENERATE_THUMBNAIL", prompt, title, style, format });
    if (!res.ok) { setMsg("th-msg", res.error || "No se pudo generar la miniatura.", "err"); return; }
    currentThumbDataUrl = res.data.dataUrl;
    currentThumbIsShort = format === "short";
    document.getElementById("th-preview-wrap").innerHTML = `<img src="${currentThumbDataUrl}" alt="Miniatura IA" />`;
    renderFeedSimulator();
    setMsg("th-msg", "Miniatura generada y cargada en el simulador.", "ok");
  });

  document.getElementById("th-btn-download")?.addEventListener("click", () => {
    if (!currentThumbDataUrl) return;
    const a = document.createElement("a");
    a.href = currentThumbDataUrl;
    a.download = `miniatura-yt-pulse-${currentThumbIsShort ? "9x16" : "16x9"}.png`;
    a.click();
  });

  // ==================== PRODUCTIVITY (TEMPLATES & CHECKLISTS) ====================
  async function loadProductivity() {
    const res = await sendMsg({ type: "GET_PRODUCTIVITY_DATA" });
    if (!res.ok || !res.data) return;
    commentTemplates = Array.isArray(res.data.commentTemplates) ? res.data.commentTemplates : [];
    customChecklists = res.data.customChecklists || { long: null, short: null };
    renderTemplates();
    renderChecklistEditors();
  }

  function renderTemplates() {
    const listEl = document.getElementById("tpl-list");
    if (!listEl) return;
    if (!commentTemplates.length) {
      listEl.innerHTML = `<p class="hint">Sin plantillas guardadas.</p>`;
      return;
    }
    listEl.innerHTML = commentTemplates
      .map((t, i) => `
        <div class="template-card">
          <div class="row-between">
            <strong>${escapeHtml(t.title)}</strong>
            <div class="btn-row">
              <button class="btn small" data-tpl-copy="${i}">Copiar</button>
              <button class="btn danger small" data-tpl-del="${i}">Borrar</button>
            </div>
          </div>
          <div class="hint" style="margin:0;white-space:pre-wrap;">${escapeHtml(t.body)}</div>
        </div>
      `)
      .join("");

    listEl.querySelectorAll("[data-tpl-copy]").forEach((b) => {
      b.addEventListener("click", () => {
        const t = commentTemplates[Number(b.dataset.tplCopy)];
        if (t) {
          navigator.clipboard.writeText(t.body);
          setMsg("tpl-msg", `Plantilla "${t.title}" copiada.`, "ok");
        }
      });
    });
    listEl.querySelectorAll("[data-tpl-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        commentTemplates.splice(Number(b.dataset.tplDel), 1);
        await sendMsg({ type: "SAVE_COMMENT_TEMPLATES", templates: commentTemplates });
        renderTemplates();
      });
    });
  }

  function renderChecklistEditors() {
    const longItems = customChecklists.long?.length ? customChecklists.long : SEO.DEFAULT_CHECKLIST;
    const shortItems = customChecklists.short?.length ? customChecklists.short : SEO.SHORTS_CHECKLIST;
    const longEl = document.getElementById("cl-long-text");
    const shortEl = document.getElementById("cl-short-text");
    if (longEl) longEl.value = longItems.map((x) => x.label).join("\n");
    if (shortEl) shortEl.value = shortItems.map((x) => x.label).join("\n");
  }

  document.getElementById("tpl-btn-add")?.addEventListener("click", async () => {
    const title = document.getElementById("tpl-new-title").value.trim();
    const body = document.getElementById("tpl-new-body").value.trim();
    if (!title || !body) { setMsg("tpl-msg", "Completa nombre y texto.", "err"); return; }
    commentTemplates.push({ id: `tpl_${Date.now()}`, title, body });
    await sendMsg({ type: "SAVE_COMMENT_TEMPLATES", templates: commentTemplates });
    document.getElementById("tpl-new-title").value = "";
    document.getElementById("tpl-new-body").value = "";
    renderTemplates();
    setMsg("tpl-msg", "Plantilla añadida.", "ok");
  });

  document.getElementById("tpl-btn-reset")?.addEventListener("click", async () => {
    const res = await sendMsg({ type: "GET_PRODUCTIVITY_DATA" });
    if (res.ok && res.data?.defaultTemplates) {
      commentTemplates = res.data.defaultTemplates;
      await sendMsg({ type: "SAVE_COMMENT_TEMPLATES", templates: commentTemplates });
      renderTemplates();
      setMsg("tpl-msg", "Plantillas restauradas.", "ok");
    }
  });

  document.getElementById("cl-btn-save")?.addEventListener("click", async () => {
    const parseLines = (txt, prefix) =>
      String(txt || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((label, i) => ({ id: `${prefix}_${i + 1}`, label }));

    const next = {
      long: parseLines(document.getElementById("cl-long-text").value, "cl_long"),
      short: parseLines(document.getElementById("cl-short-text").value, "cl_short")
    };
    await sendMsg({ type: "SAVE_CUSTOM_CHECKLISTS", checklists: next });
    customChecklists = next;
    await D.reloadChecklists();
    setMsg("cl-msg", "Checklists guardadas.", "ok");
  });

  document.getElementById("cl-btn-reset")?.addEventListener("click", async () => {
    await sendMsg({ type: "SAVE_CUSTOM_CHECKLISTS", checklists: { long: null, short: null } });
    customChecklists = { long: null, short: null };
    renderChecklistEditors();
    await D.reloadChecklists();
    setMsg("cl-msg", "Checklists restauradas por defecto.", "ok");
  });

  // ==================== TEST GEMINI KEY ====================
  document.getElementById("dcfg-test-gemini")?.addEventListener("click", async () => {
    const apiKey = document.getElementById("dcfg-gemini-key").value.trim();
    const model = document.getElementById("dcfg-gemini-text-model").value;
    setMsg("dcfg-gemini-status", "Probando Gemini API...");
    const res = await sendMsg({ type: "TEST_GEMINI_KEY", apiKey, model });
    if (res.ok) setMsg("dcfg-gemini-status", "✓ Gemini API Key válida", "ok");
    else setMsg("dcfg-gemini-status", `✕ ${res.error || "Inválida"}`, "err");
  });

  // ==================== HOOKS & INIT ====================
  globalThis.YTPulseDashHooks = {
    showTrackerCurve,
    onStateChange: () => {
      loadAuditBundle();
      loadAiState();
      renderFeedSimulator();
    }
  };

  loadCompetitors();
  loadAuditBundle();
  loadAiState();
  loadProductivity();
  renderFeedSimulator();
})();
