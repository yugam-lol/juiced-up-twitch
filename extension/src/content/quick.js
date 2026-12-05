/* Juiced Up Twitch — 🎵 quick button next to Follow / bell on the channel header.
 * One click opens a small panel that does everything music: host, join, invite, add a link or search a song by name. */
(function (g) {
  const BTC = g.BTC;
  const M = () => BTC.music;
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>';
  const esc = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  let live = null;            // a room announced on this channel: { code, host, title, n, ts }

  function savedList(m) {
    const sv = m.saved(), rc = m.recents();
    if (!sv.length && !rc.length) return '';
    const hidden = localStorage.getItem('jt-qpl-hide') === '1';
    const rows = [
      ...sv.map((x, i) => `<div class="jt-qpl"><button class="jt-qplb" data-a="saved" data-i="${i}"><span class="jt-qpli">▶</span><span>${esc(x.name)}</span><small>${x.items.length} songs</small></button><button class="jt-tx" data-a="delsaved" data-i="${i}" title="Remove">✕</button></div>`),
      ...rc.map((x) => `<div class="jt-qpl"><button class="jt-qplb" data-a="recent" data-u="${esc(x.url)}"><span class="jt-qpli">▶</span><span>${esc(x.name)}</span><small>playlist</small></button><button class="jt-tx" data-a="forget" data-u="${esc(x.url)}" title="Remove">✕</button></div>`),
    ];
    return `<div class="jt-qsech"><span>Your playlists</span><small title="Saved in this browser only">only you see these</small><button class="jt-qtog" data-a="plhide">${hidden ? 'Show' : 'Hide'}</button></div>
      ${hidden ? '' : `<div class="jt-qpls">${rows.join('')}</div>`}`;
  }

  /** The whole queue: the host clicks any song to play it now, or ✕ to drop it. */
  function queueList(m, host) {
    const q = ((host ? m.state.queue : (m.snapshot().queue || [])) || []).filter((x) => pmode === 'video' ? x.v : !x.v);
    if (!q.length) return '';
    const open = localStorage.getItem('jt-qopen') !== '0';
    return `<div class="jt-qsech"><span>Up next</span><small>${q.length} ${pmode === 'video' ? 'video' : 'song'}${q.length === 1 ? '' : 's'}${host ? ' · click one to play it' : ''}</small><button class="jt-qtog" data-a="qopen">${open ? 'Hide' : 'Show all'}</button></div>
      ${open ? `<div class="jt-qpls jt-qall">${q.map((x, i) => `<div class="jt-qpl"><button class="jt-qplb" ${host ? `data-a="playnow" data-id="${esc(x.id)}"` : 'disabled'}><span class="jt-qpln">${i + 1}</span><span>${esc(x.title || 'Loading…')}</span><small>${x.dur ? fmt(x.dur) : ''}</small></button>${host ? `<button class="jt-tx" data-a="qrm" data-id="${esc(x.id)}" title="Remove">✕</button>` : ''}</div>`).join('')}</div>` : ''}`;
  }

  let btn = null, pop = null, results = [], searching = false, lastQ = '', sig = '';

  /** Top bar, right side: the item that holds the Inbox icon (our buttons go just before it). */
  function navSpot() {
    // logged in: before Inbox. Logged out (or incognito): before "Log In"
    const el = document.querySelector('[data-a-target="inbox-button"], button[aria-label="Inbox"], [data-a-target="whisper-box-button"], button[aria-label="Whispers"], [data-a-target="top-nav-get-bits-button"]')
      || document.querySelector('[data-a-target="login-button"], [data-a-target="signup-button"], [data-a-target="user-menu-toggle"]');
    if (!el) return null;
    let item = el;
    for (let i = 0; i < 8 && item.parentElement && item.parentElement.childElementCount === 1; i++) item = item.parentElement;
    return item.parentElement ? item : null;
  }

  BTC.navSpot = navSpot;
  /** Where Twitch's chat column is on screen (null when chat is hidden). */
  BTC.chatRect = () => {
    for (const el of document.querySelectorAll('.stream-chat, .chat-shell, [data-test-selector="chat-room-component-layout"], .chat-room')) {
      const r = el.getBoundingClientRect();
      if (r.width > 200 && r.height > 200) return r;
    }
    return null;
  };
  /** Pin a small card to the top of chat (or the top-right corner when there's no chat). */
  BTC.dockTop = (el) => {
    const r = BTC.chatRect();
    if (r) { el.style.left = Math.round(r.left + 10) + 'px'; el.style.top = Math.round(r.top + 58) + 'px'; el.style.width = Math.round(Math.min(340, r.width - 20)) + 'px'; el.style.right = 'auto'; }
    else { el.style.left = 'auto'; el.style.right = '16px'; el.style.top = '60px'; el.style.width = '320px'; }
  };
  /** The Juiced Up button: sits in Twitch's own button row (left of the heart) and opens the settings window. */
  let jbtn = null, wbtn = null;
  function placeJuice() {
    const spot = navSpot();
    if (!spot) return;
    if (!jbtn) {
      jbtn = document.createElement('button');
      jbtn.type = 'button';
      jbtn.className = 'jt-nav jt-jbtn';
      jbtn.title = 'Juiced Up settings';
      jbtn.setAttribute('aria-label', 'Juiced Up settings');
      const img = document.createElement('img');
      img.alt = ''; img.src = chrome.runtime.getURL('icons/icon32.png');
      jbtn.append(img);
      jbtn.addEventListener('mousedown', (e) => e.stopPropagation());
      jbtn.addEventListener('click', (e) => { e.stopPropagation(); if (BTC.toggleSettings) BTC.toggleSettings(); });
    }
    if (jbtn.parentElement !== spot.parentElement) spot.parentElement.insertBefore(jbtn, spot);
  }

  localStorage.removeItem('jt-bpos2');
  function savedPos() { return null; }   // the 🎵 button always sits in the top bar (no more dragging)

  /** The 🎵 button lives next to the heart (Follow) button, like before.
   *  Drag it and it floats wherever you drop it; right-click puts it back next to the heart. */
  function place() {
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jt-qbtn jt-nav';
      btn.title = 'Listen together (Juiced Up)';
      btn.innerHTML = ICON + '<i class="jt-qdot"></i>';
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); localStorage.removeItem('jt-bpos2'); btn.remove(); place(); });
      btn.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        if (e.button !== 0 || true) return;
        const r = btn.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        let moved = false;
        const move = (ev) => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          if (!moved) { moved = true; btn.classList.add('is-float', 'is-drag'); if (btn.parentElement !== document.body) document.body.append(btn); }
          const x = Math.max(0, Math.min(innerWidth - r.width, r.left + ev.clientX - sx)), y = Math.max(0, Math.min(innerHeight - r.height, r.top + ev.clientY - sy));
          btn.style.left = x + 'px'; btn.style.top = y + 'px';
          localStorage.setItem('jt-bpos2', JSON.stringify({ x, y }));
        };
        const up = () => {
          document.removeEventListener('mousemove', move, true); document.removeEventListener('mouseup', up, true);
          btn.classList.remove('is-drag');
          if (moved) { btn.dataset.dragged = '1'; setTimeout(() => delete btn.dataset.dragged, 0); position(); }
        };
        document.addEventListener('mousemove', move, true); document.addEventListener('mouseup', up, true);
      });
      btn.addEventListener('click', (e) => { e.stopPropagation(); if (!btn.dataset.dragged) openMode('music'); });
      update();
    }
    placeJuice();
    const sp = savedPos();
    if (sp) {                                            // floating where you dropped it
      btn.classList.add('is-float');
      if (btn.parentElement !== document.body) document.body.append(btn);
      btn.style.left = Math.max(0, Math.min(innerWidth - 36, sp.x)) + 'px';
      btn.style.top = Math.max(0, Math.min(innerHeight - 30, sp.y)) + 'px';
      return;
    }
    btn.classList.remove('is-float'); btn.style.left = btn.style.top = '';
    const spot = navSpot();
    if (!spot) return;
    // top bar order: [🎵] [Juiced Up] [Inbox] [Whispers] …
    if (btn.parentElement !== spot.parentElement) spot.parentElement.insertBefore(btn, spot);
    const after = btn.nextSibling === wbtn ? wbtn.nextSibling : btn.nextSibling;
    if (jbtn && jbtn.parentElement === spot.parentElement && after !== jbtn) spot.parentElement.insertBefore(btn, jbtn);
  }
  /** 📺 Watch together, right after the 🎵 button in the top bar. */
  function placeWatch() {
    if (!wbtn) {
      wbtn = document.createElement('button');
      wbtn.type = 'button';
      wbtn.className = 'jt-qbtn jt-nav jt-wbtn';
      wbtn.title = 'Watch together (YouTube, synced with your room)';
      wbtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="13" rx="2"/><path d="M10 9.5v4l3.5-2z" fill="currentColor"/><path d="M8 21h8"/></svg>';
      wbtn.addEventListener('mousedown', (e) => e.stopPropagation());
      wbtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const m = M(); if (!m) return;
        openMode('video');
      });
    }
    const spot = navSpot();
    if (!spot) return;
    const par = spot.parentElement;
    if (btn && btn.parentElement === par) { if (btn.nextSibling !== wbtn) par.insertBefore(wbtn, btn.nextSibling); }
    else if (wbtn.parentElement !== par) par.insertBefore(wbtn, spot);
  }
  g.addEventListener('resize', () => { if (btn && savedPos()) place(); if (pop) position(); });

  let pmode = 'music';                         // which panel: 'music' (🎵) or 'video' (📺)
  function openMode(md) {
    if (pop && pop.isConnected && pmode === md) { toggle(false); return; }
    pmode = md;
    if (pop && pop.isConnected) { pop.className = 'jt-qpop jt-qpop--' + md; results = []; lastQ = ''; render(true); } else toggle(true);
  }
  function toggle(force) {
    const show = force != null ? force : !(pop && pop.isConnected);
    if (!show) { if (pop) pop.remove(); pop = null; return; }
    pop = document.createElement('div');
    pop.className = 'jt-qpop jt-qpop--' + pmode;
    pop.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.append(pop);
    sig = '';
    render(true);
    position();
  }
  function position() {
    if (!pop || !btn) return;
    const saved = JSON.parse(localStorage.getItem('jt-qpos') || 'null');
    if (saved) { pop.style.left = Math.max(0, Math.min(innerWidth - 120, saved.x)) + 'px'; pop.style.top = Math.max(0, Math.min(innerHeight - 60, saved.y)) + 'px'; return; }
    const r = btn.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 8) + 'px';
    pop.style.left = Math.round(Math.max(8, Math.min(innerWidth - 348, r.right - 340))) + 'px';
  }
  document.addEventListener('pointerdown', (e) => {
    if (!pop || !pop.isConnected) return;
    const t = e.target;
    if (pop.contains(t) || (btn && btn.contains(t)) || (wbtn && wbtn.contains(t))) return;
    toggle(false);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop && pop.isConnected) toggle(false); }, true);
  g.addEventListener('resize', position);
  g.addEventListener('scroll', position, true);

  /** Types the invite into Twitch's chat box (you press Enter). It's a plain code, not a link. */
  function inviteToChat() {
    const m = M(); if (!m || !m.room) return;
    const text = 'JUICE-' + m.room.code + ' 🎵 join my listening room (Juiced Up)';
    const box = document.querySelector('[data-a-target="chat-input"]');
    if (box) {
      // type it through Twitch's own editor (slate-bridge), so you can still edit or delete it afterwards
      box.focus();
      const id = 'inv' + Date.now();
      const done = (e) => {
        if (e.source !== window || !e.data || e.data.jt !== 'emote-done' || e.data.id !== id) return;
        g.removeEventListener('message', done);
        if (!e.data.ok) { m.copyInvite(); m.note = 'Couldn’t type it in chat, so the invite was copied. Paste it with Ctrl+V.'; m.emit(); }
      };
      g.addEventListener('message', done);
      setTimeout(() => window.postMessage({ jt: 'emote', id, text, len: 0 }, '*'), 60);
      m.note = 'Invite typed in chat — press Enter to send.';
    } else m.copyInvite();
    m.emit();
  }

  async function runSearch(q, asVideo) {
    const m = M(); if (!m) return;
    if (BTC.musicLinks.parseLink(q)) { m.addAsVideo = !!asVideo; m.addLink(q).finally(() => { m.addAsVideo = false; }); clearInput(); return; }
    if (!q.trim()) return;
    searching = true; lastQ = q; results = []; render(true);
    const r = await new Promise((res) => {
      try { chrome.runtime.sendMessage({ type: 'ytsearchList', q }, (x) => res(chrome.runtime.lastError || !x || !x.ok ? [] : x.data)); } catch { res([]); }
    });
    if (lastQ !== q) return;
    searching = false; results = r || []; render(true);
  }
  const cur0 = (m) => { const c = m.snapshot().cur; return c ? c.id + (c.v ? 'v' : '') : ''; };
  function clearInput() { const i = pop && pop.querySelector('.jt-qin'); if (i) i.value = ''; results = []; lastQ = ''; }

  function render(force) {
    if (!pop) return;
    const m = M(); if (!m) return;
    const snap = m.snapshot();
    const key = JSON.stringify([snap.room, snap.status, snap.note, snap.cur && snap.cur.id, snap.playing, snap.qlen, m.hidden, snap.votes, snap.need, snap.muted, (m.room && m.room.host ? m.state.queue : snap.queue || []).map((x) => x.id + (x.title || '')).join(), localStorage.getItem('jt-qopen'), !!m.lastSession(), m.theaterOn, cur0(m), pmode, snap.voted, snap.announce, snap.pub, snap.duck, live && live.code, jamKey(), m.recents().length, m.saved().length, (snap.people || []).length, results.map((x) => x.id), searching]);
    const bar = pop.querySelector('.jt-qprog i');
    if (bar) bar.style.width = snap.dur ? Math.min(100, (snap.pos / snap.dur) * 100) + '%' : '0%';
    const tm = pop.querySelector('.jt-qtime'); if (tm) tm.textContent = snap.dur ? `${fmt(snap.pos)} / ${fmt(snap.dur)}` : '';
    const sk = pop.querySelector('.jt-qseek');
    if (sk && !sk.matches(':active')) { if (snap.dur) sk.max = Math.round(snap.dur); sk.value = Math.round(snap.pos || 0); sk.style.setProperty('--p', (snap.dur ? Math.min(100, (snap.pos / snap.dur) * 100) : 0) + '%'); }
    if (!force && key === sig) return;
    sig = key;
    const typed = pop.querySelector('.jt-qin'), keep = typed ? typed.value : '', had = document.activeElement === typed;
    const note = snap.note ? `<div class="jt-qnote">${esc(snap.note)}</div>` : '';

    if (!snap.room && pmode === 'video') {
      pop.innerHTML = `
        <div class="jt-qh"><span class="jt-qmode">▶</span>Watch together</div>
        <div class="jt-qnote">Watch YouTube videos in sync with chatters. Videos show in the stream area while this channel is offline.</div>
        ${live ? `<div class="jt-qjam"><span class="jt-tic">▶</span><div><b>${esc(live.host)}’s room</b><small>${esc(live.title || 'Room open')} · ${live.n || 1} watching</small></div><button class="jt-tbtn" data-a="joinlive">Tune in</button></div>` : ''}
        <div class="jt-qstart jt-qstart1"><button class="jt-qcard" data-a="host"><b>Start a watch party</b><small>Share the code so others can join</small></button></div>
        <div class="jt-qrow"><input class="jt-qcode" placeholder="Have a code? JUICE-AB12CD34" spellcheck="false"><button class="jt-qsec" data-a="join">Join</button></div>
        ${note}`;
    } else if (!snap.room) {
      pop.innerHTML = `
        <div class="jt-qh"><span class="jt-qmode">♪</span>Listen together</div>
        ${live ? `<div class="jt-qsech"><span>On this channel</span></div><div class="jt-qjam"><span class="jt-tic">♪</span><div><b>${esc(live.host)}’s room</b><small>${esc(live.title || 'Room open')} · ${live.n || 1} listening</small></div><button class="jt-tbtn" data-a="joinlive">Tune in</button></div>` : ''}
        ${(() => { const l = m.lastSession(); if (!l) return ''; const c = l.state.cur; return `<div class="jt-qjam jt-qresume"><span class="jt-tic">↻</span><div><b>Pick up where you left off</b><small>${esc(c ? c.title : 'Your queue')} · ${c ? fmt(l.state.pos) + ' in · ' : ''}${(l.state.queue || []).length} up next</small></div><button class="jt-tbtn" data-a="resume">Resume</button><button class="jt-tx" data-a="forgetlast" title="Forget it">✕</button></div>`; })()}
        ${jamList()}
        <div class="jt-qstart">
          <button class="jt-qcard" data-a="host"><b>Start a room</b><small>Only people with your code can join</small></button>
          <button class="jt-qcard" data-a="hostpub"><b>Start a public jam</b><small>Anyone with Juiced Up can tune in</small></button>
        </div>
        <div class="jt-qrow"><input class="jt-qcode" placeholder="Have a code? JUICE-AB12CD34" spellcheck="false"><button class="jt-qsec" data-a="join">Join</button></div>
        ${savedList(m)}
        ${note}`;
    } else {
      const host = snap.room.host, cur = snap.cur;
      const res = searching ? '<div class="jt-qnote">Searching…</div>'
        : (results.length ? `<div class="jt-qsech"><span>Results</span><small>${esc(lastQ)}</small><button class="jt-qtog" data-a="closeres">Close ✕</button></div>` : '') + results.map((x, i) => `<div class="jt-qres" data-i="${i}"><img referrerpolicy="no-referrer" src="${esc(x.thumb)}" alt=""><div><b>${esc(x.title)}</b><small>${esc(x.ch)}${x.dur ? ' · ' + fmt(x.dur) : ''}</small></div><span>+</span><div class="jt-qadd">${pmode === 'video' ? '<button data-k="video">▶ Watch</button>' : '<button data-k="song">+ Add</button>'}</div></div>`).join('');
      pop.innerHTML = `
        <div class="jt-qh"><span><span class="jt-qmode">${pmode === 'video' ? '▶' : '♪'}</span>${pmode === 'video' ? 'Watch party' : 'Music room'} · <code>JUICE-${esc(snap.room.code)}</code></span><span class="jt-qppl" tabindex="0">👥 ${(snap.people || []).length || 1}<span class="jt-qpeople"><b>In this room</b>${(snap.people || [snap.me || 'you']).map((p, i) => `<span>${i === 0 ? '👑 ' : ''}${esc(p)}</span>`).join('')}</span></span></div>
        ${pmode === 'video' && cur && cur.v ? `<span class="jt-qbadge">${m.theaterOn ? '▶ Showing on stream' : document.querySelector('.channel-root__player--offline') ? '▶ Video' : '▶ Video · audio only while live'}</span>` : ''}
        ${cur ? `<div class="jt-qnow"><img referrerpolicy="no-referrer" src="${esc(cur.thumb || '')}" alt=""><div><b>${esc(cur.title)}</b><small class="jt-qtime"></small></div>
          ${host ? `<button class="jt-qic" data-a="prev" title="Previous">⏮</button><button class="jt-qic" data-a="play" title="Play / pause">${snap.playing ? '⏸' : '▶'}</button><button class="jt-qic" data-a="next" title="Next">⏭</button>` : ''}</div>
          ${host ? `<input class="jt-qseek jt-range" type="range" min="0" max="${Math.max(1, Math.round(snap.dur || 0))}" step="1" value="${Math.round(snap.pos || 0)}" title="Drag to jump anywhere in the song">` : '<div class="jt-qprog"><i></i></div>'}` : `<div class="jt-qnote">${host ? 'Nothing playing yet — add something below.' : 'Waiting for the host…'}</div>`}
        ${`<div class="jt-qreact"><button class="jt-qic jt-qmute" data-a="mute" title="Mute / unmute">${snap.muted || !snap.vol ? '🔇' : snap.vol < 50 ? '🔉' : '🔊'}</button><input class="jt-qvol jt-range" type="range" min="0" max="100" value="${snap.muted ? 0 : snap.vol}" style="--p:${snap.muted ? 0 : snap.vol}%" title="Volume (just for you)"><span style="flex:1"></span>
          ${cur && !host ? `<button class="jt-qsec jt-qvote${snap.voted ? ' is-on' : ''}" data-a="vote" title="Vote to skip — skips when half the room agrees">👎 Skip ${snap.votes || 0}/${snap.need || 1}</button>` : ''}</div>`}
        ${queueList(m, host)}
        <div class="jt-qrow">${pmode === 'video' ? '<input class="jt-qin" placeholder="Paste a YouTube link or search a video…" spellcheck="false"><button class="jt-qsec jt-qprimary" data-a="watchgo">▶ Watch</button>' : '<input class="jt-qin" placeholder="Paste a song link or search…" spellcheck="false"><button class="jt-qsec jt-qprimary" data-a="go">Add</button>'}</div>
        ${res}
        <div class="jt-qsech"><span>Room settings</span></div>
        <div class="jt-qopts">
          ${host ? `<label class="jt-qsw" title="Viewers here with Juiced Up get a Tune in pop-up"><span>Show on this channel</span><input type="checkbox" data-o="announce" ${snap.announce ? 'checked' : ''}><i></i></label><label class="jt-qsw" title="Everyone with Juiced Up watching this channel can see and join it"><span>Public jam</span><input type="checkbox" data-o="public" ${snap.pub ? 'checked' : ''}><i></i></label>` : ''}
          ${pmode === 'video' ? `<label class="jt-qsw" title="YouTube videos fill the stream area while this channel is offline"><span>Show videos on offline channels</span><input type="checkbox" data-o="theater" ${localStorage.getItem('jt-theater') !== '0' ? 'checked' : ''}><i></i></label>` : ''}
          ${pmode === 'music' ? `<label class="jt-qsw" title="Music gets quieter while the stream is loud"><span>Lower when streamer talks</span><input type="checkbox" data-o="duck" ${snap.duck ? 'checked' : ''}><i></i></label>` : ''}
        </div>
        ${note}
        <div class="jt-qfoot">
          ${host ? '<button class="jt-qsec" data-a="invite">Invite chat</button><button class="jt-qsec" data-a="copy">Copy code</button>' : ''}
          <button class="jt-qsec" data-a="hide" title="Show or hide the floating player (music keeps playing)">${m.hidden ? 'Show player' : 'Hide player'}</button>
          ${host ? '<button class="jt-qsec" data-a="save" title="Save this queue as a playlist (only you see it)">Save queue</button>' : ''}
        </div>
        <div class="jt-qend"><span class="jt-qmut">${snap.qlen || 0} up next</span><button class="jt-qsec jt-qdanger" data-a="leave">${host ? 'End room' : 'Leave room'}</button>
        </div>`;
    }
    const head = pop.querySelector('.jt-qh');
    if (head) {
      head.title = 'Drag to move · double-click to put it back';
      head.addEventListener('dblclick', () => { localStorage.removeItem('jt-qpos'); position(); });
      head.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = pop.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        const move = (ev) => {
          const x = Math.max(0, Math.min(innerWidth - 120, r.left + ev.clientX - sx)), y = Math.max(0, Math.min(innerHeight - 60, r.top + ev.clientY - sy));
          pop.style.left = x + 'px'; pop.style.top = y + 'px';
          localStorage.setItem('jt-qpos', JSON.stringify({ x, y }));
        };
        const up = () => { document.removeEventListener('mousemove', move, true); document.removeEventListener('mouseup', up, true); };
        document.addEventListener('mousemove', move, true); document.addEventListener('mouseup', up, true);
      });
    }
    pop.querySelectorAll('img').forEach((im) => { im.referrerPolicy = 'no-referrer'; im.onerror = () => { im.style.visibility = 'hidden'; }; if (im.complete && !im.naturalWidth && im.src) im.src = im.src; });
    const inp = pop.querySelector('.jt-qin');
    if (inp) { inp.value = keep; if (had) inp.focus(); inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') runSearch(inp.value, pmode === 'video'); else if (e.key === 'Escape' && results.length) { results = []; lastQ = ''; inp.value = ''; render(true); } }); }
    const code = pop.querySelector('.jt-qcode');
    if (code) code.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') m.join(code.value); });
    pop.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.a;
      if (a === 'host') m.create();
      else if (a === 'hostpub') { m.create(); m.setPublic(true); }
      else if (a === 'join') m.join(code.value);
      else if (a === 'go') runSearch(inp.value, false);
      else if (a === 'watchgo') runSearch(inp.value, true);
      else if (a === 'closeres') { results = []; lastQ = ''; searching = false; const i2 = pop.querySelector('.jt-qin'); if (i2) i2.value = ''; render(true); }
      else if (a === 'invite') inviteToChat();
      else if (a === 'copy') m.copyInvite();
      else if (a === 'leave') m.leave();
      else if (a === 'hide') m.setHidden(!m.hidden);
      else if (a === 'vote') m.vote();
      else if (a === 'save') m.saveQueue();
      else if (a === 'joinlive' && live) m.join(live.code);
      else if (a === 'jam') m.join(b.dataset.c);
      else if (a === 'saved') m.loadSaved(+b.dataset.i);
      else if (a === 'delsaved') m.deleteSaved(+b.dataset.i);
      else if (a === 'forget') m.forgetRecent(b.dataset.u);
      else if (a === 'resume') m.resumeLast();
      else if (a === 'forgetlast') m.forgetLast();
      else if (a === 'qopen') { localStorage.setItem('jt-qopen', localStorage.getItem('jt-qopen') === '0' ? '1' : '0'); render(true); }
      else if (a === 'playnow') m.playNow(b.dataset.id);
      else if (a === 'qrm') m.removeItem(b.dataset.id);
      else if (a === 'plhide') { localStorage.setItem('jt-qpl-hide', localStorage.getItem('jt-qpl-hide') === '1' ? '0' : '1'); render(true); }
      else if (a === 'recent') m.playRecent(b.dataset.u);
      else if (a === 'play') m.setPlaying(!m.state.playing);
      else if (a === 'mute') m.setMuted(!m.muted);
      else if (a === 'next') m.startNext();
      else if (a === 'prev') m.prev();
    }));
    const seekEl = pop.querySelector('.jt-qseek');
    if (seekEl) {
      seekEl.addEventListener('input', () => { seekEl.style.setProperty('--p', (seekEl.max ? (seekEl.value / seekEl.max) * 100 : 0) + '%'); const tm = pop.querySelector('.jt-qtime'); if (tm && seekEl.max > 1) tm.textContent = `${fmt(+seekEl.value)} / ${fmt(+seekEl.max)}`; });
      seekEl.addEventListener('change', () => m.seek(+seekEl.value));
    }
    const vol = pop.querySelector('.jt-qvol');
    if (vol) vol.addEventListener('input', () => { const v = +vol.value; vol.style.setProperty('--p', v + '%'); if (m.muted && v) m.setMuted(false); m.setVol(v); const b = pop.querySelector('.jt-qmute'); if (b) b.textContent = !v ? '🔇' : v < 50 ? '🔉' : '🔊'; });
    pop.querySelectorAll('[data-o]').forEach((c) => c.addEventListener('change', () => { if (c.dataset.o === 'announce') m.setAnnounce(c.checked); else if (c.dataset.o === 'public') m.setPublic(c.checked); else if (c.dataset.o === 'theater') m.setTheater(c.checked); else m.setDuck(c.checked); }));
    pop.querySelectorAll('.jt-qres').forEach((r) => r.addEventListener('click', (e) => {
      const x = results[+r.dataset.i]; if (!x) return;
      const video = pmode === 'video';
      m.addAsVideo = video;
      m.addPicked({ src: 'yt', ref: x.id, title: x.title, thumb: x.thumb, dur: x.dur });
      m.addAsVideo = false;
      r.classList.add('is-added');
      r.querySelectorAll('.jt-qadd button').forEach((b) => { b.classList.toggle('is-done', b.dataset.k === (video ? 'video' : 'song')); if (b.dataset.k === (video ? 'video' : 'song')) b.textContent = '✓ Added'; });
    }));
  }

  function update() {
    const m = M();
    if (btn) btn.classList.toggle('is-live', !!(m && m.room));
    if (btn) btn.classList.toggle('is-playing', !!(m && m.room && m.state.playing));
    if (btn) btn.classList.toggle('is-avail', !!(live && !(m && m.room)));
    render(false);
  }

  function boot() {
    if (!M()) return setTimeout(boot, 300);
    M().onChange(update);
    M().onInvite(showToast);
    watchChannel();
    watchJams();
    hotkeys();
    setInterval(() => { place(); placeWatch(); update(); }, 1000);
  }
  /* ---------- toast: a room invite or a live channel room → one-click Join ---------- */
  let toastEl = null, toastKey = '';
  function showToast(code, who, sub) {
    const m = M(); if (!m || m.room || !code || toastKey === code) return;
    toastKey = code;
    if (toastEl) toastEl.remove();
    toastEl = document.createElement('div');
    toastEl.className = 'jt-toast';
    toastEl.innerHTML = `<span class="jt-tic">♪</span><div><b>${esc(who || 'Someone')}’s music room</b><small>${esc(sub || 'Listen along with chat')}</small></div><button class="jt-tbtn" data-a="j">Tune in</button><button class="jt-tx" data-a="x" title="Dismiss" aria-label="Dismiss">✕</button>`;
    toastEl.querySelector('[data-a=j]').onclick = () => { m.join(code); toastEl.remove(); };
    toastEl.querySelector('[data-a=x]').onclick = () => toastEl.remove();
    document.body.append(toastEl); BTC.dockTop(toastEl);
    const el = toastEl; setTimeout(() => el.remove(), 15000);
  }

  /* ---------- public jams: open rooms anyone can join, shown on every page with chat ---------- */
  const jams = new Map();          // code -> { code, host, title, thumb, n, ts }
  const seenJams = new Set(JSON.parse(sessionStorage.getItem('jt-jams-seen') || '[]'));
  let jamAlerts = true;
  const jamLive = () => [...jams.values()].filter((j) => Date.now() - j.ts < 75000 && j.ch === String(M().channel() || '').toLowerCase()).sort((a, b) => b.n - a.n);
  const jamKey = () => jamLive().map((j) => j.code + j.n + j.title).join();
  function jamList() {
    const m = M(), list = jamLive().filter((j) => !(m.room && m.room.code === j.code)).slice(0, 6);
    if (!list.length) return '';
    return `<div class="jt-qsech"><span>Public jams</span><small>${list.length} live</small></div>${list.map((j) => `<div class="jt-qjam"><span class="jt-tic">♪</span><div><b>${esc(j.host)}</b><small>${esc(j.title || 'Starting up')} · ${j.n} listening</small></div><button class="jt-tbtn" data-a="jam" data-c="${esc(j.code)}">Tune in</button></div>`).join('')}`;
  }
  function watchJams() {
    const load = (s) => { jamAlerts = !s || !s.music || s.music.jamAlerts !== false; };
    BTC.settings.load().then(load); BTC.settings.onChange(load);
    BTC.bus.sub('jams/+', (j) => {
      if (j && j.end && j.code) { jams.delete(j.code); update(); return; }
      if (!j || !j.code || !/^[A-HJKMNP-Z2-9]{8}$/.test(j.code) || Date.now() - j.ts > 75000) return;
      if (!j.ch || String(j.ch).toLowerCase() !== String(M().channel() || '').toLowerCase()) return;   // only this channel's jams
      const fresh = !jams.has(j.code);
      jams.set(j.code, { ch: String(j.ch || '').toLowerCase(), code: j.code, host: String(j.host || '').slice(0, 24), title: String(j.title || '').slice(0, 80), n: Math.min(999, +j.n || 1), ts: j.ts });
      const m = M();
      if (fresh && jamAlerts && !seenJams.has(j.code) && M().channel() && !(m.room)) {
        seenJams.add(j.code); sessionStorage.setItem('jt-jams-seen', JSON.stringify([...seenJams].slice(-50)));
        showToast(j.code, jams.get(j.code).host, (j.title ? 'Public jam · ' + String(j.title).slice(0, 60) : 'Public jam · anyone can join') + ' · 👥 ' + (+j.n || 1));
      }
      update();
    });
    setInterval(() => { for (const [c, j] of jams) if (Date.now() - j.ts > 75000) jams.delete(c); }, 20000);
  }
  BTC.jams = { list: jamLive, open: () => { if (!(pop && pop.isConnected)) toggle(true); }, openMode };

  /* ---------- rooms announced on this channel (host turned on "Show on this channel") ---------- */
  let chUnsub = null, chName = '';
  function watchChannel() {
    setInterval(() => {
      const m = M(), ch = m.channel();
      if (live && Date.now() - live.ts > 75000) { live = null; update(); }
      if (ch === chName) return;
      chName = ch; live = null;
      if (chUnsub) { chUnsub(); chUnsub = null; }
      if (!ch) return;
      chUnsub = BTC.bus.sub('chan/' + ch, (a) => {
        if (a.end) { live = null; update(); return; }
        if (!a.code || !/^[A-HJKMNP-Z2-9]{8}$/.test(a.code) || Date.now() - a.ts > 75000) return;
        live = { code: a.code, host: String(a.host || '').slice(0, 24), title: String(a.title || '').slice(0, 80), n: +a.n || 1, ts: a.ts };
        if (!(m.room && m.room.code === a.code)) showToast(a.code, live.host, live.title ? 'Now playing: ' + live.title : 'Live on this channel');
        update();
      });
    }, 3000);
  }

  /* ---------- reactions float up from the player (or the 🎵 button when the player is hidden) ---------- */
  function floatReact(e, who) {
    const m = M();
    const anchor = (m.ui && !m.hidden && m.ui.root.getBoundingClientRect()) || (btn && btn.getBoundingClientRect());
    if (!anchor || !anchor.width) return;
    const f = document.createElement('div');
    f.className = 'jt-float';
    f.innerHTML = `<span>${e}</span>${who ? `<small>${esc(who)}</small>` : ''}`;
    f.style.left = Math.round(anchor.left + 20 + Math.random() * Math.max(10, Math.min(anchor.width - 40, 200))) + 'px';
    f.style.top = Math.round(anchor.top - 10) + 'px';
    document.body.append(f);
    setTimeout(() => f.remove(), 2400);
  }

  /* ---------- hotkeys (set them on the Hotkeys page) ---------- */
  const HK_DEFAULT = { play: 'Alt+P', next: 'Alt+.', prev: 'Alt+,', mute: 'Alt+M', volUp: 'Alt+=', volDown: 'Alt+-', panel: 'Alt+J', vote: 'Alt+S', hide: 'Alt+H' };
  function comboOf(e) {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return '';
    const k = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5)
      : ({ Period: '.', Comma: ',', Equal: '=', Minus: '-', Space: 'Space', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' })[e.code] || e.key;
    return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', k].filter(Boolean).join('+');
  }
  BTC.hotkeyCombo = comboOf;
  BTC.HK_DEFAULT = HK_DEFAULT;
  function hotkeys() {
    let hk = { enabled: true, map: HK_DEFAULT };
    const load = (s) => { if (s && s.hotkeys) hk = { enabled: s.hotkeys.enabled !== false, map: { ...HK_DEFAULT, ...(s.hotkeys.map || {}) } }; };
    BTC.settings.load().then(load); BTC.settings.onChange(load);
    document.addEventListener('keydown', (e) => {
      if (!hk.enabled) return;
      const c = comboOf(e); if (!c || !/(Ctrl|Alt|Meta)\+/.test(c)) return;     // only modifier combos, so typing in chat is never hijacked
      const act = Object.keys(hk.map).find((k) => hk.map[k] === c);
      if (!act) return;
      const m = M();
      e.preventDefault(); e.stopPropagation();
      if (act === 'panel') { place(); openMode('music'); return; }
      if (!m.room) return;
      if (act === 'play') m.setPlaying(!m.state.playing);
      else if (act === 'next') m.room.host ? m.startNext() : m.vote();
      else if (act === 'prev') m.prev();
      else if (act === 'mute') m.setMuted(!m.muted);
      else if (act === 'volUp') m.setVol(m.vol + 5);
      else if (act === 'volDown') m.setVol(m.vol - 5);
      else if (act === 'vote') m.vote();
      else if (act === 'hide') m.setHidden(!m.hidden);
    }, true);
  }

  boot();
})(globalThis);
