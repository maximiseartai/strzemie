"""Temat 5: czy z podstawienia w śladzie naprawdę wychodzi podany wynik. LaTeX → wyrażenie → liczba."""
import glob
import json
import math
import re
import sys
from collections import defaultdict


def grupa(s, i):
    """Treść nawiasu klamrowego od s[i] == '{'."""
    g, j = 0, i
    while True:
        g += (s[j] == '{') - (s[j] == '}')
        j += 1
        if g == 0:
            return s[i + 1:j - 1], j


def na_wyrazenie(t):
    t = t.replace('{,}', '.').replace('\\left', '').replace('\\right', '').replace('\\,', '').replace('\\ ', ' ').replace('\\cdot', '*')
    t = re.sub(r'\\(mathrm|text)\{[^{}]*(\^\d)?[^{}]*\}', '', t)
    w, i = '', 0
    while i < len(t):
        if t.startswith('\\frac', i):
            a, j = grupa(t, t.index('{', i))
            b, i = grupa(t, t.index('{', j))
            w += f'(({na_wyrazenie(a)})/({na_wyrazenie(b)}))'
        elif t.startswith('\\sqrt', i):
            a, i = grupa(t, t.index('{', i))
            w += f'sqrt({na_wyrazenie(a)})'
        elif t.startswith('\\min', i) or t.startswith('\\max', i):
            w += t[i + 1:i + 4]
            i += 4
        elif t[i] == '^':
            if t[i + 1] == '{':
                a, i = grupa(t, i + 1)
                w += f'**({na_wyrazenie(a)})'
            else:
                w += '**' + t[i + 1]
                i += 2
        elif t[i] == ';':
            w += ','
            i += 1
        elif t[i] in '|':
            i += 1
        else:
            w += t[i]
            i += 1
    return w


ile, zle, nie = defaultdict(int), defaultdict(list), defaultdict(lambda: [0, ''])
for f in sorted(glob.glob(sys.argv[1])):
    for w in json.load(open(f)):
        for s, kroki in (w.get('slady') or {}).items():
            for k in kroki:
                klucz = (s, k['symbol'])
                if k['wynik'] is None:
                    continue
                try:
                    v = eval(na_wyrazenie(k['podstawienie']), {'__builtins__': {}}, {'sqrt': math.sqrt, 'min': min, 'max': max})
                    v = float(v)
                except Exception:
                    nie[klucz][0] += 1
                    nie[klucz][1] = k['podstawienie']
                    continue
                ile[klucz] += 1
                m = k['wynik']
                if abs(v - m) > 0.01 * max(abs(m), 1e-9) and abs(v - m) > 0.006:
                    zle[klucz].append((abs(v / m - 1) if m else 9, w['id'], k['podstawienie'], v, m))
print(sum(ile.values()), 'kroków policzonych z podstawienia,', sum(len(v) for v in zle.values()), 'różni się o ponad 1%,', sum(v[0] for v in nie.values()), 'bez rachunku liczbowego')
for k, v in sorted(zle.items(), key=lambda q: -len(q[1])):
    q = max(v)
    print(f'  {k[0]} {k[1]}: {len(v)} z {ile[k]}, np. {q[1]}: {q[2][:150]} → {q[3]:.5g}, podane {q[4]:.5g}')
print('nieczytane:', [(k, v[0], v[1][:60]) for k, v in nie.items()][:40])
