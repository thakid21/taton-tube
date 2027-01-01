(function () {
  "use strict";

  const D = globalThis.YTPulseDash;
  const S = globalThis.YTPulseSchedule;
  if (!D || !S) return;
  const { escapeHtml, setView, getState } = D;

  function renderPrimeTable(rows) {
    const tbody = document.getElementById("sch-prime-tbody");
    if (!tbody) return;
    tbody.innerHTML = rows
      .map((row) => {
        const langClass = row.lang === "ESP" ? "esp" : "eng";
        const clocksHtml = row.marketClocks
          .map(
            (c) =>
              `<span class="sch-clock-chip" title="${escapeHtml(c.tz)}"><strong>${escapeHtml(c.code)}</strong> ${escapeHtml(c.text)}</span>`
          )
          .join("");
        return `
          <tr>
            <td>
              <div class="sch-window-cell">
                <div class="sch-badges">
                  <span class="sch-lang-pill ${langClass}">${escapeHtml(row.lang)}</span>
                  <span class="sch-fmt-pill">${escapeHtml(row.format)} · ${escapeHtml(row.formatLabel)}</span>
                </div>
                <div class="sch-note">${escapeHtml(row.coverageNote)}</div>
              </div>
            </td>
            <td class="sch-mono sch-time-strong">${escapeHtml(row.uploadUser.formatted)}</td>
            <td class="sch-mono sch-time-muted">${escapeHtml(row.peakUser.formatted)}</td>
            <td><div class="sch-clocks">${clocksHtml}</div></td>
            <td class="sch-days">${escapeHtml(row.bestDays)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function renderMarketTable(tbodyId, rows) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    tbody.innerHTML = rows
      .map(
        (row) => `
          <tr>
            <td>
              <div class="sch-market-name">${escapeHtml(row.market)}</div>
              <div class="sch-note">${escapeHtml(row.offsetLabel)} · ${escapeHtml(row.note)}</div>
            </td>
            <td class="sch-mono sch-time-muted">${escapeHtml(row.longPeakLocal)}</td>
            <td class="sch-mono sch-time-strong">${escapeHtml(row.longUploadUser.formatted)}</td>
            <td class="sch-mono sch-time-muted">${escapeHtml(row.shortPeakLocal)}</td>
            <td class="sch-mono sch-time-strong">${escapeHtml(row.shortUploadUser.formatted)}</td>
            <td class="sch-days">${escapeHtml(row.bestDays)}</td>
          </tr>
        `
      )
      .join("");
  }

  function renderSources(sources, indexingNote) {
    const grid = document.getElementById("sch-sources-grid");
    if (!grid) return;
    const cards = sources.map(
      (src) => `
        <article class="sch-source-card">
          <div class="sch-source-head">
            <strong>${escapeHtml(src.name)}</strong>
            <span class="pill">${escapeHtml(src.sample)}</span>
          </div>
          <p class="sch-source-desc">${escapeHtml(src.summary)}</p>
          <a class="sch-source-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">
            Ver estudio oficial en ${escapeHtml(src.name)} ↗
          </a>
        </article>
      `
    );

    cards.push(`
      <article class="sch-source-card sch-source-studio">
        <div class="sch-source-head">
          <strong>YouTube Studio · Audiencia</strong>
          <span class="pill">Dato real del canal</span>
        </div>
        <p class="sch-source-desc">
          La gráfica morada de <em>“Cuándo están conectados tus espectadores”</em> no se expone en YouTube Analytics API v2. Úsala para contrastar tu audiencia exacta con los benchmarks globales.
        </p>
        <p class="sch-note" style="margin:0;">${escapeHtml(indexingNote)}</p>
      </article>
    `);

    grid.innerHTML = cards.join("");
  }

  function updateStudioLink() {
    const link = document.getElementById("sch-btn-studio");
    if (!link) return;
    const st = typeof getState === "function" ? getState() : null;
    const channels = Array.isArray(st?.channels) ? st.channels : [];
    const activeId = st?.activeChannelId || "all";

    let targetChannel = null;
    if (activeId !== "all") {
      targetChannel = channels.find((c) => c.slotId === activeId && c.channelId);
    }
    if (!targetChannel) {
      targetChannel = channels.find((c) => c.channelId) || null;
    }

    if (targetChannel?.channelId) {
      link.href = `https://studio.youtube.com/channel/${encodeURIComponent(targetChannel.channelId)}/analytics/tab-audience/period-default`;
      link.title = `Abrir Audiencia de ${targetChannel.name || targetChannel.channelId} en YouTube Studio`;
    } else {
      link.href = "https://studio.youtube.com/";
      link.title = "Abrir YouTube Studio";
    }
  }

  function render() {
    const vm = S.buildScheduleViewModel();
    const tzBadge = document.getElementById("sch-tz-badge");
    if (tzBadge) {
      tzBadge.textContent = `Tu hora: ${vm.userTz} (${vm.userOffsetLabel})`;
    }
    renderPrimeTable(vm.primeRows);
    renderMarketTable("sch-eng-tbody", vm.engRows);
    renderMarketTable("sch-esp-tbody", vm.espRows);
    renderSources(vm.sources, vm.indexingNote);
    updateStudioLink();
  }

  document.getElementById("sch-btn-audit")?.addEventListener("click", () => {
    setView("audit");
  });

  render();

  globalThis.YTPulseSchedulePanel = {
    render,
    updateStudioLink
  };
})();
