"""Belki zginane w dwóch płaszczyznach i wzdłuż: 40 losowanych belek z jawnym ziarnem.

Statyka z PyNite, nośność przy ukośnej osi obojętnej ze structuralcodes, przekrój przez rysę z concreteproperties, środek ścinania z
sectionproperties. Nośności z concreteproperties nie bierzemy: przy ukośnej osi w kątowniku i teowniku jest do 1,5% mniejsza od
structuralcodes, a zwykłe sumowanie po siatce 1 mm daje to samo co structuralcodes (sprawdzone 30.12.2026 na czterech przekrojach).

Uruchomienie: `uv run przestrzenne.py` w katalogu weryfikacja. Zapisuje `odniesienie/przestrzenne.json`. Porównuje `porownaj-przestrzenne.ts`.

Znaki jak w silniku: M > 0 rozciąga dół, M_bok > 0 rozciąga przód (dodatnie z, ku patrzącemu), V = dM/dx w obu płaszczyznach, N > 0 rozciąga,
ugięcia i reakcje dodatnie w stronę zgodną z obciążeniem w dół i ku patrzącemu. Osie przekroju obracają się razem z belką.

Przekrój bez osi symetrii (kątownik) liczymy w PyNite na osiach głównych, obróconych względem pionu. To inna droga niż w silniku, który
rozwiązuje obie płaszczyzny sprzężone, więc zgodność sprawdza także to sprzężenie.
"""

from __future__ import annotations

import os

for zmienna in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ.setdefault(zmienna, '1')

import json
import math
import random
import time
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from importlib.metadata import version
from pathlib import Path

import numpy as np
from Pynite import FEModel3D
from scipy.optimize import brentq
from sectionproperties.analysis import Section
from sectionproperties.pre import Geometry
from shapely import Polygon

from belki import _grupa, _liniowe, _podpora, _projekt, _sila, _strefa
from geometria import ES, STALE, Pret, klasa, rozmiesc
from oblicz import zaokraglij
from przekroje import Materialy, PrzekrojCp, PrzekrojSc
from statyka import _model, _podzial, _rozloz

ZIARNO = 17
LICZBA = 40
KATALOG = Path(__file__).parent / 'odniesienie'
KIERUNKI = 24
# Mała belka jest bez rys, duża ma rysy. Reszta sprawdza statykę i nośność.
CZESC_RYSUJACEJ = 0.6
CZESC_NOSNOSCI = 0.4
PONAD_RYSUJACY = 1.5
# Powyżej tej części nośności beton przestaje być sprężysty, a przekrój przez rysę liczymy liniowo.
NAJWIECEJ = 0.6


# --- Przekrój ---

@dataclass(frozen=True)
class Obrys:
    """Wielokąt [(z, y)], z od osi środnika."""
    wielokat: list[tuple[float, float]]
    h: float


def obrys(p: dict) -> Obrys:
    h = p['h']
    if p['ksztalt'] == 'prostokat':
        b = p['b'] / 2
        return Obrys([(-b, 0), (b, 0), (b, h), (-b, h)], h)
    if p['ksztalt'] == 'dwuteowy':
        w, g, d = p['bw'] / 2, p['bg'] / 2, p['bd'] / 2
        return Obrys([(-d, 0), (d, 0), (d, p['hd']), (w, p['hd']), (w, h - p['hg']), (g, h - p['hg']), (g, h), (-g, h),
                      (-g, h - p['hg']), (-w, h - p['hg']), (-w, p['hd']), (-d, p['hd'])], h)
    b, hf = p['bw'] / 2, p['hf']
    lewa, prawa = (-p['bf'] / 2, p['bf'] / 2) if p['ksztalt'] == 'teowy' else (-b, p['bf'] - b) if p['strona'] == 'prawa' else (b - p['bf'], b)
    if p['polka'] == 'gora':
        w = [(-b, 0), (b, 0), (b, h - hf), (prawa, h - hf), (prawa, h), (lewa, h), (lewa, h - hf), (-b, h - hf)]
    else:
        w = [(lewa, 0), (prawa, 0), (prawa, hf), (b, hf), (b, h), (-b, h), (-b, hf), (lewa, hf)]
    # W kątowniku półka licuje ze środnikiem, więc dwa sąsiednie punkty się pokrywają albo leżą na jednej prostej.
    return Obrys([q for i, q in enumerate(w) if q != w[i - 1]], h)


def momenty_wielokata(w: list[tuple[float, float]]) -> tuple[float, float, float, float, float, float]:
    """Pole, środek (z, y) i momenty bezwładności [Iz_poziomo, I_bok, D] względem środka: ∫y², ∫z², ∫yz."""
    A = Sz = Sy = Iyy = Izz = Iyz = 0.0
    for (z0, y0), (z1, y1) in zip(w, w[1:] + w[:1]):
        c = z0 * y1 - z1 * y0
        A += c / 2
        Sz += c * (z0 + z1) / 6
        Sy += c * (y0 + y1) / 6
        Iyy += c * (y0 * y0 + y0 * y1 + y1 * y1) / 12
        Izz += c * (z0 * z0 + z0 * z1 + z1 * z1) / 12
        Iyz += c * (z0 * y1 + 2 * z0 * y0 + 2 * z1 * y1 + z1 * y0) / 24
    zc, yc = Sz / A, Sy / A
    return A, zc, yc, Iyy - A * yc * yc, Izz - A * zc * zc, Iyz - A * yc * zc


def sprowadzony(w: list[tuple[float, float]], prety: list[Pret], Ec: float) -> tuple[float, float, float, float, float, float]:
    """To samo co `momenty_wielokata`, z prętami zamienionymi na beton (bez betonu w ich miejscu)."""
    A, zc, yc, I, Ib, D = momenty_wielokata(w)
    n = ES / Ec - 1
    czesci = [(A, zc, yc), *((n * p.As, p.z, p.y) for p in prety)]
    At = sum(a for a, _, _ in czesci)
    zt, yt = sum(a * z for a, z, _ in czesci) / At, sum(a * y for a, _, y in czesci) / At
    I += sum(a * (y - yt) ** 2 for a, _, y in czesci)
    Ib += sum(a * (z - zt) ** 2 for a, z, _ in czesci)
    D += sum(a * (y - yt) * (z - zt) for a, z, y in czesci)
    return At, zt, yt, I, Ib, D


# --- Zestaw ---

def przekroj(r: random.Random, nr: int) -> dict:
    rodzaj = ['prostokat', 'katowy', 'teowy', 'prostokat', 'dwuteowy', 'katowy', 'prostokat', 'teowy'][nr % 8]
    c = lambda a, b: 10 * r.randint(a // 10, b // 10)
    if rodzaj == 'prostokat':
        return {'ksztalt': 'prostokat', 'b': c(200, 450), 'h': c(350, 700)}
    if rodzaj == 'dwuteowy':
        return {'ksztalt': 'dwuteowy', 'h': c(700, 1000), 'bw': c(160, 240), 'bg': c(350, 500), 'hg': c(120, 180), 'bd': c(350, 500), 'hd': c(120, 180), 'skosG': 0, 'skosD': 0}
    p = {'ksztalt': rodzaj, 'bw': c(200, 300), 'h': c(450, 750), 'bf': c(450, 900), 'hf': c(120, 200), 'polka': r.choice(['gora', 'dol'])}
    return p | ({'strona': r.choice(['prawa', 'lewa']), 'usztywniony': False} if rodzaj == 'katowy' else {})


def belka(nr: int) -> dict:
    r = random.Random(ZIARNO * 1000 + nr)
    p = przekroj(r, nr)
    uklad = r.choice(['swobodna', 'swobodna', 'wspornik', 'dwuprzeslowa', 'utwierdzona', 'przewieszona'])
    L = round(r.uniform(2, 3) if uklad == 'wspornik' else r.uniform(4, 9), 1)
    if uklad == 'wspornik':
        podpory = [_podpora(0, 0, 'utwierdzenie')]
    elif uklad == 'dwuprzeslowa':
        podpory = [_podpora(0, 0), _podpora(1, round(L * r.uniform(0.4, 0.6), 1)), _podpora(2, L)]
        # Środkowa podpora trzyma belkę tylko w pionie, więc obie płaszczyzny mają inny schemat.
        if r.random() < 0.5:
            podpory[1]['wBok'] = 'wolna'
    elif uklad == 'utwierdzona':
        podpory = [_podpora(0, 0, 'utwierdzenie'), _podpora(1, L)]
        if r.random() < 0.5:
            podpory[1]['wBok'] = 'utwierdzenie'
    elif uklad == 'przewieszona':
        podpory = [_podpora(0, round(0.15 * L, 1)), _podpora(1, L)]
    else:
        podpory = [_podpora(0, 0), _podpora(1, L)]
        if r.random() < 0.3:
            podpory[0]['wBok'] = 'utwierdzenie'
    zSila = nr % 3 == 0
    if zSila and len(podpory) > 1 and r.random() < 0.5:
        podpory[-1]['wzdluz'] = True

    kat = lambda: round(r.uniform(-90, 90), 1)
    obc = [_liniowe('q0', 'G', 0, L, *[round(r.uniform(4, 12), 2)] * 2) | {'kat': round(r.uniform(-25, 25), 1)}]
    for k in range(r.randint(1, 3)):
        if r.random() < 0.5:
            o = _sila(f'P{k}', r.choice(['G', 'A', 'wiatr']), round(r.uniform(0.15, 0.95) * L, 2), round(r.uniform(5, 30), 1)) | {'kat': kat()}
        else:
            a = round(r.uniform(0, 0.4) * L, 2)
            o = _liniowe(f'q{k + 1}', r.choice(['G', 'A', 'wiatr']), a, round(r.uniform(0.6, 1) * L, 2), round(r.uniform(0, 8), 2), round(r.uniform(1, 8), 2)) | {'kat': kat()}
        # Wysokość nad środkiem ścinania znamy bez dodatkowych założeń tylko w prostokącie.
        if p['ksztalt'] == 'prostokat' and r.random() < 0.6:
            o['wysokosc'] = r.choice([0, p['h'], p['h'] + 600])
        obc.append(o)
    if zSila:
        # Ściskanie w środku ciężkości albo ukośne cięgno. Zawsze stałe, żeby największa siła obliczeniowa była jednoznaczna: 1,35·G.
        x = L if len(podpory) == 1 else round(r.uniform(0.3, 1) * L, 2)
        obc.append(_sila('N', 'G', x, round(r.uniform(100, 500), 0)) | {'pochylenie': -90})
        if r.random() < 0.5:
            obc.append(_liniowe('n', 'G', 0, L, *[round(r.uniform(3, 15), 1)] * 2) | {'pochylenie': round(r.uniform(-85, -20), 1), 'kat': kat()})
    fi = r.choice([16, 20, 25])
    prety = [_grupa('d', 'dol', 1, r.randint(2, 4), fi, 0, L), _grupa('g', 'gora', 1, r.randint(2, 3), r.choice([12, 16]), 0, L)]
    if r.random() < 0.5:
        prety.append(_grupa('b', 'bok', 1, 2 * r.randint(1, 2), 12, 0, L))
    projekt = _projekt(f'P{nr:03d}', L, podpory, p, r.choice(['C25/30', 'C30/37', 'C40/50', 'C50/60']), 'B500SP', 'B500SP', prety,
                       [_strefa(1, 0, L, 8, 2, 150)], obc, ciezarWlasny=nr % 3 == 0 and r.random() < 0.5)
    if nr % 5 == 2:
        projekt['belka']['obrot'] = round(r.uniform(-30, 30), 1)
        # Ciężar pochylonej belki działa w środku ciężkości, a nie w środku ścinania, więc ją skręca. To sprawdza `srodekScinania`.
        projekt['ciezarWlasny'] = projekt['ciezarWlasny'] and p['ksztalt'] == 'prostokat'
    return projekt


# --- Statyka ---

@dataclass
class Skladowa:
    """Jedno obciążenie w osiach przekroju: składowe w górę, ku patrzącemu i w prawo, ramię skręcania i ramię siły podłużnej, m."""
    rodzaj: str
    polozenie: tuple[float, ...]
    wartosci: tuple[float, ...]
    y: float
    z: float
    x: float
    skret: float
    ramie: float


def skladowe(projekt: dict, Ac: float, yc: float) -> list[Skladowa]:
    obrot = projekt['belka'].get('obrot', 0)
    L = projekt['belka']['dlugosc']
    wynik = []
    obc = list(projekt['obciazenia'])
    if projekt['ciezarWlasny']:
        q = projekt['materialy']['ciezar'] * Ac / 1e6
        obc.append(_liniowe('wlasny', 'G', 0, L, q, q))
    for o in obc:
        fi, beta = math.radians(o.get('kat', 0) - obrot), math.radians(o.get('pochylenie', 0))
        dol, bok, wzdluz = math.cos(beta) * math.cos(fi), math.cos(beta) * math.sin(fi), math.sin(beta)
        wys = o.get('wysokosc')
        ramie = (wys - yc) / 1000 if wys is not None else 0.0
        polozenie, wartosci = ((o['x'],), (o['P'],)) if o['rodzaj'] == 'sila' else ((o['x1'], o['x2']), (o['q1'], o['q2']))
        wynik.append(Skladowa(o['rodzaj'], polozenie, wartosci, -dol, bok, wzdluz, dol * o['mimosrod'] / 1000 + bok * ramie, wzdluz * ramie))
    return wynik


def statyka(projekt: dict, obc: list[Skladowa], sztywnosci: tuple[float, float, float], x: np.ndarray) -> dict:
    """`sztywnosci` to E·I, E·I_bok i E·D w kNm² względem poziomej i pionowej osi przekroju."""
    I, Ib, D = sztywnosci
    # Osie główne: o tyle obracamy pręty PyNite wokół osi belki.
    alfa = 0.5 * math.atan2(2 * D, I - Ib) if D else 0.0
    c, s = math.cos(alfa), math.sin(alfa)
    Iz = I * c * c + Ib * s * s + 2 * D * s * c
    Iy = I * s * s + Ib * c * c - 2 * D * s * c
    L = projekt['belka']['dlugosc']
    podpory = projekt['belka']['podpory']
    xs = sorted({0.0, L, *(p['x'] for p in podpory)})
    m = FEModel3D()
    m.add_material('E1', 1.0, 1.0, 0.2, 0.0)
    m.add_section('S', 1e4, Iy, Iz, 1.0)
    for i, v in enumerate(xs):
        m.add_node(f'N{i}', v, 0, 0)
    for i in range(len(xs) - 1):
        m.add_member(f'M{i}', f'N{i}', f'N{i + 1}', 'E1', 'S', rotation=math.degrees(alfa))
    # Skręcanie rozłożone nie istnieje w PyNite, więc jak w `statyka.py` liczymy je jako rozciąganie tej samej belki.
    skret = _model(xs, [1.0] * (len(xs) - 1))
    wzdluz = {podpory[0]['id'], *(p['id'] for p in podpory if p.get('wzdluz'))}
    podparte = {p['x']: p for p in podpory}
    for i, v in enumerate(xs):
        p = podparte.get(v)
        bok = p and p.get('wBok', p['rodzaj'])
        m.def_support(f'N{i}', bool(p and p['id'] in wzdluz), p is not None, bool(p and bok != 'wolna'), i == 0,
                      bool(p and bok == 'utwierdzenie'), bool(p and p['rodzaj'] == 'utwierdzenie'))
        skret.def_support(f'N{i}', p is not None, True, True, True, True, True)
    for o in obc:
        if o.rodzaj == 'sila':
            i, lx = _podzial(xs, o.polozenie[0])
            P = o.wartosci[0]
            for kierunek, udzial in (('FY', o.y), ('FZ', o.z), ('FX', o.x)):
                if udzial:
                    m.add_member_pt_load(f'M{i}', kierunek, P * udzial, lx)
            if o.ramie:
                m.add_member_pt_load(f'M{i}', 'MZ', -P * o.ramie, lx)
            if o.skret:
                skret.add_member_pt_load(f'M{i}', 'Fx', P * o.skret, lx)
        else:
            assert o.ramie == 0, 'PyNite nie ma momentu rozłożonego'
            for i, a, b, od, do in _rozloz(xs, *o.polozenie, *o.wartosci):
                for kierunek, udzial in (('FY', o.y), ('FZ', o.z), ('FX', o.x)):
                    if udzial:
                        m.add_member_dist_load(f'M{i}', kierunek, a * udzial, b * udzial, od, do)
                if o.skret:
                    skret.add_member_dist_load(f'M{i}', 'Fx', a * o.skret, b * o.skret, od, do)
    m.analyze_linear(check_stability=False)
    skret.analyze_linear(check_stability=False)

    wynik = {k: np.zeros(len(x)) for k in ('M', 'V', 'N', 'T', 'Mbok', 'Vbok', 'ugiecie', 'ugiecieBok')}
    nr = np.array([_podzial(xs, v)[0] for v in x])
    for i in set(nr):
        maska = nr == i
        q = m.members[f'M{i}']
        lx = np.clip(x[maska] - xs[i], 0, q.L())
        n = len(lx)
        # Składowe na osiach głównych obracamy z powrotem na pion i bok.
        obroc = lambda a, b: (a * c - b * s, a * s + b * c)
        my, mz = obroc(q.moment_array('Mz', n, x_array=lx)[1], q.moment_array('My', n, x_array=lx)[1])
        fy, fz = obroc(q.shear_array('Fy', n, x_array=lx)[1], q.shear_array('Fz', n, x_array=lx)[1])
        dy, dz = obroc(q.deflection_array('dy', n, x_array=lx)[1], q.deflection_array('dz', n, x_array=lx)[1])
        wynik['M'][maska], wynik['Mbok'][maska] = -my, mz
        wynik['V'][maska], wynik['Vbok'][maska] = fy, -fz
        wynik['ugiecie'][maska], wynik['ugiecieBok'][maska] = -dy * 1000, dz * 1000
        # PyNite liczy ściskanie jako dodatnie.
        wynik['N'][maska] = -q.axial_array(n, x_array=lx)[1]
        wynik['T'][maska] = skret.members[f'M{i}'].axial_array(n, x_array=lx)[1]
    reakcje = []
    for p in podpory:
        w = m.nodes[f'N{xs.index(p["x"])}']
        t = skret.nodes[f'N{xs.index(p["x"])}']
        reakcje.append({'R': w.RxnFY['Combo 1'], 'Rbok': -w.RxnFZ['Combo 1'], 'wzdluz': -w.RxnFX['Combo 1'], 'T': t.RxnFX['Combo 1']})
    return {k: v.tolist() for k, v in wynik.items()} | {'reakcje': [{k: float(v) for k, v in r.items()} for r in reakcje]}


# --- Przekrój w dwóch kierunkach ---

def krzywa(sc: PrzekrojSc, N: float) -> list[tuple[float, float]]:
    """Nośność (M, M_bok) przy sile N [kN, ściskanie ujemne] i kolejnych kierunkach osi obojętnej. Beton w miejscu prętów wycięty."""
    kalkulator = sc._obliczeniowa(netto=True).section_calculator
    _, zc, yc, *_ = momenty_wielokata(sc.k.wielokat)
    punkty = []
    for k in range(KIERUNKI):
        # Przesunięcie o ułamek stopnia omija położenie osi dokładnie na krawędzi wielokąta.
        w = kalkulator.calculate_bending_strength(theta=2 * math.pi * k / KIERUNKI + 0.003, n=N * 1e3)
        # structuralcodes odnosi momenty do początku układu: m_y = ∫σy, m_z = -∫σz. My liczymy je względem środka ciężkości betonu.
        punkty.append(((-float(w.m_y) + N * 1e3 * yc) / 1e6, (-float(w.m_z) - N * 1e3 * zc) / 1e6))
    return punkty


def srodek_scinania(o: Obrys) -> float:
    """Wysokość środka ścinania nad spodem, mm, z rozwiązania skręcania swobodnego metodą elementów skończonych."""
    geo = Geometry(Polygon(o.wielokat))
    geo.create_mesh(mesh_sizes=[Polygon(o.wielokat).area / 1500])
    s = Section(geo)
    s.calculate_geometric_properties()
    s.calculate_warping_properties()
    return float(s.get_sc()[1])


def w_kierunku(punkty: list[tuple[float, float]], M: float, Mbok: float) -> float:
    """Długość wektora momentu na wielokącie z `krzywa` w kierunku (M, Mbok), kNm."""
    for (a, b), (c, d) in zip(punkty, punkty[1:] + punkty[:1]):
        wyzn = M * (d - b) - Mbok * (c - a)
        if abs(wyzn) < 1e-12:
            continue
        t = (Mbok * a - M * b) / wyzn
        u = (a * (d - b) - b * (c - a)) / wyzn
        if -1e-9 <= t <= 1 + 1e-9 and u > 0:
            return u * math.hypot(M, Mbok)
    raise AssertionError('kierunek poza wielokątem')


def rysa(cp: PrzekrojCp, prety: list[Pret], M: float, Mbok: float) -> dict:
    """Przekrój przez rysę, liniowo: największe rozciąganie pręta i największe ściskanie betonu, MPa."""
    sekcja = cp.krotkotrwala

    def stan(theta: float):
        w = sekcja.calculate_cracked_properties(theta=theta)
        v = (-math.sin(theta), math.cos(theta))
        m = v[0] * w.e_ixy_c_cr + v[1] * w.e_ixx_c_cr
        b = -(v[0] * w.e_iyy_c_cr + v[1] * w.e_ixy_c_cr)
        return w, v, m, b

    cel = math.atan2(Mbok, M)
    odchylka = lambda t: math.remainder(math.atan2(*stan(t)[:1:-1]) - cel, 2 * math.pi)
    katy = np.linspace(-math.pi, math.pi, 25) + 0.003
    wartosci = [odchylka(t) for t in katy]
    a, b = next((p, k) for p, k, f, g in zip(katy, katy[1:], wartosci, wartosci[1:]) if f * g <= 0 and abs(f - g) < math.pi)
    theta = brentq(odchylka, a, b, xtol=1e-10)
    w, v, m, _ = stan(theta)
    kappa = M * 1e6 / m if abs(math.cos(cel)) > 0.1 else Mbok * 1e6 / stan(theta)[3]
    sciskanie = lambda z, y: kappa * ((z - w.cx) * v[0] + (y - w.cy) * v[1])
    return {'stal': max(-ES * sciskanie(p.z, p.y) for p in prety), 'beton': cp.m.Ecm * max(sciskanie(z, y) for z, y in cp.k.wielokat)}


# --- Całość ---

def policz(nr: int) -> dict:
    projekt = belka(nr)
    p = projekt['przekroj']
    o = obrys(p)
    A, zc, yc, I, Ib, D = momenty_wielokata(o.wielokat)
    fck = klasa(projekt)
    fyk, k, eps_uk, _ = STALE['B500SP']
    par = projekt['parametry']
    mat = Materialy(fck, par['alfaCC'] * fck / par['gammaC'], fyk / par['gammaS'], k, eps_uk)
    L = projekt['belka']['dlugosc']
    # W dwuteowniku pręty leżą w półkach według osobnej reguły, więc sprawdzamy na nim samą statykę.
    zPretami = p['ksztalt'] != 'dwuteowy'
    prety = [q for g in rozmiesc(projekt | {'przekroj': {'ksztalt': 'prostokat', 'b': p.get('bw', p.get('b')), 'h': p['h']}}) for q in g] if zPretami else []
    rodzaj = 'statyka' if not zPretami else 'nosnosc' if any(q.get('pochylenie') for q in projekt['obciazenia']) else ['bez rys', 'z rysami'][nr % 2]

    skokowe = {q['x'] for q in [*projekt['belka']['podpory'], *projekt['obciazenia']] if 'x' in q} | {0.0, L}
    x = np.array([v for v in np.linspace(0, L, 41) if all(abs(v - s) > 0.01 for s in skokowe)])
    # Podział momentów na podpory zależy od sztywności samego betonu, a ugięcie belki bez rys liczy się z prętami.
    beton = tuple(mat.Ecm * v / 1e9 for v in (I, Ib, D))
    s = statyka(projekt, skladowe(projekt, A, yc), beton, x)
    wynik = {'id': projekt['nazwa'], 'rodzaj': rodzaj, 'projekt': projekt, 'prety': [[q.y, q.z] for q in prety], 'x': x.tolist(), 'krzywe': []}
    if p['ksztalt'] != 'prostokat':
        wynik['srodekScinania'] = srodek_scinania(o)
    if zPretami:
        sc = PrzekrojSc(o, tuple(prety), mat)
        wynik['krzywe'].append({'N': 0.0, 'punkty': krzywa(sc, 0.0)})
    if rodzaj in ('bez rys', 'z rysami'):
        # Skalujemy obciążenia, żeby belka na pewno nie miała rys albo na pewno je miała.
        W = [math.hypot(a, b) for a, b in zip(s['M'], s['Mbok'])]
        i = int(np.argmax(W))
        naj = [max(((-m * Ib - b * D) * (y - yc) + (b * I + m * D) * (z - zc)) * 1e6 / (I * Ib - D * D) for z, y in o.wielokat) for m, b in zip(s['M'], s['Mbok'])]
        nosnosc = w_kierunku(wynik['krzywe'][0]['punkty'], s['M'][i], s['Mbok'][i]) / W[i]
        razy = CZESC_RYSUJACEJ * mat.fctm / max(naj) if rodzaj == 'bez rys' else max(CZESC_NOSNOSCI * nosnosc, PONAD_RYSUJACY * mat.fctm / naj[i])
        for q in projekt['obciazenia']:
            for pole in ('P', 'q1', 'q2'):
                if pole in q:
                    q[pole] = float(f'{q[pole] * razy:.6g}')
        s = statyka(projekt, skladowe(projekt, A, yc), beton, x)
        if rodzaj == 'z rysami' and razy <= NAJWIECEJ * nosnosc:
            wynik['rysa'] = {'x': float(x[i])} | rysa(PrzekrojCp(o, tuple(prety), mat), prety, s['M'][i], s['Mbok'][i])
    if rodzaj == 'bez rys':
        _, _, _, It, Ibt, Dt = sprowadzony(o.wielokat, prety, mat.Ecm)
        zPretow = statyka(projekt, skladowe(projekt, A, yc), tuple(mat.Ecm * v / 1e9 for v in (It, Ibt, Dt)), x)
        s |= {k: zPretow[k] for k in ('ugiecie', 'ugiecieBok')}
    else:
        del s['ugiecie'], s['ugiecieBok']
    if rodzaj == 'nosnosc':
        # Największe ściskanie obliczeniowe. Wszystkie siły wzdłuż są stałe, więc γ_G,sup = 1,35. Szukamy go też w miejscach skoków.
        gesto = np.unique(np.concatenate([np.linspace(1e-6, L - 1e-6, 400), *[np.array([v - 1e-6, v + 1e-6]) for v in skokowe if 0 < v < L]]))
        N = 1.35 * min(statyka(projekt, skladowe(projekt, A, yc), beton, gesto)['N'])
        wynik['krzywe'].append({'N': N, 'punkty': krzywa(sc, N)})
    return wynik | {'statyka': s}


if __name__ == '__main__':
    t = time.time()
    with ProcessPoolExecutor(4) as pula:
        belki = list(pula.map(policz, range(LICZBA)))
    dane = {'biblioteki': {n: version(n) for n in ('PyNiteFEA', 'structuralcodes', 'concreteproperties', 'sectionproperties')}, 'ziarno': ZIARNO, 'belki': zaokraglij(belki)}
    (KATALOG / 'przestrzenne.json').write_text(json.dumps(dane, ensure_ascii=False, separators=(',', ':')) + '\n')
    ile = {r: sum(b['rodzaj'] == r for b in belki) for r in ('statyka', 'bez rys', 'z rysami', 'nosnosc')}
    print(f'{len(belki)} belek w {time.time() - t:.0f} s: {ile}')
