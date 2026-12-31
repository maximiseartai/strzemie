"""Obwiednia kombinacji całej ramy policzona drugi raz: siły z PyNite, a kombinacje wypisane wszystkie, bez wybierania.

Ramy losuje ten plik. Kombinacje 6.10a, 6.10b i 6.10, współczynniki ψ₀, przechył θ i siły θ·N są tu zapisane od nowa z norm
PN-EN 1990 (A1.2, tablica A1.1) i PN-EN 1992-1-1 (5.2), nie przepisane z silnika.

    cd weryfikacja/uklady && uv run obwiednia.py       # zapisuje obwiednia.json, ok. 7 s
    npx tsx weryfikacja/uklady/porownaj-obwiednia.ts   # z katalogu głównego
"""

from __future__ import annotations

import itertools
import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import numpy as np

ZIARNO = 20261231
RAM = 40
MIEJSC = 11
E = 33e6  # C30/37, kN/m²
BETON = 25.0  # kN/m³
PSI0 = {'B': 0.7, 'E': 1.0, 'snieg': 0.5, 'wiatr': 0.6}
Z, W = 'zablokowany', 'wolny'


def losuj(r: random.Random, nr: int) -> dict:
    """Rama ze słupami w pionie i ryglami, z których najwyższy może mieć spadek. Przypadki jak w projekcie: stałe, użytkowe, śnieg, wiatr."""
    nawy, pietra = r.choice([(1, 1), (1, 2), (2, 1), (2, 2), (3, 1)])
    x = [0.0, *itertools.accumulate(round(r.uniform(4, 9), 2) for _ in range(nawy))]
    y = [0.0, *itertools.accumulate(round(r.uniform(3, 5), 2) for _ in range(pietra))]
    spadek = r.choice([0, 0.35])
    w = lambda i, j: f'{"ABCD"[i]}{j}'
    wezly = []
    for j in range(pietra + 1):
        for i in range(nawy + 1):
            q = {'id': w(i, j), 'x': round(x[i], 2), 'y': round(y[j] + (spadek * i if j == pietra else 0), 2), 'z': 0}
            if j == 0:
                q['podpora'] = {'wiezy': {'x': Z, 'y': Z, 'z': Z, 'wokolX': Z, 'wokolY': Z, 'wokolZ': r.choice([Z, Z, W])}}
            wezly.append(q)
    slupy = [{'id': f'S{w(i, j + 1)}', 'od': w(i, j), 'do': w(i, j + 1), 'przekroj': 'slup', 'material': 'beton'} for j in range(pietra) for i in range(nawy + 1)]
    rygle = [{'id': f'R{w(i, j)}', 'od': w(i, j), 'do': w(i + 1, j), 'przekroj': 'rygiel', 'material': 'beton'} for j in range(1, pietra + 1) for i in range(nawy)]
    gdzie = {q['id']: np.array([q['x'], q['y']]) for q in wezly}
    L = {p['id']: float(np.linalg.norm(gdzie[p['do']] - gdzie[p['od']])) for p in slupy + rygle}
    ob: list[dict] = []

    def rowne(przypadek: str, p: dict, q: float, **reszta: object) -> None:
        ob.append({'id': f'{przypadek}-{p["id"]}', 'przypadek': przypadek, 'rodzaj': 'liniowe', 'prety': [p['id']], 'x1': 0, 'x2': L[p['id']], 'q1': round(q, 2), 'q2': round(q, 2), **reszta})

    dach = [p for p in rygle if p['od'].endswith(str(pietra))]
    for p in rygle:
        rowne('STA2', p, r.uniform(5, 30))
        if p not in dach or pietra == 1:
            rowne('EKSP', p, r.uniform(5, 40))
    s = r.uniform(3, 8)
    for i, p in enumerate(dach):
        for id_, ile in (('SN1', 1), ('SN2', 1 if i % 2 else 0.5), ('SN3', 0.5 if i % 2 else 1)):
            rowne(id_, p, s * ile, naRzut=True)
        for id_ in ('WIATR1', 'WIATR2'):
            rowne(id_, p, -r.uniform(1, 6), wzgledem='preta')
    for p in slupy:
        if p['od'][0] in ('A', 'ABCD'[nawy]):
            lewy = p['od'][0] == 'A'
            rowne('WIATR1', p, r.uniform(1, 5) * (1 if lewy else 0.6), pochylenie=90)
            rowne('WIATR2', p, r.uniform(1, 5) * (0.6 if lewy else 1), pochylenie=-90)
    uzytkowe = r.choice(['B', 'E'])
    hs, hr = r.choice([400, 500]), r.choice([500, 700])
    przechyl = r.choice([None, 'norma', 'zajecia'])
    return {
        'rodzaj': 'uklad', 'wersja': 1, 'nazwa': f'Rama {nr}', 'ruchy': ['x', 'y', 'wokolZ'], 'wezly': wezly, 'prety': slupy + rygle,
        'materialy': [{'id': 'beton', 'rodzaj': 'wlasny', 'E': E / 1e3, 'ciezar': BETON}],
        'przekroje': [{'id': n, 'rodzaj': 'wlasny', 'A': 30 * h / 10, 'I': 30 * (h / 10) ** 3 / 12, 'h': h, 'b': 300} for n, h in (('slup', hs), ('rygiel', hr))],
        'przypadki': [
            {'id': 'STA1', 'nazwa': 'Ciężar', 'dzialanie': 'G', 'ciezarWlasny': True}, {'id': 'STA2', 'nazwa': 'Stałe', 'dzialanie': 'G'}, {'id': 'EKSP', 'nazwa': 'Użytkowe', 'dzialanie': uzytkowe},
            *({'id': f'SN{k}', 'nazwa': f'Śnieg {k}', 'dzialanie': 'snieg', 'grupa': 'snieg'} for k in (1, 2, 3)), *({'id': f'WIATR{k}', 'nazwa': f'Wiatr {k}', 'dzialanie': 'wiatr', 'grupa': 'wiatr'} for k in (1, 2)),
        ],
        'obciazenia': ob, 'obwiednia': {'kombinacja': r.choice(['6.10ab', '6.10ab', '6.10']), **({'przechyl': przechyl} if przechyl else {})},
    }


def policz(u: dict) -> dict:
    from Pynite import FEModel3D

    gdzie = {q['id']: np.array([q['x'], q['y']], float) for q in u['wezly']}
    przekroj = {s['id']: s for s in u['przekroje']}
    m = FEModel3D()
    m.add_material('m', E, E / 2.4, 0.2, 0)
    for s in u['przekroje']:
        m.add_section(s['id'], s['A'] * 1e-4, s['I'] * 1e-8, s['I'] * 1e-8, s['I'] * 1e-8)
    for q in u['wezly']:
        m.add_node(q['id'], q['x'], q['y'], 0)
        v = q.get('podpora', {}).get('wiezy')
        # Rama jest płaska: węzły nie wychodzą z płaszczyzny.
        m.def_support(q['id'], bool(v), bool(v), True, True, True, bool(v) and v['wokolZ'] == Z)
    dl = {}
    for p in u['prety']:
        m.add_member(p['id'], p['od'], p['do'], 'm', p['przekroj'])
        dl[p['id']] = float(np.linalg.norm(gdzie[p['do']] - gdzie[p['od']]))
    pret = {p['id']: p for p in u['prety']}

    # Części, o których kombinacja decyduje osobno. Każdy rygiel z użytkowym jest własną częścią, śnieg i wiatr działają w całości.
    czesci: dict[str, list[tuple[str, float, float]]] = {}
    czesci['STA1'] = [(p['id'], 0.0, -BETON * przekroj[p['przekroj']]['A'] * 1e-4) for p in u['prety']]
    for o in u['obciazenia']:
        p = pret[o['prety'][0]]
        os = (gdzie[p['do']] - gdzie[p['od']]) / dl[p['id']]
        if o.get('wzgledem') == 'preta':
            # W dół przekroju, prostopadle do osi pręta idącego w prawo.
            k = np.array([os[1], -os[0]])
        else:
            kat = math.radians(o.get('pochylenie', 0))
            k = np.array([math.sin(kat), -math.cos(kat)])
        q = o['q1'] * (abs(os[0]) if o.get('naRzut') else 1)
        nazwa = f'EKSP {p["id"]}' if o['przypadek'] == 'EKSP' else o['przypadek']
        czesci.setdefault(nazwa, []).append((p['id'], q * k[0], q * k[1]))
    for nazwa, lista in czesci.items():
        for id_, qx, qy in lista:
            for os, q in (('FX', qx), ('FY', qy)):
                if q:
                    m.add_member_dist_load(id_, os, q, q, 0, dl[id_], case=nazwa)
        m.add_load_combo(nazwa, {nazwa: 1})
    wolne = [q['id'] for q in u['wezly'] if 'podpora' not in q]
    # Siła 1 kN w bok w każdym węźle: z tych odpowiedzi składa się przechył.
    for id_ in wolne:
        m.add_node_load(id_, 'FX', 1, case=f'H {id_}')
        m.add_load_combo(f'H {id_}', {f'H {id_}': 1})
    m.analyze_linear(check_stability=False)

    def sily(stan: str) -> np.ndarray:
        """Po kolei pręty, a w nich N, V i M w `MIEJSC` równych odstępach. N dodatnie rozciąga, dodatnie M rozciąga dół przekroju."""
        w = []
        for p in u['prety']:
            t = m.members[p['id']]
            x = np.linspace(0, dl[p['id']], MIEJSC)
            N = -np.asarray(t.axial_array(MIEJSC, stan, x))[1]
            V = np.asarray(t.shear_array('Fy', MIEJSC, stan, x))[1]
            M = -np.asarray(t.moment_array('Mz', MIEJSC, stan, x))[1]
            w += [N, V, M]
        return np.array(w)

    nazwy = list(czesci)
    S = {n: sily(n) for n in nazwy}
    H1 = {id_: sily(f'H {id_}') for id_ in wolne}
    slupy = [i for i, p in enumerate(u['prety']) if p['id'].startswith('S')]
    numer = {p['id']: i for i, p in enumerate(u['prety'])}

    # 5.2(5): θ = θ₀·α_h·α_m.
    wys = max(q['y'] for q in u['wezly'] if 'podpora' not in q)
    slupow = len({q['id'][0] for q in u['wezly']})
    sposob = u['obwiednia'].get('przechyl')
    alfa_h = min(1.0, max(2 / 3, 2 / math.sqrt(wys)))
    theta = 0 if sposob is None else 1 / 200 * (1 if sposob == 'zajecia' else alfa_h * math.sqrt(0.5 * (1 + 1 / slupow)))

    def od_przechylu(n: str) -> np.ndarray:
        """Głowica pochylonego słupa dostaje θ·N w bok, a jego podstawa tyle samo w drugą stronę. N ściskające dodatnie, średnie na słupie."""
        sila = dict.fromkeys(wolne, 0.0)
        for i in slupy:
            p = u['prety'][i]
            N = -float(np.mean(S[n][3 * i][[0, -1]]))
            for w, znak in ((p['do'], 1), (p['od'], -1)):
                if w in sila:
                    sila[w] += znak * theta * N
        return sum((v * H1[w] for w, v in sila.items()), np.zeros_like(S[n]))

    D = {n: od_przechylu(n) for n in nazwy}
    ab = u['obwiednia']['kombinacja'] == '6.10ab'
    uzytkowe = next(p['dzialanie'] for p in u['przypadki'] if p['id'] == 'EKSP')
    grupa = {n: 'uzytkowe' if n.startswith('EKSP') else 'snieg' if n.startswith('SN') else 'wiatr' if n.startswith('WIATR') else 'stale' for n in nazwy}
    psi = {'uzytkowe': PSI0[uzytkowe], 'snieg': PSI0['snieg'], 'wiatr': PSI0['wiatr']}
    eksp = [n for n in nazwy if grupa[n] == 'uzytkowe']
    wiersze = []
    for G, wiodaca in [(1.35, None), *((0.85 * 1.35, w) for w in psi)] if ab else [(1.35, w) for w in psi]:
        ile = lambda n: 1.5 * (1 if grupa[n] == wiodaca else psi[grupa[n]])
        for ciezkie in itertools.product([1.0, G], repeat=2):
            for q in itertools.product([0, 1], repeat=len(eksp)):
                for s in (None, 'SN1', 'SN2', 'SN3'):
                    for w in (None, 'WIATR1', 'WIATR2'):
                        c = dict(zip(('STA1', 'STA2'), ciezkie)) | {n: b * ile(n) for n, b in zip(eksp, q)} | {n: ile(n) for n in (s, w) if n}
                        wiersze.append([c.get(n, 0) for n in nazwy])
    C = np.array(wiersze)
    ksztalt = S[nazwy[0]].shape
    wszystkie = [C @ np.array([(S[n] + z * D[n]).ravel() for n in nazwy]) for z in ((0, 1, -1) if theta else (0,))]
    dol, gora = np.min([w.min(axis=0) for w in wszystkie], axis=0), np.max([w.max(axis=0) for w in wszystkie], axis=0)
    zaokr = lambda t: [[round(float(v), 4) for v in w] for w in t.reshape(ksztalt)]
    assert set(numer) == set(pret)
    return {'uklad': u, 'theta': theta, 'kombinacji': len(C) * len(wszystkie), 'min': zaokr(dol), 'max': zaokr(gora)}


def main() -> None:
    r = random.Random(ZIARNO)
    ramy = [losuj(r, i + 1) for i in range(RAM)]
    with ProcessPoolExecutor(max_workers=4) as pula:
        wynik = list(pula.map(policz, ramy))
    plik = Path(__file__).with_name('obwiednia.json')
    plik.write_text(json.dumps({'biblioteka': f'PyNite {version("PyNiteFEA")}', 'ziarno': ZIARNO, 'miejsc': MIEJSC, 'ramy': wynik}, ensure_ascii=False) + '\n')
    print(f'{len(wynik)} ram, {sum(w["kombinacji"] for w in wynik)} kombinacji, {plik.stat().st_size // 1024} kB')


if __name__ == '__main__':
    main()
