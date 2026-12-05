/* Juiced Up Twitch — Christmas: animated garland lights + real falling snow (both canvas, both live). */
(function (g) {
  const BTC = g.BTC;
  const COLORS = ['#ff3b4e', '#ffc83d', '#39d98a', '#4db3ff'];
  const dpr = () => Math.min(2, g.devicePixelRatio || 1);

  function track(canvas, host, onSize) {
    const fit = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      const k = dpr();
      if (canvas.width !== w * k || canvas.height !== h * k) { canvas.width = w * k; canvas.height = h * k; onSize(w, h, k); }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    fit();
    return () => ro.disconnect();
  }

  /* ---------- garland: swaying wire, bulbs that twinkle and chase ---------- */
  class Garland {
    constructor(parent, opts = {}) {
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'btc-garland' + (opts.cls ? ' ' + opts.cls : '');
      if (opts.top != null) this.canvas.style.top = opts.top + 'px';
      this.canvas.style.height = (opts.height || 46) + 'px';
      this.opts = opts;
      this.canvas.setAttribute('aria-hidden', 'true');
      parent.append(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.W = 1; this.H = 1; this.k = 1;
      this.t0 = performance.now();
      this.last = 0;
      this.stopSize = track(this.canvas, this.canvas, (w, h, k) => { this.W = w; this.H = h; this.k = k; });
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    frame(t) {
      this.raf = requestAnimationFrame((x) => this.frame(x));
      if (document.hidden || this.canvas.style.display === 'none' || t - this.last < 45) return;   // ~22fps is plenty for twinkling
      this.last = t;
      this.draw((t - this.t0) / 1000);
    }
    draw(s) {
      const { ctx, W, H, k } = this;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const o = this.opts, sc = o.scale || 1;
      const span = Math.max(120, Math.min(260, W / 2));   // one swag of wire
      const sag = o.sag != null ? o.sag : Math.min(16, H * 0.34);
      const gap = o.gap || 24;                             // bulb spacing along the wire
      ctx.lineCap = 'round';
      const wireY = (x) => {
        const u = ((x % span) + span) % span / span;
        return 2 + sag * Math.sin(Math.PI * u) + Math.sin(s * 0.9 + x / 70) * 0.7; // gentle sway
      };
      // wire
      ctx.beginPath();
      for (let x = -2; x <= W + 2; x += 4) (x === -2 ? ctx.moveTo : ctx.lineTo).call(ctx, x, wireY(x));
      ctx.strokeStyle = this.opts.wire || 'rgba(14,26,18,.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // bulbs
      let i = 0;
      for (let x = gap / 2; x < W; x += gap, i++) {
        const y = wireY(x);
        const pal = this.opts.colors || COLORS;
        const color = pal[i % pal.length];
        const chase = (Math.sin(s * 3.2 - i * 0.7) + 1) / 2;            // a pulse that runs along the string
        const twinkle = (Math.sin(s * 1.6 + i * 2.3) + 1) / 2;          // each bulb breathes on its own
        const b = 0.38 + 0.42 * chase + 0.2 * twinkle;
        // socket
        ctx.fillStyle = '#16231b';
        ctx.fillRect(x - 1.6 * sc, y, 3.2 * sc, 3.4 * sc);
        // glow
        const gy = y + 9 * sc;
        const grad = ctx.createRadialGradient(x, gy, 0, x, gy, 15 * sc);
        grad.addColorStop(0, hexA(color, 0.55 * b));
        grad.addColorStop(1, hexA(color, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(x - 16 * sc, gy - 16 * sc, 32 * sc, 32 * sc);
        // bulb
        ctx.beginPath();
        ctx.ellipse(x, gy, 3.4 * sc, 5.2 * sc, 0, 0, Math.PI * 2);
        ctx.fillStyle = hexA(color, 0.35 + 0.65 * b);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x - 1 * sc, gy - 1.6 * sc, 1 * sc, 1.7 * sc, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.45 * b})`;
        ctx.fill();
      }
    }
    destroy() { cancelAnimationFrame(this.raf); this.stopSize(); this.canvas.remove(); }
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* ---------- snow: flakes of different depth, wind that shifts, slight sway ---------- */
  class Snow {
    constructor(parent, opts = {}) {
      this.small = !!opts.small;
      this.ember = !!opts.ember;
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'btc-snowfall' + (opts.cls ? ' ' + opts.cls : '');
      this.canvas.setAttribute('aria-hidden', 'true');
      parent.append(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.W = 1; this.H = 1; this.k = 1;
      this.flakes = [];
      this.last = performance.now();
      this.stopSize = track(this.canvas, this.canvas, (w, h, k) => { this.W = w; this.H = h; this.k = k; this.seed(); });
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    seed() {
      const n = Math.max(this.small ? 50 : 30, Math.min(this.small ? 90 : 110, Math.round(this.W * this.H / (this.small ? 5200 : 11000))));
      while (this.flakes.length < n) this.flakes.push(this.make(true));
      this.flakes.length = n;
    }
    make(anywhere) {
      const depth = Math.random();                       // 0 = far, 1 = near
      if (this.ember) return {                           // fireside: sparks rising off the hearth
        x: Math.random() * this.W, y: anywhere ? Math.random() * this.H : this.H + 6,
        r: 0.6 + depth * 1.3, v: -(10 + depth * 26), a: 0.35 + depth * 0.5,
        sway: 4 + Math.random() * 10, ph: Math.random() * 6.28, f: 0.6 + Math.random() * 1.4,
        hue: 18 + Math.random() * 26, life: 0.55 + Math.random() * 0.45,
      };
      // snow: three kinds. soft round flakes (most), spinning six-armed crystals (near), big faint bokeh (very near, out of focus)
      const kind = depth > 0.93 ? 'bokeh' : depth > 0.72 && Math.random() < 0.55 ? 'crystal' : 'soft';
      const sm = this.small ? 0.95 : 1.15;
      return {
        x: Math.random() * this.W,
        y: anywhere ? Math.random() * this.H : -12,
        kind, depth,
        r: (kind === 'bokeh' ? 9 + Math.random() * 8 : kind === 'crystal' ? 5 + depth * 4.5 : 1.4 + depth * 3.2) * sm,
        v: (10 + depth * 40) * (kind === 'bokeh' ? 1.3 : 1),          // near flakes fall faster (parallax)
        a: kind === 'bokeh' ? 0.10 + Math.random() * 0.08 : 0.35 + depth * 0.55,
        sway: 5 + Math.random() * 14,
        ph: Math.random() * 6.28,
        f: 0.4 + Math.random() * 0.9,
        rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 1.6,
        tw: Math.random() < 0.25,                                     // a few catch the light and sparkle
      };
    }
    /** Sprites are drawn once and reused, so lots of pretty flakes stay cheap. */
    sprite(kind) {
      this.sprites = this.sprites || {};
      if (this.sprites[kind]) return this.sprites[kind];
      const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d'), m = S / 2;
      if (kind === 'soft') {
        const gr = c.createRadialGradient(m, m, 0, m, m, m);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.85)'); gr.addColorStop(0.6, 'rgba(225,238,255,.25)'); gr.addColorStop(1, 'rgba(225,238,255,0)');
        c.fillStyle = gr; c.fillRect(0, 0, S, S);
      } else if (kind === 'bokeh') {
        const gr = c.createRadialGradient(m, m, 0, m, m, m);
        gr.addColorStop(0, 'rgba(235,244,255,.9)'); gr.addColorStop(0.7, 'rgba(235,244,255,.55)'); gr.addColorStop(1, 'rgba(235,244,255,0)');
        c.fillStyle = gr; c.fillRect(0, 0, S, S);
      } else {
        // six-armed crystal with little branches and a soft glow
        const gl = c.createRadialGradient(m, m, 0, m, m, m);
        gl.addColorStop(0, 'rgba(220,236,255,.35)'); gl.addColorStop(1, 'rgba(220,236,255,0)');
        c.fillStyle = gl; c.fillRect(0, 0, S, S);
        c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineCap = 'round'; c.translate(m, m);
        for (let i = 0; i < 6; i++) {
          c.rotate(Math.PI / 3);
          c.lineWidth = 3.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -m * 0.82); c.stroke();
          c.lineWidth = 2.4;
          for (const [y, l] of [[0.38, 0.22], [0.6, 0.16]]) { c.beginPath(); c.moveTo(0, -m * y); c.lineTo(m * l, -m * (y + l)); c.moveTo(0, -m * y); c.lineTo(-m * l, -m * (y + l)); c.stroke(); }
        }
        c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 3.4, 0, Math.PI * 2); c.fill();
      }
      return (this.sprites[kind] = cv);
    }
    frame(t) {
      this.raf = requestAnimationFrame((x) => this.frame(x));
      if (document.hidden || t - this.last < 33) return;
      const dt = Math.min(0.08, (t - this.last) / 1000);
      this.last = t;
      const { ctx, W, H, k } = this;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const s = t / 1000;
      const gust = Math.pow(Math.max(0, Math.sin(s * 0.09)), 6) * 34;              // every so often a gust sweeps through
      const wind = Math.sin(s * 0.23) * 10 + Math.sin(s * 0.071) * 7 + gust;  // slowly changing breeze
      for (const f of this.flakes) {
        f.y += f.v * dt;
        f.x += (wind * (0.4 + f.r / 3.2)) * dt + Math.cos(s * f.f + f.ph) * f.sway * dt;
        if (this.ember) {
          if (f.y < H * (1 - f.life) || f.x < -12 || f.x > W + 12) { Object.assign(f, this.make(false)); continue; }
          const fade = Math.min(1, (f.y - H * (1 - f.life)) / (H * 0.25));     // cools and dims as it rises
          const flick = 0.65 + 0.35 * Math.sin(s * 9 * f.f + f.ph);
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.6, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${f.hue},100%,55%,${f.a * fade * flick * 0.18})`; ctx.fill();
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${f.hue + 12},100%,${62 + 18 * flick}%,${f.a * fade * flick})`; ctx.fill();
          continue;
        }
        if (f.y > H + 14 || f.x < -16 || f.x > W + 16) { Object.assign(f, this.make(false)); if (f.x < 0 || f.x > W) f.x = Math.random() * W; }
        f.rot += f.spin * dt;
        const sp = this.sprite(f.kind), size = f.kind === 'soft' ? f.r * 3.2 : f.r * 2.4;
        ctx.globalAlpha = f.tw ? f.a * (0.65 + 0.35 * Math.sin(s * 5 + f.ph)) : f.a;
        if (f.kind === 'crystal') { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(sp, -size / 2, -size / 2, size, size); ctx.restore(); }
        else ctx.drawImage(sp, f.x - size / 2, f.y - size / 2, size, size);
        ctx.globalAlpha = 1;
      }
    }
    destroy() { cancelAnimationFrame(this.raf); this.stopSize(); this.canvas.remove(); }
  }

  BTC.Garland = Garland;
  BTC.Snow = Snow;
})(globalThis);
