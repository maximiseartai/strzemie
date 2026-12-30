"""Statyka belki z dwóch niezależnych solverów: PyNite (główny) i anastruct (kontrola M i V).

Jednostki: m, kN, kNm, kN/m², m⁴. Znaki jak w silniku: M > 0 rozciąga dół, V = dM/dx, ugięcie w dół dodatnie, R w górę dodatnia.
T to wewnętrzny moment skręcający. Kontrakt silnika nie ustala jego znaku, więc porównanie dopuszcza jeden wspólny znak.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from Pynite import FEModel3D

STRONA = 1e-9  # m, przesunięcie, którym odróżniamy lewą i prawą stronę skoku


@dataclass
class Rozwiazanie:
    x: np.ndarray
    M: np.ndarray
    V: np.ndarray
    T: np.ndarray
    f: np.ndarray
    reakcje: list[dict]


def obciazenia(projekt: dict, wsp: dict[str, float] | None = None, q_wlasny: float = 0.0) -> list[dict]:
    """Obciążenia pomnożone przez współczynnik swojego oddziaływania. Ciężar własny dochodzi jako równomierne G."""
    L = projekt['belka']['dlugosc']
    wynik = [{'rodzaj': 'liniowe', 'x1': 0.0, 'x2': L, 'q1': q_wlasny, 'q2': q_wlasny, 'mimosrod': 0.0}] if q_wlasny else []
    for o in projekt['obciazenia']:
        w = 1.0 if wsp is None else wsp[o['dzialanie']]
        if w == 0:
            continue
        wynik.append({k: (v * w if k in ('P', 'q1', 'q2', 'M', 'T', 't1', 't2') else v) for k, v in o.items()})
    return wynik


def _podzial(xs: list[float], x: float) -> tuple[int, float]:
    for i in range(len(xs) - 1):
        if x < xs[i + 1] - 1e-12 or i == len(xs) - 2:
            return i, x - xs[i]
    raise AssertionError


def _rozloz(xs: list[float], x1: float, x2: float, a: float, b: float):
    """Obciążenie trapezowe pocięte na pręty modelu."""
    for i in range(len(xs) - 1):
        p, k = max(x1, xs[i]), min(x2, xs[i + 1])
        if k - p > 1e-9:
            w = lambda x: a + (b - a) * (x - x1) / (x2 - x1)
            yield i, w(p), w(k), p - xs[i], k - xs[i]


def _model(xs: list[float], EI: list[float]) -> FEModel3D:
    m = FEModel3D()
    m.add_material('EI1', 1.0, 1.0, 0.2, 0.0)
    for i, x in enumerate(xs):
        m.add_node(f'N{i}', x, 0, 0)
    for i in range(len(xs) - 1):
        # E = 1, więc sztywność wchodzi wprost jako moment bezwładności.
        m.add_section(f'S{i}', EI[i], EI[i], EI[i], EI[i])
        m.add_member(f'M{i}', f'N{i}', f'N{i + 1}', 'EI1', f'S{i}')
    return m


def pynite(projekt: dict, obc: list[dict], EI: float | tuple[list[float], list[float]], x: np.ndarray) -> Rozwiazanie:
    """`EI` to stała albo (węzły, sztywność kolejnych odcinków)."""
    L = projekt['belka']['dlugosc']
    podpory = projekt['belka']['podpory']
    xs = sorted({0.0, L, *(p['x'] for p in podpory), *(EI[0] if isinstance(EI, tuple) else [])})
    srodki = [(a + b) / 2 for a, b in zip(xs, xs[1:])]
    if isinstance(EI, tuple):
        sztywnosci = [EI[1][min(int(np.searchsorted(EI[0], s)) - 1, len(EI[1]) - 1)] for s in srodki]
    else:
        sztywnosci = [EI] * len(srodki)
    m = _model(xs, sztywnosci)
    # Skręcanie rozłożone nie istnieje w PyNite. Równanie skręcania swobodnego GJ·φ'' = -t ma postać EA·u'' = -n,
    # więc liczymy je jako rozciąganie tej samej belki: siła osiowa to moment skręcający.
    skret = _model(xs, [1.0] * len(srodki))

    wezel = {xv: f'N{i}' for i, xv in enumerate(xs)}
    podparte = {p['x']: p for p in podpory}
    for xv, n in wezel.items():
        p = podparte.get(xv)
        utw = p is not None and p['rodzaj'] == 'utwierdzenie'
        m.def_support(n, xv == xs[0], p is not None, True, True, True, utw)
        if p is not None and p['osiadanie']:
            m.def_node_disp(n, 'DY', -p['osiadanie'] / 1000)
        skret.def_support(n, p is not None and p['blokujeSkrecanie'], True, True, True, True, True)

    jest_skret = False
    for o in obc:
        match o['rodzaj']:
            case 'sila':
                i, lx = _podzial(xs, o['x'])
                m.add_member_pt_load(f'M{i}', 'Fy', -o['P'], lx)
                if o['mimosrod']:
                    jest_skret = True
                    skret.add_member_pt_load(f'M{i}', 'Fx', o['P'] * o['mimosrod'] / 1000, lx)
            case 'moment':
                i, lx = _podzial(xs, o['x'])
                m.add_member_pt_load(f'M{i}', 'Mz', -o['M'], lx)
            case 'skrecajacy':
                i, lx = _podzial(xs, o['x'])
                jest_skret = True
                skret.add_member_pt_load(f'M{i}', 'Fx', o['T'], lx)
            case 'liniowe':
                for i, a, b, p, k in _rozloz(xs, o['x1'], o['x2'], o['q1'], o['q2']):
                    m.add_member_dist_load(f'M{i}', 'Fy', -a, -b, p, k)
                    if o['mimosrod']:
                        jest_skret = True
                        e = o['mimosrod'] / 1000
                        skret.add_member_dist_load(f'M{i}', 'Fx', a * e, b * e, p, k)
            case 'skrecajace_liniowe':
                jest_skret = True
                for i, a, b, p, k in _rozloz(xs, o['x1'], o['x2'], o['t1'], o['t2']):
                    skret.add_member_dist_load(f'M{i}', 'Fx', a, b, p, k)
            case inny:
                raise ValueError(f'nieobsługiwane obciążenie {inny}')
    m.analyze_linear(check_stability=False)
    if jest_skret:
        skret.analyze_linear(check_stability=False)

    M, V, T, f = (np.zeros(len(x)) for _ in range(4))
    nr = np.array([_podzial(xs, v)[0] for v in x])
    for i in set(nr):
        maska = nr == i
        pret = m.members[f'M{i}']
        lx = np.clip(x[maska] - xs[i], 0, pret.L())
        M[maska] = -pret.moment_array('Mz', len(lx), x_array=lx)[1]
        V[maska] = pret.shear_array('Fy', len(lx), x_array=lx)[1]
        f[maska] = -pret.deflection_array('dy', len(lx), x_array=lx)[1] * 1000
        if jest_skret:
            T[maska] = skret.members[f'M{i}'].axial_array(len(lx), x_array=lx)[1]
    reakcje = []
    for p in podpory:
        n = m.nodes[wezel[p['x']]]
        t = skret.nodes[wezel[p['x']]].RxnFX['Combo 1'] if jest_skret and p['blokujeSkrecanie'] else 0.0
        reakcje.append({'idPodpory': p['id'], 'x': p['x'], 'R': float(n.RxnFY['Combo 1']),
                        'M': float(n.RxnMZ['Combo 1']) if p['rodzaj'] == 'utwierdzenie' else 0.0, 'T': float(t)})
    return Rozwiazanie(x, M, V, T, f, reakcje)


def anastruct_mv(projekt: dict, obc: list[dict], EI: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """M i V na końcach elementów z anastruct. Bez osiadań (biblioteka nie ma wymuszonych przemieszczeń)."""
    from anastruct import SystemElements

    L = projekt['belka']['dlugosc']
    podpory = projekt['belka']['podpory']
    wezly = {0.0, L, *(p['x'] for p in podpory)}
    for o in obc:
        wezly |= {o['x']} if 'x' in o else {o['x1'], o['x2']}
    if all(abs(L / 2 - w) > 1e-6 for w in wezly):
        wezly.add(L / 2)  # bez tego w belce jednoprzęsłowej porównywalibyśmy tylko zera na końcach
    xs = sorted(wezly)
    s = SystemElements(EI=EI, EA=EI * 1e3)
    for a, b in zip(xs, xs[1:]):
        s.add_element(location=[[a, 0], [b, 0]])
    nr = {x: i + 1 for i, x in enumerate(xs)}
    pierwsza = True
    for p in podpory:
        if p['rodzaj'] == 'utwierdzenie':
            s.add_support_fixed(nr[p['x']])
        elif pierwsza:
            s.add_support_hinged(nr[p['x']])
        else:
            s.add_support_roll(nr[p['x']])
        pierwsza = False
    # anastruct nie sumuje obciążeń na jednym elemencie ani węźle, więc sumujemy je tutaj.
    q = np.zeros((len(xs) - 1, 2))
    P, Mz = np.zeros(len(xs)), np.zeros(len(xs))
    for o in obc:
        if o['rodzaj'] == 'liniowe':
            for i, a, b, _, _ in _rozloz(xs, o['x1'], o['x2'], o['q1'], o['q2']):
                q[i] += (a, b)
        elif o['rodzaj'] == 'sila':
            P[nr[o['x']] - 1] += o['P']
        elif o['rodzaj'] == 'moment':
            Mz[nr[o['x']] - 1] += o['M']
    for i, (a, b) in enumerate(q):
        if a or b:
            s.q_load(q=[-a, -b], element_id=i + 1, direction='element')
    for i in range(len(xs)):
        if P[i]:
            s.point_load(node_id=i + 1, Fy=-P[i])
        if Mz[i]:
            s.moment_load(node_id=i + 1, Tz=-Mz[i])
    s.solve()
    x_out, M, V = [], [], []
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        e = s.get_element_results(element_id=i + 1, verbose=True)
        for x, j in ((a + STRONA, 0), (b - STRONA, -1)):
            x_out.append(x)
            # Znaki anastruct są odwrotne do naszych.
            M.append(-e['M'][j])
            V.append(-e['Q'][j])
    return np.array(x_out), np.array(M), np.array(V)
