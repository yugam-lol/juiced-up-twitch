/* Juiced Up Twitch — toolbar icon + a tiny fetch proxy for song titles.
 * The icon opens the in-page settings window on Twitch (draggable, like 7TV's); anywhere else it opens a normal movable window. */
const SETTINGS = 'src/settings/settings.html';
const ALLOWED = ['https://www.youtube.com/oembed', 'https://open.spotify.com/oembed'];

function openWindow() {
  chrome.windows.create({ url: chrome.runtime.getURL(SETTINGS), type: 'popup', width: 900, height: 640 });
}

chrome.action.onClicked.addListener((tab) => {
  const onTwitch = tab && tab.id != null && /^https:\/\/(www\.)?twitch\.tv\//.test(tab.url || '');
  if (!onTwitch) return openWindow();
  chrome.tabs.sendMessage(tab.id, { btc: 'toggle' }, (res) => {
    if (chrome.runtime.lastError || !res) openWindow();
  });
});

const unent = (t) => t.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const toSec = (t) => t.split(':').reduce((a, n) => a * 60 + Number(n), 0);

/* Spotify track page -> "artist + title (+ length)" -> best matching YouTube video by length. */
async function matchSpotify(ref) {
  const html = await (await fetch(`https://open.spotify.com/track/${ref}`, { headers: { 'Accept-Language': 'en' } })).text();
  const meta = (name) => {
    const m = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']*)["']`, 'i').exec(html)
      || new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${name}["']`, 'i').exec(html);
    return m ? unent(m[1]) : '';
  };
  const title = meta('og:title');
  const artist = (meta('og:description').split(' · ')[0] || '').replace(/^Listen to .* on Spotify\.?\s*/i, '').trim();
  const want = Number(meta('music:duration')) || 0;
  if (!title) return null;
  const best = await searchYT(`${artist} ${title}`, want);
  return best ? { ref: best, title, artist, image: meta('og:image') } : null;
}

/* YouTube search -> top 5 { id, title, ch, dur, thumb } for the quick panel. */
/* YouTube's own search API (JSON): no cookie/consent pages, no HTML scraping. */
async function searchApi(query, max) {
  const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20251201.00.00', hl: 'en', gl: 'US' } }, query }),
  });
  if (!r.ok) return [];
  const j = await r.json(), out = [];
  const text = (x) => (x && (x.simpleText || (x.runs || []).map((y) => y.text).join(''))) || '';
  (function walk(o) {
    if (!o || typeof o !== 'object' || out.length >= max) return;
    const v = o.videoRenderer;
    if (v && v.videoId && v.lengthText) { out.push({ id: v.videoId, title: text(v.title) || 'YouTube video', ch: text(v.ownerText), dur: toSec(text(v.lengthText)), thumb: `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg` }); return; }
    for (const k in o) walk(o[k]);
  })(j);
  return out;
}

async function searchList(query) {
  try { const a = await searchApi(query.trim(), 5); if (a.length) return a; } catch { /* fall back to the results page */ }
  const t = await (await fetch('https://www.youtube.com/results?hl=en&gl=US&search_query=' + encodeURIComponent(query.trim()))).text();
  const out = [];
  const str = (re, seg) => { const m = re.exec(seg); if (!m) return ''; try { return JSON.parse('"' + m[1] + '"'); } catch { return m[1]; } };
  const re = /"videoRenderer":\{"videoId":"([\w-]{11})"/g;
  let m;
  while ((m = re.exec(t)) && out.length < 5) {
    const seg = t.slice(m.index, m.index + 4000);
    const len = /"lengthText":.{0,300}?"simpleText":"([\d:]+)"/.exec(seg);
    if (!len) continue;                                   // live streams / shorts without length
    out.push({
      id: m[1],
      title: str(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/, seg) || 'YouTube video',
      ch: str(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/, seg),
      dur: toSec(len[1]),
      thumb: `https://i.ytimg.com/vi/${m[1]}/mqdefault.jpg`,
    });
  }
  return out;
}

/* YouTube search -> the video whose length is closest to `want` seconds (or the first result if unknown). */
async function searchYT(query, want, skip = []) {
  try {
    const a = (await searchApi(query.trim() + ' audio', 10)).filter((x) => !skip.includes(x.id));
    if (a.length) { const best = want ? a.slice(0, 8).sort((x, y) => Math.abs(x.dur - want) - Math.abs(y.dur - want))[0] : a[0]; return best.id; } // closest length wins }
  } catch { /* fall back */ }
  const t = await (await fetch('https://www.youtube.com/results?hl=en&gl=US&search_query=' + encodeURIComponent(query.trim() + ' audio'))).text();
  const found = [];
  const re = /"videoRenderer":\{"videoId":"([\w-]{11})"/g;
  let m;
  while ((m = re.exec(t)) && found.length < 8) {
    if (skip.includes(m[1])) continue;
    const seg = t.slice(m.index, m.index + 6000);
    const len = /"lengthText":.{0,300}?"simpleText":"([\d:]+)"/.exec(seg);
    if (len) found.push({ id: m[1], dur: toSec(len[1]) });
  }
  if (!found.length) return null;
  let best = found[0];
  if (want) { best = found.slice().sort((a, b) => Math.abs(a.dur - want) - Math.abs(b.dur - want))[0]; }
  return best.id;
}

/* Playlists / albums -> a list of queue items.
 *  YouTube: read the public playlist page.  Spotify: read the public embed page, which lists every track;
 *  each Spotify track is matched to YouTube only when its turn comes (src 'q'), so a 100-song playlist loads instantly. */
async function loadPlaylist({ src, kind, ref }) {
  if (src === 'yt') {
    const t = await (await fetch(`https://www.youtube.com/playlist?hl=en&list=${encodeURIComponent(ref)}`)).text();
    const m = /var ytInitialData = (\{.*?\});<\/script>/s.exec(t);
    if (!m) return null;
    const items = [], seen = new Set();
    let name = '';
    const walk = (o) => {
      if (!o || typeof o !== 'object' || items.length >= 200) return;
      if (o.lockupViewModel && o.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {   // YouTube's current layout
        const v = o.lockupViewModel, id = v.contentId;
        const md = v.metadata && v.metadata.lockupMetadataViewModel;
        const title = (md && md.title && md.title.content) || '';
        if (id && /^[\w-]{11}$/.test(id) && !seen.has(id)) { seen.add(id); items.push({ src: 'yt', ref: id, title, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }); }
        return;
      }
      if (o.playlistVideoRenderer) {
        const v = o.playlistVideoRenderer, id = v.videoId;
        const title = (v.title && (v.title.simpleText || (v.title.runs || []).map((r) => r.text).join(''))) || '';
        if (id && !seen.has(id) && v.isPlayable !== false) { seen.add(id); items.push({ src: 'yt', ref: id, title, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }); }
        return;
      }
      if (!name && o.playlistHeaderRenderer && o.playlistHeaderRenderer.title) name = o.playlistHeaderRenderer.title.simpleText || '';
      for (const k in o) walk(o[k]);
    };
    walk(JSON.parse(m[1]));
    if (!name) { const tm = /<meta property="og:title" content="([^"]*)"/.exec(t); if (tm) name = unent(tm[1]); }
    return { name, items };
  }
  const t = await (await fetch(`https://open.spotify.com/embed/${kind}/${ref}`)).text();
  const m = /<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s.exec(t);
  if (!m) return null;
  const ent = JSON.parse(m[1]).props.pageProps.state.data.entity;
  const items = (ent.trackList || []).slice(0, 200).map((x) => {
    const id = (x.uri || '').split(':').pop();
    return /^[A-Za-z0-9]{22}$/.test(id) ? { src: 'q', ref: id, dur: Math.round((x.duration || 0) / 1000), title: x.subtitle ? `${x.title} · ${x.subtitle}` : x.title, thumb: '' } : null;
  }).filter(Boolean);
  const img = ent.coverArt && ent.coverArt.sources && ent.coverArt.sources[0] && ent.coverArt.sources[0].url;
  items.forEach((i) => { i.thumb = img || ''; i.ph = 1; });   // playlist cover only as a fallback
  // each song's own album art (Spotify's playlist data has none): 16 lookups at a time, at most ~8s
  const stop = Date.now() + 8000;
  for (let i = 0; i < items.length && Date.now() < stop; i += 16) {
    await Promise.all(items.slice(i, i + 16).map(async (it) => {
      try {
        const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/track/' + it.ref));
        const d = r.ok ? await r.json() : null;
        if (d && d.thumbnail_url) { it.thumb = d.thumbnail_url; it.ph = 0; }
      } catch { /* keep the fallback */ }
    }));
  }
  return { name: ent.name || ent.title || '', items };
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  // "Check for updates" in the dashboard (only works for the Chrome Web Store install; unpacked copies always say up to date)
  if (msg && msg.type === 'checkUpdate') {
    try { chrome.runtime.requestUpdateCheck((status, details) => send({ status: chrome.runtime.lastError ? 'error' : status, version: details && details.version })); }
    catch { send({ status: 'error' }); }
    return true;
  }
  if (msg && msg.type === 'applyUpdate') { chrome.runtime.reload(); return; }
  if (msg && msg.type === 'ytsearchList' && typeof msg.q === 'string' && msg.q.trim()) {
    searchList(msg.q.slice(0, 150)).then((data) => send({ ok: true, data })).catch(() => send({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'ytsearch' && typeof msg.q === 'string' && msg.q.trim()) {
    searchYT(msg.q.slice(0, 150), Number(msg.dur) || 0, Array.isArray(msg.skip) ? msg.skip : []).then((ref) => send({ ok: !!ref, data: ref ? { ref } : null })).catch(() => send({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'playlist' && /^[\w-]{10,64}$/.test(msg.ref || '')) {
    loadPlaylist(msg).then((data) => send({ ok: !!(data && data.items.length), data })).catch(() => send({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'spotify' && /^[A-Za-z0-9]{22}$/.test(msg.ref || '')) {
    matchSpotify(msg.ref).then((data) => send({ ok: !!data, data })).catch(() => send({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'fetch' && typeof msg.url === 'string' && ALLOWED.some((a) => msg.url.startsWith(a))) {
    fetch(msg.url).then(async (r) => send({ ok: r.ok, data: r.ok ? await r.json() : null })).catch(() => send({ ok: false }));
    return true;   // async response
  }
});

chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') openWindow();
  // after an update the page shows a small "What's new" note once
  if (d.reason === 'update' && d.previousVersion !== chrome.runtime.getManifest().version) chrome.storage.local.set({ jtUpdated: chrome.runtime.getManifest().version });
  // right-click the toolbar icon → pause on just this tab
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({ id: 'jt-pause', title: 'Pause / resume Juiced Up on this tab', contexts: ['action'] }));
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'jt-pause' && tab && tab.id != null) chrome.tabs.sendMessage(tab.id, { btc: 'pause' }, () => void chrome.runtime.lastError);
});
