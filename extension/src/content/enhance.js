/* Juiced Up Twitch — enhances Twitch's own chat (and 7TV's) in place.
 * Never re-renders messages: it only tags rows with data-attributes and adds small elements,
 * so it can't fight Twitch or 7TV over the layout. */
(function (g) {
  const BTC = g.BTC;

  const SEL = {
    room: '.chat-room__content',
    row: '.chat-line__message, .seventv-message',
    body: '[data-a-target="chat-line-message-body"], .seventv-chat-message-body, [data-a-target="chat-message-text"]',
    user: '.seventv-chat-user-username, [data-a-target="chat-message-username"], .chat-author__display-name',
    chat: '.stream-chat, .chat-shell',
  };

  // the usual chat bots (lowercase logins)
  const BOTS = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'botrix', 'sery_bot', 'commanderroot',
    'streamlabsbot', 'soundalerts', 'pokemoncommunitygame', 'lumiastream', 'coebot', 'ankhbot', 'deepbot', 'vivbot', 'streamcaptainbot', 'dixperbro']);

  const normalize = (t) => (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordsRe = (words) => {
    const w = (words || []).map((x) => x.trim()).filter(Boolean).map(escRe);
    return w.length ? new RegExp(`(^|[^\\w])(${w.join('|')})(?![\\w])`, 'i') : null;
  };

  function rowText(body) {
    const alts = [...body.querySelectorAll('img[alt]')].map((i) => i.alt).join(' ');
    return normalize((body.innerText || body.textContent || '') + ' ' + alts);
  }

  function rowLogin(row, userEl) {
    const a = row.getAttribute('data-a-user') || (row.querySelector('[data-a-user]') || {}).dataset?.aUser;
    if (a) return a.toLowerCase();
    return normalize(userEl ? userEl.textContent : '').replace(/[^a-z0-9_]/g, '');
  }

  function channelName() {
    const p = location.pathname.split('/').filter(Boolean);
    if (!p.length) return '';
    return (p[0] === 'popout' || p[0] === 'moderator' || p[0] === 'embed' ? p[1] : p[0]) || '';
  }

  class Enhancer {
    constructor(me) {
      this.me = (me || '').toLowerCase();
      this.s = null;
      this.recent = new Map();   // normalized text -> { row, count, ts, names }
      this.users = new Map();    // login -> { name, ts, n }
      this.log = new Map();      // login -> { name, msgs: [{ ts, text }] } for this whole session (page load)
      this.stamps = [];          // message times (for msgs/min)
      this.emoteMap = new Map(); // emote name -> image (7TV / BTTV / FFZ / Twitch), learned from chat rows
      BTC.learnedEmotes = this.emoteMap;
      if (BTC.irc) BTC.irc.onMessage((m) => this.fromIrc(m));
      this.queue = new Set();
      this.room = null;
      this.ready = false;        // true once the initial backlog is processed (so old mentions don't ping)
      this.observer = new MutationObserver((muts) => this.onMutations(muts));
    }

    update(s) {
      this.s = s;
      this.kwRe = wordsRe(s.highlights.keywords);
      this.mutedRe = wordsRe(s.filters.mutedWords);
      this.mutedUsers = new Set((s.filters.mutedUsers || []).map((u) => u.toLowerCase().replace(/^@/, '')));
      this.friends = new Set((s.highlights.users || []).map((u) => u.toLowerCase().replace(/^@/, '')));
      this.meRe = this.me ? new RegExp(`(^|[^\\w])@?${escRe(this.me)}(?![\\w])`, 'i') : null;
      if (!s.chat.mergeSpam || !s.enabled) this.unmergeAll();
      if (!s.enabled) document.querySelectorAll('[data-btc-hl],[data-btc-hide],[data-btc-role]').forEach((r) => { r.removeAttribute('data-btc-hl'); r.removeAttribute('data-btc-hide'); r.removeAttribute('data-btc-role'); });
      if (this.room) this.room.querySelectorAll(SEL.row).forEach((r) => { r.removeAttribute('data-btc-done'); this.queue.add(r); });
      this.flushSoon();
    }

    /* ----- attach to the current chat room ----- */
    tick() {
      if (!this.s) return;
      const room = document.querySelector(SEL.room);
      if (room !== this.room) {
        this.observer.disconnect();
        this.room = room;
        this.recent.clear();
        this.ready = false;
        if (room) {
          this.observer.observe(room, { childList: true, subtree: true });
          room.querySelectorAll(SEL.row).forEach((r) => this.queue.add(r));
          this.flushSoon();
          setTimeout(() => { this.ready = true; }, 3000);
        }
      }
    }

    onMutations(muts) {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(SEL.row)) this.queue.add(n);
          else if (n.querySelector) {
            const r = n.closest(SEL.row);
            if (r) this.queue.add(r);
            else n.querySelectorAll(SEL.row).forEach((x) => this.queue.add(x));
          }
        }
      }
      // Style new rows right now (mutation callbacks run before the browser paints). Waiting for the next frame
      // let a raw row show for one frame and then change (merged spam vanishing, folds, colours) = flicker.
      if (this.pending) { cancelAnimationFrame(this.pending); this.pending = null; }
      const rows = [...this.queue]; this.queue.clear();
      for (const r of rows) this.process(r);
    }

    flushSoon() {
      if (this.pending) return;
      this.pending = requestAnimationFrame(() => {
        this.pending = null;
        const rows = [...this.queue];
        this.queue.clear();
        for (const r of rows) this.process(r);
      });
    }

    /* ----- per message ----- */
    process(row, tries = 0) {
      if (!row.isConnected || row.hasAttribute('data-btc-done') || !this.s || !this.s.enabled) return;
      const body = row.querySelector(SEL.body);
      if (!body || !body.childNodes.length) {
        if (tries < 6) setTimeout(() => this.process(row, tries + 1), 60);
        return;
      }
      row.setAttribute('data-btc-done', '');
      const f = this.s.filters, q = this.s.qol;
      const userEl = row.querySelector(SEL.user);
      readableName(row);
      const login = rowLogin(row, userEl);
      const text = rowText(body);
      const raw = body.innerText || '';
      const now = Date.now();

      // ---- filters (mute words / users, bots, !commands)
      let hide = false;
      if (login && this.mutedUsers.has(login)) hide = true;
      else if (this.mutedRe && this.mutedRe.test(raw)) hide = true;
      else if (f.hideBots && login && BOTS.has(login)) hide = true;
      else if (f.hideCommands && /^\s*!/.test(raw)) hide = true;
      if (hide) { row.setAttribute('data-btc-hide', ''); return; }
      row.removeAttribute('data-btc-hide');

      // Chatters / history come from the chat server (irc.js), not from rows. Here we only learn what emotes look like.
      body.querySelectorAll('img').forEach((im) => { const a = im.alt, src = im.currentSrc || im.src; if (a && src && !this.emoteMap.has(a) && EMOTE_HOSTS.test(src)) { if (this.emoteMap.size > 5000) this.emoteMap.clear(); this.emoteMap.set(a, src); } });

      // ---- your own messages
      if (this.s.chat.markMine && login && login === this.me) row.setAttribute('data-btc-mine', ''); else row.removeAttribute('data-btc-mine');

      // ---- SHOUTING: mostly-capital messages (8+ letters) can be shown lowercase
      const letters = raw.replace(/[^A-Za-z]/g, '');
      if (letters.length >= 8 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.8) row.setAttribute('data-btc-caps', ''); else row.removeAttribute('data-btc-caps');

      // ---- "Replying to @x" line
      if (!row.hasAttribute('data-btc-rl')) {
        row.setAttribute('data-btc-rl', '');
        for (const el of row.querySelectorAll('p, div')) { if (el.children.length < 4 && /^\s*Replying to @/i.test(el.textContent || '') && !el.contains(body)) { el.setAttribute('data-btc-replyline', ''); break; } }
      }

      // ---- long messages fold behind "Show more" (measured after layout)
      if (this.s.chat.collapseLong && !row.hasAttribute('data-btc-long') && raw.length > 220) {
        (() => {
          const lh = parseFloat(getComputedStyle(body).lineHeight) || 20;
          if (body.getBoundingClientRect().height <= lh * 5.5 || row.querySelector('.btc-more')) return;   // body is often an inline span: use its box, not scrollHeight
          row.setAttribute('data-btc-long', '');
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'btc-more'; b.textContent = 'Show more';
          b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const open = row.toggleAttribute('data-btc-open'); b.textContent = open ? 'Show less' : 'Show more'; });
          row.append(b);
        })();
      }

      // ---- roles
      const roleImg = q.roleHighlight && row.querySelector('img[alt="Moderator"], img[alt="VIP"], img[alt="Broadcaster"]');
      if (roleImg) row.setAttribute('data-btc-role', roleImg.alt.toLowerCase()); else row.removeAttribute('data-btc-role');

      // ---- keyword / friend highlights
      let hl = null;
      if (login && this.friends.has(login)) hl = 'friend';
      if (this.kwRe && this.kwRe.test(raw)) hl = 'kw';
      if (hl) row.setAttribute('data-btc-hl', hl); else row.removeAttribute('data-btc-hl');

      // ---- mentions: log to the inbox and (optionally) ping
      if (this.ready && this.meRe && login !== this.me && !row.hasAttribute('data-btc-ment')) {
        const all = row.innerText || raw;          // includes "Replying to @you" headers
        if (this.meRe.test(all)) {
          row.setAttribute('data-btc-ment', '');
          if (BTC.mentions) BTC.mentions.add({ me: this.me, ts: now, channel: channelName(), user: userEl ? userEl.textContent.trim() : login, text: raw.trim().slice(0, 300), parts: richParts(body) });
          if (q.mentionSound) this.ping();
        }
      }

      // ---- music invite: BTC-XXXXXXXX in a message becomes a Join button
      const inv = /(?:JUICE|BTC)-([A-HJKMNP-Z2-9]{8})/.exec(raw);
      if (inv && !row.querySelector('.btc-join') && BTC.music) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btc-join'; b.textContent = '♪ Join music room';
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); BTC.music.join(inv[1]); b.textContent = '♪ Joined'; });
        body.append(' ', b);
        if (this.ready && BTC.music.seeInvite) BTC.music.seeInvite(inv[1], userEl ? userEl.textContent.trim() : login);
      }

      // ---- merge duplicate spam (each row is judged once)
      if (row.hasAttribute('data-btc-m')) return;
      row.setAttribute('data-btc-m', '');
      if (!this.s.chat.mergeSpam || !text || text.length > 300) return;
      if (login && login === this.me) return;
      if (this.meRe && this.meRe.test(raw)) return;
      const prev = this.recent.get(text);
      if (prev && prev.row.isConnected && prev.row !== row && now - prev.ts < 30000) {
        prev.count++;
        prev.ts = now;
        if (userEl) prev.names.add(userEl.textContent.trim());
        row.setAttribute('data-btc-dup', '');
        this.renderStack(prev);
      } else {
        this.recent.set(text, { row, count: 1, ts: now, names: new Set(userEl ? [userEl.textContent.trim()] : []) });
        if (this.recent.size > 250) this.recent.delete(this.recent.keys().next().value);
      }
    }

    ping() {
      const now = Date.now();
      if (now - (this.lastPing || 0) < 1500) return;
      this.lastPing = now;
      try {
        const ctx = this.audio || (this.audio = new (g.AudioContext || g.webkitAudioContext)());
        if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator(), gain = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(880, ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.09);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        o.connect(gain).connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.25);
      } catch { /* audio blocked until the page has had a click — fine */ }
    }

    renderStack(rec) {
      const body = rec.row.querySelector(SEL.body);
      if (!body) return;
      let b = rec.row.querySelector('.btc-stack');
      if (!b) { b = document.createElement('span'); b.className = 'btc-stack'; body.append(b); }
      b.textContent = '×' + rec.count;
      const names = [...rec.names];
      b.title = `Sent by ${names.length} people: ` + names.slice(0, 12).join(', ') + (names.length > 12 ? '…' : '');
      b.classList.remove('btc-bump');
      void b.offsetWidth;
      b.classList.add('btc-bump');
    }

    unmergeAll() {
      document.querySelectorAll('[data-btc-dup]').forEach((r) => r.removeAttribute('data-btc-dup'));
      document.querySelectorAll('.btc-stack').forEach((b) => b.remove());
      document.querySelectorAll('[data-btc-m]').forEach((r) => r.removeAttribute('data-btc-m'));
      this.recent.clear();
    }

    /** One message from the chat server: exact, once, including ones hidden by filters. */
    fromIrc(m) {
      if (m.reset) { this.users.clear(); this.log.clear(); this.stamps = []; return; }
      const now = m.ts || Date.now();
      const u = this.users.get(m.login);
      this.users.set(m.login, { login: m.login, name: m.name, ts: now, n: (u ? u.n : 0) + 1 });
      this.stamps.push(now); if (this.stamps.length > 2000) this.stamps.shift();
      let L = this.log.get(m.login);
      if (!L) { if (this.log.size > 5000) this.log.delete(this.log.keys().next().value); L = { name: m.name, msgs: [] }; this.log.set(m.login, L); }
      L.msgs.push({ ts: now, text: m.text.slice(0, 500), parts: this.ircParts(m) }); if (L.msgs.length > 300) L.msgs.shift();
    }
    /** Text + emote images: Twitch emotes from the server's tags, 7TV/BTTV/FFZ by name from what chat has shown. */
    ircParts(m) {
      const cps = Array.from(m.text), marks = new Map();
      if (m.emotes) for (const grp of m.emotes.split('/')) {
        const [id, ranges] = grp.split(':');
        if (!ranges) continue;
        for (const r of ranges.split(',')) { const [a, b] = r.split('-').map(Number); marks.set(a, { end: b, src: `https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/1.0` }); }
      }
      const parts = [];
      let buf = '';
      const flush = () => {
        if (!buf) return;
        buf.split(/(\s+)/).forEach((w) => { const src = this.emoteMap.get(w); if (src) parts.push({ e: src, a: w }); else if (w) { if (typeof parts[parts.length - 1] === 'string') parts[parts.length - 1] += w; else parts.push(w); } });
        buf = '';
      };
      for (let i = 0; i < cps.length && parts.length < 120; i++) {
        const mk = marks.get(i);
        if (mk) { flush(); parts.push({ e: mk.src, a: cps.slice(i, mk.end + 1).join('') }); i = mk.end; continue; }
        buf += cps[i];
      }
      flush();
      return parts;
    }

    /* ----- who's chatting (shown in the settings window's Chatters tab) ----- */
    activeUsers() {
      const cut = Date.now() - 5 * 60 * 1000;
      for (const [k, u] of this.users) if (u.ts < cut) this.users.delete(k);
      return [...this.users.values()].sort((a, b) => b.ts - a.ts);
    }
    /** Everyone seen this session whose name matches `q`, plus one person's messages. */
    lookup(q, login) {
      q = String(q || '').trim().toLowerCase();
      const found = [];
      if (q) for (const [k, L] of this.log) { if (k.includes(q) || L.name.toLowerCase().includes(q)) { found.push({ login: k, name: L.name, n: L.msgs.length, ts: L.msgs[L.msgs.length - 1].ts }); if (found.length >= 60) break; } }
      found.sort((a, b) => b.ts - a.ts);
      const L = login && this.log.get(login);
      return { q, found, user: L ? { login, name: L.name, msgs: L.msgs.slice() } : null };
    }
    snapshot() {
      const cut = Date.now() - 60000;
      const act = this.activeUsers();
      return { total: act.length, users: act.slice(0, 500).map((u) => ({ name: u.name, login: u.login, ts: u.ts, n: u.n })), perMin: this.stamps.filter((t) => t > cut).length };
    }
  }

  /* A message as text + emote pieces, so the settings window can show emotes (Twitch, 7TV, BTTV, FFZ).
   * Only emote images from those CDNs are kept; everything else stays plain text. */
  const EMOTE_HOSTS = /^https:\/\/(static-cdn\.jtvnw\.net|cdn\.7tv\.app|cdn\.betterttv\.net|cdn\.frankerfacez\.com)\//;
  function richParts(body) {
    const parts = [];
    let len = 0;
    const walk = (n) => {
      if (len > 400 || parts.length > 80) return;
      if (n.nodeType === 3) { const t = n.nodeValue; if (t) { parts.push(t); len += t.length; } return; }
      if (n.nodeType !== 1) return;
      if (n.tagName === 'IMG') {
        const src = n.currentSrc || n.src || '';
        if (EMOTE_HOSTS.test(src)) { parts.push({ e: src, a: (n.alt || '').slice(0, 40) }); len += 2; }
        else if (n.alt) parts.push(n.alt);
        return;
      }
      if (n.matches && n.matches('.seventv-emote-box, [class*="emote"]') && n.querySelector('img')) {
        const img = n.querySelector('img');                        // stacked/zero-width 7TV emotes: keep the base one
        walk(img); return;
      }
      n.childNodes.forEach(walk);
    };
    walk(body);
    return parts;
  }
  BTC.richParts = richParts;
  BTC.rowLogin = rowLogin;

  /* Light themes: Twitch only darkens name colours in ITS light mode, so on our light themes white/pastel names
   * vanish. Darken any name that's too pale (same hue), and give the original back on dark themes. */
  const NAME_SEL = '.chat-author__display-name, .chat-author__intl-login, .seventv-chat-user-username, [data-a-target="chat-message-username"]';
  const toRgb = (c) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c); return m ? [+m[1], +m[2], +m[3]] : null; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  function darken(rgb) {
    let [r, g, b] = rgb.map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) { const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min); h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    // step lightness down until the name has ~4.5:1 contrast on a white background
    for (let L = Math.min(l, 0.6); L >= 0.12; L -= 0.04) {
      const q = L < 0.5 ? L * (1 + s) : L + s - L * s, p = 2 * L - q;
      const hue = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
      const out = [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((v) => Math.round(v * 255));
      if (lum(out) <= 0.18) return `rgb(${out.join(',')})`;
    }
    return 'rgb(40,40,48)';
  }
  function readableName(row) {
    const light = document.documentElement.classList.contains('btc-light');
    row.querySelectorAll(NAME_SEL).forEach((el) => {
      if (!light) { if (el.dataset.btcC != null) { el.style.color = el.dataset.btcC; delete el.dataset.btcC; } return; }
      if (el.dataset.btcC != null) return;
      const cs = getComputedStyle(el);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '')) return;   // 7TV paints: leave them
      const rgb = toRgb(cs.color);
      if (!rgb || lum(rgb) <= 0.18) return;
      el.dataset.btcC = el.style.color || '';
      el.style.setProperty('color', darken(rgb), 'important');
    });
  }
  BTC.readableName = readableName;

  BTC.Enhancer = Enhancer;
  BTC.SEL = SEL;
})(globalThis);
