/* Juiced Up Twitch — emote suggestions while you type (like Discord).
 *
 * Type 2+ letters of a word in Twitch's chat box and matching emotes pop up above it. Half a name is enough:
 * "pep" → peepoHappy, and even letters in order ("pphp") match. ↑/↓ pick, Tab or Enter inserts, Esc closes.
 * Emotes come from the channel's 7TV / BTTV / FFZ sets, their global sets, and every emote seen in chat
 * (which covers Twitch emotes too). The ones you pick most float to the top. */
(function (g) {
  const BTC = g.BTC;
  const INPUT = '[data-a-target="chat-input"], .chat-wysiwyg-input__editor, .seventv-chat-input textarea';
  const lib = new Map();               // name -> { name, src, prov }
  let room = '', pop = null, items = [], sel = 0, word = null, enabled = true;
  const used = (() => { try { return JSON.parse(localStorage.getItem('jt-emote-use') || '{}'); } catch { return {}; } })();

  /* ---------- emote library ---------- */
  const add = (name, src, prov) => { if (name && src && !lib.has(name)) lib.set(name, { name, src, prov }); };
  const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const seven = (set) => (set && set.emotes || []).forEach((e) => { const h = e.data && e.data.host; if (h) add(e.name, 'https:' + h.url + '/1x.webp', '7TV'); });
  async function loadGlobal() {
    seven(await getJson('https://7tv.io/v3/emote-sets/global'));
    ((await getJson('https://api.betterttv.net/3/cached/emotes/global')) || []).forEach((e) => add(e.code, `https://cdn.betterttv.net/emote/${e.id}/1x`, 'BTTV'));
    const f = await getJson('https://api.frankerfacez.com/v1/set/global');
    if (f && f.sets) Object.values(f.sets).forEach((s) => (s.emoticons || []).forEach((e) => add(e.name, e.urls['1'], 'FFZ')));
  }
  async function loadRoom(login) {
    const f = await getJson('https://api.frankerfacez.com/v1/room/' + login);
    if (!f || !f.room) return;
    Object.values(f.sets || {}).forEach((s) => (s.emoticons || []).forEach((e) => add(e.name, e.urls['1'], 'FFZ')));
    const id = f.room.twitch_id;
    const st = await getJson('https://7tv.io/v3/users/twitch/' + id); if (st) seven(st.emote_set);
    const bt = await getJson('https://api.betterttv.net/3/cached/users/twitch/' + id);
    if (bt) [...(bt.channelEmotes || []), ...(bt.sharedEmotes || [])].forEach((e) => add(e.code, `https://cdn.betterttv.net/emote/${e.id}/1x`, 'BTTV'));
  }
  function all() {
    const learned = BTC.learnedEmotes;                              // emotes seen in chat (incl. Twitch ones)
    if (learned) for (const [n, src] of learned) if (!lib.has(n)) add(n, src, /jtvnw/.test(src) ? 'Twitch' : /7tv/.test(src) ? '7TV' : /betterttv/.test(src) ? 'BTTV' : 'FFZ');
    return lib.values();
  }

  /* ---------- matching: prefix > contains > letters in order; your favourites float up ---------- */
  function score(name, q) {
    const n = name.toLowerCase(), ql = q.toLowerCase();
    let s;
    if (name.startsWith(q)) s = 1000;
    else if (n.startsWith(ql)) s = 900;
    else if (n.includes(ql)) s = 700 - n.indexOf(ql);
    else {                                                          // subsequence ("pphp" → peepoHappy)
      let i = 0, gaps = 0, last = -1;
      for (let k = 0; k < n.length && i < ql.length; k++) if (n[k] === ql[i]) { if (last >= 0) gaps += k - last - 1; last = k; i++; }
      if (i < ql.length) return -1;
      s = 400 - gaps * 4;
    }
    return s - name.length * 0.5 + Math.min(300, (used[name] || 0) * 40);
  }
  function find(q) {
    const out = [];
    for (const e of all()) { const s = score(e.name, q); if (s > 0) out.push([s, e]); }
    return out.sort((a, b) => b[0] - a[0]).slice(0, 8).map((x) => x[1]);
  }

  /* ---------- the word under the caret ---------- */
  function currentWord() {
    const selc = g.getSelection();
    if (!selc || !selc.rangeCount || !selc.isCollapsed) return null;
    const node = selc.anchorNode;
    if (!node || node.nodeType !== 3) return null;
    const before = node.textContent.slice(0, selc.anchorOffset);
    const m = /(?:^|\s):?([^\s:]{2,})$/.exec(before);
    return m ? { q: m[1], len: m[0].trimStart().length } : null;
  }
  const inInput = () => { const a = document.activeElement; return a && a.closest && a.closest(INPUT) ? a.closest(INPUT) : null; };

  /* ---------- popup ---------- */
  function close() { if (pop) pop.remove(); pop = null; items = []; word = null; }
  function render(box) {
    if (!pop) { pop = document.createElement('div'); pop.className = 'jt-sug'; pop.addEventListener('mousedown', (e) => e.preventDefault()); document.body.append(pop); }
    pop.innerHTML = '';
    const head = document.createElement('div'); head.className = 'jt-sug-h'; head.textContent = 'Emotes matching ' + word.q; pop.append(head);
    items.forEach((e, i) => {
      const r = document.createElement('div');
      r.className = 'jt-sug-r' + (i === sel ? ' on' : '');
      const im = document.createElement('img'); im.src = e.src; im.alt = ''; im.loading = 'lazy';
      const nm = document.createElement('b'); nm.textContent = e.name;
      const pv = document.createElement('small'); pv.textContent = e.prov;
      r.append(im, nm, pv);
      r.addEventListener('mouseenter', () => { sel = i; pop.querySelectorAll('.jt-sug-r').forEach((x, j) => x.classList.toggle('on', j === sel)); });
      r.addEventListener('click', () => pick(i));
      pop.append(r);
    });
    const hint = document.createElement('div'); hint.className = 'jt-sug-f'; hint.innerHTML = '<kbd>↑</kbd><kbd>↓</kbd> pick · <kbd>Tab</kbd> insert · <kbd>Esc</kbd> close';
    pop.append(hint);
    const r = box.getBoundingClientRect();
    pop.style.left = Math.round(r.left) + 'px';
    pop.style.width = Math.round(Math.max(260, r.width)) + 'px';
    pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
  }
  function refresh() {
    const box = enabled && inInput();
    if (!box) return close();
    word = currentWord();
    if (!word) return close();
    items = find(word.q);
    if (!items.length) return close();
    sel = Math.min(sel, items.length - 1);
    render(box);
  }
  function pick(i) {
    const e = items[i]; if (!e || !word) return;
    const box = inInput(); if (!box) return;
    const text = e.name + ' ', len = word.len;
    // Twitch's chat box (Slate) must be edited through its own API, done by the bridge running in the page
    // (src/page/slate-bridge.js). Faking keystrokes broke it. Other inputs get a plain edit.
    const id = Math.random().toString(36).slice(2);
    const fallback = () => {
      if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
        const end = box.selectionStart; box.setRangeText(text, Math.max(0, end - len), end, 'end');
        box.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const selc = g.getSelection(), node = selc && selc.anchorNode;
      if (!node || node.nodeType !== 3 || selc.anchorOffset < len) return;
      const range = document.createRange(); range.setStart(node, selc.anchorOffset - len); range.setEnd(node, selc.anchorOffset);
      selc.removeAllRanges(); selc.addRange(range);
      document.execCommand('insertText', false, text);
    };
    if (box.matches('[data-slate-editor], [data-slate-editor] *') || box.querySelector('[data-slate-node]')) {
      let done = false;
      const onDone = (ev) => { if (ev.source === g && ev.data && ev.data.jt === 'emote-done' && ev.data.id === id) { done = true; g.removeEventListener('message', onDone); if (!ev.data.ok) fallback(); } };
      g.addEventListener('message', onDone);
      g.postMessage({ jt: 'emote', id, len, text }, '*');
      setTimeout(() => { if (!done) { g.removeEventListener('message', onDone); } }, 500);   // no bridge: leave the box alone rather than break it
    } else fallback();
    used[e.name] = (used[e.name] || 0) + 1;
    localStorage.setItem('jt-emote-use', JSON.stringify(used));
    close();
  }

  document.addEventListener('keydown', (e) => {
    if (!pop || !inInput()) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; render(inInput()); }
    else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); pick(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  }, true);
  document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest(INPUT)) { sel = 0; setTimeout(refresh, 0); } }, true);
  document.addEventListener('selectionchange', () => { if (pop) setTimeout(refresh, 0); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!inInput()) close(); }, 120));

  /* ---------- setup ---------- */
  const load = (s) => { enabled = !s || !s.chat || s.chat.emoteSuggest !== false; if (!enabled) close(); };
  BTC.settings.load().then(load); BTC.settings.onChange(load);
  loadGlobal();
  setInterval(() => {
    const ch = BTC.music && BTC.music.channel ? BTC.music.channel() : '';
    if (ch && ch !== room) { room = ch; loadRoom(ch); }
  }, 2000);
  BTC.emoteSuggest = { find, size: () => lib.size };
})(globalThis);
