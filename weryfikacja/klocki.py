"""Przekrój z klocków: 240 losowych układów z figur, łuków, otworów i profili walcowanych.

Niezależnie od silnika: brzegi figur są zbudowane jeszcze raz, profile rysuje sectionproperties z samych wymiarów, a pola, momenty, części odcięte
i wspólne liczy shapely na wielokącie, w którym łuk ma 1024 cięciwy na ćwiartkę. Rdzeń to część wspólna półpłaszczyzn „to naroże nie jest
rozciągane” (scipy). Środek ścinania i moment na skręcanie daje siatka trójkątów sectionproperties, więc tam zgodność jest z dokładnością siatki.

    uv run klocki.py                 losuje układy i zapisuje `odniesienie/klocki.json`, około minuty. Porównuje `porownaj-klocki.ts`
    uv run klocki.py plik.json       charakterystyki jednego układu zapisanego przez program

Osie jak w klockach: x w prawo, y w górę, mm.
"""

from __future__ import annotations

import json
import math
import random
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial import HalfspaceIntersection
from sectionproperties.analysis import Section
from sectionproperties.pre import Geometry
from sectionproperties.pre.library import (
    angle_section, channel_section, circular_hollow_section, i_section, rectangular_hollow_section, tapered_flange_channel, tapered_flange_i_section,
)
from shapely import MultiPolygon, Polygon, affinity, box, from_wkt, set_precision, unary_union

ZIARNO = 22
CZYSTE, BRUDNE = 200, 40
# Tyle układów dostaje też siatkę. Reszta sprawdza geometrię, naprężenia i rdzeń.
SIATKI = 60
# Najdłużej na jedną siatkę, s.
LIMIT = 20
KATALOG = Path(__file__).parent
SERIE = {'IPE': 'IPE', 'HEA': 'HEA', 'HEB': 'HEB', 'I': 'IPN', 'C': 'UPN', 'UPE': 'UPE', 'RO': 'RO', 'RK': 'RK', 'RP': 'RP'}


def wczytaj_profile() -> dict[str, tuple[str, list[float]]]:
    """Same wymiary z pliku danych. Geometrii silnika nie używamy."""
    tekst = (KATALOG.parent / 'pakiety/silnik/src/przekroj/profile-dane.ts').read_text()
    przedrostki = {v: k for k, v in SERIE.items()} | {'LR': 'L', 'LN': 'L'}
    profile = {}
    for seria, wiersze in re.findall(r'^  (\w+): `\n(.*?)`', tekst, re.M | re.S):
        for w in wiersze.strip().splitlines():
            nazwa, *liczby = w.split()
            profile[f'{przedrostki[seria]} {nazwa}'] = (seria, [float(v) for v in liczby])
    return profile


PROFILE = wczytaj_profile()


def profil(nazwa: str, polowa: bool, n: int) -> Polygon:
    seria, w = PROFILE[nazwa]
    if seria in ('IPE', 'HEA', 'HEB'):
        h, b, tw, tf, r = w
        g = i_section(d=h, b=b, t_f=tf, t_w=tw, r=r, n_r=n)
    elif seria in ('IPN', 'UPN'):
        h, b, tw, tf, r1, r2, nachylenie, xtf = w
        # Biblioteka mierzy grubość w połowie wysięgu półki, a tablice w odległości xtf od jej końca.
        wysieg = (b - tw) / (2 if seria == 'IPN' else 1)
        tf_sr = tf + (wysieg / 2 - xtf) * nachylenie / 100
        f = tapered_flange_i_section if seria == 'IPN' else tapered_flange_channel
        g = f(d=h, b=b, t_f=tf_sr, t_w=tw, r_r=r1, r_f=r2, alpha=math.degrees(math.atan(nachylenie / 100)), n_r=n)
    elif seria == 'UPE':
        h, b, tw, tf, r = w
        g = channel_section(d=h, b=b, t_f=tf, t_w=tw, r=r, n_r=n)
    elif seria in ('LR', 'LN'):
        h, b, t, r1, r2 = [w[0], *w] if seria == 'LR' else w
        g = angle_section(d=h, b=b, t=t, r_r=r1, r_t=r2, n_r=n)
    elif seria == 'RO':
        g = circular_hollow_section(d=w[0], t=w[1], n=4 * n)
    else:
        h, b, t = [w[0], *w] if seria == 'RK' else w
        g = rectangular_hollow_section(d=h, b=b, t=t, r_out=1.5 * t, r_in=t, n_r=n)  # PN-EN 10210-2
    p = g.geom.geoms[0] if isinstance(g.geom, MultiPolygon) else g.geom
    if polowa:
        srodek = (p.bounds[1] + p.bounds[3]) / 2
        p = p.intersection(box(-1e4, srodek, 1e4, 1e4))
    return p


def figura(k: dict, n: int) -> Polygon:
    """Kształt wokół środka opisanego na nim prostokąta."""
    luk = lambda r, od, do: [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(od, do, max(2, round(n * (do - od) / (math.pi / 2)) + 1))]
    match k['rodzaj']:
        case 'prostokat':
            p = box(0, 0, k['b'], k['h'])
        case 'trojkat':
            p = Polygon([(0, 0), (k['b'], 0), (k['wierzcholek'], k['h'])])
        case 'kolo':
            p = Polygon(luk(k['d'] / 2, 0, 2 * math.pi)[:-1])
        case 'polkole':
            p = Polygon(luk(k['r'], 0, math.pi))
        case 'cwiercKole':
            p = Polygon([(0, 0), *luk(k['r'], 0, math.pi / 2)])
        case 'wielokat':
            p = Polygon([(q['x'], q['y']) for q in k['punkty']])
        case 'profil':
            p = profil(k['nazwa'], k['polowa'], n)
    x0, y0, x1, y1 = p.bounds
    return affinity.translate(p, -(x0 + x1) / 2, -(y0 + y1) / 2)


def poloz(k: dict, n: int) -> Polygon:
    p = figura(k['ksztalt'], n)
    if k['odbity']:
        p = affinity.scale(p, -1, 1, origin=(0, 0))
    return affinity.translate(affinity.rotate(p, k['obrot'], origin=(0, 0)), k['x'], k['y'])


def calki(p) -> np.ndarray:
    """A, ∫x, ∫y, ∫x², ∫y², ∫xy ze wzorów na wielokąt."""
    w = np.zeros(6)
    for g in getattr(p, 'geoms', [p]):
        if g.is_empty or g.geom_type != 'Polygon':
            continue
        for i, pierscien in enumerate([g.exterior, *g.interiors]):
            a = np.asarray(pierscien.coords)
            x, y, u, v = a[:-1, 0], a[:-1, 1], a[1:, 0], a[1:, 1]
            c = x * v - u * y
            s = np.array([c.sum() / 2, (c * (x + u)).sum() / 6, (c * (y + v)).sum() / 6, (c * (x * x + x * u + u * u)).sum() / 12,
                          (c * (y * y + y * v + v * v)).sum() / 12, (c * (x * v + 2 * x * y + 2 * u * v + u * y)).sum() / 24])
            w += (1 if i == 0 else -1) * s * np.sign(s[0])
    return w


def charakterystyki(s: np.ndarray) -> dict:
    A, Sx, Sy, Ixx, Iyy, Ixy = s
    x, y = Sx / A, Sy / A
    J = np.array([[Ixx - A * x * x, Ixy - A * x * y], [Ixy - A * x * y, Iyy - A * y * y]])
    wlasne, wektory = np.linalg.eigh(J)
    os1 = wektory[:, 0]
    kat = math.degrees(math.atan2(os1[1], os1[0]))
    return {'A': A, 'x': x, 'y': y, 'Ix': J[1, 1], 'Iy': J[0, 0], 'Ixy': J[0, 1], 'I1': wlasne[1], 'I2': wlasne[0], 'kat': (kat + 90) % 180 - 90}


LUZNE = ('prostokat', 'trojkat', 'kolo', 'polkole', 'cwiercKole', 'wielokat')


def losuj_figure(r: random.Random, s: float, rodzaj: str) -> dict:
    w = lambda a, b: max(3, round(r.uniform(a, b) * s, r.choice([0, 0, 1])))
    match rodzaj:
        case 'prostokat':
            return {'rodzaj': rodzaj, 'b': w(0.1, 1), 'h': w(0.1, 1)}
        case 'trojkat':
            b = w(0.3, 1)
            return {'rodzaj': rodzaj, 'b': b, 'h': w(0.3, 1), 'wierzcholek': r.choice([0, b / 2, b, round(r.uniform(-0.2, 1.2) * b)])}
        case 'kolo':
            return {'rodzaj': rodzaj, 'd': w(0.2, 0.8)}
        case 'polkole' | 'cwiercKole':
            return {'rodzaj': rodzaj, 'r': w(0.15, 0.6)}
        case 'wielokat':
            katy = sorted(r.uniform(0, 2 * math.pi) for _ in range(r.randint(4, 8)))
            return {'rodzaj': rodzaj, 'punkty': [{'x': round(s * r.uniform(0.25, 0.6) * math.cos(t), 1), 'y': round(s * r.uniform(0.25, 0.6) * math.sin(t), 1)} for t in katy]}
        case _:
            nazwa = r.choice(list(PROFILE))
            return {'rodzaj': 'profil', 'nazwa': nazwa, 'polowa': PROFILE[nazwa][0] in ('IPE', 'HEA', 'HEB', 'IPN') and r.random() < 0.3}


def losuj_uklad(r: random.Random, nr: int, brudny: bool) -> list[dict]:
    """Klocki przykładane bokiem do boku, potem wycięcia w środku i przy brzegu. Co czwarty układ jest obrócony w całości o dowolny kąt."""
    s = r.choice([60, 150, 400])
    zprofili = nr % 2 == 0
    klocki: list[dict] = []
    ksztalty: list[Polygon] = []

    def dodaj(k: dict, p: Polygon) -> None:
        k['id'] = f'k{len(klocki)}'
        klocki.append(k)
        ksztalty.append(p)

    ile = r.randint(1, 4)
    for proba in range(200):
        if len(klocki) >= ile:
            break
        k = {'ksztalt': losuj_figure(r, s, 'profil' if zprofili and r.random() < 0.7 else r.choice(LUZNE)), 'x': 0.0, 'y': 0.0,
             'obrot': r.choice([0, 90, 180, -90]), 'odbity': r.random() < 0.5, 'odjety': False}
        p = poloz(k, 24)
        if not p.is_valid or p.area < 50:
            continue
        if klocki:
            a, b = r.choice(ksztalty).bounds, p.bounds
            strona = r.randrange(4)
            wzdluz = r.uniform(0.1, 0.9)
            if strona < 2:
                dy = a[3] - b[1] if strona == 0 else a[1] - b[3]
                dx = r.choice([(a[0] + a[2] - b[0] - b[2]) / 2, a[0] - b[0], a[2] - b[2], a[0] + wzdluz * (a[2] - a[0]) - (b[0] + b[2]) / 2])
            else:
                dx = a[2] - b[0] if strona == 2 else a[0] - b[2]
                dy = r.choice([(a[1] + a[3] - b[1] - b[3]) / 2, a[1] - b[1], a[3] - b[3], a[1] + wzdluz * (a[3] - a[1]) - (b[1] + b[3]) / 2])
            if brudny:
                dx, dy = dx * r.uniform(0.6, 0.95), dy * r.uniform(0.6, 0.95)
            k['x'], k['y'] = dx, dy
            p = affinity.translate(p, dx, dy)
            zachodzi = any(p.intersection(q).area > 1e-3 for q in ksztalty)
            if zachodzi != brudny and not (brudny and len(klocki) > 1):
                continue
        dodaj(k, p)
    material = unary_union([q.buffer(1e-7) for q in ksztalty])
    if not zprofili:
        for _ in range(r.randint(0, 2)):
            for proba in range(60):
                k = {'ksztalt': losuj_figure(r, 0.35 * s, r.choice(LUZNE)), 'x': 0.0, 'y': 0.0, 'obrot': r.choice([0, 90, 180, -90, r.randint(-179, 179)]), 'odbity': False, 'odjety': True}
                p = poloz(k, 24)
                if not p.is_valid or p.area < 5:
                    continue
                x0, y0, x1, y1 = material.bounds
                k['x'], k['y'] = round(r.uniform(x0, x1), 1), round(r.uniform(y0, y1), 1)
                p = affinity.translate(p, k['x'], k['y'])
                # Wycięcie przy brzegu: dosuwamy je do krawędzi pierwszego klocka.
                if k['obrot'] % 90 == 0 and r.random() < 0.4:
                    przesun = ksztalty[0].bounds[1] - p.bounds[1]
                    k['y'] += przesun
                    p = affinity.translate(p, 0, przesun)
                if material.contains(p) != brudny and p.area < 0.4 * material.area:
                    material = material.difference(p)
                    dodaj(k, p)
                    break
    if nr % 4 == 3:
        a = r.uniform(-180, 180)
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
        for k in klocki:
            k['x'], k['y'], k['obrot'] = k['x'] * c - k['y'] * d, k['x'] * d + k['y'] * c, (k['obrot'] + a + 180) % 360 - 180
    return klocki


def policzalny(klocki: list[dict]) -> bool:
    """Za duże wycięcia dają ujemne pole albo moment. Takiego układu program nie liczy, tylko o tym mówi."""
    s = sum((-1 if k['odjety'] else 1) * calki(poloz(k, 24)) for k in klocki)
    return bool(s[0] > 50 and (w := charakterystyki(s))['I2'] > 0.01 * w['I1'])


def prawdziwy(klocki: list[dict], n: int):
    """Suma dodanych minus suma odjętych. Styki skleja o milionową część milimetra, bo po obrocie krawędzie różnią się o zaokrąglenie."""
    pelne = unary_union([poloz(k, n).buffer(1e-6, join_style='mitre') for k in klocki if not k['odjety']])
    puste = [poloz(k, n) for k in klocki if k['odjety']]
    return pelne.difference(unary_union(puste)) if puste else pelne


def przypadek(dane: tuple[int, list[dict], int]) -> dict:
    nr, klocki, ziarno = dane
    r = random.Random(ziarno)
    ksztalty = [poloz(k, 1024) for k in klocki]
    suma = sum((-1 if k['odjety'] else 1) * calki(p) for k, p in zip(klocki, ksztalty))
    wynik: dict = {'id': f'K{nr:03}', 'klocki': klocki, **charakterystyki(suma)}
    pelne = [(i, p) for i, (k, p) in enumerate(zip(klocki, ksztalty)) if not k['odjety']]
    wynik['zachodza'] = [[i, j, a] for n, (i, p) in enumerate(pelne) for j, q in pelne[n + 1:] if (a := p.intersection(q).area) > 1e-2]
    material = unary_union([p for _, p in pelne])
    wynik['wPustym'] = sum(p.difference(material).area for k, p in zip(klocki, ksztalty) if k['odjety'])
    calosc = prawdziwy(klocki, 1024)
    wynik['poleObszaru'] = calosc.area

    # Naprężenia od losowych sił z pełnego układu trzech równań, bez osi głównych.
    w, x, y = wynik, wynik['x'], wynik['y']
    sily = {'N': round(r.uniform(-300, 300), 1), 'M': round(r.uniform(-40, 40), 2), 'Mbok': round(r.uniform(-20, 20), 2), 'V': 0, 'Vbok': 0}
    J = np.array([[w['Iy'], w['Ixy']], [w['Ixy'], w['Ix']]])
    kx, ky = np.linalg.solve(J, [-sily['Mbok'] * 1e6, -sily['M'] * 1e6])
    brzeg = np.vstack([np.asarray(g.exterior.coords) for g in getattr(calosc, 'geoms', [calosc])])
    sigma = sily['N'] * 1e3 / w['A'] + kx * (brzeg[:, 0] - x) + ky * (brzeg[:, 1] - y)
    wynik['sily'], wynik['sigma'] = sily, [float(sigma.min()), float(sigma.max())]

    # Rdzeń: część wspólna półpłaszczyzn, w których leży siła ściskająca, żeby dane naroże nie było rozciągane.
    otoczka = np.asarray(calosc.convex_hull.exterior.coords)[:-1]
    G = w['A'] * (otoczka - [x, y]) @ np.linalg.inv(J)
    skala = math.sqrt(w['Ix'] / w['A'])
    rdzen = Polygon(HalfspaceIntersection(np.column_stack([-G * skala, -np.ones(len(G))]), np.zeros(2)).intersections).convex_hull
    wynik['rdzen'] = {'pole': rdzen.area * skala**2, 'ramka': [v * skala for v in rdzen.bounds]}

    # Część odcięta poziomą i pionową linią w miejscu, w którym jest materiał.
    ciecia = []
    x0, y0, x1, y1 = calosc.bounds
    for os in ('y', 'x', 'y', 'x'):
        for _ in range(40):
            q = (r.uniform(x0, x1), r.uniform(y0, y1))
            nad = box(x0 - 1, q[1], x1 + 1, y1 + 1) if os == 'y' else box(q[0], y0 - 1, x1 + 1, y1 + 1)
            linia = 1e-4
            pas = box(x0 - 1, q[1], x1 + 1, q[1] + linia) if os == 'y' else box(q[0], y0 - 1, q[0] + linia, y1 + 1)
            odciete = calosc.intersection(nad)
            czesci = [g for g in getattr(odciete, 'geoms', [odciete]) if g.geom_type == 'Polygon']
            tu = [g for g in czesci if g.buffer(1e-5).contains(box(q[0] - 1e-6, q[1] - 1e-6, q[0] + 1e-6, q[1] + 1e-6).centroid)]
            if len(tu) == 1 and tu[0].area > 1:
                s = calki(tu[0])
                ciecia.append({'os': os, 'x': q[0], 'y': q[1], 'A': s[0], 'Sx': s[1], 'Sy': s[2], 'b': tu[0].intersection(pas).area / linia})
                break
    # Styk w jednym punkcie to nie połączenie, a sklejanie robi z niego mostek szerokości 0,03 mm. Zwężenie o 0,05 mm go usuwa.
    zwezona = calosc.buffer(-0.05)
    wynik['czesci'] = len(getattr(zwezona, 'geoms', [zwezona]))
    otwory = lambda p: sum(len(g.interiors) for g in getattr(p, 'geoms', [p]))
    # Mostek cieńszy niż 0,1 mm raz łączy, a raz nie, zależnie od progu, więc takiego układu nie tniemy.
    wynik['ciecia'] = ciecia if wynik['czesci'] == 1 and otwory(zwezona) == otwory(calosc) else []

    if not wynik['zachodza'] and wynik['wPustym'] < 1e-2 and wynik['czesci'] == 1:
        # Wierzchołki co 0,01 mm. Bez tego krawędź po sklejeniu styku, krótsza od mikrometra, każe siatce zagęszczać się bez końca.
        siatka = set_precision(prawdziwy(klocki, 12), 0.01)
        if isinstance(siatka, Polygon):
            wynik['siatka'] = siatka.wkt
    return wynik


def skrecanie(wkt: str) -> dict:
    siatka = from_wkt(wkt)
    g = Geometry(siatka)
    g.create_mesh([siatka.area / 1500])
    sekcja = Section(g)
    sekcja.calculate_geometric_properties()
    sekcja.calculate_warping_properties()
    x, y = sekcja.get_sc_t()
    return {'J': sekcja.get_j(), 'x': x, 'y': y}


def z_limitem(wkt: str) -> dict | None:
    """Siatka w zwężeniu o zerowym kącie czasem się nie kończy, a liczy ją kod w C, którego nie da się przerwać. Dlatego osobny proces."""
    try:
        wynik = subprocess.run([sys.executable, __file__, '--skrecanie'], input=wkt, capture_output=True, text=True, timeout=LIMIT)
        return json.loads(wynik.stdout) if wynik.returncode == 0 else None
    except subprocess.TimeoutExpired:
        return None


def skroc(v):
    if isinstance(v, dict):
        return {k: skroc(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [skroc(x) for x in v]
    return float(f'{v:.10g}') if isinstance(v, float) else v


if __name__ == '__main__':
    if sys.argv[1:] == ['--skrecanie']:
        print(json.dumps({k: float(v) for k, v in skrecanie(sys.stdin.read()).items()}))
        sys.exit()
    if len(sys.argv) > 1:
        uklad = json.loads(Path(sys.argv[1]).read_text())
        klocki = uklad['klocki'] if isinstance(uklad, dict) else uklad
        w = charakterystyki(sum((-1 if k['odjety'] else 1) * calki(poloz(k, 1024)) for k in klocki))
        print(json.dumps({k: float(v) for k, v in w.items()}))
        sys.exit()
    r = random.Random(ZIARNO)
    zadania = []
    nr = 0
    while len(zadania) < CZYSTE + BRUDNE:
        klocki = losuj_uklad(r, nr, len(zadania) >= CZYSTE)
        nr += 1
        if klocki and policzalny(klocki):
            zadania.append((len(zadania), klocki, r.randrange(1 << 30)))
    with ProcessPoolExecutor(4) as wykonawcy:
        przypadki = list(wykonawcy.map(przypadek, zadania, chunksize=4))
    zSiatka = [p for p in przypadki if 'siatka' in p][:SIATKI]
    with ThreadPoolExecutor(4) as wykonawcy:
        for p, w in zip(zSiatka, wykonawcy.map(z_limitem, [p['siatka'] for p in zSiatka])):
            if w:
                p['skrecanie'] = w
    for p in przypadki:
        p.pop('siatka', None)
    plik = KATALOG / 'odniesienie' / 'klocki.json'
    plik.write_text('[\n' + ',\n'.join(json.dumps(skroc(p), ensure_ascii=False) for p in przypadki) + '\n]\n')
    print(f"{len(przypadki)} układów, skręcanie w {sum('skrecanie' in p for p in przypadki)}, {plik.name}")
