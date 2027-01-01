/**
 * Taton Tube — BTechBoi Labs
 * Interactive Corner Companion & Panel Perched Mascots
 * Con amor hasta el cielo de tu amigo que te quiere y extraña <3
 */
(function () {
  "use strict";

  const M = globalThis.TatonMascot;
  if (!M) return;

  const STORAGE_KEY = "tatonCornerMinimized";
  const PET_QUOTES = [
    "¡Miau! ¡A romper el CTR hoy!",
    "Purr… tus miniaturas van tomando forma.",
    "Recuerda revisar la zona segura 12:34.",
    "¿Ya viste las ventanas PRIME ENG/ESP?",
    "Un gancho fuerte en 3 seg lo cambia todo.",
    "Aquí cuido tus canales mientras creas."
  ];
  const VIEW_HINTS = {
    overview: "¡Listo para revisar tus canales!",
    analytics: "Mirando tus métricas privadas.",
    "thumb-test": "¡A jugar con miniaturas A/B/C!",
    outliers: "Olfateando videos outlier…",
    schedule: "Zzz… esperando la hora PRIME.",
    "ai-coach": "¡Miau! Pregúntame lo que quieras.",
    "ai-studio": "Cocinando títulos y guiones."
  };

  const widget = document.getElementById("taton-corner-pet");
  const artEl = document.getElementById("taton-pet-art");
  const bubbleEl = document.getElementById("taton-pet-bubble");
  const btnPet = document.getElementById("taton-pet-body");
  const btnMood = document.getElementById("taton-pet-mood");
  const btnMin = document.getElementById("taton-pet-min");
  const btnRestore = document.getElementById("taton-pet-restore");

  let currentPose = "curious";
  let poseCycleIdx = 0;
  const MANUAL_POSES = ["curious", "playing", "sleeping"];
  let happyTimer = null;
  let bubbleTimer = null;
  let idleTimer = null;
  let quoteIdx = 0;

  function renderPose(pose) {
    currentPose = pose;
    if (artEl) artEl.innerHTML = M.getSvg(pose);
    if (widget) widget.dataset.pose = pose;
  }

  function showBubble(text, ms = 2600) {
    if (!bubbleEl || !text) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.add("show");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      bubbleEl.classList.remove("show");
    }, ms);
  }

  function resetIdleNap() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (currentPose !== "sleeping" && widget && !widget.classList.contains("is-minimized")) {
        renderPose("sleeping");
      }
    }, 65000);
  }

  function setMinimized(flag) {
    if (!widget || !btnRestore) return;
    widget.classList.toggle("is-minimized", flag);
    btnRestore.classList.toggle("hidden", !flag);
    try {
      localStorage.setItem(STORAGE_KEY, flag ? "1" : "0");
    } catch (_) {}
  }

  function petTaton() {
    const prevPose = currentPose === "happy" ? "curious" : currentPose;
    renderPose("happy");
    const msg = PET_QUOTES[quoteIdx % PET_QUOTES.length];
    quoteIdx += 1;
    showBubble(msg, 2600);
    clearTimeout(happyTimer);
    happyTimer = setTimeout(() => {
      renderPose(prevPose === "sleeping" ? "curious" : prevPose);
    }, 1700);
    resetIdleNap();
  }

  function onViewChange(viewName) {
    if (!widget || widget.classList.contains("is-minimized")) return;
    clearTimeout(happyTimer);
    if (viewName === "outliers" || viewName === "thumb-test") {
      renderPose("playing");
    } else if (viewName === "schedule" || viewName === "config") {
      renderPose("sleeping");
    } else {
      renderPose("curious");
    }
    if (VIEW_HINTS[viewName]) {
      showBubble(VIEW_HINTS[viewName], 2200);
    }
    resetIdleNap();
  }

  function setThinking(active, text) {
    if (!widget || widget.classList.contains("is-minimized")) return;
    if (active) {
      renderPose("playing");
      if (text) showBubble(text, 3000);
    } else {
      renderPose("curious");
    }
  }

  // Hydrate all static perched slots in dashboard.html
  M.hydrateSlots(document);

  if (widget && artEl) {
    renderPose("curious");
    let savedMin = false;
    try {
      savedMin = localStorage.getItem(STORAGE_KEY) === "1";
    } catch (_) {}
    setMinimized(savedMin);

    btnPet?.addEventListener("click", petTaton);
    btnMood?.addEventListener("click", (e) => {
      e.stopPropagation();
      poseCycleIdx = (poseCycleIdx + 1) % MANUAL_POSES.length;
      const next = MANUAL_POSES[poseCycleIdx];
      renderPose(next);
      showBubble(
        next === "sleeping" ? "Zzz… siesta rápida." : next === "playing" ? "¡Hora de jugar!" : "¡Atento a tus métricas!",
        1800
      );
      resetIdleNap();
    });
    btnMin?.addEventListener("click", (e) => {
      e.stopPropagation();
      setMinimized(true);
    });
    btnRestore?.addEventListener("click", () => {
      setMinimized(false);
      petTaton();
    });
    resetIdleNap();
  }

  globalThis.TatonCompanion = {
    onViewChange,
    setThinking,
    petTaton,
    renderPose
  };
})();
