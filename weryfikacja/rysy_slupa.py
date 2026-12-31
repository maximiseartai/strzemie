"""Rysy i skrócenie słupa: 160 losowych słupów prostokątnych i okrągłych policzonych niezależnie od silnika.

Przekrój z rysą to siatka włókien: beton ściskany jest sprężysty, rozciągany nie pracuje, a pręty są sprężyste. Płaszczyznę odkształceń znajduje scipy
z trzech równań równowagi, także przy zginaniu w dwóch kierunkach. Pełzanie, skurcz, rozstaw i szerokość rys są przepisane od nowa z załącznika B, 3.1.4 i 7.3.4.

Uruchomienie w katalogu weryfikacja: `uv run rysy_slupa.py`, kilkanaście sekund. Zapisuje `odniesienie/rysy-slupa.json`. Porównuje `porownaj-rysy-slupa.ts`.
Wymiary w mm, wysokość słupa w m, siły w kN i kNm, naprężenia w MPa.
"""

from __future__ import annotations

import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import root

ZIARNO = 2912
ILE = 160
WLOKIEN = 400
ES = 200_000


def losuj(r: random.Random, nr: int) -> dict:
    kolo = nr % 3 == 0
    h, b = r.randrange(250, 651, 50), r.randrange(250, 651, 50)
    if kolo:
        b = h
    sr = r.choice([12, 16, 20, 25])
    prety = {'liczba': r.randint(6, 12), 'srednica': sr} if kolo else {'dol': r.randint(2, 4), 'gora': r.randint(2, 4), 'boki': r.randint(0, 2), 'srednica': sr}
    N = r.choice([0, 1, 1, 1, -0.15]) * r.uniform(0.02, 0.25) * h * b * 25 / 1e3
    M = r.uniform(0.02, 0.12) * h * b * min(h, b) / 1e6 * 10
    kat = 0 if nr % 2 == 0 else r.uniform(0.1, 1.4)
    znak = r.choice([1, -1])
    return {'id': f'Q{nr:03d}', 'kolo': kolo, 'h': h, 'b': b, 'prety': prety, 'otulina': r.choice([25, 30, 40]), 'strzemie': 8, 'fck': r.choice([25, 30, 40]), 'l': round(r.uniform(2.5, 6), 2), 'RH': r.choice([50, 80]), 't0': r.choice([7, 28, 60]),
            'N': round(N, 2), 'M': round(znak * M * math.cos(kat), 2), 'Mbok': round(M * math.sin(kat), 2)}


def prety(d: dict) -> np.ndarray:
    """y w górę i z ku przodowi, od środka. Dół jest po stronie ujemnych y, a dodatni moment go rozciąga."""
    p, a = d['prety'], d['otulina'] + d['strzemie'] + d['prety']['srednica'] / 2
    if d['kolo']:
        r = d['h'] / 2 - a
        return np.array([[-r * math.cos(2 * math.pi * i / p['liczba']), r * math.sin(2 * math.pi * i / p['liczba'])] for i in range(p['liczba'])])
    y, z = d['h'] / 2 - a, d['b'] / 2 - a
    boki = np.linspace(-y, y, p['boki'] + 2)[1:-1]
    return np.array([[-y, v] for v in np.linspace(-z, z, p['dol'])] + [[y, v] for v in np.linspace(-z, z, p['gora'])] + [[v, s * z] for v in boki for s in (1, -1)])


def pelzanie(fcm: float, h0: float, RH: float, t0: float) -> float:
    a1, a2 = ((35 / fcm) ** 0.7, (35 / fcm) ** 0.2) if fcm > 35 else (1, 1)
    return (1 + (1 - RH / 100) / (0.1 * h0 ** (1 / 3)) * a1) * a2 * 16.8 / math.sqrt(fcm) / (0.1 + t0**0.2)


def rysa(d: dict, phi: float) -> tuple[float, float]:
    h, b, fi = d['h'], d['b'], d['prety']['srednica']
    pr, As1 = prety(d), math.pi * fi**2 / 4
    fcm = d['fck'] + 8
    fctm, Ecm = 0.3 * d['fck'] ** (2 / 3), 22_000 * (fcm / 10) ** 0.3
    y, z = np.meshgrid((np.arange(WLOKIEN) + 0.5) / WLOKIEN * h - h / 2, (np.arange(WLOKIEN) + 0.5) / WLOKIEN * b - b / 2)
    y, z = y.ravel(), z.ravel()
    if d['kolo']:
        w = np.hypot(y, z) < h / 2
        y, z = y[w], z[w]
    dA = (math.pi * h * h / 4 if d['kolo'] else h * b) / len(y)
    Ec, cel, skala = Ecm / (1 + phi), np.array([-d['N'] * 1e3, d['M'] * 1e6, d['Mbok'] * 1e6]), np.array([1e5, 1e7, 1e7])

    def bilans(u):
        e0, ky, kz = u[0] * 1e-4, u[1] * 1e-6, u[2] * 1e-6
        sc = Ec * np.minimum(0, e0 + ky * y + kz * z) * dA
        ep = e0 + ky * pr[:, 0] + kz * pr[:, 1]
        # Ściskany pręt zajmuje miejsce betonu, który już jest w sumie po włóknach.
        ss = (ES * ep - Ec * np.minimum(0, ep)) * As1
        return (np.array([sc.sum() + ss.sum(), -(sc @ y + ss @ pr[:, 0]), sc @ z + ss @ pr[:, 1]]) - cel) / skala

    for start in ([0.1, -np.sign(d['M']) or -1, np.sign(d['Mbok'])], [-1, -np.sign(d['M']) * 3, np.sign(d['Mbok']) * 3], [3, -np.sign(d['M']) * 5, 5 * np.sign(d['Mbok'])]):
        wynik = root(bilans, start, method='hybr', options={'xtol': 1e-12})
        if np.max(np.abs(bilans(wynik.x))) < 1e-6:
            break
    else:
        raise RuntimeError(d['id'])
    e0, ky, kz = wynik.x * np.array([1e-4, 1e-6, 1e-6])
    ky, kz = (0.0 if abs(k) < 1e-13 else k for k in (ky, kz))
    eps = lambda u, v: e0 + ky * u + kz * v
    sigma = ES * float(np.max(eps(pr[:, 0], pr[:, 1])))
    if sigma <= 0:
        return sigma, 0.0

    k, glowna = math.hypot(ky, kz), max(abs(ky), abs(kz))
    R = h / 2
    skrajne = [e0 + k * R, e0 - k * R] if d['kolo'] else [eps(s * h / 2, t * b / 2) for s in (1, -1) for t in (1, -1)]
    emax, emin = max(skrajne), min(skrajne)
    osiowo = max(0, emin) / emax
    strefa = emax / k if k > 0 else math.inf
    kierunki = [(ky / k, kz / k, h, b)] if d['kolo'] else [(-1, 0, h, b), (1, 0, h, b), (0, 1, b, h), (0, -1, b, h)]
    naj = 0.0
    for c, s, wymiar, szer in kierunki:
        waga = max(osiowo, max(0, c * ky + s * kz) / (k if d['kolo'] else glowna))
        if waga == 0:
            continue
        od, wzdluz = wymiar / 2 - (c * pr[:, 0] + s * pr[:, 1]), c * pr[:, 1] - s * pr[:, 0]
        os = min(strefa, wymiar)
        ciagniete = od[od < wymiar / 2 - 1e-6]
        hc = min(2.5 * float(np.mean(ciagniete)), os / 3, wymiar / 2)
        w = od <= hc
        if not w.any():
            naj = max(naj, waga * 1.3 * os * emax)
            continue
        zajete, otulina, zasieg = np.sort(wzdluz[w]), float(od[w].min()) - fi / 2, 5 * (float(od[w].min()) - fi / 2 + fi / 2)
        gl = (np.arange(4000) + 0.5) / 4000 * hc
        szerokosc = 2 * np.sqrt(R * R - (R - gl) ** 2) if d['kolo'] else np.full_like(gl, szer)
        Ac = float(np.mean(np.minimum(szerokosc, zajete[-1] - zajete[0] + zasieg)) * hc)
        ro = w.sum() * As1 / Ac
        odstep = szer if len(zajete) == 1 else float(np.max(np.diff(zajete)))
        rozstaw = 1.3 * os if odstep > zasieg else 3.4 * otulina + 0.425 * 0.8 * (1 + osiowo) / 2 * fi / ro
        pierwsze = np.abs(od - od.min()) < 1e-4
        es = max(0.0, float(np.max(eps(pr[pierwsze, 0], pr[pierwsze, 1]))))
        naj = max(naj, waga * rozstaw * max(es - 0.4 * fctm / (ro * ES) * (1 + ES / Ecm * ro), 0.6 * es))
    return sigma, naj


def policz(d: dict) -> dict:
    h, b, fck = d['h'], d['b'], d['fck']
    A, u = (math.pi * h * h / 4, math.pi * h) if d['kolo'] else (h * b, 2 * (h + b))
    h0, As = 2 * A / u, len(prety(d)) * math.pi * d['prety']['srednica'] ** 2 / 4
    phi = pelzanie(fck + 8, h0, d['RH'], d['t0'])
    _, w = max((rysa(d, p) for p in (0, phi)), key=lambda q: q[1])
    ecd0 = 0.85 * (220 + 110 * 4) * math.exp(-0.12 * (fck + 8) / 10) * 1e-6 * 1.55 * (1 - (d['RH'] / 100) ** 3)
    ecs = float(np.interp(h0, [100, 200, 300, 500], [1, 0.85, 0.75, 0.7])) * ecd0 + 2.5 * (fck - 10) * 1e-6
    N = max(0, d['N']) * 1e3
    kn = N / A / fck
    pelza = phi * (math.exp(1.5 * (kn - 0.45)) if kn > 0.45 else 1)
    n = ES * (1 + pelza) / (22_000 * ((fck + 8) / 10) ** 0.3)
    zastepcze = A - As + n * As
    skrocenie = d['l'] * 1e3 * (n * N / ES + ecs * (A - As)) / zastepcze
    return {**d, 'wynik': {'w': w, 'sigmaPoLatach': rysa(d, phi)[0], 'skrocenie': skrocenie}}


def zaokraglij(x):
    if isinstance(x, float):
        return float(f'{x:.7g}')
    return {k: zaokraglij(v) for k, v in x.items()} if isinstance(x, dict) else x


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    with ProcessPoolExecutor(4) as pula:
        dobre = list(pula.map(policz, [losuj(r, i) for i in range(ILE)], chunksize=4))
    plik = Path(__file__).parent / 'odniesienie' / 'rysy-slupa.json'
    plik.write_text(json.dumps([zaokraglij(d) for d in dobre], ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{ILE} słupów, zarysowanych {sum(d['wynik']['w'] > 0 for d in dobre)}, okrągłych {sum(d['kolo'] for d in dobre)}")
