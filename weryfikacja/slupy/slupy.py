"""Losowe słupy i ramy policzone programami innych autorów. Silnika ten plik nie używa.

    cd weryfikacja/slupy && uv run slupy.py przekroje   # slupy.json
    cd weryfikacja/slupy && uv run slupy.py ramy        # ramy.json, obie części mogą iść naraz
    npx tsx weryfikacja/slupy/porownaj.ts               # z katalogu głównego

Trzy zestawy:
- `slupy`: 200 przekrojów, prostokątnych i okrągłych, z prętami symetrycznymi i nie. Krzywa M-N w czterech kierunkach głównych i trzech ukośnych
  ze structuralcodes 0.8.0, a po trzy punkty także z concreteproperties 0.8.0. Położenia prętów są tu policzone od nowa z opisu dokumentu.
- `stateczne`: 80 ram i słupów, mnożnik krytyczny z OpenSees: macierz styczna przy małym obciążeniu daje macierz geometryczną, a scipy jej wartości własne.
- te same ramy w drugim rzędzie: OpenSees z transformacją PDelta i prętami pociętymi na elementy.
"""

from __future__ import annotations

import json
import math
import random
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import numpy as np

ZIARNO = 20261231
SLUPOW = 200
RAM = 80
PROCESY = 3
ES = 200_000.0
GAMMA_C, GAMMA_S = 1.4, 1.15
KLASY = {'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C35/45': 35, 'C40/50': 40, 'C50/60': 50, 'C60/75': 60, 'C80/95': 80}
SREDNICE = [12, 16, 20, 25, 32]
# Koło to wielokąt o tym samym polu.
BOKI_KOLA = 128


# --- Przekroje ---


def losuj_slup(r: random.Random, nr: int) -> dict:
    kolo = nr % 4 == 3
    niesymetryczny = nr % 4 == 1
    fi = r.choice(SREDNICE)
    s = {'id': f'S{nr:03d}', 'beton': r.choice(list(KLASY)), 'otulina': r.choice([25, 30, 40]), 'strzemie': r.choice([8, 10])}
    if kolo:
        D = 50 * r.randint(6, 16)
        s |= {'przekroj': {'ksztalt': 'kolo', 'srednica': D}, 'prety': {'uklad': 'okrag', 'liczba': r.randint(5, 14), 'srednica': fi}}
    else:
        b, h = 50 * r.randint(5, 12), 50 * r.randint(5, 16)
        rzad = lambda: {'liczba': r.randint(2, 5), 'srednica': r.choice(SREDNICE) if niesymetryczny else fi}
        bok = lambda: {'liczba': r.randint(0, 3), 'srednica': r.choice(SREDNICE) if niesymetryczny else fi}
        # Pręty nie mogą na siebie zachodzić, bo drugi program wycina je z betonu.
        c = s['otulina'] + s['strzemie']
        def zmiesc(q: dict, wymiar: float, konce: int) -> dict:
            najwiecej = int((wymiar - 2 * c - q['srednica']) / (q['srednica'] + 5)) + 1 - konce
            return {**q, 'liczba': max(2 - konce, min(q['liczba'], najwiecej))}
        rzad_, bok_ = rzad, bok
        rzad, bok = (lambda: zmiesc(rzad_(), b, 0)), (lambda: zmiesc(bok_(), h - 40, 2))
        dol, przod = rzad(), bok()
        s |= {'przekroj': {'ksztalt': 'prostokat', 'b': b, 'h': h},
              'prety': {'uklad': 'boki', 'dol': dol, 'gora': rzad() if niesymetryczny else dol, 'przod': przod, 'tyl': bok() if niesymetryczny else przod}}
    s['katy'] = [0.0, 90.0, 180.0, 270.0, *(round(r.uniform(3, 357), 2) for _ in range(3))]
    return s


def polozenia(s: dict, boki: int = BOKI_KOLA) -> tuple[list[tuple[float, float]], list[tuple[float, float, float]]]:
    """Obrys i pręty (y od środka w górę, z w bok, średnica), wszystko względem środka przekroju."""
    p, q, c = s['przekroj'], s['prety'], s['otulina'] + s['strzemie']
    if p['ksztalt'] == 'kolo':
        R, n, fi = p['srednica'] / 2, q['liczba'], q['srednica']
        a = R - c - fi / 2
        Rw = R * math.sqrt(2 * math.pi / (boki * math.sin(2 * math.pi / boki)))
        obrys = [(Rw * math.sin(2 * math.pi * i / boki), Rw * math.cos(2 * math.pi * i / boki)) for i in range(boki)]
        return obrys, [(-a * math.cos(2 * math.pi * i / n), a * math.sin(2 * math.pi * i / n), fi) for i in range(n)]
    b, h = p['b'], p['h']
    prety = []
    skraj = {}
    for bok, znak in (('dol', -1), ('gora', 1)):
        n, fi = q[bok]['liczba'], q[bok]['srednica']
        y, zz = znak * (h / 2 - c - fi / 2), b / 2 - c - fi / 2
        skraj[bok] = y
        prety += [(y, z, fi) for z in np.linspace(-zz, zz, n)]
    for bok, znak in (('przod', 1), ('tyl', -1)):
        n, fi = q[bok]['liczba'], q[bok]['srednica']
        prety += [(y, znak * (b / 2 - c - fi / 2), fi) for y in np.linspace(skraj['dol'], skraj['gora'], n + 2)[1:-1]]
    return [(-h / 2, b / 2), (h / 2, b / 2), (h / 2, -b / 2), (-h / 2, -b / 2)], prety


def tablica31(fck: float) -> tuple[float, float, float]:
    """ε_c2, ε_cu2 i n."""
    if fck <= 50:
        return 0.002, 0.0035, 2.0
    return (2 + 0.085 * (fck - 50) ** 0.53) / 1e3, (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1e3, 1.4 + 23.4 * ((90 - fck) / 100) ** 4


def przekroj(s: dict) -> dict:
    """Punkty krzywej (N, M, M_bok): kN i kNm, ściskanie dodatnie, M rozciąga dół, M_bok rozciąga stronę dodatniego z."""
    import concreteproperties as cp
    from concreteproperties import stress_strain_profile as ssp
    from sectionproperties.pre import Geometry
    from shapely import Polygon
    from structuralcodes.geometry import CompoundGeometry, PointGeometry, SurfaceGeometry
    from structuralcodes.materials.basic import GenericMaterial
    from structuralcodes.materials.constitutive_laws import ElasticPlastic, Parallel, ParabolaRectangle
    from structuralcodes.sections import BeamSection

    fck = KLASY[s['beton']]
    fcd, fyd = fck / GAMMA_C, 500 / GAMMA_S
    eps_c2, eps_cu2, n = tablica31(fck)
    obrys, prety = polozenia(s)
    prawo = ParabolaRectangle(fcd, eps_c2, eps_cu2, n)
    stal = ElasticPlastic(ES, fyd, 0.0, 1.0)
    # Pręt zajmuje miejsce betonu, więc w jego punkcie beton odejmujemy.
    netto = GenericMaterial(density=7850, constitutive_law=Parallel([stal, prawo], [1, -1], eps_u=1.0))
    beton = GenericMaterial(density=2500, constitutive_law=prawo)
    # Przesunięcie o 1e-7 mm omija błąd biblioteki, gdy oś obojętna trafia dokładnie w krawędź (zob. ../przekroje.py).
    geo = [SurfaceGeometry(Polygon([(z, y + 1.23e-7) for y, z in obrys]), beton, concrete=True)]
    geo += [PointGeometry((z, y), fi, netto) for y, z, fi in prety]
    # Gdy n ≠ 2, dokładne całkowanie biblioteki zastępuje krzywą łamaną i gubi do 0,6% momentu. Wtedy sumujemy włókna.
    licz = (BeamSection(CompoundGeometry(geo)) if n == 2 else BeamSection(CompoundGeometry(geo), integrator='fiber', mesh_size=0.0005)).section_calculator
    krzywe = []
    for kat in s['katy']:
        w = licz.calculate_nm_interaction_domain(theta=math.radians(kat), num_1=0, num_2=0, num_3=4, num_4=8, num_5=3, num_6=5)
        krzywe.append([[-float(N) / 1e3, *znaki_sc(float(My), float(Mz))] for N, My, Mz in w.forces])
    s = {**s, 'sc': krzywe}

    # Drugi program. Nie zna obrotu wokół punktu C, więc porównanie jest tylko tam, gdzie oś obojętna leży w przekroju.
    m = ssp.EurocodeParabolicUltimate(compressive_strength=fcd, compressive_strain=eps_c2, ultimate_strain=eps_cu2, n=n, n_points=20)
    b2 = cp.Concrete(name='b', density=2.5e-6, stress_strain_profile=ssp.ConcreteLinear(elastic_modulus=30e3), ultimate_stress_strain_profile=m, flexural_tensile_strength=3, colour='grey')
    s2 = cp.SteelBar(name='s', density=7.85e-6, colour='red', stress_strain_profile=ssp.SteelElasticPlastic(fyd, ES, 1.0))
    g = Geometry(Polygon([(z, y) for y, z in polozenia(s, 48)[0]]), material=b2)
    for y, z, fi in prety:
        g = cp.add_bar(g, math.pi * fi**2 / 4, s2, z, y, n=16)
    sekcja = cp.ConcreteSection(g)
    A = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(obrys, obrys[1:] + obrys[:1]))) / 2
    punkty = []
    for kat, udzial in ((0.0, 0.4), (s['katy'][4], 0.25)):
        N = udzial * fcd * A
        w = sekcja.ultimate_bending_capacity(theta=math.radians(kat), n=N)
        d = max(p[0] * math.cos(math.radians(kat)) - p[1] * math.sin(math.radians(kat)) for p in obrys) - min(p[0] * math.cos(math.radians(kat)) - p[1] * math.sin(math.radians(kat)) for p in obrys)
        if w.d_n < 0.98 * d:
            punkty.append([N / 1e3, float(w.m_x) / 1e6, -float(w.m_y) / 1e6])
    return {**s, 'cp': punkty}


def znaki_sc(My: float, Mz: float) -> tuple[float, float]:
    return -My / 1e6, -Mz / 1e6


def wlokna(s: dict, y0: float, kat: float) -> tuple[float, float, float]:
    """Trzeci rachunek, zwykła suma po siatce: beton na ε_cu2 na skraju, oś obojętna w odległości `y0` od niego. Pilnuje znaków i osi."""
    fck = KLASY[s['beton']]
    fcd, fyd = fck / GAMMA_C, 500 / GAMMA_S
    eps_c2, eps_cu2, n = tablica31(fck)
    obrys, prety = polozenia(s)
    from shapely import Polygon, contains_xy
    wiel = Polygon([(z, y) for y, z in obrys])
    ymax, zmax = max(p[0] for p in obrys), max(p[1] for p in obrys)
    k = 400
    ys, zs = (np.arange(k) + 0.5) / k * 2 * ymax - ymax, (np.arange(k) + 0.5) / k * 2 * zmax - zmax
    Y, Z = np.meshgrid(ys, zs, indexing='ij')
    dA = (2 * ymax / k) * (2 * zmax / k) * contains_xy(wiel, Z, Y)
    c, sn = math.cos(kat), math.sin(kat)
    odl = lambda y, z: y * c - z * sn
    skraj = max(odl(*p) for p in obrys)
    eps = lambda y, z: eps_cu2 * (1 - (skraj - odl(y, z)) / y0)  # skrócenie dodatnie
    sigma = lambda e: np.where(e <= 0, 0, np.where(e >= eps_c2, fcd, fcd * (1 - np.clip(1 - e / eps_c2, 0, 1) ** n)))
    S = sigma(eps(Y, Z)) * dA
    N, M, B = S.sum(), (S * Y).sum(), -(S * Z).sum()
    for y, z, fi in prety:
        e = eps(y, z)
        F = (max(-fyd, min(fyd, ES * e)) - float(sigma(np.array(e)))) * math.pi * fi**2 / 4
        N, M, B = N + F, M + F * y, B - F * z
    return N / 1e3, M / 1e6, B / 1e6


# --- Ramy ---

E, G = 30e6, 12e6  # kN/m²
Z, W = 'zablokowany', 'wolny'
PRZEKROJE = {'slup': (0.12, 1.6e-3, 0.9e-3, 1.9e-3), 'rygiel': (0.18, 5.4e-3, 1.35e-3, 3.7e-3), 'smukly': (0.04, 1.333e-4, 1.333e-4, 2.25e-4)}  # A, I, I_bok, J w m
PODZIALY = {'krytyczny': (12, 24), 'drugi rząd': (8, 16)}
MIEJSC = 8


def wiezy(**k) -> dict:
    return {r: Z if k.get(r) else W for r in ('x', 'y', 'z', 'wokolX', 'wokolY', 'wokolZ')}


def losuj_rame(r: random.Random, nr: int) -> dict:
    """Co piąty układ to słup przestrzenny, reszta to ramy płaskie."""
    przekroje = [{'id': k, 'rodzaj': 'wlasny', 'A': round(A * 1e4, 6), 'I': round(I * 1e8, 6), 'Ibok': round(Ib * 1e8, 6), 'J': round(J * 1e8, 6)} for k, (A, I, Ib, J) in PRZEKROJE.items()]
    u = {'rodzaj': 'uklad', 'wersja': 1, 'nazwa': 'losowy', 'materialy': [{'id': 'm', 'rodzaj': 'wlasny', 'E': E / 1e3, 'G': G / 1e3}], 'przekroje': przekroje,
         'przypadki': [{'id': 'P', 'nazwa': 'P', 'dzialanie': 'G'}]}
    los = lambda a, b: round(r.uniform(a, b), 2)
    if nr % 5 == 4:
        H = los(3, 6)
        gora = r.choice([None, wiezy(x=1, z=1), wiezy(x=1, z=1, wokolX=1, wokolZ=1), wiezy(z=1), wiezy(x=1, wokolZ=1)])
        wezly = [{'id': 'a', 'x': 0, 'y': 0, 'z': 0, 'podpora': {'wiezy': wiezy(x=1, y=1, z=1, wokolX=1, wokolY=1, wokolZ=1)}},
                 {'id': 'b', 'x': 0, 'y': H, 'z': 0, **({'podpora': {'wiezy': gora}} if gora else {})}]
        prety = [{'id': 'p0', 'od': 'a', 'do': 'b', 'przekroj': 'slup', 'material': 'm', 'obrot': r.choice([0, 90, 30])}]
        obc = [{'rodzaj': 'silaWezla', 'wezel': 'b', 'P': los(100, 900)}, {'rodzaj': 'silaWezla', 'wezel': 'b', 'P': los(1, 8), 'pochylenie': 90}, {'rodzaj': 'silaWezla', 'wezel': 'b', 'P': los(1, 8), 'kat': 90},
               {'rodzaj': 'liniowe', 'prety': ['p0'], 'x1': 0, 'x2': H, 'q1': los(1, 5), 'q2': 0, 'pochylenie': 90}]
        obc[3]['q2'] = obc[3]['q1']
        ruchy = None
    else:
        nx, ny = r.randint(1, 3), r.randint(1, 3)
        xs, ys = [0.0], [0.0]
        for _ in range(nx):
            xs.append(round(xs[-1] + los(3, 7), 2))
        for _ in range(ny):
            ys.append(round(ys[-1] + los(2.8, 4.5), 2))
        nazwa = lambda i, j: f'w{i}{j}'
        wezly = []
        for j, y in enumerate(ys):
            for i, x in enumerate(xs):
                w = {'id': nazwa(i, j), 'x': x, 'y': y, 'z': 0}
                if j == 0:
                    w['podpora'] = {'wiezy': wiezy(x=1, y=1, wokolZ=r.random() < 0.7)}
                wezly.append(w)
        if r.random() < 0.3:
            next(w for w in wezly if w['id'] == nazwa(0, ny))['podpora'] = {'wiezy': wiezy(x=1)}
        prety = []
        for j in range(ny):
            for i in range(nx + 1):
                prety.append({'id': f'p{len(prety)}', 'od': nazwa(i, j), 'do': nazwa(i, j + 1), 'przekroj': 'slup' if r.random() < 0.8 else 'smukly', 'material': 'm'})
            for i in range(nx):
                p = {'id': f'p{len(prety)}', 'od': nazwa(i, j + 1), 'do': nazwa(i + 1, j + 1), 'przekroj': 'rygiel', 'material': 'm'}
                if r.random() < 0.15:
                    p['koniecDo'] = {'obrot': W}
                prety.append(p)
        if r.random() < 0.25:
            prety.append({'id': f'p{len(prety)}', 'od': nazwa(0, 0), 'do': nazwa(1, 1), 'przekroj': 'smukly', 'material': 'm', 'praca': 'osiowa'})
        rygle = [p for p in prety if p['przekroj'] == 'rygiel']
        obc = [{'rodzaj': 'liniowe', 'prety': [p['id']], 'x1': 0, 'x2': round(next(w for w in wezly if w['id'] == p['do'])['x'] - next(w for w in wezly if w['id'] == p['od'])['x'], 2), 'q1': q, 'q2': q} for p in rygle for q in [los(20, 80)]]
        obc += [{'rodzaj': 'silaWezla', 'wezel': w['id'], 'P': los(50, 600)} for w in wezly if w['y'] == ys[-1]]
        obc += [{'rodzaj': 'silaWezla', 'wezel': nazwa(nx, j), 'P': los(5, 30), 'pochylenie': 90} for j in range(1, ny + 1)]
        ruchy = ['x', 'y', 'wokolZ']
    u |= {'wezly': wezly, 'prety': prety, 'obciazenia': [{'id': f'o{i}', 'przypadek': 'P', **o} for i, o in enumerate(obc)]}
    if ruchy:
        u['ruchy'] = ruchy
    return {'id': f'R{nr:02d}', 'uklad': u, 'poziom': los(0.2, 0.6)}


class Ops:
    """Ten sam układ w OpenSees, każdy pręt z `ile` elementów. Mnożnik obciążenia podaje się osobno."""

    def __init__(self, u: dict, ile: int, transformacja: str) -> None:
        import openseespy.opensees as ops
        self.ops, self.u, self.ile = ops, u, ile
        ops.wipe()
        ops.model('basic', '-ndm', 3, '-ndf', 6)
        self.tag = {}
        plaski = 'ruchy' in u
        for w in u['wezly']:
            t = self.tag[w['id']] = len(self.tag) + 1
            ops.node(t, float(w['x']), float(w['y']), float(w['z']))
        self.nastepny = len(self.tag) + 1
        stale: dict[int, list[int]] = {self.tag[w['id']]: [int(w.get('podpora', {'wiezy': {}})['wiezy'].get(r) == Z) for r in ('x', 'y', 'z', 'wokolX', 'wokolY', 'wokolZ')] for w in u['wezly']}
        self.elementy: dict[str, list[int]] = {}
        self.dlugosc = {}
        wiazania = []
        el = 1
        for p in u['prety']:
            a, b = (next(w for w in u['wezly'] if w['id'] == p[k]) for k in ('od', 'do'))
            P, Q = (np.array([w['x'], w['y'], w['z']], float) for w in (a, b))
            L = float(np.linalg.norm(Q - P))
            x = (Q - P) / L
            gora = np.array([0.0, 1.0, 0.0]) if math.hypot(x[0], x[2]) > 1e-5 else np.array([-1.0, 0.0, 0.0])
            y = gora - x * (gora @ x)
            y /= np.linalg.norm(y)
            zz = np.cross(x, y)
            f = math.radians(p.get('obrot', 0))
            y, zz = math.cos(f) * y - math.sin(f) * zz, math.cos(f) * zz + math.sin(f) * y
            ops.geomTransf(transformacja, el, *map(float, zz))
            A, I, Ib, J = PRZEKROJE[p['przekroj']]
            transf = el
            konce = []
            for wezel, k in ((a, 'koniecOd'), (b, 'koniecDo')):
                t = self.tag[wezel['id']]
                if p.get('praca') == 'osiowa' or p.get(k, {}).get('obrot') == W:
                    nowy = self._wezel([wezel['x'], wezel['y'], wezel['z']])
                    wiazania.append((t, nowy, (1, 2, 3) if plaski else (1, 2, 3, 4)))
                    stale[nowy] = [0] * 6
                    t = nowy
                konce.append(t)
            wewnatrz = [self._wezel(list(P + (Q - P) * i / ile)) for i in range(1, ile)]
            for t in wewnatrz:
                stale[t] = [0] * 6
            ciag = [konce[0], *wewnatrz, konce[1]]
            self.elementy[p['id']] = []
            for i in range(ile):
                ops.element('elasticBeamColumn', el, ciag[i], ciag[i + 1], A, E, G, J, Ib, I, transf)
                self.elementy[p['id']].append(el)
                el += 1
            self.dlugosc[p['id']] = L
        if plaski:
            for t in stale:
                stale[t] = [max(v, w) for v, w in zip(stale[t], (0, 0, 1, 1, 1, 0))]
        for a, b, ruchy in wiazania:
            ruchy = [q for q in ruchy if not (stale[b][q - 1])]
            ops.equalDOF(a, b, *ruchy)
        for t, v in stale.items():
            if any(v):
                ops.fix(t, *v)

    def _wezel(self, xyz: list[float]) -> int:
        self.ops.node(self.nastepny, *map(float, xyz))
        self.nastepny += 1
        return self.nastepny - 1

    def obciaz(self, mnoznik: float) -> None:
        ops = self.ops
        ops.timeSeries('Linear', 1)
        ops.pattern('Plain', 1, 1)
        for o in self.u['obciazenia']:
            ka, po = math.radians(o.get('kat', 0)), math.radians(o.get('pochylenie', 0))
            v = np.array([math.sin(po), -math.cos(po) * math.cos(ka), math.cos(po) * math.sin(ka)])
            if o['rodzaj'] == 'silaWezla':
                ops.load(self.tag[o['wezel']], *map(float, mnoznik * o['P'] * v), 0.0, 0.0, 0.0)
                continue
            for e in self.elementy[o['prety'][0]]:
                x, y, zz = (np.array(ops.eleResponse(e, k)) for k in ('xlocal', 'ylocal', 'zlocal'))
                q = mnoznik * o['q1'] * v
                ops.eleLoad('-ele', e, '-type', '-beamUniform', float(q @ y), float(q @ zz), float(q @ x))

    def analizuj(self, uklad: str, krokow: int = 1) -> int:
        ops = self.ops
        ops.system(uklad)
        ops.numberer('Plain' if uklad == 'FullGeneral' else 'RCM')
        ops.constraints('Transformation')
        ops.test('NormDispIncr', 1e-11, 60)
        ops.algorithm('Newton')
        ops.integrator('LoadControl', 1.0 / krokow)
        ops.analysis('Static')
        return ops.analyze(krokow)

    def macierz(self) -> np.ndarray:
        n = self.ops.systemSize()
        return np.array(self.ops.printA('-ret')).reshape(n, n)


def krytyczny(u: dict, ile: int) -> float:
    """K(λ) = K0 + λ·Kg. Małe obciążenie daje Kg bez wpływu przesunięć na siły podłużne."""
    from scipy.linalg import eigh
    maly = 1e-5
    macierze = []
    for mnoznik in (0.0, maly):
        o = Ops(u, ile, 'PDelta')
        o.obciaz(mnoznik)
        assert o.analizuj('FullGeneral') == 0
        # Macierz styczna z końca kroku: jeszcze raz ten sam stan.
        o.ops.integrator('LoadControl', 0.0)
        o.ops.analyze(1)
        macierze.append(o.macierz())
    K0, Kg = macierze[0], (macierze[1] - macierze[0]) / maly
    K0, Kg = (K0 + K0.T) / 2, (Kg + Kg.T) / 2
    # -Kg φ = (1/α) K0 φ, więc szukamy największej wartości własnej.
    n = len(K0)
    return 1 / float(eigh(-Kg, K0, eigvals_only=True, subset_by_index=[n - 1, n - 1])[0])


def rama(d: dict) -> dict:
    u = d['uklad']
    a = [krytyczny(u, k) for k in PODZIALY['krytyczny']]
    # Błąd maleje z kwadratem długości elementu, więc dwa podziały wystarczą, żeby go usunąć.
    alfa = a[1] + (a[1] - a[0]) / 3
    if not 0 < alfa < 1e6:
        return {**d, 'krytyczny': None}
    mnoznik = d['poziom'] * alfa
    wyniki = []
    for ile in PODZIALY['drugi rząd']:
        o = Ops(u, ile, 'PDelta')
        o.obciaz(mnoznik)
        if o.analizuj('UmfPack', 5) != 0:
            return {**d, 'krytyczny': None}
        ruch = [o.ops.nodeDisp(o.tag[w['id']]) for w in u['wezly']]
        momenty = []
        for p in u['prety']:
            el = o.elementy[p['id']]
            q = [o.ops.eleResponse(e, 'localForces') for e in el]
            # Momenty w pionie i w bok w sąsiednich węzłach podziału, od początku pręta. Lokalne z OpenSees to nasze osie.
            momenty.append([[-q[0][5], *(v[11] for v in q)][:: ile // MIEJSC], [-q[0][4], *(v[10] for v in q)][:: ile // MIEJSC]])
        wyniki.append((np.array(ruch), np.array(momenty)))
    ruch, momenty = (b + (b - a) / 3 for a, b in zip(*wyniki))
    return {**d, 'krytyczny': alfa, 'mnoznik': mnoznik, 'ruch': ruch.tolist(), 'momenty': momenty.tolist()}


def zaokraglij(v):
    if isinstance(v, float):
        return float(f'{v:.7g}')
    if isinstance(v, dict):
        return {k: zaokraglij(w) for k, w in v.items()}
    return [zaokraglij(w) for w in v] if isinstance(v, (list, tuple)) else v


def zapisz(plik: str, biblioteki: tuple[str, ...], dane: list[dict], start: float) -> None:
    zawartosc = {'biblioteki': {k: version(k) for k in biblioteki}, 'dane': dane}
    Path(__file__).with_name(plik).write_text(json.dumps(zaokraglij(zawartosc), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{plik}: {len(dane)}, {time.time() - start:.0f} s', file=sys.stderr)


def main() -> None:
    start = time.time()
    czesc = sys.argv[1]
    if czesc == 'przekroje':
        r = random.Random(ZIARNO)
        with ProcessPoolExecutor(PROCESY) as pula:
            slupy = list(pula.map(przekroj, [losuj_slup(r, i) for i in range(SLUPOW)]))
        # Znaki i osie obu bibliotek sprawdza zwykła suma po siatce włókien.
        for s in slupy[1:9]:
            h = s['przekroj'].get('h') or s['przekroj']['srednica']
            s['wlokna'] = [list(map(float, wlokna(s, 0.5 * h, kat))) for kat in (0.0, 0.7, 2.5)]
        zapisz('slupy.json', ('structuralcodes', 'concreteproperties'), slupy, start)
    else:
        r = random.Random(ZIARNO + 1)
        with ProcessPoolExecutor(PROCESY) as pula:
            ramy = list(pula.map(rama, [losuj_rame(r, i) for i in range(RAM)]))
        zapisz('ramy.json', ('openseespy', 'scipy'), [q for q in ramy if q['krytyczny']], start)


if __name__ == '__main__':
    main()
