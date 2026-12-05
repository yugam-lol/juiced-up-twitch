"""Writes the live-recording plans (tools/rec-*.json)."""
import json, os
D = os.path.dirname(__file__)
C = {'kaiyo': '#ff4f8b', 'mintleaf': '#00c27a', 'pixelpat': '#4f8bff', 'lumi': '#ff5fae', 'bored_guy': '#21c7c7', 'noodle': '#ff9a1f',
     'frostbyte': '#a970ff', 'viewer_44': '#ff5a4f', 'user4410': '#7cd85a', 'sk8rdude': '#ffb84d', 'quietfox': '#64d8ff',
     'neonmoth': '#e0a0ff', 'echo_lane': '#ff7a59', 'tinyhaze': '#5ee6a8', 'anon5512': '#ff8a65', 'lurker': '#9ccc65'}
def pool(lines): return [{'u': u, 'c': C[u], 't': t} for u, t in lines]
BASE = {'kaiyo': 'kaiyo'}
CFG = {'themeId': 'twitch', 'scope': 'whole', 'perf': 'off', 'music': {'name': 'kaiyo'}, 'chat': {'mergeSpam': False}}
WIN = {'x': 400, 'y': 150, 'w': 980, 'h': 740}
HIDE_WN = "(()=>{const go=()=>{const pl=document.querySelector('.video-player')||document.querySelector('.channel-root__player'); if(!pl) return 'noplayer'; const P=pl.getBoundingClientRect(); const h=[...pl.querySelectorAll('*')].find(e=>e.childElementCount===0&&/^Watch Now$/i.test(e.textContent.trim())); if(!h) return 'none'; let x=h; while(x.parentElement&&x.parentElement!==pl){const r=x.parentElement.getBoundingClientRect(); if(r.width>=P.width*0.97&&r.height>=P.height*0.9) break; x=x.parentElement;} x.style.setProperty('display','none','important'); for(let a=x.parentElement;a&&a!==pl;a=a.parentElement){const c=getComputedStyle(a); if(c.backgroundImage==='none'&&c.backgroundColor!=='rgba(0, 0, 0, 0)') a.style.setProperty('background','transparent','important'); if(+c.opacity<1&&c.backgroundImage==='none') a.style.setProperty('opacity','1','important');} pl.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e); if(/rgba\(0, 0, 0, 0\.[1-9]/.test(c.backgroundColor)) e.style.setProperty('background','transparent','important')}); return x.className.slice(0,80)}; window.__hideWN=setInterval(go,250); return go()})()"
PRE = [{'eval': "(()=>{document.querySelector('[data-a-target=\"channel-home-tab-Chat\"]').click();return 1})()", 'wait': 4000},
       {'eval': "(()=>{let n=0; document.querySelectorAll('.video-player button[aria-label], .channel-root__player button[aria-label]').forEach(b=>{if(/close|dismiss/i.test(b.getAttribute('aria-label'))){b.click();n++}}); return n})()", 'wait': 800},
       {'eval': HIDE_WN, 'wait': 1500},
       {'eval': "(()=>{const h=[...document.querySelectorAll('p,h2,div')].find(e=>e.textContent.trim()==='Most Recent Video'); const b=h&&h.parentElement&&h.parentElement.querySelector('button'); if(b){b.click();return 1} return 0})()", 'wait': 800}]
open_dash = [
    {'eval': "(()=>{sessionStorage.setItem('btc-win', JSON.stringify(%s)); BTC.toggleSettings(); return 1})()" % json.dumps(WIN), 'wait': 4500},
    {'frameEval': "(()=>{localStorage.setItem('btc2', JSON.stringify(%s)); location.reload(); return 1})()" % json.dumps(CFG), 'wait': 3500},
]
def nav(name): return {'frameEval': "(()=>{[...document.querySelectorAll('#nav .nav-item')].find(b=>b.textContent.trim()===%s).click(); return 1})()" % json.dumps(name), 'wait': 1200}
IFR = {'eval': "(()=>{const r=document.querySelector('.btc-win iframe').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()", 'keep': 'iframe'}

# ---------- themes: click through the good ones; whole Twitch changes behind the dashboard
THEMES = [('lofi', 'Lofi Room'), ('christmas', 'Christmas'), ('interlinked', 'Interlinked'), ('stargazer', 'Stargazer'),
          ('cinema', 'Cinema'), ('mosaic', 'Mosaic'), ('fireside', 'Fireside')]
acts = []
T0, STEP = 2.0, 0.9375
for k, (tid, name) in enumerate(THEMES):
    t = T0 + k * STEP
    acts.append({'t': round(t - 0.8, 3), 'frameEval': "(()=>{const b=[...document.querySelectorAll('button.theme')].find(b=>b.querySelector('.theme-text b').textContent.trim()===%s); const sc=(e)=>{for(let p=e.parentElement;p;p=p.parentElement){const o=getComputedStyle(p).overflowY; if((o==='auto'||o==='scroll')&&p.scrollHeight>p.clientHeight+2) return p;} return document.scrollingElement;}; const c=sc(b); const cr=c===document.scrollingElement?{top:0,height:innerHeight}:c.getBoundingClientRect(); const r=b.getBoundingClientRect(); const from=c.scrollTop; const to=Math.max(0,Math.min(c.scrollHeight-c.clientHeight, from+(r.top+r.height/2)-(cr.top+cr.height/2))); const t0=performance.now(); const D=700; const st=()=>{const k=Math.min(1,(performance.now()-t0)/D); const e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2; c.scrollTop=from+(to-from)*e; if(k<1) requestAnimationFrame(st)}; st(); return [from,to]})()" % json.dumps(name)})
    acts.append({'t': round(t, 3), 'keep': 'card-%s' % tid, 'frameEval': "(()=>{const b=[...document.querySelectorAll('button.theme')].find(b=>b.querySelector('.theme-text b').textContent.trim()===%s); b.click(); const r=b.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]})()" % json.dumps(name),
                 'settings': {'themeId': tid}})
themes_chat = pool([
    ('kaiyo', 'chat looks so good now peepoHappy'), ('mintleaf', 'which theme is this'), ('pixelpat', 'the lofi one is so cozy'),
    ('frostbyte', 'the rain in the window omg'), ('lumi', 'vibePls'), ('bored_guy', 'EZ Clap'), ('viewer_44', 'switch it again'),
    ('user4410', 'stargazer next'), ('noodle', 'W'), ('sk8rdude', 'christmas lights LETS GO'), ('quietfox', 'snow in chat is crazy'),
    ('neonmoth', 'interlinked is so clean'), ('echo_lane', 'catJam'), ('tinyhaze', 'how many themes are there'), ('kaiyo', '32 of them KEKW'),
    ('anon5512', 'fireside is cozy'), ('lurker', 'peepoHappy'), ('mintleaf', 'no way this is twitch'), ('pixelpat', 'W extension'),
])
plan = {'pre': PRE, 'out': '../captures/rec/themes', 'channel': 'xqc', 'hidePlayer': False, 'settings': CFG, 'settle': 1500,
        'setup': open_dash + [nav('Themes'), IFR], 'dur': 10.5, 'actions': acts,
        'chat': {'pool': themes_chat, 'every': 0.42, 'prefill': 19}}
json.dump(plan, open(os.path.join(D, 'rec-themes.json'), 'w'), indent=1)
print('rec-themes.json', len(acts), 'actions')

# ---------- shared bits
def say(t, u, text): return {'t': round(t, 3), 'say': [{'u': u, 'c': C[u], 't': text}]}
NAMES = list(C)
FILLER = pool([
    ('kaiyo', 'that play was insane'), ('mintleaf', 'chat is moving fast today'), ('pixelpat', 'LUL'), ('frostbyte', 'no shot'),
    ('lumi', 'he is cooking'), ('bored_guy', 'first time here hi'), ('viewer_44', 'KEKW'), ('user4410', 'clip that'),
    ('noodle', 'what did i just watch'), ('sk8rdude', 'peepoHappy'), ('quietfox', 'chat behave'), ('neonmoth', 'POG'),
    ('echo_lane', 'who is winning'), ('tinyhaze', 'lmaooo'), ('anon5512', 'catJam'), ('lurker', 'hi chat'),
    ('kaiyo', 'the new layout is clean'), ('mintleaf', 'vibePls'), ('pixelpat', 'actually goated'), ('frostbyte', 'run it back'),
    ('lumi', 'chat is so readable now'), ('bored_guy', 'EZ'), ('viewer_44', 'ratJAM'), ('user4410', 'he is locked in'),
    ('noodle', 'W stream'), ('sk8rdude', 'big brain'), ('quietfox', 'what song is this'), ('neonmoth', 'catJam catJam'),
    ('echo_lane', 'no way'), ('tinyhaze', 'peepoHappy peepoHappy'), ('anon5512', 'chat speed is crazy'), ('lurker', 'POGGERS'),
    ('kaiyo', 'insane aim'), ('mintleaf', 'okay that was clean'), ('pixelpat', 'he really did that'), ('frostbyte', 'Clap'),
    ('lumi', 'best stream today'), ('bored_guy', 'hello from germany'), ('viewer_44', 'chat is cozy'), ('user4410', 'gg'),
    ('noodle', 'ratJAM ratJAM'), ('sk8rdude', 'actually so good'), ('quietfox', 'he heard us'), ('neonmoth', 'lets gooo'),
    ('echo_lane', 'vibePls vibePls'), ('tinyhaze', 'first'), ('anon5512', 'the timing lol'), ('lurker', 'W chat'),
])

# real 7TV emotes everywhere (xQc's channel set + globals)
FILLER = pool([
    ('kaiyo', 'that play was insane PogU'), ('mintleaf', 'chat is moving fast today LULW'), ('pixelpat', 'OMEGALUL'), ('frostbyte', 'no shot HUH'),
    ('lumi', 'he is cooking LETHIMCOOK'), ('bored_guy', 'first time here hi peepoHappy'), ('viewer_44', 'ICANT ICANT'), ('user4410', 'clip that HYPERS'),
    ('noodle', 'what did i just watch Aware'), ('sk8rdude', 'GIGACHAD'), ('quietfox', 'chat behave Clueless'), ('neonmoth', 'PogU PogU'),
    ('echo_lane', 'who is winning modCheck'), ('tinyhaze', 'LMFAO'), ('anon5512', 'catJam'), ('lurker', 'hi chat peepoClap'),
    ('kaiyo', 'the new layout is clean EZ'), ('mintleaf', 'vibePls'), ('pixelpat', 'actually goated GIGACHAD'), ('frostbyte', 'run it back HYPERCLAP'),
    ('lumi', 'chat is so readable now Listening'), ('bored_guy', 'EZ Clap'), ('viewer_44', 'ratJAM'), ('user4410', 'he is locked in LockIn'),
    ('noodle', 'W stream HYPERS'), ('sk8rdude', 'big brain Aware'), ('quietfox', 'what song is this Jamgie'), ('neonmoth', 'catJam catJam'),
    ('echo_lane', 'no way HUH'), ('tinyhaze', 'peepoHappy peepoHappy'), ('anon5512', 'chat speed is crazy OMEGALUL'), ('lurker', 'PogU'),
    ('kaiyo', 'insane aim HYPERS'), ('mintleaf', 'okay that was clean peepoClap'), ('pixelpat', 'he really did that ICANT'), ('frostbyte', 'Clap Clap'),
    ('lumi', 'best stream today COOKING'), ('bored_guy', 'hello from germany peepoHappy'), ('viewer_44', 'chat is cozy Chatting'), ('user4410', 'gg EZ'),
    ('noodle', 'ratJAM ratJAM'), ('sk8rdude', 'actually so good PogU'), ('quietfox', 'he heard us Aware'), ('neonmoth', 'lets gooo HYPERCLAP'),
    ('echo_lane', 'vibePls vibePls'), ('tinyhaze', 'first Sadge'), ('anon5512', 'the timing LULW'), ('lurker', 'W chat GIGACHAD'),
])
DANCE = ['catJam', 'pepeJAM', 'ratJAM', 'vibePls', 'PepePls', 'Dance', 'pepeD', 'forsenPls', 'Jamgie', 'AlienPls', 'AlienPls3', 'AlienRave',
         'EDM', 'HandsUp', 'FelixPls', 'JessePls', 'DrumTime', 'GuitarTime', 'BANGER', 'PartyParrot', 'HYPERCLAP']

# ---------- chat features: spam merges live, caps tamed, highlights, long message folds
CHAT_CFG = {'themeId': 'twitch', 'scope': 'chat', 'perf': 'off', 'chat': {'tameCaps': True, 'collapseLong': True, 'mergeSpam': True},
            'highlights': {'keywords': ['juiced up'], 'users': []}}
acts = []
for i in range(30):   # W spam from many people, accelerating
    t = 0.6 + i * 0.085 - 0.0006 * i * i
    acts.append(say(t, NAMES[i % len(NAMES)], 'W'))
for t, u, x in [(3.5, 'noodle', 'WHY IS EVERYONE SCREAMING'), (3.9, 'viewer_44', 'BRO THIS IS SO LOUD'), (4.3, 'sk8rdude', 'CHAT CALM DOWN PLEASE')]: acts.append(say(t, u, x))
for t, u, x in [(5.2, 'pixelpat', 'juiced up makes chat so clean'), (5.65, 'quietfox', 'is juiced up free?')]: acts.append(say(t, u, x))
acts.append(say(6.6, 'echo_lane', 'ok so basically what happened was he went left instead of right and then the whole team pushed in and nobody had utility left and then the bomb got planted and honestly i think we all saw that coming from a mile away but nobody said anything in chat and now here we are again'))
acts.append({'t': 7.7, 'keep': 'more', 'eval': "(()=>{const b=[...document.querySelectorAll('.btc-more, [class*=\"btc-more\"]')].pop(); if(!b) return null; const r=b.getBoundingClientRect(); b.click(); return [r.x,r.y,r.width,r.height]})()"})
acts.sort(key=lambda a: a['t'])
plan = {'pre': PRE, 'out': '../captures/rec/chat', 'channel': 'xqc', 'hidePlayer': False, 'settings': CHAT_CFG, 'settle': 1200,
        'setup': [], 'dur': 9.5, 'actions': acts, 'chat': {'pool': FILLER, 'every': 0.5, 'prefill': 30}}
json.dump(plan, open(os.path.join(D, 'rec-chat.json'), 'w'), indent=1)

# ---------- music room: progress moving, click "Up next" -> Go Easy, chat reacts, BANGER merges, volume drag
SONG1 = {"id": "t1", "src": "yt", "ref": "aaaaaaaaaaa", "kind": "v", "title": "ANOTR \u2014 Talk To You (ft. 54 Ultra)", "by": "kaiyo", "thumb": "https://jt-assets.invalid/cover-anotr.png", "dur": 214}
SONG2 = {"id": "t2", "src": "yt", "ref": "bbbbbbbbbbb", "kind": "v", "title": "Dua Lipa \u2014 Go Easy", "by": "mintleaf", "thumb": "https://jt-assets.invalid/cover-goeasy.png", "dur": 198}
SONG3 = {"id": "t3", "src": "yt", "ref": "ccccccccccc", "kind": "v", "title": "Fred again.. \u2014 Delilah (pull me out of this)", "by": "pixelpat", "dur": 254}
SONG4 = {"id": "t4", "src": "yt", "ref": "ddddddddddd", "kind": "v", "title": "Kaytranada \u2014 Be Careful", "by": "lumi", "dur": 196}
MCFG = dict(CFG, scope='chat', themeId='twitch')
enter = ("(()=>{const M=BTC.music; M.enter('JQ7KMX2P', true, {cur:%s, playing:true, pos:62, ts:Date.now(), queue:%s, open:true});"
         " M.members.set('a',{name:'mintleaf',seen:Date.now()}); M.members.set('b',{name:'pixelpat',seen:Date.now()}); M.members.set('c',{name:'lumi',seen:Date.now()});"
         " M.frameKind='yt'; M.pinfo={t:62,st:1,d:214}; M.status='live'; M.emit();"
         " window.__tick=setInterval(()=>{M.pinfo.t+=0.25; M.state.pos=M.pinfo.t; M.emit();},250); return 1})()") % (json.dumps(SONG1), json.dumps([SONG2, SONG3, SONG4]))
# flow (scene-local, Go Easy beats: 0.6285 + n*0.7435). Go Easy is already playing (it came in at 16.45).
A = 1.11
GBm = 0.7435; gb = lambda n: round(0.6285 + n * GBm, 3)
L_OPEN, L_PUB, L_INV, L_SEND = gb(1), gb(3), gb(5), gb(6)
R_ = lambda l: round(l + A, 3)
rect = "const r=b.getBoundingClientRect(); b.click(); return [r.x,r.y,r.width,r.height]"
GE_NOW = dict(SONG2, dur=192)
ENTER_PUB = ("(()=>{const M=BTC.music; M.enter('JQ7KMX2P', true, {cur:%s, playing:true, pos:158, ts:Date.now(), queue:%s, open:true}); M.pub=true;"
             " M.frameKind='yt'; M.pinfo={t:158.9,st:1,d:192}; M.status='live'; M.emit();"
             " window.__tick=setInterval(()=>{M.pinfo.t+=0.25; M.state.pos=M.pinfo.t; M.emit();},250); return 1})()") % (json.dumps(GE_NOW), json.dumps([SONG3, SONG4, SONG1]))
INVITE_TXT = 'JUICE-JQ7KMX2P 🎵 join my listening room'
TYPE = ("(()=>{const box=document.querySelector('[data-a-target=\"chat-input\"]'); if(!box) return null; const host=box.closest('.chat-input__textarea')||box.parentElement;"
        " let o=document.getElementById('jt-type'); if(!o){o=document.createElement('div'); o.id='jt-type'; host.style.position='relative'; host.appendChild(o);}"
        " o.style.cssText='position:absolute;inset:0;display:flex;align-items:center;padding:0 10px;background:var(--color-background-input,#18181b);color:#efeff1;font-size:13px;z-index:5;border-radius:6px;box-shadow:inset 0 0 0 2px #a970ff;';"
        " const t=%s; let i=0; o.textContent=''; const iv=setInterval(()=>{i+=2; o.textContent=t.slice(0,i); if(i>=t.length) clearInterval(iv)},28);"
        " const r=host.getBoundingClientRect(); const sb=document.querySelector('[data-a-target=\"chat-send-button\"]'); const q=sb?sb.getBoundingClientRect():null;"
        " return {input:[r.x,r.y,r.width,r.height], send:q?[q.x,q.y,q.width,q.height]:null}})()") % json.dumps(INVITE_TXT)
acts = [
    {'t': R_(L_OPEN), 'keep': 'open', 'eval': "(()=>{const b=document.querySelector('.jt-qbtn:not(.jt-wbtn)'); if(!b) return null; %s})()" % rect},
    {'t': R_(L_PUB) - 0.02, 'keep': 'hostpub', 'eval': "(()=>{const b=document.querySelector('.jt-qcard[data-a=\"hostpub\"]'); if(!b) return null; const r=b.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]})()"},
    {'t': R_(L_PUB), 'eval': ENTER_PUB},
    {'t': R_(L_INV) - 0.02, 'keep': 'invite', 'eval': "(()=>{const b=document.querySelector('.jt-qsec[data-a=\"invite\"]'); if(!b) return null; const r=b.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]})()"},
    {'t': R_(L_INV), 'keep': 'typed', 'eval': TYPE},
    {'t': R_(L_SEND), 'eval': "(()=>{const o=document.getElementById('jt-type'); if(o) o.remove(); return 1})()"},
    say(R_(L_SEND) + 0.03, 'kaiyo', INVITE_TXT),
]
JOIN = [('mintleaf', 'joined catJam'), ('pixelpat', 'im in vibePls'), ('lumi', 'joined ratJAM'), ('quietfox', 'joining Jamgie'), ('noodle', 'in pepeD')]
for i, (u, x) in enumerate(JOIN):
    t = R_(L_SEND) + 0.4 + i * 0.28
    acts.append(say(t, u, x))
    acts.append({'t': t + 0.05, 'eval': "(()=>{const M=BTC.music; M.members.set('j%d',{name:%s,seen:Date.now()}); M.emit(); return M.members.size})()" % (i, json.dumps(u))})
FL0 = R_(gb(8))
for i in range(40):   # the room vibes: dancing emotes, fast
    e1, e2 = DANCE[(i * 7) % len(DANCE)], DANCE[(i * 11 + 3) % len(DANCE)]
    txt = [e1, e1 + ' ' + e2, 'BANGER ' + e1, e1 + ' ' + e1 + ' ' + e1][i % 4]
    acts.append(say(FL0 + i * 0.085, NAMES[(i * 3) % len(NAMES)], txt))
acts.append({'t': R_(gb(11)), 'drag': '.jt-qvol', 'f0': 0.42, 'f1': 0.92, 'ms': 700, 'keep': 'voldrag'})
acts.sort(key=lambda a: a['t'])
plan = {'pre': PRE, 'out': '../captures/rec/music', 'channel': 'xqc', 'hidePlayer': False, 'settings': MCFG, 'settle': 1200, 'dpr': 2,
        'setup': [], 'dur': 12.1, 'actions': acts, 'chat': {'pool': FILLER, 'every': 0, 'prefill': 16}}
json.dump(plan, open(os.path.join(D, 'rec-music.json'), 'w'), indent=1)

# ---------- dashboard: click through tabs on the beat, flip real toggles (Twitch changes behind)
DWIN = {'x': 330, 'y': 120, 'w': 1180, 'h': 820}
open_dash2 = [
    {'eval': "(()=>{sessionStorage.setItem('btc-win', JSON.stringify(%s)); BTC.toggleSettings(); return 1})()" % json.dumps(DWIN), 'wait': 4500},
    {'frameEval': "(()=>{localStorage.setItem('btc2', JSON.stringify(%s)); location.reload(); return 1})()" % json.dumps(dict(CFG, themeId='twitch')), 'wait': 3500},
]
def navc(t, name):
    return {'t': round(t, 3), 'keep': 'nav-' + name, 'frameEval': "(()=>{const b=[...document.querySelectorAll('#nav .nav-item')].find(b=>b.textContent.trim()===%s); const r=b.getBoundingClientRect(); b.click(); return [r.x,r.y,r.width,r.height]})()" % json.dumps(name)}
def flip(t, title, patch, key):
    return {'t': round(t, 3), 'keep': key, 'settings': patch, 'frameEval': "(()=>{const row=[...document.querySelectorAll('.row')].find(r=>(r.querySelector('b')||{}).textContent===%s); if(!row) return null; row.scrollIntoView({block:'center'}); const c=row.querySelector('button,input,[role=switch],.sw,.switch')||row.lastElementChild; const r=c.getBoundingClientRect(); c.click(); return [r.x,r.y,r.width,r.height]})()" % json.dumps(title)}
GB = 0.7435
T1 = 1.5
acts = [navc(T1, 'Chat'), flip(T1 + GB, 'Mark mods, VIPs & the streamer', {}, 'flip-roles'), navc(T1 + 2 * GB, 'Music'), navc(T1 + 3 * GB, 'Watch together'),
        navc(T1 + 4 * GB, 'Clutter'), flip(T1 + 5 * GB, 'Hide recommended channels', {'chat': {'hideRecs': True}}, 'flip-recs'),
        flip(T1 + 6 * GB, 'Hide the chat leaderboard', {'chat': {'hideLeaderboard': True}}, 'flip-lead')]
plan = {'pre': PRE, 'out': '../captures/rec/dash', 'channel': 'xqc', 'hidePlayer': False, 'settings': dict(CFG, themeId='twitch'), 'settle': 1000,
        'setup': open_dash2 + [IFR], 'dur': 8.0, 'dpr': 2, 'actions': acts, 'chat': {'pool': FILLER, 'every': 0.45, 'prefill': 18}}
json.dump(plan, open(os.path.join(D, 'rec-dash.json'), 'w'), indent=1)
print('chat/music/dash plans written')
# themes chat: no repeated lines (repeats get merged into ×2 chips)
_p = json.load(open(os.path.join(D, 'rec-themes.json')))
_p['chat']['pool'] = themes_chat + FILLER
json.dump(_p, open(os.path.join(D, 'rec-themes.json'), 'w'), indent=1)

# ---------- features: dashboard Chat page, flip the good ones on the beat, real chat on the right reacts
FCFG = {'themeId': 'twitch', 'scope': 'chat', 'perf': 'off', 'music': {'name': 'kaiyo'},
        'chat': {'mergeSpam': False, 'tameCaps': False, 'collapseLong': False, 'zebra': False}}
FWIN = {'x': 300, 'y': 110, 'w': 1180, 'h': 860}
open_dash3 = [
    {'eval': "(()=>{sessionStorage.setItem('btc-win', JSON.stringify(%s)); BTC.toggleSettings(); return 1})()" % json.dumps(FWIN), 'wait': 4500},
    {'frameEval': "(()=>{localStorage.setItem('btc2', JSON.stringify(%s)); location.reload(); return 1})()" % json.dumps(FCFG), 'wait': 3500},
    nav('Chat'),
]
ROWQ = "[...document.querySelectorAll('.row')].find(r=>(r.querySelector('b')||{}).textContent===%s)"
def preroll(t, title):
    return {'t': round(t, 3), 'frameEval': "(()=>{const row=%s; if(!row) return null; row.scrollIntoView({block:'center',behavior:'smooth'}); return 1})()" % (ROWQ % json.dumps(title))}
def flipf(t, title, patch, key):
    return {'t': round(t, 3), 'keep': key, 'settings': patch, 'frameEval': "(()=>{const row=%s; if(!row) return null; const c=row.querySelector('button,input,[role=switch],.sw,.switch')||row.lastElementChild; const r=c.getBoundingClientRect(); const rr=row.getBoundingClientRect(); c.click(); return [r.x,r.y,r.width,r.height,rr.x,rr.y,rr.width,rr.height]})()" % (ROWQ % json.dumps(title))}
BT = 0.46875
F0 = 2.4
FL = [F0 + k * 3 * BT for k in range(4)]   # one flip every 3 beats
acts = []
for i in range(10):                     # W spam before merge is on: floods the chat
    acts.append(say(1.15 + i * 0.12, NAMES[i % len(NAMES)], 'W'))
acts += [preroll(FL[0] - 0.5, 'Merge duplicate spam'), flipf(FL[0], 'Merge duplicate spam', {'chat': {'mergeSpam': True}}, 'f-merge')]
for i in range(16):                     # ...after: every W lands in one line, the count climbs
    acts.append(say(FL[0] + 0.06 + i * 0.075, NAMES[(i + 5) % len(NAMES)], 'W'))
acts += [preroll(FL[1] - 0.5, 'Fold long messages'), flipf(FL[1], 'Fold long messages', {'chat': {'collapseLong': True}}, 'f-fold')]
acts.append(say(FL[1] + 0.12, 'echo_lane', 'ok so basically what happened was he went left instead of right and then the whole team pushed in and nobody had utility left and then the bomb got planted and honestly we all saw that coming from a mile away but nobody said a single thing in chat and now here we are again'))
for k, (u, x) in enumerate([('noodle', 'WHY IS EVERYONE SCREAMING'), ('viewer_44', 'BRO THIS IS SO LOUD'), ('sk8rdude', 'CHAT CALM DOWN PLEASE')]):
    acts.append(say(FL[1] + 0.55 + k * 0.25, u, x))
acts += [preroll(FL[2] - 0.5, 'Calm the CAPS'), flipf(FL[2], 'Calm the CAPS', {'chat': {'tameCaps': True}}, 'f-caps')]
MORE = [('Striped rows', {'chat': {'zebra': True}}), ('Compact chat', {'chat': {'compact': True}}), ('Hide “Replying to” lines', {'chat': {'hideReplyLine': True}}),
        ('Mark mods, VIPs & the streamer', {'qol': {'roleHighlight': True}}), ('Auto-claim channel points', {'qol': {'autoClaim': True}})]
for k, (title, patch) in enumerate(MORE):   # "+ tons more": rapid flips on half-beats
    acts.append(flipf(FL[3] + k * BT / 2, title, patch, 'f-more%d' % k))
acts.sort(key=lambda a: a['t'])
plan = {'pre': PRE, 'out': '../captures/rec/features', 'channel': 'xqc', 'hidePlayer': False, 'settings': FCFG, 'settle': 1000,
        'setup': open_dash3 + [IFR], 'dur': FL[3] + 2.6, 'actions': acts, 'chat': {'pool': FILLER, 'every': 0.42, 'prefill': 26}}
json.dump(plan, open(os.path.join(D, 'rec-features.json'), 'w'), indent=1)
print('features plan', FL)

# ---------- hop: popular live streams behind, dashboard tab + stream + chat all change on the beat
HOPS = [('typicalgamer', 'Chat'), ('ludwig', 'Highlights'), ('sypherpk', 'Filters'), ('clix', 'Themes'),
        ('pgl_cs2', 'Clutter'), ('nickeh30', 'Appearance'), ('loserfruit', 'Watch together'), ('esl_dota2', 'Music')]
HCFG = {'themeId': 'twitch', 'scope': 'chat', 'perf': 'off', 'music': {'name': 'kaiyo'},
        'chat': {'mergeSpam': False, 'tameCaps': True, 'collapseLong': True}, 'highlights': {'keywords': ['juiced'], 'users': []}}
HWIN = {'x': 290, 'y': 300, 'w': 960, 'h': 640}
GO = "(()=>{history.pushState({}, '', '/%s'); dispatchEvent(new PopStateEvent('popstate', {state: {}})); return location.pathname})()"
WATCH = "(()=>{let n=0; for (const b of document.querySelectorAll('button')) { const t=(b.textContent||'').trim(); if (/^(Accept|Start Watching)$/i.test(t)) {b.click(); n++} } return n})()"
SEG = 4.5
acts = []
CH_LINES = [[('kaiyo', 'W'), ('mintleaf', 'W'), ('pixelpat', 'W'), ('lumi', 'W'), ('bored_guy', 'W'), ('viewer_44', 'W')],
            [('quietfox', 'juiced up chat is so clean'), ('noodle', 'LUL')], [('sk8rdude', 'POG'), ('tinyhaze', 'clip that')],
            [('echo_lane', '@kaiyo you there?'), ('anon5512', 'KEKW')], [('lurker', 'catJam'), ('frostbyte', 'no shot')],
            [('neonmoth', 'peepoHappy'), ('user4410', 'that paint is clean')], [('kaiyo', 'W watch party'), ('mintleaf', 'vibePls')],
            [('pixelpat', 'what song is this'), ('lumi', 'catJam catJam')]]
for k, (ch, tab) in enumerate(HOPS):
    R = 1.0 + k * SEG
    if k: acts.append({'t': round(R, 3), 'eval': GO % ch})
    acts.append({'t': round(R + 1.2, 3), 'eval': WATCH})
    burst = [FILLER[(k * 7 + i) % len(FILLER)] for i in range(14)]
    acts.append({'t': round(R + 1.9, 3), 'say': burst})
    acts.append({'t': round(R + 3.0, 3), 'keep': 'tab%d' % k,
                 'frameEval': "(()=>{const b=[...document.querySelectorAll('#nav .nav-item')].find(b=>b.textContent.trim()===%s); const r=b.getBoundingClientRect(); b.click(); return [r.x,r.y,r.width,r.height]})()" % json.dumps(tab)})
    for i, (u, x) in enumerate(CH_LINES[k]):
        acts.append(say(R + 3.06 + i * (0.1 if k == 0 else 0.35), u, x))
acts.sort(key=lambda a: a['t'])
plan = {'pre': [], 'out': '../captures/rec/hop', 'channel': HOPS[0][0], 'hidePlayer': False, 'settings': HCFG, 'settle': 800,
        'setup': [{'eval': "(()=>{sessionStorage.setItem('btc-win', JSON.stringify(%s)); BTC.toggleSettings(); return 1})()" % json.dumps(HWIN), 'wait': 4500},
                  {'frameEval': "(()=>{localStorage.setItem('btc2', JSON.stringify(%s)); location.reload(); return 1})()" % json.dumps(HCFG), 'wait': 3500},
                  nav('Home'), IFR],
        'dur': 1.0 + len(HOPS) * SEG + 0.5, 'actions': acts, 'chat': {'pool': FILLER, 'every': 0.4, 'prefill': 20}}
json.dump(plan, open(os.path.join(D, 'rec-hop.json'), 'w'), indent=1)
print('hop plan', plan['dur'])
