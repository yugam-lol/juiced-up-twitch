"""Writes compositions/music.html (chat rows are generated here so the HTML stays static and editable)."""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), '..')

# 7TV sprite sheets: name -> (frames, cycle seconds, frame width @64px height)
SPR = {'catJam': (42, 4.15, 64), 'BANGER': (14, 0.84, 64), 'vibePls': (79, 3.95, 64), 'pepeJAM': (4, 0.28, 66),
       'ratJAM': (28, 0.84, 64), 'PepePls': (41, 1.64, 48), 'Clap': (2, 0.4, 58), 'PartyParrot': (10, 0.3, 64)}
STATIC = {'peepoHappy', 'EZ', 'AYAYA', 'FeelsStrongMan'}
EH = 44  # emote height px

def emote(name, idx):
    if name in SPR:
        n, cyc, w = SPR[name]; fw = round(w * EH / 64)
        return (f'<span class="mu-spr" style="width:{fw}px"><img id="mu-s{idx}" src="assets/7tv/{name}-sheet.png" alt="{name}" '
                f'data-n="{n}" data-cyc="{cyc}" data-fw="{fw}" style="width:{fw * n}px" /></span>')
    return f'<img class="mu-e" src="assets/7tv/{name}.png" alt="{name}" />'

def body(text, idx):
    out = []
    for i, w in enumerate(text.split(' ')):
        out.append(emote(w, f'{idx}-{i}') if (w in SPR or w in STATIC) else w.replace('&', '&amp;').replace('<', '&lt;'))
    return ' '.join(out)

C = {'kaiyo': '#ff4f8b', 'mintleaf': '#00c27a', 'pixelpat': '#4f8bff', 'lumi': '#ff5fae', 'bored_guy': '#21c7c7', 'noodle': '#ff9a1f',
     'frostbyte': '#a970ff', 'viewer_44': '#ff5a4f', 'user4410': '#7cd85a', 'sk8rdude': '#ffb84d', 'quietfox': '#64d8ff',
     'neonmoth': '#e0a0ff', 'echo_lane': '#ff7a59', 'tinyhaze': '#5ee6a8'}
SW = 1.83           # song switch (scene-local)
GB = 0.7435         # Go Easy beat
# (time, user, text, merge-key)   time None = already in chat when the scene opens
ROWS = [
    (None, 'kaiyo', 'music room is open JUICE-JQ7KMX2P', 'join'),
    (None, 'mintleaf', 'joining catJam', None),
    (None, 'pixelpat', 'jah EDM vibePls', None),
    (None, 'lumi', 'ANOTR goes hard ratJAM', None),
    (SW + 0.12, 'bored_guy', 'WAIT', None),
    (SW + 0.12 + GB * .5, 'noodle', 'DUA LIPA ???', None),
    (SW + 0.12 + GB * 1, 'frostbyte', 'BANGER', 'banger'),
    (SW + 0.12 + GB * 1.5, 'viewer_44', 'catJam', 'cat'),
    (SW + 0.12 + GB * 2.5, 'kaiyo', 'who queued this W', None),
    (SW + 0.12 + GB * 3.5, 'mintleaf', 'you are welcome PepePls', None),
    (SW + 0.12 + GB * 4.5, 'lumi', 'this is the jam pepeJAM', None),
    (SW + 0.12 + GB * 5.5, 'user4410', 'TURN IT UP ratJAM', None),
    (SW + 0.12 + GB * 6.5, 'quietfox', 'everyone hearing it at the same time', None),
    (SW + 0.12 + GB * 7.5, 'neonmoth', 'vibePls vibePls vibePls', None),
    (SW + 0.12 + GB * 8.5, 'echo_lane', 'go easy Clap', None),
    (SW + 0.12 + GB * 9.5, 'tinyhaze', 'PartyParrot', None),
]
# merge counters: key -> list of (time, count)
MERGES = {
    'banger': [(SW + 0.12 + GB * 1 + 0.18 * i + 0.012 * i * i, i + 2) for i in range(46)],
    'cat': [(SW + 0.12 + GB * 1.5 + 0.15 * i + 0.01 * i * i, i + 2) for i in range(61)],
}
for k in MERGES: MERGES[k] = [m for m in MERGES[k] if m[0] < 9.9]

rows_html = []
for i, (t, u, text, key) in enumerate(ROWS):
    extra = ''
    if key == 'join': extra = ' <button class="mu-join">♪ Join music room</button>'
    if key in MERGES: extra = f' <span class="mu-stack" id="mu-k-{key}">×1</span>'
    rows_html.append(f'          <div class="mu-row" id="mu-r{i}"><b style="color:{C[u]}">{u}</b>: {body(text, i)}{extra}</div>')

HTML = open(os.path.join(os.path.dirname(__file__), 'music.tpl.html'), encoding='utf-8').read()
HTML = HTML.replace('{{ROWS}}', '\n'.join(rows_html))
HTML = HTML.replace('{{ROWTIMES}}', json.dumps([t for (t, *_rest) in ROWS]))
HTML = HTML.replace('{{MERGES}}', json.dumps(MERGES))
HTML = HTML.replace('{{SW}}', str(SW)).replace('{{GB}}', str(GB))
open(os.path.join(ROOT, 'compositions', 'music.html'), 'w', encoding='utf-8').write(HTML)
print('music.html written:', len(ROWS), 'rows', {k: v[-1][1] for k, v in MERGES.items()})
