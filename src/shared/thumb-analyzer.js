/**
 * YT Pulse — Local Thumbnail Visual Analyzer (Pure helpers, no external APIs)
 * Works as a classic script in Dashboard and as a CommonJS module in Node tests.
 */
(function (root) {
  "use strict";

  const MAX_BYTES_YT = 2 * 1024 * 1024; // 2 MB YouTube limit

  function formatBytesMB(bytes) {
    const b = Number(bytes || 0);
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
  }

  function computeCanvasVisualStats(rgbaData) {
    if (!rgbaData || !rgbaData.length) {
      return { rmsContrast: 0, meanSaturation: 0 };
    }
    const pixels = Math.floor(rgbaData.length / 4);
    if (!pixels) {
      return { rmsContrast: 0, meanSaturation: 0 };
    }

    let lumSum = 0;
    let satSum = 0;
    let counted = 0;

    // Sample all pixels (canvas is already downscaled <= 240px)
    const lumArr = new Float32Array(pixels);
    for (let i = 0; i < rgbaData.length; i += 4) {
      const a = rgbaData[i + 3];
      if (a < 16) continue;
      const r = rgbaData[i] / 255;
      const g = rgbaData[i + 1] / 255;
      const b = rgbaData[i + 2] / 255;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) * 100;
      lumArr[counted] = lum;
      lumSum += lum;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? ((maxC - minC) / maxC) * 100 : 0;
      satSum += sat;
      counted += 1;
    }

    if (!counted) {
      return { rmsContrast: 0, meanSaturation: 0 };
    }

    const meanLum = lumSum / counted;
    let sqSum = 0;
    for (let i = 0; i < counted; i++) {
      const d = lumArr[i] - meanLum;
      sqSum += d * d;
    }
    const rmsContrast = Number(Math.sqrt(sqSum / counted).toFixed(1));
    const meanSaturation = Number((satSum / counted).toFixed(1));

    return { rmsContrast, meanSaturation };
  }

  function evaluateThumbnailMetrics({
    width = 0,
    height = 0,
    bytes = 0,
    rmsContrast = 0,
    meanSaturation = 0,
    format = "long"
  } = {}) {
    const isShort = format === "short";
    const checks = [];
    let pts = 0;

    // 1. Resolution (25 pts)
    const minOkW = isShort ? 720 : 1280;
    const minOkH = isShort ? 1280 : 720;
    const minWarnW = isShort ? 480 : 640;
    const minWarnH = isShort ? 854 : 360;
    let resStatus = "bad";
    if (width >= minOkW && height >= minOkH) {
      resStatus = "ok";
      pts += 25;
    } else if (width >= minWarnW && height >= minWarnH) {
      resStatus = "warn";
      pts += 14;
    }
    checks.push({
      id: "resolution",
      label: isShort ? "Resolución (mín. 720×1280)" : "Resolución (mín. 1280×720)",
      value: `${width}×${height}`,
      status: resStatus
    });

    // 2. Aspect ratio (20 pts)
    const targetRatio = isShort ? 9 / 16 : 16 / 9;
    const actualRatio = height > 0 ? width / height : 0;
    const diff = actualRatio > 0 ? Math.abs(actualRatio - targetRatio) : 99;
    let ratioStatus = "bad";
    if (diff <= 0.06) {
      ratioStatus = "ok";
      pts += 20;
    } else if (diff <= 0.16) {
      ratioStatus = "warn";
      pts += 10;
    }
    checks.push({
      id: "aspect_ratio",
      label: isShort ? "Relación de aspecto (9:16)" : "Relación de aspecto (16:9)",
      value: actualRatio > 0 ? `${actualRatio.toFixed(2)}:1` : "—",
      status: ratioStatus
    });

    // 3. File size (< 2 MB) (20 pts)
    let sizeStatus = "bad";
    if (bytes > 0 && bytes <= MAX_BYTES_YT) {
      sizeStatus = "ok";
      pts += 20;
    }
    checks.push({
      id: "file_size",
      label: "Peso (límite YT < 2 MB)",
      value: formatBytesMB(bytes),
      status: sizeStatus
    });

    // 4. Contrast RMS (20 pts)
    let contrastStatus = "bad";
    if (rmsContrast >= 26) {
      contrastStatus = "ok";
      pts += 20;
    } else if (rmsContrast >= 18) {
      contrastStatus = "warn";
      pts += 11;
    }
    checks.push({
      id: "contrast",
      label: "Contraste visual (RMS)",
      value: `${Number(rmsContrast).toFixed(1)}`,
      status: contrastStatus
    });

    // 5. Saturation HSV (15 pts)
    let satStatus = "bad";
    if (meanSaturation >= 20 && meanSaturation <= 78) {
      satStatus = "ok";
      pts += 15;
    } else if (
      (meanSaturation >= 12 && meanSaturation < 20) ||
      (meanSaturation > 78 && meanSaturation <= 88)
    ) {
      satStatus = "warn";
      pts += 8;
    }
    checks.push({
      id: "saturation",
      label: "Saturación media (HSV)",
      value: `${Number(meanSaturation).toFixed(1)}%`,
      status: satStatus
    });

    return {
      score: Math.max(0, Math.min(100, Math.round(pts))),
      checks
    };
  }

  function extractYouTubeVideoId(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /studio\.youtube\.com\/video\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/
    ];
    for (const re of patterns) {
      const m = s.match(re);
      if (m) return m[1];
    }
    return "";
  }

  function shuffleArray(arr) {
    const copy = Array.isArray(arr) ? [...arr] : [];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  const api = {
    MAX_BYTES_YT,
    formatBytesMB,
    computeCanvasVisualStats,
    evaluateThumbnailMetrics,
    extractYouTubeVideoId,
    shuffleArray
  };

  root.YTPulseThumbAnalyzer = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
