/* Juiced Up Twitch — Listening rooms.
 *
 * A host starts a room → gets a code → shares it in chat → everyone who joins hears the same song at the same moment.
 * Anyone in the room can add songs to the shared queue (YouTube, YouTube Music, Spotify links).
 *
 * How it works (no server of ours):
 *  - Messages travel over a free public MQTT broker (shared/bus.js). The room code IS the topic.
 *  - The HOST's player is the source of truth. It broadcasts { track, playing, position, timestamp } whenever something
 *    changes. Listeners compute where the host "should be" now and seek if they drift more than ~3 seconds.
 *  - Each person plays the song in their own browser through the official YouTube/Spotify embed. Nothing is streamed
 *    through us, and no audio ever leaves the embed.
 *  - YouTube is fully synced. Spotify's embed can't be remote-controlled, so Spotify items sync the TRACK only
 *    (everyone presses play; non-logged-in users get 30-second previews). */
(function (g) {
  const BTC = g.BTC;
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const YT = 'https://www.youtube.com';
  const MAX_QUEUE = 200;      // host keeps the whole queue
  const SHOW_QUEUE = 10;
  const REACTS = ['🔥', '💀', '❤️', '😂', '👏', '🕺'];      // listeners get the next 10 (relay messages must stay small)
  const slim = (q) => ({ id: q.id, src: q.src, ref: q.ref, kind: q.kind, title: q.title, by: q.by, thumb: q.src === 'yt' ? '' : q.thumb });

  const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHA[b % ALPHA.length]).join('');
  const topicOf = (code) => 'btcmusic-' + code.toLowerCase();

  /* ---------- links ---------- */
  function parseLink(text) {
    text = (text || '').trim();
    let u;
    try { u = new URL(/^https?:/i.test(text) ? text : 'https://' + text); } catch { return null; }
    const h = u.hostname.replace(/^(www|m)\./, '');
    if (h === 'youtu.be') { const id = u.pathname.slice(1, 12); return /^[\w-]{11}$/.test(id) ? { src: 'yt', ref: id } : null; }
    if (h === 'youtube.com' || h === 'music.youtube.com') {
      const list = u.searchParams.get('list');
      // a playlist page, or a song opened from a playlist with the whole list wanted (?list= without &v= or /playlist)
      if (list && /^[\w-]{10,64}$/.test(list) && (u.pathname === '/playlist' || !u.searchParams.get('v'))) return { src: 'yt', kind: 'playlist', ref: list, many: true };
      let id = u.searchParams.get('v');
      const m = /^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname);
      if (!id && m) id = m[1];
      return id && /^[\w-]{11}$/.test(id) ? { src: 'yt', ref: id } : null;
    }
    if (h === 'open.spotify.com') {
      const m = /\/(track|album|playlist|episode)\/([A-Za-z0-9]{22})/.exec(u.pathname);
      return m ? { src: 'sp', kind: m[1], ref: m[2], many: m[1] === 'playlist' || m[1] === 'album' } : null;
    }
    return null;
  }

  function bgFetch(url) {
    return new Promise((res) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && chrome.runtime.id) {
          chrome.runtime.sendMessage({ type: 'fetch', url }, (r) => res(chrome.runtime.lastError || !r || !r.ok ? null : r.data));
          return;
        }
      } catch { /* fall through */ }
      fetch(url).then((r) => (r.ok ? r.json() : null)).then(res).catch(() => res(null));
    });
  }

  async function metaFor(link) {
    if (link.src === 'yt') {
      const d = await bgFetch(`${YT}/oembed?url=${encodeURIComponent(YT + '/watch?v=' + link.ref)}&format=json`);
      return { title: (d && d.title) || 'YouTube video', thumb: `https://i.ytimg.com/vi/${link.ref}/mqdefault.jpg` };
    }
    // Spotify can't be remote-controlled, so find the same song on YouTube and play THAT (fully synced for everyone)
    if (link.kind === 'track') {
      const r = await bgMessage({ type: 'spotify', ref: link.ref });
      if (r && r.ref) return { src: 'yt', ref: r.ref, kind: '', title: r.artist ? `${r.title} · ${r.artist}` : r.title, thumb: r.image || `https://i.ytimg.com/vi/${r.ref}/mqdefault.jpg` };
    }
    const d = await bgFetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${link.kind}/${link.ref}`)}`);
    if (link.kind === 'track' && d && d.title) return { src: 'q', ref: link.ref, kind: '', title: d.title, thumb: d.thumbnail_url || '' };   // look it up on YouTube when it plays
    return { title: (d && d.title) || 'Spotify ' + link.kind, thumb: (d && d.thumbnail_url) || '' };
  }

  function bgMessage(msg) {
    return new Promise((res) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && chrome.runtime.id) {
          chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError || !r || !r.ok ? null : r.data));
          return;
        }
      } catch { /* fall through */ }
      res(null);
    });
  }

  const QUALS = [['auto', 'Auto'], ['hd2160', '2160p 4K'], ['hd1440', '1440p'], ['hd1080', '1080p HD'], ['hd720', '720p'], ['large', '480p'], ['medium', '360p'], ['small', '240p']];
  const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  class Music {
    constructor() {
      this.subs = new Set();
      this.relay = 'https://ntfy.sh';
      this.me = { id: rand(6), name: '' };
      this.room = null;                     // { code, host }
      this.status = 'idle';                 // idle | connecting | live | nohost
      this.note = '';
      this.state = { cur: null, playing: false, pos: 0, ts: 0, queue: [], open: true, qlen: 0, repeat: 'off' };
      this.history = [];
      this.lastN = 0; this.beat = 0;
      this.members = new Map();               // host: id -> { name, seen }
      this.people = [];                       // everyone in the room (from the host)
      this.lastPing = 0;
      this.mini = localStorage.getItem('jt-mini-min') === '1';
      this.reactSubs = new Set(); this.inviteSubs = new Set();
      this.announce = false;   // a new room is private: nobody else sees it until you turn on "Show on this channel" or "Public jam"
      this.duck = localStorage.getItem('jt-duck') === '1';
      setInterval(() => this.duckTick(), 150);
      this.hostId = null;
      this.vol = Math.max(0, Math.min(100, +(localStorage.getItem('jt-vol') || 25))); this.muted = false;   // starts quiet
      this.frame = null; this.frameKind = null; this.loadedRef = null;
      this.pinfo = { t: 0, st: -2, d: 0 };
      this.needTap = false; this.since = 0; this.drift = 0;
      this.ui = null;
      g.addEventListener('message', (e) => this.onPlayerMsg(e));
      g.addEventListener('pagehide', () => { if (this.room && this.room.host) { this.state.pos = this.hostPos(); this.state.ts = Date.now(); this.persist(); } });
      setInterval(() => this.tick(), 1000);
      setInterval(() => this.theater(), 600);
      const saved = JSON.parse(sessionStorage.getItem('btc-music') || 'null');
      if (saved && saved.code) { if (saved.vol != null) this.vol = saved.vol; setTimeout(() => this.enter(saved.code, saved.host, saved.state), 900); }
    }

    configure(o) { if (o.relay) this.relay = o.relay.replace(/\/+$/, ''); if (o.name != null) this.me.name = o.name || this.me.name; }
    onChange(f) { this.subs.add(f); return () => this.subs.delete(f); }

    /* ---------- snapshot for the UI ---------- */
    livePos() { const s = this.state; return s.playing ? s.pos + (Date.now() - s.ts) / 1000 : s.pos; }
    snapshot() {
      const s = this.state;
      const pos = this.frameKind === 'yt' && this.pinfo.st >= 0 ? this.pinfo.t : this.livePos();
      return {
        room: this.room ? { ...this.room } : null, status: this.status, note: this.note, me: this.me.name,
        people: this.room && this.room.host ? [this.me.name || 'host', ...[...this.members.values()].map((v) => v.name)] : this.people, votes: s.votes || 0, need: s.need || 1, voted: !!(s.cur && this.voted === s.cur.id), announce: this.announce, pub: !!this.pub, duck: this.duck, hidden: !!this.hidden, cur: s.cur, playing: s.playing, queue: this.room && this.room.host ? s.queue.slice(0, 50) : s.queue, qlen: this.room && this.room.host ? s.queue.length : (s.qlen || s.queue.length), repeat: s.repeat, hasPrev: this.history.length > 0, open: s.open, pos, dur: this.pinfo.d, vol: this.vol, muted: this.muted, needTap: this.needTap, theater: localStorage.getItem('jt-theater') !== '0', livepip: localStorage.getItem('jt-livepip') === '1', theaterOn: !!this.theaterOn, offline: !!document.querySelector('.channel-root__player--offline'),
      };
    }
    emit() { this.renderUi(); const snap = this.snapshot(); this.subs.forEach((f) => f(snap)); }
    setStatus(status, note) { this.status = status; this.note = note || ''; this.emit(); }
    persist() {
      if (!this.room) { sessionStorage.removeItem('btc-music'); return; }
      sessionStorage.setItem('btc-music', JSON.stringify({ code: this.room.code, ch: this.channel() || '', host: this.room.host, vol: this.vol, state: this.room.host ? this.state : null }));
    }

    /* ---------- rooms ---------- */
    lastSession() { try { const l = JSON.parse(localStorage.getItem('jt-last') || 'null'); return l && l.state && (l.state.cur || (l.state.queue || []).length) ? l : null; } catch { return null; } }
    resumeLast() {
      const l = this.lastSession(); if (!l) return;
      if (this.room) this.leave();
      this.enter(rand(8), true, { ...l.state, ch: this.channel() });
      localStorage.removeItem('jt-last');
      setTimeout(() => { if (this.room && this.room.host && this.state.cur) this.setPlaying(true); }, 1500);
    }
    forgetLast() { localStorage.removeItem('jt-last'); this.emit(); }
    create() { if (this.room) this.leave(); this.announce = false; this.pub = false; this.state.ch = ''; this.state.video = false; this.enter(rand(8), true); }
    join(raw) {
      const code = String(raw || '').trim().toUpperCase().replace(/^(JUICE|BTC)-/, '').replace(/[^A-Z0-9]/g, '');
      if (!/^[A-HJKMNP-Z2-9]{8}$/.test(code)) { this.note = 'That code doesn’t look right — it’s 8 letters/numbers.'; this.emit(); return; }
      if (this.room) this.leave();
      this.enter(code, false);
    }
    enter(code, host, state) {
      this.room = { code, host: !!host };
      this.hostId = host ? this.me.id : null;
      // host came back (page refresh): carry on from where the song is *now*, so it stays in sync with everyone
      if (host && state) this.state = { ...this.state, ...state };
      if (host && !this.state.ch) this.state.ch = this.channel();   // the channel this room's videos belong to
      this.ensureUi();
      this.connect();
      this.persist();
      this.emit();
    }
    leave() {
      try { this.theaterOff(); } catch { /* never block leaving */ }
      if (this.room && this.room.host && (this.state.cur || this.state.queue.length)) {   // remember the session so it can pick up where it stopped
        try { localStorage.setItem('jt-last', JSON.stringify({ ts: Date.now(), state: { ...this.state, pos: this.livePos(), ts: Date.now(), playing: false, votes: 0 } })); } catch {}
      }
      if (this.room && this.room.host) { this.send({ t: 'bye' }); BTC.bus.pub(`room/${this.room.code}/state`, null, true); this.endAnnounce(); this.endPublic(); this.pub = false; }
      else if (this.room) this.send({ t: 'left' });
      this.members.clear(); this.people = [];
      this.closeWs();
      this.stopPlayer();
      this.room = null; this.hostId = null; this.status = 'idle'; this.note = '';
      this.state = { cur: null, playing: false, pos: 0, ts: 0, queue: [], open: true, qlen: 0, repeat: 'off' };
      this.history = []; this.lastN = 0;
      if (this.ui) { this.ui.root.remove(); this.ui = null; }
      this.persist();
      this.emit();
    }
    copyInvite() {
      if (!this.room) return;
      const text = 'JUICE-' + this.room.code;
      const done = () => { this.note = `Copied ${text} — paste it in chat and others get a Join button.`; this.emit(); };
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(done).catch(() => {
        const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch { /* ignore */ } ta.remove(); done();
      });
    }

    /* ---------- relay: MQTT bus (see shared/bus.js). Live events on room/<code>/msg, the host's state retained on room/<code>/state ---------- */
    closeWs() { clearTimeout(this.helloTimer); (this.unsubs || []).forEach((f) => f()); this.unsubs = []; }
    connect() {
      this.closeWs();
      this.setStatus('connecting', '');
      const bus = BTC.bus, code = this.room.code;
      const on = (m) => this.onMsg(m);
      this.unsubs = [bus.sub(`room/${code}/msg`, on), bus.sub(`room/${code}/state`, on)];
      let first = true;
      this.unsubs.push(bus.onStatus((ready) => {
        if (!this.room || this.room.code !== code) return;
        if (!ready) { this.setStatus('connecting', first ? '' : 'Reconnecting…'); return; }
        this.setStatus('live', '');
        if (this.room.host) this.broadcast();
        else {
          this.send({ t: 'hello', name: this.me.name }); this.lastPing = Date.now();
          clearTimeout(this.helloTimer);
          this.helloTimer = setTimeout(() => { if (!this.hostId && this.room) this.setStatus('nohost', 'Waiting for the host… check the code, and that the host is in the room.'); }, 7000);
        }
        first = false;
      }));
    }
    send(m) {
      if (!this.room) return;
      m.from = this.me.id;
      // the host's state is "retained": anyone who joins later gets it instantly
      BTC.bus.pub(`room/${this.room.code}/${m.t === 'state' ? 'state' : 'msg'}`, m, m.t === 'state');
    }
    onMsg(m) {
      if (!this.room || !m || m.from === this.me.id) return;
      if (m.t === 'state' && m.s && m.s.ts && Date.now() - m.s.ts > 90000) return;   // a crashed host's leftover state
      if (m.t === 'state' && !this.room.host) {
        if (!this.hostId) this.hostId = m.from;
        if (m.from !== this.hostId) return;
        // the relay can deliver two quick messages out of order (play→pause arriving as pause→play): keep only the newest
        if (m.n && m.n <= this.lastN) return;
        this.lastN = m.n || this.lastN;
        clearTimeout(this.helloTimer);
        this.status = 'live'; this.note = '';
        this.state = { ...this.state, ...m.s };
        this.applyState();
        this.emit();
        if (Array.isArray(m.s.people)) this.people = m.s.people.slice(0, 50);
      } else if ((m.t === 'hello' || m.t === 'ping') && this.room.host) {
        const isNew = !this.members.has(m.from);
        this.members.set(m.from, { name: String(m.name || 'someone').slice(0, 24), seen: Date.now() });
        if (m.t === 'hello' || isNew) this.broadcastSoon();
      } else if (m.t === 'vote' && this.room.host) this.countVote(m.from, m.id);
      else if (m.t === 'left' && this.room.host) { this.members.delete(m.from); this.broadcastSoon(); }
      else if (m.t === 'add' && this.room.host && this.state.open) this.addItem(m.item);
      else if (m.t === 'addUrl' && this.room.host && this.state.open) this.addLink(m.url, m.by);
      else if (m.t === 'bye' && m.from === this.hostId) { this.hostId = null; this.lastN = 0; this.stopPlayer(); this.state.cur = null; this.setStatus('nohost', 'The host closed the room.'); }
    }

    /* ---------- host actions ---------- */
    broadcastSoon() { if (this.bt) return; this.bt = setTimeout(() => { this.bt = null; this.broadcast(); }, 400); }
    /** Exact position right now (from the player when we have it). */
    hostPos() {
      const s = this.state;
      return this.frameKind === 'yt' && this.loadedRef === (s.cur && s.cur.ref) && this.pinfo.st >= 0 ? this.pinfo.t : this.livePos();
    }
    broadcast() {
      if (!this.room || !this.room.host) return;
      const s = this.state;
      s.pos = this.hostPos(); s.ts = Date.now();
      this.persist();
      this.lastN = Math.max(Date.now(), this.lastN + 1);           // strictly increasing: listeners drop anything older
      this.beat = Date.now();
      for (const [id, v] of this.members) if (Date.now() - v.seen > 75000) this.members.delete(id);
      this.people = [this.me.name || 'host', ...[...this.members.values()].map((v) => v.name)];
      this.send({ t: 'state', n: this.lastN, s: { ch: s.ch || '', video: !!s.video, people: this.people, cur: s.cur, playing: s.playing, pos: s.pos, ts: s.ts, queue: s.queue.slice(0, SHOW_QUEUE).map(slim), qlen: s.queue.length, open: s.open, repeat: s.repeat, votes: this.voteFor === (s.cur && s.cur.id) && this.voters ? this.voters.size : 0, need: Math.max(1, Math.ceil((this.people.length || 1) / 2)) } });
      this.persist();
    }
    startNext(fromEnd) {
      const s = this.state;
      if (s.cur) {
        if (fromEnd && s.repeat === 'one') { s.pos = 0; s.ts = Date.now(); s.playing = true; this.cmd('seekTo', [0, true]); this.cmd('playVideo'); this.broadcast(); this.emit(); return; }
        this.history.push(s.cur); if (this.history.length > 30) this.history.shift();
        if (s.repeat === 'all') s.queue.push({ ...s.cur, id: rand(6) });
      }
      this.play(s.queue.shift() || null);
    }
    prev() {
      if (!this.room || !this.room.host) return;
      const s = this.state;
      if (this.hostPos() > 5 || !this.history.length) { this.seek(0); return; }   // like every player: first press restarts
      if (s.cur) s.queue.unshift(s.cur);
      this.play(this.history.pop());
    }
    /** Plays an item. Playlist songs from Spotify are only looked up on YouTube when their turn comes. */
    async play(item) {
      const s = this.state;
      if (item && (item.src === 'q' || (item.src === 'sp' && item.kind === 'track'))) {
        const want = item.id;
        s.cur = item; s.playing = false; this.note = 'Finding “' + item.title + '” on YouTube…'; this.emit();
        const r = await bgMessage({ type: 'ytsearch', q: item.title.replace(' · ', ' '), dur: item.dur || 0 });
        if (!this.state.cur || this.state.cur.id !== want) return;       // host moved on meanwhile
        this.note = '';
        if (!r || !r.ref) {
          this.fails = (this.fails || 0) + 1;
          s.cur = null;
          if (this.fails >= 3) { this.fails = 0; s.playing = false; this.note = 'Couldn’t find the next few songs on YouTube. Press Next to keep going.'; this.broadcast(); this.emit(); return; }
          this.startNext(); return;
        }
        this.fails = 0;
        item = { ...item, src: 'yt', ref: r.ref, thumb: item.thumb && !item.ph ? item.thumb : `https://i.ytimg.com/vi/${r.ref}/mqdefault.jpg` };
      }
      s.cur = item; s.pos = 0; s.ts = Date.now(); s.playing = !!item; s.votes = 0; this.voters = new Set(); this.voteFor = item && item.id;
      this.applyState(); this.broadcast(); this.emit();
    }
    addItem(item, quiet) {
      const s = this.state;
      if (!item || !item.ref || !['yt', 'sp', 'q'].includes(item.src) || s.queue.length >= MAX_QUEUE) return false;
      const clean = { id: rand(6), dur: Number(item.dur) || 0, src: item.src, ref: String(item.ref).slice(0, 24), kind: item.kind || '', title: String(item.title || '').slice(0, 80), by: String(item.by || '').slice(0, 24), thumb: String(item.thumb || '').slice(0, 400), ph: item.ph ? 1 : 0, v: item.v && item.src === 'yt' ? 1 : 0 };   // v = added as a video (Video tab)
      s.queue.push(clean);
      if (!quiet) { if (!s.cur) this.startNext(); else { this.broadcastSoon(); this.emit(); } }
      return true;
    }
    setPlaying(b) {
      if (!this.room || !this.room.host || !this.state.cur) return;
      const s = this.state;
      s.pos = this.hostPos();                 // freeze the exact spot without sending an extra message
      s.playing = !!b; s.ts = Date.now();
      this.applyState(); this.broadcast(); this.emit();
    }
    seek(sec) {
      if (!this.room || !this.room.host || !this.state.cur) return;
      const s = this.state;
      s.pos = Math.max(0, Number(sec) || 0); s.ts = Date.now();
      this.cmd('seekTo', [s.pos, true]); this.pinfo.t = s.pos;
      this.broadcast(); this.emit();
    }
    removeItem(id) {
      if (!this.room || !this.room.host) return;
      this.state.queue = this.state.queue.filter((q) => q.id !== id);
      this.broadcastSoon(); this.emit();
    }
    moveUp(id) {
      if (!this.room || !this.room.host) return;
      const q = this.state.queue, i = q.findIndex((x) => x.id === id);
      if (i > 0) { [q[i - 1], q[i]] = [q[i], q[i - 1]]; this.broadcastSoon(); this.emit(); }
    }
    /** Move a queued song to position `to` (0 = top; anything past the end = bottom). */
    moveTo(id, to) {
      if (!this.room || !this.room.host) return;
      const q = this.state.queue, i = q.findIndex((x) => x.id === id);
      if (i < 0) return;
      const [it] = q.splice(i, 1);
      q.splice(Math.max(0, Math.min(q.length, Number(to) || 0)), 0, it);
      this.broadcastSoon(); this.emit();
    }
    shuffle() {
      if (!this.room || !this.room.host) return;
      const q = this.state.queue;
      for (let i = q.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [q[i], q[j]] = [q[j], q[i]]; }
      this.broadcastSoon(); this.emit();
    }
    clearQueue() { if (this.room && this.room.host) { this.state.queue = []; this.broadcastSoon(); this.emit(); } }
    cycleRepeat() {
      if (!this.room || !this.room.host) return;
      const order = ['off', 'all', 'one'];
      this.state.repeat = order[(order.indexOf(this.state.repeat) + 1) % 3];
      this.broadcastSoon(); this.emit();
    }
    playNow(id) {
      if (!this.room || !this.room.host) return;
      const i = this.state.queue.findIndex((q) => q.id === id);
      if (i < 0) return;
      const [it] = this.state.queue.splice(i, 1);
      this.state.queue.unshift(it);
      this.startNext();
    }
    setOpen(b) { if (this.room && this.room.host) { this.state.open = !!b; this.broadcastSoon(); this.emit(); } }

    /** Swap the playlist cover stand-ins for each song's own album art (4 lookups at a time). */
    async fillCovers() {
      if (this.filling) return;
      this.filling = true;
      const todo = () => [this.state.cur, ...this.state.queue].filter((q) => q && q.ph && !q.phTried);
      let changed = 0;
      const one = async (q) => {
        q.phTried = 1;
        const d = await bgFetch(`https://open.spotify.com/oembed?url=${encodeURIComponent('https://open.spotify.com/track/' + q.ref)}`);
        if (d && d.thumbnail_url) { q.thumb = d.thumbnail_url; q.ph = 0; changed++; }
      };
      while (this.room && this.room.host) {
        const batch = todo().slice(0, 4);
        if (!batch.length) break;
        await Promise.all(batch.map(one));
        if (changed) { changed = 0; this.emit(); this.broadcastSoon(); }
      }
      this.filling = false;
    }

    /* ---------- vote to skip ---------- */
    vote() {
      const cur = this.state.cur;
      if (!this.room || !cur || this.voted === cur.id) return;
      this.voted = cur.id;
      if (this.room.host) { this.countVote(this.me.id, cur.id); return; }
      this.send({ t: 'vote', id: cur.id });
      this.note = 'Vote sent.'; this.emit();
    }
    countVote(from, id) {
      const cur = this.state.cur;
      if (!cur || id !== cur.id) return;
      if (this.voteFor !== cur.id) { this.voteFor = cur.id; this.voters = new Set(); }
      this.voters.add(from);
      const need = Math.max(1, Math.ceil((this.people.length || 1) / 2));
      if (this.voters.size >= need) { this.note = 'The room voted to skip.'; this.startNext(); return; }
      this.state.votes = this.voters.size; this.state.need = need;
      this.broadcastSoon(); this.emit();
    }

    /* ---------- reactions: everyone in the room sees them float up ---------- */
    react(e) {
      if (!this.room || !REACTS.includes(e) || Date.now() - (this.lastReact || 0) < 700) return;
      this.lastReact = Date.now();
      this.send({ t: 'react', e, name: this.me.name });
      this.reactSubs.forEach((f) => f(e, this.me.name));
    }
    onReact(f) { this.reactSubs.add(f); }

    /* ---------- room on the channel: the host's room is announced to everyone watching this channel ---------- */
    channel() {
      const p = location.pathname.split('/').filter(Boolean);
      const c = p[0] === 'popout' || p[0] === 'embed' ? p[1] : p[0];
      return c && /^[a-z0-9_]{2,25}$/i.test(c) && !['directory', 'settings', 'videos', 'search', 'downloads', 'friends', 'inventory', 'subscriptions', 'wallet', 'drops'].includes(c.toLowerCase()) ? c.toLowerCase() : '';
    }
    announceTick() {
      if (!this.room || !this.room.host || !this.announce || this.status !== 'live') return;
      const ch = this.channel();
      if (!ch || Date.now() - (this.lastAnn || 0) < 30000) return;
      this.lastAnn = Date.now(); this.annCh = ch;
      BTC.bus.pub('chan/' + ch, { code: this.room.code, ch: this.channel() || '', host: this.me.name || 'someone', title: this.state.cur ? this.state.cur.title : '', n: this.people.length || 1, ts: Date.now() }, true);
    }
    /* ---------- public jam: listed only for Juiced Up users watching the same channel ---------- */
    publicTick() {
      if (!this.room || !this.room.host || !this.pub || this.status !== 'live' || Date.now() - (this.lastPub || 0) < 30000) return;
      this.lastPub = Date.now(); this.pubCode = this.room.code;
      BTC.bus.pub('jams/' + this.room.code, { code: this.room.code, ch: this.channel() || '', host: this.me.name || 'someone', title: this.state.cur ? this.state.cur.title : '', thumb: this.state.cur ? this.state.cur.thumb || '' : '', n: this.people.length || 1, ts: Date.now() }, true);
    }
    endPublic() { if (this.pubCode) { const c = this.pubCode; BTC.bus.pub('jams/' + c, { code: c, end: true, ts: Date.now() }, true); setTimeout(() => BTC.bus.pub('jams/' + c, null, true), 4000); this.pubCode = ''; this.lastPub = 0; } }
    setPublic(b) { this.pub = !!b; if (!b) this.endPublic(); else this.lastPub = 0; this.emit(); }
    endAnnounce() { if (this.annCh) { BTC.bus.pub('chan/' + this.annCh, { end: true, ts: Date.now() }, true); this.annCh = ''; this.lastAnn = 0; } }
    setAnnounce(b) { this.announce = !!b; if (!b) this.endAnnounce(); else this.lastAnn = 0; this.emit(); }

    /* ---------- duck: music drops while the stream is loud (the streamer talking) ---------- */
    setDuck(b) { this.duck = !!b; localStorage.setItem('jt-duck', b ? '1' : '0'); if (!b && this.ducked) { this.ducked = false; this.cmd('setVolume', [this.vol]); } this.emit(); }
    duckTick() {
      if (!this.duck || !this.room || this.frameKind !== 'yt' || !this.state.playing) return;
      const v = document.querySelector('video');
      if (!v || v.paused || v.muted || !v.volume) { if (this.ducked) { this.ducked = false; this.cmd('setVolume', [this.vol]); } return; }
      try {
        if (!this.actx) this.actx = new AudioContext();
        if (this.actx.state !== 'running') { this.actx.resume().catch(() => {}); return; }   // never reroute stream audio until audio is running
        if (this.duckVideo !== v) {
          const src = this.actx.createMediaElementSource(v);
          this.analyser = this.actx.createAnalyser(); this.analyser.fftSize = 512;
          src.connect(this.analyser); src.connect(this.actx.destination);
          this.duckVideo = v; this.duckBuf = new Float32Array(this.analyser.fftSize);
        }
      } catch { this.duck = false; return; }
      this.analyser.getFloatTimeDomainData(this.duckBuf);
      let sum = 0; for (const x of this.duckBuf) sum += x * x;
      const rms = Math.sqrt(sum / this.duckBuf.length);
      const now = Date.now();
      if (rms > 0.045) this.loudAt = now;
      const want = now - (this.loudAt || 0) < 1200;
      if (want !== !!this.ducked) { this.ducked = want; this.cmd('setVolume', [want ? Math.round(this.vol * 0.3) : this.vol]); }
    }

    /* ---------- saved playlists & queues ---------- */
    recents() { try { return JSON.parse(localStorage.getItem('jt-recents') || '[]'); } catch { return []; } }
    saved() { try { return JSON.parse(localStorage.getItem('jt-saved') || '[]'); } catch { return []; } }
    remember(name, url) {
      const key = (u) => String(u).replace(/[?&](si|feature|pp|utm_\w+)=[^&]*/g, '').toLowerCase();
      const r = this.recents().filter((x) => key(x.url) !== key(url) && x.name !== name);
      r.unshift({ name: name || 'Playlist', url, ts: Date.now() });
      localStorage.setItem('jt-recents', JSON.stringify(r.slice(0, 8)));
    }
    saveQueue(name) {
      const s = this.state, items = [s.cur, ...s.queue].filter(Boolean).map((q) => ({ src: q.src, ref: q.ref, kind: q.kind, title: q.title, thumb: q.thumb, dur: q.dur, ph: q.ph ? 1 : 0 }));
      if (!items.length) { this.note = 'Nothing to save yet.'; this.emit(); return; }
      const all = this.saved();
      all.unshift({ name: (name || (s.cur && s.cur.title) || 'My queue').slice(0, 40), items: items.slice(0, 200), ts: Date.now() });
      localStorage.setItem('jt-saved', JSON.stringify(all.slice(0, 10)));
      this.note = `Saved ${items.length} song${items.length === 1 ? '' : 's'}.`; this.emit();
    }
    deleteSaved(i) { const all = this.saved(); all.splice(i, 1); localStorage.setItem('jt-saved', JSON.stringify(all)); this.emit(); }
    /** One click: start a room (if needed) and load a saved queue or a recent playlist. */
    loadSaved(i) {
      const it = this.saved()[i]; if (!it) return;
      if (!this.room) this.create();
      if (!this.room.host) { this.note = 'Only the host can load a saved queue.'; this.emit(); return; }
      it.items.forEach((x) => this.addItem({ ...x, by: this.me.name }, true));
      this.fillCovers();
      if (!this.state.cur) this.startNext(); else { this.broadcastSoon(); this.emit(); }
    }
    playRecent(url) {
      if (!this.room) this.create();
      this.note = 'Loading your playlist…'; this.emit();
      const t0 = Date.now();
      const go = () => { if (!this.room) return; if (this.status === 'live' || Date.now() - t0 > 8000) this.addLink(url); else setTimeout(go, 300); };
      go();
    }
    forgetRecent(url) { localStorage.setItem('jt-recents', JSON.stringify(this.recents().filter((x) => x.url !== url))); this.emit(); }

    /** A JUICE- code was seen in chat (live, not history). */
    seeInvite(code, who) { if (this.room && this.room.code === code) return; this.inviteSubs.forEach((f) => f(code, who)); }
    onInvite(f) { this.inviteSubs.add(f); }

    /** Hide the floating player completely (music keeps playing; control it from the 🎵 button). */
    setHidden(b) {
      this.hidden = !!b; localStorage.setItem('jt-mini-hide', b ? '1' : '0');
      if (this.ui) this.ui.root.classList.toggle('is-hidden', this.hidden);
      this.emit();
    }

    /** anyone: add a song picked from search results */
    addPicked(item) {
      if (!this.room) return;
      if (!this.room.host && !this.state.open) { this.note = 'The host has turned off adding songs.'; this.emit(); return; }
      const it = { ...item, by: this.me.name, v: this.addAsVideo ? 1 : 0 };
      if (this.room.host) this.addItem(it); else { this.send({ t: 'add', item: it }); this.note = 'Sent to the host’s queue.'; this.emit(); }
    }

    /* anyone: add a link (song or playlist). Listeners send playlists to the host, who loads them. */
    async addLink(text, by) {
      if (!this.room) return;
      const link = parseLink(text);
      const remote = by != null;                  // came from a listener
      const say = (t) => { if (!remote) { this.note = t; this.emit(); } };
      if (!link) { say('That doesn’t look like a YouTube, YouTube Music or Spotify link.'); return; }
      if (!this.room.host && !this.state.open) { say('The host has turned off adding songs.'); return; }
      if (link.many) {
        if (!this.room.host) { this.send({ t: 'addUrl', url: String(text).trim().slice(0, 300), by: this.me.name }); say('Playlist sent to the host. It’ll show up in the queue in a moment.'); return; }
        say('Loading playlist…');
        const r = await bgMessage({ type: 'playlist', src: link.src, kind: link.kind, ref: link.ref });
        if (!r || !r.items || !r.items.length) { say('Couldn’t read that playlist. Is it public?'); return; }
        let n = 0;
        for (const it of r.items) if (this.addItem({ ...it, by: remote ? by : this.me.name }, true)) n++;
        say(`Added ${n} song${n === 1 ? '' : 's'}${r.name ? ' from “' + r.name + '”' : ''}.`);
        if (!remote) this.remember(r.name, String(text).trim());
        this.fillCovers();
        if (!this.state.cur) this.startNext(); else { this.broadcastSoon(); this.emit(); }
        return;
      }
      say(link.src === 'sp' ? 'Finding this song on YouTube…' : 'Adding…');
      const meta = await metaFor(link);
      const item = { ...link, ...meta, by: remote ? by : this.me.name, v: !remote && this.addAsVideo ? 1 : 0 };
      if (this.room.host) this.addItem(item);
      else this.send({ t: 'add', item });
      say(this.room.host ? '' : 'Sent to the host’s queue.');
    }

    /* ---------- local controls ---------- */
    setVol(v) { this.vol = Math.max(0, Math.min(100, Number(v) || 0)); localStorage.setItem('jt-vol', String(this.vol)); this.cmd('setVolume', [this.vol]); this.persist(); this.emit(); }
    applyVol() { this.cmd('setVolume', [this.ducked ? Math.round(this.vol * 0.3) : this.vol]); this.cmd(this.muted ? 'mute' : 'unMute'); }
    setMuted(b) { this.muted = !!b; this.cmd(this.muted ? 'mute' : 'unMute'); this.emit(); }

    /* ---------- player ---------- */
    cmd(func, args = []) {
      if (this.frameKind !== 'yt' || !this.frame || !this.frame.contentWindow) return;
      this.frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), YT);
    }
    handshake() { if (this.frameKind === 'yt' && this.frame && this.frame.contentWindow) this.frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT); }

    stopPlayer() {
      if (this.frame) { this.frame.remove(); this.frame = null; }
      this.frameKind = null; this.loadedRef = null; this.pinfo = { t: 0, st: -2, d: 0 }; this.needTap = false;
    }

    expected() { return this.livePos(); }

    applyState() {
      const s = this.state;
      if (!s.cur) { this.stopPlayer(); return; }
      if (s.cur.src === 'sp') { this.showSpotify(s.cur); return; }
      this.showYouTube(s.cur, this.expected(), s.playing);
    }

    mount(frame) {
      if (!this.ui) this.ensureUi();
      if (!this.ui) return;
      const box = this.frameKind === 'sp' ? this.ui.sp : this.ui.frame;
      this.ui.frame.textContent = ''; this.ui.sp.textContent = '';
      box.append(frame);
      this.frame = frame;
    }

    showYouTube(item, pos, playing) {
      const host = this.room && this.room.host;
      if (this.frameKind === 'yt' && this.frame && this.loadedRef === item.ref) {
        if (playing) {
          if (!host && Math.abs(this.pinfo.t - pos) > 2.5) this.cmd('seekTo', [pos, true]);
          this.cmd('playVideo');
        } else {
          this.cmd('pauseVideo');
          if (!host && Math.abs(this.pinfo.t - pos) > 1) this.cmd('seekTo', [pos, true]);
        }
        this.since = Date.now();
        return;
      }
      this.since = Date.now(); this.needTap = false;
      if (this.frameKind === 'yt' && this.frame) {       // reuse the player: just load the next video
        this.loadedRef = item.ref;
        this.pinfo = { t: 0, st: -2, d: 0 };
        this.cmd('loadVideoById', [item.ref, Math.max(0, pos)]);
        if (this.quality() !== 'auto') setTimeout(() => this.setQuality(this.quality()), 1500);
        if (!playing) setTimeout(() => this.cmd('pauseVideo'), 900);
        return;
      }
      const f = document.createElement('iframe');
      f.allow = 'autoplay; encrypted-media; fullscreen';
      f.title = 'Music';
      f.src = `${YT}/embed/${item.ref}?enablejsapi=1&autoplay=${playing ? 1 : 0}&playsinline=1&controls=0&disablekb=1&rel=0&modestbranding=1&mute=1&start=${Math.floor(Math.max(0, pos))}&origin=${encodeURIComponent(location.origin)}`;
      f.addEventListener('load', () => { this.handshake(); setTimeout(() => this.handshake(), 800); });
      this.stopPlayer();
      this.frameKind = 'yt'; this.loadedRef = item.ref;
      this.mount(f);
      setTimeout(() => this.applyVol(), 900); setTimeout(() => this.applyVol(), 2000);
      if (this.quality() !== 'auto') { setTimeout(() => this.setQuality(this.quality()), 1500); setTimeout(() => this.setQuality(this.quality()), 4000); }
    }

    showSpotify(item) {
      if (this.frameKind === 'sp' && this.loadedRef === item.ref) return;
      this.stopPlayer();
      const f = document.createElement('iframe');
      f.allow = 'autoplay; encrypted-media; clipboard-write; fullscreen';
      f.title = 'Spotify';
      f.src = `https://open.spotify.com/embed/${item.kind || 'track'}/${item.ref}?theme=0`;
      this.frameKind = 'sp'; this.loadedRef = item.ref;
      this.mount(f);
    }

    onPlayerMsg(e) {
      if (e.origin !== YT || !this.frame || e.source !== this.frame.contentWindow) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.event === 'onReady') { this.applyVol(); return; }
      if (d.event === 'onError') {                    // owner blocked embedding (most official music videos): play another upload of the same song
        const ref = this.loadedRef, cur = this.state.cur;
        if (!this.room || !this.room.host || !cur || this.errRef === ref) return;
        this.errRef = ref;
        this.tried = cur.id === this.triedFor ? this.tried : new Set();
        this.triedFor = cur.id; this.tried.add(ref);
        if (this.tried.size > 3) { this.note = 'Skipped a song that can’t play outside YouTube.'; this.emit(); this.startNext(); return; }
        this.note = 'That upload is blocked outside YouTube — finding another one…'; this.emit();
        const q = cur.title.replace(/\(official[^)]*\)|\[official[^\]]*\]|official (music )?video/gi, '').trim();
        bgMessage({ type: 'ytsearch', q, dur: cur.dur || this.pinfo.d || 0, skip: [...this.tried] }).then((r) => {
          if (this.state.cur !== cur) return;
          if (!r || !r.ref || this.tried.has(r.ref)) { this.note = 'Skipped a song that can’t play outside YouTube.'; this.emit(); this.startNext(); return; }
          this.note = '';
          cur.ref = r.ref; cur.thumb = cur.thumb || `https://i.ytimg.com/vi/${r.ref}/mqdefault.jpg`;
          this.state.pos = 0; this.state.ts = Date.now();
          this.applyState(); this.broadcast(); this.emit();
        });
        return;
      }
      const i = d.info;
      if (!i) return;
      if (i.currentTime != null) this.pinfo.t = i.currentTime;
      if (i.duration) this.pinfo.d = i.duration;
      if (i.playerState != null) {
        this.pinfo.st = i.playerState;
        if (i.playerState === 1) { this.needTap = false; this.pinfo.played = true; }
        if (i.playerState === 0 && this.pinfo.played && Date.now() - this.since > 3000 && this.room && this.room.host) { this.pinfo.played = false; this.startNext(true); }
      }
    }

    /** Watch together: on an OFFLINE channel the room's YouTube video fills the stream area. Never while the stream is live. */
    theaterSpot() {
      if (!this.room || this.frameKind !== 'yt' || !this.frame || localStorage.getItem('jt-theater') === '0') return null;
      if (!this.state.cur || !this.state.cur.v) return null;                  // only things added as videos; songs stay audio only
      const roomCh = this.state.ch || '';
      if (!roomCh || this.channel() !== roomCh) return null;                    // only on the channel the room was started on
      const off = document.querySelector('.channel-root__player--offline');   // and only while that channel is offline
      if (!off) return null;
      const r = off.getBoundingClientRect();
      return r.width > 300 && r.height > 160 && r.bottom > 0 ? r : null;
    }
    theater() {
      if (!this.room) { this.theaterOff(); }
      // a watch party belongs to its channel: leaving the channel ends it (host = for everyone)
      if (this.room && this.state.cur && this.state.cur.v && this.state.ch && location.hostname.endsWith('twitch.tv') && this.channel() !== this.state.ch) { this.note = 'The watch party ended because you left ' + this.state.ch + '.'; this.leave(); this.emit(); return; }
      if (!this.ui) return;
      const r = this.theaterSpot(), on = !!r, f = this.ui.frame;
      this.ui.root.classList.toggle('jt-theater', on); this.ui.root.classList.toggle('jt-corner', !!(r && r.corner));
      this.theaterOn = on;
      if (on !== this.theaterWas) { this.theaterWas = on; this.emit(); }
      const box = on ? { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' } : null;
      if (on) Object.assign(f.style, box); else f.removeAttribute('style');
      this.theaterControls(box);
    }
    /** YouTube-style controls on top of the video: hover to show. Host controls play/seek/skip; everyone has volume. */
    theaterControls(box) {
      let c = this.tctl;
      if (!box) { if (c) c.style.display = 'none'; return; }
      if (!c) {
        c = this.tctl = document.createElement('div');
        c.className = 'jt-tctl';
        c.innerHTML = `<div class="jt-tc-hit"></div><div class="jt-tc-bar">
          <div class="jt-tc-prog"><div class="jt-tc-buf"><i></i><b></b></div></div>
          <div class="jt-tc-row"><button class="jt-tc-b" data-a="prev" title="Previous"></button><button class="jt-tc-b jt-tc-play" data-a="play" title="Play / pause (k)"></button><button class="jt-tc-b" data-a="next" title="Next"></button>
          <button class="jt-tc-b jt-tc-mute" data-a="mute" title="Mute"></button><input class="jt-tc-vol" type="range" min="0" max="100" aria-label="Volume"><span class="jt-tc-time"></span><span style="flex:1"></span><span class="jt-tc-title"></span><div class="jt-tc-qwrap"><button class="jt-tc-b" data-a="q" title="Quality"></button><div class="jt-tc-qmenu"></div></div><button class="jt-tc-b" data-a="hide" title="End (leave the room)"></button></div></div>`;
        document.body.append(c);
        this.tcI = {"prev": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M6 5h2v14H6zM20 5v14L9.5 12z\"/></svg>", "next": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M16 5h2v14h-2zM4 5v14l10.5-7z\"/></svg>", "play": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M8 5v14l11-7z\"/></svg>", "pause": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M7 5h3.5v14H7zM13.5 5H17v14h-3.5z\"/></svg>", "vol": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M4 9v6h4l5 4V5L8 9z\"/><path d=\"M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"/></svg>", "mute": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M4 9v6h4l5 4V5L8 9z\"/><path d=\"M16.5 9.5l5 5M21.5 9.5l-5 5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"/></svg>", "close": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg>"};
        c.querySelector('[data-a="q"]').innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
        c.querySelector('[data-a="prev"]').innerHTML = this.tcI.prev; c.querySelector('[data-a="next"]').innerHTML = this.tcI.next; c.querySelector('[data-a="hide"]').innerHTML = this.tcI.close;
        const host = () => this.room && this.room.host;
        c.addEventListener('click', (e) => {
          const b = e.target.closest('[data-a]');
          if (e.target.classList.contains('jt-tc-hit')) { if (host()) this.setPlaying(!this.state.playing); return; }
          if (!b) return;
          const a = b.dataset.a;
          if (a === 'play' && host()) this.setPlaying(!this.state.playing);
          else if (a === 'next' && host()) this.startNext();
          else if (a === 'prev' && host()) this.prev();
          else if (a === 'mute') this.setMuted(!this.muted);
          else if (a === 'q') c.classList.toggle('q-open');
          else if (a === 'qset') { this.setQuality(b.dataset.q); c.classList.remove('q-open'); }
          else if (a === 'hide') { if (!host() || confirm('End the watch party for everyone?')) this.leave(); }
        });
        const prog = c.querySelector('.jt-tc-prog');
        prog.addEventListener('click', (e) => { if (!host() || !this.pinfo.d) return; const r = prog.getBoundingClientRect(); this.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.pinfo.d); });
        const vol = c.querySelector('.jt-tc-vol');
        vol.addEventListener('input', () => { vol.style.setProperty('--p', vol.value + '%'); if (this.muted) this.setMuted(false); this.setVol(vol.value); });
        // YouTube keys while the video is showing (never while typing in chat or a box)
        document.addEventListener('keydown', (e) => {
          if (!c.isConnected || c.style.display === 'none' || e.ctrlKey || e.metaKey || e.altKey) return;
          const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
          const H = host(), d = this.pinfo.d || 0, at = () => this.livePos(), k = e.key;
          const seekTo = (x) => { if (H && d) this.seek(Math.max(0, Math.min(d - 1, x))); };
          let ok = true;
          if (k === ' ' || k === 'k' || k === 'K') { if (H) this.setPlaying(!this.state.playing); }
          else if (k === 'ArrowLeft') seekTo(at() - 5);
          else if (k === 'ArrowRight') seekTo(at() + 5);
          else if (k === 'j' || k === 'J') seekTo(at() - 10);
          else if (k === 'l' || k === 'L') seekTo(at() + 10);
          else if (k === 'ArrowUp') { if (this.muted) this.setMuted(false); this.setVol(this.vol + 5); }
          else if (k === 'ArrowDown') this.setVol(this.vol - 5);
          else if (k === 'm' || k === 'M') this.setMuted(!this.muted);
          else if (k === 'N' && e.shiftKey) { if (H) this.startNext(); }
          else if (k === 'P' && e.shiftKey) { if (H) this.prev(); }
          else if (k === 'Home') seekTo(0);
          else if (k === 'End') seekTo(d - 2);
          else if (/^[0-9]$/.test(k)) seekTo(d * (+k / 10));
          else ok = false;
          if (!ok) return;
          e.preventDefault(); e.stopPropagation();
          c.classList.add('is-on'); clearTimeout(this.tcT); this.tcT = setTimeout(() => c.classList.remove('is-on'), 2000);
          this.theater();
        }, true);
        let t = 0; c.addEventListener('mousemove', () => { c.classList.add('is-on'); clearTimeout(t); t = setTimeout(() => c.classList.remove('is-on'), 2500); });
        c.addEventListener('mouseleave', () => c.classList.remove('is-on'));
      }
      Object.assign(c.style, box, { display: '' });
      const host = this.room && this.room.host, s = this.snapshot();
      c.classList.toggle('is-host', !!host); c.classList.toggle('is-paused', !s.playing);
      const pb = c.querySelector('.jt-tc-play'), pk = s.playing ? 'pause' : 'play'; if (pb.dataset.k !== pk) { pb.dataset.k = pk; pb.innerHTML = this.tcI[pk]; }
      const mb = c.querySelector('.jt-tc-mute'), mk = this.muted || !this.vol ? 'mute' : 'vol'; if (mb.dataset.k !== mk) { mb.dataset.k = mk; mb.innerHTML = this.tcI[mk]; }
      const v = c.querySelector('.jt-tc-vol'); if (!v.matches(':active')) v.value = this.muted ? 0 : this.vol; v.style.setProperty('--p', v.value + '%');
      c.querySelector('.jt-tc-time').textContent = `${fmt(s.pos)} / ${fmt(s.dur)}`;
      c.querySelector('.jt-tc-buf').style.setProperty('--p', (s.dur ? Math.min(100, (s.pos / s.dur) * 100) : 0) + '%'); void (s.dur ? Math.min(100, (s.pos / s.dur) * 100) : 0) + '%';
      const qm = c.querySelector('.jt-tc-qmenu'), qk = this.quality();
      if (qm.dataset.k !== qk) { qm.dataset.k = qk; qm.innerHTML = '<b>Quality</b>' + QUALS.map(([v, l]) => `<button data-a="qset" data-q="${v}" class="${v === qk ? 'is-on' : ''}">${l}</button>`).join(''); }
      c.querySelector('.jt-tc-title').textContent = s.cur ? s.cur.title : '';
    }
    quality() { return localStorage.getItem('jt-vq') || 'auto'; }
    /** Ask YouTube for a quality (just for you). 'auto' lets YouTube pick from the player size. */
    setQuality(q) {
      localStorage.setItem('jt-vq', q);
      if (q === 'auto') { this.cmd('setPlaybackQualityRange', ['auto', 'auto']); this.cmd('setPlaybackQuality', ['default']); }
      else { this.cmd('setPlaybackQualityRange', [q, q]); this.cmd('setPlaybackQuality', [q]); }
      this.theater();
    }
    /** Host: Music tab = audio only, Video tab = watch party (video in the stream area). */
    setVideoMode(b) { if (this.room && this.room.host) { this.state.video = !!b; this.broadcastSoon(); } this.theater(); this.emit(); }
    /** Clear everything the watch party put on the page (video position, controls, classes). */
    theaterOff() {
      if (this.tctl) { this.tctl.style.display = 'none'; this.tctl.classList.remove('is-on', 'q-open'); }
      if (this.ui) { this.ui.root.classList.remove('jt-theater', 'jt-corner'); this.ui.frame.removeAttribute('style'); }
      this.theaterOn = false; this.theaterWas = false;
    }
    setTheater(b) { localStorage.setItem('jt-theater', b ? '1' : '0'); this.theater(); this.emit(); }
    tick() {
      if (!this.room) return;
      const s = this.state;
      if (this.frameKind === 'yt' && s.cur) {
        if (!this.pinfo.seen && this.pinfo.st !== -2) this.pinfo.seen = true;
        if (this.pinfo.st === -2) this.handshake();
        if (!s.playing && (this.pinfo.st === 1 || this.pinfo.st === 3)) this.cmd('pauseVideo');      // host paused = paused for everyone, even if you clicked play
        if (s.playing) {
          if (this.pinfo.st === 2) this.cmd('playVideo');                              // someone clicked the video: keep playing
          if (this.pinfo.st !== 1 && Date.now() - this.since > 5000) this.needTap = true;  // autoplay was blocked
          if (!this.room.host && this.pinfo.st === 1 && Math.abs(this.pinfo.t - this.expected()) > 3) this.cmd('seekTo', [this.expected(), true]);   // drift fix
        }
      }
      if (this.room.host && this.status === 'live' && Date.now() - this.beat > 15000) this.broadcast();
      this.announceTick(); this.publicTick();
      if (!this.room.host && this.status === 'live' && Date.now() - this.lastPing > 30000) { this.lastPing = Date.now(); this.send({ t: 'ping', name: this.me.name }); }   // heartbeat: anyone who missed a message catches up
      this.renderUi();
    }

    /* ---------- floating mini player: one clean row. Cover art, never the video. ---------- */
    ensureUi() {
      if (this.ui || !document.body) return;
      const I = {
        play: '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>',
        pause: '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
        next: '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M6 5.5v13l9-6.5zM16.5 5H19v14h-2.5z"/></svg>',
        close: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        vol: '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        mute: '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
      };
      const root = document.createElement('div');
      root.className = 'jt-mini';
      root.innerHTML = `
        <div class="jt-cover"><div class="jt-frame"></div><img alt="" referrerpolicy="no-referrer"><span class="jt-eq"><i></i><i></i><i></i></span></div>
        <div class="jt-meta"><div class="jt-title"></div><div class="jt-sub"></div></div>
        <div class="jt-ctl">
          <button class="jt-b jt-play" type="button" title="Play / pause"></button>
          <button class="jt-b jt-next" type="button" title="Next"></button>
          <div class="jt-volwrap"><button class="jt-b jt-mute" type="button" title="Mute (just for you)"></button><div class="jt-volpop"><input class="jt-range" type="range" min="0" max="100" aria-label="Volume"></div></div>
          <button class="jt-b jt-min" type="button" title="Minimize"></button>
          <button class="jt-b jt-x" type="button" title="Hide player (music keeps playing)"></button>
        </div>
        <div class="jt-prog"><i></i></div>
        <div class="jt-sp"></div>`;
      document.body.append(root);
      const q = (s) => root.querySelector(s);
      this.icons = I;
      this.ui = { root, frame: q('.jt-frame'), sp: q('.jt-sp'), img: q('.jt-cover img'), title: q('.jt-title'), sub: q('.jt-sub'), prog: q('.jt-prog i'), play: q('.jt-play'), next: q('.jt-next'), mute: q('.jt-mute'), range: q('.jt-range'), x: q('.jt-x'), meta: q('.jt-meta') };
      this.ui.next.innerHTML = I.next; this.ui.x.innerHTML = I.close;
      const minBtn = q('.jt-min');
      minBtn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg>';
      const setMin = (b) => { this.mini = b; root.classList.toggle('is-min', b); localStorage.setItem('jt-mini-min', b ? '1' : '0'); };
      minBtn.onclick = () => setMin(true);
      q('.jt-cover').addEventListener('click', () => { if (this.mini) setMin(false); });
      setMin(this.mini);
      this.setHidden(localStorage.getItem('jt-mini-hide') === '1');
      this.ui.x.onclick = () => this.setHidden(true);   // leaving is done from the 🎵 panel, so closing never stops the music
      this.ui.play.onclick = () => this.setPlaying(!this.state.playing);
      this.ui.next.onclick = () => this.startNext();
      this.ui.mute.onclick = () => this.setMuted(!this.muted);
      this.ui.mute.onwheel = (e) => { e.preventDefault(); this.setVol(this.vol + (e.deltaY < 0 ? 5 : -5)); };
      this.ui.range.oninput = () => this.setVol(this.ui.range.value);
      // host: click the progress line to jump
      root.querySelector('.jt-prog').addEventListener('click', (e) => {
        if (!this.room || !this.room.host || !this.pinfo.d) return;
        const r = e.currentTarget.getBoundingClientRect();
        this.seek(((e.clientX - r.left) / r.width) * this.pinfo.d);
      });
      this.ui.meta.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const r = root.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        const move = (ev) => { root.style.left = Math.max(0, Math.min(innerWidth - 120, r.left + ev.clientX - sx)) + 'px'; root.style.top = Math.max(0, Math.min(innerHeight - 70, r.top + ev.clientY - sy)) + 'px'; root.style.bottom = 'auto'; };
        const up = () => { document.removeEventListener('mousemove', move, true); document.removeEventListener('mouseup', up, true); };
        document.addEventListener('mousemove', move, true); document.addEventListener('mouseup', up, true);
      });
    }

    renderUi() {
      const u = this.ui;
      if (!u || !this.room) return;
      const s = this.state, host = this.room.host, I = this.icons;
      const playing = s.playing && (this.frameKind !== 'yt' || this.pinfo.st === 1 || this.pinfo.st === 3);
      u.root.classList.toggle('is-playing', !!playing);
      u.root.classList.toggle('is-host', !!host);
      u.root.classList.toggle('is-sp', this.frameKind === 'sp');
      u.root.classList.toggle('is-idle', !s.cur);
      if (s.cur && u.img.getAttribute('src') !== s.cur.thumb) u.img.src = s.cur.thumb || '';
      u.title.textContent = s.cur ? s.cur.title : host ? 'Add a song in the Music tab' : 'Waiting for the host…';
      u.sub.textContent = this.needTap ? 'Click the cover to start the sound'
        : s.cur ? [s.cur.by && 'added by ' + s.cur.by, (s.qlen || s.queue.length) && `${s.qlen || s.queue.length} up next`].filter(Boolean).join(' · ')
        : this.status === 'live' ? 'Room ' + this.room.code : this.note || 'Connecting…';
      u.root.classList.toggle('needs-tap', !!this.needTap);
      u.play.innerHTML = s.playing ? I.pause : I.play;
      u.mute.innerHTML = this.muted || this.vol === 0 ? I.mute : I.vol;
      if (document.activeElement !== u.range) u.range.value = this.vol;
      u.range.style.setProperty('--p', this.vol + '%');
      const dur = this.pinfo.d || 0, pos = this.frameKind === 'yt' && this.pinfo.st >= 0 ? this.pinfo.t : this.livePos();
      u.prog.style.width = dur ? Math.min(100, (pos / dur) * 100) + '%' : '0%';
    }

    /* ---------- one entry point for the settings window ---------- */
    handle(cmd, arg) {
      switch (cmd) {
        case 'create': this.create(); break;
        case 'join': this.join(arg); break;
        case 'leave': this.leave(); break;
        case 'add': this.addLink(arg); break;
        case 'next': this.startNext(); break;
        case 'prev': this.prev(); break;
        case 'seek': this.seek(arg); break;
        case 'shuffle': this.shuffle(); break;
        case 'clear': this.clearQueue(); break;
        case 'repeat': this.cycleRepeat(); break;
        case 'up': this.moveUp(arg); break;
        case 'move': if (Array.isArray(arg)) this.moveTo(arg[0], arg[1]); break;
        case 'vote': this.vote(); break;
        case 'announce': this.setAnnounce(!!arg); break;
        case 'public': this.setPublic(!!arg); break;
        case 'createPublic': this.create(); this.setPublic(true); break;
        case 'duck': this.setDuck(!!arg); break;
        case 'theater': this.setTheater(!!arg); break;
        case 'livepip': localStorage.setItem('jt-livepip', arg ? '1' : '0'); this.theater(); this.emit(); break;
        case 'open': this.setOpen(!!arg); break;
        case 'watch': if (!this.room) this.create(); this.setTheater(true); if (arg !== 'quiet' && BTC.jams && BTC.jams.open) BTC.jams.open(); this.emit(); break;
        case 'saveQueue': this.saveQueue(arg); break;
        case 'loadSaved': this.loadSaved(arg); break;
        case 'deleteSaved': this.deleteSaved(arg); break;
        case 'playRecent': this.playRecent(arg); break;
        case 'forgetRecent': this.forgetRecent(arg); break;
        case 'toggle': this.setPlaying(!!arg); break;
        case 'remove': this.removeItem(arg); break;
        case 'playNow': this.playNow(arg); break;
        case 'open': this.setOpen(!!arg); break;
        case 'vol': this.setVol(arg); break;
        case 'mute': this.setMuted(!!arg); break;
        case 'copy': this.copyInvite(); break;
        default: break;
      }
    }
  }

  BTC.music = new Music();
  BTC.musicLinks = { parseLink, fmt };
})(globalThis);
