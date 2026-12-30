"""Rdzeń przekroju, charakterystyki, naprężenia od siły na mimośrodzie i względna wysokość strefy ściskanej: 280 losowych przekrojów.

Niezależnie od silnika: kształty są złożone z wymiarów jeszcze raz (shapely), charakterystyki liczy sectionproperties na siatce trójkątów,
a rdzeń powstaje bez biegunowości i bez otoczki wypukłej. Naprężenie w narożu V od siły jednostkowej w punkcie P jest liniowe względem P,
więc warunek „V nie jest rozciągane” to półpłaszczyzna. Rdzeń jest ich częścią wspólną (scipy.spatial.HalfspaceIntersection).
Strefę ściskaną wyznacza wycinanie kształtu poziomą prostą i równanie sił, 3.1.7(3).

Uruchomienie w katalogu weryfikacja: `uv run rdzen.py`, kilka sekund. Zapisuje `odniesienie/rdzen.json`. Porównuje `porownaj-rdzen.ts`.
Wymiary w mm, y od spodu w górę, z od osi środnika, ściskanie ujemne.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np
from scipy.optimize import brentq
from scipy.spatial import HalfspaceIntersection
from sectionproperties.analysis import Section
from sectionproperties.pre import Geometry
from shapely import Polygon, box, unary_union

ZIARNO = 20
NA_KSZTALT = 40
KSZTALTY = ('prostokat', 'teowy', 'teowyOdwrocony', 'dwuteowy', 'skrzynkowy', 'katowy', 'trapezowy')
ES = 200_000.0
FCD, FYD = 30 / 1.4, 500 / 1.15
LAMBDA, EPS_CU3 = 0.8, 0.0035


def losuj(r: random.Random, ksztalt: str) -> tuple[dict, Polygon]:
    """Przekrój w zapisie projektu i ten sam kształt z shapely, w osiach (z, y)."""
    bw, h = r.randint(120, 500), r.randint(300, 1400)
    hf, bf = r.randint(60, int(0.4 * h)), bw + r.randint(40, 1500)
    if ksztalt == 'prostokat':
        return {'ksztalt': ksztalt, 'b': bw, 'h': h}, box(-bw / 2, 0, bw / 2, h)
    if ksztalt in ('teowy', 'teowyOdwrocony'):
        gora = ksztalt == 'teowy'
        polka = box(-bf / 2, h - hf, bf / 2, h) if gora else box(-bf / 2, 0, bf / 2, hf)
        return {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora' if gora else 'dol'}, unary_union([box(-bw / 2, 0, bw / 2, h), polka])
    if ksztalt == 'katowy':
        gora, prawa = r.random() < 0.5, r.random() < 0.5
        z0, z1 = (-bw / 2, bf - bw / 2) if prawa else (bw / 2 - bf, bw / 2)
        polka = box(z0, h - hf, z1, h) if gora else box(z0, 0, z1, hf)
        opis = {'ksztalt': ksztalt, 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora' if gora else 'dol', 'strona': 'prawa' if prawa else 'lewa', 'usztywniony': False}
        return opis, unary_union([box(-bw / 2, 0, bw / 2, h), polka])
    if ksztalt == 'trapezowy':
        bg = r.randint(120, 700)
        return {'ksztalt': ksztalt, 'bg': bg, 'bd': bw, 'h': h}, Polygon([(-bw / 2, 0), (bw / 2, 0), (bg / 2, h), (-bg / 2, h)])
    if ksztalt == 'dwuteowy':
        bg, bd = bw + r.randint(0, 900), bw + r.randint(0, 600)
        hg, hd = round(0.15 * h), round(0.12 * h)
        sg, sd = r.choice([0, round(0.1 * h)]), r.choice([0, round(0.08 * h)])
        punkty = [(bd / 2, 0), (bd / 2, hd), (bw / 2, hd + sd), (bw / 2, h - hg - sg), (bg / 2, h - hg), (bg / 2, h)]
        return ({'ksztalt': ksztalt, 'h': h, 'bw': bw, 'bg': bg, 'hg': hg, 'bd': bd, 'hd': hd, 'skosG': sg, 'skosD': sd},
                Polygon([*punkty, *[(-z, y) for z, y in reversed(punkty)]]).buffer(0))
    b, tw = bw + 400, r.randint(80, 180)
    tg, td, wspornik = round(0.14 * h), round(0.12 * h), r.choice([0, r.randint(50, 600)])
    pelny = unary_union([box(-b / 2, 0, b / 2, h), box(-b / 2 - wspornik, h - tg, b / 2 + wspornik, h)])
    return ({'ksztalt': ksztalt, 'b': b, 'h': h, 'tw': tw, 'tg': tg, 'td': td, 'wspornik': wspornik},
            pelny.difference(box(-b / 2 + tw, td, b / 2 - tw, h - tg)))


def calki(ksztalt: Polygon) -> tuple[np.ndarray, dict]:
    """Macierz [1, y, z]·[1, y, z]ᵀ po przekroju i charakterystyki z sectionproperties."""
    geometria = Geometry(ksztalt)
    z0, y0, z1, y1 = ksztalt.bounds
    geometria.create_mesh(mesh_sizes=[(z1 - z0) * (y1 - y0) / 40])
    s = Section(geometria)
    s.calculate_geometric_properties()
    A, (sy, sz) = s.get_area(), s.get_q()  # sy = ∫y dA, sz = ∫z dA
    iyy, izz, iyz = s.get_ig()
    glowne = s.get_ip()
    return np.array([[A, sy, sz], [sy, iyy, iyz], [sz, iyz, izz]]), {'I1': glowne[0], 'I2': glowne[1]}


def strefa(ksztalt: Polygon, opis: dict, prety: list[dict], sciskane: bool) -> dict:
    """Rozciągany dół. Pręty górne liczą się tylko wtedy, gdy trzymają je strzemiona."""
    z0, _, z1, h = ksztalt.bounds
    dol, gora = prety[0], prety[1]
    d = h - dol['y']
    zwezany = 0.9 if opis['ksztalt'] == 'trapezowy' and opis['bg'] < opis['bd'] else 1.0

    def sily(x: float):
        blok = ksztalt.intersection(box(z0, h - LAMBDA * x, z1, h))
        Fc = zwezany * FCD * blok.area
        eps = EPS_CU3 * (d - x) / x
        Fs = dol['As'] * max(-FYD, min(FYD, ES * eps))
        t2 = h - gora['y']
        Fg = gora['As'] * max(-FYD, min(FYD, ES * EPS_CU3 * (t2 - x) / x)) if (sciskane or t2 >= x) else 0.0
        return Fc, Fs, Fg, blok, t2

    x = brentq(lambda v: sily(v)[0] - sily(v)[1] - sily(v)[2], 1e-3, d, xtol=1e-9)
    Fc, Fs, Fg, blok, t2 = sily(x)
    # Ramię: moment względem wypadkowej ściskania podzielony przez siłę rozciągającą.
    sciskanie = [(Fc, h - blok.centroid.y)] + ([(-Fg, t2)] if Fg < 0 else [])
    rozciaganie = [(Fs, d)] + ([(Fg, t2)] if Fg > 0 else [])
    srodek = lambda para: sum(F * t for F, t in para) / sum(F for F, _ in para)
    z = srodek(rozciaganie) - srodek(sciskanie)
    return {'xiEff': LAMBDA * x / d, 'xiEffLim': LAMBDA * EPS_CU3 / (EPS_CU3 + FYD / ES), 'zetaEff': z / d}


def przypadek(r: random.Random, nr: int, ksztalt: str) -> dict:
    opis, wielokat = losuj(r, ksztalt)
    _, _, _, h = wielokat.bounds
    prety = [{'As': round(r.uniform(300, 3000)), 'y': r.randint(35, 90), 'z': r.randint(-40, 40)},
             {'As': round(r.uniform(150, 1200)), 'y': int(h) - r.randint(35, 60), 'z': r.randint(-40, 40)}]
    alfa = round(r.uniform(5, 20), 2) if nr % 2 else 1.0
    K, _ = calki(wielokat)
    for p in prety:
        v = np.array([1.0, p['y'], p['z']])
        K = K + (alfa - 1) * p['As'] * np.outer(v, v)
    odwrotna = np.linalg.inv(K)
    naroza = np.array([(1.0, y, z) for z, y in wielokat.exterior.coords[:-1]])
    A, yc, zc = K[0, 0], K[0, 1] / K[0, 0], K[0, 2] / K[0, 0]
    J = K[1:, 1:] - A * np.outer([yc, zc], [yc, zc])
    # σ_V(P) = V·K⁻¹·P ≥ 0, a scipy chce a·x + b ≤ 0. Dzielimy przez rozmiar, żeby warunki były tego samego rzędu.
    w = naroza @ odwrotna
    polplaszczyzny = np.column_stack([-w[:, 1], -w[:, 2], -w[:, 0]]) * A
    rdzen = Polygon(HalfspaceIntersection(polplaszczyzny, np.array([yc, zc])).intersections).convex_hull
    # Siła w losowym punkcie: co drugi raz blisko środka, czyli zwykle w rdzeniu, a poza tym gdziekolwiek. Równania ∫σ = N, ∫σy = N·y_P, ∫σz = N·z_P.
    N = -round(r.uniform(50, 3000)) * 1e3
    zasieg = 0.12 if nr % 2 else 0.6
    P = [yc + r.uniform(-zasieg, zasieg) * h, zc + r.uniform(-zasieg, zasieg) * (wielokat.bounds[2] - wielokat.bounds[0])]
    stan = odwrotna @ (N * np.array([1.0, *P]))
    sigma = naroza @ stan
    wlasne, wektory = np.linalg.eigh(J)
    os1 = wektory[:, 0]  # Najmniejszy rozrzut jest wzdłuż osi, względem której moment jest największy.
    kat = math.degrees(math.atan2(os1[0], os1[1]))
    return {
        'id': f'R{nr:03}', 'przekroj': opis, 'prety': prety, 'alfaE': alfa,
        'A': A, 'yc': yc, 'zc': zc, 'I1': wlasne[1], 'I2': wlasne[0], 'kat': (kat + 90) % 180 - 90,
        'rdzen': {'pole': rdzen.area, 'wierzcholki': [list(p) for p in rdzen.simplify(1e-7).exterior.coords[:-1]]},
        'sila': {'N': N, 'y': P[0], 'z': P[1], 'min': float(sigma.min()), 'max': float(sigma.max()), 'plaszczyzna': stan.tolist()},
        'strefa': strefa(wielokat, opis, prety, nr % 4 < 2), 'gornePretyLiczone': nr % 4 < 2,
    }


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    przypadki = [przypadek(r, i, KSZTALTY[i % len(KSZTALTY)]) for i in range(NA_KSZTALT * len(KSZTALTY))]

    def skroc(v):
        if isinstance(v, dict):
            return {k: skroc(x) for k, x in v.items()}
        if isinstance(v, list):
            return [skroc(x) for x in v]
        return float(f'{v:.9g}') if isinstance(v, float) else v

    plik = Path(__file__).parent / 'odniesienie' / 'rdzen.json'
    plik.write_text('[\n' + ',\n'.join(json.dumps(skroc(p), ensure_ascii=False) for p in przypadki) + '\n]\n')
    print(f'{len(przypadki)} przekrojów, {plik.name}')
