(function (globalScope) {
  "use strict";

  const SOURCES = [
    {
      id: "buffer",
      name: "Buffer",
      url: "https://buffer.com/resources/best-time-to-post-on-youtube/",
      sample: "1.8M+ videos de YouTube",
      summary:
        "Largos 16:9: pico 08:00–11:00 hora local del espectador (mejor día: Domingo, seguido de Martes y Lunes). Shorts 9:16: pico 16:00–21:00 (mejor día: Viernes)."
    },
    {
      id: "metricool",
      name: "Metricool",
      url: "https://metricool.com/es/mejor-hora-publicar-youtube/",
      sample: "Estudio global y audiencia hispanohablante",
      summary:
        "Largos 16:9: franja fuerte 10:00–16:00 (fines de semana 17:00–20:00; mejores días Jue, Vie y Dom). Shorts 9:16: franja fuerte 14:00–18:00 (mejores días Vie y Sáb)."
    }
  ];

  const INDEXING_NOTE =
    "Se recomienda publicar o programar 1–2 horas antes del pico para que YouTube indexe el video y prepare la distribución inicial.";

  const GENERAL_MARKETS = {
    eng: [
      {
        id: "us-et",
        market: "EE.UU. Este / Canadá (ET)",
        tz: "America/New_York",
        longPeak: [9, 12],
        longUpload: [8, 10],
        shortPeak: [16, 20],
        shortUpload: [15, 17],
        bestDays: "Dom · Mar · Vie",
        note: "Mayor volumen ENG"
      },
      {
        id: "us-pt",
        market: "EE.UU. Oeste (PT)",
        tz: "America/Los_Angeles",
        longPeak: [9, 12],
        longUpload: [8, 10],
        shortPeak: [16, 20],
        shortUpload: [15, 17],
        bestDays: "Dom · Mar · Vie",
        note: "Costa Oeste EE.UU."
      },
      {
        id: "uk",
        market: "Reino Unido (UK)",
        tz: "Europe/London",
        longPeak: [10, 15],
        longUpload: [9, 11],
        shortPeak: [16, 20],
        shortUpload: [15, 17],
        bestDays: "Dom · Jue · Vie",
        note: "Europa angloparlante"
      },
      {
        id: "au",
        market: "Australia (AEST/AEDT)",
        tz: "Australia/Sydney",
        longPeak: [9, 13],
        longUpload: [8, 10],
        shortPeak: [16, 20],
        shortUpload: [15, 17],
        bestDays: "Dom · Mar · Vie",
        note: "Huso opuesto a América"
      }
    ],
    esp: [
      {
        id: "mx",
        market: "México (CDMX / Centro)",
        tz: "America/Mexico_City",
        longPeak: [10, 15],
        longUpload: [9, 11],
        shortPeak: [14, 19],
        shortUpload: [13, 15],
        bestDays: "Dom · Jue · Vie",
        note: "Mayor audiencia LATAM"
      },
      {
        id: "co-pe",
        market: "Colombia / Perú / Ecuador",
        tz: "America/Bogota",
        longPeak: [10, 15],
        longUpload: [9, 11],
        shortPeak: [14, 19],
        shortUpload: [13, 15],
        bestDays: "Dom · Jue · Vie",
        note: "Región Andina"
      },
      {
        id: "ar-cl",
        market: "Argentina / Uruguay / Chile",
        tz: "America/Argentina/Buenos_Aires",
        longPeak: [11, 16],
        longUpload: [10, 12],
        shortPeak: [15, 20],
        shortUpload: [14, 16],
        bestDays: "Dom · Vie · Sáb",
        note: "Cono Sur"
      },
      {
        id: "es",
        market: "España (Península)",
        tz: "Europe/Madrid",
        longPeak: [14, 19],
        longUpload: [13, 15],
        shortPeak: [16, 21],
        shortUpload: [15, 17],
        bestDays: "Dom · Jue · Vie",
        note: "Alto RPM / Europa"
      },
      {
        id: "us-es",
        market: "EE.UU. Hispano (ET)",
        tz: "America/New_York",
        longPeak: [10, 15],
        longUpload: [9, 11],
        shortPeak: [15, 20],
        shortUpload: [14, 16],
        bestDays: "Dom · Vie · Sáb",
        note: "Alto CPM en español"
      }
    ]
  };

  const PRIME_WINDOWS = [
    {
      id: "prime-eng-long",
      lang: "ENG",
      format: "16:9",
      formatLabel: "Videos Largos",
      label: "PRIME ENG • Videos Largos (16:9)",
      anchorTz: "America/New_York",
      peakRange: [11, 13],
      uploadRange: [10, 11],
      bestDays: "Dom, Mar, Jue",
      markets: [
        { code: "US ET / CA", tz: "America/New_York" },
        { code: "US PT", tz: "America/Los_Angeles" },
        { code: "UK", tz: "Europe/London" }
      ],
      coverageNote:
        "Cruza pico matutino de US PT, mediodía activo de US ET/Canadá y tarde-salida laboral en UK."
    },
    {
      id: "prime-eng-short",
      lang: "ENG",
      format: "9:16",
      formatLabel: "Shorts",
      label: "PRIME ENG • Shorts (9:16)",
      anchorTz: "America/New_York",
      peakRange: [15, 17],
      uploadRange: [14, 15],
      bestDays: "Vie, Jue, Sáb",
      markets: [
        { code: "US ET / CA", tz: "America/New_York" },
        { code: "US PT", tz: "America/Los_Angeles" },
        { code: "UK", tz: "Europe/London" }
      ],
      coverageNote:
        "Entra justo antes del pico vespertino de Shorts en EE.UU. mientras UK está en prime time nocturno móvil."
    },
    {
      id: "prime-esp-long",
      lang: "ESP",
      format: "16:9",
      formatLabel: "Videos Largos",
      label: "PRIME ESP • Videos Largos (16:9)",
      anchorTz: "America/Mexico_City",
      peakRange: [12, 14],
      uploadRange: [11, 12],
      bestDays: "Dom, Jue, Vie",
      markets: [
        { code: "MX", tz: "America/Mexico_City" },
        { code: "CO/PE", tz: "America/Bogota" },
        { code: "AR/CL", tz: "America/Argentina/Buenos_Aires" },
        { code: "ES", tz: "Europe/Madrid" }
      ],
      coverageNote:
        "Ventana dorada hispana: captura mediodía de México y Colombia, tarde del Cono Sur y prime time nocturno en España."
    },
    {
      id: "prime-esp-short",
      lang: "ESP",
      format: "9:16",
      formatLabel: "Shorts",
      label: "PRIME ESP • Shorts (9:16)",
      anchorTz: "America/Mexico_City",
      peakRange: [14, 16],
      uploadRange: [13, 14],
      bestDays: "Vie, Sáb, Jue",
      markets: [
        { code: "MX", tz: "America/Mexico_City" },
        { code: "CO/PE", tz: "America/Bogota" },
        { code: "AR/CL", tz: "America/Argentina/Buenos_Aires" },
        { code: "ES", tz: "Europe/Madrid" }
      ],
      coverageNote:
        "Activa tráfico móvil en LATAM (tarde) y cierra la noche en España antes de dormir."
    }
  ];

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, "0");
  }

  function formatMinutesAsHHMM(totalMinutes) {
    const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }

  function formatLocalHourRange(startHour, endHour) {
    return `${pad2(startHour)}:00–${pad2(endHour)}:00`;
  }

  function detectUserTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch (_err) {
      return "UTC";
    }
  }

  function getTimezoneOffsetMinutes(timeZone, refDate = new Date()) {
    const date = refDate instanceof Date ? refDate : new Date(refDate);
    try {
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      });
      const parts = formatter.formatToParts(date);
      const map = {};
      for (const p of parts) {
        if (p.type !== "literal") map[p.type] = Number(p.value);
      }
      const asUtc = Date.UTC(
        map.year,
        map.month - 1,
        map.day,
        map.hour === 24 ? 0 : map.hour,
        map.minute,
        map.second
      );
      return Math.round((asUtc - date.getTime()) / 60000);
    } catch (_err) {
      return -date.getTimezoneOffset();
    }
  }

  function formatUtcOffset(offsetMinutes) {
    const sign = offsetMinutes >= 0 ? "+" : "-";
    const abs = Math.abs(Math.round(offsetMinutes));
    const hours = Math.floor(abs / 60);
    const mins = abs % 60;
    return mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${pad2(mins)}`;
  }

  function convertHourRange(startHour, endHour, sourceTz, targetTz, refDate = new Date()) {
    const srcOff = getTimezoneOffsetMinutes(sourceTz, refDate);
    const dstOff = getTimezoneOffsetMinutes(targetTz, refDate);
    const deltaMin = dstOff - srcOff;
    const rawStart = startHour * 60 + deltaMin;
    const rawEnd = endHour * 60 + deltaMin;
    const dayShift = Math.floor(rawStart / 1440);
    const dayLabel = dayShift > 0 ? ` (+${dayShift}d)` : dayShift < 0 ? ` (${dayShift}d)` : "";
    const text = `${formatMinutesAsHHMM(rawStart)}–${formatMinutesAsHHMM(rawEnd)}`;
    return {
      text,
      dayShift,
      formatted: text + dayLabel
    };
  }

  function mapMarketRows(items, targetTz, refDate) {
    return items.map((item) => {
      const offsetMin = getTimezoneOffsetMinutes(item.tz, refDate);
      return {
        id: item.id,
        market: item.market,
        tz: item.tz,
        offsetLabel: formatUtcOffset(offsetMin),
        longPeakLocal: formatLocalHourRange(item.longPeak[0], item.longPeak[1]),
        longUploadUser: convertHourRange(item.longUpload[0], item.longUpload[1], item.tz, targetTz, refDate),
        shortPeakLocal: formatLocalHourRange(item.shortPeak[0], item.shortPeak[1]),
        shortUploadUser: convertHourRange(item.shortUpload[0], item.shortUpload[1], item.tz, targetTz, refDate),
        bestDays: item.bestDays,
        note: item.note
      };
    });
  }

  function buildScheduleViewModel(targetTz, refDate = new Date()) {
    const userTz = targetTz || detectUserTimeZone();
    const userOffsetMin = getTimezoneOffsetMinutes(userTz, refDate);
    const userOffsetLabel = formatUtcOffset(userOffsetMin);

    const primeRows = PRIME_WINDOWS.map((pw) => {
      const uploadUser = convertHourRange(
        pw.uploadRange[0],
        pw.uploadRange[1],
        pw.anchorTz,
        userTz,
        refDate
      );
      const peakUser = convertHourRange(
        pw.peakRange[0],
        pw.peakRange[1],
        pw.anchorTz,
        userTz,
        refDate
      );
      const marketClocks = pw.markets.map((m) => {
        const peakInMarket = convertHourRange(
          pw.peakRange[0],
          pw.peakRange[1],
          pw.anchorTz,
          m.tz,
          refDate
        );
        return {
          code: m.code,
          tz: m.tz,
          text: peakInMarket.formatted
        };
      });
      return {
        id: pw.id,
        lang: pw.lang,
        format: pw.format,
        formatLabel: pw.formatLabel,
        label: pw.label,
        uploadUser,
        peakUser,
        bestDays: pw.bestDays,
        marketClocks,
        coverageNote: pw.coverageNote
      };
    });

    return {
      userTz,
      userOffsetLabel,
      indexingNote: INDEXING_NOTE,
      primeRows,
      engRows: mapMarketRows(GENERAL_MARKETS.eng, userTz, refDate),
      espRows: mapMarketRows(GENERAL_MARKETS.esp, userTz, refDate),
      sources: SOURCES.slice()
    };
  }

  const api = {
    SOURCES,
    INDEXING_NOTE,
    GENERAL_MARKETS,
    PRIME_WINDOWS,
    detectUserTimeZone,
    getTimezoneOffsetMinutes,
    formatUtcOffset,
    convertHourRange,
    buildScheduleViewModel
  };

  globalScope.YTPulseSchedule = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
