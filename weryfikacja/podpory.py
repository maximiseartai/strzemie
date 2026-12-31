"""Belki na wszystkich rodzajach podpór i z przegubami: 80 układów statycznie wyznaczalnych, 80 niewyznaczalnych i 80, które stać nie mogą.

Statyka z PyNite: sprężyny jako podpory sprężyste, przeguby, łyżwy i teleskopy jako zwolnienia na końcu pręta. O tym, czy układ stoi, decyduje
rząd macierzy więzi z numpy, liczony tu od nowa, a nie to, co mówi silnik.

Uruchomienie: `uv run podpory.py` w katalogu weryfikacja. Zapisuje `odniesienie/podpory.json`. Porównuje `porownaj-podpory.ts`.

Znaki jak w silniku: M > 0 rozciąga dół, V = dM/dx, N > 0 rozciąga, ugięcie i reakcja w pionie dodatnie przy obciążeniu w dół, moment podpory to
skok wykresu M przy przejściu w prawo, reakcja wzdłuż dodatnia przeciw sile pchającej w prawo.
"""

from __future__ import annotations

import json
import random
import time
from importlib.metadata import version
from pathlib import Path

import numpy as np
from Pynite import FEModel3D

from belki import _grupa, _liniowe, _projekt, _sila, _strefa
from oblicz import zaokraglij
from statyka import _podzial, _rozloz
from timoszenko import moze_byc_krotka, ugiecie, ze_scinaniem

ZIARNO = 19
ILE = 80
B, H = 0.3, 0.5
# Tablica 3.1 dla C30/37, wzór bez zaokrąglenia, kN/m².
ECM = 22e6 * 3.8**0.3
EI, EA = ECM * B * H**3 / 12, ECM * B * H
STRONA = 1e-9

Z, W = 'zablokowany', 'wolny'
RODZAJE = {
    'przegubowaNieprzesuwna': (Z, Z, W), 'przegubowaPrzesuwna': (Z, W, W), 'utwierdzenie': (Z, Z, Z), 'teleskop': (Z, W, Z), 'lyzwa': (W, Z, Z),
    'sprezysta': ('k', W, W), 'utwierdzenieSprezyste': (Z, Z, 'k'), 'obieSprezyny': ('k', 'k', 'k'),
}
PRZEGUBY = {'przegub': (False, False, True), 'przegubPrzesuwny': (False, True, True), 'lyzwa': (True, False, False), 'teleskop': (False, True, False)}


def podpora(r: random.Random, nr: int, x: float, rodzaj: str) -> dict:
    zakres = {'pion': (3, 5.5), 'wzdluz': (4, 6), 'obrot': (3, 5.5)}
    wiezy = {k: {'sztywnosc': round(10 ** r.uniform(*zakres[k]), 0)} if w == 'k' else w for k, w in zip(('pion', 'wzdluz', 'obrot'), RODZAJE[rodzaj])}
    return {'id': 'ABCDEFGH'[nr], 'x': x, 'wiezy': wiezy, 'blokujeSkrecanie': True, 'szerokosc': 250, 'osiadanie': round(r.uniform(-8, 12), 1) if r.random() < 0.2 else 0}


def przegub(nr: int, x: float, rodzaj: str) -> dict:
    return {'id': f'p{nr}', 'x': x, 'zwalnia': dict(zip(('pion', 'wzdluz', 'obrot'), PRZEGUBY[rodzaj]))}


def uklad(r: random.Random) -> tuple[float, list[dict], list[dict]]:
    """Podpory i przeguby bez pytania, czy to stoi. Miejsca co 10 cm, każde inne."""
    L = r.randint(30, 160) / 10
    wolne = [i / 10 for i in range(5, int(L * 10) - 4)]
    r.shuffle(wolne)
    osie = sorted({*([0.0] if r.random() < 0.85 else []), *([L] if r.random() < 0.75 else []), *(wolne.pop() for _ in range(r.choice([0, 0, 1, 1, 2, 3])))}) or [0.0]
    podpory = []
    for nr, x in enumerate(osie):
        na_koncu = x in (0.0, L)
        rodzaje = list(RODZAJE) if na_koncu else [k for k in RODZAJE if k != 'lyzwa']
        wagi = [2 if k.startswith('przegubowa') else 1 for k in rodzaje]
        podpory.append(podpora(r, nr, x, r.choices(rodzaje, wagi)[0]))
    return L, podpory, [przegub(i, wolne.pop(), r.choices(list(PRZEGUBY), [4, 2, 1, 1])[0]) for i in range(r.choice([0, 0, 1, 1, 2, 3]))]


def braki(L: float, podpory: list[dict], przeguby: list[dict]) -> tuple[int, int]:
    """Ile ruchów w poprzek i wzdłuż zostaje sztywnym częściom belki."""
    g = sorted(przeguby, key=lambda p: p['x'])
    konce = [0.0, *(p['x'] for p in g), L]
    t = len(konce) - 1
    ktora = lambda x: next(i for i in range(t) if konce[i] <= x <= konce[i + 1])
    poprzek, wzdluz = [], []
    w = lambda i, x, c=1.0: np.eye(1, 2 * t, 2 * i)[0] * c + np.eye(1, 2 * t, 2 * i + 1)[0] * c * x / L
    for p in podpory:
        i, wiezy = ktora(p['x']), p['wiezy']
        if wiezy['pion'] != W:
            poprzek.append(w(i, p['x']))
        if wiezy['obrot'] != W:
            poprzek.append(np.eye(1, 2 * t, 2 * i + 1)[0])
        if wiezy['wzdluz'] != W:
            wzdluz.append(np.eye(1, t, i)[0])
    for i, p in enumerate(g):
        z = p['zwalnia']
        if not z['pion']:
            poprzek.append(w(i, p['x']) - w(i + 1, p['x']))
        if not z['obrot']:
            poprzek.append(np.eye(1, 2 * t, 2 * i + 1)[0] - np.eye(1, 2 * t, 2 * i + 3)[0])
        if not z['wzdluz']:
            wzdluz.append(np.eye(1, t, i)[0] - np.eye(1, t, i + 1)[0])
    rzad = lambda m: np.linalg.matrix_rank(np.array(m), tol=1e-9) if m else 0
    return 2 * t - rzad(poprzek), t - rzad(wzdluz)


def stopien(podpory: list[dict], przeguby: list[dict]) -> int:
    """r - 3 - p, jak na wykładzie o belkach przegubowych."""
    return sum(v != W for p in podpory for v in p['wiezy'].values()) - 3 - sum(v for g in przeguby for v in g['zwalnia'].values())


def obciazenia(r: random.Random, L: float, wzdluz: bool) -> list[dict]:
    x = lambda: round(r.uniform(0.02, 0.98) * L, 2)
    obc = [_liniowe('g', 'G', 0, L, *[round(r.uniform(3, 15), 2)] * 2)]
    for k in range(r.randint(1, 3)):
        rodzaj = r.choice(['sila', 'liniowe', 'moment', 'podluzna' if wzdluz else 'sila'])
        if rodzaj == 'liniowe':
            a, b = sorted((x(), x()))
            if b - a > 0.2:
                obc.append(_liniowe(f'q{k}', 'G', a, b, round(r.uniform(-20, 40), 2), round(r.uniform(-20, 40), 2)))
        elif rodzaj == 'moment':
            obc.append({'id': f'm{k}', 'nazwa': '', 'dzialanie': 'G', 'rodzaj': 'moment', 'x': x(), 'M': round(r.uniform(-80, 80), 1)})
        else:
            obc.append(_sila(f'P{k}', 'G', x(), round(r.uniform(-60, 120), 1)) | ({'pochylenie': 90} if rodzaj == 'podluzna' else {}))
    return obc


def ugiecie_do_lyzwy(m: FEModel3D, projekt: dict, xs: list[float], i: int, lx: np.ndarray) -> np.ndarray:
    """Ugięcie pręta, który kończy się łyżwą, m.

    PyNite 3.4.0 ma tu dobre siły, ale ugięcie prowadzi do węzła za łyżwą, więc nie widać w nim przesunięcia. Lewy koniec jest z węzłem
    połączony na sztywno, więc całkujemy od niego krzywiznę M/EI z momentem z PyNite.
    """
    q = m.members[f'M{i}']
    L = q.L()
    skoki = [o['x'] - xs[i] for o in projekt['obciazenia'] if 'x' in o and 0 < o['x'] - xs[i] < L]
    t = np.unique(np.concatenate([np.linspace(0, L, 4001), lx, *[[s - STRONA, s + STRONA] for s in skoki]]))
    kappa = -q.moment_array('Mz', len(t), x_array=t)[1] / EI
    h = np.diff(t)
    wezel = m.nodes[f'N{i}']
    obrot = -wezel.RZ['Combo 1'] - np.concatenate([[0], np.cumsum(h * (kappa[1:] + kappa[:-1]) / 2)])
    w = -wezel.DY['Combo 1'] + np.concatenate([[0], np.cumsum(h * (obrot[1:] + obrot[:-1]) / 2)])
    return np.interp(lx, t, w)


def pynite(projekt: dict, x: np.ndarray, scinanie: bool = False) -> dict:
    if scinanie:
        with ze_scinaniem():
            return _pynite(projekt, x, True)
    return _pynite(projekt, x, False)


def _pynite(projekt: dict, x: np.ndarray, scinanie: bool) -> dict:
    belka = projekt['belka']
    L, podpory, przeguby = belka['dlugosc'], belka['podpory'], {g['x']: g['zwalnia'] for g in belka['przeguby']}
    xs = sorted({0.0, L, *(p['x'] for p in podpory), *przeguby})
    m = FEModel3D()
    m.add_material('E', ECM, ECM / 2.4, 0.2, 0.0)
    m.add_section('S', B * H, B**3 * H / 12, B * H**3 / 12, 1e-3)
    for i, v in enumerate(xs):
        m.add_node(f'N{i}', v, 0, 0)
    for i in range(len(xs) - 1):
        m.add_member(f'M{i}', f'N{i}', f'N{i + 1}', 'E', 'S')
    podparte = {p['x']: p for p in podpory}
    for i, v in enumerate(xs):
        p = podparte.get(v)
        w = p['wiezy'] if p else {'pion': W, 'wzdluz': W, 'obrot': W}
        m.def_support(f'N{i}', w['wzdluz'] == Z, w['pion'] == Z, True, True, True, w['obrot'] == Z)
        for kierunek, stopien_swobody in (('pion', 'DY'), ('wzdluz', 'DX'), ('obrot', 'RZ')):
            if isinstance(w[kierunek], dict):
                m.def_support_spring(f'N{i}', stopien_swobody, w[kierunek]['sztywnosc'])
        if p and p['osiadanie'] and w['pion'] == Z:
            m.def_node_disp(f'N{i}', 'DY', -p['osiadanie'] / 1000)
        if p and p['osiadanie'] and isinstance(w['pion'], dict):
            # Podstawa sprężyny schodzi o s, czyli ciągnie belkę w dół siłą k·s.
            m.add_node_load(f'N{i}', 'FY', -w['pion']['sztywnosc'] * p['osiadanie'] / 1000)
        if v in przeguby:
            z = przeguby[v]
            m.def_releases(f'M{i - 1}', Dxj=z['wzdluz'], Dyj=z['pion'], Rzj=z['obrot'])
    for o in projekt['obciazenia']:
        if o['rodzaj'] == 'liniowe':
            for i, a, b, od, do in _rozloz(xs, o['x1'], o['x2'], o['q1'], o['q2']):
                m.add_member_dist_load(f'M{i}', 'Fy', -a, -b, od, do)
        else:
            i, lx = _podzial(xs, o['x'])
            kierunek, wartosc = ('Mz', -o['M']) if o['rodzaj'] == 'moment' else ('Fx', o['P']) if o.get('pochylenie') else ('Fy', -o['P'])
            m.add_member_pt_load(f'M{i}', kierunek, wartosc, lx)
    m.analyze_linear(check_stability=False)
    wynik = {k: np.zeros(len(x)) for k in ('M', 'V', 'N', 'w')}
    nr = np.array([_podzial(xs, v)[0] for v in x])
    for i in set(nr):
        maska = nr == i
        q = m.members[f'M{i}']
        lx = np.clip(x[maska] - xs[i], 0, q.L())
        n = len(lx)
        wynik['M'][maska] = -q.moment_array('Mz', n, x_array=lx)[1]
        wynik['V'][maska] = q.shear_array('Fy', n, x_array=lx)[1]
        wynik['N'][maska] = -q.axial_array(n, x_array=lx)[1]
        zwolniony = przeguby.get(xs[i + 1], {}).get('pion')
        skoki = [o['x'] - xs[i] for o in projekt['obciazenia'] if 'x' in o]
        wynik['w'][maska] = (ugiecie(m, i, lx, skoki) if scinanie else ugiecie_do_lyzwy(m, projekt, xs, i, lx) if zwolniony else -q.deflection_array('dy', n, x_array=lx)[1]) * 1000
    reakcje = []
    for p in podpory:
        w = m.nodes[f'N{xs.index(p["x"])}']
        s = p['osiadanie'] / 1000 * p['wiezy']['pion']['sztywnosc'] if isinstance(p['wiezy']['pion'], dict) else 0
        reakcje.append({'R': w.RxnFY['Combo 1'] - s, 'M': -w.RxnMZ['Combo 1'], 'wzdluz': -w.RxnFX['Combo 1']})
    return {k: v.tolist() for k, v in wynik.items()} | {'reakcje': [{k: float(v) for k, v in q.items()} for q in reakcje]}


def projekt_belki(r: random.Random, nazwa: str, L: float, podpory: list[dict], przeguby: list[dict], wzdluz: bool) -> dict:
    p = _projekt(nazwa, L, podpory, {'ksztalt': 'prostokat', 'b': 300, 'h': 500}, 'C30/37', 'B500SP', 'B500SP',
                 [_grupa('d', 'dol', 1, 4, 20, 0, L), _grupa('g', 'gora', 1, 4, 20, 0, L)], [_strefa(1, 0, L, 8, 2, 150)], obciazenia(r, L, wzdluz), ciezarWlasny=False)
    p['belka']['przeguby'] = przeguby
    return p


def main() -> None:
    t = time.time()
    r = random.Random(ZIARNO)
    stoja, leza = [], []
    zostalo = {'wyznaczalne': ILE, 'niewyznaczalne': ILE}
    while any(zostalo.values()) or len(leza) < ILE:
        L, podpory, przeguby = uklad(r)
        poprzek, wzdluz = braki(L, podpory, przeguby)
        rodzaj = 'wyznaczalne' if stopien(podpory, przeguby) == 0 else 'niewyznaczalne'
        if poprzek and len(leza) < ILE:
            nr = f'M{len(leza) + 1:03d}'
            leza.append({'id': nr, 'brakuje': int(poprzek + wzdluz), 'chwiejny': bool(stopien(podpory, przeguby) >= 0), 'projekt': projekt_belki(r, nr, L, podpory, przeguby, False)})
        elif not poprzek and not wzdluz and zostalo[rodzaj]:
            zostalo[rodzaj] -= 1
            nr = f'S{len(stoja) + 1:03d}'
            p = projekt_belki(r, nr, L, podpory, przeguby, True)
            skoki = [q['x'] for q in (*podpory, *przeguby)] + [o['x'] for o in p['obciazenia'] if 'x' in o]
            # Lewa i prawa strona skoku różni się w obliczeniach o nanometr, a w pliku literą.
            punkty = sorted({*((s, q) for s in {*skoki, 0.0, L} for q in 'LP' if (s, q) not in ((0.0, 'L'), (L, 'P'))), *((round(v, 3), '') for v in np.linspace(0.05, 0.95, 10) * L if round(v, 3) not in skoki)})
            x = np.array([v + {'L': -STRONA, 'P': STRONA, '': 0}[q] for v, q in punkty])
            stoja.append({'id': nr, 'stopien': int(stopien(podpory, przeguby)), 'projekt': p, 'x': [v for v, _ in punkty], 'strona': [q for _, q in punkty], 'statyka': pynite(p, x), 'zeScinaniem': pynite(p, x, True) if moze_byc_krotka(L, [q['x'] for q in (*podpory, *przeguby)], H) else None})
    dane = {'biblioteki': {'PyNiteFEA': version('PyNiteFEA'), 'numpy': version('numpy')}, 'ziarno': ZIARNO, 'EI': EI, 'EA': EA, 'stoja': zaokraglij(stoja), 'leza': leza}
    (Path(__file__).parent / 'odniesienie' / 'podpory.json').write_text(json.dumps(dane, ensure_ascii=False, separators=(',', ':')) + '\n')
    wyznaczalne = sum(b['stopien'] == 0 for b in stoja)
    print(f'{len(stoja)} belek, które stoją ({wyznaczalne} statycznie wyznaczalnych), i {len(leza)}, które nie stoją, w {time.time() - t:.0f} s')


if __name__ == '__main__':
    main()
