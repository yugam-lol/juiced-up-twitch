"""Builds compositions/{themes,chat,music,dash}.html from the live recordings (captures/rec/*.mp4 + *.json).
Each scene = the real recording on a 1920x1080 "screen", centred in the white world, one slow centred push-in,
a smooth cursor that lands on the exact element the recorder clicked, and a premium in/out transition
(short slide + horizontal motion blur + chromatic split). Titles are small, top-left, in the extension's fonts.
    python -I tools/build_scenes.py"""
import json, os, shutil
ROOT = os.path.join(os.path.dirname(__file__), '..')
REC = os.path.join(ROOT, 'captures', 'rec')
os.makedirs(os.path.join(ROOT, 'assets', 'rec'), exist_ok=True)

def load(n):
    shutil.copyfile(os.path.join(REC, n + '.mp4'), os.path.join(ROOT, 'assets', 'rec', n + '.mp4'))
    return json.load(open(os.path.join(REC, n + '.json')))

def center(r, off=(0, 0), fx=0.5, fy=0.5):
    return [round(off[0] + r[0] + r[2] * fx, 1), round(off[1] + r[1] + r[3] * fy, 1)]

def at(log, key):
    for a in log['actions']:
        if a.get('keep') == key: return a['at']
    raise KeyError(key)

B = 0.46875     # ANOTR beat
GB = 0.7435     # Go Easy beat
GO = 16.45      # Go Easy comes in on the cut into the features scene (video time)

CURSOR_SVG = ('<svg viewBox="0 0 32 39" width="32" height="39"><path d="M3 2 L3 31 L10.2 24.4 L15 35.6 L20.4 33.2 L15.7 22.4 L25.6 22.4 Z" '
              'fill="#0e0e10" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/></svg>')

STYLE = """
    @font-face { font-family: "Manrope"; src: url("assets/fonts/manrope.woff2") format("woff2"); font-weight: 200 800; }
    @font-face { font-family: "DM Mono"; src: url("assets/fonts/dm-mono.woff2") format("woff2"); font-weight: 400; }
    @font-face { font-family: "DM Mono"; src: url("assets/fonts/dm-mono-500.woff2") format("woff2"); font-weight: 500; }
    #root { position: absolute; inset: 0; overflow: hidden; background: #f7f7f8; font-family: "Manrope", sans-serif; }
    #P-stage { position: absolute; inset: 0; perspective: 2600px; perspective-origin: 50% 45%; }
    #P-screen { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; border-radius: 26px; overflow: hidden; background: #0e0e10;
      box-shadow: 0 50px 120px rgba(14,14,16,.24), 0 0 0 2px rgba(14,14,16,.08); }
    #P-screen video { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
    #P-cur { position: absolute; left: 0; top: 0; width: 32px; height: 39px; filter: drop-shadow(0 6px 10px rgba(0,0,0,.35)); z-index: 9; }
    .P-title { position: absolute; left: 96px; top: 34px; color: #0e0e10; font-weight: 800; font-size: 44px; letter-spacing: -0.035em; line-height: 1; opacity: 0; white-space: nowrap; }
    .P-tsub { position: absolute; left: 98px; top: 88px; color: #6b6b76; font-family: "DM Mono", monospace; font-weight: 400; font-size: 21px; letter-spacing: -0.01em; opacity: 0; white-space: nowrap; }
"""

def page(pid, vid, dur, media_start, body_extra, script, extra_css='', screen_extra='', videos=None):
    st = STYLE.replace('P-', pid + '-') + extra_css
    vids = videos or f'      <video id="{pid}-v" class="clip" src="assets/rec/{vid}.mp4" data-start="0" data-duration="{dur}" data-media-start="{media_start:.3f}" muted playsinline></video>'
    return f"""<template>
  <style>{st}
  </style>
  <div id="root" data-composition-id="{vid}" data-width="1920" data-height="1080" data-layout-allow-overlap data-layout-allow-overflow>
    <svg width="0" height="0" style="position:absolute">
      <filter id="{pid}-fx" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feGaussianBlur id="{pid}-mb" in="SourceGraphic" stdDeviation="0 0" result="m" />
        <feOffset id="{pid}-or" in="m" dx="0" result="o1" /><feColorMatrix in="o1" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
        <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
        <feOffset id="{pid}-ob" in="m" dx="0" result="o2" /><feColorMatrix in="o2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
        <feBlend in="r" in2="g" mode="screen" result="rg" /><feBlend in="rg" in2="b" mode="screen" />
      </filter>
    </svg>
    <div id="{pid}-stage"><div id="{pid}-screen">
{vids}
{screen_extra}
      <div id="{pid}-cur">{CURSOR_SVG}</div>
    </div></div>
{body_extra}
  </div>
  <script>
    (function () {{
      const tl = gsap.timeline({{ paused: true }});
      const P = "#{pid}";
      // ---- camera: always centred. zoom z around the screen centre, screen centre sits at (960, fy)
      const cam = {{ z: 0.8, fy: 590, cx: 960, cy: 540, rx: 0, ry: 0 }};   // screen point (cx, cy) sits at frame point (960, fy)
      const place = () => gsap.set(P + "-screen", {{ transformOrigin: cam.cx + "px " + cam.cy + "px", x: 960 - cam.cx, y: cam.fy - cam.cy, scale: cam.z, rotationX: cam.rx, rotationY: cam.ry }});
      const camTo = (t, d, v, ease) => tl.to(cam, {{ ...v, duration: d, ease: ease || "sine.inOut", onUpdate: place }}, t);
      const camSet = (v) => tl.fromTo(cam, {{ ...v }}, {{ ...v, duration: 0.001, onUpdate: place, immediateRender: true }}, 0);
      // ---- cursor (screen coordinates), smooth glides, soft press
      const cur = {{ x: -200, y: 900, s: 1 }};
      const cplace = () => gsap.set(P + "-cur", {{ x: cur.x - 3, y: cur.y - 2, scale: cur.s * Math.pow(1 / cam.z, 0.5), transformOrigin: "3px 2px" }});
      tl.fromTo(cur, {{ x: -200, y: 900, s: 1 }}, {{ x: -200, y: 900, s: 1, duration: 0.001, onUpdate: cplace, immediateRender: true }}, 0);
      tl.fromTo({{ k: 0 }}, {{ k: 0 }}, {{ k: 1, duration: {dur}, ease: "none", onUpdate: cplace }}, 0);
      const curTo = (t, d, x, y, ease) => tl.to(cur, {{ x, y, duration: d, ease: ease || "power2.inOut", onUpdate: cplace }}, t);
      const click = (t) => {{
        tl.to(cur, {{ s: 0.86, duration: 0.08, ease: "power1.in", onUpdate: cplace }}, t - 0.08);
        tl.to(cur, {{ s: 1, duration: 0.22, ease: "power2.out", onUpdate: cplace }}, t);
      }};
      // ---- transitions: short slide + horizontal motion blur + chromatic split, through the white world
      const FX = "url(#{pid}-fx)";
      const fxOn = (t) => tl.set(P + "-stage", {{ filter: FX }}, t);
      const fxOff = (t) => tl.set(P + "-stage", {{ filter: "none" }}, t);
      tl.set(P + "-stage", {{ filter: "none" }}, 0);
      const transIn = () => {{
        fxOn(0);
        tl.fromTo(P + "-stage", {{ x: 340, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.55, ease: "expo.out" }}, 0);
        tl.fromTo(P + "-mb", {{ attr: {{ stdDeviation: "38 0" }} }}, {{ attr: {{ stdDeviation: "0 0" }}, duration: 0.45, ease: "expo.out" }}, 0);
        tl.fromTo(P + "-or", {{ attr: {{ dx: 16 }} }}, {{ attr: {{ dx: 0 }}, duration: 0.5, ease: "expo.out" }}, 0);
        tl.fromTo(P + "-ob", {{ attr: {{ dx: -16 }} }}, {{ attr: {{ dx: 0 }}, duration: 0.5, ease: "expo.out" }}, 0);
        fxOff(0.52);
      }};
      const transOut = (t) => {{
        fxOn(t);
        tl.to(P + "-stage", {{ x: -340, opacity: 0, duration: 0.4, ease: "power3.in" }}, t);
        tl.to(P + "-mb", {{ attr: {{ stdDeviation: "38 0" }}, duration: 0.4, ease: "power3.in" }}, t);
        tl.to(P + "-or", {{ attr: {{ dx: 16 }}, duration: 0.4, ease: "power3.in" }}, t);
        tl.to(P + "-ob", {{ attr: {{ dx: -16 }}, duration: 0.4, ease: "power3.in" }}, t);
      }};
      const title = (sel, t, out) => {{
        tl.fromTo(sel, {{ opacity: 0, y: 14 }}, {{ opacity: 1, y: 0, duration: 0.5, ease: "expo.out", immediateRender: false }}, t);
        tl.set(sel, {{ opacity: 0 }}, 0);
        if (out) tl.to(sel, {{ opacity: 0, x: -24, duration: 0.3, ease: "power2.in" }}, out);
      }};
{script}
      window.__timelines["{vid}"] = tl;
    }})();
  </script>
</template>
"""

def write(name, html): open(os.path.join(ROOT, 'compositions', name + '.html'), 'w', encoding='utf-8').write(html)

# =====================================================================  THEMES (9.45 s, video 7.0)
L = load('themes')
IF = L['boxes']['iframe'][:2]
TH = ['lofi', 'christmas', 'interlinked', 'stargazer', 'cinema', 'mosaic', 'fireside']
FIRST = 0.078
clicks = [(FIRST + (k + 1) * 2 * B, at(L, 'card-' + tid), center(L['boxes']['card-' + tid], IF, 0.28, 0.5)) for k, tid in enumerate(TH)]
off = sum(a - lt for lt, a, _ in clicks) / len(clicks)
DUR = 9.45
s = ["      camSet({ z: 0.8, fy: 590, rx: 7, ry: -12 });", "      transIn();", "      camTo(0.2, 8.9, { z: 0.88, rx: 2, ry: -3 }, 'sine.inOut');",
     "      title('#th-t1', 0.3);", "      title('#th-t2', 0.42);"]
c0 = clicks[0][2]
s.append(f"      curTo(0, 0.001, {c0[0] + 300}, {c0[1] + 380});")
for k, (lt, _a, (x, y)) in enumerate(clicks):
    s.append(f"      curTo({lt - 0.62:.3f}, 0.55, {x}, {y});")
    s.append(f"      click({lt:.3f});")
    if k:   # the little pop-in when the theme lands (only here)
        s.append(f"      tl.to(P + '-stage', {{ scale: 1.014, duration: 0.07, ease: 'power2.out' }}, {lt:.3f}); tl.to(P + '-stage', {{ scale: 1, duration: 0.34, ease: 'power2.inOut' }}, {lt + 0.07:.3f});")
s.append(f"      curTo({clicks[6][0] + 0.35:.3f}, 0.8, {c0[0] + 420}, 1250, 'power2.in');")
s.append("      transOut(9.02);")
body = """    <div class="th-title" id="th-t1">32+ themes</div>
    <div class="th-tsub" id="th-t2">Chat only, or all of Twitch.</div>
"""
write('themes', page('th', 'themes', DUR, off, body, '\n'.join(s)))
print('themes  offset %.3f' % off)

# =====================================================================  FEATURES (7.55 s, video 16.45)
# popular live streams; every 2 beats the cursor clicks the next dashboard tab, stream + chat change with it.
# depth of field: the page is softly out of focus, the dashboard and the chat stay sharp.
L = load('hop')
DUR = 7.55; C0 = 0.003
IF = L['boxes']['iframe'][:2]
N = 8
cuts = [C0 + GB * k for k in (0, 1, 2, 3, 4, 5, 6, 8)] + [DUR]
WX, WY, WW, WH = 290, 300, 960, 640
vb, vs = [], []
for k in range(N):
    ms = at(L, 'tab%d' % k) - 0.03
    a = f'class="clip" src="assets/rec/hop.mp4" data-start="{cuts[k]:.3f}" data-duration="{cuts[k+1]-cuts[k]:.3f}" data-media-start="{ms:.3f}" muted playsinline'
    vb.append(f'      <video id="ch-v{k}" {a}></video>')
    vs.append(f'        <video id="ch-s{k}" {a}></video>')
videos = '\n'.join(vb)
sharp = '      <div id="ch-sharp">\n' + '\n'.join(vs) + '\n      </div>'
css = f"""
    #ch-screen > video {{ filter: blur(2.6px); }}
    #ch-sharp {{ position: absolute; inset: 0; clip-path: path('M{WX} {WY + 14} Q{WX} {WY} {WX + 14} {WY} L{WX + WW - 14} {WY} Q{WX + WW} {WY} {WX + WW} {WY + 14} L{WX + WW} {WY + WH - 14} Q{WX + WW} {WY + WH} {WX + WW - 14} {WY + WH} L{WX + 14} {WY + WH} Q{WX} {WY + WH} {WX} {WY + WH - 14} Z M1580 50 L1920 50 L1920 1080 L1580 1080 Z'); }}
"""
tabs = [center(L['boxes']['tab%d' % k], IF, 0.3) for k in range(N)]
s = ["      camSet({ z: 0.84, fy: 560, rx: 6, ry: 11 });", "      transIn();", f"      camTo(0.2, {DUR - 0.6:.2f}, {{ z: 0.94, rx: 2, ry: 3 }}, 'sine.inOut');"]
s.append(f"      curTo(0.001, 0.01, {tabs[0][0] + 240}, {tabs[0][1] + 260});")
s.append(f"      curTo(0.05, 0.5, {tabs[0][0]}, {tabs[0][1]}, 'power2.out');")
for k in range(1, N):
    x, y = tabs[k]
    s.append(f"      curTo({cuts[k] - 0.5:.3f}, 0.45, {x}, {y});")
    s.append(f"      click({cuts[k]:.3f});")
s.append("      transOut(7.15);")
write('chat', page('ch', 'chat', DUR, 0, '', '\n'.join(s), extra_css=css, screen_extra=sharp, videos=videos))
print('features cuts', [round(c, 3) for c in cuts])

# =====================================================================  MUSIC (10.5 s, video 24.0)
L = load('music')
DUR = 10.5
gb = lambda n: 0.6285 + n * GB          # Go Easy beats, scene-local
L_OPEN, L_PUB, L_INV, L_SEND = gb(1), gb(3), gb(5), gb(6)
off = at(L, 'open') - L_OPEN
pt = lambda r, fx=0.5: center(r, (0, 0), fx, 0.5)
p_open, p_pub, p_inv = pt(L['boxes']['open']), pt(L['boxes']['hostpub'], 0.4), pt(L['boxes']['invite'], 0.4)
p_send = pt(L['boxes']['typed']['send'])
vd = L['boxes']['voldrag']; t_vd = at(L, 'voldrag') - off
vx0, vx1, vy = vd[0] + vd[2] * 0.42, vd[0] + vd[2] * 0.92, vd[1] + vd[3] / 2
Z = 1.75; CX = round(1920 - 960 / Z); UP = round(540 / Z) - 10; DN = round(1080 - 540 / Z)
s = ["      camSet({ z: 0.8, fy: 598, cx: 960, cy: 540, rx: 6, ry: -10 });", "      transIn();",
     "      title('#mu-t1', 0.2, %.3f);" % (L_OPEN - 0.55), "      title('#mu-t2', 0.3, %.3f);" % (L_OPEN - 0.55),
     f"      camTo({L_OPEN - 0.55:.3f}, 0.75, {{ z: {Z}, cx: {CX}, cy: {UP}, fy: 540, rx: 7, ry: -12 }}, 'power2.inOut');",
     f"      camTo({L_INV + 0.1:.3f}, 0.6, {{ cy: {DN}, rx: -5, ry: -8 }}, 'power2.inOut');",
     f"      camTo({t_vd - 0.95:.3f}, 0.65, {{ cy: {UP}, rx: 7, ry: -10 }}, 'power2.inOut');",
     "      camTo(9.2, 0.75, { z: 0.88, cx: 960, cy: 540, fy: 560, rx: 3, ry: -5 }, 'power2.inOut');"]
s.append(f"      curTo(0.001, 0.01, {p_open[0] - 420}, {p_open[1] + 520});")
for t, (x, y) in [(L_OPEN, p_open), (L_PUB, p_pub), (L_INV, p_inv), (L_SEND, p_send)]:
    s.append(f"      curTo({t - 0.6:.3f}, 0.52, {x}, {y});")
    s.append(f"      click({t:.3f});")
s.append(f"      curTo({L_SEND + 0.4:.3f}, 0.8, {p_send[0] - 140}, {p_send[1] - 90}, 'sine.inOut');")
s.append(f"      curTo({t_vd - 0.75:.3f}, 0.65, {vx0}, {vy});")
s.append(f"      tl.to(cur, {{ s: 0.86, duration: 0.08, onUpdate: cplace }}, {t_vd - 0.06:.3f});")
s.append(f"      curTo({t_vd:.3f}, 0.7, {vx1}, {vy}, 'power2.inOut');")
s.append(f"      tl.to(cur, {{ s: 1, duration: 0.22, ease: 'power2.out', onUpdate: cplace }}, {t_vd + 0.72:.3f});")
s.append(f"      curTo({t_vd + 0.85:.3f}, 0.7, {vx1 - 60}, {vy + 260}, 'sine.inOut');")
s.append("      transOut(10.08);")
body = """    <div class="mu-title" id="mu-t1">Listen together</div>
    <div class="mu-tsub" id="mu-t2">One room. Everyone in chat hears the same second.</div>
"""
write('music', page('mu', 'music', DUR, off, body, '\n'.join(s)))
print('music   offset %.3f  vol drag at %.2f' % (off, t_vd))

# =====================================================================  DASH (5.9 s, video 34.5)
L = load('dash')
DUR = 5.9
B0 = (34.5 - GO) % GB   # Go Easy beat phase in the dash scene
IF = L['boxes']['iframe'][:2]
seq = ['nav-Chat', 'flip-roles', 'nav-Music', 'nav-Watch together', 'nav-Clutter', 'flip-recs', 'flip-lead']
off = at(L, 'nav-Chat') - (B0 + 1 * GB)
pts = [(at(L, key) - off, center(L['boxes'][key], IF, 0.3 if key.startswith('nav') else 0.5, 0.5)) for key in seq if L['boxes'].get(key)]
Zd = 1.6
clampx = lambda x: max(960 / Zd, min(1920 - 960 / Zd, x)); clampy = lambda y: max(540 / Zd, min(1080 - 540 / Zd, y))
s = ["      camSet({ z: 0.8, fy: 590, cx: 960, cy: 540, rx: 6, ry: 10 });", "      transIn();", "      title('#da-t1', %.3f, 5.25);" % (pts[5][0] - 0.2)]
for i, (t, (x, y)) in enumerate(pts[:5]):   # follow each click, close
    s.append(f"      camTo({t - 0.7:.3f}, 0.6, {{ z: {Zd}, cx: {clampx(x + 330):.0f}, cy: {clampy(y):.0f}, fy: 540, rx: {7 - 2 * i}, ry: {12 - 5 * i} }}, 'power2.inOut');")
s.append(f"      camTo({pts[5][0] - 0.75:.3f}, 0.7, {{ z: 0.88, cx: 960, cy: 540, fy: 560, rx: 3, ry: -4 }}, 'power2.inOut');")
p0 = pts[0][1]
s.append(f"      curTo(0.001, 0.01, {p0[0] + 420}, {p0[1] + 360});")
for t, (x, y) in pts:
    if t > 5.45: break
    s.append(f"      curTo({t - 0.55:.3f}, 0.48, {x}, {y});")
    s.append(f"      click({t:.3f});")
s.append("      transOut(5.48);")
body = """    <div class="da-title" id="da-t1">Everything in one dashboard</div>
"""
write('dash', page('da', 'dash', DUR, off, body, '\n'.join(s)))
print('dash    offset %.3f  B0 %.3f  clicks %d' % (off, B0, len(pts)))
