"""Odporność ogniowa z tablic 5.5 i 5.6 PN-EN 1992-1-2, przepisanych z normy. Moje R liczone przed silnikiem."""
import json
import random
import subprocess
import sys

from belki import *
from norma import *

T55 = {30: [(80, 25), (120, 20), (160, 15), (200, 15)], 60: [(120, 40), (160, 35), (200, 30), (300, 25)], 90: [(150, 55), (200, 45), (300, 40), (400, 35)],
       120: [(200, 65), (240, 60), (300, 55), (500, 50)], 180: [(240, 80), (300, 70), (400, 65), (600, 60)], 240: [(280, 90), (350, 80), (500, 75), (700, 70)]}
T56 = {30: [(80, 15), (160, 12)], 60: [(120, 25), (200, 12)], 90: [(150, 35), (250, 25)], 120: [(200, 45), (300, 35), (450, 35), (500, 30)],
       180: [(240, 60), (400, 50), (550, 50), (600, 40)], 240: [(280, 75), (500, 60), (650, 60), (700, 50)]}


def a_min(w, b):
    """5.2(12): interpolacja; None = belka za wąska."""
    if b < w[0][0]:
        return None
    for (b0, a0), (b1, a1) in zip(w, w[1:]):
        if b0 <= b <= b1:
            return a0 + (a1 - a0) * (b - b0) / (b1 - b0)
    return w[-1][1]


def t_kryt(k):
    """Krzywa 1 z rys. 5.1 (pręty walcowane): 1,0 do 350°C, 0,6 przy 500°C, 0,1 przy 700°C."""
    t = 350 + (1 - k) / .4 * 150 if k > .6 else 500 + (.6 - k) / .5 * 200
    return min(max(t, 350), 700)


def klasa(tab, b, a, a_nar, da, jedna, col):
    """da: poprawka 5.2(7), (8). Pojedynczy pręt nie bliżej niż w wierszu R 30, 5.2(17)."""
    if a < a_min(tab[30], b) :
        return 0
    R = 0
    for r_, w in tab.items():
        amin = a_min(w, b)
        amin = amin if amin is None else amin + da
        nar = amin is not None and jedna and b <= w[col][0]                  # 5.6.1(8): pręt narożny a + 10
        if amin is None or a < amin or (nar and a_nar < amin + 10):
            break
        R = r_
    return R


if __name__ == '__main__':
    seed = int(sys.argv[1])
    r = random.Random(seed)
    Z = []
    for i in range(40):
        ciag = r.random() < .4
        b, h = r.choice([120, 150, 200, 250, 300, 400, 500, 600]), r.choice([400, 500, 600, 800])
        c, fs, fi = r.choice([15, 20, 25, 30, 40, 50]), r.choice([6, 8]), r.choice([12, 16, 20, 25])
        n = max(2, min(6, int((b - 2 * c - 2 * fs) / (2.5 * fi))))
        L = 12.0 if ciag else 6.0
        pod = [podpora('A', 0), podpora('B', 6), podpora('C', 12)] if ciag else [podpora('A', 0), podpora('B', 6)]
        p = projekt(L, pod, {'ksztalt': 'prostokat', 'b': b, 'h': h}, [prety('d', 'dol', n, fi, L), prety('g', 'gora', 2 + 2 * ciag, fi, L)], [strzemie('s', 0, L, fs, 150)],
                    [liniowe('g', round(b * h * 3e-5, 1), L), liniowe('q', round(b * h * 2e-5, 1), L, 'A')], otulina=c,
                    pozar={'wymagana': r.choice([30, 60, 90, 120]), 'strony': 'trzy', 'kruszywo': 'krzemionkowe', 'stalNaZimno': None, 'wilgotnosc': 1.5, 'oslona': 0})
        a = c + fs + fi / 2
        g, q = round(b * h * 3e-5, 1) + b * h * 25e-6, round(b * h * 2e-5, 1)
        s = moj_przekroj(p)
        MR = zgiecie(s, Beton(30), 500 / 1.15)[0] / 1e6
        Mfi, MEd = (g + .5 * q) * 4.5, max(1.35 * g + 1.05 * q, 1.1475 * g + 1.5 * q) * 4.5     # ψ1 = 0,5, l = 6 m
        k = Mfi / MEd / 1.15 * MEd / MR                                      # (5.2)
        da = .1 * (500 - t_kryt(k))
        if ciag:
            da = None
        Z.append({'id': f'p{seed}-{i}', 'k': k, 'projekt': p, 'slad': ['pozar-tablica'], 'tablice': False, 'b': b, 'a': a, 'ciag': ciag, 'n': n,
                  'moje': klasa(T56 if ciag else T55, b, a, a, da or 0, True, 1 if ciag else 2)})
    F = f'../../.tmp/od-zera/poz{seed}'
    json.dump(Z, open(F + '.json', 'w'))
    subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
    zg = 0
    for k, (z, w) in enumerate(zip(Z, json.load(open(F + '.wy.json')))):
        t = w['pozar']['tablica']
        R = t.get('klasa') if t.get('stosuje') else t.get('powod')
        zg += R == z['moje']
        if k == 0 and seed == 1:
            print({q: (v if not isinstance(v, (list, dict)) else '…') for q, v in w['pozar'].items()}, '\n', str(t)[:900])
        if R != z['moje']:
            e = next((q for q in w['sprawdzenia'] if q['id'] == 'pozar-tablica'), {})
            print(z['id'], 'ciągła' if z['ciag'] else 'swobodna', 'b', z['b'], 'a', z['a'], 'n', z['n'], 'moje R', z['moje'], 'silnik', str(R)[:80], 'k', round(z['k'], 3), 'Tcr', round(t.get('temperaturaKrytyczna', 0)), 'moja', round(t_kryt(z['k'])), '|', e.get('opis', '')[:150], '| wyt', [round(q['wytezenie'], 2) for q in w['sprawdzenia'] if q['id'] == 'zginanie'])
    print(seed, zg, 'z', len(Z), 'zgodnych')
