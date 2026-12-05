/* Juiced Up Twitch — content entry: themes Twitch's own chat, backdrops, Christmas, the settings window, and the enhancer. */
(async function () {
  const BTC = globalThis.BTC;
  // "Pause on this tab" (toolbar right-click / dashboard): lives in this tab's sessionStorage only
  const paused = () => sessionStorage.getItem('jt-paused') === '1';
  const withPause = (v) => (paused() ? { ...v, enabled: false } : v);
  let s = withPause(await BTC.settings.load());

  const cookieLogin = (document.cookie.match(/(?:^|;\s*)login=([^;]+)/) || [])[1] || '';
  const enhancer = new BTC.Enhancer(cookieLogin);
  const amb = new BTC.Ambient();
  const configureMusic = () => BTC.music && BTC.music.configure({ relay: s.music.relay, name: s.music.name || cookieLogin });
  configureMusic();

  const theme = () => BTC.themes.get(s.themeId);
  // All-of-Twitch + a "stream" backdrop only makes sense while a stream is playing. Off-stream pages (offline channel
  // home, directory…) get the theme's solid colours instead of see-through panels over Twitch's channel colour.
  let noVideo = false;
  const view = () => (noVideo && s.scope === 'whole' && BTC.themes.effective(theme(), s).backdrop === 'stream' ? { ...s, backdrop: 'none' } : s);
  const eff = () => BTC.themes.effective(theme(), view());

  /* ---------- what the backdrop shows ---------- */
  function streamVideo() {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      if (v.readyState < 2 || !v.videoWidth) continue;
      const a = v.clientWidth * v.clientHeight;
      if (a > area) { area = a; best = v; }
    }
    return best;
  }
  function channelAvatar() {
    const img = document.querySelector('.channel-info-content img.tw-image-avatar, img.tw-image-avatar[src*="profile_image"]');
    return img && img.src ? img.src.replace(/-\d+x\d+\./, '-300x300.') : null;
  }
  amb.setSource(() => {
    if (eff().backdrop === 'image') return s.backdropUrl ? { url: s.backdropUrl, res: 480 / (1 + s.backdropBlur / 3) } : null;
    const v = !amb.tainted && streamVideo();
    if (v) return { el: v };
    const url = channelAvatar();
    return url ? { url, res: 40 } : null;
  });

  /* ---------- classes + generated stylesheet ---------- */
  function applyTheme() {
    const t = theme(), e = eff(), html = document.documentElement, on = s.enabled;
    const set = (cls, v) => html.classList.toggle(cls, !!v);
    const themed = !!(t.c || s.accent || BTC.themes.fontKey(t, s));

    set('btc-on', on && themed);
    set('btc-scope-chat', on && s.scope !== 'whole');
    set('btc-scope-whole', on && s.scope === 'whole');
    set('btc-light', on && t.mode === 'light');
    set('btc-bold', on && t.bold);
    set('btc-type-cinema', on && t.type === 'cinema');
    set('btc-backdrop', on && e.backdrop !== 'none');
    set('btc-scene', on && e.backdrop === 'scene');
    set('btc-xmas', on && t.xmas);
    set('btc-font', on && BTC.themes.fontKey(t, s));
    set('btc-fs', on && s.chat.fontSize > 0);
    set('btc-hide-bits', on && s.chat.hideBits);
    set('btc-hide-highlights', on && s.chat.hideHighlights);
    set('btc-hide-points', on && s.chat.hidePoints);
    set('btc-hide-recs', on && s.chat.hideRecs);
    set('btc-hide-notices', on && s.chat.hideNotices);
    for (const [k, cls] of [['zebra', 'btc-zebra'], ['compact', 'btc-compact'], ['tameCaps', 'btc-tamecaps'], ['markMine', 'btc-markmine'], ['hideReplyLine', 'btc-hide-replyline'], ['hideWelcome', 'btc-hide-welcome'], ['hideAdFree', 'btc-hide-adfree'], ['hideGetBits', 'btc-hide-getbits'], ['hideLeaderboard', 'btc-hide-leaderboard'], ['hideAlsoWatch', 'btc-hide-alsowatch'], ['hideBadges', 'btc-hide-badges']]) set(cls, on && s.chat[k]);
    set('btc-role', on && s.qol.roleHighlight);
    for (const l of ['flat', 'cards', 'lines', 'glass']) set('btc-look-' + l, on && e.look === l);

    let style = document.getElementById('btc-theme');
    if (!style) {
      style = document.createElement('style');
      style.id = 'btc-theme';
      (document.head || document.documentElement).append(style);
    }
    if (!on) { style.textContent = ''; syncDecor(); return; }
    if (s.chat.fontSize > 0) html.style.setProperty('--btc-fs', s.chat.fontSize + 'px'); else html.style.removeProperty('--btc-fs');
    style.textContent = BTC.themes.buildCss(t, view());
    syncDecor();
  }

  /* ---------- decorations: backdrop layers, accent from the stream, Christmas ---------- */
  let chatLayer = null, pageLayer = null, hostOn = false, scene = null;
  const xmas = { chatGarland: null, videoGarland: null, chatSnow: null, pageSnow: null };

  function kill(key) { if (xmas[key]) { xmas[key].destroy(); xmas[key] = null; } }
  function relative(el) { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; }

  // performance mode: no animated scenes, snow or decorations (also while a video is fullscreen)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const perf = () => s.perf === 'on' || (s.perf !== 'off' && reduce.matches) || !!document.fullscreenElement;
  function syncDecor() {
    const t = theme(), on = s.enabled, lite = perf();
    const e = lite && eff().backdrop === 'scene' ? { ...eff(), backdrop: 'none' } : eff();
    document.documentElement.classList.toggle('btc-perf', on && lite);
    const chat = document.querySelector('.stream-chat, .chat-shell');

    // backdrop behind chat (chat scope) or behind the page (whole scope)
    // animated scene themes: their own canvas inside chat (never the stream/image layer)
    // scene art always lives behind chat; "All of Twitch" only recolours the rest of the site
    const pageMode = false;
    const sceneId = on && e.backdrop === 'scene' && (pageMode ? document.body : chat) ? (t.scene || 'stargazer') : '';
    const host = pageMode ? document.body : chat;
    if (scene && (scene.id !== sceneId || scene.canvas.parentElement !== host || scene.fixed !== pageMode)) { scene.destroy(); scene = null; }
    if (sceneId && !scene) { if (!pageMode) relative(chat); scene = new BTC.Scene(host, sceneId, { fixed: pageMode }); scene.id = sceneId; }
    document.documentElement.dataset.btcDecor = on && e.backdrop === 'scene' ? (t.scene || 'stargazer') : '';
    const bd = on && e.backdrop !== 'none' && e.backdrop !== 'scene';
    const img = e.backdrop === 'image';                 // your own picture always stays inside chat
    const wantChat = bd && (s.scope !== 'whole' || img) && chat;
    if (chatLayer && (!wantChat || chatLayer.parentElement !== chat)) { amb.detach(chatLayer); chatLayer = null; }
    if (wantChat && !chatLayer) chatLayer = amb.attach(chat);
    const wantPage = bd && s.scope === 'whole' && !img && document.body;
    if (pageLayer && !wantPage) { amb.detach(pageLayer); pageLayer = null; }
    if (wantPage && !pageLayer) pageLayer = amb.attach(document.body, true);

    // accent follows the stream
    const wantHost = on && !!t.live && !s.accent;
    if (wantHost && !hostOn) { amb.addHost(document.documentElement); hostOn = true; }
    if (!wantHost && hostOn) { amb.removeHost(document.documentElement); hostOn = false; }
    amb.setLockAccent(!!s.accent);

    // Christmas: small lights in chat, a string on the video's bottom edge (whole page), snow BEHIND the content
    const x = on && t.xmas;
    if (xmas.forTheme !== t.id) { kill('chatGarland'); kill('videoGarland'); kill('chatSnow'); xmas.forTheme = t.id; }   // each festive theme has its own bulbs / particles
    const whole = x && s.scope === 'whole';
    if (x && chat) {
      relative(chat);
      if (!xmas.chatGarland || xmas.chatGarland.canvas.parentElement !== chat) {
        kill('chatGarland');
        xmas.chatGarland = new BTC.Garland(chat, { top: 0, height: 21, sag: 3, scale: 0.72, gap: 20, colors: t.bulbs, wire: t.wire });
      }
    } else kill('chatGarland');

    // hangs from the video's bottom edge: the strip right under the player, bulbs pointing down
    const strip = whole && document.querySelector('.video-player__container, .video-player') && document.querySelector('.channel-info-content');   // only under a real player
    if (strip) {
      relative(strip);
      if (!xmas.videoGarland || xmas.videoGarland.canvas.parentElement !== strip) {
        kill('videoGarland');
        xmas.videoGarland = new BTC.Garland(strip, { top: -1, height: 19, sag: 2, scale: 0.64, gap: 22, colors: t.bulbs, wire: t.wire });
      }
    } else kill('videoGarland');

    if (x && chat && s.chat.snow && !lite) {
      if (!xmas.chatSnow || xmas.chatSnow.canvas.parentElement !== chat) { kill('chatSnow'); xmas.chatSnow = new BTC.Snow(chat, { small: true, cls: 'btc-snow-chat', ember: !!t.embers }); }
    } else kill('chatSnow');
    kill('pageSnow');   // page-level snow needed see-through pages, which broke offline channel pages; snow lives in chat

  }

  /* ---------- movable, resizable settings window (like 7TV's) ---------- */
  const hasRuntime = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL;
  let win = null;

  function dragger(handle, onMove, onStart) {
    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      const start = onStart();
      win.classList.add('btc-dragging');           // so the iframe can't swallow the mouse while dragging
      const move = (ev) => onMove(start, ev.clientX - sx, ev.clientY - sy);
      const up = () => {
        document.removeEventListener('mousemove', move, true);
        document.removeEventListener('mouseup', up, true);
        win && win.classList.remove('btc-dragging');
        if (win) sessionStorage.setItem('btc-win', JSON.stringify({ x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.offsetHeight }));
      };
      document.addEventListener('mousemove', move, true);
      document.addEventListener('mouseup', up, true);
    });
  }

  function openSettings() {
    if (win || !hasRuntime) return;
    const saved = JSON.parse(sessionStorage.getItem('btc-win') || 'null');
    const w = Math.min(saved ? saved.w : 880, innerWidth - 16), h = Math.min(saved ? saved.h : 600, innerHeight - 16);
    win = document.createElement('div');
    win.className = 'btc-win';
    win.style.cssText = `width:${w}px;height:${h}px;left:${Math.max(0, Math.min(innerWidth - 120, saved ? saved.x : (innerWidth - w) / 2))}px;top:${Math.max(0, Math.min(innerHeight - 40, saved ? saved.y : (innerHeight - h) / 2))}px`;
    const frame = document.createElement('iframe');
    frame.src = chrome.runtime.getURL('src/settings/settings.html?embed=1');
    frame.title = 'Juiced Up Twitch settings';
    const grab = document.createElement('div'); grab.className = 'btc-grab'; grab.title = 'Drag to move';
    const grip = document.createElement('div'); grip.className = 'btc-grip';
    win.append(frame, grab, grip);
    document.body.append(win);
    win._frame = frame;

    dragger(grab, (st, dx, dy) => {
      win.style.left = Math.min(innerWidth - 120, Math.max(-win.offsetWidth + 160, st.x + dx)) + 'px';
      win.style.top = Math.min(innerHeight - 40, Math.max(0, st.y + dy)) + 'px';
    }, () => ({ x: win.offsetLeft, y: win.offsetTop }));
    dragger(grip, (st, dx, dy) => {
      win.style.width = Math.max(560, Math.min(innerWidth - win.offsetLeft - 4, st.w + dx)) + 'px';
      win.style.height = Math.max(380, Math.min(innerHeight - win.offsetTop - 4, st.h + dy)) + 'px';
    }, () => ({ w: win.offsetWidth, h: win.offsetHeight }));
  }
  function closeSettings() { if (win) { win.remove(); win = null; } }
  BTC.toggleSettings = () => (win ? closeSettings() : openSettings());

  const toFrame = (msg) => { if (win && win._frame && win._frame.contentWindow) win._frame.contentWindow.postMessage(msg, '*'); };
  const pushMusic = () => toFrame({ btc: 'musicState', snap: BTC.music.snapshot() });
  const pushChatters = () => toFrame({ btc: 'chatters', data: enhancer.snapshot() });
  const pushSocial = () => { if (BTC.friends) toFrame({ btc: 'social', data: BTC.friends.snapshot() }); };
  if (BTC.music) BTC.music.onChange(pushMusic);
  if (BTC.friends) BTC.friends.onChange(pushSocial);
  window.addEventListener('message', (e) => {
    if (!(win && win._frame && e.source === win._frame.contentWindow && e.data)) return;
    const d = e.data;
    if (d.btc === 'close') closeSettings();
    else if (d.btc === 'ready') { pushMusic(); pushChatters(); pushSocial(); }
    else if (d.btc === 'social' && BTC.friends) { const err = BTC.friends.handle(d.op, d.arg); toFrame({ btc: 'socialErr', err: err || '' }); pushSocial(); }
    else if (d.btc === 'music' && BTC.music) BTC.music.handle(d.cmd, d.arg);
    else if (d.btc === 'pause') togglePause();
    else if (d.btc === 'forget') forgetMe();
    else if (d.btc === 'lookup') toFrame({ btc: 'lookup', data: enhancer.lookup(d.q, d.login) });
  });
  setInterval(() => { if (win) { pushChatters(); pushMusic(); } }, 2000);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });

  // the toolbar icon asks the page to open/close the window (background.js falls back to a normal window off-Twitch)
  if (hasRuntime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((m, _s, reply) => {
      if (m && m.btc === 'pause') { togglePause(); reply && reply({ ok: true }); return; }
      if (m && m.btc === 'toggle') { win ? closeSettings() : openSettings(); reply && reply({ ok: true }); }
    });
  }

  function syncOpener() {
    if (!hasRuntime || document.querySelector('.btc-open')) return;
    const gear = document.querySelector('[data-a-target="chat-settings"]');
    if (!gear) return;
    const b = document.createElement('button');
    b.className = 'btc-open';
    b.type = 'button';
    b.title = 'Juiced Up Twitch';
    b.setAttribute('aria-label', 'Juiced Up Twitch settings');
    b.textContent = 'B';
    b.addEventListener('click', openSettings);
    gear.before(b);   // inside the gear's own group so Twitch's button row keeps its three-part structure
  }

  /* ---------- clutter Twitch gives no stable hook for: find it by its text ---------- */
  function markByText() {
    if (!s.enabled) return;
    if (s.chat.hideAdFree) document.querySelectorAll('nav button, nav a').forEach((b) => { if (!b.dataset.btcAdfree && /ad-free|turbo/i.test(b.textContent || '')) b.dataset.btcAdfree = '1'; });
    if (s.chat.hideAlsoWatch) document.querySelectorAll('.side-nav-section').forEach((sec) => { if (/viewers also watch/i.test((sec.querySelector('h2, h3, p') || {}).textContent || sec.getAttribute('aria-label') || '')) sec.dataset.btcAlsowatch = '1'; });
    if (s.chat.hideWelcome) document.querySelectorAll('.chat-line__status, [data-a-target="chat-welcome-message"]').forEach((l) => { if (/welcome to the chat room/i.test(l.textContent || '')) l.dataset.btcWelcome = '1'; });
  }

  /* ---------- Alt+click a chat message to copy it (emotes as their names) ---------- */
  document.addEventListener('click', (e) => {
    if (!e.altKey || !s.enabled || !s.chat.altCopy) return;
    const row = e.target.closest && e.target.closest(BTC.SEL.row);
    const body = row && row.querySelector(BTC.SEL.body);
    if (!body) return;
    e.preventDefault(); e.stopPropagation();
    const walk = (n) => n.nodeType === 3 ? n.textContent : n.nodeName === 'IMG' ? (n.alt || '') : [...n.childNodes].map(walk).join('');
    const text = walk(body).replace(/\s+/g, ' ').trim();
    navigator.clipboard.writeText(text).then(() => { row.setAttribute('data-btc-copied', ''); setTimeout(() => row.removeAttribute('data-btc-copied'), 900); }).catch(() => {});
  }, true);

  /* ---------- small note in the corner ---------- */
  function note(title, sub, action) {
    const t = document.createElement('div');
    t.className = 'jt-toast jt-note';
    t.innerHTML = `<span class="jt-tic">🧃</span><div><b></b><small></small></div>${action ? '<button class="jt-tact"></button>' : ''}<button class="jt-tx" title="Dismiss" aria-label="Dismiss">✕</button>`;
    t.querySelector('b').textContent = title; t.querySelector('small').textContent = sub || '';
    if (action) { const a = t.querySelector('.jt-tact'); a.textContent = action[0]; a.onclick = () => { t.remove(); action[1](); }; }
    t.querySelector('.jt-tx').onclick = () => t.remove();
    document.body.append(t); if (BTC.dockTop) BTC.dockTop(t); setTimeout(() => t.remove(), 12000);
  }

  function togglePause() {
    sessionStorage.setItem('jt-paused', paused() ? '0' : '1');
    BTC.settings.load().then((v) => { s = withPause(v); applyTheme(); enhancer.update(s); tick(); });
    note(paused() ? 'Juiced Up paused on this tab' : 'Juiced Up is back on', paused() ? 'Twitch looks normal here until you resume or close the tab.' : '', paused() ? ['Resume', togglePause] : null);
    toFrame({ btc: 'paused', on: paused() });
  }

  /* ---------- delete my data: server copies + this browser's id and inbox ---------- */
  function forgetMe() {
    try { BTC.bus.send({ op: 'forget' }); } catch { /* offline: retained data still expires in 24h */ }
    setTimeout(() => { localStorage.removeItem('jt-cid'); BTC.mentions.clear(); toFrame({ btc: 'forgot' }); }, 800);
  }

  /* ---------- what's new after an update ---------- */
  const hasStore = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  if (hasStore) chrome.storage.local.get('jtUpdated').then((o) => {
    if (!o || !o.jtUpdated) return;
    chrome.storage.local.remove('jtUpdated');
    setTimeout(() => note(`Juiced Up updated to ${o.jtUpdated}`, 'New features and fixes.', ['What’s new', () => { chrome.storage.local.set({ jtOpenPage: 'updates' }); openSettings(); }]), 2500);
  }).catch(() => {});

  /* ---------- Twitch layout self-check ---------- */
  // Twitch changes its page often. If parts we hook into vanish, record it (shown on the dashboard) instead of failing silently.
  const PARTS = [['Chat', '.stream-chat, .chat-shell, [data-test-selector="chat-room-component-layout"]'], ['Chat box', '[data-a-target="chat-input"], .chat-input'], ['Top bar', 'nav, .top-nav'], ['Chat settings button', '[data-a-target="chat-settings"]']];
  let missSince = {};
  function selfCheck() {
    if (!hasStore || !/^\/[\w]+\/?$/.test(location.pathname) || location.pathname.startsWith('/directory')) return;   // channel pages only
    if (!document.querySelector('.channel-root, [data-a-target="video-player"], .stream-chat')) return;
    const now = Date.now(), missing = [];
    for (const [name, sel] of PARTS) {
      if (document.querySelector(sel)) { delete missSince[name]; continue; }
      missSince[name] = missSince[name] || now;
      if (now - missSince[name] > 20000) missing.push(name);
    }
    chrome.storage.local.set({ jtHealth: { ts: now, missing, v: chrome.runtime.getManifest().version } }).catch(() => {});
    if (missing.length && !selfCheck.warned) { selfCheck.warned = true; console.warn('[Juiced Up] Twitch layout changed, can’t find:', missing.join(', ')); }
  }
  setInterval(selfCheck, 10000);

  /* ---------- auto-claim channel points ---------- */
  function autoClaim() {
    if (!s.enabled || !s.qol.autoClaim) return;
    const b = document.querySelector('.claimable-bonus__icon, [aria-label="Claim Bonus"]');
    if (b) (b.closest('button') || b).click();
  }

  /* ---------- wiring ---------- */
  function tick() { syncDecor(); markByText(); enhancer.tick(); document.querySelectorAll('.btc-open').forEach((b) => b.remove()); }

  /** Juiced Up's own UI colour (🎵 panel, player, video controls), set in Appearance → Dashboard colour. */
  function applyUiAccent() {
    const c = /^#[0-9a-f]{6}$/i.test(s.uiAccent || '') ? s.uiAccent : '#F54E00';
    const n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    const r = document.documentElement.style;
    r.setProperty('--jt-accent', c); r.setProperty('--jt-on-accent', lum > 0.62 ? '#141412' : '#ffffff');
  }
  applyUiAccent();
  BTC.settings.onChange((next) => { s = withPause(next); applyUiAccent(); applyTheme(); enhancer.update(s); configureMusic(); });

  enhancer.update(s);
  applyTheme();
  setInterval(() => { const nv = !streamVideo(); if (nv !== noVideo) { noVideo = nv; applyTheme(); } }, 1500);
  tick();
  setInterval(tick, 1000);
  setInterval(autoClaim, 6000);
})();
