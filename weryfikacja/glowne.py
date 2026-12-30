"""Naprężenia główne w punkcie przekroju oraz faza I i II: 280 losowych przekrojów, po trzy punkty w każdym.

Niezależnie od silnika: kształty buduje shapely, a σ, τ i momenty bezwładności wychodzą z równowagi odciętej części wielokąta, nie ze wzorów
silnika. Skręcanie liczy sectionproperties z funkcji spaczenia (silnik używa funkcji naprężeń). Naprężenia główne i ich kierunek to wartości
i wektory własne tensora 3 × 3 z numpy. Oś obojętna w fazie II to miejsce, w którym znika moment statyczny ściskanego betonu i prętów.

Uruchomienie w katalogu weryfikacja: `uv run glowne.py`, niecała minuta na 8 procesach. Zapisuje `odniesienie/glowne.json`. Porównuje `porownaj-glowne.ts`.
Wymiary w mm, siły w kN i kNm, y od spodu w górę, z od osi środnika, rozciąganie dodatnie. τ działa na ściankę zwróconą ku rosnącemu x.
"""

from __future__ import annotations

import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import brentq
from sectionproperties.analysis import Section
from sectionproperties.pre import Geometry
from shapely import LineString, Point, Polygon, box

from rdzen import KSZTALTY, losuj
from rdzen import calki as macierz_przekroju

ZIARNO = 2026
NA_KSZTALT = 40
PUNKTY = 3
# C30/37, wzory z tablicy 3.1 normy bez zaokrągleń.
ES, ECM, FCTM = 200_000.0, 22_000 * 3.8**0.3, 0.3 * 30 ** (2 / 3)


def calki(p: Polygon) -> np.ndarray:
    """Pole, ∫y dA i ∫y² dA z twierdzenia Greena, razem z otworami."""
    suma = np.zeros(3)
    for czesc in getattr(p, 'geoms', [p]):
        if czesc.is_empty or czesc.geom_type != 'Polygon':
            continue
        for pierscien, znak in [(czesc.exterior, 1), *((o, -1) for o in czesc.interiors)]:
            q = np.array(pierscien.coords)
            (z0, y0), (z1, y1) = q[:-1].T, q[1:].T
            c = z0 * y1 - z1 * y0
            wynik = np.array([c.sum() / 2, (c * (y0 + y1)).sum() / 6, (c * (y0 * y0 + y0 * y1 + y1 * y1)).sum() / 12])
            suma += znak * wynik * np.sign(wynik[0])
    return suma


def dlugosc(p: Polygon, a: tuple[float, float], b: tuple[float, float]) -> float:
    return p.intersection(LineString([a, b])).length


def srodniki(opis: dict) -> list[tuple[float, float]] | None:
    """Zakresy środników w poprzek belki. None = przekrój bez półek, więc cały jest środnikiem."""
    if opis['ksztalt'] in ('prostokat', 'trapezowy'):
        return None
    if opis['ksztalt'] == 'skrzynkowy':
        b, tw = opis['b'], opis['tw']
        return [(-b / 2, -b / 2 + tw), (b / 2 - tw, b / 2)]
    return [(-opis['bw'] / 2, opis['bw'] / 2)]


def od_scinania(p: Polygon, opis: dict, V: float, y: float, z: float) -> np.ndarray:
    """Siła rozwarstwiająca z równowagi: przyrost σ na odciętej części musi zrównoważyć τ na cięciu."""
    A, Sy, Iy = calki(p)
    yc, I = Sy / A, Iy - Sy**2 / A
    z0, _, z1, h = p.bounds
    # dσ/dx = V·(yc - y)/I, bo V = dM/dx.
    przyrost = lambda q: V / I * (yc * calki(q)[0] - calki(q)[1])
    w_srodniku = srodniki(opis) is None or any(a <= z <= b for a, b in srodniki(opis))
    d = 1e-3
    if w_srodniku:
        b = dlugosc(p, (z0 - 1, y), (z1 + 1, y))
        pion = przyrost(p.intersection(box(z0 - 1, y, z1 + 1, h + 1))) / b
        # Bok trapezu pochyla się o połowę zmiany szerokości, a w środku naprężenie jest pionowe.
        pochylenie = 0.0
        if srodniki(opis) is None:
            pochylenie = (dlugosc(p, (z0 - 1, y + d), (z1 + 1, y + d)) - dlugosc(p, (z0 - 1, y - d), (z1 + 1, y - d))) / (2 * d) * z / b
        return np.array([pion, pion * pochylenie])
    # Część wystająca: tniemy pionowo i bierzemy tę stronę, po której przepływ zaczyna się od zera.
    pas = p.intersection(box(z0 - 1, y, z1 + 1, y + d)) if y < h / 2 else p.intersection(box(z0 - 1, y - d, z1 + 1, y))
    y_polki = (0.0, h / 2) if y < h / 2 else (h / 2, h)
    assert pas.area > 0
    pionowo = lambda u: p.intersection(LineString([(u, y_polki[0]), (u, y_polki[1])]))
    t = pionowo(z).length
    wewnatrz = opis['ksztalt'] == 'skrzynkowy' and abs(z) < opis['b'] / 2
    if wewnatrz:
        odciete, zwrot = p.intersection(box(min(0, z), y_polki[0], max(0, z), y_polki[1])), -math.copysign(1, z)
    else:
        odciete, zwrot = p.intersection(box(*((z, y_polki[0], z1 + 1, y_polki[1]) if z > 0 else (z0 - 1, y_polki[0], z, y_polki[1])))), math.copysign(1, z)
    poziom = zwrot * przyrost(odciete) / t
    # Między prostą a pochyłą krawędzią kierunek zmienia się liniowo.
    _, dol, _, gora = pionowo(z).bounds
    _, dol1, _, gora1 = pionowo(z + d).bounds
    _, dol0, _, gora0 = pionowo(z - d).bounds
    u = (y - dol) / (gora - dol)
    pochylenie = ((dol1 - dol0) * (1 - u) + (gora1 - gora0) * u) / (2 * d)
    return np.array([poziom * pochylenie, poziom])


def skrecanie(p: Polygon, punkty: list[tuple[float, float]]) -> tuple[float, list[np.ndarray]]:
    """J i τ od 1 kNm. Oś podłużna sectionproperties biegnie w przeciwną stronę, stąd zmiana znaku."""
    geometria = Geometry(p)
    grubosc = 2 * p.area / p.length
    geometria.create_mesh(mesh_sizes=[grubosc**2 / 100])
    s = Section(geometria)
    s.calculate_geometric_properties()
    s.calculate_warping_properties()
    wynik = s.get_stress_at_points([(z, y) for y, z in punkty], mzz=1e6)
    return s.get_j(), [np.array([-w[2], -w[1]]) for w in wynik]


def punkt(r: random.Random, p: Polygon, opis: dict) -> tuple[float, float]:
    """Losowy punkt betonu, nie bliżej niż ułamek grubości od krawędzi i naroży, gdzie różnią się same siatki."""
    z0, y0, z1, y1 = p.bounds
    odstep = min(2 * p.area / p.length * 0.08, 12)
    zakresy = srodniki(opis) or []
    poziomy = {round(y, 6) for q in [p.exterior, *p.interiors] for _, y in q.coords}
    while True:
        y, z = r.uniform(y0, y1), r.uniform(z0, z1)
        if not p.buffer(-odstep).contains(Point(z, y)):
            continue
        if all(abs(abs(z) - abs(k)) > odstep for zakres in zakresy for k in zakres) and all(abs(y - k) > 0.5 for k in poziomy):
            return y, z


def fazy(p: Polygon, prety: list[dict], alfa: float, M: float) -> dict:
    h = p.bounds[3]
    dol = M > 0
    # Rozciągany ma być dół, więc przy ujemnym momencie obracamy cały przekrój.
    if not dol:
        p = Polygon([(z, h - y) for z, y in p.exterior.coords], [[(z, h - y) for z, y in o.coords] for o in p.interiors])
        prety = [{**q, 'y': h - q['y']} for q in prety]
    z0, _, z1, _ = p.bounds

    def caly(a: float):
        A, S, J = calki(p) + sum((a - 1) * q['As'] * np.array([1, q['y'], q['y'] ** 2]) for q in prety)
        return S / A, J - S * S / A

    def rysa(os: float) -> np.ndarray:
        suma = calki(p.intersection(box(z0 - 1, os, z1 + 1, h + 1)))
        for q in prety:
            suma = suma + (alfa if q['y'] < os else alfa - 1) * q['As'] * np.array([1, q['y'], q['y'] ** 2])
        return suma

    os = brentq(lambda v: rysa(v)[1] - v * rysa(v)[0], 1e-6, h - 1e-6, xtol=1e-10)
    A2, S2, J2 = rysa(os)
    y1, I1 = caly(alfa)
    I2 = J2 - 2 * os * S2 + os * os * A2
    y0, I0 = caly(ES / ECM)
    m, skrajny = abs(M) * 1e6, min(q['y'] for q in prety)
    faza = lambda y, I: {'x': h - y, 'I': I, 'sigmaC': m * (y - h) / I, 'sigmaS': alfa * m * (y - skrajny) / I}
    return {'Mcr': FCTM * I0 / y0 / 1e6, 'I': {**faza(y1, I1), 'sigmaCt': m * y1 / I1}, 'II': faza(os, I2)}


def przypadek(nr: int) -> dict:
    # Własne ziarno każdego przypadku: wynik nie zależy od tego, ile procesów liczy.
    r = random.Random(ZIARNO + nr)
    opis, p = losuj(r, KSZTALTY[nr % len(KSZTALTY)])
    h = p.bounds[3]
    prety = [{'As': round(r.uniform(300, 3000)), 'y': r.randint(35, 90), 'z': 0}, {'As': round(r.uniform(150, 1200)), 'y': int(h) - r.randint(35, 60), 'z': 0}]
    alfa = round(r.uniform(5, 20), 2)
    skala = p.area * h / 1e8  # Momenty rzędu kilku MPa na krawędzi.
    M = round(r.choice([-1, 1]) * r.uniform(1, 60) * skala, 3)
    V = round(r.choice([-1, 1]) * r.uniform(0.2, 1.5) * p.area / 1e3, 3)
    T = round(r.choice([-1, 1]) * r.uniform(2, 15) * skala, 3) if nr % 2 else 0.0
    miejsca = [punkt(r, p, opis) for _ in range(PUNKTY)]
    # ∫σ = 0, ∫σy = -M. Kątownik bez podparcia z boku zgina się swobodnie, więc ∫σz = 0. Pozostałe przekroje mają oś symetrii.
    K = macierz_przekroju(p)[0]
    for q in prety:
        v = np.array([1.0, q['y'], q['z']])
        K = K + (alfa - 1) * q['As'] * np.outer(v, v)
    plaszczyzna = np.linalg.solve(K, [0.0, -M * 1e6, 0.0])
    JT, od_T = skrecanie(p, miejsca) if T else (None, [np.zeros(2)] * PUNKTY)
    punkty = []
    for (y, z), t in zip(miejsca, od_T, strict=True):
        sigma = float(plaszczyzna @ [1.0, y, z])
        tauV, tauT = od_scinania(p, opis, V * 1e3, y, z), t * T
        tau = tauV + tauT
        wartosci, wektory = np.linalg.eigh(np.array([[sigma, *tau], [tau[0], 0, 0], [tau[1], 0, 0]]))
        v = wektory[:, 2]
        kierunek = tau / np.linalg.norm(tau)
        punkty.append({
            'y': y, 'z': z, 'sigma': sigma, 'tauV': tauV.tolist(), 'tauT': tauT.tolist(), 's1': wartosci[2], 's2': wartosci[0],
            'kat': math.degrees(math.atan2(v[1:] @ kierunek * np.sign(v[0]), abs(v[0]))),
        })
    return {'id': f'G{nr:03}', 'przekroj': opis, 'prety': prety, 'alfaE': alfa, 'M': M, 'V': V, 'T': T, 'JT': JT, 'punkty': punkty, 'fazy': fazy(p, prety, alfa, M)}


if __name__ == '__main__':
    with ProcessPoolExecutor(max_workers=8) as procesy:
        przypadki = list(procesy.map(przypadek, range(NA_KSZTALT * len(KSZTALTY)), chunksize=10))

    def skroc(v):
        if isinstance(v, dict):
            return {k: skroc(x) for k, x in v.items()}
        if isinstance(v, list):
            return [skroc(x) for x in v]
        return float(f'{v:.9g}') if isinstance(v, float) else v

    plik = Path(__file__).parent / 'odniesienie' / 'glowne.json'
    plik.write_text('[\n' + ',\n'.join(json.dumps(skroc(p), ensure_ascii=False) for p in przypadki) + '\n]\n')
    print(f'{len(przypadki)} przekrojów, {sum(len(p["punkty"]) for p in przypadki)} punktów, {plik.name}')
