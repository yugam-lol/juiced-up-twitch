"""Writes tools/cues.json: every SFX cue, tied to the scene timings."""
import json, os
C = []
def q(s, t, db=-22, **a): C.append({'s': s, 't': round(t, 3), 'db': db, **({'args': a} if a else {})})
# hook 0-7
for i in range(5): q('step', 0.19 + i * 0.38, -26)
q('ding', 2.2, -24); q('boing', 2.66, -24); q('thud', 2.98, -22); q('slurp', 3.1, -24)
q('pop', 4.12, -22); q('riser', 3.6, -26, d=0.9); q('impact', 4.5, -17)
q('tick', 4.98, -26); q('tick', 5.47, -26); q('swoosh', 5.35, -26)
for t in (5.47, 5.71, 5.95): q('thud', t, -25)
q('whoosh', 6.56, -24)
# themes 7-16.45: one click per theme card, on the 2-beat grid
for k in range(1, 8): q('click', 7 + 0.078 + k * 0.9375, -21)
q('whoosh', 7 + 9.02, -24)
# features 16.45: Go Easy comes in; tab clicks on its beats (the last on "I can't hold you back")
GB = 0.7435; s = 16.45
for k in (1, 2, 3, 4, 5, 6, 8): q('click', s + 0.003 + GB * k, -20); q('swish', s + GB * k - 0.12, -31)
q('whoosh', s + 7.15, -24)
# music 24.0: open menu, start public jam, invite chat (typed), send, people join
s = 24.0; gb = lambda n: s + 0.6285 + n * GB
for n in (1, 3, 5, 6): q('click', gb(n), -20)
for i in range(12): q('tick', gb(5) + 0.03 + i * 0.056, -33)   # typing
for i in range(5): q('pop', gb(6) + 0.45 + i * 0.28, -30)
q('swish', s + 8.8, -30)
q('whoosh', s + 10.08, -24)
# dash 34.5: clicks on the Go Easy grid
s = 34.5; B0 = (34.5 - 16.45) % GB
for i in range(1, 7): q('click', s + B0 + i * GB, -22)
q('whoosh', s + 5.48, -24)
# end card 40.4
s = 40.4
q('thud', s + 0.47, -18); q('boing', s + 0.5, -27)
for i in range(3): q('tick', s + 0.62 + i * 0.18, -28)
q('ding', s + 1.3, -26)
json.dump(C, open(os.path.join(os.path.dirname(__file__), 'cues.json'), 'w'), indent=0)
print(len(C), 'cues')
