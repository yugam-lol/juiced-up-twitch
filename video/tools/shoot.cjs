/* Capture director: opens real twitch.tv, injects the Juiced Up content scripts (as the extension would), fills chat
 * with scripted lines (real 7TV emote images), runs steps, screenshots.  node tools/shoot.js <plan.json>
 * env: PPT (puppeteer-core path), CHROME (headless shell), EXT (extension dir). */
const puppeteer = require(process.env.PPT);
const fs = require('fs'), path = require('path');
const EXT = process.env.EXT;
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = path.resolve(path.dirname(process.argv[2]), plan.out || '.');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const E7 = JSON.parse(fs.readFileSync(path.join(__dirname, 'emotes.json'), 'utf8'));   // name -> 7TV id

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ['--window-size=1920,1080', '--lang=en-US', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: plan.scale || 1 });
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
  await p.evaluateOnNewDocument((d) => { try { localStorage.setItem('twilight.theme', d); } catch {} }, plan.twitchDark ? '1' : '0');
  if (plan.ext) {
    const m = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
    const cs = m.content_scripts[0];
    const js = cs.js.map((f) => `try{${fs.readFileSync(path.join(EXT, f), 'utf8')}\n}catch(e){console.log('ERR ${f}',e.message)}`).join('\n;\n');
    const css = cs.css.map((f) => fs.readFileSync(path.join(EXT, f), 'utf8')).join('\n')
      .replace(/chrome-extension:\/\/__MSG_@@extension_id__\//g, 'https://jt-ext.invalid/');
    await p.evaluateOnNewDocument((cfg, css, js) => {
      if (location.hostname.indexOf('twitch.tv') < 0) return;
      localStorage.setItem('btc2', JSON.stringify(cfg));
      window.chrome = window.chrome || {};
      window.chrome.runtime = { id: 'jtdemo', getURL: (u) => 'https://jt-ext.invalid/' + u.replace(/^\//, ''), getManifest: () => ({ version: '1.2.0' }), sendMessage: () => Promise.resolve(), onMessage: { addListener() {} }, lastError: null };
      const add = () => { const s = document.createElement('style'); s.id = 'jt-css'; s.textContent = css; (document.head || document.documentElement).appendChild(s); };
      if (document.documentElement) add(); else document.addEventListener('readystatechange', add, { once: true });
      const run = () => (0, eval)(js); if (document.body) run(); else document.addEventListener('DOMContentLoaded', run, { once: true });
    }, plan.settings || {}, css, js);
  }
  await p.goto('https://www.twitch.tv/' + plan.channel, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(14000);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) { const t = (b.textContent || '').trim(); if (/^(Accept|Start Watching)$/i.test(t)) b.click(); } });
  await sleep(2500);
  await p.addStyleTag({ content: `
    .chat-scrollable-area__message-container > *:not([data-jt-demo]) { display: none !important; }
    .video-player video, .video-player__overlay, .channel-root__player [class*="extension"], .video-player [class*="Overlay"] { opacity: 0 !important; }
    .video-player { background: ${plan.playerBg || '#0e0e10'} !important; }
    [class*="ConsentBanner"], .tw-callout, [data-a-target="chat-onboarding"], #twilight-sticky-footer-root, [data-test-selector="sticky-footer"],
    .community-highlight-stack__card, .community-highlight-stack__scroll-area--disable, [data-test-selector="channel-leaderboard-container"],
    .channel-leaderboard, [class*="leaderboard"], .chat-input-tray__open, [data-a-target="animated-emotes-tooltip"], .tw-dialog-layer, .ReactModalPortal,
    [data-test-selector="chat-slow-mode-text"], [class*="chat-input-tray"], [class*="channelLeaderboard"], article:has(.tw-callout-message), .tw-callout-message { display: none !important; }
    ${plan.css || ''}` });
  await p.evaluate(() => {
    // the "Animated Emotes can be disabled" bubble
    for (const el of document.querySelectorAll('div')) { if (/^Animated Emotes can be disabled/.test((el.textContent || '').trim()) && el.offsetHeight < 200) { let x = el; for (let i = 0; i < 4 && x.parentElement; i++) x = x.parentElement; x.style.display = 'none'; break; } }
  });
  let ok = false;
  for (let i = 0; i < 6 && !ok; i++) { ok = await p.evaluate(() => {
    const box = document.querySelector('.chat-scrollable-area__message-container');
    const rows = [...document.querySelectorAll('.chat-line__message')];
    const tpl = rows.find((r) => r.querySelector('.text-fragment') && !r.querySelector('.reply-line, img.chat-line__message--emote'));
    if (!box || !tpl) return false;
    const top = tpl.closest('.chat-scrollable-area__message-container > *') || tpl;
    window.__jt = { box, tpl: top.cloneNode(true) };
    return true;
  }); if (!ok) await sleep(2000); }
  if (!ok) { console.log("JT no template", await p.evaluate(() => [document.querySelectorAll(".chat-line__message").length, document.querySelectorAll(".chat-scrollable-area__message-container > *").length, (document.querySelector(".chat-scrollable-area__message-container")||{}).innerHTML?.slice(0,600)])); await p.screenshot({ path: path.join(OUT, 'fail.png') }); await b.close(); process.exit(2); }

  const say = (m) => p.evaluate((m, E7) => {
    const { box, tpl } = window.__jt;
    const n = tpl.cloneNode(true);
    const strip = (el) => { [...el.attributes].forEach((a) => { if (a.name.startsWith('data-btc')) el.removeAttribute(a.name); }); };
    strip(n); n.querySelectorAll('*').forEach(strip);
    n.setAttribute('data-jt-demo', '1');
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
      } else if (/^https?:\/\//.test(part)) { const a = document.createElement('a'); a.className = 'link-fragment'; a.href = part; a.target = '_blank'; a.rel = 'noopener'; a.textContent = part; body.append(a);
      } else if (part) { const s = document.createElement('span'); s.className = 'text-fragment'; s.setAttribute('data-a-target', 'chat-message-text'); s.textContent = part; body.append(s); }
    }
    box.appendChild(n);
    const sc = document.querySelector('[data-a-target="chat-scroller"] .simplebar-scroll-content') || box.closest('.simplebar-scroll-content');
    if (sc) sc.scrollTop = sc.scrollHeight;
  }, m, E7);

  for (const st of plan.steps) {
    if (st.say) { for (const m of [].concat(st.say)) { await say(m); await sleep(st.gap || 120); } }
    if (st.eval) { try { const r = await p.evaluate(st.eval); if (r !== undefined) console.log("JT eval", JSON.stringify(r).slice(0, 400000)); } catch (e) { console.log('JT eval error', e.message.slice(0, 200)); } }
    if (st.settings) await p.evaluate((patch) => BTC.settings.load().then((v) => { const deep = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] || {}; deep(a[k], b[k]); } else a[k] = b[k]; } return a; }; return BTC.settings.save(deep(v, patch)); }), st.settings);
    if (st.click) { try { await p.click(st.click); } catch (e) { console.log('JT click fail', st.click); } }
    if (st.frameClick) { const f = p.frames().find((x) => x.url().includes('jt-ext.invalid')); if (f) { try { await f.click(st.frameClick); } catch { console.log('JT frame click fail', st.frameClick); } } else console.log('JT no frame'); }
    if (st.type) await p.keyboard.type(st.type, { delay: 40 });
    if (st.frameEval) { const f = p.frames().find((x) => x.url().includes('jt-ext.invalid')); if (f) { try { const r = await f.evaluate(st.frameEval); if (r !== undefined) console.log('JT feval', JSON.stringify(r).slice(0, 2000)); } catch (e) { console.log('JT feval error', e.message.slice(0, 200)); } } else console.log('JT no frame'); }
    if (st.hover) { try { const h = await p.evaluateHandle(st.hover); await h.asElement().hover(); } catch (e) { console.log('JT hover fail', e.message.slice(0, 120)); } }
    if (st.mouse) await p.mouse.move(st.mouse[0], st.mouse[1]);
    if (st.wait) await sleep(st.wait);
    if (st.shot) {
      const opt = { path: path.join(OUT, st.shot + '.png') };
      if (st.clip) opt.clip = { x: st.clip[0], y: st.clip[1], width: st.clip[2], height: st.clip[3] };
      if (st.omitBg) opt.omitBackground = true;
      await p.screenshot(opt); console.log('JT shot', st.shot);
    }
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
