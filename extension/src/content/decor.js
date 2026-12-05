// Page decorations for a few scene themes. pointer-events off; sits above Twitch's chrome.
//  - lofi: swinging paper lanterns across the top of the For You (home) page only
//  - stargazer: fireflies drifting along the bottom
//  - watcher: eyes that open at the page edges, follow your cursor, blink, then close and move
(() => {
  let root = null, cur = '', timers = [], raf = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const isHome = () => location.pathname === '/';

  function lantern(c, i) {
    return `<span class="jd-lan" style="left:${i}%;--d:${rnd(0, 3).toFixed(2)}s;--len:${(rnd(4, 18) | 0)}px;--t:${rnd(3.5, 5.5).toFixed(2)}s">
      <svg viewBox="0 0 40 62" width="15" height="23"><rect x="15" y="0" width="10" height="5" rx="1" fill="#2b1d16"/>
      <ellipse cx="20" cy="31" rx="17" ry="22" fill="${c}"/><path d="M8 18 Q20 31 8 44 M32 18 Q20 31 32 44 M20 9 V53" stroke="#000" stroke-opacity=".14" fill="none"/>
      <ellipse cx="20" cy="31" rx="7" ry="20" fill="#fff" opacity=".2"/><rect x="15" y="52" width="10" height="5" rx="1" fill="#2b1d16"/>
      <path d="M20 57 v5" stroke="${c}" stroke-width="2"/></svg></span>`;
  }

  function lofi() {
    const cols = ['#ff9f5a', '#e86f8f', '#ffbe78', '#ffd36e'];
    let s = '<div class="jd-lanterns">';
    for (let i = 0; i < 9; i++) s += lantern(cols[i % 4], 4 + i * 11.5 + rnd(-2, 2));
    return s + '</div>';
  }

  const stargazer = () => `<div class="jd-fireflies">${Array.from({ length: 16 }, () => `<i style="left:${rnd(0, 100)}%;bottom:${rnd(0, 20)}%;--d:${rnd(0, 6).toFixed(1)}s;--t:${rnd(5, 10).toFixed(1)}s"></i>`).join('')}</div>`;

  // ---- watcher: living eyes ----
  const EYE = `<svg viewBox="-30 -16 60 32" width="58" height="31"><defs><clipPath id="CLIP"><path class="jd-lid" d="M-28 0 Q0 -16 28 0 Q0 16 -28 0z"/></clipPath></defs>
    <path d="M-28 0 Q0 -16 28 0 Q0 16 -28 0z" fill="#1a0405"/>
    <g clip-path="url(#CLIP)"><g class="jd-pupil"><circle r="9" fill="#ffb52e"/><circle r="9" fill="url(#jdIris)"/><circle r="3.6" fill="#120202"/><circle cx="-2.5" cy="-3" r="1.6" fill="#fff" opacity=".85"/></g></g>
    <path d="M-28 0 Q0 -16 28 0 Q0 16 -28 0z" fill="none" stroke="#ff5a3c" stroke-opacity=".55" stroke-width="1"/></svg>`;
  let mx = innerWidth / 2, my = innerHeight / 2, eyes = [], uid = 0;
  const onMove = (e) => { mx = e.clientX; my = e.clientY; };

  function spawnEye(box) {
    // left edge strip or the strip under the player, never over the video or chat; keep apart from other eyes
    let x = 0, y = 0;
    for (let k = 0; k < 12; k++) {
      if (Math.random() < .55) { x = rnd(40, 200); y = rnd(110, innerHeight - 50); }
      else { x = rnd(260, Math.max(300, innerWidth - 420)); y = innerHeight - rnd(40, 110); }
      if (eyes.every((o) => Math.hypot(o.x - x, o.y - y) > 110)) break;
    }
    const w = document.createElement('div');
    const id = 'jdc' + (++uid);
    w.className = 'jd-eyepair';
    w.style.left = x + 'px'; w.style.top = y + 'px';
    w.style.setProperty('--s', rnd(.6, 1.15).toFixed(2));
    w.innerHTML = (EYE.replace(/CLIP/g, id + 'a') + EYE.replace(/CLIP/g, id + 'b'));
    box.appendChild(w);
    const e = { w, x, y, born: performance.now(), life: rnd(5000, 9000), next: performance.now() + rnd(1200, 3000) };
    eyes.push(e);
    setTimeout(() => w.classList.add('open'), 30);
  }

  function watcher(box) {
    box.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><radialGradient id="jdIris"><stop offset=".3" stop-color="#ff7a1a" stop-opacity="0"/><stop offset="1" stop-color="#7a1200" stop-opacity=".9"/></radialGradient></svg><div class="jd-vignette"></div>`);
    addEventListener('pointermove', onMove, { passive: true });
    for (let i = 0; i < 3; i++) timers.push(setTimeout(() => root && spawnEye(box), i * 900));
    timers.push(setInterval(() => { if (root && eyes.length < 5 && !document.hidden) spawnEye(box); }, 2200));
    const tick = (now) => {
      for (const e of eyes.slice()) {
        const r = e.w.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const a = Math.atan2(my - cy, mx - cx), d = Math.min(1, Math.hypot(mx - cx, my - cy) / 300);
        const px = Math.cos(a) * 9 * d, py = Math.sin(a) * 4 * d;
        e.w.querySelectorAll('.jd-pupil').forEach((p) => p.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`));
        // startle: eyes widen when the cursor comes close
        e.w.classList.toggle('wide', Math.hypot(mx - cx, my - cy) < 140);
        if (now > e.next) { e.w.classList.add('blink'); setTimeout(() => e.w.classList.remove('blink'), 160); e.next = now + rnd(2000, 4500); }
        if (now - e.born > e.life && !e.dying) {
          e.dying = true; e.w.classList.remove('open');
          setTimeout(() => { e.w.remove(); eyes = eyes.filter((x) => x !== e); }, 700);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function teardown() {
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = [];
    cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); eyes = [];
    if (root) { root.remove(); root = null; }
  }

  function sync() {
    const scene = document.documentElement.dataset.btcDecor || '';
    const id = scene === 'lofi' && !isHome() ? '' : scene;
    if (id === cur) return;
    cur = id; teardown();
    if (!['lofi', 'stargazer'].includes(id)) return;
    root = document.createElement('div');
    root.className = 'jd-root jd-' + id;
    document.body.appendChild(root);
    if (id === 'lofi') root.innerHTML = lofi();
    else if (id === 'stargazer') root.innerHTML = stargazer();
    else watcher(root);
  }

  // lofi: a little hanging lamp that lights the channel's avatar
  // lofi: a wire strung right-to-left along the top of the channel row, little pixel lamps hanging off it;
  // the first lamp hangs right over the channel logo and lights it.
  const SHADE = (c) => `<svg viewBox="0 0 16 14" width="32" height="28" shape-rendering="crispEdges">
    <rect x="7" y="0" width="2" height="3" fill="#2a2230"/><rect x="5" y="3" width="6" height="2" fill="#2a2230"/>
    <rect x="3" y="5" width="10" height="2" fill="${c}"/><rect x="1" y="7" width="14" height="3" fill="${c}"/>
    <rect x="1" y="7" width="14" height="1" fill="#fff" fill-opacity=".25"/><rect x="0" y="10" width="16" height="1" fill="#2a2230"/>
    <rect x="5" y="11" width="6" height="2" fill="#ffe9b0"/><rect x="6" y="11" width="4" height="1" fill="#fff8e0"/></svg>`;
  let lampEl = null;
  function lamp() {
    const want = (document.documentElement.dataset.btcDecor || '') === 'lofi';
    const av = want && document.querySelector('.channel-info-content .tw-avatar, .channel-info-content img.tw-image-avatar');
    const r = av && av.getBoundingClientRect();
    const row = av && (av.closest('.channel-info-content') || av.parentElement).getBoundingClientRect();
    if (!r || !r.width) { if (lampEl) { lampEl.remove(); lampEl = null; } return; }
    const x0 = Math.max(0, r.left - 6), x1 = row.right - 8, w = Math.max(200, x1 - x0), top = r.top - 30;
    const ax = r.left + r.width / 2 - x0;                    // logo lamp
    const xs = [ax, ax + (w - ax) * .45];                     // one more down the wire
    const sagY = (x) => { const t = x / w; return 2 + 48 * t * (1 - t) - 1; }; // sits exactly on the wire curve
    const key = [x0, top, w].map(Math.round).join();
    if (lampEl && lampEl.dataset.k === key) return;
    if (!lampEl) { lampEl = document.createElement('div'); lampEl.className = 'jd-wire'; document.body.appendChild(lampEl); }
    lampEl.dataset.k = key;
    Object.assign(lampEl.style, { left: x0 + 'px', top: top + 'px', width: w + 'px' });
    const cols = ['#e86f8f', '#ffbe78', '#8fb8ff'];
    lampEl.innerHTML = `<svg class="jd-line" width="${w}" height="20" viewBox="0 0 ${w} 20"><path d="M0 2 Q${w / 2} 26 ${w} 2" fill="none" stroke="#6b5a74" stroke-width="2"/></svg>` +
      xs.map((x, i) => `<span class="jd-pl${i ? '' : ' jd-main'}" style="left:${x}px;top:${sagY(x)}px;--d:${(i * .7).toFixed(1)}s;--cone:${i ? 30 : r.height * .55 + 8}px">${SHADE(cols[i])}<i class="jd-cone"></i></span>`).join('');
  }
  // left sidebar: Lofi = one lamp lighting the "For You" title; Christmas = hanging baubles
  const BAUBLE = (c, i) => `<svg viewBox="0 0 24 30" width="20" height="25"><rect x="9" y="0" width="6" height="5" rx="1" fill="#c9a24a"/><circle cx="12" cy="17" r="11" fill="${c}"/>
    <ellipse cx="8" cy="12" rx="3" ry="4.5" fill="#fff" opacity=".35"/><path d="M2 17 Q12 ${i % 2 ? 22 : 12} 22 17" stroke="#fff" stroke-opacity=".35" stroke-width="1.5" fill="none"/></svg>`;
  let navEl = null;
  function navLamps() {
    const h = document.documentElement;
    const mode = h.dataset.btcDecor === 'lofi' ? 'lofi' : h.classList.contains('btc-xmas') ? 'xmas' : '';
    const nav = mode && document.querySelector('.side-nav');
    const r = nav && nav.getBoundingClientRect();
    if (!r || r.width < 150) { if (navEl) { navEl.remove(); navEl = null; } return; }
    const title = mode === 'lofi' && nav.querySelector('h2, [class*="side-nav-header"] p, .side-nav-header-text, p');
    const tr = title && title.getBoundingClientRect();
    const w = r.width - 16, key = [mode, r.left, r.top, w, tr && tr.left].map((v) => typeof v === 'number' ? Math.round(v) : v).join();
    if (navEl && navEl.dataset.k === key) return;
    if (!navEl) { navEl = document.createElement('div'); document.body.appendChild(navEl); }
    navEl.className = 'jd-wire jd-navwire jd-nav-' + mode;
    navEl.dataset.k = key;
    Object.assign(navEl.style, { left: (r.left + 8) + 'px', top: (r.top - 2) + 'px', width: w + 'px' });
    const sag = (x) => { const t = x / w; return 1 + 24 * t * (1 - t); };
    const wire = `<svg class="jd-line" width="${w}" height="16" viewBox="0 0 ${w} 16"><path d="M0 1 Q${w / 2} 13 ${w} 1" fill="none" stroke="${mode === 'xmas' ? '#2f5a35' : '#6b5a74'}" stroke-width="2"/></svg>`;
    if (mode === 'lofi') {
      const x = tr ? Math.min(w - 20, Math.max(16, tr.left - r.left - 8 + Math.min(tr.width, 80) / 2)) : 40;
      navEl.innerHTML = wire + `<span class="jd-pl jd-main" style="left:${x}px;top:${sag(x)}px;--d:.4s;--cone:40px">${SHADE('#ffbe78')}<i class="jd-cone"></i></span>`;
    } else {
      // small glowing bulbs right along the top edge (short drops, so they stay above the "For You" text)
      const cols = ['#ff4d4d', '#ffd24d', '#4dff88', '#4db8ff', '#ff7ae0'];
      const n = Math.max(6, Math.round(w / 22));
      navEl.innerHTML = wire.replace('Q' + w / 2 + ' 13', 'Q' + w / 2 + ' 6') + Array.from({ length: n }, (_, i) => { const x = (i + .5) * w / n, tt = x / w, y = 1 + 10 * tt * (1 - tt); const c = cols[i % cols.length];
        return `<span class="jd-xb" style="left:${x}px;top:${y}px;--c:${c};--d:${(i * .41 % 2.4).toFixed(2)}s;transform:translateX(-50%) rotate(${i % 2 ? 8 : -8}deg)"></span>`; }).join('');
    }
  }
  // stargazer: slow-drifting pixel stars behind the left sidebar
  let starCv = null, starRaf = 0, stars = [];
  function navStars() {
    const want = document.documentElement.dataset.btcDecor === 'stargazer';
    const nav = want && document.querySelector('.side-nav');
    const r = nav && nav.getBoundingClientRect();
    if (!r || r.width < 40) { if (starCv) { cancelAnimationFrame(starRaf); starCv.remove(); starCv = null; } return; }
    const PX = 3, W = Math.ceil(r.width / PX), H = Math.ceil(r.height / PX);
    if (!starCv) {
      starCv = document.createElement('canvas'); starCv.className = 'jd-navstars'; document.body.appendChild(starCv);
      let last = 0;
      const tick = (t) => {
        starRaf = requestAnimationFrame(tick);
        if (document.hidden || t - last < 50) return; last = t;
        const c = starCv.getContext('2d'), w = starCv.width, h = starCv.height;
        c.clearRect(0, 0, w, h);
        for (const st of stars) {
          st.y += st.v; st.x += st.v * 0.25;
          if (st.y > h) { st.y = -2; st.x = Math.random() * w; }
          if (st.x > w) st.x = 0;
          const a = st.b * (0.55 + 0.45 * Math.sin(t / 1000 * st.sp + st.ph));
          c.fillStyle = `rgba(${st.col},${a})`; c.fillRect(st.x | 0, st.y | 0, 1, 1);
          if (st.big && a > 0.6) { c.fillStyle = `rgba(${st.col},${a * 0.4})`; c.fillRect((st.x | 0) - 1, st.y | 0, 3, 1); c.fillRect(st.x | 0, (st.y | 0) - 1, 1, 3); }
        }
      };
      starRaf = requestAnimationFrame(tick);
    }
    Object.assign(starCv.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    if (starCv.width !== W || starCv.height !== H) {
      starCv.width = W; starCv.height = H;
      stars = Array.from({ length: Math.round(W * H / 55) }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.02 + Math.random() * 0.06, b: 0.3 + Math.random() * 0.6, sp: 0.8 + Math.random() * 2, ph: Math.random() * 6.3, big: Math.random() < 0.08, col: Math.random() < 0.15 ? '255,217,138' : Math.random() < 0.2 ? '185,166,255' : '235,240,255' }));
    }
  }
  setInterval(() => { lamp(); navLamps(); navStars(); }, 500);
  addEventListener('scroll', () => { if (lampEl) lampEl.dataset.k = ''; lamp(); }, { passive: true, capture: true });
  addEventListener('resize', lamp);

  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-btc-decor'] });
  setInterval(sync, 1000); // SPA navigation (lofi lanterns only on the home page)
  sync();
})();
