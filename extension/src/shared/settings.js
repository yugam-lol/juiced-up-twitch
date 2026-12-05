/* Juiced Up Twitch — settings storage (chrome.storage, localStorage fallback for local previews) */
(function (g) {
  const BTC = (g.BTC = g.BTC || {});

  const DEFAULTS = {
    enabled: true,
    perf: 'auto',   // performance mode: 'auto' (follows the system's reduce-motion), 'on', 'off'
    sync: true,     // keep a backup copy in Chrome sync so settings follow you to other PCs
    themeId: 'twitch',
    scope: 'chat', // 'chat' | 'whole'
    accent: '', // '' = theme's own
    font: 'theme', // 'theme' | 'twitch' | 'manrope' | 'grotesk' | 'mono' | 'system'
    look: 'theme', // 'theme' | 'flat' | 'cards' | 'lines' | 'glass'
    backdrop: 'theme', // 'theme' | 'none' | 'stream' | 'image'
    backdropUrl: '',
    lookByTheme: {},
    backdropBlur: 14,
    chat: {
      fontSize: 0, // 0 = Twitch default
      mergeSpam: true,
      emoteSuggest: true,
      linkPreview: true,
      snow: true,
      hideBits: false,
      hideHighlights: false,
      hidePoints: false,
      hideRecs: false,
      hideNotices: false,
      zebra: false,          // alternating row shading
      compact: false,        // tighter message spacing
      collapseLong: true,    // long messages fold behind "Show more"
      tameCaps: false,       // SHOUTED messages shown in lowercase
      markMine: true,        // a subtle bar on your own messages
      altCopy: true,         // Alt+click a message to copy it
      hideReplyLine: false,  // drop the "Replying to @x" line above replies
      hideWelcome: true,     // "Welcome to the chat room!"
      hideAdFree: false,     // "Try Ad-Free" / Turbo button in the top bar
      hideGetBits: false,    // "Get Bits" button in the top bar
      hideLeaderboard: false,// gifter / cheer leaderboard above chat
      hideAlsoWatch: false,  // "Viewers Also Watch" in the sidebar
      hideBadges: false,     // every chat badge (your Juicer badge stays)
    },
    filters: { mutedWords: [], mutedUsers: [], hideBots: false, hideCommands: false },
    qol: { mentionSound: false, autoClaim: false, roleHighlight: false, juicerBadge: true },
    music: { relay: 'https://ntfy.sh', name: '', jamAlerts: true },
    uiAccent: '',   // dashboard + music/video panel + player colour ('' = Juiced Up orange)
    social: { on: true },
    highlights: { keywords: [], users: [] },
    cosmetics: { badge: true, paints: [] },
    hotkeys: { enabled: true, map: { play: 'Alt+P', next: 'Alt+.', prev: 'Alt+,', mute: 'Alt+M', volUp: 'Alt+=', volDown: 'Alt+-', panel: 'Alt+J', vote: 'Alt+S', hide: 'Alt+H' } },
  };

  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  const localListeners = [];

  function merge(d, v) {
    if (Array.isArray(d)) return Array.isArray(v) ? v : d.slice();
    if (d && typeof d === 'object' && !Object.keys(d).length) return v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {};   // free-form maps
    if (d && typeof d === 'object') {
      const o = {};
      for (const k of Object.keys(d)) o[k] = merge(d[k], v ? v[k] : undefined);
      return o;
    }
    return v === undefined || v === null ? d : v;
  }

  // Chrome sync backup: debounced (sync allows few writes), without the big backdrop picture (sync items max 8 KB)
  let syncT = 0;
  function syncLater(v) {
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      if (v.sync === false) { chrome.storage.sync.remove('btc2sync').catch(() => {}); return; }
      const copy = { ...v, backdropUrl: (v.backdropUrl || '').startsWith('data:') ? '' : v.backdropUrl };
      chrome.storage.sync.set({ btc2sync: copy }).catch(() => { /* too big or over quota: local copy is still safe */ });
    }, 4000);
  }

  BTC.settings = {
    DEFAULTS,
    // Saved in chrome.storage.LOCAL: sync storage only allows ~120 writes/minute, and dragging the colour picker
    // used to blow through that, silently dropping later saves (like your theme). Local has no such limit.
    async load() {
      if (hasChrome) {
        let v = (await chrome.storage.local.get('btc2')).btc2;
        if (!v) { const sv = await chrome.storage.sync.get(['btc2', 'btc2sync']); v = sv.btc2sync || sv.btc2; if (v) await chrome.storage.local.set({ btc2: v }); }   // new PC: pull the synced copy
        return merge(DEFAULTS, v);
      }
      try { return merge(DEFAULTS, JSON.parse(localStorage.getItem('btc2') || '{}')); } catch { return merge(DEFAULTS, {}); }
    },
    async save(v) {
      if (hasChrome) { syncLater(v); return chrome.storage.local.set({ btc2: v }).catch(() => {}); }
      localStorage.setItem('btc2', JSON.stringify(v));
      localListeners.forEach((f) => f(merge(DEFAULTS, v)));
    },
    /** Back to factory settings (keeps nothing). */
    async reset() { const d = merge(DEFAULTS, {}); await this.save(d); return d; },
    merge: (v) => merge(DEFAULTS, v),
    onChange(cb) {
      if (hasChrome) chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.btc2) cb(merge(DEFAULTS, ch.btc2.newValue)); });
      else {
        localListeners.push(cb);
        g.addEventListener && g.addEventListener('storage', (e) => { if (e.key === 'btc2') cb(merge(DEFAULTS, JSON.parse(e.newValue || '{}'))); });
      }
    },
  };

  /* Mentions inbox: the last 100 messages that @'d you (this device only). */
  const MENT_KEY = 'btcMentions';
  BTC.mentions = {
    async all() {
      if (hasChrome) return (await chrome.storage.local.get(MENT_KEY))[MENT_KEY] || [];
      try { return JSON.parse(localStorage.getItem(MENT_KEY) || '[]'); } catch { return []; }
    },
    async add(entry) {
      const list = await this.all();
      list.unshift(entry);
      list.length = Math.min(list.length, 100);
      if (hasChrome) await chrome.storage.local.set({ [MENT_KEY]: list });
      else localStorage.setItem(MENT_KEY, JSON.stringify(list));
    },
    async clear() {
      if (hasChrome) await chrome.storage.local.set({ [MENT_KEY]: [] });
      else localStorage.setItem(MENT_KEY, '[]');
    },
    onChange(cb) {
      if (hasChrome) chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[MENT_KEY]) cb(ch[MENT_KEY].newValue || []); });
    },
  };
})(globalThis);
