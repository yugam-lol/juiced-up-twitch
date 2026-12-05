/* Juiced Up Twitch — message bus (JSON over WebSocket to our own relay).
 *
 * Music rooms, watch parties, public jams, friends and name paints all talk through it.
 * The relay (juicedup-server/, a Cloudflare Worker) keeps the latest room state / jams / badges for newcomers,
 * and only lets the browser that created something change it. */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});
  // Our own relay (Cloudflare Worker, see juicedup-server/). Rooms, jams, friends and name paints all go through it.
  const SERVER = 'wss://juicedup.juicedup-server.workers.dev/ws';

  function match(filter, topic) {
    const f = filter.split('/'), t = topic.split('/');
    for (let i = 0; i < f.length; i++) {
      if (f[i] === '#') return true;
      if (i >= t.length || (f[i] !== '+' && f[i] !== t[i])) return false;
    }
    return f.length === t.length;
  }
  /** A stable id for this browser: the server lets only this id change what it created (your room, your jam, your name paint). */
  function clientId() {
    try {
      let id = localStorage.getItem('jt-cid');
      if (!id || !/^[a-z0-9]{16,40}$/.test(id)) { id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 32); localStorage.setItem('jt-cid', id); }
      return id;
    } catch { return Math.random().toString(36).slice(2).padEnd(16, '0'); }
  }

  class Bus {
    constructor() {
      this.subs = new Map();         // filter -> Set(cb)
      this.ws = null; this.ready = false; this.queue = []; this.fails = 0;
      this.statusSubs = new Set();
    }
    onStatus(f) { this.statusSubs.add(f); f(this.ready); return () => this.statusSubs.delete(f); }
    setReady(b) { this.ready = b; this.statusSubs.forEach((f) => f(b)); }

    connect() {
      if (this.ws) return;
      let ws;
      try { ws = this.ws = new WebSocket(SERVER); } catch { this.ws = null; return; }
      ws.onopen = () => {
        this.fails = 0;
        ws.send(JSON.stringify({ op: 'hello', cid: clientId() }));
        for (const f of this.subs.keys()) ws.send(JSON.stringify({ op: 'sub', f }));
        this.setReady(true);
        const q = this.queue; this.queue = [];
        q.forEach((m) => ws.send(m));
        clearInterval(this.ping); this.ping = setInterval(() => { if (ws.readyState === 1) ws.send('{"op":"ping"}'); }, 45000);
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!m || typeof m.t !== 'string' || m.op) return;
        for (const [f, set] of this.subs) if (match(f, m.t)) set.forEach((cb) => { try { cb(m.d, m.t, !!m.r); } catch { /* one bad listener can't break the rest */ } });
      };
      ws.onclose = ws.onerror = () => {
        if (this.ws !== ws) return;
        this.ws = null; clearInterval(this.ping); this.setReady(false);
        this.fails++;
        setTimeout(() => this.connect(), Math.min(15000, 1500 * this.fails));
      };
    }
    send(obj) {
      const m = JSON.stringify(obj);
      if (this.ws && this.ready && this.ws.readyState === 1) this.ws.send(m);
      else { this.queue.push(m); if (this.queue.length > 50) this.queue.shift(); this.connect(); }
    }

    /** Listen on a topic (wildcards + and # work). Returns an unsubscribe function. */
    sub(filter, cb) {
      this.connect();
      let set = this.subs.get(filter);
      if (!set) { set = new Set(); this.subs.set(filter, set); if (this.ready) this.send({ op: 'sub', f: filter }); }
      set.add(cb);
      return () => {
        set.delete(cb);
        if (!set.size && this.subs.get(filter) === set) { this.subs.delete(filter); if (this.ready) this.send({ op: 'unsub', f: filter }); }
      };
    }
    /** Send JSON to a topic. retain: the server keeps it for anyone who subscribes later. null data + retain = clear. */
    pub(topic, data, retain) { this.send({ op: 'pub', t: topic, d: data == null ? null : data, r: !!retain }); }
  }

  BTC.bus = new Bus();
})(globalThis);
