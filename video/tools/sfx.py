"""Synthesised, quiet UI/foley SFX + a cue-list mixer.  python tools/sfx.py <cues.json> <out.wav> <seconds>
Every sound is generated (no samples), seeded, so the mix is identical each run."""
import json, sys, wave
import numpy as np

SR = 44100
rng = np.random.default_rng(7)


def env(n, a=0.004, r=None, curve=4.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    d = (n / SR) if r is None else r
    return e * np.exp(-curve * t / d)


def sine(f0, f1, dur):
    n = int(dur * SR); f = np.linspace(f0, f1, n)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def noise(dur):
    return rng.standard_normal(int(dur * SR))


def onepole(x, cut):  # simple low-pass, cut may be an array (sweeps)
    cut = np.broadcast_to(np.asarray(cut, float), x.shape)
    a = np.exp(-2 * np.pi * cut / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s; y[i] = s
    return y


def bandish(x, lo, hi):
    return onepole(x, hi) - onepole(x, lo)


# ---- sound designs (all peak ~1 before gain) ----
def step():      return sine(90, 55, .09) * env(int(.09 * SR), .002, .05)
def pop():       return sine(900, 380, .07) * env(int(.07 * SR), .001, .03)
def tick():      return sine(2400, 2000, .03) * env(int(.03 * SR), .001, .012)
def blip():      d = .12; return (sine(660, 660, d) * .6 + sine(990, 990, d) * .4) * env(int(d * SR), .002, .07)
def ding():      d = .5;  return (sine(1320, 1320, d) * .6 + sine(1980, 1980, d) * .25 + sine(2640, 2640, d) * .15) * env(int(d * SR), .002, .22)
def boing():     return sine(220, 520, .16) * env(int(.16 * SR), .003, .12)
def thud():      return sine(120, 45, .18) * env(int(.18 * SR), .002, .09)
def click():     return np.concatenate([bandish(noise(.012), 1500, 6000) * 3, np.zeros(10)]) * env(int(.012 * SR) + 10, .0005, .006)


def whoosh(d=.45, up=True):
    n = int(d * SR); t = np.linspace(0, 1, n)
    cut = (300 + 5000 * t ** 2) if up else (5300 - 5000 * t ** .5)
    shape = np.sin(np.pi * t) ** 1.5
    return bandish(noise(d), 150, 1) * 0 + onepole(noise(d), cut) * shape * 2.2


def riser(d=1.0):
    n = int(d * SR); t = np.linspace(0, 1, n)
    x = onepole(noise(d), 200 + 6000 * t ** 3) * t ** 2 * 2
    return x


def impact():
    d = .9; n = int(d * SR)
    low = sine(80, 38, d) * env(n, .002, .35)
    air = onepole(noise(d), 2500) * env(n, .001, .12) * .6
    return low + air


def slurp():
    d = .95; n = int(d * SR); t = np.arange(n) / SR
    x = bandish(noise(d), 500, 1400) * 4
    trem = .5 + .5 * np.sign(np.sin(2 * np.pi * 13 * t))
    return x * trem * np.minimum(1, t / .08) * np.minimum(1, (d - t) / .2)


def swish():    return whoosh(.3, True)
def swoosh():   return whoosh(.42, False)


SOUNDS = {k: v for k, v in globals().items() if callable(v) and k in
          'step pop tick blip ding boing thud click whoosh riser impact slurp swish swoosh'.split()}


def render(cues, seconds):
    out = np.zeros(int(seconds * SR) + SR)
    for c in cues:
        x = SOUNDS[c['s']](**c.get('args', {})) if c.get('args') else SOUNDS[c['s']]()
        x = x / (np.max(np.abs(x)) + 1e-9) * (10 ** (c.get('db', -18) / 20))
        i = int(c['t'] * SR); out[i:i + len(x)] += x[: len(out) - i]
    out = out[: int(seconds * SR)]
    pk = np.max(np.abs(out));  out = out / pk * 0.5 if pk > 0.5 else out
    return out


if __name__ == '__main__':
    cues = json.load(open(sys.argv[1])); secs = float(sys.argv[3])
    y = render(cues, secs)
    st = np.repeat((y * 32767).astype('<i2')[:, None], 2, 1)
    with wave.open(sys.argv[2], 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes())
    print('wrote', sys.argv[2], len(cues), 'cues')
