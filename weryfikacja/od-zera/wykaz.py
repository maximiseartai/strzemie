"""Wykaz stali: długości i masa z mojego rachunku. Strzemię zamknięte w osi pręta z hakami 135° i trzpieniem 4φ (8.3, rys. 8.5)."""
import glob
import json
import subprocess
from math import pi

from porownaj_wspolne import Tabela

Z = []
for f in sorted(glob.glob('../../.tmp/od-zera/z[1-4].json')):
    Z += [dict(b, wykaz=True, tablice=False, slad=[]) for b in json.load(open(f)) if b['uklad'] == 'swobodna']
F = '../../.tmp/od-zera/wyk'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
T = Tabela()
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    p, W = z['projekt'], w['wykaz']
    g, c, L = p['przekroj'], p['zbrojenie']['otulina'], p['belka']['dlugosc']
    bw = g.get('b', g.get('bw'))
    masa = 0
    for q in p['zbrojenie']['prety']:
        prosty = L * 1000 + sum(s['szerokosc'] for s in p['belka']['podpory']) / 2 - 2 * c
        for r_ in [r for r in W['prety'] if p['zbrojenie']['prety'][r['indeksGrupy']]['id'] == q['id']]:
            poz = next(o for o in W['pozycje'] if o['nr'] == r_['nr'])
            fi, D = q['srednica'], (4 if q['srednica'] <= 16 else 7) * q['srednica']
            zag = sum(1 for k in ('ramieOd', 'ramieDo') if r_[k])
            moje = (r_['doX'] - r_['odX']) * 1000 + sum(abs(r_[k]) for k in ('ramieOd', 'ramieDo')) - zag * (2 * (D / 2 + fi) - pi / 2 * (D / 2 + fi / 2))
            T.wpisz('pręt, długość z ułożenia' + (' z zagięciem' if zag else ''), z['id'], poz['dlugosc'], moje)
            if not zag and L < 11.5:
                T.wpisz('pręt prosty od podpory do podpory', z['id'], poz['dlugosc'], prosty)
            masa += moje / 1000 * pi * fi * fi / 4 * 7850e-6
    st = p['zbrojenie']['strzemiona']
    if st:
        fs = st[0]['srednica']
        a, b = bw - 2 * c - fs, g['h'] - 2 * c - fs                          # w osi strzemienia
        rr = 2.5 * fs
        ls = 2 * (a + b) - 4 * (2 * rr - pi / 2 * rr) - pi / 2 * rr + 2 * (0.75 * pi * rr + max(5 * fs, 50))
        poz = [o for o in W['pozycje'] if o['rodzaj'] == 'strzemie']
        T.wpisz('strzemię, długość', z['id'], poz[0]['dlugosc'], ls, opis=f'fi {fs} {a}x{b}')
        n = sum(o['liczba'] for o in poz)
        nmin = sum((s['doX'] - s['odX']) * 1000 / s['rozstaw'] for s in st)
        T.wpisz('strzemiona, sztuki', z['id'], n, nmin, opis=f'{n} / {nmin:.1f}')
        for o in W['strzemiona']:
            for x1, x2 in zip(o['x'], o['x'][1:]):
                s = st[o['indeksStrefy']]
                if (x2 - x1) * 1000 > s['rozstaw'] + 1:
                    T.wpisz('odstęp większy niż wpisany', z['id'], (x2 - x1) * 1000, s['rozstaw'])
        masa += n * ls / 1000 * pi * fs * fs / 4 * 7850e-6
    T.wpisz('masa razem', z['id'], W['masa'], masa)
    T.wpisz('suma pozycji = masa', z['id'], sum(o['masa'] for o in W['pozycje']), W['masa'])
T.pisz(3)
