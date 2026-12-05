/* Juiced Up Twitch — reads the channel's chat straight from Twitch's chat server (read-only, anonymous).
 *
 * Why: counting messages from the page is unreliable. Twitch/7TV re-use message rows, rows scroll away, filtered rows
 * get skipped, and the backlog on page load gets counted as "new". The chat server sends every message exactly once,
 * so Chatters numbers and per-person history are exact. Nothing is sent: we log in as an anonymous "justinfan" viewer. */
(function (g) {
  const BTC = g.BTC;

  function channelNow() {
    const p = location.pathname.split('/').filter(Boolean);
    const c = (p[0] === 'popout' || p[0] === 'embed' || p[0] === 'moderator') ? p[1] : p[0];
    return c && /^[a-z0-9_]{2,25}$/i.test(c) ? c.toLowerCase() : '';
  }

  function parseTags(raw) {
    const t = {};
    for (const kv of raw.split(';')) { const i = kv.indexOf('='); t[kv.slice(0, i)] = kv.slice(i + 1).replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\'); }
    return t;
  }

  class Irc {
    constructor() {
      this.subs = new Set();
      this.ch = '';
      this.ws = null;
      setInterval(() => this.check(), 2000);
      this.check();
    }
    onMessage(f) { this.subs.add(f); }
    check() {
      const ch = channelNow();
      if (ch === this.ch && this.ws) return;
      this.ch = ch;
      if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch { /* ignore */ } }
      if (!ch) return;
      this.subs.forEach((f) => f({ reset: true, channel: ch }));
      const ws = (this.ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443'));
      ws.onopen = () => {
        ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
        ws.send('PASS SCHMOOPIIE');
        ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
        ws.send('JOIN #' + ch);
      };
      ws.onmessage = (e) => {
        for (const line of String(e.data).split('\r\n')) {
          if (!line) continue;
          if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
          // @tags :login!login@login.tmi.twitch.tv PRIVMSG #chan :text
          const m = /^@(\S+) :(\w+)!\S+ PRIVMSG #\w+ :(.*)$/.exec(line);
          if (!m) continue;
          const tags = parseTags(m[1]);
          let text = m[3];
          const action = /^\u0001ACTION (.*)\u0001$/.exec(text); if (action) text = action[1];
          const msg = { login: m[2].toLowerCase(), name: tags['display-name'] || m[2], color: tags.color || '', text, ts: Number(tags['tmi-sent-ts']) || Date.now(), emotes: tags.emotes || '', id: tags.id || '' };
          this.subs.forEach((f) => f(msg));
        }
      };
      ws.onclose = () => { if (this.ws === ws) { this.ws = null; setTimeout(() => this.check(), 3000); } };
    }
  }

  BTC.irc = new Irc();
})(globalThis);
