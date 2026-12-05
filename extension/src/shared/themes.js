/* Juiced Up Twitch — themes.
 * Modelled on how Spicetify themes are put together: a theme is a COLOUR SCHEME + a LOOK + a BACKDROP.
 *   scheme   : the palette (Catppuccin, Nord, Tokyo Night… — real open-source palettes)
 *   look     : flat (Twitch's rows) | cards (Bloom-style) | lines (Text-style) | glass (Hazy-style)
 *   backdrop : none | stream (blurred live video) | image (your own) | scene (an animated scene, see content/scenes.js)
 * Twitch's chat layout is never changed — only surfaces, type and finish. */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});

  const FONTS = {
    manrope: '"BTC Manrope", Manrope, Inter, "Segoe UI", system-ui, sans-serif',
    grotesk: '"BTC Space Grotesk", "Space Grotesk", Inter, "Segoe UI", system-ui, sans-serif',
    mono: '"BTC DM Mono", "DM Mono", "Cascadia Mono", Consolas, monospace',
    system: 'Inter, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  };

  const CATPPUCCIN_ACCENTS = ['#f5e0dc', '#f2cdcd', '#f5c2e7', '#cba6f7', '#f38ba8', '#eba0ac', '#fab387', '#f9e2af', '#a6e3a1', '#94e2d5', '#89dceb', '#74c7ec', '#89b4fa', '#b4befe'];

  // c: bg (chat), bg2 (header/inputs), bg3 (raised: cards), border, text, muted, accent, accent2
  const S = (bg, bg2, bg3, border, text, muted, accent, accent2) => ({ bg, bg2, bg3, border, text, muted, accent, accent2 });

  const CINEMA = S('#0f0f10', '#111215', '#1b1c20', 'rgba(255,255,255,.12)', '#f3f0ea', '#929093', '#e8e6e1', '#beb9bc');

  const THEMES = [
    // ---- Twitch: Twitch's own look, adjusted (flat rows)
    { id: 'twitch', group: 'Twitch', name: 'Twitch', desc: 'Untouched. Just the features.', mode: 'dark', look: 'flat', c: null },
    { id: 'darker', group: 'Twitch', name: 'Darker', desc: 'Twitch, a few shades deeper.', mode: 'dark', look: 'flat', c: S('#0b0b0d', '#111114', '#1a1a1e', '#26262c', '#efeff1', '#adadb8', '#9147ff', '#bf94ff') },
    { id: 'oled', group: 'Twitch', name: 'OLED', desc: 'True black.', mode: 'dark', look: 'flat', c: S('#000000', '#050505', '#121212', '#1e1e1e', '#f2f2f2', '#8c8c8c', '#9147ff', '#bf94ff') },
    { id: 'soft', group: 'Twitch', name: 'Soft', desc: 'Lifted greys, easier on the eyes.', mode: 'dark', look: 'flat', c: S('#1d1d22', '#232329', '#2c2c33', '#36363e', '#dcdce3', '#9e9eab', '#9147ff', '#bf94ff') },
    { id: 'contrast', group: 'Twitch', name: 'High Contrast', desc: 'Pure white on black.', mode: 'dark', look: 'flat', bold: true, c: S('#000000', '#0a0a0a', '#1a1a1a', '#5a5a5a', '#ffffff', '#d4d4d4', '#bf94ff', '#ffffff') },
    { id: 'light', group: 'Twitch', name: 'Light', desc: 'Clean daylight Twitch.', mode: 'light', look: 'flat', c: S('#f7f7f8', '#ffffff', '#efeff1', '#dedee3', '#0e0e10', '#53535f', '#772ce8', '#9147ff') },

    // ---- Catppuccin (catppuccin/palette) — 4 flavours, 14 accents
    { id: 'cat-mocha', group: 'Catppuccin', name: 'Mocha', desc: 'The darkest flavour. Warm, soft purples.', mode: 'dark', look: 'cards', accents: CATPPUCCIN_ACCENTS, c: S('#1e1e2e', '#181825', '#313244', '#45475a', '#cdd6f4', '#a6adc8', '#cba6f7', '#f5c2e7') },
    { id: 'cat-macchiato', group: 'Catppuccin', name: 'Macchiato', desc: 'A touch lighter than Mocha.', mode: 'dark', look: 'cards', accents: CATPPUCCIN_ACCENTS, c: S('#24273a', '#1e2030', '#363a4f', '#494d64', '#cad3f5', '#a5adcb', '#c6a0f6', '#f5bde6') },
    { id: 'cat-frappe', group: 'Catppuccin', name: 'Frappé', desc: 'Muted and cool.', mode: 'dark', look: 'cards', accents: CATPPUCCIN_ACCENTS, c: S('#303446', '#292c3c', '#414559', '#51576d', '#c6d0f5', '#a5adce', '#ca9ee6', '#f4b8e4') },
    { id: 'cat-latte', group: 'Catppuccin', name: 'Latte', desc: 'The light flavour.', mode: 'light', look: 'cards', accents: ['#dc8a78', '#dd7878', '#ea76cb', '#8839ef', '#d20f39', '#e64553', '#fe640b', '#df8e1d', '#40a02b', '#179299', '#04a5e5', '#209fb5', '#1e66f5', '#7287fd'], c: S('#eff1f5', '#e6e9ef', '#ccd0da', '#bcc0cc', '#4c4f69', '#6c6f85', '#8839ef', '#ea76cb') },

    // ---- Classics: popular open-source editor palettes
    { id: 'nord', group: 'Classics', name: 'Nord', desc: 'Arctic blue-greys.', mode: 'dark', look: 'cards', c: S('#2e3440', '#272c36', '#3b4252', '#434c5e', '#eceff4', '#a3adc2', '#88c0d0', '#81a1c1') },
    { id: 'dracula', group: 'Classics', name: 'Dracula', desc: 'Dark purple with neon accents.', mode: 'dark', look: 'cards', c: S('#282a36', '#21222c', '#343746', '#44475a', '#f8f8f2', '#8e93b8', '#bd93f9', '#ff79c6') },
    { id: 'tokyo', group: 'Classics', name: 'Tokyo Night', desc: 'Deep navy, electric blue.', mode: 'dark', look: 'lines', c: S('#1a1b26', '#16161e', '#24283b', '#2f334d', '#c0caf5', '#7982b4', '#7aa2f7', '#bb9af7') },
    { id: 'gruvbox', group: 'Classics', name: 'Gruvbox', desc: 'Retro warm browns and amber.', mode: 'dark', look: 'cards', c: S('#282828', '#1d2021', '#3c3836', '#504945', '#ebdbb2', '#a89984', '#fabd2f', '#fe8019') },
    { id: 'rosepine', group: 'Classics', name: 'Rosé Pine', desc: 'Dusky and quiet.', mode: 'dark', look: 'cards', c: S('#191724', '#14121f', '#26233a', '#403d52', '#e0def4', '#908caa', '#ebbcba', '#c4a7e7') },
    { id: 'everforest', group: 'Classics', name: 'Everforest', desc: 'Calm forest greens.', mode: 'dark', look: 'lines', c: S('#2d353b', '#272e33', '#3d484d', '#475258', '#d3c6aa', '#9da9a0', '#a7c080', '#dbbc7f') },
    { id: 'kanagawa', group: 'Classics', name: 'Kanagawa', desc: 'Ink-wash blues and gold.', mode: 'dark', look: 'lines', c: S('#1f1f28', '#16161d', '#2a2a37', '#363646', '#dcd7ba', '#8a8980', '#7e9cd8', '#e6c384') },

    // ---- Cinema (monochrome, editorial type — the 7movies feel)
    { id: 'cinema', group: 'Cinema', name: 'Cinema', desc: 'Warm monochrome. Editorial type, hairlines.', mode: 'dark', look: 'lines', font: 'manrope', type: 'cinema', c: CINEMA },
    { id: 'cinema-glass', group: 'Cinema', name: 'Cinema Glass', desc: 'Cinema over the blurred live stream.', mode: 'dark', look: 'glass', backdrop: 'stream', font: 'manrope', type: 'cinema', c: CINEMA },

    // ---- Stream colour (Hazy-style: the stream lights the chat)
    { id: 'ambient', group: 'Stream colour', name: 'Ambient', desc: 'Frosted cards over the blurred stream; accent follows the picture.', mode: 'dark', look: 'glass', backdrop: 'stream', live: true, font: 'manrope', type: 'cinema', c: CINEMA },
    { id: 'tint', group: 'Stream colour', name: 'Tint', desc: 'Solid chat; only the accent follows the stream.', mode: 'dark', look: 'cards', live: true, font: 'manrope', type: 'cinema', c: CINEMA },

    // ---- Scenes: animated illustrated backdrops behind chat
    { id: 'stargazer', group: 'Scenes', name: 'Stargazer', desc: 'Pixel night sky: moon, twinkling stars, shooting stars, fireflies in the grass.', mode: 'dark', look: 'glass', backdrop: 'scene', scene: 'stargazer', font: 'manrope', c: S('#0d0f26', '#0b0c1f', '#1b1d3f', 'rgba(190,200,255,.16)', '#eef0ff', '#a3a8d4', '#ffd98a', '#b9a6ff') },
    { id: 'lofi', group: 'Scenes', name: 'Lofi Room', desc: 'A cozy pixel room at night. Rain on the window, a warm lamp, records spinning.', mode: 'dark', look: 'glass', backdrop: 'scene', scene: 'lofi', font: 'grotesk', c: S('#1b1838', '#16132f', '#262250', 'rgba(255,200,150,.16)', '#f5efff', '#b3acd6', '#ffbe78', '#e86f8f') },
    { id: 'interlinked', group: 'Scenes', name: 'Interlinked', desc: 'Neon city in the rain. Flickering windows, buzzing signs, wet streets.', mode: 'dark', look: 'glass', backdrop: 'scene', scene: 'neon', font: 'mono', c: S('#07081a', '#06071a', '#121434', 'rgba(46,242,255,.18)', '#e8f7ff', '#8fa3c7', '#2ef2ff', '#ff3fa4') },
    { id: 'watcher', group: 'Scenes', name: 'Watcher', desc: 'Two pixel eyes in the dark that blink and follow your mouse.', mode: 'dark', look: 'glass', backdrop: 'scene', scene: 'watcher', font: 'grotesk', c: S('#140304', '#0f0203', '#2a0a0c', 'rgba(255,120,80,.16)', '#ffe9df', '#c49a90', '#ffb52e', '#ff5a3c') },
    { id: 'topo', group: 'Scenes', name: 'Topo', desc: 'A living topographic map. Contour lines drift and reshape.', mode: 'dark', look: 'lines', backdrop: 'scene', scene: 'topo', font: 'mono', c: S('#0b1612', '#09120f', '#13231d', 'rgba(150,210,170,.18)', '#e2f2e7', '#8fae9a', '#7ee0a5', '#d9f2c4') },
    { id: 'mosaic', group: 'Scenes', name: 'Mosaic', desc: 'Teal tiles with pixel flowers that slowly bloom. A light theme.', mode: 'light', look: 'glass', backdrop: 'scene', scene: 'mosaic', font: 'manrope', c: S('#d8f0eb', '#cdebe4', '#ecfaf6', 'rgba(20,90,80,.18)', '#0f2c28', '#3f6b63', '#d8553f', '#7a4cc0') },
    { id: 'dither', group: 'Scenes', name: 'Dither', desc: 'A black-and-white dithered galaxy, like old Mac art.', mode: 'dark', look: 'lines', backdrop: 'scene', scene: 'dither', font: 'mono', c: S('#060606', '#050505', '#141414', 'rgba(255,255,255,.2)', '#f2f2f2', '#9a9a9a', '#ffffff', '#bdbdbd') },

    // ---- Seasonal
    { id: 'christmas', group: 'Seasonal', name: 'Christmas', desc: 'Pine and gold. Animated lights and snowfall.', mode: 'dark', look: 'cards', font: 'manrope', type: 'cinema', xmas: true, c: S('#0c1813', '#0a140f', '#17302a', 'rgba(233,200,120,.2)', '#f6efe2', '#a8b6a6', '#e4b553', '#d6455d') },
    // Candy Cane: dark cranberry, peppermint text, red/white striped bulbs with one mint
    { id: 'candycane', group: 'Seasonal', name: 'Candy Cane', desc: 'Cranberry and peppermint. Red-and-white lights, snowfall.', mode: 'dark', look: 'cards', font: 'manrope', type: 'cinema', xmas: true,
      bulbs: ['#ff3347', '#fff6ee', '#ff3347', '#fff6ee', '#86f0cf'], wire: 'rgba(40,12,18,.95)',
      c: S('#190c10', '#13090c', '#2b151b', 'rgba(255,214,220,.14)', '#fdf4f2', '#c9a9ae', '#ff5468', '#86f0cf') },
    // Silent Night: midnight navy and frost, warm-white and ice-blue bulbs, a little starlight gold
    { id: 'silentnight', group: 'Seasonal', name: 'Silent Night', desc: 'Midnight blue and frost. Warm-white lights, snowfall.', mode: 'dark', look: 'glass', font: 'manrope', type: 'cinema', xmas: true,
      bulbs: ['#fff0c9', '#bcdcff', '#fff0c9', '#e6f3ff'], wire: 'rgba(10,18,32,.95)',
      c: S('#0a1120', '#070d19', '#152138', 'rgba(170,200,255,.15)', '#ebf2ff', '#93a5c4', '#a8ceff', '#f1d58b') },
    // Fireside: hot cocoa by the fire. Espresso and cream, vintage amber bulbs, embers drift up instead of snow
    { id: 'fireside', group: 'Seasonal', name: 'Fireside', desc: 'Cocoa, cream and amber. Vintage bulbs; embers rise through chat.', mode: 'dark', look: 'cards', font: 'grotesk', type: 'cinema', xmas: true, embers: true,
      bulbs: ['#ffb347', '#ff6a3d', '#ffd98a', '#ff8f57'], wire: 'rgba(38,24,16,.95)',
      c: S('#16100c', '#110c09', '#2a1d15', 'rgba(255,196,140,.14)', '#f8ecdd', '#bda68f', '#ff9147', '#ffd9a8') },
  ];

  function get(id) { return THEMES.find((t) => t.id === id) || THEMES[0]; }

  function luminance(hex) {
    const h = (hex || '#000').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  const onAccent = (hex) => (luminance(hex) > 0.4 ? '#0f0f10' : '#ffffff');

  function fontKey(t, s) {
    if (s && s.font && s.font !== 'theme') return s.font === 'twitch' ? null : s.font;
    return t.font || null;
  }

  /** What actually applies: the theme's own look/backdrop unless the user overrode them. */
  function effective(t, s = {}) {
    return {
      look: (() => { const l = (s.lookByTheme || {})[t.id] || s.look; return l && l !== 'theme' ? l : t.look || 'flat'; })(),
      backdrop: s.backdrop && s.backdrop !== 'theme' ? s.backdrop : t.backdrop || 'none',
    };
  }

  function accentList(t) {
    if (t.accents) return t.accents;
    const c = t.c || {};
    return [...new Set([c.accent, c.accent2, '#9147ff', '#e8e6e1', '#ff6b81', '#ffb547', '#45e08a', '#38c6ff'].filter(Boolean))].slice(0, 8);
  }

  /** The --btc-* variables. */
  function vars(t, s = {}) {
    const out = { '--btc-mono': FONTS.mono };
    const fk = fontKey(t, s);
    if (fk) { out['--btc-font'] = FONTS[fk]; out['--btc-display'] = fk === 'manrope' ? FONTS.grotesk : FONTS[fk]; }
    out['--btc-radius'] = '12px';
    if (!t.c && !s.accent) return out;
    const c = { ...(t.c || {}) };
    if (s.accent) { c.accent = s.accent; }
    if (c.accent) c.accentText = onAccent(c.accent);
    const map = { bg: '--btc-bg', bg2: '--btc-bg2', bg3: '--btc-bg3', border: '--btc-border', text: '--btc-text', muted: '--btc-muted', accent: '--btc-accent', accentText: '--btc-accent-text', accent2: '--btc-accent-2' };
    for (const [k, v] of Object.entries(map)) if (c[k]) out[v] = c[k];
    return out;
  }

  /** Twitch's own design tokens, pointed at our palette. Backdrop themes make surfaces see-through. */
  function twitchVars(t, s) {
    const m = {};
    const eff = effective(t, s);
    const see = eff.backdrop !== 'none';
    // whole-site: dark translucent, never fully transparent (offline channel pages keep a channel-colour layer underneath)
    const clear = see ? (s.scope === 'whole' ? (eff.backdrop === 'scene' ? (t.mode === 'light' ? 'rgba(255,255,255,.28)' : 'rgba(8,8,12,.3)') : 'rgba(11,11,13,.72)') : 'transparent') : null;
    if (t.c) {
      Object.assign(m, {
        '--color-background-body': see ? clear : 'var(--btc-bg)',
        '--color-background-base': see ? clear : 'var(--btc-bg)',
        '--color-background-alt': see ? 'rgba(255,255,255,.05)' : 'var(--btc-bg2)',
        '--color-background-alt-2': see ? 'rgba(255,255,255,.08)' : 'var(--btc-bg3)',
        '--color-background-float': see ? 'rgba(14,14,17,.9)' : 'var(--btc-bg2)',
        '--color-background-input': see ? 'rgba(255,255,255,.07)' : 'var(--btc-bg2)',
        '--color-background-input-focus': see ? 'rgba(255,255,255,.1)' : 'var(--btc-bg2)',
        '--color-background-interactable-hover': t.mode === 'light' ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)',
        '--color-background-button-text-hover': t.mode === 'light' ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.07)',
        '--color-background-button-secondary-default': see ? 'rgba(255,255,255,.1)' : 'var(--btc-bg3)',
        '--color-background-tooltip': 'var(--btc-bg3)',
        '--color-border-base': 'var(--btc-border)',
        '--color-border-input': 'var(--btc-border)',
        '--color-text-base': 'var(--btc-text)',
        '--color-text-alt': 'var(--btc-muted)',
        '--color-text-alt-2': 'var(--btc-muted)',
        '--color-text-input': 'var(--btc-text)',
        '--color-text-button-secondary': 'var(--btc-text)',
        '--color-text-button-text': 'var(--btc-text)',
        '--color-text-tooltip': 'var(--btc-text)',
      });
    }
    if (t.c || s.accent) {
      Object.assign(m, {
        '--color-background-button-primary-default': 'var(--btc-accent)',
        '--color-background-button-primary-hover': 'var(--btc-accent)',
        '--color-background-button-primary-active': 'var(--btc-accent)',
        '--color-text-button-primary': 'var(--btc-accent-text)',
        '--color-text-link': 'var(--btc-accent)',
        '--color-text-link-hover': 'var(--btc-accent)',
        '--color-fill-brand': 'var(--btc-accent)',
      });
    }
    if (fontKey(t, s)) m['--font-base'] = 'var(--btc-font)';
    return m;
  }

  const toStyle = (obj, important) => Object.entries(obj).map(([k, v]) => `${k}:${v}${important ? ' !important' : ''}`).join(';');

  const CHAT_SCOPE = [
    '.channel-root__right-column', '.right-column', '.stream-chat', '.stream-chat-header', '.chat-shell', '.chat-room',
    '.chat-room__content', '.chat-input', '.chat-input-tray__open', '.seventv-chat-list', '.chat-scrollable-area__message-container',
  ];

  /** All the generated CSS for the current theme + settings (used by the content script, and by tests). */
  function buildCss(t, s) {
    const eff = effective(t, s);
    const see = eff.backdrop !== 'none';
    let css = `:root{${toStyle(vars(t, s))}}\n`;
    const tw = twitchVars(t, s);
    if (Object.keys(tw).length) {
      const body = toStyle(tw, true);
      css += s.scope === 'whole'
        ? `html.btc-scope-whole, html.btc-scope-whole.tw-root--theme-dark, html.btc-scope-whole.tw-root--theme-light, html.btc-scope-whole body, html.btc-scope-whole [style*="--color-"], html.btc-scope-whole .channel-root{${body}}\n`
        : `${CHAT_SCOPE.map((x) => 'html.btc-scope-chat ' + x).join(', ')}{${body}}\n`;
    }
    if (t.c) {
      // Twitch hardcodes several chat backgrounds, so variables alone don't reach them — paint containers directly.
      const outer = ['.channel-root__right-column', '.chat-shell', '.stream-chat'].map((x) => 'html.btc-on ' + x).join(', ');
      const inner = ['.chat-room', '.chat-room__content', '.chat-list--default', '.chat-list--other', '.stream-chat-header'].map((x) => 'html.btc-on ' + x).join(', ');
      const sceneWhole = false; // scenes always draw inside chat now
      css += `${outer}{background:${sceneWhole ? 'transparent' : see && t.mode !== 'light' ? '#0b0b0d' : 'var(--btc-bg)'} !important}\n`;
      css += `${inner}{background:${see ? 'transparent' : 'var(--btc-bg)'} !important}\n`;
      if (s.scope === 'whole') {
        // whole page: the page colour lives on <html>, so canvases at z-index:-1 (snow) show through the transparent body
        css += `html.btc-scope-whole{background:${see && t.mode !== 'light' ? '#0b0b0d' : 'var(--btc-bg)'} !important}\nhtml.btc-scope-whole body{background:${see ? 'transparent' : 'var(--btc-bg)'} !important}\n`;
      }
    }
    return css;
  }

  BTC.themes = { list: THEMES, get, vars, twitchVars, buildCss, effective, accentList, toStyle, FONTS, luminance, fontKey };
})(globalThis);
