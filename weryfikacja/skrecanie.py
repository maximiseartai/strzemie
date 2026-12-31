"""Naprężenia styczne od skręcania przekrojów z klocków.

    cd weryfikacja && uv run skrecanie.py

Prostokąt ma rozwiązanie w szeregu, koło, rura okrągła i trójkąt równoboczny zamknięte. Profile walcowane liczy sectionproperties na siatce trójkątów,
więc tam zgodność jest z dokładnością siatki. Moment 1 kNm kręci przeciwnie do zegara, a naprężenia są w MPa, w prawo i w górę.
"""

import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from sectionproperties.analysis import Section
from sectionproperties.pre import Geometry

from klocki import profil

ZIARNO = 20261234
PROFILE = ["IPE 160", "IPE 300", "HEB 160", "HEA 240", "UPE 200", "C 160", "I 200", "L 100x100x10", "RK 100x100x5", "RP 120x80x5"]


def klocek(ksztalt, x=0.0, y=0.0, odjety=False):
    return {"id": f"k{x}{y}{odjety}", "ksztalt": ksztalt, "x": x, "y": y, "obrot": 0, "odbity": False, "odjety": odjety}


def prostokat(b, h, x, y):
    """Szereg Saint-Venanta po krótszym boku. @returns J i naprężenie od momentu 1 Nmm"""
    if b > h:
        J, tx, ty = prostokat(h, b, y, -x)
        return J, -ty, tx
    a, c = b / 2, h / 2
    n = np.arange(1, 4001, 2)
    k = n * math.pi / (2 * a)
    znak = (-1.0) ** ((n - 1) // 2)
    # Iloraz funkcji hiperbolicznych bez przepełnienia.
    e1, e2, mian = np.exp(k * (abs(y) - c)), np.exp(-k * (abs(y) + c)), 1 + np.exp(-2 * k * c)
    ch, sh = (e1 + e2) / mian, math.copysign(1, y) * (e1 - e2) / mian
    C = 32 * a * a / math.pi**3 * znak / n**3
    J = b**3 * h / 3 * (1 - 192 * a / (math.pi**5 * c) * float((np.tanh(k * c) / n**5).sum()))
    return J, float((-C * k * np.cos(k * x) * sh).sum()) / J, float((C * k * np.sin(k * x) * (1 - ch)).sum()) / J


def trojkat(a, x, y):
    """Równoboczny, podstawą w dół, środek ciężkości w początku układu. Funkcja Prandtla to iloczyn odległości od boków."""
    J = math.sqrt(3) * a**4 / 80
    r = a / (2 * math.sqrt(3))
    # φ = -(1/2)(x²+y²) + (1/6r)(3x²y - y³)·(-1) + 2r²/3, z zerem na bokach.
    dx = -x + x * y / r * -1
    dy = -y - (3 * x * x - 3 * y * y) / (6 * r)
    return J, dy / J, -dx / J


def losowe():
    r = random.Random(ZIARNO)
    zadania = []
    for i in range(30):
        b, h = round(r.uniform(10, 200)), round(r.uniform(10, 200))
        punkty = [(b / 2, 0), (0, h / 2), (-b / 2, 0), (b / 2, h / 2)] + [(r.uniform(-0.42, 0.42) * b, r.uniform(-0.42, 0.42) * h) for _ in range(6)]
        w = [prostokat(b, h, *q) for q in punkty]
        # Szereg w samym narożu i na dłuższym boku zbiega się wolno, ale do tych samych zer.
        zadania.append({"id": f"prostokat {b}x{h}", "rodzaj": "wzór", "klocki": [klocek({"rodzaj": "prostokat", "b": b, "h": h})], "J": w[0][0], "punkty": [[*q, 1e6 * v[1], 1e6 * v[2]] for q, v in zip(punkty, w)]})
    for i in range(10):
        D = round(r.uniform(30, 200))
        d = 0 if i < 5 else round(D * r.uniform(0.3, 0.8))
        J = math.pi * (D**4 - d**4) / 32
        punkty = [(q * math.cos(f), q * math.sin(f)) for q, f in ((r.uniform(d / 2 * 1.05 + 1e-3, D / 2 * 0.95), r.uniform(0, 2 * math.pi)) for _ in range(8))]
        zadania.append({"id": f"kolo {D}/{d}", "rodzaj": "wzór", "klocki": [klocek({"rodzaj": "kolo", "d": D}), *([klocek({"rodzaj": "kolo", "d": d}, odjety=True)] if d else [])], "J": J, "punkty": [[x, y, -1e6 * y / J, 1e6 * x / J] for x, y in punkty]})
    for a in (40, 90, 150):
        h = a * math.sqrt(3) / 2
        punkty = [(0, -h / 3), (a / 4, h / 6), (-a / 4, h / 6), (0, 0), (0.1 * a, -0.1 * a), (-0.05 * a, 0.2 * a)]
        w = [trojkat(a, *q) for q in punkty]
        zadania.append({"id": f"trojkat {a}", "rodzaj": "wzór", "klocki": [klocek({"rodzaj": "trojkat", "b": a, "h": h, "wierzcholek": a / 2}, 0, h / 6)], "J": w[0][0], "punkty": [[*q, 1e6 * v[1], 1e6 * v[2]] for q, v in zip(punkty, w)]})
    return zadania


def z_siatki(nazwa):
    ksztalt = profil(nazwa, False, 8)
    x0, y0, x1, y1 = ksztalt.bounds
    g = Geometry(ksztalt)
    # Kilka trójkątów na grubość ścianki.
    grubosc = 2 * ksztalt.area / ksztalt.length
    g.create_mesh([(grubosc / 5) ** 2 / 2])
    s = Section(g)
    s.calculate_geometric_properties()
    s.calculate_warping_properties()
    stany = s.calculate_stress(mzz=1e6).get_stress()[0]
    wezly = np.array(s.mesh_nodes)
    pole = LinearNDInterpolator(wezly, np.column_stack([stany["sig_zx_mzz"], stany["sig_zy_mzz"]]))
    # Środki prostych krawędzi brzegu, tuż pod powierzchnią, bo tam naprężenie jest największe i nie ma naroży.
    punkty = []
    for obwod in (ksztalt.exterior, *ksztalt.interiors):
        q = np.array(obwod.coords)
        for a, b in zip(q, q[1:]):
            L = np.hypot(*(b - a))
            if L < 3 * grubosc:
                continue
            n = np.array([-(b - a)[1], (b - a)[0]]) / L
            for t in (0.5, 0.35):
                p = a + t * (b - a)
                p = next(p + z * 0.15 * grubosc * n for z in (1, -1) if ksztalt.contains(__import__("shapely").Point(*(p + z * 0.15 * grubosc * n))))
                punkty.append([*p, *pole(*p)])
    # Program stawia klocek środkiem prostokąta opisanego.
    sx, sy = (x0 + x1) / 2, (y0 + y1) / 2
    return {"id": nazwa, "rodzaj": "siatka", "klocki": [klocek({"rodzaj": "profil", "nazwa": nazwa, "polowa": False})], "J": float(s.get_j()), "punkty": [[float(v) for v in (x - sx, y - sy, tx, ty)] for x, y, tx, ty in punkty]}


def main():
    with ProcessPoolExecutor(4) as pula:
        zadania = losowe() + list(pula.map(z_siatki, PROFILE))
    skroc = lambda v: float(f"{v:.8g}")
    for z in zadania:
        z["J"], z["punkty"] = skroc(z["J"]), [[skroc(v) for v in q] for q in z["punkty"]]
    plik = Path(__file__).parent / "odniesienie" / "skrecanie.json"
    plik.write_text(json.dumps(zadania, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(zadania)} przekrojów, punktów {sum(len(z['punkty']) for z in zadania)}, {plik.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
