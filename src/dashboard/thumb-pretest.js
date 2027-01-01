(function () {
  "use strict";

  const D = globalThis.YTPulseDash;
  const A = globalThis.YTPulseThumbAnalyzer;
  if (!D || !A) return;
  const { sendMsg, escapeHtml, setMsg, SEO, getState } = D;

  const SLOTS = ["A", "B", "C"];
  let currentId = "";
  let format = "long";
  let showSafeZone = true;
  let simVariantFilter = "all";
  let simLight = false;
  let simMobile = false;
  let shuffleSeed = 0;
  let shuffledOrder = null;
  let competitorsCache = [];
  let savedPretests = [];
  let defaultChecklist = [];
  let checklistState = {};

  const createEmptyVariant = () => ({
    title: "",
    fileName: "",
    width: 0,
    height: 0,
    bytes: 0,
    rmsContrast: 0,
    meanSaturation: 0,
    score: null,
    checks: [],
    liveDataUrl: "",
    previewDataUrl: ""
  });

  let variants = {
    A: createEmptyVariant(),
    B: createEmptyVariant(),
    C: createEmptyVariant()
  };

  function scoreColor(score) {
    if (score == null) return "#94a3b8";
    if (score >= 75) return "#22c55e";
    if (score >= 50) return "#f59e0b";
    return "#ef4444";
  }

  function buildSafeOverlayHtml(fmt) {
    if (!showSafeZone) return "";
    if (fmt === "short") {
      return `
        <div class="tpt-safe-overlay short">
          <div class="tpt-safe-right"><span>👍</span><span>💬</span><span>↪</span><span>⋯</span></div>
          <div class="tpt-safe-bottom">Zona UI Short (canal / título)</div>
        </div>
      `;
    }
    return `
      <div class="tpt-safe-overlay long">
        <div class="tpt-safe-time">12:34</div>
        <div class="tpt-safe-bar"></div>
      </div>
    `;
  }

  function renderSlot(slot) {
    const v = variants[slot];
    const preview = document.getElementById(`tpt-preview-${slot}`);
    const scoreEl = document.getElementById(`tpt-score-${slot}`);
    const checksEl = document.getElementById(`tpt-checks-${slot}`);
    const titleEl = document.getElementById(`tpt-title-${slot}`);
    if (!preview || !scoreEl || !checksEl) return;

    preview.classList.toggle("short", format === "short");
    preview.classList.toggle("long", format !== "short");

    const src = v.liveDataUrl || v.previewDataUrl || "";
    if (src) {
      preview.innerHTML = `<img src="${src}" alt="Variante ${slot}" />${buildSafeOverlayHtml(format)}`;
    } else {
      preview.innerHTML = `<span class="hint">Arrastra una imagen aquí</span>${buildSafeOverlayHtml(format)}`;
    }

    if (document.activeElement !== titleEl && titleEl) {
      titleEl.value = v.title || "";
    }

    if (v.score != null) {
      scoreEl.textContent = `${v.score}/100`;
      scoreEl.style.color = scoreColor(v.score);
    } else {
      scoreEl.textContent = "—";
      scoreEl.style.color = "#94a3b8";
    }

    if (!v.checks || !v.checks.length) {
      checksEl.innerHTML = `<div class="hint" style="margin:0;">Sin imagen cargada.</div>`;
      return;
    }

    checksEl.innerHTML = v.checks
      .map((c) => `
        <div class="tpt-check-row">
          <div class="tpt-check-left">
            <span class="check-dot ${escapeHtml(c.status)}"></span>
            <span>${escapeHtml(c.label)}</span>
          </div>
          <span class="tpt-check-val">${escapeHtml(c.value)}</span>
        </div>
      `)
      .join("");
  }

  function renderAllSlots() {
    for (const s of SLOTS) renderSlot(s);
  }

  function reevaluateAllVariants() {
    for (const s of SLOTS) {
      const v = variants[s];
      if (v.width > 0 && v.height > 0) {
        const res = A.evaluateThumbnailMetrics({
          width: v.width,
          height: v.height,
          bytes: v.bytes,
          rmsContrast: v.rmsContrast,
          meanSaturation: v.meanSaturation,
          format
        });
        v.score = res.score;
        v.checks = res.checks;
      }
    }
    renderAllSlots();
    renderFeedSimulator();
  }

  function analyzeImageDataUrl(dataUrl, file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        // Analysis canvas (<= 240px max side)
        const maxSide = 240;
        const scale = Math.min(1, maxSide / Math.max(width, height, 1));
        const cw = Math.max(1, Math.round(width * scale));
        const ch = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, cw, ch);
        const rgba = ctx.getImageData(0, 0, cw, ch).data;
        const stats = A.computeCanvasVisualStats(rgba);

        // Compact preview JPEG (~320px width) for optional storage
        const pMax = format === "short" ? 240 : 320;
        const pScale = Math.min(1, pMax / Math.max(width, 1));
        const pw = Math.max(1, Math.round(width * pScale));
        const ph = Math.max(1, Math.round(height * pScale));
        const pCanvas = document.createElement("canvas");
        pCanvas.width = pw;
        pCanvas.height = ph;
        pCanvas.getContext("2d").drawImage(img, 0, 0, pw, ph);
        const previewDataUrl = pCanvas.toDataURL("image/jpeg", 0.68);

        const metrics = A.evaluateThumbnailMetrics({
          width,
          height,
          bytes: file.size || 0,
          rmsContrast: stats.rmsContrast,
          meanSaturation: stats.meanSaturation,
          format
        });

        resolve({
          width,
          height,
          bytes: file.size || 0,
          fileName: file.name || "miniatura",
          rmsContrast: stats.rmsContrast,
          meanSaturation: stats.meanSaturation,
          score: metrics.score,
          checks: metrics.checks,
          liveDataUrl: dataUrl,
          previewDataUrl
        });
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen."));
      img.src = dataUrl;
    });
  }

  function handleFileForSlot(slot, file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || "")) {
      setMsg("tpt-msg", "Selecciona un archivo de imagen válido (PNG, JPG, WebP).", "err");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || "");
        const analyzed = await analyzeImageDataUrl(dataUrl, file);
        variants[slot] = {
          ...variants[slot],
          ...analyzed
        };
        renderSlot(slot);
        shuffledOrder = null;
        renderFeedSimulator();
        setMsg("tpt-msg", `Variante ${slot} analizada (${analyzed.score}/100).`, "ok");
      } catch (err) {
        setMsg("tpt-msg", err?.message || "Error analizando imagen.", "err");
      }
    };
    reader.readAsDataURL(file);
  }

  function buildCompetitorCards() {
    const { trackedVideos } = getState();
    const isShort = format === "short";
    const fromComp = competitorsCache.flatMap((c) =>
      (c.recentVideos || [])
        .filter((v) => Boolean(v.isShort) === isShort)
        .slice(0, 3)
        .map((v) => ({
          kind: "ref",
          title: v.title,
          thumb: v.thumbnail,
          channel: c.name,
          views: `${SEO.formatCompactNumber(v.views)} vistas`,
          isShort
        }))
    );
    const fromTracker = (trackedVideos || [])
      .filter((v) => Boolean(v.isShort) === isShort)
      .slice(0, 4)
      .map((v) => ({
        kind: "ref",
        title: v.title,
        thumb: v.thumbnail,
        channel: v.channelTitle || "Referencia",
        views: `${SEO.formatCompactNumber(v.views)} vistas`,
        isShort
      }));
    const pool = [...fromComp, ...fromTracker];
    // Deduplicate by title
    const seen = new Set();
    const unique = pool.filter((item) => {
      if (seen.has(item.title)) return false;
      seen.add(item.title);
      return true;
    });
    if (unique.length >= 3) return unique.slice(0, 5);

    const placeholders = [
      { kind: "ref", title: "Cómo mejorar tu retención en los primeros 30 segundos", thumb: "", channel: "Canal de referencia", views: "42K vistas", isShort },
      { kind: "ref", title: "Los 5 errores que frenan tus vistas en YouTube", thumb: "", channel: "Creador del nicho", views: "18K vistas", isShort },
      { kind: "ref", title: "Probé este método durante 30 días (resultados reales)", thumb: "", channel: "Competidor ejemplo", views: "95K vistas", isShort }
    ];
    return [...unique, ...placeholders].slice(0, 5);
  }

  function renderFeedSimulator() {
    const grid = document.getElementById("tpt-feed-grid");
    if (!grid) return;
    grid.classList.toggle("light-mode", simLight);
    grid.classList.toggle("mobile-mode", simMobile);

    const isShort = format === "short";
    const candidateSlots = simVariantFilter === "all" ? SLOTS : [simVariantFilter];
    const myCards = candidateSlots
      .filter((s) => variants[s].liveDataUrl || variants[s].previewDataUrl || variants[s].title)
      .map((s) => ({
        kind: "mine",
        slot: s,
        title: variants[s].title || `Título de prueba — Variante ${s}`,
        thumb: variants[s].liveDataUrl || variants[s].previewDataUrl || "",
        channel: "Tu canal",
        views: "Vista previa",
        isShort
      }));

    if (!myCards.length) {
      myCards.push({
        kind: "mine",
        slot: simVariantFilter === "all" ? "A" : simVariantFilter,
        title: "Sube una miniatura A, B o C para verla en el feed real",
        thumb: "",
        channel: "Tu canal",
        views: "Vista previa",
        isShort
      });
    }

    const refs = buildCompetitorCards();
    let combined = [...myCards, ...refs.slice(0, Math.max(3, 6 - myCards.length))];

    if (shuffledOrder && shuffledOrder.length === combined.length) {
      combined = shuffledOrder.map((idx) => combined[idx]);
    } else if (shuffleSeed > 0) {
      const indices = combined.map((_, i) => i);
      shuffledOrder = A.shuffleArray(indices);
      combined = shuffledOrder.map((idx) => combined[idx]);
    }

    grid.innerHTML = combined
      .map((item) => {
        const isMine = item.kind === "mine";
        const thumbHtml = item.thumb
          ? `<img class="sim-thumb ${item.isShort ? "short" : ""}" src="${item.thumb}" alt="" />`
          : `<div class="sim-thumb ${item.isShort ? "short" : ""}" style="display:flex;align-items:center;justify-content:center;font-size:11px;color:#94a3b8;padding:8px;text-align:center;">${isMine ? "Tu miniatura" : "Referencia"}</div>`;
        return `
          <div class="sim-video-card ${isMine ? "mine" : ""}">
            <div class="sim-thumb-wrap">
              ${thumbHtml}
              ${isMine ? `<span class="sim-variant-tag">Var. ${item.slot}</span>` : ""}
              ${buildSafeOverlayHtml(item.isShort ? "short" : "long")}
            </div>
            <div class="sim-title">${escapeHtml(item.title)}</div>
            <div class="sim-meta">${escapeHtml(item.channel)} · ${escapeHtml(item.views)}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderChecklist() {
    const wrap = document.getElementById("tpt-checklist");
    if (!wrap) return;
    wrap.innerHTML = defaultChecklist
      .map((item) => `
        <label>
          <input type="checkbox" data-tpt-cl="${escapeHtml(item.id)}" ${checklistState[item.id] ? "checked" : ""} />
          <span>${escapeHtml(item.label)}</span>
        </label>
      `)
      .join("");
    wrap.querySelectorAll("[data-tpt-cl]").forEach((cb) => {
      cb.addEventListener("change", () => {
        checklistState[cb.dataset.tptCl] = cb.checked;
      });
    });
  }

  function renderSavedPretests() {
    const countEl = document.getElementById("tpt-saved-count");
    const listEl = document.getElementById("tpt-saved-list");
    if (!listEl) return;
    if (countEl) countEl.textContent = `${savedPretests.length}/20`;

    if (!savedPretests.length) {
      listEl.innerHTML = `<p class="hint">No hay pre-tests guardados todavía.</p>`;
      return;
    }

    listEl.innerHTML = savedPretests
      .map((p) => {
        const label = p.variants?.A?.title || p.videoId || `Pre-test (${p.format === "short" ? "Short" : "16:9"})`;
        const thumbs = SLOTS
          .map((s) => p.variants?.[s]?.previewDataUrl)
          .filter(Boolean)
          .map((u) => `<img src="${u}" alt="" />`)
          .join("");
        return `
          <div class="tpt-saved-item">
            <div class="row-between">
              <strong style="font-size:12.5px;">${escapeHtml(label)}</strong>
              <div class="btn-row">
                <span class="pill">${p.format === "short" ? "9:16" : "16:9"}</span>
                ${p.winner ? `<span class="pill tpt-winner-pill">Ganador: ${escapeHtml(p.winner)}</span>` : ""}
              </div>
            </div>
            ${thumbs ? `<div class="tpt-saved-thumbs">${thumbs}</div>` : `<div class="hint" style="margin:0;">Solo metadatos/notas</div>`}
            ${p.resultNote ? `<div class="hint" style="margin:0;color:#86efac;">Resultado: ${escapeHtml(p.resultNote)}</div>` : ""}
            <div class="btn-row">
              <button type="button" class="btn small" data-tpt-load="${escapeHtml(p.id)}">Cargar</button>
              <button type="button" class="btn small" data-tpt-studio="${escapeHtml(p.videoId || "")}">Studio ↗</button>
              <button type="button" class="btn danger small" data-tpt-del="${escapeHtml(p.id)}">Borrar</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-tpt-load]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = savedPretests.find((x) => x.id === btn.dataset.tptLoad);
        if (!found) return;
        loadPretestIntoEditor(found);
      });
    });
    listEl.querySelectorAll("[data-tpt-studio]").forEach((btn) => {
      btn.addEventListener("click", () => openYouTubeStudio(btn.dataset.tptStudio));
    });
    listEl.querySelectorAll("[data-tpt-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await sendMsg({ type: "REMOVE_THUMB_PRETEST", id: btn.dataset.tptDel });
        if (res.ok) {
          savedPretests = res.data?.pretests || [];
          renderSavedPretests();
        }
      });
    });
  }

  function loadPretestIntoEditor(p) {
    currentId = p.id || "";
    format = p.format === "short" ? "short" : "long";
    syncFormatToggle();
    document.getElementById("tpt-video-id").value = p.videoId || "";
    document.getElementById("tpt-notes").value = p.notes || "";
    document.getElementById("tpt-winner").value = p.winner || "";
    document.getElementById("tpt-result-note").value = p.resultNote || "";
    document.getElementById("tpt-save-thumbs").checked = Boolean(p.saveThumbs);
    checklistState = { ...(p.checklist || {}) };

    for (const s of SLOTS) {
      const sv = p.variants?.[s] || {};
      variants[s] = {
        ...createEmptyVariant(),
        ...sv,
        liveDataUrl: sv.previewDataUrl || ""
      };
    }
    shuffledOrder = null;
    renderChecklist();
    renderAllSlots();
    renderFeedSimulator();
    setMsg("tpt-msg", "Pre-test cargado.", "ok");
  }

  function resetEditor() {
    currentId = "";
    document.getElementById("tpt-video-id").value = "";
    document.getElementById("tpt-notes").value = "";
    document.getElementById("tpt-winner").value = "";
    document.getElementById("tpt-result-note").value = "";
    checklistState = {};
    variants = { A: createEmptyVariant(), B: createEmptyVariant(), C: createEmptyVariant() };
    shuffledOrder = null;
    renderChecklist();
    renderAllSlots();
    renderFeedSimulator();
    setMsg("tpt-msg", "Nuevo pre-test listo.");
  }

  function syncFormatToggle() {
    document.getElementById("tpt-fmt-long")?.classList.toggle("active", format === "long");
    document.getElementById("tpt-fmt-short")?.classList.toggle("active", format === "short");
  }

  function openYouTubeStudio(rawId) {
    const vid = A.extractYouTubeVideoId(rawId || document.getElementById("tpt-video-id")?.value || "");
    const url = vid
      ? `https://studio.youtube.com/video/${vid}/edit`
      : "https://studio.youtube.com/";
    chrome.tabs.create({ url });
    setMsg(
      "tpt-msg",
      vid
        ? "Abriendo editor en YouTube Studio. Usa la sección «Probar y comparar» para cargar tus finalistas."
        : "Abriendo YouTube Studio. Selecciona tu video y usa «Probar y comparar».",
      "ok"
    );
  }

  // ==================== EVENT BINDINGS ====================
  for (const slot of SLOTS) {
    const input = document.getElementById(`tpt-file-${slot}`);
    input?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleFileForSlot(slot, file);
      input.value = "";
    });

    const dropzone = document.querySelector(`[data-tpt-drop="${slot}"]`);
    if (dropzone) {
      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        const file = e.dataTransfer?.files?.[0];
        if (file) handleFileForSlot(slot, file);
      });
    }

    document.querySelector(`[data-tpt-clear="${slot}"]`)?.addEventListener("click", () => {
      variants[slot] = createEmptyVariant();
      renderSlot(slot);
      shuffledOrder = null;
      renderFeedSimulator();
    });

    document.getElementById(`tpt-title-${slot}`)?.addEventListener("input", (e) => {
      variants[slot].title = e.target.value;
      renderFeedSimulator();
    });
  }

  document.getElementById("tpt-fmt-long")?.addEventListener("click", () => {
    format = "long";
    syncFormatToggle();
    shuffledOrder = null;
    reevaluateAllVariants();
  });
  document.getElementById("tpt-fmt-short")?.addEventListener("click", () => {
    format = "short";
    syncFormatToggle();
    shuffledOrder = null;
    reevaluateAllVariants();
  });

  document.getElementById("tpt-safe-zone")?.addEventListener("change", (e) => {
    showSafeZone = Boolean(e.target.checked);
    renderAllSlots();
    renderFeedSimulator();
  });

  document.getElementById("tpt-sim-variant")?.addEventListener("change", (e) => {
    simVariantFilter = e.target.value;
    shuffledOrder = null;
    renderFeedSimulator();
  });

  document.getElementById("tpt-sim-shuffle")?.addEventListener("click", () => {
    shuffleSeed += 1;
    shuffledOrder = null;
    renderFeedSimulator();
  });

  document.getElementById("tpt-sim-theme")?.addEventListener("click", (e) => {
    simLight = !simLight;
    e.target.textContent = simLight ? "Tema: Claro" : "Tema: Oscuro";
    renderFeedSimulator();
  });

  document.getElementById("tpt-sim-device")?.addEventListener("click", (e) => {
    simMobile = !simMobile;
    e.target.textContent = simMobile ? "Vista: Móvil" : "Vista: Escritorio";
    renderFeedSimulator();
  });

  document.getElementById("tpt-btn-open-studio")?.addEventListener("click", () => openYouTubeStudio());
  document.getElementById("tpt-btn-new")?.addEventListener("click", resetEditor);

  document.getElementById("tpt-btn-save")?.addEventListener("click", async () => {
    const { activeChannelId } = getState();
    const saveThumbs = Boolean(document.getElementById("tpt-save-thumbs").checked);
    const payload = {
      id: currentId || undefined,
      videoId: A.extractYouTubeVideoId(document.getElementById("tpt-video-id").value.trim()) || document.getElementById("tpt-video-id").value.trim(),
      channelSlotId: activeChannelId !== "all" ? activeChannelId : "",
      format,
      winner: document.getElementById("tpt-winner").value,
      resultNote: document.getElementById("tpt-result-note").value.trim(),
      notes: document.getElementById("tpt-notes").value.trim(),
      saveThumbs,
      checklist: { ...checklistState },
      variants: {
        A: { ...variants.A, previewDataUrl: saveThumbs ? variants.A.previewDataUrl : "" },
        B: { ...variants.B, previewDataUrl: saveThumbs ? variants.B.previewDataUrl : "" },
        C: { ...variants.C, previewDataUrl: saveThumbs ? variants.C.previewDataUrl : "" }
      }
    };

    const res = await sendMsg({ type: "UPSERT_THUMB_PRETEST", pretest: payload });
    if (!res.ok) {
      setMsg("tpt-msg", res.error || "No se pudo guardar el pre-test.", "err");
      return;
    }
    currentId = res.data?.pretest?.id || currentId;
    savedPretests = res.data?.pretests || savedPretests;
    renderSavedPretests();
    setMsg("tpt-msg", saveThumbs ? "Pre-test guardado (con vistas previas reducidas)." : "Pre-test guardado (solo metadatos y notas).", "ok");
  });

  // ==================== INIT ====================
  function applyInitialParams() {
    const params = new URLSearchParams(location.search);
    const videoId = params.get("videoId");
    const fmt = params.get("format");
    const title = params.get("title");
    if (videoId) document.getElementById("tpt-video-id").value = videoId;
    if (fmt === "short") {
      format = "short";
      syncFormatToggle();
    }
    if (title) {
      variants.A.title = title;
    }
  }

  async function init() {
    applyInitialParams();
    const [preRes, compRes] = await Promise.all([
      sendMsg({ type: "GET_THUMB_PRETESTS" }),
      sendMsg({ type: "GET_COMPETITORS" })
    ]);
    if (preRes.ok && preRes.data) {
      savedPretests = Array.isArray(preRes.data.pretests) ? preRes.data.pretests : [];
      defaultChecklist = Array.isArray(preRes.data.defaultChecklist) ? preRes.data.defaultChecklist : [];
    }
    if (compRes.ok && compRes.data) {
      competitorsCache = Array.isArray(compRes.data.competitors) ? compRes.data.competitors : [];
    }
    renderChecklist();
    renderAllSlots();
    renderFeedSimulator();
    renderSavedPretests();
  }

  init();
})();
