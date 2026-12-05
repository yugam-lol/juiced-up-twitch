/* Juiced Up Twitch — friends and group chats.
 *
 * Identity is your Twitch login (from the twitch.tv cookie). Everything travels over the shared bus (shared/bus.js):
 *   req/<to>/<from>/f        retained   friend request / accept / remove      { k:'add'|'ok'|'rm', name, ts }
 *   req/<to>/<from>/g<id>    retained   group invite                          { id, name, members, ts }
 *   on/<login>               retained   presence                              { name, ch, ts }
 *   grp/<id>/m               live       group message                         { from, name, text, ts, mid }
 *   grp/<id>/meta            retained   group name + members                  { name, members, ts }
 * Group ids are long and random, and messages from people who aren't members are dropped.
 * Your friends, groups and chat history live in chrome.storage on this computer. */
(function (g) {
  const BTC = g.BTC;
  const me = ((document.cookie.match(/(?:^|;\s*)login=([^;]+)/) || [])[1] || '').toLowerCase();
  const LOGIN = /^[a-z0-9_]{2,25}$/;
  const KEY = 'jtSocial';
  let st = { me, friends: [], incoming: [], outgoing: [], groups: [], hist: {}, unread: {} };
  const online = new Map();                   // login -> { ch, ts }
  const subs = new Map();                     // topic -> unsub
  const listeners = new Set();
  let shown = true, openId = '', panel = null, navBtn = null, menu = null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myName = () => me;

  /* ---------- state ---------- */
  const persist = () => { try { chrome.storage.local.set({ [KEY]: st }); } catch {} };
  function changed() { persist(); resubscribe(); listeners.forEach((f) => f(snapshot())); drawNav(); drawMenu(); drawPanel(); }
  const isOnline = (u) => { const o = online.get(u); return !!o && Date.now() - o.ts < 5 * 60 * 1000; };
  function snapshot() {
    return {
      me, friends: st.friends.map((u) => ({ login: u, online: isOnline(u), ch: isOnline(u) ? online.get(u).ch : '' })).sort((a, b) => b.online - a.online || a.login.localeCompare(b.login)),
      incoming: st.incoming, outgoing: st.outgoing,
      groups: st.groups.map((x) => ({ id: x.id, name: x.name, members: x.members, unread: st.unread[x.id] || 0, last: (st.hist[x.id] || []).slice(-1)[0] || null })),
    };
  }

  /* ---------- bus ---------- */
  function sub(topic, cb) { if (!subs.has(topic)) subs.set(topic, BTC.bus.sub(topic, cb)); }
  function resubscribe() {
    if (!me) return;
    const want = new Set([`req/${me}/#`, ...st.friends.map((u) => 'on/' + u)]);
    for (const [t, un] of subs) if (!want.has(t)) { un(); subs.delete(t); }
    for (const t of want) {
      if (t.startsWith('req/')) sub(t, onReq);
      else if (t.startsWith('on/')) { const u = t.slice(3); sub(t, (d) => { if (d && d.ts) { const was = isOnline(u); online.set(u, { ch: LOGIN.test(d.ch || '') ? d.ch : '', ts: d.ts }); if (was !== isOnline(u)) changed(); } }); }
      else if (t.endsWith('/m')) { const id = t.split('/')[1]; sub(t, (d) => onMsg(id, d)); }
      else { const id = t.split('/')[1]; sub(t, (d) => onMeta(id, d)); }
    }
  }
  // the bus hands us the payload only, so requests carry their own from/kind
  function onReq(d) {
    if (!d || !d.ts || Date.now() - d.ts > 14 * 864e5) return;
    const from = String(d.from || '').toLowerCase();
    if (!LOGIN.test(from) || from === me) return;
    if (d.kind === 'f') {
      if (d.k === 'add') {
        if (st.friends.includes(from)) sendReq(from, 'f', { k: 'ok' });
        else if (st.outgoing.includes(from)) { accept(from); return; }
        else if (!st.incoming.includes(from)) { st.incoming.push(from); toast(`${from} wants to be friends`, 'Open Friends in Juiced Up to accept'); }
      } else if (d.k === 'ok') {
        if (st.outgoing.includes(from) || st.friends.includes(from)) { st.outgoing = st.outgoing.filter((x) => x !== from); if (!st.friends.includes(from)) { st.friends.push(from); toast(`${from} accepted your friend request`); } }
      } else if (d.k === 'rm') {
        st.friends = st.friends.filter((x) => x !== from); st.incoming = st.incoming.filter((x) => x !== from); st.outgoing = st.outgoing.filter((x) => x !== from);
      }
      changed();
    } else if (false) {
      if (!st.friends.includes(from) || st.groups.some((x) => x.id === d.id) || (st.leftGroups || []).includes(d.id)) return;
      st.groups.push({ id: d.id, name: String(d.name || 'Group').slice(0, 40), members: cleanMembers(d.members), ts: d.ts });
      toast(`${from} added you to “${String(d.name || 'Group').slice(0, 40)}”`, 'Click 👥 at the top to open it');
      changed();
    }
  }
  const cleanMembers = (m) => [...new Set((Array.isArray(m) ? m : []).map((x) => String(x).toLowerCase()).filter((x) => LOGIN.test(x)))].slice(0, 25);
  function sendReq(to, kind, data) {
    const tail = kind === 'f' ? 'f' : 'g' + data.id;
    BTC.bus.pub(`req/${to}/${me}/${tail}`, { ...data, kind, from: me, ts: Date.now() }, true);
  }
  function onMsg(id, d) {
    const grp = st.groups.find((x) => x.id === id);
    if (!grp || !d || typeof d.text !== 'string' || !grp.members.includes(String(d.from))) return;
    const h = (st.hist[id] = st.hist[id] || []);
    if (h.some((x) => x.mid === d.mid)) return;
    h.push({ from: String(d.from), text: d.text.slice(0, 500), ts: +d.ts || Date.now(), mid: String(d.mid || '') });
    if (h.length > 200) h.splice(0, h.length - 200);
    if (d.from !== me && !(openId === id && panel)) st.unread[id] = (st.unread[id] || 0) + 1;
    changed();
  }
  function onMeta(id, d) {
    const grp = st.groups.find((x) => x.id === id);
    if (!grp || !d || !d.ts || d.ts <= (grp.ts || 0)) return;
    const members = cleanMembers(d.members);
    if (!members.includes(me)) { st.groups = st.groups.filter((x) => x.id !== id); if (openId === id) closePanel(); changed(); return; }
    grp.name = String(d.name || grp.name).slice(0, 40); grp.members = members; grp.ts = d.ts;
    changed();
  }
  function hello() {
    if (!me) return;
    BTC.bus.pub('on/' + me, { ts: Date.now(), ch: shown && BTC.music && BTC.music.channel ? BTC.music.channel() : '' }, true);
  }

  /* ---------- actions ---------- */
  function addFriend(login) {
    login = String(login || '').trim().replace(/^@/, '').toLowerCase();
    if (!LOGIN.test(login)) return 'That isn’t a Twitch username.';
    if (login === me) return 'That’s you.';
    if (st.friends.includes(login)) return 'Already friends.';
    if (st.incoming.includes(login)) { accept(login); return ''; }
    if (!st.outgoing.includes(login)) st.outgoing.push(login);
    sendReq(login, 'f', { k: 'add' }); changed(); return '';
  }
  function accept(login) {
    st.incoming = st.incoming.filter((x) => x !== login); st.outgoing = st.outgoing.filter((x) => x !== login);
    if (!st.friends.includes(login)) st.friends.push(login);
    sendReq(login, 'f', { k: 'ok' }); changed();
  }
  function remove(login) {
    st.friends = st.friends.filter((x) => x !== login); st.incoming = st.incoming.filter((x) => x !== login); st.outgoing = st.outgoing.filter((x) => x !== login);
    sendReq(login, 'f', { k: 'rm' }); changed();
  }
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  function createGroup(name, members) {
    members = cleanMembers([me, ...(members || [])]).filter((u) => u === me || st.friends.includes(u));
    if (members.length < 2) return '';
    if (members.length === 2) { const dm = st.groups.find((x) => x.members.length === 2 && members.every((u) => x.members.includes(u))); if (dm) { openChat(dm.id); return dm.id; } }
    const grp = { id: newId(), name: String(name || '').trim().slice(0, 40) || members.filter((u) => u !== me).join(', ').slice(0, 40), members, ts: Date.now() };
    st.groups.push(grp);
    BTC.bus.pub(`grp/${grp.id}/meta`, { name: grp.name, members, ts: grp.ts }, true);
    members.filter((u) => u !== me).forEach((u) => sendReq(u, 'g', { id: grp.id, name: grp.name, members }));
    changed(); openChat(grp.id); return grp.id;
  }
  function addToGroup(id, login) {
    const grp = st.groups.find((x) => x.id === id);
    if (!grp || !st.friends.includes(login) || grp.members.includes(login) || grp.members.length >= 25) return;
    grp.members.push(login); grp.ts = Date.now();
    BTC.bus.pub(`grp/${id}/meta`, { name: grp.name, members: grp.members, ts: grp.ts }, true);
    sendReq(login, 'g', { id, name: grp.name, members: grp.members });
    changed();
  }
  function leaveGroup(id) {
    const grp = st.groups.find((x) => x.id === id); if (!grp) return;
    const members = grp.members.filter((u) => u !== me);
    send(id, '(left the chat)');
    if (members.length) BTC.bus.pub(`grp/${id}/meta`, { name: grp.name, members, ts: Date.now() }, true);
    st.groups = st.groups.filter((x) => x.id !== id); delete st.hist[id]; delete st.unread[id];
    st.leftGroups = [...(st.leftGroups || []), id].slice(-100);
    if (openId === id) closePanel();
    changed();
  }
  function send(id, text) {
    text = String(text || '').trim().slice(0, 500);
    if (!text || !st.groups.some((x) => x.id === id)) return;
    const msg = { from: me, text, ts: Date.now(), mid: newId().slice(0, 10) };
    BTC.bus.pub(`grp/${id}/m`, msg);
    onMsg(id, msg);           // show it right away (the echo is ignored by mid)
  }

  /* ---------- toast ---------- */
  function toast(title, sub) {
    const t = document.createElement('div');
    t.className = 'jt-toast jt-ftoast';
    t.innerHTML = `<span class="jt-tic">👥</span><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><button class="jt-tx" title="Dismiss" aria-label="Dismiss">✕</button>`;
    t.querySelector('button').onclick = () => t.remove();
    document.body.append(t); if (BTC.dockTop) BTC.dockTop(t); setTimeout(() => t.remove(), 9000);
  }

  /* ---------- 👥 button in Twitch's top bar ---------- */
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18.5 14.2a6.5 6.5 0 0 1 3 5.8"/></svg>';
  function placeNav() {
    if (!me || !shown) { if (navBtn) navBtn.remove(); return; }
    const spot = BTC.navSpot && BTC.navSpot();
    if (!spot) return;
    if (!navBtn) {
      navBtn = document.createElement('button');
      navBtn.type = 'button'; navBtn.className = 'jt-nav jt-fbtn'; navBtn.title = 'Friends (Juiced Up)';
      navBtn.innerHTML = ICON + '<i class="jt-fcount"></i>';
      navBtn.addEventListener('mousedown', (e) => e.stopPropagation());
      navBtn.addEventListener('click', (e) => { e.stopPropagation(); menu ? closeMenu() : openMenu(); });
      drawNav();
    }
    const q = document.querySelector('.jt-qbtn.jt-nav:not(.is-float)');
    const before = q && q.parentElement === spot.parentElement ? q : spot;
    if (navBtn.parentElement !== spot.parentElement || navBtn.nextSibling !== before) spot.parentElement.insertBefore(navBtn, before);
  }
  function drawNav() {
    if (!navBtn) return;
    const n = st.incoming.length;
    const c = navBtn.querySelector('.jt-fcount'); c.textContent = n > 9 ? '9+' : n ? String(n) : ''; c.hidden = !n;
  }
  function openMenu() {
    menu = document.createElement('div'); menu.className = 'jt-fmenu';
    menu.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.append(menu); drawMenu();
    setTimeout(() => document.addEventListener('mousedown', closeMenu, { once: true }), 0);
  }
  function closeMenu() { if (menu) menu.remove(); menu = null; }
  function drawMenu() {
    if (!menu) return;
    const s = snapshot();
    const r = navBtn ? navBtn.getBoundingClientRect() : { right: innerWidth - 10, bottom: 50 };
    menu.style.top = Math.round(r.bottom + 6) + 'px';
    menu.style.right = Math.round(Math.max(8, innerWidth - r.right - 120)) + 'px';
    const on = s.friends.filter((f) => f.online);
    menu.innerHTML = `
      <div class="jt-fh">Online · ${on.length}/${s.friends.length}</div>
      ${s.friends.length ? s.friends.slice(0, 12).map((f) => `<div class="jt-fi jt-ff"><span class="jt-fdot${f.online ? ' on' : ''}"></span><span class="jt-ft"><b>${esc(f.login)}</b><small>${f.online ? (f.ch ? 'watching ' + esc(f.ch) : 'online') : 'offline'}</small></span>${f.online && f.ch ? `<a class="jt-fl" href="/${esc(f.ch)}" title="Go to their channel">↗</a>` : ''}</div>`).join('') : '<p class="jt-fe">No friends yet.</p>'}
      ${s.incoming.length ? `<div class="jt-fh">Requests</div>${s.incoming.map((u) => `<div class="jt-fi jt-ff"><span class="jt-ft"><b>${esc(u)}</b></span><button class="jt-fl" data-ok="${esc(u)}">Accept</button><button class="jt-fl" data-no="${esc(u)}">✕</button></div>`).join('')}` : ''}
      <div class="jt-frow"><input class="jt-fin" placeholder="Add a friend by Twitch name" spellcheck="false"><button class="jt-fl" data-add>Add</button></div>
      <p class="jt-fe jt-fmsg"></p>`;
    menu.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = () => accept(b.dataset.ok)));
    menu.querySelectorAll('[data-no]').forEach((b) => (b.onclick = () => remove(b.dataset.no)));
    const inp = menu.querySelector('.jt-fin');
    const add = () => { const err = addFriend(inp.value); const m = menu && menu.querySelector('.jt-fmsg'); if (m) m.textContent = err || 'Request sent. They need Juiced Up to accept.'; };
    menu.querySelector('[data-add]').onclick = add;
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') add(); });
  }

  /* ---------- group chat: opens right over Twitch's chat column and looks like Twitch chat ---------- */
  const NAME_COLORS = ['#FF4A80', '#1E90FF', '#00C853', '#FF7F50', '#9ACD32', '#FF69B4', '#5F9EA0', '#DAA520', '#D2691E', '#8A2BE2', '#00B5AD', '#E05B5B'];
  const nameColor = (u) => { let x = 0; for (const c of u) x = (x * 31 + c.charCodeAt(0)) >>> 0; return NAME_COLORS[x % NAME_COLORS.length]; };
  let dockTimer = 0;
  function dock() {
    if (!panel) return;
    const r = BTC.chatRect && BTC.chatRect();
    panel.classList.toggle('is-docked', !!r);
    if (r) Object.assign(panel.style, { left: Math.round(r.left) + 'px', top: Math.round(r.top) + 'px', width: Math.round(r.width) + 'px', height: Math.round(r.height) + 'px', right: 'auto', bottom: 'auto' });
    else Object.assign(panel.style, { left: 'auto', top: 'auto', right: '16px', bottom: '16px', width: '340px', height: '460px' });
  }
  function openChat(id) {
    if (!st.groups.some((x) => x.id === id)) return;
    openId = id; st.unread[id] = 0; drawnKey = '';
    if (!panel) {
      panel = document.createElement('div'); panel.className = 'jt-gc';
      panel.innerHTML = `<div class="jt-gch"><button class="jt-gcb" data-a="x" title="Back to stream chat" aria-label="Back to stream chat"><svg viewBox="0 0 20 20" width="20" height="20"><path fill="currentColor" d="M13.5 14.5 9 10l4.5-4.5L12 4l-6 6 6 6 1.5-1.5Z"/></svg></button><div class="jt-gctl"><b></b><small></small></div><span class="jt-gcb jt-gcsp"></span></div>
        <div class="jt-gcl" role="log"></div>
        <div class="jt-gcf"><input class="jt-gci" placeholder="Send a message" maxlength="500" spellcheck="true"><div class="jt-gcf2"><span class="jt-gcpriv">Only people in this chat can see it</span><button class="jt-gcsend" data-a="send">Chat</button></div></div>`;
      panel.querySelector('[data-a=x]').onclick = closePanel;
      const inp = panel.querySelector('.jt-gci');
      const go = () => { send(openId, inp.value); inp.value = ''; };
      panel.querySelector('[data-a=send]').onclick = go;
      // keys typed here must not reach Twitch's own shortcuts or chat box
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') closePanel(); });
      ['keyup', 'keypress'].forEach((t) => inp.addEventListener(t, (e) => e.stopPropagation()));
      document.body.append(panel);
      clearInterval(dockTimer); dockTimer = setInterval(dock, 500);
    }
    dock();
    changed();
    panel.querySelector('.jt-gci').focus();
  }
  function closePanel() { if (panel) panel.remove(); panel = null; openId = ''; clearInterval(dockTimer); }
  let drawnKey = '';
  function drawPanel() {
    if (!panel) return;
    const grp = st.groups.find((x) => x.id === openId); if (!grp) return closePanel();
    panel.querySelector('.jt-gctl b').textContent = grp.name;
    const on = grp.members.filter((u) => u !== me && isOnline(u)).length;
    panel.querySelector('.jt-gctl small').textContent = `${grp.members.length} people · ${on} online`;
    panel.querySelector('.jt-gctl').title = grp.members.join(', ');
    const h = st.hist[openId] || [];
    const key = openId + h.length + (h.length ? h[h.length - 1].mid : '');
    if (key === drawnKey) return; drawnKey = key;
    const list = panel.querySelector('.jt-gcl');
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    list.innerHTML = `<div class="jt-gcwel">Welcome to ${esc(grp.name)}! Only ${esc(grp.members.filter((u) => u !== me).join(', ') || 'your friends')} can see this chat.</div>`
      + h.map((m) => `<div class="jt-gcm"><span class="jt-gct">${new Date(m.ts).toTimeString().slice(0, 5)}</span><b style="color:${nameColor(m.from)}">${esc(m.from)}</b><span class="jt-gcc">: </span><span>${esc(m.text)}</span></div>`).join('');
    if (near || !list.dataset.seen) { list.scrollTop = list.scrollHeight; list.dataset.seen = '1'; }
  }

  /* ---------- setup ---------- */
  function load(s) { const v = !s || (s.enabled !== false && (!s.social || s.social.on !== false)); if (v !== shown) { shown = v; if (!v) { closeMenu(); closePanel(); } hello(); } }
  BTC.settings.load().then(load); BTC.settings.onChange(load);
  try {
    chrome.storage.local.get(KEY, (r) => {
      const saved = r && r[KEY];
      if (saved && saved.me === me) st = { ...st, ...saved, me };
      st.me = me; st.groups = []; st.hist = {}; st.unread = {}; persist(); resubscribe(); drawNav();
    });
    chrome.storage.onChanged.addListener((c, area) => {   // another Twitch tab changed it
      if (area !== 'local' || !c[KEY] || !c[KEY].newValue || c[KEY].newValue.me !== me) return;
      const nv = c[KEY].newValue;
      if (JSON.stringify(nv) === JSON.stringify(st)) return;
      st = { ...st, ...nv }; resubscribe(); listeners.forEach((f) => f(snapshot())); drawNav(); drawMenu(); drawPanel();
    });
  } catch { resubscribe(); }
  setTimeout(resubscribe, 1500);   // in case storage is slow or missing
  let lastCh = null;
  setInterval(() => {
    placeNav();
    const ch = BTC.music && BTC.music.channel ? BTC.music.channel() : '';
    if (ch !== lastCh || !g._jtHello || Date.now() - g._jtHello > 2 * 60 * 1000) { lastCh = ch; g._jtHello = Date.now(); hello(); }
  }, 1500);

  BTC.friends = {
    snapshot, onChange: (f) => listeners.add(f), addFriend, accept, remove, createGroup, addToGroup, leaveGroup, send, openChat,
    handle(op, a) {
      if (op === 'add') return addFriend(a);
      if (op === 'accept') accept(a);
      else if (op === 'remove') remove(a);
      else if (op === 'group') createGroup(a && a.name, a && a.members);
      else if (op === 'addTo') addToGroup(a && a.id, a && a.login);
      else if (op === 'leave') leaveGroup(a);
      else if (op === 'open') openChat(a);
      return '';
    },
  };
})(globalThis);
