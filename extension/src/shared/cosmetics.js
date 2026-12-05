/* Juiced Up Twitch — cosmetics: chat badges and name paints.
 *
 * Everyone with the extension gets the Juicer badge. Paints are CSS gradients clipped to the name's text; many are
 * animated, some glow. Each person picks one paint; it travels with the Juicer presence message (content/badges.js). */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});
  const MAX = 1;          // one paint at a time

  // ---------- badges: 18×18, rounded tile + white glyph ----------
  const tile = (a, b, glyph) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="18" height="18" rx="4.5" fill="url(#g)"/><rect x=".5" y=".5" width="17" height="17" rx="4" fill="none" stroke="rgba(255,255,255,.28)"/>${glyph}</svg>`;
  const W = 'fill="#fff"';
  const S = 'fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  const BADGES = [
    { id: 'juicer', name: 'Juicer', img: 'icons/icon32.png' },
  ];
  const badgeSrc = (b) => b.img ? ((() => { try { return chrome.runtime.getURL(b.img); } catch { return '../../' + b.img; } })()) : 'data:image/svg+xml;utf8,' + encodeURIComponent(b.svg);

  // ---------- paints: gradients clipped to the text; ✦ = animated ----------
  const PAINTS = [
    { id: 'juice', name: 'Juice ✦', css: 'background-image:linear-gradient(90deg,#ff8a00,#ff3d77,#ffd23f,#ff8a00);background-size:300% 100%;animation:jtpSlide 5s linear infinite' },
    { id: 'gold', name: 'Gold Foil ✦', css: 'background-image:linear-gradient(100deg,#a8741a 0%,#f7d56a 30%,#fff6c9 45%,#e6b53c 55%,#a8741a 80%);background-size:250% 100%;animation:jtpSlide 3.2s ease-in-out infinite alternate;filter:drop-shadow(0 0 4px rgba(247,213,106,.35))' },
    { id: 'rainbow', name: 'Rainbow ✦', css: 'background-image:linear-gradient(90deg,#ff4d4d,#ffb84d,#f7ff4d,#4dff88,#4dd2ff,#9d4dff,#ff4dd2,#ff4d4d);background-size:400% 100%;animation:jtpSlide 6s linear infinite' },
    { id: 'aurora', name: 'Aurora ✦', css: 'background-image:linear-gradient(120deg,#36f1cd,#3a86ff,#b14aed,#36f1cd);background-size:300% 300%;animation:jtpSlide 7s ease-in-out infinite alternate;filter:drop-shadow(0 0 5px rgba(54,241,205,.35))' },
    { id: 'fire', name: 'Inferno ✦', css: 'background-image:linear-gradient(0deg,#ff2a00 0%,#ff7a00 40%,#ffd000 75%,#fff3b0 100%);background-size:100% 220%;animation:jtpRise 1.4s ease-in-out infinite alternate;filter:drop-shadow(0 0 4px rgba(255,90,0,.5))' },
    { id: 'frost', name: 'Frostbite', css: 'background-image:linear-gradient(180deg,#ffffff 0%,#c9ecff 45%,#7cc4ff 100%);filter:drop-shadow(0 0 3px rgba(150,210,255,.7))' },
    { id: 'candy', name: 'Candy Cane ✦', css: 'background-image:repeating-linear-gradient(120deg,#ff2d4b 0 3px,#ffffff 3px 6px);background-size:200% 100%;animation:jtpSlide 6s linear infinite' },
    { id: 'neon', name: 'Neon Pink', css: 'background-image:linear-gradient(90deg,#ff5fd2,#ff9bf0);filter:drop-shadow(0 0 2px #ff3fc8) drop-shadow(0 0 6px rgba(255,63,200,.6))' },
    { id: 'holo', name: 'Hologram ✦', css: 'background-image:linear-gradient(110deg,#c2f6ff,#ffc8f5,#d7c6ff,#c8ffe3,#fff3c2,#c2f6ff);background-size:400% 100%;animation:jtpSlide 4s linear infinite;filter:drop-shadow(0 0 3px rgba(255,255,255,.35))' },
    { id: 'galaxy', name: 'Galaxy ✦', css: 'background-image:radial-gradient(circle at 20% 40%,#fff 0 1px,transparent 1.5px),radial-gradient(circle at 70% 60%,#fff 0 .8px,transparent 1.3px),linear-gradient(90deg,#5b2bff,#c03bff,#2b8cff,#5b2bff);background-size:22px 22px,17px 17px,300% 100%;animation:jtpGalaxy 6s linear infinite' },
    { id: 'toxic', name: 'Toxic', css: 'background-image:linear-gradient(180deg,#eaff6b,#7dff2b 60%,#2bd96a);filter:drop-shadow(0 0 4px rgba(125,255,43,.55))' },
    { id: 'sunset', name: 'Sunset', css: 'background-image:linear-gradient(90deg,#ff6a88,#ff99ac 35%,#fcb69f 65%,#ffd28a)' },
    { id: 'ocean', name: 'Deep Ocean ✦', css: 'background-image:linear-gradient(90deg,#00c6fb,#005bea,#00e0c6,#00c6fb);background-size:300% 100%;animation:jtpSlide 5s ease-in-out infinite alternate' },
    { id: 'chrome', name: 'Chrome ✦', css: 'background-image:linear-gradient(180deg,#ffffff 0%,#b8bcc6 45%,#5d636f 52%,#e9ecf2 100%);background-size:100% 100%;filter:drop-shadow(0 1px 0 rgba(0,0,0,.5));animation:jtpShine 3s ease-in-out infinite' },
    { id: 'lava', name: 'Lava ✦', css: 'background-image:radial-gradient(circle at 30% 50%,#ffcf3a 0,transparent 35%),linear-gradient(90deg,#7a0c00,#ff3b00,#a31200,#ff6a00,#7a0c00);background-size:60px 100%,300% 100%;animation:jtpLava 5s ease-in-out infinite alternate' },
    { id: 'mono', name: 'Ink', css: 'background-image:linear-gradient(90deg,#f4f4f5,#9a9aa3);filter:drop-shadow(0 1px 0 rgba(0,0,0,.6))' },
  ];

  const CSS = `
.jtp{-webkit-background-clip:text!important;background-clip:text!important;-webkit-text-fill-color:transparent!important;color:transparent!important;background-color:transparent!important;font-weight:700}
${PAINTS.map((p) => `.jtp-${p.id}{${p.css.split(';').map((d) => d && d + '!important').join(';')}}`).join('\n')}
@keyframes jtpSlide{from{background-position:0% 50%}to{background-position:100% 50%}}
@keyframes jtpRise{from{background-position:50% 100%}to{background-position:50% 0%}}
@keyframes jtpStripe{to{background-position:34px 0}}
@keyframes jtpGalaxy{to{background-position:22px 0,-17px 0,100% 50%}}
@keyframes jtpLava{from{background-position:0 0,0% 50%}to{background-position:100% 0,100% 50%}}
@keyframes jtpShine{0%,100%{filter:drop-shadow(0 1px 0 rgba(0,0,0,.5)) brightness(1)}50%{filter:drop-shadow(0 1px 0 rgba(0,0,0,.5)) brightness(1.25)}}
@media (prefers-reduced-motion:reduce){.jtp{animation:none!important}}
.jt-badge{display:inline-block;width:18px;height:18px;margin:0 3px 0 0;vertical-align:middle;position:relative;top:-1px}
.jt-badge img{width:18px;height:18px;display:block;border-radius:4px}`;
  function injectCss(doc) {
    doc = doc || document;
    if (doc.getElementById('jt-cosmetics')) return;
    const st = doc.createElement('style'); st.id = 'jt-cosmetics'; st.textContent = CSS;
    (doc.head || doc.documentElement).append(st);
  }

  const clean = (list, all) => [...new Set((Array.isArray(list) ? list : []).filter((id) => all.some((x) => x.id === id)))].slice(0, MAX);

  /** A painted name: several paints take turns every few seconds. */
  function paint(el, ids) {
    ids = clean(ids, PAINTS);
    const cur = el.dataset.jtp || '';
    if (cur === ids.join(',')) return;
    PAINTS.forEach((p) => el.classList.remove('jtp-' + p.id));
    el.classList.remove('jtp');
    delete el.dataset.jtp; delete el.dataset.jtpI;
    if (!ids.length) return;
    el.dataset.jtp = ids.join(','); el.dataset.jtpI = '0';
    el.classList.add('jtp', 'jtp-' + ids[0]);
  }
  // one shared timer cycles every multi-paint name on the page
  setInterval(() => {
    document.querySelectorAll('[data-jtp*=","]').forEach((el) => {
      const ids = el.dataset.jtp.split(','), i = (+el.dataset.jtpI + 1) % ids.length;
      el.classList.remove('jtp-' + ids[+el.dataset.jtpI]); el.classList.add('jtp-' + ids[i]); el.dataset.jtpI = String(i);
    });
  }, 4000);

  function badgeEl(id) {
    const b = BADGES.find((x) => x.id === id); if (!b) return null;
    const s = document.createElement('span');
    s.className = 'jt-badge'; s.dataset.jtb = id; s.title = b.id === 'juicer' ? 'Juicer · uses Juiced Up Twitch' : b.name + ' · Juiced Up';
    const i = document.createElement('img'); i.alt = b.name; i.src = badgeSrc(b); s.append(i);
    return s;
  }

  BTC.cosmetics = { BADGES, PAINTS, MAX, badgeSrc, badgeEl, paint, injectCss, clean };
})(globalThis);
