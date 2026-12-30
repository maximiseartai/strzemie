"""Belka z przegubem: zakotwienie prętów przy zerowym momencie i ruch części połączonych przegubem.

Zakotwienie liczone jest tu od nowa z tekstu normy (8.2) do (8.6), (9.2), (9.3) i rys. 8.2, 8.3, na 120 losowych belkach: wspornik, a na nim belka
oparta drugim końcem na podporze. Siła w przegubie wychodzi z równowagi samej belki. Ruch porównujemy z podwójnym wahadłem: nieruchoma część,
przegub, pręt, przegub, pręt. Równania Lagrange'a całkuje DOP853 ze SciPy z dokładnością 1e-10.

Uruchomienie: `uv run przegub.py` w katalogu weryfikacja. Zapisuje `odniesienie/przegub.json`. Porównuje `porownaj-przegub.ts`.
"""

from __future__ import annotations

import json
import math
import random
from importlib.metadata import version
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp

ZIARNO = 23
ILE = 120
G = 9.81
FYK = 500.0
# Tarcie w sworzniu z opisu modelu: względna prędkość obrotu gaśnie w tempie 1,2 na sekundę.
TARCIE = 1.2


def fbd(fck: float, dobre: bool, fi: float, gamma_c: float) -> float:
    fctk = 0.7 * (0.3 * fck ** (2 / 3))
    return 2.25 * (1.0 if dobre else 0.7) * (1.0 if fi <= 32 else (132 - fi) / 100) * fctk / gamma_c


def lbd_zagietego(sigma: float, fi: float, f: float, cd: float) -> float:
    podstawowa = fi / 4 * sigma / f
    alfa1 = 0.7 if cd > 3 * fi else 1.0
    alfa2 = min(1.0, max(0.7, 1 - 0.15 * (cd - 3 * fi) / fi))
    return max(alfa1 * alfa2 * podstawowa, 0.3 * podstawowa, 10 * fi, 100.0)


def belka(r: random.Random, nr: int) -> dict:
    a, l = round(r.uniform(0.8, 2.5), 2), round(r.uniform(3, 7), 2)
    b, h = r.choice([250, 300, 400, 500]), r.choice([350, 450, 500, 600, 800])
    fck, c, fiw, cot = r.choice([25, 30, 40]), r.choice([25, 35, 45]), r.choice([6, 8, 10]), r.choice([1.0, 1.4, 2.0, 2.4])
    gora, dol = [(r.choice([12, 16, 20, 25, 28]), r.choice([2, 3, 4])) for _ in range(2)]
    q, p, xp = round(r.uniform(5, 45), 1), round(r.uniform(0, 120), 1), round(a + r.uniform(0.2, 0.9) * l, 2)
    gamma_c = 1.4
    # Równowaga belki od przegubu do podpory. Obciążenie na wsporniku siły w przegubie nie zmienia.
    prawa = 1.35 * (q * l * l / 2 + p * (xp - a)) / l
    V = 1.35 * (q * l + p) - prawa
    konce = []
    for strona, (fi, ile), M in (
        ('gora', gora, lambda s: V * s + 1.35 * q * s * s / 2),
        ('dol', dol, lambda s: V * s - 1.35 * q * s * s / 2 - 1.35 * p * max(0.0, a + s - xp)),
    ):
        As = ile * math.pi * fi**2 / 4
        z = 0.9 * (h - c - fiw - fi / 2)
        y = c + fiw + fi / 2 if strona == 'dol' else h - c - fiw - fi / 2
        dobre = h <= 250 or (y <= 250 if h <= 600 else h - y >= 300)
        odstep = (b - 2 * (c + fiw) - ile * fi) / (ile - 1)
        cd = min(odstep / 2, c + fiw)
        f = fbd(fck, dobre, fi, gamma_c)
        ramie = h - 2 * (c + fiw) - fi
        F0 = V * max(cot / 2, 1.0)
        pelne = lbd_zagietego(FYK / 1.15, fi, f, cd)
        najgorsze = (-1.0, 0.0, 0.0, 0.0)
        # Ze skokiem 1 mm wzdłuż pręta, dopóki nie ma on pełnej długości zakotwienia.
        for mm in range(0, 1 + max(0, int(min(pelne - ramie, 1000 * (l if strona == 'dol' else a))))):
            sigma = (F0 + M(mm / 1000) * 1000 / z) * 1000 / As
            lbd = lbd_zagietego(sigma, fi, f, cd)
            wykorzystanie = max(lbd / (ramie + mm), sigma / (FYK / 1.15)) if ramie >= 5 * fi else math.inf
            if wykorzystanie > najgorsze[0]:
                najgorsze = (wykorzystanie, lbd, ramie + mm, sigma)
        konce.append({'strona': strona, 'wytezenie': najgorsze[0], 'lbd': najgorsze[1], 'jest': najgorsze[2], 'sigma': najgorsze[3], 'przyPrzegubie': F0})
    return {
        'id': f'Z{nr:03d}', 'a': a, 'l': l, 'b': b, 'h': h, 'fck': fck, 'c': c, 'fiw': fiw, 'cot': cot, 'q': q, 'P': p, 'xp': xp, 'V': V,
        'gora': {'fi': gora[0], 'ile': gora[1]}, 'dol': {'fi': dol[0], 'ile': dol[1]}, 'konce': konce,
    }


def wahadlo(r: random.Random, nr: int) -> dict:
    """Dwa pręty na przegubach, puszczone z poziomu. Kąty od poziomu, dodatnie w dół, środek masy w dowolnym miejscu pręta."""
    l1 = round(r.uniform(1, 4), 2)
    m1, m2 = round(r.uniform(300, 4000), 0), round(r.uniform(300, 4000), 0)
    s1, s2 = round(r.uniform(0.3, 0.7) * l1, 3), round(r.uniform(0.5, 1.5), 3)
    j1, j2 = round(m1 * l1**2 / 12 * r.uniform(0.8, 1.6), 1), round(m2 * (2 * s2) ** 2 / 12 * r.uniform(0.8, 1.6), 1)
    czasy = [round(0.05 * k, 2) for k in range(1, 13)]

    def prawa(_: float, y: np.ndarray) -> list[float]:
        t1, t2, w1, w2 = y
        d = t1 - t2
        macierz = np.array([[j1 + m1 * s1**2 + m2 * l1**2, m2 * l1 * s2 * math.cos(d)], [m2 * l1 * s2 * math.cos(d), j2 + m2 * s2**2]])
        k0, k1 = TARCIE * j1 * w1, TARCIE * (w2 - w1) * j1 * j2 / (j1 + j2)
        sily = np.array([
            (m1 * s1 + m2 * l1) * G * math.cos(t1) - m2 * l1 * s2 * w2**2 * math.sin(d) - k0 + k1,
            m2 * s2 * G * math.cos(t2) + m2 * l1 * s2 * w1**2 * math.sin(d) - k1,
        ])
        return [w1, w2, *np.linalg.solve(macierz, sily)]

    w = solve_ivp(prawa, (0, czasy[-1]), [0, 0, 0, 0], method='DOP853', rtol=1e-10, atol=1e-12, t_eval=czasy)
    return {'id': f'W{nr:02d}', 'l1': l1, 'm1': m1, 'm2': m2, 's1': s1, 's2': s2, 'J1': j1, 'J2': j2, 't': czasy, 'kat1': w.y[0].tolist(), 'kat2': w.y[1].tolist()}


def zaokraglij(v: object) -> object:
    if isinstance(v, float):
        return float(f'{v:.9g}') if math.isfinite(v) else None
    if isinstance(v, dict):
        return {k: zaokraglij(q) for k, q in v.items()}
    return [zaokraglij(q) for q in v] if isinstance(v, list) else v


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    dane = {'wersje': {p: version(p) for p in ('numpy', 'scipy')}, 'zakotwienie': [belka(r, i) for i in range(ILE)], 'wahadla': [wahadlo(r, i) for i in range(12)]}
    cel = Path(__file__).parent / 'odniesienie' / 'przegub.json'
    cel.write_text(json.dumps(zaokraglij(dane), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(cel, len(dane['zakotwienie']), 'belek,', len(dane['wahadla']), 'wahadeł')
