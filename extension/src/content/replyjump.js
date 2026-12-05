/* Juiced Up Twitch — click "Replying to @someone: …" above a message to jump to the message it answers.
 * The original gets a short highlight. If it has already scrolled out of chat, a small note says so. */
(function (g) {
  const BTC = g.BTC;
  const ROW = () => (BTC.SEL && BTC.SEL.row) || '.chat-line__message, .seventv-message';
  const BODY = '[data-a-target="chat-line-message-body"], .seventv-chat-message-body, .message';
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[….]+$/, '').trim().toLowerCase();
  let enabled = true;

  /** The "Replying to @x: text" header the click landed in, if any. */
  function header(target, row) {
    for (let el = target; el && el !== row; el = el.parentElement) {
      const t = (el.textContent || '').trim();
      if (el.querySelector(BODY) || el.querySelector('.chat-author__display-name, .seventv-chat-user')) return null;   // reached the message itself
      if (/^replying to @/i.test(t) && t.length < 400) return { el, text: t };
    }
    return null;
  }

  function jump(text, fromRow) {
    const m = /^replying to @([\w]+)\s*:?\s*([\s\S]*)$/i.exec(text);
    if (!m) return false;
    const login = m[1].toLowerCase(), want = norm(m[2]).slice(0, 40);
    const rows = [...document.querySelectorAll(ROW())];
    const upto = rows.indexOf(fromRow);
    for (let i = (upto < 0 ? rows.length : upto) - 1; i >= 0; i--) {
      const r = rows[i];
      const u = r.querySelector((BTC.SEL && BTC.SEL.user) || '.chat-author__display-name');
      const who = u ? (BTC.rowLogin ? BTC.rowLogin(r, u) : u.textContent).trim().toLowerCase() : '';
      if (who !== login) continue;
      const b = r.querySelector(BODY);
      const said = norm(b ? b.textContent : r.textContent);
      if (want && !said.includes(want.slice(0, 25))) continue;
      r.scrollIntoView({ block: 'center', behavior: 'smooth' });
      r.classList.remove('jt-flash'); void r.offsetWidth; r.classList.add('jt-flash');
      setTimeout(() => r.classList.remove('jt-flash'), 1800);
      return true;
    }
    return false;
  }

  function note(row, msg) {
    const n = document.createElement('div');
    n.className = 'jt-jumpnote'; n.textContent = msg;
    const r = row.getBoundingClientRect();
    n.style.left = Math.round(r.left + 16) + 'px'; n.style.top = Math.round(r.top - 30) + 'px';
    document.body.append(n); setTimeout(() => n.remove(), 1800);
  }

  document.addEventListener('click', (e) => {
    if (!enabled || e.button !== 0) return;
    const row = e.target.closest && e.target.closest(ROW());
    if (!row) return;
    const h = header(e.target, row);
    if (!h) return;
    e.preventDefault(); e.stopPropagation();
    if (!jump(h.text, row)) note(row, 'That message has already scrolled out of chat');
  }, true);

  const load = (s) => { enabled = !s || s.enabled !== false; };
  BTC.settings.load().then(load); BTC.settings.onChange(load);
  BTC.replyJump = { jump };
})(globalThis);
