/* Juiced Up Twitch — Ambient engine (stream colour / backdrop), built to cost almost nothing.
 *
 * The old version put a CSS blur() on a huge layer and re-blurred it constantly — that's what dragged the stream's FPS down.
 * Now: the video is drawn into a TINY canvas (48×27) every few seconds. A tiny image stretched across a big layer is
 * smooth by itself (bilinear scaling), so there is no blur filter and no backdrop-filter anywhere. Fading between
 * frames is a plain opacity transition, which runs on the GPU compositor without repainting anything. */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});

  function rgbToHsl(r, gr, b) {
    r /= 255; gr /= 255; b /= 255;
    const max = Math.max(r, gr, b), min = Math.min(r, gr, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (gr - b) / d + (gr < b ? 6 : 0);
      else if (max === gr) h = (b - r) / d + 2;
      else h = (r - gr) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    const f = (n) => {
      const k = (n + h * 12) % 12;
      const a = s * Math.min(l, 1 - l);
      const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(c * 255).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  }

  /** The two most characterful hues in a frame, as soft tints (never candy). */
  function palette(d) {
    const buckets = Array.from({ length: 12 }, (_, i) => ({ i, w: 0, r: 0, g: 0, b: 0 }));
    let light = 0, n = 0;
    for (let p = 0; p < d.length; p += 4) {
      const r = d[p], gr = d[p + 1], b = d[p + 2];
      const [h, s, l] = rgbToHsl(r, gr, b);
      light += l; n++;
      const w = s * s * (1 - Math.min(1, Math.abs(l - 0.5) * 1.7));
      if (w <= 0.02) continue;
      const B = buckets[Math.floor(h * 12) % 12];
      B.w += w; B.r += r * w; B.g += gr * w; B.b += b * w;
    }
    const sorted = buckets.filter((B) => B.w > 0).sort((a, b) => b.w - a.w);
    const tint = (B) => {
      const [h, s] = rgbToHsl(B.r / B.w, B.g / B.w, B.b / B.w);
      return hslToHex(h, Math.min(0.42, Math.max(0.22, s * 0.5)), 0.84);
    };
    const a = sorted[0];
    const gap = (x, y) => Math.min(Math.abs(x.i - y.i), 12 - Math.abs(x.i - y.i));
    const b = a && (sorted.find((B) => gap(B, a) >= 2) || sorted[1]);
    return { brightness: n ? light / n : 0, accent: a ? tint(a) : null, accent2: b ? tint(b) : null };
  }

  const PROPS = ['--btc-accent', '--btc-accent-2', '--btc-accent-text'];

  class Ambient {
    constructor() {
      this.layers = new Set();
      this.hosts = new Set();
      this.sample = document.createElement('canvas');
      this.sample.width = 48; this.sample.height = 27;
      this.sctx = this.sample.getContext('2d', { willReadFrequently: true });
      this.source = null;
      this.timer = null;
      this.colors = null;
      this.appliedKey = '';
      this.lastApply = 0;
      this.lockAccent = false;
      this.interval = 4000;
      this.imgs = new Map();
      this.hasFrame = false;
    }

    /** Adds the backdrop layer as the first child of `container`. */
    attach(container, fixed) {
      const l = document.createElement('div');
      l.className = 'btc-amb' + (fixed ? ' btc-amb-fixed' : '');
      for (let i = 0; i < 2; i++) { const c = document.createElement('canvas'); c.className = 'btc-amb-img'; l.append(c); }
      container.prepend(l);
      this.layers.add(l);
      if (this.hasFrame) this.paint(l, true);
      this.start();
      return l;
    }
    detach(l) { if (!l) return; l.remove(); this.layers.delete(l); }

    addHost(el) { this.hosts.add(el); this.applyColors(el, true); this.start(); }
    removeHost(el) { this.hosts.delete(el); PROPS.forEach((k) => el.style.removeProperty(k)); this.appliedKey = ''; }
    setLockAccent(lock) {
      if (lock === this.lockAccent) return;
      this.lockAccent = lock;
      if (lock) this.hosts.forEach((h) => PROPS.forEach((k) => h.style.removeProperty(k)));
      else this.hosts.forEach((h) => this.applyColors(h, true));
    }

    /** fn() returns { el } (a video to sample) or { url, res } (an image; res = pixel width, lower = softer) or null. */
    setSource(fn) { this.source = fn; }

    start() {
      if (this.timer) return;
      this.tick();
      this.timer = setInterval(() => this.tick(), this.interval);
    }
    stop() { clearInterval(this.timer); this.timer = null; }

    image(url) {
      let img = this.imgs.get(url);
      if (!img) { img = new Image(); img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer'; img.src = url; this.imgs.set(url, img); if (this.imgs.size > 4) this.imgs.delete(this.imgs.keys().next().value); }
      return img;
    }

    tick() {
      if (!this.layers.size && !this.hosts.size) { this.stop(); return; }
      if (document.hidden) return;
      const src = this.source && this.source();
      if (!src) return;
      let pal = null;
      try {
        if (src.el) {
          if (src.el.paused) return;                       // nothing is moving, nothing to update
          this.size(48, 27);
          this.sctx.drawImage(src.el, 0, 0, this.sample.width, this.sample.height);
          pal = palette(this.sctx.getImageData(0, 0, this.sample.width, this.sample.height).data);
          if (pal.brightness < 0.035) return;              // black frame / ad transition: keep the last look
        } else if (src.url) {
          const img = this.image(src.url);
          if (!img.complete || !img.naturalWidth) return;
          const w = Math.max(16, Math.min(480, Math.round(src.res || 160)));
          this.size(w, Math.round(w * 9 / 16));
          this.sctx.drawImage(img, 0, 0, this.sample.width, this.sample.height);
        } else return;
      } catch (e) { this.tainted = true; return; }
      this.hasFrame = true;
      this.layers.forEach((l) => this.paint(l, false));
      if (pal && pal.accent) { this.colors = pal; this.hosts.forEach((h) => this.applyColors(h, false)); }
    }

    size(w, h) { if (this.sample.width !== w) { this.sample.width = w; this.sample.height = h; } }

    /** New frame fades in on top while the old one stays solid underneath: no dip, no repaint, no filter. */
    paint(l, instant) {
      const [a, b] = l.children;
      const front = a.style.zIndex === '2' ? a : b;
      const next = front === a ? b : a;
      next.width = this.sample.width; next.height = this.sample.height;
      const ctx = next.getContext('2d');
      ctx.filter = 'saturate(1.5) brightness(.68)';
      ctx.drawImage(this.sample, 0, 0);
      next.style.transition = 'none';
      next.style.opacity = '0';
      next.style.zIndex = '2';
      front.style.zIndex = '1';
      void next.offsetWidth;
      next.style.transition = instant ? 'none' : '';
      next.style.opacity = '1';
    }

    /** Only touches the page when the tint really changed, and no more than every 10s (each change re-styles the page). */
    applyColors(h, force) {
      if (!this.colors || this.lockAccent) return;
      const key = this.colors.accent + this.colors.accent2;
      if (!force && (key === this.appliedKey || Date.now() - this.lastApply < 10000)) return;
      this.appliedKey = key; this.lastApply = Date.now();
      h.style.setProperty('--btc-accent', this.colors.accent);
      h.style.setProperty('--btc-accent-2', this.colors.accent2 || this.colors.accent);
      h.style.setProperty('--btc-accent-text', '#0f0f10');
    }
  }

  BTC.Ambient = Ambient;
  BTC.ambientPalette = palette;
})(globalThis);
