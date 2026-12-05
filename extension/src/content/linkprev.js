/* Juiced Up Twitch — hover a link in chat to see what it is.
 *
 * YouTube videos/shorts → thumbnail, title, channel. Twitch clips, videos and channels → thumbnail and title.
 * Spotify → cover and title. Direct image links → the image. Anything else → just the site name, so we never
 * load random websites for you. */
(function (g) {
  const BTC = g.BTC;
  const ROW = '.chat-line__message, .seventv-message, .vod-message, [data-a-target="chat-line-message"]';
  const cache = new Map();
  let pop = null, timer = 0, cur = null, enabled = true;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const json = (u, o) => fetch(u, o).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const gql = (query) => json('https://gql.twitch.tv/gql', { method: 'POST', headers: { 'Client-Id': 'kimne78kx3ncx6brgo4mv6wki5h1ko' }, body: JSON.stringify({ query }) }).then((r) => (r && r.data) || null);
  const num = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n || 0));
  const slugOk = (s) => /^[\w-]{1,100}$/.test(s);

  async function info(href) {
    let u; try { u = new URL(href); } catch { return null; }
    const host = u.hostname.replace(/^www\.|^m\./, '');
    // YouTube
    let yt = '';
    if (host === 'youtu.be') yt = u.pathname.slice(1, 12);
    else if (/(^|\.)youtube\.com$/.test(host)) yt = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/) || [])[1] || '';
    if (/^[\w-]{11}$/.test(yt)) {
      const o = await json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + yt));
      return { kind: 'YouTube', img: `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`, title: o ? o.title : 'YouTube video', sub: o ? o.author_name : '' };
    }
    // Twitch
    if (host === 'clips.twitch.tv' || (host === 'twitch.tv' && /\/clip\//.test(u.pathname))) {
      const slug = host === 'clips.twitch.tv' ? u.pathname.split('/')[1] : u.pathname.split('/clip/')[1].split('/')[0];
      if (slugOk(slug)) {
        const d = await gql(`{clip(slug:"${slug}"){title thumbnailURL viewCount durationSeconds broadcaster{displayName} game{name}}}`);
        const c = d && d.clip;
        if (c) return { kind: 'Twitch clip', img: c.thumbnailURL, title: c.title, sub: [c.broadcaster && c.broadcaster.displayName, c.game && c.game.name, num(c.viewCount) + ' views', c.durationSeconds + 's'].filter(Boolean).join(' · ') };
      }
    }
    if (host === 'twitch.tv') {
      const p = u.pathname.split('/').filter(Boolean);
      if (p[0] === 'videos' && /^\d+$/.test(p[1] || '')) {
        const d = await gql(`{video(id:"${p[1]}"){title previewThumbnailURL(width:320,height:180) viewCount lengthSeconds owner{displayName} game{name}}}`);
        const v = d && d.video;
        if (v) return { kind: 'Twitch video', img: v.previewThumbnailURL, title: v.title, sub: [v.owner && v.owner.displayName, v.game && v.game.name, num(v.viewCount) + ' views', Math.round(v.lengthSeconds / 60) + ' min'].filter(Boolean).join(' · ') };
      } else if (p.length === 1 && /^[a-z0-9_]{2,25}$/i.test(p[0])) {
        const d = await gql(`{user(login:"${p[0].toLowerCase()}"){displayName profileImageURL(width:150) description stream{title viewersCount previewImageURL(width:320,height:180) game{name}}}}`);
        const us = d && d.user;
        if (us) return us.stream
          ? { kind: '● Live', img: us.stream.previewImageURL, title: us.stream.title, sub: [us.displayName, us.stream.game && us.stream.game.name, num(us.stream.viewersCount) + ' watching'].filter(Boolean).join(' · ') }
          : { kind: 'Twitch channel', img: us.profileImageURL, square: true, title: us.displayName, sub: (us.description || 'Offline').slice(0, 120) };
      }
    }
    // Spotify
    if (host === 'open.spotify.com' && /^\/(?:intl-\w+\/)?(track|album|playlist|episode|show|artist)\//.test(u.pathname)) {
      const o = await json('https://open.spotify.com/oembed?url=' + encodeURIComponent(u.origin + u.pathname));
      if (o) return { kind: 'Spotify', img: o.thumbnail_url, square: true, title: o.title, sub: '' };
    }
    // a direct image
    if (/\.(png|jpe?g|gif|webp|avif)$/i.test(u.pathname)) return { kind: 'Image', img: u.href, full: true, title: '', sub: host };
    return { kind: 'Link', title: host, sub: u.pathname.length > 1 ? decodeURIComponent(u.pathname).slice(0, 80) : '', icon: true };
  }

  function show(a, d) {
    if (!pop) { pop = document.createElement('div'); pop.className = 'jt-lp'; document.body.append(pop); }
    pop.className = 'jt-lp' + (d.square ? ' sq' : '') + (d.full ? ' full' : '') + (d.img ? '' : ' noimg');
    pop.innerHTML = (d.img ? `<img src="${esc(d.img)}" alt="" referrerpolicy="no-referrer">` : '')
      + `<div class="jt-lpt"><small>${esc(d.kind)}</small>${d.title ? `<b>${esc(d.title)}</b>` : ''}${d.sub ? `<span>${esc(d.sub)}</span>` : ''}</div>`;
    const img = pop.querySelector('img'); if (img) img.onerror = () => img.remove();
    const r = a.getBoundingClientRect(), w = pop.offsetWidth || 300, hgt = pop.offsetHeight || 220;
    pop.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.left))) + 'px';
    pop.style.top = Math.round(r.top - hgt - 8 > 8 ? r.top - hgt - 8 : r.bottom + 8) + 'px';
    pop.style.visibility = 'visible';
  }
  function hide() { clearTimeout(timer); cur = null; if (pop) pop.style.visibility = 'hidden'; }

  document.addEventListener('mouseover', (e) => {
    const a = enabled && e.target.closest && e.target.closest('a[href^="http"]');
    if (!a || !a.closest(ROW)) return;
    if (cur === a) return;
    cur = a; clearTimeout(timer);
    timer = setTimeout(async () => {
      const href = a.href;
      if (!cache.has(href)) cache.set(href, info(href).catch(() => null));
      const d = await cache.get(href);
      if (cur === a && d) show(a, d);
    }, 250);
    a.addEventListener('mouseleave', hide, { once: true });
  }, true);
  addEventListener('scroll', hide, true);

  const load = (s) => { enabled = !s || s.enabled !== false && (!s.chat || s.chat.linkPreview !== false); if (!enabled) hide(); };
  BTC.settings.load().then(load); BTC.settings.onChange(load);
  BTC.linkPreview = { info };
})(globalThis);
