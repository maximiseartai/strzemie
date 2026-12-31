"""Strzemiona, które podnoszą żebro do góry podciągu, od nowa z tekstu normy (9.2.5, rys. 9.7, 6.2.1(9)). Bez kodu silnika.

    cd weryfikacja && uv run podwieszenie.py

200 belek swobodnie podpartych z jednym żebrem dochodzącym z boku i strzemionami zagęszczonymi obok niego. Strzemiona są liczone po sztuce na milimetr
belki, a siła poprzeczna wychodzi z równowagi. Pasek przy żebrze to część wspólna dwóch odcinków z rysunku: h/3 od jego boku i h/2 od jego osi.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np

from belki import _grupa, _liniowe, _projekt, _strefa
from oblicz import zaokraglij
from podpory import W, Z

ZIARNO = 925
ILE = 200
WYNIK = Path(__file__).parent / 'odniesienie' / 'podwieszenie.json'
FCK, GC, FYWD, COT = 30.0, 1.4, 500 / 1.15, 1.5


def belka(r: random.Random, nr: str) -> dict | None:
    b, h, L = r.choice([250, 300, 350]), r.choice([450, 550, 650, 750]), round(r.uniform(4, 8), 2)
    x, zebro, g, P = round(r.uniform(0.25, 0.75) * L, 2), r.choice([0, 150, 200, 250, 300, 400]), round(r.uniform(5, 40), 1), round(r.uniform(80, 400), 1)
    fis, geste, rzadkie, obok = r.choice([8, 10]), r.choice([60, 75, 100]), r.choice([200, 250]), round(r.uniform(0.1, 0.5), 2)
    d = h - 30 - fis - 12.5
    As, Asw = 4 * math.pi * 25**2 / 4, 2 * math.pi * fis**2 / 4
    od_boku = (x - zebro / 2000 - h / 3000, x + zebro / 2000 + h / 3000)
    od_osi = (x - h / 2000, x + h / 2000)
    pasek = max(od_boku[0], od_osi[0]), min(od_boku[1], od_osi[1])
    lp = pasek[1] - pasek[0]
    s = np.linspace(*pasek, 20001)
    s = (s[1:] + s[:-1]) / 2
    V = np.abs(g * L / 2 + P * (L - x) / L - g * s - np.where(s > x, P, 0.0))
    k = min(2.0, 1 + math.sqrt(200 / d))
    VRdc = max(0.18 / GC * k * (100 * min(0.02, As / (b * d)) * FCK) ** (1 / 3), 0.035 * k**1.5 * math.sqrt(FCK)) * b * d / 1e3
    zajete = np.where(VRdc < V, V * 1e3 / (0.9 * d * FYWD * COT), 0.0)
    if (V > VRdc).any() and not (V > VRdc).all():
        return None
    sa = Asw / np.where(np.abs(s - x) < obok, geste, rzadkie)
    potrzeba = (P * 1e3 / (lp * 1e3 * FYWD) + zajete.mean()) * 10
    podpory = [{'id': 'AB'[i], 'x': v, 'wiezy': {'pion': Z, 'wzdluz': Z if i == 0 else W, 'obrot': W}, 'blokujeSkrecanie': True, 'szerokosc': 250, 'osiadanie': 0} for i, v in enumerate((0, L))]
    sila = {'id': 'P', 'nazwa': '', 'dzialanie': 'G', 'rodzaj': 'sila', 'x': x, 'P': P, 'mimosrod': 0, 'poziom': 'dolna_polka', 'szerokoscZebra_mm': zebro}
    od, dokad = round(x - obok, 3), round(x + obok, 3)
    p = _projekt(nr, L, podpory, {'ksztalt': 'prostokat', 'b': b, 'h': h}, 'C30/37', 'B500SP', 'B500SP', [_grupa(q, q, 1, 4, 25, 0, L) for q in ('dol', 'gora')],
                 [_strefa(0, 0, od, fis, 2, rzadkie), _strefa(1, od, dokad, fis, 2, geste), _strefa(2, dokad, L, fis, 2, rzadkie)],
                 [_liniowe('g', 'G', 0, L, g, g), sila], ciezarWlasny=False, otulina=30)
    p['parametry'].update(kombinacja='6.10', gammaGsup=1, gammaGinf=1, gammaC=GC, cotTheta=COT)
    return {'id': nr, 'projekt': p, 'lp': lp * 1e3, 'potrzeba': potrzeba, 'jest': float(sa.mean()) * 10}


def main() -> None:
    r = random.Random(ZIARNO)
    belki: list[dict] = []
    while len(belki) < ILE:
        if b := belka(r, f'Z{len(belki) + 1:03d}'):
            belki.append(b)
    WYNIK.write_text(json.dumps({'ziarno': ZIARNO, 'belki': zaokraglij(belki)}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{ILE} belek, za mało strzemion w {sum(b["potrzeba"] > b["jest"] for b in belki)}')


if __name__ == '__main__':
    main()
