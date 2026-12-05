/* Juiced Up Twitch — Juicer badges and name paints in chat (like 7TV's cosmetics).
 *
 * Everyone with the extension announces "I'm here" on the channel they're watching: their Twitch login plus the badges
 * (max 3) and paints (max 3) they picked in Appearance. It's a retained message on the bus (see shared/bus.js), so anyone
 * opening the channel gets the whole list at once. Each extension then decorates those people's names in chat.
 * Turn off "Show my Juicer badge" to stop announcing. */
(function (g) {
  const BTC = g.BTC;
  const C = BTC.cosmetics;
  const me = ((document.cookie.match(/(?:^|;\s*)login=([^;]+)/) || [])[1] || '').toLowerCase();
  const juicers = new Map();          // login -> { ts, b: [badge ids], p: [paint ids] }
  let ch = '', unsub = null, lastPost = 0, show = true, announce = true, mine = { b: ['juicer'], p: [] };
  C.injectCss();

  const channelNow = () => (BTC.music && BTC.music.channel ? BTC.music.channel() : '');
  const fresh = (j) => !!j && Date.now() - j.ts < 20 * 60 * 1000;
  const isJuicer = (login) => fresh(juicers.get(login));

  function hello() {
    if (!announce || !me || !ch) return;
    lastPost = Date.now();
    juicers.set(me, { ts: Date.now(), ...mine });
    BTC.bus.pub(`users/${ch}/${me}`, { u: me, ts: Date.now(), b: mine.b, p: mine.p }, true);   // retained
  }

  function connect(prev) {
    if (unsub) { unsub(); unsub = null; }
    if (prev && me && announce) BTC.bus.pub(`users/${prev}/${me}`, null, true);   // left that channel: take our name off it
    juicers.clear();
    if (!ch) return;
    unsub = BTC.bus.sub(`users/${ch}/+`, (d) => {
      const u = String(d.u || '').toLowerCase();
      if (!/^[a-z0-9_]{2,25}$/.test(u) || !d.ts || Date.now() - d.ts > 20 * 60 * 1000) return;
      const before = juicers.get(u), next = { ts: d.ts, b: Array.isArray(d.b) && !d.b.includes('juicer') ? [] : ['juicer'], p: C.clean(d.p, C.PAINTS) };
      juicers.set(u, next);
      if (!fresh(before) || JSON.stringify([before.b, before.p]) !== JSON.stringify([next.b, next.p])) sweep(true);
    });
    hello();
  }

  /** Decorate every juicer's name (rows are re-checked when someone's look changes). */
  function sweep(all) {
    const rows = document.querySelectorAll(all ? BTC.SEL.row : `:is(${BTC.SEL.row}):not([data-jt-b])`);
    rows.forEach((row) => {
      const userEl = row.querySelector(BTC.SEL.user);
      if (!userEl) return;
      const login = (BTC.rowLogin ? BTC.rowLogin(row, userEl) : userEl.textContent.trim()).toLowerCase();
      const j = show && login ? juicers.get(login) : null;
      const want = fresh(j) ? j : { b: [], p: [] };
      const sig = want.b.join(',');
      if ((row.dataset.jtB || '') !== sig) {
        row.querySelectorAll('.jt-badge').forEach((x) => x.remove());
        if (want.b.length) {
          const anchor = userEl.closest('.chat-line__username-container, .seventv-chat-user, .chat-line__username') || userEl;
          const list = anchor.querySelector('.chat-line__message--badges, .seventv-chat-user-badge-list');
          const frag = document.createDocumentFragment();
          want.b.forEach((id) => { const el = C.badgeEl(id); if (el) frag.append(el); });
          if (list) list.append(frag); else anchor.parentElement.insertBefore(frag, anchor);
        }
        row.dataset.jtB = sig;
      }
      // paint the name (7TV's own paint is left alone when this person has none from us)
      const nameEl = row.querySelector('.chat-author__display-name, .seventv-chat-user-username span, .seventv-chat-user-username') || userEl;
      if (want.p.length || nameEl.dataset.jtp) C.paint(nameEl, want.p);
      row.setAttribute('data-jt-b', '');
    });
  }

  function load(s) {
    const nextAnn = !s || !s.qol || s.qol.juicerBadge !== false;
    const c = (s && s.cosmetics) || {};
    const nextMine = { b: c.badge === false ? [] : ['juicer'], p: C.clean(c.paints, C.PAINTS) };
    const changed = nextAnn !== announce || JSON.stringify(nextMine) !== JSON.stringify(mine);
    announce = nextAnn; mine = nextMine; show = !s || s.enabled !== false;
    if (!changed) return;
    if (announce) hello();
    else { juicers.delete(me); if (me && ch) BTC.bus.pub(`users/${ch}/${me}`, null, true); }
    sweep(true);
  }

  BTC.settings.load().then(load); BTC.settings.onChange(load);
  setInterval(() => {
    const c = channelNow();
    if (c !== ch) { const prev = ch; ch = c; connect(prev); }
    if (ch && Date.now() - lastPost > 4 * 60 * 1000) hello();
    sweep(false);
  }, 1000);

  BTC.juicers = { isJuicer, list: () => [...juicers.keys()].filter(isJuicer), get: (u) => juicers.get(u) };
})(globalThis);
