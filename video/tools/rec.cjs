/* Live recorder: real twitch.tv + Juiced Up content scripts, chat flowing, scripted actions on a clock,
 * recorded with the CDP screencast (every frame keeps its real timestamp, so the mp4 timing is exact).
 *   node tools/rec.cjs <plan.json>
 * plan: { out, channel, settings, css, setup:[steps], dur, actions:[{t, ...step}], chat:{pool:[{u,c,t}], every, prefill} }
 * Writes <out>.mp4 (30 fps CFR) and <out>.json (actual action times, element boxes) */
const puppeteer = require(process.env.PPT);
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const EXT = process.env.EXT;
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = path.resolve(path.dirname(process.argv[2]), plan.out);
const FR = OUT + '-frames'; fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const E7 = JSON.parse(fs.readFileSync(path.join(__dirname, 'emotes.json'), 'utf8'));
const W = plan.w || 1920, H = plan.h || 1080, DPR = plan.dpr || 1;

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: [`--window-size=${W},${H}`, '--lang=en-US', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: DPR });
  await p.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36');
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('https://jt-assets.invalid/')) { try { r.respond({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, '..', 'assets', u.slice(26).split('?')[0])) }); } catch { r.respond({ status: 404, body: '' }); } return; }
    if (u.startsWith('https://jt-ext.invalid/')) {
      const f = path.join(EXT, decodeURIComponent(u.slice(23).split('?')[0]));
      try { r.respond({ status: 200, contentType: ({ '.png': 'image/png', '.woff2': 'font/woff2', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' })[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); }
      catch { r.respond({ status: 404, body: '' }); }
    } else r.continue();
  });
  p.on('console', (m) => { const t = m.text(); if (/^ERR|^JT/.test(t)) console.log(t.slice(0, 200)); });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('twilight.theme', '1'); } catch {} });
  const m = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const cs = m.content_scripts[0];
  const js = cs.js.map((f) => `try{${fs.readFileSync(path.join(EXT, f), 'utf8')}\n}catch(e){console.log('ERR ${f}',e.message)}`).join('\n;\n');
  const css = cs.css.map((f) => fs.readFileSync(path.join(EXT, f), 'utf8')).join('\n').replace(/chrome-extension:\/\/__MSG_@@extension_id__\//g, 'https://jt-ext.invalid/');
  await p.evaluateOnNewDocument((cfg, css, js) => {
    if (location.hostname.indexOf('twitch.tv') < 0) return;
    localStorage.setItem('btc2', JSON.stringify(cfg));
    window.chrome = window.chrome || {};
    window.chrome.runtime = { id: 'jtdemo', getURL: (u) => 'https://jt-ext.invalid/' + u.replace(/^\//, ''), getManifest: () => ({ version: '1.2.0' }), sendMessage: () => Promise.resolve(), onMessage: { addListener() {} }, lastError: null };
    const add = () => { const s = document.createElement('style'); s.id = 'jt-css'; s.textContent = css; (document.head || document.documentElement).appendChild(s); };
    if (document.documentElement) add(); else document.addEventListener('readystatechange', add, { once: true });
    const run = () => (0, eval)(js); if (document.body) run(); else document.addEventListener('DOMContentLoaded', run, { once: true });
  }, plan.settings || {}, css, js);
  await p.goto('https://www.twitch.tv/' + plan.channel, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(14000);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) { const t = (b.textContent || '').trim(); if (/^(Accept|Start Watching)$/i.test(t)) b.click(); } });
  await sleep(2500);
  await p.addStyleTag({ content: `
    .chat-scrollable-area__message-container > *:not([data-jt-demo]) { display: none !important; }
    ${plan.hidePlayer === false ? '' : '.video-player video, .video-player__overlay, .channel-root__player [class*="extension"], .video-player [class*="Overlay"] { opacity: 0 !important; }'}
    [class*="ConsentBanner"], .tw-callout, [data-a-target="chat-onboarding"], #twilight-sticky-footer-root, [data-test-selector="sticky-footer"],
    .community-highlight-stack__card, .community-highlight-stack__scroll-area--disable, [data-test-selector="channel-leaderboard-container"],
    .channel-leaderboard, [class*="leaderboard"], .chat-input-tray__open, [data-a-target="animated-emotes-tooltip"], .tw-dialog-layer, .ReactModalPortal,
    [data-test-selector="chat-slow-mode-text"], [class*="chat-input-tray"], [class*="channelLeaderboard"], article:has(.tw-callout-message), .tw-callout-message { display: none !important; }
    ${plan.css || ''}` });
  await p.evaluate(() => {
    for (const el of document.querySelectorAll('div')) { if (/^Animated Emotes can be disabled/.test((el.textContent || '').trim()) && el.offsetHeight < 200) { let x = el; for (let i = 0; i < 4 && x.parentElement; i++) x = x.parentElement; x.style.display = 'none'; break; } }
  });
  for (const st of plan.pre || []) { try { const r = await p.evaluate(st.eval); console.log('JT pre', JSON.stringify(r).slice(0, 600)); } catch (e) { console.log('JT pre err', e.message.slice(0, 150)); } if (st.wait) await sleep(st.wait); }
  if (plan.preShot) await p.screenshot({ path: OUT + '-pre.png' });
  let ok = false;
  for (let i = 0; i < 6 && !ok; i++) { ok = await p.evaluate(() => {
    const box = document.querySelector('.chat-scrollable-area__message-container');
    const rows = [...document.querySelectorAll('.chat-line__message')];
    const top0 = (r) => r.closest('.chat-scrollable-area__message-container > *') || r;
    const tpl = rows.find((r) => r.querySelector('.text-fragment') && !r.querySelector('.reply-line, img.chat-line__message--emote') && !/Replying to/i.test(top0(r).textContent || '') && !top0(r).querySelector('[class*="reply" i]'));
    const any = rows.find((r) => r.querySelector('.text-fragment'));
    if (!box || !(tpl || any)) return false;
    let top = (tpl || any).closest('.chat-scrollable-area__message-container > *') || (tpl || any);
    if (!tpl) {   // only reply rows around: clone one and cut its "Replying to" header out
      top = top.cloneNode(true);
      [...top.querySelectorAll('[class*="reply" i]')].filter((e) => !e.querySelector('.chat-author__display-name, .text-fragment')).forEach((e) => e.isConnected && e.remove());
    }
    // our own list next to React's (React must never find foreign nodes in its container, or chat unmounts)
    const own = document.createElement('div'); own.id = 'jt-list'; own.className = box.className;
    box.after(own);
    const st = document.createElement('style'); st.textContent = '.chat-scrollable-area__message-container:not(#jt-list){display:none!important}'; document.head.append(st);
    window.__jt = { box: own, tpl: top.cloneNode(true) };
    return true;
  }); if (!ok) await sleep(2000); }
  if (!ok) { console.log('JT no template'); await p.screenshot({ path: OUT + '-fail.png' }); await b.close(); process.exit(2); }

  const say = (m) => p.evaluate((m, E7) => {
    const { tpl } = window.__jt;
    let box = document.getElementById('jt-list');
    if (!box) { const rb = document.querySelector('.chat-scrollable-area__message-container'); if (!rb) return; box = document.createElement('div'); box.id = 'jt-list'; box.className = rb.className; rb.after(box); }
    const n = tpl.cloneNode(true);
    const strip = (el) => { [...el.attributes].forEach((a) => { if (a.name.startsWith('data-btc')) el.removeAttribute(a.name); }); };
    strip(n); n.querySelectorAll('*').forEach(strip);
    n.setAttribute('data-jt-demo', '1');
    // drop "Replying to @x" headers the template may carry
    const keep = '.chat-author__display-name, [data-a-target="chat-line-message-body"], .text-fragment';
    for (let pass = 0; pass < 2; pass++) [...n.querySelectorAll('*')].filter((e) => /Replying to/i.test(e.textContent || '') && !e.querySelector(keep) && !e.matches(keep)).forEach((e) => { if (e.isConnected) e.remove(); });
    [...n.querySelectorAll('[class*="reply" i]')].filter((e) => !e.querySelector(keep)).forEach((e) => e.isConnected && e.remove());
    n.querySelectorAll('.btc-stack, .btc-more, .btc-join, .chat-badge, [data-a-target="chat-badge"], .jt-badge, .btc-badge').forEach((e) => e.remove());
    const name = n.querySelector('.chat-author__display-name');
    if (name) { name.textContent = m.u; name.style.color = m.c || ''; name.setAttribute('data-a-user', m.u.toLowerCase()); }
    const body = n.querySelector('[data-a-target="chat-line-message-body"]') || n.querySelector('.text-fragment').parentElement;
    body.innerHTML = '';
    for (const part of m.t.split(/(\s+)/)) {
      if (E7[part]) {
        const w = document.createElement('div'); w.className = 'chat-line__message--emote-button'; w.style.display = 'inline-block';
        w.innerHTML = `<span data-a-target="emote-name"><div class="chat-image__container"><img class="chat-image chat-line__message--emote" alt="${part}" src="https://cdn.7tv.app/emote/${E7[part]}/2x.webp" style="height:28px;vertical-align:middle;margin:-5px 0"></div></span>`;
        body.append(w);
      } else if (part) { const s = document.createElement('span'); s.className = 'text-fragment'; s.setAttribute('data-a-target', 'chat-message-text'); s.textContent = part; body.append(s); }
    }
    box.appendChild(n);
    while (box.children.length > 80) box.firstElementChild.remove();
    // scroll every scrollable ancestor to the bottom (Twitch's scroller class changes between builds)
    const doScroll = () => { for (let e = box.parentElement; e && e !== document.body; e = e.parentElement) { if (e.scrollHeight > e.clientHeight + 2) { const o = getComputedStyle(e).overflowY; if (o === 'auto' || o === 'scroll' || o === 'overlay' || e.classList.contains('simplebar-scroll-content')) e.scrollTop = e.scrollHeight; } } };
    doScroll(); requestAnimationFrame(doScroll); setTimeout(doScroll, 80);
  }, m, E7);
  const frame = () => p.frames().find((x) => x.url().includes('jt-ext.invalid'));
  const box = (sel, inFrame) => (inFrame ? frame() : p).evaluate((s) => { const e = typeof s === 'string' && s.startsWith('(') ? eval(s) : document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, sel);
  const log = { actions: [], boxes: {} };

  async function run(st) {
    if (st.say) { for (const mm of [].concat(st.say)) { await say(mm); if (st.gap) await sleep(st.gap); } }
    if (st.eval) { try { const r = await p.evaluate(st.eval); if (r !== undefined && st.keep) log.boxes[st.keep] = r; } catch (e) { console.log('JT eval error', e.message.slice(0, 200)); } }
    if (st.frameEval) { const f = frame(); if (f) { try { const r = await f.evaluate(st.frameEval); if (r !== undefined && st.keep) log.boxes[st.keep] = r; } catch (e) { console.log('JT feval error', e.message.slice(0, 200)); } } else console.log('JT no frame'); }
    if (st.settings) await p.evaluate((patch) => BTC.settings.load().then((v) => { const deep = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] || {}; deep(a[k], b[k]); } else a[k] = b[k]; } return a; }; return BTC.settings.save(deep(v, patch)); }), st.settings);
    if (st.drag) {   // real mouse drag across an element (range sliders): from fraction f0 to f1 over ms
      const r = await p.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }, st.drag);
      if (r) { const y = r[1] + r[3] / 2, x = (f) => r[0] + r[2] * f; await p.mouse.move(x(st.f0), y); await p.mouse.down();
        const n = Math.max(2, Math.round((st.ms || 600) / 33)); for (let i = 1; i <= n; i++) { await p.mouse.move(x(st.f0 + (st.f1 - st.f0) * i / n), y); await sleep((st.ms || 600) / n); }
        await p.mouse.up(); if (st.keep) log.boxes[st.keep] = r; }
    }
    if (st.mouse) await p.mouse.move(st.mouse[0], st.mouse[1], { steps: st.steps || 1 });
    if (st.down) await p.mouse.down(); if (st.up) await p.mouse.up();
    if (st.wait) await sleep(st.wait);
  }
  for (const st of plan.setup || []) await run(st);
  const pool = (plan.chat && plan.chat.pool) || [];
  for (let i = 0; i < ((plan.chat && plan.chat.prefill) || 0); i++) await say(pool[i % pool.length]);
  await sleep(plan.settle || 1500);

  // ---- record
  const cdp = await p.target().createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => { frames.push({ ts: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });
  await sleep(300);
  const t0 = Date.now() / 1000;
  let ci = (plan.chat && plan.chat.prefill) || 0;
  const every = (plan.chat && plan.chat.every) || 0;
  let chatOn = every > 0;
  const chatLoop = (async () => { while (chatOn) { const t = Date.now() / 1000 - t0; if (t > plan.dur) break; if (!plan.chat.until || t < plan.chat.until) await say(pool[ci++ % pool.length]); const j = every * (0.6 + ((ci * 7919) % 100) / 125); await sleep(j * 1000); } })();
  for (const a of plan.actions || []) {
    const wait = t0 + a.t - Date.now() / 1000; if (wait > 0) await sleep(wait * 1000);
    const at = Date.now() / 1000 - t0;
    await run(a);
    log.actions.push({ ...a, at: +at.toFixed(3) });
  }
  const rest = t0 + plan.dur - Date.now() / 1000; if (rest > 0) await sleep(rest * 1000);
  chatOn = false; await chatLoop;
  await cdp.send('Page.stopScreencast');
  await b.close();

  // ---- frames -> CFR mp4 (each frame held until the next one's timestamp)
  const lst = [];
  frames.forEach((f, i) => {
    const fn = path.join(FR, String(i).padStart(5, '0') + '.jpg'); fs.writeFileSync(fn, Buffer.from(f.data, 'base64'));
    const next = i + 1 < frames.length ? frames[i + 1].ts : t0 + plan.dur;
    const start = Math.max(f.ts, t0);
    if (next <= t0) return;
    if (!lst.length && f.ts > t0) lst.push(`file '${fn.replace(/\\/g, '/')}'\nduration ${(f.ts - t0).toFixed(4)}`);
    lst.push(`file '${fn.replace(/\\/g, '/')}'\nduration ${Math.max(0.001, next - start).toFixed(4)}`);
  });
  fs.writeFileSync(OUT + '-list.txt', lst.join('\n') + '\n');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', OUT + '-list.txt', '-vf', `fps=30,scale=${W * DPR}:${H * DPR}`, '-t', String(plan.dur), '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT + '.mp4']);
  const gaps = frames.slice(1).map((f, i) => f.ts - frames[i].ts);
  log.stats = { frames: frames.length, fps: +(frames.length / plan.dur).toFixed(1), maxGap: +Math.max(...gaps).toFixed(3) };
  fs.writeFileSync(OUT + '.json', JSON.stringify(log, null, 1));
  fs.rmSync(FR, { recursive: true, force: true }); fs.rmSync(OUT + '-list.txt');
  console.log('JT rec done', JSON.stringify(log.stats));
})().catch((e) => { console.error(e); process.exit(1); });
