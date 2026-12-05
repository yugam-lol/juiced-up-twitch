/* Juiced Up Twitch — settings window (toolbar popup, or an overlay inside Twitch with ?embed). */
(async function () {
  const BTC = window.BTC;
  const $ = (q, r = document) => r.querySelector(q);
  /* light / dark dashboard: follows the system until you pick one */
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
  const sysDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  function applyMode() {
    const pick = localStorage.getItem('jt-dash-mode');
    const dark = pick ? pick === 'dark' : sysDark();
    document.documentElement.classList.toggle('dark', dark);
    const b = document.getElementById('mode');
    if (b) { b.innerHTML = dark ? SUN : MOON; b.title = dark ? 'Switch to light' : 'Switch to dark'; }
  }
  applyMode();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyMode);
  addEventListener('storage', (e) => { if (e.key === 'jt-dash-mode') applyMode(); });
  document.getElementById('mode').addEventListener('click', () => {
    localStorage.setItem('jt-dash-mode', document.documentElement.classList.contains('dark') ? 'light' : 'dark');
    applyMode();
  });
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([p, x]) => e.style.setProperty(p, x));
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
    if (tag === 'img' && /^https:/.test(e.getAttribute('src') || '')) {
      // covers: no referrer (some CDNs refuse extension pages), then YouTube's thumbnail, then a ♪ tile
      e.referrerPolicy = 'no-referrer';
      e.addEventListener('error', () => {
        const yt = e.dataset.yt;
        if (yt && !e.src.includes('i.ytimg.com')) { e.src = `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`; return; }
        const ph = document.createElement('div'); ph.className = 'np-ph' + (e.closest('.qrow') ? ' sm' : ''); ph.textContent = '♪';
        e.replaceWith(ph);
      });
    }
    return e;
  };

  try { document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version; } catch { /* preview */ }
  const embed = new URLSearchParams(location.search).has('embed');
  document.body.classList.toggle('embed', embed);

  let s = await BTC.settings.load();
  let page = sessionStorage.getItem('btc-page') || 'home';
  let query = '';
  let accT;                 // live-save timer for the colour picker
  let socialData = null, socialErr = '', paintSocial = null;
  let paintVideo = null, musicSnap = null, chattersData = null, paintMusic = null, paintChatters = null, lookupData = null, lookupPaint = null;
  const post = (m) => window.parent.postMessage(m, '*');
  let dataMsg = null;
  const hasStore = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  // "What's new" note on Twitch opens straight to Home
  if (hasStore) { const o = await chrome.storage.local.get('jtOpenPage'); if (o.jtOpenPage) { page = o.jtOpenPage; chrome.storage.local.remove('jtOpenPage'); } }
  /** Twitch layout check (written by the page every 10s on channel pages). */
  function healthBox() {
    const box = h('div', { class: 'health' });
    if (!hasStore) return box;
    chrome.storage.local.get('jtHealth').then(({ jtHealth: hl }) => {
      if (!hl || Date.now() - hl.ts > 10 * 60 * 1000) return;
      box.append(hl.missing.length
        ? h('div', { class: 'health-bad' }, h('b', {}, 'Twitch changed its page'), h('small', {}, 'Some features may not work until Juiced Up updates. Can’t find: ' + hl.missing.join(', ') + '.'))
        : h('div', { class: 'health-ok' }, h('b', {}, 'Everything’s working'), h('small', {}, 'All the parts of Twitch that Juiced Up uses were found.')));
    });
    return box;
  }
  // every slider shows its filled part (CSS reads --p)
  const fill = (r) => { const min = +r.min || 0, max = +r.max || 100; r.style.setProperty('--p', ((+r.value - min) / ((max - min) || 1)) * 100 + '%'); };
  document.addEventListener('input', (e) => { if (e.target.type === 'range') fill(e.target); }, true);
  new MutationObserver(() => document.querySelectorAll('input[type=range]').forEach(fill)).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => document.querySelectorAll('input[type=range]').forEach(fill), 1000);
  const EMOTE_OK = /^https:\/\/(static-cdn\.jtvnw\.net|cdn\.7tv\.app|cdn\.betterttv\.net|cdn\.frankerfacez\.com)\//;
  /** Message text with emotes as images (falls back to plain text for old saved mentions). */
  const rich = (m) => {
    if (!Array.isArray(m.parts) || !m.parts.length) return m.text;
    return m.parts.map((p) => typeof p === 'string' ? p
      : p && EMOTE_OK.test(p.e) ? h('img', { src: p.e, alt: p.a, title: p.a, style: { height: '28px', 'vertical-align': 'middle', margin: '-4px 1px' } }) : (p && p.a) || '');
  };

  async function save(fn, rerender) {
    fn(s);
    await BTC.settings.save(s);
    paintMaster();
    if (rerender) render(false);
  }

  /* ---------- controls ---------- */
  /* Juiced Up's own colour + Twitch's brand colours */
  const UI_ACCENTS = [['', '#F54E00', 'Juiced Up orange'], ['#9146FF', '#9146FF', 'Twitch Purple'], ['#BFABFF', '#BFABFF', 'Twitch Isabelle'], ['#FAB4FF', '#FAB4FF', 'Twitch Jiggle'], ['#FA1ED2', '#FA1ED2', 'Twitch Cuddle'], ['#FF6905', '#FF6905', 'Twitch Worm'], ['#FA1E1E', '#FA1E1E', 'Twitch Felicia'], ['#BEFF00', '#BEFF00', 'Twitch Wipeout'], ['#00FAFA', '#00FAFA', 'Twitch Sky'], ['#1F69FF', '#1F69FF', 'Twitch Widow'], ['#57BEE6', '#57BEE6', 'Twitch Hyper'], ['#00F593', '#00F593', 'Twitch Cyber']];
  const uiAccentPicker = () => {
    let t = 0;
    return h('div', { class: 'acc-row' },
      UI_ACCENTS.map(([v, c, name]) => h('button', { class: 'dot' + ((s.uiAccent || '') === v ? ' on' : ''), style: { background: c }, title: name, onclick: () => save((x) => { x.uiAccent = v; }, true) })),
      h('label', { class: 'dot dot-pick', title: 'Any colour' }, h('input', { type: 'color', value: s.uiAccent || '#F54E00', oninput: (e) => { const v = e.target.value; clearTimeout(t); t = setTimeout(() => save((x) => { x.uiAccent = v; }), 100); }, onchange: (e) => save((x) => { x.uiAccent = e.target.value; }, true) })));
  };
  function applyUiAccent() {
    const c = s.uiAccent || '#F54E00';
    document.documentElement.style.setProperty('--accent', c);
    document.documentElement.style.setProperty('--on', c);
    // text on the accent: dark on light colours (Wipeout, Sky…), white otherwise
    const n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    document.documentElement.style.setProperty('--on-accent', lum > 0.62 ? '#141412' : '#ffffff');
  }
  const toggle = (get, put) => {
    const input = h('input', { type: 'checkbox' });
    input.checked = !!get();
    input.addEventListener('change', () => save((x) => put(x, input.checked)));
    return h('span', { class: 'toggle' }, input, h('i'));
  };
  const seg = (options, value, onPick) => {
    const w = h('div', { class: 'seg' });
    for (const [v, t] of options) w.append(h('button', { class: v === value ? 'on' : '', onclick: (e) => { w.querySelectorAll('button').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); onPick(v); } }, t));
    return w;
  };
  function chips(list, placeholder, onChange, clean) {
    const box = h('div', { class: 'chips' });
    const input = h('input', { placeholder });
    const draw = () => {
      box.querySelectorAll('.chip').forEach((c) => c.remove());
      list.forEach((v, i) => box.insertBefore(h('span', { class: 'chip' }, v, h('button', { title: 'Remove', onclick: () => { list.splice(i, 1); draw(); onChange(list); } }, '✕')), input));
    };
    input.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ',') && input.value.trim()) {
        e.preventDefault();
        const v = clean(input.value.trim());
        if (v && !list.includes(v)) { list.push(v); onChange(list); }
        input.value = ''; draw();
      } else if (e.key === 'Backspace' && !input.value && list.length) { list.pop(); draw(); onChange(list); }
    });
    box.append(input); draw();
    return box;
  }

  function swatch(t) {
    const c = { bg: '#18181b', bg2: '#1f1f23', bg3: '#2f2f35', text: '#efeff1', accent: '#9147ff', border: '#3a3a42', ...(t.c || {}) };
    const cls = 'sw look-' + (t.look || 'flat') + (t.backdrop === 'stream' ? ' bd' : '') + (t.xmas ? ' xmas' : '');
    return h('span', { class: cls, style: { '--s-bg': c.bg, '--s-bg2': c.bg2, '--s-bg3': c.bg3, '--s-text': c.text, '--s-accent': c.accent, '--s-line': c.border } },
      h('i'), h('i'), h('i'), h('em'), h('b'));
  }

  /* ---------- every setting, as searchable rows ---------- */
  // { page, title, desc, control: () => Node, full?: true }
  const ROWS = [
    { page: 'home', title: 'Performance mode', desc: 'Turns off animated scenes, snow and decorations. Auto follows your system’s “reduce motion” setting. Effects also pause while a video is fullscreen.', control: () => seg([['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], s.perf || 'auto', (v) => save((x) => { x.perf = v; })) },
    { page: 'data', title: 'Sync across devices', desc: 'Keeps a copy of your settings in your Chrome account, so they follow you to other PCs where you’re signed in. Your own backdrop picture stays on this PC.', control: () => toggle(() => s.sync !== false, (x, v) => { x.sync = v; }) },
    { page: 'home', title: 'Theme applies to', desc: 'Just the chat column, or every page of Twitch.', control: () => seg([['chat', 'Chat only'], ['whole', 'All of Twitch']], s.scope, (v) => save((x) => { x.scope = v; })) },

    { page: 'themes', title: 'Apply theme to', desc: 'Just the chat column, or every page of Twitch (with snow and lights on Christmas).', control: () => seg([['chat', 'Chat only'], ['whole', 'All of Twitch']], s.scope, (v) => save((x) => { x.scope = v; })) },
    { page: 'themes', title: 'Accent colour', desc: 'Buttons, links and highlights. Stream themes pick it from the video.', control: () => {
      const t = BTC.themes.get(s.themeId);
      return h('div', { class: 'dots' },
        h('button', { class: 'ghost', style: { 'margin-right': '4px' }, onclick: () => save((x) => { x.accent = ''; }, true) }, 'Theme'),
        BTC.themes.accentList(t).map((c) => h('button', { class: 'dot' + (s.accent === c ? ' on' : ''), style: { background: c }, title: c, onclick: () => save((x) => { x.accent = c; }, true) })),
        h('label', { class: 'dot dot-pick', title: 'Any colour' }, h('input', { type: 'color', value: s.accent || (t.c && t.c.accent) || '#9147ff', oninput: (e) => { const v = e.target.value; clearTimeout(accT); accT = setTimeout(() => save((x) => { x.accent = v; }), 100); }, onchange: (e) => save((x) => { x.accent = e.target.value; }, true) })));
    } },
    { page: 'themes', title: 'Message look', desc: 'Saved per theme: each theme keeps its own.', control: () => seg([['theme', 'Theme default'], ['flat', 'Flat'], ['cards', 'Cards'], ['lines', 'Lines'], ['glass', 'Glass']], (s.lookByTheme || {})[s.themeId] || 'theme', (v) => save((x) => { x.lookByTheme = { ...(x.lookByTheme || {}), [x.themeId]: v }; x.look = 'theme'; })) },
    { page: 'themes', title: 'Backdrop', desc: 'Stream: the live video, blurred, behind chat. Image: your own picture.', control: () => seg([['theme', 'Theme'], ['none', 'None'], ['stream', 'Stream'], ['image', 'Image']], s.backdrop, (v) => save((x) => { x.backdrop = v; })) },
    { page: 'themes', title: 'Backdrop image', desc: 'Drop a picture here (or click to pick one). It goes behind chat straight away.', full: true, control: () => dropZone() },
    { page: 'themes', title: 'Image blur', desc: 'How soft the backdrop image is.', control: () => {
      const out = h('output', {}, s.backdropBlur + 'px');
      const r = h('input', { type: 'range', min: 0, max: 40, value: s.backdropBlur });
      r.addEventListener('input', () => { out.textContent = r.value + 'px'; });
      r.addEventListener('change', () => save((x) => { x.backdropBlur = Number(r.value); }));
      return h('div', { class: 'range' }, r, out);
    } },
    { page: 'appearance', title: 'Dashboard colour', desc: 'Only for Juiced Up’s own stuff: this window, the 🎵 panel, the player and video controls. Chat isn’t affected.', full: true, control: () => uiAccentPicker() },
    { page: 'appearance', title: 'Show the Juicer badge', desc: 'The little juice box before your name that tells other Juiced Up users you have it.', control: () => { const t = toggle(() => s.cosmetics.badge !== false, (x, v) => { x.cosmetics = { ...(x.cosmetics || {}), badge: v }; }); t.addEventListener('change', () => setTimeout(() => render(false), 60)); return t; } },
    { page: 'appearance', title: 'Name paint', desc: 'How your name looks to everyone with Juiced Up. Pick one. ✦ = animated.', full: true, control: () => cosmeticsPicker() },
    { page: 'appearance', title: 'Chat font', desc: '“Theme” uses the theme’s own font.', control: () => seg([['theme', 'Theme'], ['twitch', 'Twitch'], ['manrope', 'Manrope'], ['grotesk', 'Grotesk'], ['mono', 'Mono']], s.font, (v) => save((x) => { x.font = v; })) },
    { page: 'appearance', title: 'Chat text size', desc: 'Leave at Default to use Twitch’s or 7TV’s size.', control: () => {
      const out = h('output', {}, s.chat.fontSize ? s.chat.fontSize + 'px' : 'Default');
      const r = h('input', { type: 'range', min: 11, max: 20, value: s.chat.fontSize || 13 });
      r.addEventListener('input', () => { out.textContent = r.value + 'px'; });
      r.addEventListener('change', () => save((x) => { x.chat.fontSize = Number(r.value); }));
      return h('div', { class: 'range' }, s.chat.fontSize ? h('button', { class: 'ghost', onclick: () => save((x) => { x.chat.fontSize = 0; }, true) }, 'Default') : null, r, out);
    } },

    { page: 'chat', title: 'Link previews', desc: 'Hover a link in chat to see what it is: YouTube and Twitch thumbnails and titles, Spotify covers, images. Other sites just show their name.', control: () => toggle(() => s.chat.linkPreview, (x, v) => { x.chat.linkPreview = v; }) },
    { page: 'music', title: 'Public jam alerts', desc: 'A small pop-up when someone opens a public jam anyone can join. Joining never changes the channel you’re watching.', control: () => toggle(() => s.music.jamAlerts, (x, v) => { x.music.jamAlerts = v; }) },
    { page: 'friends', title: 'Friends button at the top', desc: 'The 👥 button next to Inbox: who’s online, what they’re watching, and friend requests.', control: () => toggle(() => s.social.on, (x, v) => { x.social.on = v; }) },
    { page: 'chat', title: 'Emote suggestions', desc: 'Type part of an emote name in the chat box and matching emotes pop up (7TV, BTTV, FFZ and Twitch). ↑/↓ to pick, Tab or Enter to insert.', control: () => toggle(() => s.chat.emoteSuggest, (x, v) => { x.chat.emoteSuggest = v; }) },
    { page: 'chat', title: 'Merge duplicate spam', desc: 'Repeated messages fold into the first one with a ×count. Hover the count to see who sent it.', control: () => toggle(() => s.chat.mergeSpam, (x, v) => { x.chat.mergeSpam = v; }) },
    { page: 'themes', title: 'Snowfall', desc: 'Falling snow behind chat (and the whole page on All of Twitch) with the Christmas theme.', control: () => toggle(() => s.chat.snow, (x, v) => { x.chat.snow = v; }) },
    { page: 'chat', title: 'Ping on mentions', desc: 'A short sound when someone @’s you or replies to you. Every mention is also kept in the Mentions inbox.', control: () => toggle(() => s.qol.mentionSound, (x, v) => { x.qol.mentionSound = v; }) },
    { page: 'chat', title: 'Auto-claim channel points', desc: 'Clicks the bonus chest for you the moment it appears.', control: () => toggle(() => s.qol.autoClaim, (x, v) => { x.qol.autoClaim = v; }) },
    { page: 'chat', title: 'Show my Juicer badge', desc: 'Other Juiced Up users see a juice-box badge next to your name in chat (and you see theirs). Works by sharing your Twitch name on the channel you’re watching.', control: () => toggle(() => s.qol.juicerBadge, (x, v) => { x.qol.juicerBadge = v; }) },
    { page: 'chat', title: 'Mark mods, VIPs & the streamer', desc: 'A thin coloured bar on their messages: green, pink and red.', control: () => toggle(() => s.qol.roleHighlight, (x, v) => { x.qol.roleHighlight = v; }) },

    { page: 'filters', title: 'Muted words', desc: 'Messages containing any of these are hidden. Whole words only, not case-sensitive.', full: true, control: () => chips(s.filters.mutedWords, 'Type a word and press Enter…', (l) => save((x) => { x.filters.mutedWords = l; }), (v) => v) },
    { page: 'filters', title: 'Muted users', desc: 'Everything from these people is hidden.', full: true, control: () => chips(s.filters.mutedUsers, 'Twitch username, then Enter…', (l) => save((x) => { x.filters.mutedUsers = l; }), (v) => v.replace(/^@/, '').toLowerCase()) },
    { page: 'filters', title: 'Hide bots', desc: 'Nightbot, StreamElements, Moobot, Fossabot, Streamlabs and other well-known bots.', control: () => toggle(() => s.filters.hideBots, (x, v) => { x.filters.hideBots = v; }) },
    { page: 'filters', title: 'Hide !commands', desc: 'Messages that start with ! (like !discord or !socials).', control: () => toggle(() => s.filters.hideCommands, (x, v) => { x.filters.hideCommands = v; }) },
    { page: 'filters', title: 'Hide sub & gift notices', desc: 'Removes the “X subscribed / gifted N subs” banners from chat.', control: () => toggle(() => s.chat.hideNotices, (x, v) => { x.chat.hideNotices = v; }) },

    { page: 'clutter', title: 'Hide Bits & cheer button', desc: 'Removes the Bits button next to the chat box.', control: () => toggle(() => s.chat.hideBits, (x, v) => { x.chat.hideBits = v; }) },
    { page: 'clutter', title: 'Hide hype trains, polls & pinned banners', desc: 'Removes the cards stacked above chat.', control: () => toggle(() => s.chat.hideHighlights, (x, v) => { x.chat.hideHighlights = v; }) },
    { page: 'clutter', title: 'Hide channel points button', desc: 'Removes the points balance under the chat box.', control: () => toggle(() => s.chat.hidePoints, (x, v) => { x.chat.hidePoints = v; }) },
    { page: 'clutter', title: 'Hide recommended channels', desc: 'Removes the “Live Channels” suggestions from the left sidebar.', control: () => toggle(() => s.chat.hideRecs, (x, v) => { x.chat.hideRecs = v; }) },

    { page: 'chat', title: 'Fold long messages', desc: 'Messages longer than 4 lines get a “Show more” button, so one wall of text doesn’t take over chat.', control: () => toggle(() => s.chat.collapseLong, (x, v) => { x.chat.collapseLong = v; }) },
    { page: 'chat', title: 'Alt + click to copy', desc: 'Hold Alt and click any message to copy its text (emotes are copied as their names).', control: () => toggle(() => s.chat.altCopy, (x, v) => { x.chat.altCopy = v; }) },
    { page: 'chat', title: 'Mark my messages', desc: 'A thin accent bar on your own messages so you can find them.', control: () => toggle(() => s.chat.markMine, (x, v) => { x.chat.markMine = v; }) },
    { page: 'chat', title: 'Calm the CAPS', desc: 'Messages written in ALL CAPS are shown in lowercase. Nothing changes for anyone else.', control: () => toggle(() => s.chat.tameCaps, (x, v) => { x.chat.tameCaps = v; }) },
    { page: 'chat', title: 'Striped rows', desc: 'Every other message gets a faint shade, which makes fast chat easier to follow.', control: () => toggle(() => s.chat.zebra, (x, v) => { x.chat.zebra = v; }) },
    { page: 'chat', title: 'Compact chat', desc: 'Less space between messages, so more fit on screen.', control: () => toggle(() => s.chat.compact, (x, v) => { x.chat.compact = v; }) },
    { page: 'chat', title: 'Hide “Replying to” lines', desc: 'Removes the small line above replies. Clicking a reply still jumps to the original.', control: () => toggle(() => s.chat.hideReplyLine, (x, v) => { x.chat.hideReplyLine = v; }) },
    { page: 'clutter', title: 'Hide the welcome line', desc: '“Welcome to the chat room!” at the top of chat.', control: () => toggle(() => s.chat.hideWelcome, (x, v) => { x.chat.hideWelcome = v; }) },
    { page: 'clutter', title: 'Hide the chat leaderboard', desc: 'The top gifters / cheerers strip above chat.', control: () => toggle(() => s.chat.hideLeaderboard, (x, v) => { x.chat.hideLeaderboard = v; }) },
    { page: 'clutter', title: 'Hide chat badges', desc: 'Sub, bits, prediction and other badges before names. Your Juicer badge stays.', control: () => toggle(() => s.chat.hideBadges, (x, v) => { x.chat.hideBadges = v; }) },
    { page: 'clutter', title: 'Hide “Try Ad-Free”', desc: 'The Turbo / ad-free offer in the top bar.', control: () => toggle(() => s.chat.hideAdFree, (x, v) => { x.chat.hideAdFree = v; }) },
    { page: 'clutter', title: 'Hide “Get Bits”', desc: 'The Get Bits button in the top bar.', control: () => toggle(() => s.chat.hideGetBits, (x, v) => { x.chat.hideGetBits = v; }) },
    { page: 'clutter', title: 'Hide “Viewers Also Watch”', desc: 'That suggestions section in the left sidebar.', control: () => toggle(() => s.chat.hideAlsoWatch, (x, v) => { x.chat.hideAlsoWatch = v; }) },
    { page: 'highlights', title: 'Keywords', desc: 'Messages containing these get a highlight bar. Twitch already highlights your @mentions.', full: true, control: () => chips(s.highlights.keywords, 'Type a word and press Enter…', (l) => save((x) => { x.highlights.keywords = l; }), (v) => v) },
    { page: 'highlights', title: 'Friends', desc: 'Messages from these people get a soft bar so you spot them in fast chat.', full: true, control: () => chips(s.highlights.users, 'Twitch username, then Enter…', (l) => save((x) => { x.highlights.users = l; }), (v) => v.replace(/^@/, '').toLowerCase()) },
  ];

  const PAGES = [
    ['home', 'Home', '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>'],
    ['themes', 'Themes', '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', 'Look'],
    ['appearance', 'Appearance', '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>', 'Look'],
    ['chat', 'Chat', '<path d="M4 5h16v11H9l-5 4Z"/>', 'Chat'],
    ['highlights', 'Highlights', '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7Z"/>', 'Chat'],
    ['filters', 'Filters', '<path d="M3 5h18l-7 8v6l-4-2v-4Z"/>', 'Chat'],
    ['mentions', 'Mentions', '<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"/>', 'Chat'],
    ['chatters', 'Chatters', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18.5 14.2a6.5 6.5 0 0 1 3 5.8"/>', 'Chat'],
    ['clutter', 'Clutter', '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c5 0 9 5 9 7a12 12 0 0 1-2.5 3.4M6.6 6.6C4.4 8 3 10.4 3 12c0 2 4 7 9 7a9.6 9.6 0 0 0 4.4-1"/>', 'Chat'],
    ['music', 'Music', '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>', 'Together'],
    ['video', 'Watch together', '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M10 9.5v4l3.5-2z"/><path d="M8 21h8"/>', 'Together'],
    ['friends', 'Friends', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/>', 'Together'],
    ['updates', 'Updates', '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>', 'Setup'],
    ['data', 'Backup & privacy', '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>', 'Setup'],
    ['hotkeys', 'Hotkeys', '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>', 'Setup'],
  ];
  const TITLES = {
    home: ['Home', 'Themes and upgrades for Twitch’s own chat. Nothing about chat’s layout changes, and it works alongside 7TV.'],
    themes: ['Themes', 'Pick a look. It applies to the chat column or all of Twitch (set on Home).'],
    appearance: ['Appearance', 'Your name paint, plus fine-tuning for the theme.'],
    chat: ['Chat', 'Small upgrades on top of Twitch chat.'],
    video: ['Watch together', 'Watch YouTube videos in sync with other chatters, right where the stream would be. Plays in the stream area of the channel you started it on, only while that channel is offline. Anywhere else it plays as audio only.'],
    music: ['Music', 'Listen together. The host starts a room and shares the code; everyone who joins hears the same song, and anyone can add to the queue.'],
    chatters: ['Chatters', 'Who has talked in the last 5 minutes, live. Keep this window open beside chat.'],
    filters: ['Filters', 'Hide what you don’t want to read. Hidden messages disappear from chat completely.'],
    hotkeys: ['Hotkeys', 'Control music from anywhere on Twitch without opening a menu. Click a shortcut, then press the new keys.'],
    mentions: ['Mentions', 'Every message that @’d you or replied to you, kept here even after it scrolls away.'],
    clutter: ['Clutter', 'Hide the stuff you never use.'],
    friends: ['Friends', 'Add friends and see who’s online and which stream they’re watching. Friends need Juiced Up too.'],
    updates: ['Updates', 'What’s new in each version. Juiced Up updates itself through the Chrome Web Store.'],
    data: ['Backup & privacy', 'Back up, move or reset your settings, and see exactly what Juiced Up shares.'],
    highlights: ['Highlights', 'Make the messages that matter stand out.'],
  };

  /* ---------- backdrop image: drag & drop a picture ---------- */
  function shrink(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1920 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(); };
      img.src = url;
    });
  }
  function dropZone() {
    const pick = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    const has = !!s.backdropUrl;
    const zone = h('div', { class: 'drop' + (has ? ' has' : ''), style: has ? { 'background-image': `url("${s.backdropUrl.replace(/"/g, '%22')}")` } : {} },
      h('div', { class: 'drop-text' }, h('b', {}, has ? 'Drop a new picture to replace it' : 'Drop an image here'), h('small', {}, 'or click to choose · JPG, PNG, GIF, WebP')),
      pick);
    const use = (url) => save((x) => { x.backdropUrl = url; x.backdrop = 'image'; }, true);
    const take = (file) => { if (file && /^image\//.test(file.type)) shrink(file).then(use).catch(() => {}); };
    zone.onclick = () => pick.click();
    pick.onchange = () => take(pick.files[0]);
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault(); zone.classList.remove('over');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) return take(f);
      const u = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').trim();   // an image dragged from another tab
      if (/^https:\/\//.test(u)) use(u);
    });
    const wrap = h('div', {}, zone);
    if (has) wrap.append(h('button', { class: 'ghost', style: { 'margin-top': '8px' }, onclick: () => save((x) => { x.backdropUrl = ''; if (x.backdrop === 'image') x.backdrop = 'theme'; }, true) }, 'Remove picture'));
    return wrap;
  }

  /* ---------- rendering ---------- */
  function rowEl(r, where) {
    const text = h('div', { class: 'row-text' }, where ? h('span', { class: 'where' }, where) : null, h('b', {}, r.title), h('small', {}, r.desc));
    if (r.full) return h('div', { class: 'row', style: { display: 'block' } }, text, h('div', { style: { 'margin-top': '10px' } }, r.control()));
    return h('div', { class: 'row' }, text, r.control());
  }

  /* ---------- cosmetics picker (Appearance) ---------- */
  function cosmeticsPicker() {
    const C = BTC.cosmetics;
    C.injectCss(document);
    const box = h('div', { class: 'cz' });
    const myName = (s.music.name || 'yourname').trim() || 'yourname';
    const draw = () => {
      const cur = C.clean((s.cosmetics || {}).paints, C.PAINTS)[0] || '';
      box.textContent = '';
      // live preview: exactly how a chat line will look
      const nm = h('span', { class: 'cz-name' }, myName);
      C.paint(nm, cur ? [cur] : []);
      box.append(h('div', { class: 'cz-preview' }, h('span', { class: 'cz-time' }, '12:34'), s.cosmetics.badge !== false ? C.badgeEl('juicer') : null, nm, h('span', { class: 'cz-msg' }, ': this is how chat sees me')));
      const set = (id) => save((x) => { x.cosmetics = { ...(x.cosmetics || {}), paints: id ? [id] : [] }; }).then(draw);
      box.append(h('div', { class: 'cz-grid paints' },
        h('button', { class: 'cz-p' + (!cur ? ' on' : ''), onclick: () => set('') }, h('span', { class: 'jtp-wrap' }, h('span', { class: 'cz-sample', style: { color: '#ff7a4d' } }, myName)), h('small', {}, 'No paint')),
        C.PAINTS.map((p) => h('button', { class: 'cz-p' + (cur === p.id ? ' on' : ''), title: p.name, onclick: () => set(cur === p.id ? '' : p.id) },
          h('span', { class: 'jtp-wrap' }, h('span', { class: 'cz-sample jtp jtp-' + p.id }, myName)), h('small', {}, p.name)))));
      if (!s.qol.juicerBadge) box.append(h('p', { class: 'hint', style: { color: '#ffd477' } }, 'Others can’t see your paint right now: turn on “Show my Juicer badge” in Chat.'));
    };
    draw();
    return box;
  }

  const HK_ACTIONS = [
    ['panel', 'Open the 🎵 panel', 'Anyone'],
    ['play', 'Play / pause', 'Host'],
    ['next', 'Next song', 'Host (listeners: vote to skip)'],
    ['prev', 'Previous / restart', 'Host'],
    ['vote', 'Vote to skip', 'Listeners'],
    ['mute', 'Mute / unmute music', 'Just for you'],
    ['volUp', 'Volume up', 'Just for you'],
    ['volDown', 'Volume down', 'Just for you'],
    ['hide', 'Show / hide the floating player', 'Just for you'],
  ];
  const HK_DEF = BTC.settings.DEFAULTS.hotkeys.map;
  const comboOf = (e) => {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return '';
    const k = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5)
      : ({ Period: '.', Comma: ',', Equal: '=', Minus: '-', Space: 'Space', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' })[e.code] || e.key;
    return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', k].filter(Boolean).join('+');
  };
  const keycaps = (c) => h('span', { class: 'kc' }, ...(c || '—').split('+').map((p) => h('kbd', {}, p)));

  const extra = {
    video: () => {
      const cmd = (c, arg) => post({ btc: 'music', cmd: c, arg });
      const root = h('div', {});
      const sw = (on, fn, dis) => { const i = h('input', { type: 'checkbox' }); i.checked = !!on; i.disabled = !!dis; i.addEventListener('change', () => fn(i.checked)); return h('span', { class: 'toggle' }, i, h('i')); };
      let vsig = null;
      paintVideo = () => {
        const m = musicSnap;
        const k = JSON.stringify(m && [m.room, m.theaterOn, m.theater, m.livepip, m.open, m.offline, m.cur && m.cur.id, m.vol, m.muted]);
        if (k === vsig && root.firstChild) return; vsig = k;
        root.textContent = '';
        if (!embed || !m) { root.append(h('p', { class: 'hint' }, 'Open this from Twitch (the Juiced Up button at the top) to start a watch party.')); return; }
        const host = m.room && m.room.host;
        const status = !m.room ? ['Not in a room', 'Start one below, or join a friend’s room from the 🎵 button.']
          : m.theaterOn ? ['▶ Showing in the stream area', (m.cur ? m.cur.title + ' · ' : '') + 'everyone in room JUICE-' + m.room.code + ' sees it in sync.']
          : m.cur ? ['Playing as audio', m.offline ? 'Turn on “Show videos on offline channels” to see it.' : 'Videos only show on the room’s channel while it’s offline.']
          : ['In room JUICE-' + m.room.code, 'Nothing playing yet. Add a YouTube link from the 🎵 panel.'];
        root.append(h('div', { class: 'rows' },
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, status[0]), h('small', {}, status[1])),
            !m.room ? h('button', { class: 'btn', onclick: () => { cmd('watch'); post({ btc: 'close' }); } }, 'Start a watch party')
              : h('button', { class: 'btn', onclick: () => { cmd('watch'); post({ btc: 'close' }); } }, 'Open 🎵 panel'))));
        root.append(h('h2', {}, 'Options'), h('div', { class: 'rows' },
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Show videos on offline channels'), h('small', {}, 'The video fills the stream area. Off = audio only.')), sw(m.theater, (v) => cmd('theater', v))),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Viewers can add videos'), h('small', {}, host ? 'Off = only you pick what plays.' : 'Only the host can change this.')), sw(m.open, (v) => cmd('open', v), !host)),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Volume'), h('small', {}, 'Just for you.')), (() => { const r = h('input', { type: 'range', min: '0', max: '100', class: 'range' }); r.value = m.muted ? 0 : m.vol; r.addEventListener('change', () => cmd('vol', +r.value)); return r; })())));
        root.append(h('p', { class: 'hint' }, 'Only YouTube links and search. Videos and songs share one queue.'));
      };
      paintVideo();
      return [root];
    },
    friends: () => {
      const root = h('div', {});
      const ask = (op, arg) => post({ btc: 'social', op, arg });
      paintSocial = () => {
        root.textContent = '';
        const d = socialData;
        if (!embed || !d) { root.append(h('p', { class: 'hint' }, 'Open this from Twitch (the Juiced Up button at the top) to manage friends.')); return; }
        if (!d.me) { root.append(h('p', { class: 'hint' }, 'Log in to Twitch first: your Twitch name is your friend name.')); return; }
        const inp = h('input', { class: 'fr-in', placeholder: 'Their Twitch username', spellcheck: 'false' });
        const add = () => { if (inp.value.trim()) { ask('add', inp.value.trim()); inp.value = ''; } };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
        root.append(h('div', { class: 'fr-add' }, h('span', { class: 'fr-me' }, 'You are ', h('b', {}, d.me)), inp, h('button', { class: 'btn', onclick: add }, 'Add friend')), h('p', { class: 'hint fr-msg' }, socialErr));
        if (d.incoming.length) {
          root.append(h('h2', {}, 'Friend requests'));
          root.append(h('div', { class: 'rows' }, d.incoming.map((u) => h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, u), h('small', {}, 'wants to be friends')), h('div', { class: 'fr-acts' }, h('button', { class: 'btn sm', onclick: () => ask('accept', u) }, 'Accept'), h('button', { class: 'ghost', onclick: () => ask('remove', u) }, 'Decline'))))));
        }
        if (d.outgoing.length) root.append(h('p', { class: 'hint' }, 'Waiting for: ' + d.outgoing.join(', ')));
        root.append(h('h2', {}, `Friends · ${d.friends.filter((f) => f.online).length} online`));
        if (!d.friends.length) root.append(h('p', { class: 'hint' }, 'No friends yet. Add someone by their Twitch name above; they accept from their 👥 button.'));
        else root.append(h('div', { class: 'rows' }, d.friends.map((f) => h('div', { class: 'row' },
          h('span', { class: 'fr-dot' + (f.online ? ' on' : '') }),
          h('div', { class: 'row-text' }, h('b', {}, f.login), h('small', {}, f.online ? (f.ch ? 'Watching ' + f.ch : 'Online, not on a stream') : 'Offline')),
          h('div', { class: 'fr-acts' }, f.online && f.ch ? h('a', { class: 'btn sm', href: 'https://www.twitch.tv/' + f.ch, target: '_top', style: { display: 'inline-grid', 'place-items': 'center', 'text-decoration': 'none' } }, 'Watch with them') : null, h('button', { class: 'ghost', onclick: () => { if (confirm('Remove ' + f.login + ' from friends?')) ask('remove', f.login); } }, 'Remove'))))));
        root.append(h('h2', {}, 'Options'), h('div', { class: 'rows' }, ROWS.filter((r) => r.page === 'friends').map((r) => rowEl(r))));
      };
      paintSocial();
      return [root];
    },
    hotkeys: () => {
      const root = h('div', {});
      const draw = () => {
        root.textContent = '';
        const map = { ...HK_DEF, ...(s.hotkeys.map || {}) };
        root.append(h('div', { class: 'rows' }, h('label', { class: 'row', style: { cursor: 'pointer' } },
          h('div', { class: 'row-text' }, h('b', {}, 'Hotkeys on'), h('small', {}, 'They work anywhere on Twitch. Only Ctrl / Alt combos are used, so typing in chat is never affected.')),
          toggle(() => s.hotkeys.enabled, (x, v) => { x.hotkeys.enabled = v; }))));
        root.append(h('h2', {}, 'Shortcuts'));
        const used = {};
        Object.entries(map).forEach(([k, v]) => { used[v] = (used[v] || 0) + 1; });
        root.append(h('div', { class: 'rows' }, HK_ACTIONS.map(([id, label, who]) => {
          const btn = h('button', { class: 'hk' + (used[map[id]] > 1 ? ' clash' : ''), title: used[map[id]] > 1 ? 'Used twice: only one will work' : 'Click, then press the new keys' }, keycaps(map[id]));
          btn.addEventListener('click', () => {
            btn.textContent = 'Press keys…  (Esc cancels, Backspace clears)'; btn.classList.add('rec');
            const onKey = (e) => {
              e.preventDefault(); e.stopPropagation();
              if (e.key === 'Escape') { done(); draw(); return; }
              if (e.key === 'Backspace') { done(); save((x) => { x.hotkeys.map = { ...map, [id]: '' }; }).then(draw); return; }
              const c = comboOf(e);
              if (!c) return;
              if (!/(Ctrl|Alt|Meta)\+/.test(c)) { btn.textContent = 'Add Ctrl or Alt, so typing isn’t hijacked'; return; }
              done(); save((x) => { x.hotkeys.map = { ...map, [id]: c }; }).then(draw);
            };
            const done = () => document.removeEventListener('keydown', onKey, true);
            document.addEventListener('keydown', onKey, true);
          });
          return h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, label), h('small', {}, who)), btn);
        })));
        root.append(h('div', { style: { 'margin-top': '14px' } }, h('button', { class: 'ghost', onclick: () => save((x) => { x.hotkeys.map = { ...HK_DEF }; }).then(draw) }, 'Reset to defaults')));
      };
      draw();
      return [root];
    },
    home: () => [
      ...(embed ? [h('div', { class: 'pause-bar' }, h('div', {}, h('b', {}, 'Something look off?'), h('small', {}, 'Pause Juiced Up on just this tab. Also in the right-click menu of the toolbar icon.')), h('button', { class: 'ghost', onclick: () => post({ btc: 'pause' }) }, 'Pause on this tab'))] : []),
      h('h2', {}, 'Quick settings'),
      h('div', { class: 'rows' }, ROWS.filter((r) => r.page === 'home').map((r) => rowEl(r))),
      healthBox(),
    ],
    music: () => {
      const root = h('div', {});
      if (!embed) { root.append(h('div', { class: 'empty' }, 'Music rooms run inside Twitch: click the Juiced Up icon in your toolbar while on twitch.tv.')); return [root]; }
      const cmd = (c, arg) => post({ btc: 'music', cmd: c, arg });
      const joinIn = h('input', { class: 'field', placeholder: 'JUICE-AB12CD34', style: { width: '170px', 'font-family': 'var(--mono)' } });
      const addIn = h('input', { class: 'field', placeholder: 'Paste a song or playlist link (YouTube, YouTube Music, Spotify)', style: { flex: '1' } });
      const nameIn = h('input', { class: 'field', placeholder: 'your Twitch name', value: s.music.name, style: { width: '170px' }, onchange: (e) => save((x) => { x.music.name = e.target.value.trim().slice(0, 24); }) });
      const relayIn = h('input', { class: 'field', style: { width: '100%' }, value: s.music.relay, onchange: (e) => save((x) => { x.music.relay = (e.target.value.trim() || 'https://ntfy.sh').replace(/\/+$/, ''); }) });
      const doJoin = () => { cmd('join', joinIn.value); };
      const doAdd = () => { if (addIn.value.trim()) { cmd('add', addIn.value); addIn.value = ''; } };
      joinIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
      addIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
      let sig = '';
      const progress = h('span', { class: 'mono-s' });
      let seekIn = null;

      const lobby = (snap) => [
        h('div', { class: 'rows' },
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Host a private room'), h('small', {}, 'Only people you give the code to can join. Paste it in chat (viewers with Juiced Up get a Join button), then add songs.')), h('button', { class: 'btn', onclick: () => cmd('create') }, 'Create room')),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Start a public jam'), h('small', {}, 'Like a room, but everyone with Juiced Up watching the same channel gets a small Join pop-up. Other channels never see it.')), h('button', { class: 'btn', onclick: () => cmd('createPublic') }, 'Go public')),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Join a room'), h('small', {}, 'Paste the code the host shared.')), h('div', { style: { display: 'flex', gap: '8px' } }, joinIn, h('button', { class: 'btn', onclick: doJoin }, 'Join'))),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Your name'), h('small', {}, 'Shown next to songs you add. Leave empty to use your Twitch name.')), nameIn)),
        snap.note ? h('p', { class: 'hint' }, snap.note) : null,
        h('h2', {}, 'Public jams'),
        h('div', { class: 'rows' }, ROWS.filter((r) => r.page === 'music').map((r) => rowEl(r))),
        h('h2', {}, 'How it works'),
        h('div', { class: 'rows' },
          h('div', { class: 'row', style: { display: 'block' } }, h('div', { class: 'row-text' },
            h('small', { style: { 'line-height': '1.7' } }, 'Everyone plays the song in their own browser through the official YouTube player, so nothing is streamed through us and everyone stays in sync with the host. ',
              'Spotify links work too: the song is matched to the same track on YouTube, so everyone still stays in sync. If no match is found it falls back to the Spotify player, which can’t be synced. ',
              'Room messages go through the Juiced Up server using the room code, so treat the code like a password.')))),
      ];

      const room = (snap) => {
        const host = snap.room.host, cur = snap.cur;
        const out = [];
        const status = { live: 'Connected', connecting: 'Connecting…', nohost: 'No host' }[snap.status] || snap.status;
        out.push(h('div', { class: 'card-b' },
          h('div', {}, h('div', { class: 'eyebrow' }, host ? 'You’re hosting' : 'You’re listening'), h('div', { class: 'bigcode' }, 'JUICE-' + snap.room.code), h('div', { class: 'stat' }, h('i', { class: 'dot-s ' + (snap.status === 'live' ? 'on' : '') }), status)),
          h('div', { style: { display: 'flex', gap: '8px' } }, host ? h('button', { class: 'btn', onclick: () => cmd('copy') }, 'Copy invite') : null, h('button', { class: 'ghost', style: { height: '36px' }, onclick: () => cmd('leave') }, host ? 'Close room' : 'Leave'))));
        const ppl = snap.people || [];
        if (ppl.length) out.push(h('h2', {}, `In the room · ${ppl.length}`), h('div', { style: { display: 'flex', 'flex-wrap': 'wrap', gap: '6px' } },
          ...ppl.map((n, i) => h('span', { style: { padding: '5px 10px', 'border-radius': '999px', background: 'rgba(255,255,255,.06)', 'font-size': '12px', 'font-weight': '600' } }, (i === 0 ? '👑 ' : '') + (n || 'someone')))));
        out.push(h('h2', {}, 'Now playing'));
        if (cur) {
          out.push(h('div', { class: 'np' },
            cur.thumb ? h('img', { src: cur.thumb, 'data-yt': cur.src === 'yt' ? cur.ref : null, alt: '' }) : h('div', { class: 'np-ph' }, '♪'),
            h('div', { class: 'np-t' }, h('b', {}, cur.title), h('small', {}, cur.by ? 'added by ' + cur.by : ''), cur.src === 'sp' ? h('small', { style: { color: '#ffd477' } }, 'Spotify: press play on the track in the player') : progress,
              h('div', { class: 'np-ctl' },
                host ? h('button', { class: 'ghost', title: 'Previous / restart', onclick: () => cmd('prev') }, 'Prev') : null,
                host ? h('button', { class: 'btn sm', onclick: () => cmd('toggle', !snap.playing) }, snap.playing ? 'Pause' : 'Play') : null,
                host ? h('button', { class: 'ghost', onclick: () => cmd('next') }, 'Next') : null,
                h('button', { class: 'ghost', onclick: () => cmd('mute', !snap.muted) }, snap.muted ? 'Unmute' : 'Mute'),
                h('input', { type: 'range', min: 0, max: 100, value: snap.vol, oninput: (e) => cmd('vol', e.target.value) })))));
          if (host && cur.src !== 'sp' && snap.dur) {
            seekIn = h('input', { type: 'range', min: 0, max: Math.round(snap.dur), value: Math.round(snap.pos), style: { width: '100%', 'margin-top': '10px' }, onchange: (e) => cmd('seek', Number(e.target.value)) });
            out.push(seekIn);
          } else seekIn = null;
          if (snap.needTap) out.push(h('p', { class: 'hint', style: { color: '#ffd477' } }, 'Your browser blocked autoplay. Click the cover in the player (bottom-left of the page) once to start the sound.'));
        } else out.push(h('div', { class: 'empty' }, host ? 'Nothing playing yet. Add a song below.' : 'Waiting for the host to play something…'));
        out.push(h('h2', {}, 'Add songs or a playlist'), h('div', { style: { display: 'flex', gap: '8px' } }, addIn, h('button', { class: 'btn', onclick: doAdd }, 'Add')));
        if (snap.note) out.push(h('p', { class: 'hint' }, snap.note));
        if (host) out.push(h('div', { class: 'rows', style: { 'margin-top': '12px' } }, h('label', { class: 'row', style: { cursor: 'pointer' } }, h('div', { class: 'row-text' }, h('b', {}, 'Anyone in the room can add songs'), h('small', {}, 'Turn off to make the queue host-only.')), toggle(() => snap.open, (x, v) => { cmd('open', v); }))));
        const qlen = snap.qlen || snap.queue.length;
        const rep = { off: 'Repeat: off', all: 'Repeat: all', one: 'Repeat: one' }[snap.repeat || 'off'];
        out.push(h('div', { style: { display: 'flex', 'align-items': 'center', gap: '8px', margin: '22px 0 10px' } },
          h('h2', { style: { margin: '0', flex: '1' } }, `Up next · ${qlen}`),
          host ? h('button', { class: 'ghost', onclick: () => cmd('shuffle') }, 'Shuffle') : null,
          host ? h('button', { class: 'ghost', onclick: () => cmd('repeat') }, rep) : h('small', { class: 'mono-s' }, snap.repeat && snap.repeat !== 'off' ? rep : ''),
          host && qlen ? h('button', { class: 'ghost', onclick: () => cmd('clear') }, 'Clear') : null));
        if (!snap.queue.length) out.push(h('div', { class: 'empty' }, 'The queue is empty. Paste a song or a whole playlist above.'));
        if (!host && qlen > snap.queue.length) out.push(h('small', { class: 'mono-s' }, `+ ${qlen - snap.queue.length} more`));
        let dragId = null;
        snap.queue.forEach((q, idx) => {
          const row = h('div', { class: 'qrow' + (host ? ' can-drag' : ''), draggable: host ? 'true' : null },
            host ? h('span', { class: 'grip', title: 'Drag to reorder' }, '⋮⋮') : null,
            (q.thumb || q.src === 'yt') ? h('img', { src: q.thumb || `https://i.ytimg.com/vi/${q.ref}/mqdefault.jpg`, 'data-yt': q.src === 'yt' ? q.ref : null, alt: '' }) : h('div', { class: 'np-ph sm' }, '♪'),
            h('div', { class: 'np-t' }, h('b', {}, q.title), h('small', {}, (q.src === 'sp' ? 'Spotify · ' : '') + (q.by ? 'added by ' + q.by : ''))),
            host ? h('button', { class: 'ghost ic', title: 'Move to top', onclick: () => cmd('move', [q.id, 0]) }, '⤒') : null,
            host ? h('button', { class: 'ghost ic', title: 'Move to bottom', onclick: () => cmd('move', [q.id, 1e9]) }, '⤓') : null,
            host ? h('button', { class: 'ghost', onclick: () => cmd('playNow', q.id) }, 'Play now') : null,
            host ? h('button', { class: 'ghost', title: 'Remove', onclick: () => cmd('remove', q.id) }, '✕') : null);
          if (host) {
            row.addEventListener('dragstart', (e) => { dragId = q.id; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', q.id); });
            row.addEventListener('dragend', () => { row.classList.remove('dragging'); document.querySelectorAll('.qrow.drop-above, .qrow.drop-below').forEach((r) => r.classList.remove('drop-above', 'drop-below')); });
            row.addEventListener('dragover', (e) => {
              if (!dragId || dragId === q.id) return;
              e.preventDefault();
              const r = row.getBoundingClientRect(), below = e.clientY > r.top + r.height / 2;
              row.classList.toggle('drop-below', below); row.classList.toggle('drop-above', !below);
            });
            row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
            row.addEventListener('drop', (e) => {
              e.preventDefault();
              const below = row.classList.contains('drop-below');
              row.classList.remove('drop-above', 'drop-below');
              if (!dragId || dragId === q.id) return;
              const from = snap.queue.findIndex((x) => x.id === dragId);
              let to = idx + (below ? 1 : 0);
              if (from < to) to--;                 // the dragged song leaves its old spot first
              cmd('move', [dragId, to]); dragId = null;
            });
          }
          out.push(row);
        });
        return out;
      };

      paintMusic = () => {
        const snap = musicSnap;
        if (!snap) { root.textContent = ''; root.append(h('div', { class: 'empty' }, 'Connecting to Twitch…')); return; }
        const fmt = (n) => { n = Math.max(0, Math.round(n || 0)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
        progress.textContent = snap.dur ? `${fmt(snap.pos)} / ${fmt(snap.dur)}` : '';
        if (seekIn && document.activeElement !== seekIn) { seekIn.max = Math.round(snap.dur || 0); seekIn.value = Math.round(snap.pos || 0); }
        const key = JSON.stringify([snap.room, snap.status, snap.note, snap.cur && snap.cur.id, snap.playing, snap.queue.map((q) => q.id), snap.qlen, snap.repeat, (snap.people || []).join(','), !!snap.dur, snap.open, snap.muted, snap.needTap]);
        if (key === sig) return;                       // only the progress text changed: don't rebuild (keeps typing and focus)
        sig = key;
        const focused = document.activeElement;
        root.textContent = '';
        root.append(...(snap.room ? room(snap) : lobby(snap)).filter(Boolean));
        if (focused === addIn || focused === joinIn) focused.focus();
      };
      paintMusic();
      return [root];
    },
    chatters: () => {
      const root = h('div', {});
      if (!embed) { root.append(h('div', { class: 'empty' }, 'The chatters list needs the in-Twitch window: click the Juiced Up icon in your toolbar while on twitch.tv.')); return [root]; }
      // search box + per-person history. The list repaints live; the open person's messages refresh with it.
      const searchIn = h('input', { class: 'csearch-in', type: 'search', placeholder: 'Search chatters by name…', autocomplete: 'off', spellcheck: 'false' });
      const searchBar = h('div', { class: 'csearch' }, h('span', { class: 'csearch-ic' }, '⌕'), searchIn);
      const body = h('div', {});
      let sel = null;
      const ask = () => post({ btc: 'lookup', q: searchIn.value, login: sel });
      searchIn.addEventListener('input', () => { sel = null; paintChatters(); ask(); });   // filter instantly, then add earlier-session matches
      const open = (login) => { sel = login; ask(); };
      lookupPaint = () => { if (sel || searchIn.value.trim()) paintChatters(); };
      root.append(searchBar, body);
      setTimeout(() => searchIn.focus(), 50);
      const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      paintChatters = () => {
        const L = lookupData;
        body.textContent = '';
        if (sel && L && L.user && L.user.login === sel) {
          const u = L.user;
          body.append(h('div', { 'data-jt-hist': '1', style: { display: 'flex', 'align-items': 'center', gap: '10px', 'margin-bottom': '12px' } },
            h('button', { class: 'ghost', onclick: () => { sel = null; ask(); paintChatters(); } }, '← Back'),
            h('b', { style: { 'font-size': '15px' } }, u.name), h('span', { class: 'mono-s' }, `${u.msgs.length} message${u.msgs.length === 1 ? '' : 's'} this session`)));
          body.append(h('div', { class: 'rows' }, u.msgs.slice().reverse().map((m) => h('div', { class: 'row', style: { padding: '7px 14px', 'align-items': 'flex-start' } },
            h('span', { class: 'mono-s', style: { 'min-width': '52px' } }, clock(m.ts)), h('div', { class: 'row-text', style: { 'word-break': 'break-word' } }, rich(m))))));
          return;
        }
        if (searchIn.value.trim()) {
          const q = searchIn.value.trim().toLowerCase();
          const seen = new Set(), f = [];
          // people chatting right now (instant) first, then anyone from earlier this session
          for (const u of ((chattersData && chattersData.users) || [])) if ((u.login || '').includes(q) || u.name.toLowerCase().includes(q)) { seen.add(u.login); f.push(u); }
          for (const u of ((L && L.q === q && L.found) || [])) if (!seen.has(u.login)) { seen.add(u.login); f.push(u); }
          const hit = (name) => { const i = name.toLowerCase().indexOf(q); return i < 0 ? name : [name.slice(0, i), h('mark', {}, name.slice(i, i + q.length)), name.slice(i + q.length)]; };
          body.append(h('div', { class: 'mono-s', style: { margin: '0 0 6px' } }, f.length ? `${f.length} match${f.length === 1 ? '' : 'es'}` : ''));
          if (!f.length) { body.append(h('div', { class: 'empty' }, 'Nobody by that name has chatted since you opened this page.')); return; }
          body.append(h('div', { class: 'rows' }, f.slice(0, 300).map((u) => h('div', { class: 'row', style: { padding: '7px 14px', cursor: 'pointer' }, onclick: () => open(u.login) }, h('div', { class: 'row-text' }, h('b', { style: { 'font-weight': '600' } }, hit(u.name))), h('span', { class: 'mono-s' }, `${u.n} msg${u.n === 1 ? '' : 's'}`)))));
          return;
        }
        const root = body;
        const d = chattersData;
        if (!d) { root.append(h('div', { class: 'empty' }, 'Waiting for chat…')); return; }
        const ago = (ts) => { const sec = Math.round((Date.now() - ts) / 1000); return sec < 60 ? sec + 's' : Math.round(sec / 60) + 'm'; };
        root.append(h('div', { class: 'stats' }, h('div', {}, h('b', {}, String(d.total != null ? d.total : d.users.length)), h('small', {}, 'chatting (5 min)')), h('div', {}, h('b', {}, String(d.perMin)), h('small', {}, 'messages / min'))));
        if (!d.users.length) { root.append(h('div', { class: 'empty' }, 'Nobody has talked yet.')); return; }
        root.append(h('div', { class: 'rows' }, d.users.map((u) => h('div', { class: 'row', title: 'Show their messages', style: { padding: '7px 14px', cursor: 'pointer' }, onclick: () => open(u.login) }, h('div', { class: 'row-text' }, h('b', { style: { 'font-weight': '600' } }, u.name)), h('span', { class: 'mono-s' }, `${u.n} msg${u.n === 1 ? '' : 's'} · ${ago(u.ts)}`)))));
      };
      paintChatters();
      return [root];
    },
    mentions: () => {
      const ago = (ts) => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
      const list = h('div', {});
      async function draw() {
        const all = await BTC.mentions.all();
        list.textContent = '';
        if (!all.length) { list.append(h('div', { class: 'empty' }, 'No mentions yet. When someone @’s you or replies to you, it shows up here.')); return; }
        const hue = (t) => { let x = 0; for (const c of String(t)) x = (x * 31 + c.charCodeAt(0)) % 360; return x; };
        for (const m of all) {
          const me = (m.me || s.music.name || '').toLowerCase().replace(/^@/, '');
          // your name and other @names get a soft chip; plain words stay plain
          const decorate = (part) => {
            if (typeof part !== 'string') return [part];
            return part.split(/(\s+)/).map((w) => {
              const bare = w.replace(/^@/, '').replace(/[,.:!?]+$/, '').toLowerCase();
              if (me && bare === me) return h('span', { class: 'm-me' }, w);
              if (/^@\w{2,25}/.test(w)) return h('span', { class: 'm-at' }, w);
              return w;
            });
          };
          const body = [].concat(...[].concat(rich(m)).map(decorate));
          // mass pings (a wall of usernames) collapse into one line you can open
          const words = (m.text || '').trim().split(/\s+/);
          const mass = words.length >= 8 && words.filter((w) => /^@?\w{3,25}$/.test(w) && !/^[a-z]+$/.test(w) || /_|\d/.test(w)).length / words.length > 0.6;
          const text = h('div', { class: 'm-text' + (mass ? ' is-mass' : '') }, ...body);
          const msgBox = mass
            ? h('div', {}, h('button', { class: 'm-mass', onclick: (e) => { e.currentTarget.remove(); text.classList.remove('is-mass'); } }, `Mass ping · ${words.length} names, including you — show`), text)
            : text;
          if (!body.length || (body.length === 1 && !String(body[0]).trim())) text.append(h('span', { class: 'm-empty' }, 'emote only / no text'));
          list.append(h('div', { class: 'm-card' },
            h('div', { class: 'm-av', style: { background: `hsl(${hue(m.user)} 45% 32%)` } }, String(m.user || '?').slice(0, 1).toUpperCase()),
            h('div', { class: 'm-main' },
              h('div', { class: 'm-head' }, h('b', {}, m.user), m.channel ? h('span', { class: 'm-ch' }, '#' + m.channel) : null, h('span', { class: 'm-time', title: new Date(m.ts).toLocaleString() }, ago(m.ts))),
              msgBox)));
        }
      }
      draw();
      BTC.mentions.onChange(draw);
      return [h('div', { style: { display: 'flex', 'justify-content': 'flex-end', 'margin-bottom': '6px' } }, h('button', { class: 'ghost', onclick: async () => { await BTC.mentions.clear(); draw(); } }, 'Clear all')), list];
    },
    updates: () => [
      (() => {
        const st = h('small', {}, 'You’re on version ' + ((typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : '') + '.');
        const btn = h('button', { class: 'btn sm' }, 'Check for updates');
        btn.onclick = () => {
          if (!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage)) { st.textContent = 'Open this from the extension to check.'; return; }
          btn.disabled = true; st.textContent = 'Checking…';
          chrome.runtime.sendMessage({ type: 'checkUpdate' }, (r) => {
            btn.disabled = false;
            const res = (r && r.status) || 'error';
            if (res === 'update_available') {
              st.textContent = 'Version ' + (r.version || 'new') + ' is ready.';
              btn.textContent = 'Install now'; btn.onclick = () => chrome.runtime.sendMessage({ type: 'applyUpdate' });
            } else st.textContent = res === 'no_update' ? 'You’re up to date.' : res === 'throttled' ? 'Checked too recently. Try again in a few minutes.' : 'Couldn’t check right now. Chrome also updates extensions on its own every few hours.';
          });
        };
        return h('div', { class: 'pause-bar' }, h('div', {}, h('b', {}, 'Updates'), st), btn);
      })(),
      h('div', { class: 'log' },
        h('h3', {}, '1.2.0'),
        h('ul', {},
          h('li', {}, 'Chat: fold long messages, Alt + click to copy, mark my messages, calm the CAPS, striped rows, compact chat, hide “Replying to” lines.'),
          h('li', {}, 'Clutter: hide the welcome line, chat leaderboard, chat badges, “Try Ad-Free”, “Get Bits” and “Viewers Also Watch”.'),
          h('li', {}, 'This Updates tab.')),
        h('h3', {}, '1.1.0'),
        h('ul', {},
          h('li', {}, 'Backup & privacy: sync settings across PCs, export / import, reset everything, delete my data.'),
          h('li', {}, 'Pause Juiced Up on just one tab (Home, or right-click the toolbar icon).'),
          h('li', {}, 'Performance mode: no animated scenes, snow or decorations. Effects also pause in fullscreen.'),
          h('li', {}, 'A note after each update, and a check that tells you when Twitch changes its page.'),
          h('li', {}, 'Scene decorations: Lofi lanterns and lamps, Stargazer sky and sidebar stars, Christmas sidebar lights.')),
        h('h3', {}, '1.0.0'),
        h('ul', {},
          h('li', {}, 'Watch together: YouTube videos in sync, in the stream area of an offline channel, with YouTube-style controls, keyboard shortcuts and quality.'),
          h('li', {}, 'Public jams: rooms anyone with Juiced Up on the same channel can tune in to.'),
          h('li', {}, 'Music rooms: full queue, host scrubber, resume where you left off, volume, Spotify songs played through YouTube.'),
          h('li', {}, 'Friends: see who’s online and which stream they’re watching.'),
          h('li', {}, 'Link previews on hover, and click a reply to jump to the original message.'),
          h('li', {}, 'Dashboard redesign with light and dark mode; message look per theme; drag-and-drop backdrop picture.')),
        h('h3', {}, '0.9.0'),
        h('ul', {},
          h('li', {}, 'Music rooms, Chatters tab, Filters, Mentions inbox, auto-claim channel points.'),
          h('li', {}, '22 themes, Christmas effects, and this window inside Twitch.'))),
    ],
    data: () => {
      const msg = h('p', { class: 'hint data-msg' });
      const pick = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
      pick.addEventListener('change', async () => {
        const f = pick.files[0]; pick.value = '';
        if (!f) return;
        try {
          const j = JSON.parse(await f.text());
          const v = j && j.app === 'juiced-up-twitch' ? j.settings : j;
          if (!v || typeof v !== 'object' || !('themeId' in v)) throw 0;
          s = BTC.settings.merge(v); await BTC.settings.save(s); paintMaster(); render(false);
          msg.textContent = 'Settings imported.';
        } catch { msg.textContent = 'That file isn’t a Juiced Up backup.'; }
      });
      const exportIt = () => {
        const blob = new Blob([JSON.stringify({ app: 'juiced-up-twitch', version: typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : '', saved: new Date().toISOString(), settings: s }, null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'juiced-up-settings.json' }); document.body.append(a); a.click(); a.remove();
        msg.textContent = 'Saved juiced-up-settings.json to your downloads.';
      };
      const resetIt = async () => {
        if (!confirm('Reset every Juiced Up setting to default? Your theme, filters, highlights and hotkeys will be cleared. This can’t be undone (export a backup first if you want).')) return;
        s = await BTC.settings.reset(); paintMaster(); render(false);
      };
      const forget = () => {
        if (!confirm('Delete your Juiced Up data? This removes your rooms and status from the Juiced Up server, gives this browser a new anonymous id, and clears your Mentions inbox. Friends will need to add you again.')) return;
        post({ btc: 'forget' }); msg.textContent = 'Deleting…';
      };
      dataMsg = msg;
      return [
        h('div', { class: 'rows' }, ROWS.filter((r) => r.page === 'data').map((r) => rowEl(r))),
        h('h2', {}, 'Backup'),
        h('div', { class: 'rows' },
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Export settings'), h('small', {}, 'Download everything as a file you can keep or move to another browser.')), h('button', { class: 'ghost', onclick: exportIt }, 'Export')),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Import settings'), h('small', {}, 'Load a Juiced Up backup file. Replaces your current settings.')), h('button', { class: 'ghost', onclick: () => pick.click() }, 'Import'), pick),
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Reset all settings'), h('small', {}, 'Back to how Juiced Up was on install.')), h('button', { class: 'ghost danger', onclick: resetIt }, 'Reset'))),
        msg,
        h('h2', {}, 'Privacy'),
        h('div', { class: 'log privacy' },
          h('p', {}, 'Juiced Up has no accounts and no tracking. Your settings stay in your browser (and in your Chrome account if sync is on).'),
          h('p', {}, h('b', {}, 'Sent to the Juiced Up server'), ' (only when you use these features):'),
          h('ul', {},
            h('li', {}, 'A random id made on your PC, so rooms know who the host is. It isn’t linked to your Twitch account.'),
            h('li', {}, 'Your Twitch username and the channel you’re on, for Friends, the Juicer badge and name paints.'),
            h('li', {}, 'Music and watch-party rooms: the queue, what’s playing and the channel the room belongs to.')),
          h('p', {}, 'Saved room and status data is deleted automatically after 24 hours. Nothing is sold or shared. Song search goes straight from your browser to YouTube / Spotify.')),
        h('div', { class: 'rows' },
          h('div', { class: 'row' }, h('div', { class: 'row-text' }, h('b', {}, 'Delete my data'), h('small', {}, embed ? 'Removes your data from the server now, instead of waiting 24 hours.' : 'Open this window from Twitch to use this.')), h('button', { class: 'ghost danger', disabled: !embed, onclick: forget }, 'Delete'))),
      ];
    },
    themes: () => {
      const rows = ROWS.filter((r) => r.page === 'themes');
      const out = [h('div', { class: 'rows' }, rowEl(rows[0]))];
      for (const g of [...new Set(BTC.themes.list.map((t) => t.group))]) {
        out.push(h('h2', {}, g));
        const grid = h('div', { class: 'themes' });
        for (const t of BTC.themes.list.filter((x) => x.group === g)) {
          grid.append(h('button', {
            class: 'theme' + (t.id === s.themeId ? ' on' : ''),
            onclick: () => save((x) => { x.themeId = t.id; x.accent = ''; }, true),
          }, swatch(t), h('span', { class: 'theme-text' }, h('b', {}, t.name), h('small', {}, t.desc)), h('span', { class: 'radio' })));
        }
        out.push(grid);
      }
      out.push(h('h2', {}, 'Customise'), h('div', { class: 'rows' }, rows.slice(1).map((r) => rowEl(r))));
      return out;
    },
  };

  function renderNav() {
    const nav = $('#nav');
    nav.textContent = '';
    let lastSec = '';
    for (const [id, label, icon, sec] of PAGES) {
      if (sec && sec !== lastSec && !query) nav.append(h('div', { class: 'nav-sec' }, sec));
      lastSec = sec || '';
      const b = h('button', { class: 'nav-item' + (!query && id === page ? ' on' : '') });
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
      b.append(label);
      if (query) {
        const n = ROWS.filter((r) => r.page === id && match(r)).length;
        if (n) b.append(h('span', { class: 'count' }, String(n)));
      }
      b.onclick = () => { page = id; query = ''; $('#search').value = ''; sessionStorage.setItem('btc-page', id); render(true); };
      nav.append(b);
    }
  }

  const match = (r) => (r.title + ' ' + r.desc).toLowerCase().includes(query);

  function render(animate) {
    applyUiAccent();
    renderNav();
    const c = $('#content');
    const top = c.scrollTop;
    c.textContent = '';
    const wrap = h('div', { class: animate ? 'page' : '' });
    if (query) {
      const hits = ROWS.filter(match);
      const themeHits = BTC.themes.list.filter((t) => (t.name + ' ' + t.desc + ' ' + t.group).toLowerCase().includes(query));
      wrap.append(h('h1', {}, 'Search'), h('p', { class: 'lede' }, `${hits.length + themeHits.length} result${hits.length + themeHits.length === 1 ? '' : 's'} for “${query}”`));
      if (hits.length) wrap.append(h('div', { class: 'rows' }, hits.map((r) => rowEl(r, PAGES.find((p) => p[0] === r.page)[1]))));
      if (themeHits.length) {
        wrap.append(h('h2', {}, 'Themes'));
        const grid = h('div', { class: 'themes' });
        for (const t of themeHits) grid.append(h('button', { class: 'theme' + (t.id === s.themeId ? ' on' : ''), onclick: () => save((x) => { x.themeId = t.id; x.accent = ''; }, true) }, swatch(t), h('span', { class: 'theme-text' }, h('b', {}, t.name), h('small', {}, t.desc)), h('span', { class: 'radio' })));
        wrap.append(grid);
      }
    } else {
      const [title, lede] = TITLES[page];
      wrap.append(h('h1', {}, title), h('p', { class: 'lede' }, lede));
      if (extra[page]) wrap.append(...extra[page]());
      else wrap.append(h('div', { class: 'rows' }, ROWS.filter((r) => r.page === page).map((r) => rowEl(r))));
    }
    c.append(wrap);
    c.scrollTop = animate ? 0 : top;
  }

  function paintMaster() {
    $('#enabled').checked = s.enabled;
    $('#masterLabel').textContent = s.enabled ? 'Enabled' : 'Disabled';
    document.body.classList.toggle('off', !s.enabled);
  }

  $('#enabled').addEventListener('change', (e) => save((x) => { x.enabled = e.target.checked; }));
  $('#search').addEventListener('input', (e) => { query = e.target.value.trim().toLowerCase(); render(false); });
  $('#close').addEventListener('click', () => {
    if (embed) window.parent.postMessage({ btc: 'close' }, '*');
    else window.close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && embed) window.parent.postMessage({ btc: 'close' }, '*'); });

  if (embed) {
    window.addEventListener('message', (e) => {
      if (e.source !== window.parent || !e.data) return;
      if (e.data.btc === 'social') { socialData = e.data.data; if (page === 'friends' && !query && paintSocial && !(document.activeElement && document.activeElement.matches('.fr-in, .fr-gname'))) paintSocial(); }
      else if (e.data.btc === 'socialErr') { socialErr = e.data.err; const m = document.querySelector('.fr-msg'); if (m) m.textContent = socialErr || 'Request sent. They need Juiced Up to accept.'; }
      else if (e.data.btc === 'musicState') { musicSnap = e.data.snap; if (page === 'music' && !query && paintMusic) paintMusic(); if (page === 'video' && !query && paintVideo) paintVideo(); }
      else if (e.data.btc === 'forgot') { if (dataMsg) dataMsg.textContent = 'Done. Your data was deleted and this browser has a new id.'; }
      else if (e.data.btc === 'paused') { const b = document.querySelector('.pause-bar .ghost'); if (b) b.textContent = e.data.on ? 'Resume on this tab' : 'Pause on this tab'; }
      else if (e.data.btc === 'lookup') { lookupData = e.data.data; if (page === 'chatters' && !query && lookupPaint) lookupPaint(); }
      else if (e.data.btc === 'chatters') { chattersData = e.data.data; if (page === 'chatters' && !query && paintChatters && !document.querySelector('.content input[type=search]:not(:placeholder-shown)') && !document.querySelector('[data-jt-hist]')) paintChatters(); }
    });
    post({ btc: 'ready' });
  }

  paintMaster();
  render(true);
})();
