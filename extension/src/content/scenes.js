/* Juiced Up Twitch — animated scene backdrops behind chat.
 * Each scene draws on one canvas that sits behind chat's messages. Pixel scenes render at a lower resolution
 * and are scaled up crisp, so they read as pixel art and stay cheap. Everything pauses while the tab is hidden. */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});
  const TAU = Math.PI * 2;

  // small deterministic random, so a scene looks the same every time it's built
  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const [r, gg, b] = hexRgb(h); return `rgba(${r},${gg},${b},${a})`; };
  // value noise for terrain, contours and mosaics
  function noise2(seed) {
    const R = rng(seed), P = new Float32Array(512);
    for (let i = 0; i < 512; i++) P[i] = R();
    const h = (x, y) => P[((x * 73856093) ^ (y * 19349663)) & 511];
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), xf), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), xf), yf);
    };
  }

  /* ================= scenes ================= */
  const SCENES = {};

  /* ---- Stargazer: pixel night sky, moon, twinkling stars, shooting stars, mountains, grass and fireflies ---- */
  SCENES.stargazer = {
    px: 3, fps: 20,
    init(W, H) {
      const R = rng(7);
      this.stars = Array.from({ length: Math.round(W * H / 260) }, () => ({ x: R() * W, y: R() * H * 0.78, b: R(), ph: R() * TAU, sp: 0.6 + R() * 2.2 }));
      const n = noise2(3);
      this.ridgeA = Array.from({ length: W + 1 }, (_, x) => H * 0.70 - n(x / 26, 1) * H * 0.16 - n(x / 9, 4) * H * 0.04);
      this.ridgeB = Array.from({ length: W + 1 }, (_, x) => H * 0.80 - n(x / 18, 9) * H * 0.10);
      this.grass = Array.from({ length: W }, (_, x) => 2 + Math.floor(R() * 4) + (x % 7 === 0 ? 3 : 0));
      this.flies = Array.from({ length: 10 }, () => ({ x: R() * W, y: H * (0.82 + R() * 0.14), ph: R() * TAU, s: 0.3 + R() * 0.7 }));
      this.shoot = null;
      this.pines = Array.from({ length: Math.round(W / 14) }, () => ({ x: Math.floor(R() * W), h: 6 + Math.floor(R() * 10) })).filter((p) => Math.abs(p.x - W * 0.66) > 14);
    },
    draw(c, W, H, t) {
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#070b1f'); sky.addColorStop(0.55, '#1a1846'); sky.addColorStop(0.8, '#3a2a63'); sky.addColorStop(1, '#4a3270');
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      // milky way: a soft diagonal dust band
      c.save(); c.translate(W * 0.5, H * 0.3); c.rotate(-0.5);
      const mw = c.createLinearGradient(0, -H * 0.12, 0, H * 0.12);
      mw.addColorStop(0, 'rgba(180,170,255,0)'); mw.addColorStop(0.5, 'rgba(190,180,255,.13)'); mw.addColorStop(1, 'rgba(180,170,255,0)');
      c.fillStyle = mw; c.fillRect(-W, -H * 0.12, W * 2, H * 0.24); c.restore();
      // aurora: slow ribbons of green/violet
      for (let band = 0; band < 2; band++) {
        for (let x = 0; x < W; x += 2) {
          const y0 = H * (0.2 + band * 0.08) + Math.sin(x / 22 + t * 0.25 + band * 2) * H * 0.04 + Math.sin(x / 9 - t * 0.4) * 3;
          const a = (0.5 + 0.5 * Math.sin(x / 30 + t * 0.3 + band)) * 0.16;
          const gr = c.createLinearGradient(0, y0, 0, y0 + H * 0.16);
          gr.addColorStop(0, band ? `rgba(190,120,255,${a})` : `rgba(110,255,190,${a})`); gr.addColorStop(1, 'rgba(110,255,190,0)');
          c.fillStyle = gr; c.fillRect(x, y0, 2, H * 0.16);
        }
      }
      for (const s of this.stars) {
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
        c.fillStyle = `rgba(235,240,255,${(0.25 + s.b * 0.75) * tw})`;
        c.fillRect(s.x | 0, s.y | 0, 1, 1);
        if (s.b > 0.93 && tw > 0.8) { c.fillStyle = `rgba(235,240,255,${0.35 * tw})`; c.fillRect((s.x | 0) - 1, s.y | 0, 3, 1); c.fillRect(s.x | 0, (s.y | 0) - 1, 1, 3); }
      }
      // moon with a soft halo and pixel craters
      const mx = W * 0.24, my = H * 0.17, mr = Math.max(8, Math.min(W, H) * 0.075);
      const halo = c.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 3.2);
      halo.addColorStop(0, 'rgba(255,248,220,.22)'); halo.addColorStop(1, 'rgba(255,248,220,0)');
      c.fillStyle = halo; c.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
      for (let y = -mr; y <= mr; y++) for (let x = -mr; x <= mr; x++) {
        if (x * x + y * y > mr * mr) continue;
        const shade = (x + y) / (mr * 2.6);
        c.fillStyle = `rgb(${236 - shade * 40 | 0},${232 - shade * 40 | 0},${210 - shade * 40 | 0})`;
        c.fillRect(mx + x, my + y, 1, 1);
      }
      c.fillStyle = 'rgba(160,155,140,.55)';
      [[-0.3, -0.2, 0.22], [0.25, 0.1, 0.16], [-0.05, 0.4, 0.12], [0.35, -0.35, 0.1]].forEach(([a, b, r]) => { c.beginPath(); c.arc(mx + a * mr, my + b * mr, r * mr, 0, TAU); c.fill(); });
      // shooting star every few seconds
      if (!this.shoot && Math.random() < 0.006) this.shoot = { x: W * (0.3 + Math.random() * 0.6), y: H * Math.random() * 0.3, t0: t };
      if (this.shoot) {
        const k = (t - this.shoot.t0) / 0.9;
        if (k > 1) this.shoot = null;
        else {
          const x = this.shoot.x - k * W * 0.35, y = this.shoot.y + k * H * 0.18;
          const gr = c.createLinearGradient(x, y, x + 26, y - 13);
          gr.addColorStop(0, `rgba(255,255,255,${1 - k})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          c.strokeStyle = gr; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 26, y - 13); c.stroke();
        }
      }
      // mountains: far range, then near range
      c.fillStyle = '#251f4d';
      for (let x = 0; x <= W; x++) c.fillRect(x, this.ridgeA[x] | 0, 1, H);
      c.fillStyle = '#16152f';
      for (let x = 0; x <= W; x++) c.fillRect(x, this.ridgeB[x] | 0, 1, H);
      // pine silhouettes on the near ridge + a little cabin with a warm window
      c.fillStyle = '#0d0c22';
      for (const p of this.pines) {
        const base = this.ridgeB[p.x] | 0;
        for (let k = 0; k < p.h; k++) { const hw = Math.round((p.h - k) * 0.38); c.fillRect(p.x - hw, base - k, hw * 2 + 1, 1); }
      }
      const cx = Math.round(W * 0.66), cb = this.ridgeB[cx] | 0;
      c.fillStyle = '#0d0c22'; c.fillRect(cx - 8, cb - 8, 16, 9);
      for (let k = 0; k < 6; k++) c.fillRect(cx - 9 + k, cb - 8 - k, 18 - k * 2, 1);
      c.fillRect(cx + 4, cb - 15, 2, 5);
      c.fillStyle = 'rgba(255,200,120,.95)'; c.fillRect(cx - 4, cb - 5, 3, 3);
      const wg = c.createRadialGradient(cx - 3, cb - 4, 0, cx - 3, cb - 4, 14);
      wg.addColorStop(0, 'rgba(255,190,110,.35)'); wg.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = wg; c.fillRect(cx - 18, cb - 18, 30, 30);
      // chimney smoke
      for (let i = 0; i < 4; i++) { const k = (t * 0.15 + i / 4) % 1; c.fillStyle = `rgba(200,200,230,${0.25 * (1 - k)})`; c.fillRect(cx + 5 + Math.sin(k * 5 + i) * 3 | 0, cb - 16 - k * 22 | 0, 2, 2); }
      // grass that sways
      const gy = H * 0.9;
      c.fillStyle = '#0e1a1a'; c.fillRect(0, gy, W, H - gy);
      for (let x = 0; x < W; x++) {
        const sway = Math.round(Math.sin(t * 1.4 + x * 0.25) * 0.6);
        c.fillStyle = x % 3 ? '#16302a' : '#1d3d33';
        c.fillRect(x + sway, gy - this.grass[x], 1, this.grass[x]);
      }
      // fireflies
      for (const f of this.flies) {
        const x = f.x + Math.sin(t * f.s + f.ph) * 14, y = f.y + Math.cos(t * f.s * 1.3 + f.ph) * 5;
        const a = 0.4 + 0.6 * Math.max(0, Math.sin(t * 2 * f.s + f.ph));
        c.fillStyle = `rgba(214,255,140,${a * 0.25})`; c.fillRect((x | 0) - 1, (y | 0) - 1, 3, 3);
        c.fillStyle = `rgba(236,255,170,${a})`; c.fillRect(x | 0, y | 0, 1, 1);
      }
    },
  };

  /* ---- Watcher: two big pixel eyes in the dark that blink and follow your mouse ---- */
  SCENES.watcher = {
    px: 4, fps: 24,
    init(W, H) {
      this.mx = 0.5; this.my = 0.5; this.next = 2; this.blink = -1;
      this.onMove = (e) => { this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; };
      addEventListener('mousemove', this.onMove, { passive: true });
      const R = rng(11);
      this.motes = Array.from({ length: 40 }, () => ({ x: R() * W, y: R() * H, v: 1 + R() * 3, a: R() }));
    },
    destroy() { removeEventListener('mousemove', this.onMove); },
    eye(c, cx, cy, w, open, lx, ly, t) {
      const h = w * 0.42 * open;
      // red glow around the socket
      const gl = c.createRadialGradient(cx, cy, w * 0.2, cx, cy, w * 1.1);
      gl.addColorStop(0, 'rgba(160,20,20,.35)'); gl.addColorStop(1, 'rgba(160,20,20,0)');
      c.fillStyle = gl; c.fillRect(cx - w * 1.2, cy - w * 1.2, w * 2.4, w * 2.4);
      if (h < 1) { c.fillStyle = '#5a0f12'; c.fillRect(cx - w / 2, cy, w, 1); return; }
      for (let y = -Math.ceil(h); y <= h; y++) {
        const half = (w / 2) * Math.sqrt(Math.max(0, 1 - (y / h) * (y / h)));
        c.fillStyle = Math.abs(y) > h - 1.5 ? '#3a0a0c' : '#efe3d6';
        c.fillRect(Math.round(cx - half), Math.round(cy + y), Math.round(half * 2), 1);
      }
      // iris + pupil, clipped to the white
      const ir = w * 0.2, px = cx + lx * w * 0.22, py = cy + ly * h * 0.35;
      for (let y = -ir; y <= ir; y++) for (let x = -ir; x <= ir; x++) {
        const d = Math.sqrt(x * x + y * y); if (d > ir) continue;
        const yy = py + y - cy, half = (w / 2) * Math.sqrt(Math.max(0, 1 - (yy / h) * (yy / h)));
        if (Math.abs(yy) > h - 1.5 || Math.abs(px + x - cx) > half - 1) continue;
        const ring = d / ir;
        c.fillStyle = ring < 0.38 ? '#120604' : ring < 0.55 ? '#ffcf3a' : ring < 0.72 ? '#ff9f1a' : ring < 0.86 ? '#e86a10' : '#9c3a08';
        c.fillRect(Math.round(px + x), Math.round(py + y), 1, 1);
      }
      c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(Math.round(px - ir * 0.45), Math.round(py - ir * 0.5), 2, 2);
    },
    draw(c, W, H, t) {
      const bg = c.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, Math.max(W, H) * 0.8);
      bg.addColorStop(0, '#2a0709'); bg.addColorStop(1, '#090102');
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      for (const m of this.motes) { m.y -= m.v * 0.05; if (m.y < 0) m.y = H; c.fillStyle = `rgba(255,90,60,${0.15 + m.a * 0.3})`; c.fillRect(m.x | 0, m.y | 0, 1, 1); }
      if (t > this.next && this.blink < 0) this.blink = t;
      let open = 1;
      if (this.blink >= 0) { const k = (t - this.blink) / 0.32; open = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2; if (k >= 1) { this.blink = -1; this.next = t + 2.5 + Math.random() * 4; open = 1; } }
      open = Math.max(0, Math.min(1, open)) * (0.92 + 0.08 * Math.sin(t * 0.7));
      const lx = (this.mx - 0.5) * 2, ly = (this.my - 0.5) * 2;
      const w = Math.min(W * 0.36, H * 0.3), cy = H * 0.36;
      this.eye(c, W * 0.3, cy, w, open, lx, ly, t);
      this.eye(c, W * 0.7, cy, w, open, lx, ly, t);
    },
  };

  /* ---- Lofi room: a cozy pixel room at night. Rain on the window, a warm lamp, a plant, a ticking clock ---- */
  SCENES.lofi = {
    px: 3, fps: 16,
    init(W, H) {
      const R = rng(5);
      this.rain = Array.from({ length: 30 }, () => ({ x: R(), y: R(), v: 0.5 + R() * 0.5 }));
      this.stars = Array.from({ length: 14 }, () => ({ x: R(), y: R() * 0.45 }));
      this.city = Array.from({ length: 12 }, () => 0.25 + R() * 0.4);
      this.lit = Array.from({ length: 40 }, () => R() < 0.4);
    },
    draw(c, W, H, t) {
      // everything is anchored to the floor, so the room sits at the bottom of chat at any height
      const fy = H - 18;                                   // floor line
      const cx = Math.round(W / 2);
      // wall
      const wall = c.createLinearGradient(0, 0, 0, fy);
      wall.addColorStop(0, '#120f28'); wall.addColorStop(1, '#221d45');
      c.fillStyle = wall; c.fillRect(0, 0, W, fy);
      c.fillStyle = 'rgba(255,255,255,.025)'; for (let x = 3; x < W; x += 8) c.fillRect(x, 0, 1, fy);
      // window above the desk
      const ww = Math.min(Math.round(W * 0.56), 66), wh = Math.round(ww * 0.8);
      const wx = cx - (ww >> 1), wy = fy - 30 - wh;
      const sky = c.createLinearGradient(0, wy, 0, wy + wh); sky.addColorStop(0, '#0b1030'); sky.addColorStop(1, '#33306b');
      c.fillStyle = sky; c.fillRect(wx, wy, ww, wh);
      for (const st of this.stars) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(wx + (st.x * ww) | 0, wy + (st.y * wh) | 0, 1, 1); }
      c.fillStyle = '#f4efd2'; c.beginPath(); c.arc(wx + ww * 0.75, wy + wh * 0.25, Math.max(2, ww * 0.08), 0, TAU); c.fill();
      // city skyline with lit windows
      const bw = ww / this.city.length;
      this.city.forEach((h, i) => {
        const bx = Math.round(wx + i * bw), top = Math.round(wy + wh - h * wh);
        c.fillStyle = i % 2 ? '#141634' : '#1a1c40'; c.fillRect(bx, top, Math.ceil(bw), wy + wh - top);
        for (let yy = top + 2, k = i * 3; yy < wy + wh - 2; yy += 3, k++) if (this.lit[k % 40]) { c.fillStyle = 'rgba(255,214,140,.8)'; c.fillRect(bx + 1, yy, 1, 1); }
      });
      c.fillStyle = 'rgba(170,190,255,.5)';
      for (const r of this.rain) { r.y += r.v * 0.04; if (r.y > 1) { r.y = 0; r.x = Math.random(); } c.fillRect(wx + (r.x * ww) | 0, wy + (r.y * wh) | 0, 1, 2); }
      c.fillStyle = '#3a2f55';
      c.fillRect(wx - 2, wy - 2, ww + 4, 2); c.fillRect(wx - 3, wy + wh, ww + 6, 3); c.fillRect(wx - 2, wy, 2, wh); c.fillRect(wx + ww, wy, 2, wh);
      c.fillRect(cx - 1, wy, 2, wh); c.fillRect(wx, wy + (wh >> 1), ww, 1);
      // curtains
      c.fillStyle = '#6b2d4a'; c.fillRect(wx - 8, wy - 4, 6, wh + 10); c.fillRect(wx + ww + 2, wy - 4, 6, wh + 10);
      c.fillStyle = '#82395a'; for (let y = wy - 4; y < wy + wh + 6; y += 3) { c.fillRect(wx - 6, y, 1, 2); c.fillRect(wx + ww + 4, y, 1, 2); }
      c.fillStyle = '#4a3a2a'; c.fillRect(wx - 10, wy - 5, ww + 20, 1);
      // fairy lights draped across the wall above the window: gentle warm glow, never fully off
      const FY = wy - 14;
      c.fillStyle = 'rgba(80,60,70,.9)';
      for (let x = 2; x < W; x += 2) c.fillRect(x, FY + Math.round(Math.sin(x / W * Math.PI) * 6), 1, 1);
      for (let i = 0, n = Math.max(5, (W / 12) | 0); i < n; i++) {
        const x = Math.round((i + 0.5) * W / n), y = FY + 1 + Math.round(Math.sin(x / W * Math.PI) * 6);
        const a = 0.9;   // steady — no blinking
        const col = i % 3 === 0 ? [255, 190, 120] : i % 3 === 1 ? [255, 150, 170] : [255, 225, 150];
        const g = c.createRadialGradient(x, y + 1, 0, x, y + 1, 6);
        g.addColorStop(0, `rgba(${col},${0.35 * a})`); g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g; c.fillRect(x - 6, y - 5, 12, 12);
        c.fillStyle = `rgba(${col},${a})`; c.fillRect(x, y + 1, 1, 2);
      }
      // shelf with books, a clock and a little frame, above the lights
      const sy = wy - 30;
      if (sy > 30) {
        const sx = cx - 26;
        c.fillStyle = '#4a3448'; c.fillRect(sx, sy, 52, 2);
        ['#c9544d', '#e2a54a', '#4f8fbf', '#7fb069', '#b66fc4', '#e2a54a'].forEach((col, i) => { c.fillStyle = col; c.fillRect(sx + 2 + i * 4, sy - 8 - (i % 3), 3, 8 + (i % 3)); });
        const ccx = sx + 36, ccy = sy - 6;
        c.fillStyle = '#c9c3e8'; c.beginPath(); c.arc(ccx, ccy, 5, 0, TAU); c.fill();
        c.fillStyle = '#211d43'; c.beginPath(); c.arc(ccx, ccy, 4, 0, TAU); c.fill();
        c.strokeStyle = '#e9e4ff'; c.lineWidth = 1; c.beginPath(); c.moveTo(ccx, ccy); c.lineTo(ccx + Math.cos(t * 0.4) * 3, ccy + Math.sin(t * 0.4) * 3); c.stroke();
        c.fillStyle = '#8a5a3c'; c.fillRect(sx + 44, sy - 7, 6, 7); c.fillStyle = '#e86f8f'; c.fillRect(sx + 45, sy - 6, 4, 5);
        // poster higher up
        if (sy > 70) { const py = sy - 44; c.fillStyle = '#3a2f55'; c.fillRect(cx - 12, py, 24, 30); const pg = c.createLinearGradient(0, py, 0, py + 30); pg.addColorStop(0, '#ff9f5a'); pg.addColorStop(1, '#6b2d8a'); c.fillStyle = pg; c.fillRect(cx - 10, py + 2, 20, 26); c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(cx, py + 14, 5, 0, TAU); c.fill(); c.fillStyle = '#2a1a3a'; c.fillRect(cx - 10, py + 19, 20, 9); }
      }
      // desk lamp light: steady warm pool (no on/off)
      const lx = cx - Math.round(W * 0.26), ly = fy - 31;
      const pool = c.createRadialGradient(lx + 4, fy - 18, 2, lx + 4, fy - 18, W * 0.55);
      pool.addColorStop(0, 'rgba(255,190,110,.32)'); pool.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = pool; c.fillRect(0, 0, W, H);
      // floor + rug
      c.fillStyle = '#2a1d2c'; c.fillRect(0, fy, W, H - fy);
      c.fillStyle = '#231825'; for (let x = 0; x < W; x += 10) c.fillRect(x, fy, 1, H - fy);
      c.fillStyle = '#3b2a3c'; c.fillRect(0, fy, W, 1);
      c.fillStyle = '#5a2f45'; c.fillRect(cx - Math.round(W * 0.32), fy + 6, Math.round(W * 0.64), 5);
      c.fillStyle = '#7a4560'; for (let x = cx - Math.round(W * 0.32); x < cx + W * 0.32; x += 4) c.fillRect(x, fy + 8, 2, 1);
      // desk
      const dw = Math.min(Math.round(W * 0.78), 92), dx = cx - (dw >> 1), dy = fy - 20;
      c.fillStyle = '#5a3d2e'; c.fillRect(dx, dy, dw, 3);
      c.fillStyle = '#4a3226'; c.fillRect(dx + 2, dy + 3, 2, fy - dy - 3); c.fillRect(dx + dw - 4, dy + 3, 2, fy - dy - 3);
      c.fillRect(dx + dw - 22, dy + 3, 18, 9); c.fillStyle = '#6a4a38'; c.fillRect(dx + dw - 15, dy + 7, 4, 1);
      // desk lamp
      c.fillStyle = '#2b2433'; c.fillRect(lx, dy - 1, 8, 1); c.fillRect(lx + 3, dy - 9, 1, 8); c.fillRect(lx + 3, dy - 9, 4, 1);
      c.fillStyle = '#ffbe78'; c.fillRect(lx + 4, dy - 12, 6, 3); c.fillStyle = '#fff3d0'; c.fillRect(lx + 6, dy - 9, 2, 1);
      // laptop with a soft screen glow
      const px = cx - 6;
      c.fillStyle = '#2b2a3a'; c.fillRect(px, dy - 10, 16, 10); c.fillStyle = '#7fd1ff'; c.fillRect(px + 1, dy - 9, 14, 8);
      c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 3; k++) c.fillRect(px + 3, dy - 7 + k * 2, 6 + ((k * 5) % 5), 1);
      c.fillStyle = '#3a394c'; c.fillRect(px - 2, dy - 1, 20, 1);
      // mug + steam
      const mx = cx + 14;
      c.fillStyle = '#e86f8f'; c.fillRect(mx, dy - 5, 4, 5); c.fillRect(mx + 4, dy - 4, 1, 2);
      for (let i = 0; i < 3; i++) { const k = (t * 0.35 + i / 3) % 1; c.fillStyle = `rgba(230,230,255,${0.35 * (1 - k)})`; c.fillRect(mx + 1 + Math.round(Math.sin(k * 6 + i) * 1.5), dy - 7 - Math.round(k * 10), 1, 2); }
      // plant
      const pl = dx + dw - 8;
      c.fillStyle = '#8a5a3c'; c.fillRect(pl - 3, dy - 5, 6, 5);
      c.fillStyle = '#4f9a5a'; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.4 + Math.sin(t * 0.8 + i) * 0.06; c.fillRect(pl + Math.round(Math.cos(a) * 5) - 1, dy - 6 + Math.round(Math.sin(a) * 6), 2, 2); }
      // sleeping cat on the rug, tail swishing
      const kx = cx + Math.round(W * 0.2), ky = fy + 5;
      c.fillStyle = '#16131f'; c.fillRect(kx, ky - 3, 9, 4); c.fillRect(kx + 7, ky - 5, 4, 3); c.fillRect(kx + 7, ky - 6, 1, 1); c.fillRect(kx + 10, ky - 6, 1, 1);
      const sw = Math.round(Math.sin(t * 1.2) * 2); c.fillRect(kx - 3, ky - 1 + sw, 3, 1); c.fillRect(kx - 4, ky - 2 + sw, 1, 1);
      for (let i = 0; i < 2; i++) { const k = (t * 0.2 + i / 2) % 1; c.fillStyle = `rgba(200,200,255,${0.5 * (1 - k)})`; c.fillRect(kx + 12 + Math.round(k * 4), ky - 8 - Math.round(k * 8), 1, 1); }
    },
  };

  /* ---- Interlinked: neon city in the rain. Lit windows flicker, signs buzz, rain streaks past ---- */
  SCENES.neon = {
    px: 2, fps: 24,
    init(W, H) {
      const R = rng(21);
      this.bldg = []; let x = -4;
      while (x < W + 10) { const w = 14 + R() * 34, h = H * (0.25 + R() * 0.55); this.bldg.push({ x, w, h, far: R() < 0.45, seed: R() * 1000 }); x += w + 2 + R() * 6; }
      this.signs = this.bldg.filter((b) => !b.far && R() < 0.5).map((b) => ({ x: b.x + 3, y: H - b.h + 10 + R() * 30, w: 4 + R() * 6, h: 10 + R() * 16, col: R() < 0.5 ? '#ff3fa4' : '#2ef2ff', ph: R() * 10 }));
      this.drops = Array.from({ length: Math.round(W * H / 900) }, () => ({ x: R() * W, y: R() * H, v: 160 + R() * 160, l: 6 + R() * 10 }));
      this.last = 0;
    },
    draw(c, W, H, t) {
      const dt = Math.min(0.1, t - (this.last || t)); this.last = t;
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#05060f'); sky.addColorStop(0.6, '#0d0f2b'); sky.addColorStop(1, '#1a0f2e');
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      // city haze
      const hz = c.createLinearGradient(0, H * 0.5, 0, H); hz.addColorStop(0, 'rgba(255,60,160,0)'); hz.addColorStop(1, 'rgba(255,60,160,.16)');
      c.fillStyle = hz; c.fillRect(0, 0, W, H);
      for (const pass of [true, false]) for (const b of this.bldg) {
        if (b.far !== pass) continue;
        const top = H - b.h * (b.far ? 1.12 : 1);
        c.fillStyle = b.far ? '#0e1030' : '#07081a'; c.fillRect(b.x | 0, top | 0, b.w | 0, H);
        const R = rng(b.seed | 0);
        for (let y = top + 4; y < H - 6; y += 5) for (let x = b.x + 3; x < b.x + b.w - 3; x += 4) {
          const r = R(); if (r > 0.42) continue;
          const on = Math.sin(t * 0.3 + r * 50) > -0.85;
          if (!on) continue;
          c.fillStyle = b.far ? `rgba(120,140,255,${0.18 + r * 0.3})` : r < 0.1 ? 'rgba(255,90,190,.75)' : r < 0.2 ? 'rgba(80,240,255,.7)' : `rgba(255,214,150,${0.35 + r})`;
          c.fillRect(x | 0, y | 0, 2, 2);
        }
      }
      for (const s of this.signs) {
        const buzz = Math.sin(t * 2.1 + s.ph) > -0.97 ? 1 : 0.55;           // rare, soft dip — no hard strobing
        const x = s.x | 0, y = s.y | 0, w = Math.max(5, s.w | 0), h = s.h | 0;
        const gl = c.createRadialGradient(x + w / 2, y + h / 2, 1, x + w / 2, y + h / 2, h);
        gl.addColorStop(0, rgba(s.col, 0.22 * buzz)); gl.addColorStop(1, rgba(s.col, 0));
        c.fillStyle = gl; c.fillRect(x - h, y - h / 2, w + h * 2, h * 2);
        c.fillStyle = '#05050d'; c.fillRect(x, y, w, h);                     // dark sign board
        c.fillStyle = rgba(s.col, 0.85 * buzz);                              // neon tube outline
        c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
        for (let gy = y + 3; gy < y + h - 3; gy += 4) c.fillRect(x + 2, gy, w - 4 - ((gy + s.ph * 10) % 3 | 0), 1);  // glyphs
      }
      // wet street reflection
      const sy = H * 0.94; c.fillStyle = '#05050d'; c.fillRect(0, sy, W, H - sy);
      for (const s of this.signs) { c.fillStyle = rgba(s.col, 0.25); c.fillRect(s.x | 0, sy + 1, s.w | 0, 2 + (Math.sin(t * 3 + s.ph) + 1) * 2); }
      c.strokeStyle = 'rgba(170,190,255,.35)'; c.lineWidth = 1; c.beginPath();
      for (const d of this.drops) { d.y += d.v * dt; d.x -= d.v * dt * 0.12; if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 40); } c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * 0.12, d.y - d.l); }
      c.stroke();
    },
  };

  /* ---- Topo: a living topographic map. Contour lines slowly drift and reshape ---- */
  SCENES.topo = {
    px: 1, fps: 10,
    init() { this.n = noise2(42); },
    draw(c, W, H, t) {
      c.fillStyle = '#0b1612'; c.fillRect(0, 0, W, H);
      const n = this.n, step = 8, cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1;
      const f = (x, y) => n(x / 140 + t * 0.02, y / 140) * 0.7 + n(x / 60, y / 60 - t * 0.015) * 0.3;
      const v = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) v[j * cols + i] = f(i * step, j * step);
      const levels = 11;
      for (let L = 1; L < levels; L++) {
        const iso = L / levels;
        c.strokeStyle = L % 5 === 0 ? 'rgba(160,225,180,.6)' : 'rgba(130,195,155,.3)';
        c.lineWidth = L % 5 === 0 ? 1.2 : 0.8;
        c.beginPath();
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const a = v[j * cols + i], b = v[j * cols + i + 1], d = v[(j + 1) * cols + i], e = v[(j + 1) * cols + i + 1];
          const k = (a > iso) | ((b > iso) << 1) | ((e > iso) << 2) | ((d > iso) << 3);
          if (k === 0 || k === 15) continue;
          const x = i * step, y = j * step;
          const top = [x + step * (iso - a) / (b - a), y], right = [x + step, y + step * (iso - b) / (e - b)];
          const bot = [x + step * (iso - d) / (e - d), y + step], left = [x, y + step * (iso - a) / (d - a)];
          const seg = (p, q) => { c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); };
          switch (k) {
            case 1: case 14: seg(left, top); break; case 2: case 13: seg(top, right); break;
            case 3: case 12: seg(left, right); break; case 4: case 11: seg(right, bot); break;
            case 6: case 9: seg(top, bot); break; case 7: case 8: seg(left, bot); break;
            case 5: seg(left, top); seg(right, bot); break; case 10: seg(top, right); seg(left, bot); break;
          }
        }
        c.stroke();
      }
      // a compass rose and a waypoint, like a field map
      const cx = W - 26, cy = 30;
      c.strokeStyle = 'rgba(190,230,200,.5)'; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, 11, 0, TAU); c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(Math.sin(t * 0.4) * 0.15);
      c.fillStyle = 'rgba(230,250,235,.8)'; c.beginPath(); c.moveTo(0, -9); c.lineTo(3, 0); c.lineTo(0, 9); c.lineTo(-3, 0); c.closePath(); c.fill(); c.restore();
      const wp = 0.5 + 0.5 * Math.sin(t * 2);
      c.strokeStyle = `rgba(120,230,170,${0.3 + wp * 0.5})`; c.beginPath(); c.arc(W * 0.3, H * 0.62, 4 + wp * 4, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(160,240,190,.9)'; c.fillRect(W * 0.3 - 1, H * 0.62 - 1, 2, 2);
    },
  };

  /* ---- Golden Grove: warm afternoon, a slowly turning sunflower drawn with the golden angle, drifting seeds ---- */
  SCENES.golden = {
    px: 1, fps: 20,
    init(W, H) { const R = rng(9); this.seeds = Array.from({ length: 26 }, () => ({ x: R() * W, y: R() * H, v: 6 + R() * 10, ph: R() * TAU, r: 1 + R() * 1.6 })); this.last = 0; },
    draw(c, W, H, t) {
      const dt = Math.min(0.1, t - (this.last || t)); this.last = t;
      const bg = c.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#f6e3b4'); bg.addColorStop(0.6, '#efd08f'); bg.addColorStop(1, '#d9b36a');
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      // sun and rays
      const sx = W * 0.35, sy = H * 0.82;
      c.save(); c.translate(sx, sy); c.rotate(t * 0.03);
      for (let i = 0; i < 18; i++) { c.rotate(TAU / 18); c.fillStyle = 'rgba(255,240,200,.16)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-W * 0.06, -H); c.lineTo(W * 0.06, -H); c.closePath(); c.fill(); }
      c.restore();
      const sun = c.createRadialGradient(sx, sy, 4, sx, sy, W * 0.4); sun.addColorStop(0, 'rgba(255,250,225,.95)'); sun.addColorStop(0.25, 'rgba(255,236,170,.55)'); sun.addColorStop(1, 'rgba(255,236,170,0)');
      c.fillStyle = sun; c.fillRect(0, 0, W, H);
      // a few golden-ratio arcs like a sketchbook
      c.strokeStyle = 'rgba(140,90,30,.22)'; c.lineWidth = 1;
      let s = Math.min(W, H) * 0.9, x = -s * 0.25, y = H * 0.05;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + s, y + s, s, Math.PI, Math.PI * 1.5); c.stroke(); s /= 1.618; x += s * 0.6; y += s * 0.2; }
      // sunflower (phyllotaxis) in the top right, slowly turning
      const fx = W * 0.82, fy = H * 0.16, fr = Math.min(W, H) * 0.2, GA = 2.39996323;
      c.fillStyle = 'rgba(230,170,40,.95)';
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + t * 0.05; c.save(); c.translate(fx, fy); c.rotate(a); c.beginPath(); c.ellipse(fr * 1.05, 0, fr * 0.42, fr * 0.13, 0, 0, TAU); c.fill(); c.restore(); }
      c.fillStyle = '#3b2412'; c.beginPath(); c.arc(fx, fy, fr * 0.92, 0, TAU); c.fill();
      for (let i = 0; i < 380; i++) {
        const r = fr * 0.88 * Math.sqrt(i / 380), a = i * GA + t * 0.05;
        c.fillStyle = i % 3 ? 'rgba(120,70,25,.9)' : 'rgba(200,140,50,.85)';
        c.fillRect(fx + Math.cos(a) * r, fy + Math.sin(a) * r, 1.6, 1.6);
      }
      // drifting seeds / pollen
      for (const p of this.seeds) {
        p.y -= p.v * dt * 0.4; p.x += Math.sin(t * 0.6 + p.ph) * 0.3 + 0.2; if (p.y < -4 || p.x > W + 4) { p.y = H + 4; p.x = Math.random() * W; }
        c.fillStyle = 'rgba(255,255,235,.75)'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
      }
      // dry grass at the bottom
      c.strokeStyle = 'rgba(150,100,40,.55)';
      for (let i = 0; i < W; i += 3) { const h = 8 + ((i * 37) % 17), sw = Math.sin(t * 1.2 + i * 0.1) * 3; c.beginPath(); c.moveTo(i, H); c.quadraticCurveTo(i + sw * 0.5, H - h * 0.6, i + sw, H - h); c.stroke(); }
    },
  };

  /* ---- Mosaic: teal tiles with pixel flowers that slowly bloom and shimmer ---- */
  SCENES.mosaic = {
    px: 5, fps: 12,
    init(W, H) {
      const R = rng(33);
      const palettes = [['#e86f5c', '#f4a07a', '#fbd3b0'], ['#e2c26a', '#f2dc8c', '#fff2c0'], ['#a979d1', '#c9a3e8', '#ecd9ff'], ['#5fb46b', '#8fd18f', '#c6efc0']];
      this.flowers = Array.from({ length: Math.max(6, Math.round(W * H / 260)) }, () => ({ x: R() * W, y: R() * H, r: 1.5 + R() * 2.2, p: palettes[(R() * palettes.length) | 0], ph: R() * TAU }));
      this.n = noise2(8);
    },
    draw(c, W, H, t) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = this.n(x / 9 + t * 0.05, y / 9) * 0.6 + (y / H) * 0.4;
        c.fillStyle = `rgb(${lerp(140, 70, v) | 0},${lerp(212, 160, v) | 0},${lerp(200, 168, v) | 0})`;
        c.fillRect(x, y, 1, 1);
      }
      for (const f of this.flowers) {
        const bloom = 0.6 + 0.4 * Math.sin(t * 0.5 + f.ph), r = Math.max(1, Math.round(f.r * bloom));
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          const d = Math.abs(x) + Math.abs(y); if (d > r) continue;
          c.fillStyle = d < r * 0.34 ? f.p[2] : d < r * 0.7 ? f.p[1] : f.p[0];
          c.fillRect(Math.round(f.x + x), Math.round(f.y + y), 1, 1);
        }
        c.fillStyle = '#3e7f58'; c.fillRect(Math.round(f.x), Math.round(f.y + r + 1), 1, 2);
      }
      // shimmer: a soft diagonal light sweep
      const k = (t * 0.08) % 1.6 - 0.3;
      const sh = c.createLinearGradient(W * k, 0, W * (k + 0.3), H);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sh; c.fillRect(0, 0, W, H);
    },
  };

  /* ---- Dither: a monochrome dithered galaxy that slowly breathes (Bayer dithering, like old Mac art) ---- */
  SCENES.dither = {
    px: 2, fps: 12,
    init() {
      this.n = noise2(77);
      this.bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
    },
    draw(c, W, H, t) {
      const img = c.createImageData(W, H), d = img.data, n = this.n, cx = W * 0.55, cy = H * 0.4, B = this.bayer;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x - cx) / W, dy = (y - cy) / H, r = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx);
        // a spiral arm galaxy + drifting cloud noise
        const arm = Math.pow(Math.max(0, Math.cos(a * 2 - r * 14 + t * 0.15)), 3) * Math.max(0, 1 - r * 2.2);
        const v = arm * 0.85 + n(x / 30 + t * 0.03, y / 30) * 0.25 * (1 - r) + Math.max(0, 0.18 - r) * 3;
        const on = v > B[(y & 3) * 4 + (x & 3)];
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = on ? 228 : 8; d[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    },
  };

  /* ================= the canvas that hosts a scene ================= */
  class Scene {
    constructor(parent, id, opts = {}) {
      this.fixed = !!opts.fixed;
      this.def = Object.create(SCENES[id] || SCENES.stargazer);
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'btc-scene-cv' + (this.fixed ? ' btc-scene-page' : '');
      this.canvas.dataset.scene = id;
      this.canvas.setAttribute('aria-hidden', 'true');
      parent.prepend(this.canvas);
      this.c = this.canvas.getContext('2d');
      this.W = 0; this.H = 0; this.t0 = performance.now(); this.lastF = 0;
      this.parent = parent;
      if (this.fixed) { this.onWin = () => this.fit(); addEventListener('resize', this.onWin); this.ro = { disconnect: () => removeEventListener('resize', this.onWin) }; }
      else { this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(parent); }
      this.fit();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    fit() {
      const r = this.fixed ? { width: innerWidth, height: innerHeight } : this.parent.getBoundingClientRect(), px = (this.def.px || 1) * (this.fixed ? 1.5 : 1);
      const W = Math.max(1, Math.round(r.width / px)), H = Math.max(1, Math.round(r.height / px));
      if (W === this.W && H === this.H) return;
      this.W = W; this.H = H;
      this.canvas.width = W; this.canvas.height = H;
      this.canvas.style.imageRendering = px > 1 ? 'pixelated' : 'auto';
      if (this.def.destroy && this.ready) this.def.destroy();
      this.def.init && this.def.init(W, H); this.ready = true;
      // resizing a canvas wipes it — repaint right away so chat never flashes blank when it grows/shrinks
      try { this.def.draw(this.c, W, H, (performance.now() - this.t0) / 1000); } catch { /* ignore */ }
    }
    frame(t) {
      this.raf = requestAnimationFrame((x) => this.frame(x));
      if (document.hidden || !this.W || t - this.lastF < 1000 / (this.def.fps || 20)) return;
      this.lastF = t;
      try { this.def.draw(this.c, this.W, this.H, (t - this.t0) / 1000); } catch { /* a bad frame never breaks chat */ }
    }
    destroy() { cancelAnimationFrame(this.raf); this.ro.disconnect(); if (this.def.destroy) this.def.destroy(); this.canvas.remove(); }
  }

  BTC.Scene = Scene;
  BTC.sceneIds = Object.keys(SCENES);
})(globalThis);
