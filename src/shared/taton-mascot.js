/**
 * Taton Tube — BTechBoi Labs
 * Mascot SVG Poses & Micro-Animation Helpers
 * Con amor hasta el cielo de tu amigo que te quiere y extraña <3
 */
(function (globalScope) {
  "use strict";

  const POSES = {
    // 1. Peeking over top border of a card (round ears, yellow eyes blinking, chubby paws on edge)
    peeking: `
      <svg class="taton-svg taton-pose-peeking" viewBox="0 0 110 56" width="88" height="45" aria-hidden="true">
        <g class="taton-head-bob">
          <!-- Left & right ears -->
          <path d="M24 28 L20 6 Q20 3 24 5 L42 16 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M26 23 L24 11 L36 18 Z" fill="#FDA4AF"/>
          <path d="M86 28 L90 6 Q90 3 86 5 L68 16 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M84 23 L86 11 L74 18 Z" fill="#FDA4AF"/>
          <!-- Chubby head dome -->
          <path d="M18 48 C18 22 33 13 55 13 C77 13 92 22 92 48 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <!-- Cheek shading -->
          <ellipse cx="30" cy="39" rx="6" ry="3.2" fill="#FDA4AF" opacity="0.32"/>
          <ellipse cx="80" cy="39" rx="6" ry="3.2" fill="#FDA4AF" opacity="0.32"/>
          <!-- Yellow-gold eyes with blink group -->
          <g class="taton-eyes-blink">
            <ellipse cx="40" cy="31" rx="6.5" ry="6.2" fill="#FACC15" stroke="#18181B" stroke-width="1.6"/>
            <ellipse cx="40.5" cy="31" rx="3.4" ry="4.4" fill="#18181B"/>
            <circle cx="38.5" cy="28.8" r="1.5" fill="#FFFFFF"/>
            <ellipse cx="70" cy="31" rx="6.5" ry="6.2" fill="#FACC15" stroke="#18181B" stroke-width="1.6"/>
            <ellipse cx="69.5" cy="31" rx="3.4" ry="4.4" fill="#18181B"/>
            <circle cx="67.5" cy="28.8" r="1.5" fill="#FFFFFF"/>
          </g>
          <!-- Pink nose & smile -->
          <path d="M51 37 Q55 35.5 59 37 L55 41 Z" fill="#FB7185"/>
          <path d="M48 43 Q52 46 55 42.5 Q58 46 62 43" fill="none" stroke="#52525B" stroke-width="1.6" stroke-linecap="round"/>
          <!-- Subtle red collar peek -->
          <path d="M35 48 Q55 53 75 48" fill="none" stroke="#FF1E2D" stroke-width="3.2" stroke-linecap="round"/>
        </g>
        <!-- Chubby paws resting on panel top edge -->
        <ellipse class="taton-paw-l" cx="27" cy="49" rx="10" ry="6" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
        <ellipse class="taton-paw-r" cx="83" cy="49" rx="10" ry="6" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
        <path d="M23 50 L23 53 M27 50.5 L27 53.5 M31 50 L31 53" stroke="#A1A1AA" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M79 50 L79 53 M83 50.5 L83 53.5 M87 50 L87 53" stroke="#A1A1AA" stroke-width="1.2" stroke-linecap="round"/>
      </svg>
    `,

    // 2. Sleeping loaf curled up with gentle breathing + subtle zzz
    sleeping: `
      <svg class="taton-svg taton-pose-sleeping" viewBox="0 0 120 66" width="96" height="53" aria-hidden="true">
        <!-- Floating Zzz -->
        <g class="taton-zzz">
          <text class="taton-z1" x="86" y="20" fill="#A1A1AA" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="11">z</text>
          <text class="taton-z2" x="96" y="13" fill="#D4D4D8" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="13">z</text>
          <text class="taton-z3" x="106" y="8" fill="#FF1E2D" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="9">z</text>
        </g>
        <!-- Curled chubby loaf body -->
        <g class="taton-breathe">
          <!-- Tail curled around front -->
          <path d="M20 53 C10 50 10 36 22 33" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/>
          <path d="M20 53 C10 50 10 36 22 33" fill="none" stroke="#27272A" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
          <!-- Main round body -->
          <ellipse cx="52" cy="44" rx="34" ry="18" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <!-- Red collar band -->
          <path d="M62 29 Q71 39 67 54" fill="none" stroke="#FF1E2D" stroke-width="3.6" stroke-linecap="round"/>
          <polygon points="69,43 69,50 75,46.5" fill="#FF1E2D"/>
          <!-- Resting head -->
          <path d="M67 25 L65 13 Q65 11 68 13 L77 20 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M68 22 L67 16 L73 20 Z" fill="#FDA4AF"/>
          <path d="M93 26 L98 15 Q99 13 96 14 L85 20 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M92 23 L95 17 L88 21 Z" fill="#FDA4AF"/>
          <ellipse cx="83" cy="39" rx="19" ry="15" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <!-- Closed peaceful eyes -->
          <path d="M72 39 Q76 43 80 39" fill="none" stroke="#27272A" stroke-width="2" stroke-linecap="round"/>
          <path d="M87 39 Q91 43 95 39" fill="none" stroke="#27272A" stroke-width="2" stroke-linecap="round"/>
          <!-- Blush & nose -->
          <ellipse cx="72" cy="43" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.45"/>
          <ellipse cx="95" cy="43" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.45"/>
          <circle cx="83.5" cy="43" r="2.2" fill="#FB7185"/>
          <!-- Tucked paw -->
          <ellipse cx="84" cy="54" rx="8.5" ry="4.5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
        </g>
      </svg>
    `,

    // 3. Playing with a tiny red YouTube Play charm
    playing: `
      <svg class="taton-svg taton-pose-playing" viewBox="0 0 118 76" width="94" height="60" aria-hidden="true">
        <!-- Swaying tail -->
        <path class="taton-tail-wag" d="M26 60 C12 56 10 38 20 30" fill="none" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round"/>
        <path class="taton-tail-wag" d="M26 60 C12 56 10 38 20 30" fill="none" stroke="#27272A" stroke-width="1.8" stroke-linecap="round" opacity="0.45"/>
        <!-- Chubby body -->
        <ellipse cx="48" cy="52" rx="23" ry="18" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
        <!-- Red collar -->
        <path d="M32 41 Q48 48 64 41" fill="none" stroke="#FF1E2D" stroke-width="4" stroke-linecap="round"/>
        <!-- Head tilted playfully -->
        <g class="taton-head-tilt">
          <path d="M29 24 L26 8 Q26 5 29 7 L41 15 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="1.9" stroke-linejoin="round"/>
          <path d="M31 20 L29 11 L37 16 Z" fill="#FDA4AF"/>
          <path d="M67 24 L70 8 Q70 5 67 7 L55 15 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="1.9" stroke-linejoin="round"/>
          <path d="M65 20 L67 11 L59 16 Z" fill="#FDA4AF"/>
          <ellipse cx="48" cy="28" rx="22" ry="17" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <g class="taton-eyes-blink">
            <ellipse cx="40" cy="26" rx="5.2" ry="5.4" fill="#FACC15" stroke="#18181B" stroke-width="1.5"/>
            <ellipse cx="42" cy="26" rx="2.7" ry="3.7" fill="#18181B"/>
            <circle cx="39.2" cy="24" r="1.2" fill="#FFFFFF"/>
            <ellipse cx="58" cy="26" rx="5.2" ry="5.4" fill="#FACC15" stroke="#18181B" stroke-width="1.5"/>
            <ellipse cx="60" cy="26" rx="2.7" ry="3.7" fill="#18181B"/>
            <circle cx="57.2" cy="24" r="1.2" fill="#FFFFFF"/>
          </g>
          <path d="M46 32 Q49 30.8 52 32 L49 35 Z" fill="#FB7185"/>
          <path d="M44 37 Q46.5 39.5 49 37 Q51.5 39.5 54 37" fill="none" stroke="#52525B" stroke-width="1.5" stroke-linecap="round"/>
        </g>
        <!-- Resting left paw + batting right paw -->
        <ellipse cx="38" cy="66" rx="8" ry="5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
        <ellipse class="taton-paw-bat" cx="72" cy="53" rx="9" ry="5.5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
        <!-- Bouncing red Play toy -->
        <g class="taton-toy-bounce">
          <rect x="85" y="45" width="24" height="18" rx="5" fill="#FF1E2D" stroke="#FFFFFF" stroke-width="1.2"/>
          <polygon points="94,49.5 94,58.5 102,54" fill="#FFFFFF"/>
        </g>
      </svg>
    `,

    // 4. Sitting curious companion (for corner widget & empty states)
    curious: `
      <svg class="taton-svg taton-pose-curious" viewBox="0 0 96 92" width="76" height="72" aria-hidden="true">
        <!-- Gently swaying tail -->
        <path class="taton-tail-wag" d="M22 76 C8 72 6 52 16 44" fill="none" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round"/>
        <path class="taton-tail-wag" d="M22 76 C8 72 6 52 16 44" fill="none" stroke="#27272A" stroke-width="1.8" stroke-linecap="round" opacity="0.45"/>
        <!-- Chubby sitting body -->
        <ellipse cx="48" cy="64" rx="26" ry="21" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
        <!-- Red collar + Play tag -->
        <path d="M29 49 Q48 57 67 49" fill="none" stroke="#FF1E2D" stroke-width="4.4" stroke-linecap="round"/>
        <polygon points="46,54 46,63 54,58.5" fill="#FF1E2D" stroke="#18181B" stroke-width="0.9"/>
        <!-- Head -->
        <g class="taton-head-bob">
          <path d="M26 29 L22 10 Q22 6 26 9 L40 19 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M28 24 L26 14 L36 20 Z" fill="#FDA4AF"/>
          <path d="M70 29 L74 10 Q74 6 70 9 L56 19 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M68 24 L70 14 L60 20 Z" fill="#FDA4AF"/>
          <ellipse cx="48" cy="34" rx="25" ry="19" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <ellipse cx="29" cy="40" rx="4.5" ry="2.4" fill="#FDA4AF" opacity="0.35"/>
          <ellipse cx="67" cy="40" rx="4.5" ry="2.4" fill="#FDA4AF" opacity="0.35"/>
          <!-- Bright yellow eyes -->
          <g class="taton-eyes-blink">
            <ellipse cx="38" cy="32" rx="5.8" ry="5.8" fill="#FACC15" stroke="#18181B" stroke-width="1.6"/>
            <ellipse cx="38.5" cy="32" rx="3" ry="4" fill="#18181B"/>
            <circle cx="36.6" cy="29.8" r="1.4" fill="#FFFFFF"/>
            <ellipse cx="58" cy="32" rx="5.8" ry="5.8" fill="#FACC15" stroke="#18181B" stroke-width="1.6"/>
            <ellipse cx="57.5" cy="32" rx="3" ry="4" fill="#18181B"/>
            <circle cx="55.6" cy="29.8" r="1.4" fill="#FFFFFF"/>
          </g>
          <path d="M44.5 38 Q48 36.5 51.5 38 L48 41.5 Z" fill="#FB7185"/>
          <path d="M42 43.5 Q45 46.5 48 43.5 Q51 46.5 54 43.5" fill="none" stroke="#52525B" stroke-width="1.6" stroke-linecap="round"/>
        </g>
        <!-- Front paws -->
        <ellipse cx="37" cy="82" rx="8.5" ry="5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
        <ellipse cx="59" cy="82" rx="8.5" ry="5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
      </svg>
    `,

    // 5. Happy petted reaction with floating red heart
    happy: `
      <svg class="taton-svg taton-pose-happy" viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
        <!-- Floating red heart -->
        <path class="taton-heart-pop" d="M74 22 C74 17 81 17 81 22 C81 26 74 30 74 30 C74 30 67 26 67 22 C67 17 74 17 74 22 Z" fill="#FF1E2D"/>
        <path class="taton-tail-wag fast" d="M22 80 C8 75 6 54 17 46" fill="none" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round"/>
        <ellipse cx="48" cy="68" rx="26" ry="21" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
        <path d="M29 53 Q48 61 67 53" fill="none" stroke="#FF1E2D" stroke-width="4.4" stroke-linecap="round"/>
        <polygon points="46,58 46,67 54,62.5" fill="#FF1E2D"/>
        <g class="taton-happy-bounce">
          <path d="M26 33 L22 14 Q22 10 26 13 L40 23 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M28 28 L26 18 L36 24 Z" fill="#FDA4AF"/>
          <path d="M70 33 L74 14 Q74 10 70 13 L56 23 Z" fill="#FFFFFF" stroke="#27272A" stroke-width="2" stroke-linejoin="round"/>
          <path d="M68 28 L70 18 L60 24 Z" fill="#FDA4AF"/>
          <ellipse cx="48" cy="38" rx="25" ry="19" fill="#FFFFFF" stroke="#27272A" stroke-width="2"/>
          <ellipse cx="29" cy="43" rx="5.2" ry="3" fill="#FDA4AF" opacity="0.58"/>
          <ellipse cx="67" cy="43" rx="5.2" ry="3" fill="#FDA4AF" opacity="0.58"/>
          <!-- Happy ^ ^ eyes -->
          <path d="M32 37 Q38 30 44 37" fill="none" stroke="#18181B" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M52 37 Q58 30 64 37" fill="none" stroke="#18181B" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M44.5 42 Q48 40.5 51.5 42 L48 45.5 Z" fill="#FB7185"/>
          <path d="M41 47 Q44.5 51 48 47 Q51.5 51 55 47" fill="none" stroke="#52525B" stroke-width="1.7" stroke-linecap="round"/>
        </g>
        <ellipse cx="37" cy="86" rx="8.5" ry="5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
        <ellipse cx="59" cy="86" rx="8.5" ry="5" fill="#FFFFFF" stroke="#27272A" stroke-width="1.8"/>
      </svg>
    `
  };

  function getSvg(poseName = "curious") {
    return POSES[poseName] || POSES.curious;
  }

  function hydrateSlots(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("[data-taton-pose]").forEach((el) => {
      const pose = el.getAttribute("data-taton-pose") || "curious";
      el.innerHTML = getSvg(pose);
    });
  }

  function createEmptyHtml(messageHtml, pose = "sleeping") {
    return `<div class="taton-empty-wrap"><div class="taton-empty-art">${getSvg(pose)}</div><div class="taton-empty-text">${messageHtml}</div></div>`;
  }

  const api = {
    POSES,
    getSvg,
    hydrateSlots,
    createEmptyHtml
  };

  globalScope.TatonMascot = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
