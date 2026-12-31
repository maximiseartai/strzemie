"""Belka krótsza niż trzy wysokości jako tarcza, od nowa z tekstu normy (5.3.1(3), 6.5, 9.7) i zeszytu 240 DAfStb. Bez kodu silnika.

    cd weryfikacja && uv run tarcze.py

120 losowanych belek o jednym, dwóch i trzech krótkich przęsłach. Siły liczy metoda przemieszczeń z elementami Timoszenki, a najgorszy
układ to przegląd wszystkich kombinacji obciążeń stałych z większym i mniejszym współczynnikiem.
"""

import itertools
import json
import random
from pathlib import Path

import numpy as np

ZIARNO = 20261231
WYNIK = Path(__file__).parent / 'odniesienie' / 'tarcze.json'
GAMMA_G = (1.35, 1.0)
GAMMA_C, GAMMA_S, FYK = 1.4, 1.15, 500
FCK = {'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C40/50': 40}
ECM = {'C20/25': 30, 'C25/30': 31, 'C30/37': 33, 'C40/50': 35}
NA_PRZESLO = 120


def belka_timoszenki(wezly, podparte, liniowe, sily, EI, GA):
    """Momenty (dół rozciągany dodatnio) i siły poprzeczne z lewej i z prawej strony każdego węzła. kN, m."""
    n = len(wezly)
    K, F = np.zeros((2 * n, 2 * n)), np.zeros(2 * n)
    lokalne = []
    for i in range(n - 1):
        l = wezly[i + 1] - wezly[i]
        fi = 12 * EI / (GA * l * l)
        k = EI / (l**3 * (1 + fi)) * np.array([
            [12, 6 * l, -12, 6 * l], [6 * l, (4 + fi) * l * l, -6 * l, (2 - fi) * l * l],
            [-12, -6 * l, 12, -6 * l], [6 * l, (2 - fi) * l * l, -6 * l, (4 + fi) * l * l],
        ])
        f = liniowe * l * np.array([1 / 2, l / 12, 1 / 2, -l / 12])
        d = slice(2 * i, 2 * i + 4)
        K[d, d] += k
        F[d] += f
        lokalne.append((k, f))
    for w, P in sily:
        F[2 * w] += P
    wolne = [i for i in range(2 * n) if not (i % 2 == 0 and i // 2 in podparte)]
    u = np.zeros(2 * n)
    u[wolne] = np.linalg.solve(K[np.ix_(wolne, wolne)], F[wolne])
    M, V = np.zeros((n, 2)), np.zeros((n, 2))
    for i, (k, f) in enumerate(lokalne):
        s = k @ u[2 * i:2 * i + 4] - f
        M[i, 1], M[i + 1, 0] = s[1], -s[3]
        V[i, 1], V[i + 1, 0] = -s[0], s[2]
    return M, V


def ramie(h, L, uklad):
    """DAfStb, zeszyt 240: ramię sił w belce-ścianie."""
    if uklad == 'jedno':
        return 0.6 * L if h >= L else 0.3 * h * (3 - h / L)
    if uklad == 'skrajne':
        return 0.45 * L if h >= L else 0.5 * h * (1.9 - h / L)
    return 0.4 * L if h >= L else 0.5 * h * (1.8 - h / L)


def losuj(r, nr):
    h = 50 * r.randint(12, 50)
    ile = r.choice([1, 1, 2, 2, 3])
    przesla = [round(r.uniform(0.7, 2.6) * h / 1000, 2) for _ in range(ile)]
    k = r.randrange(ile)
    beton = r.choice(list(FCK))
    return {
        'id': f'T{nr}', 'h': h, 'b': 50 * r.randint(4, 10), 'beton': beton, 'przesla': przesla, 'podpora': 10 * r.randint(15, 40), 'g': round(r.uniform(20, 600), 1),
        'sila': {'przeslo': k, 'czesc': round(r.uniform(0.25, 0.75), 2), 'P': round(r.uniform(50, 1500))} if r.random() < 0.5 else None,
        'dol': {'liczba': r.randint(2, 6), 'srednica': r.choice([16, 20, 25])}, 'gora': {'liczba': r.randint(2, 6), 'srednica': r.choice([12, 16, 20])},
        'strzemiona': {'srednica': r.choice([8, 10, 12]), 'rozstaw': 50 * r.randint(2, 8)},
    }


def policz(p):
    h, b = p['h'], p['b']
    osie = [0.0, *itertools.accumulate(p['przesla'])]
    L = osie[-1]
    P = p['sila'] and {'x': osie[p['sila']['przeslo']] + p['sila']['czesc'] * p['przesla'][p['sila']['przeslo']], 'P': p['sila']['P']}
    punkty = {round(a + (z - a) * i / NA_PRZESLO, 9) for a, z in itertools.pairwise(osie) for i in range(NA_PRZESLO + 1)} | ({round(P['x'], 9)} if P else set())
    wezly = np.array(sorted(punkty))
    gdzie = lambda x: int(np.argmin(np.abs(wezly - x)))
    podparte = [gdzie(x) for x in osie]
    E = ECM[p['beton']] * 1e6
    EI, GA = E * b * h**3 / 12e12, E / 2.4 * 5 / 6 * b * h / 1e6
    czesci = [belka_timoszenki(wezly, podparte, p['g'], [], EI, GA)] + ([belka_timoszenki(wezly, podparte, 0, [(gdzie(P['x']), P['P'])], EI, GA)] if P else [])
    kombinacje = list(itertools.product(GAMMA_G, repeat=len(czesci)))
    stany = [tuple(sum(g * c[k] for g, c in zip(wsp, czesci)) for k in (0, 1)) for wsp in kombinacje]
    Mmin = np.min([m for m, _ in stany], axis=0)

    def najwiekszy(a, z):
        """Największy moment na odcinku, także tam, gdzie siła poprzeczna przechodzi przez zero między węzłami."""
        naj = 0
        for (g, *_), (m, v) in zip(kombinacje, stany):
            naj = max(naj, m[a:z + 1].max())
            for i in range(a, z):
                if v[i, 1] > 0 > v[i + 1, 0]:
                    naj = max(naj, m[i, 1] + v[i, 1]**2 / (2 * g * p['g']))
        return naj

    Vabs = np.max([np.abs(v) for _, v in stany], axis=0)

    fck = FCK[p['beton']]
    fcd, fyd, ni = fck / GAMMA_C, FYK / GAMMA_S, 1 - fck / 250
    pole = {s: p[s]['liczba'] * np.pi * p[s]['srednica']**2 / 4 for s in ('dol', 'gora')}
    n = len(p['przesla'])
    sciag, krzyzulec, kotwione = [], [], []
    for k, l in enumerate(1000 * v for v in p['przesla']):
        a, z = podparte[k], podparte[k + 1]
        ciagle = [k > 0, k < n - 1]
        z_dol = ramie(h, l, ('jedno', 'skrajne', 'srodkowe')[sum(ciagle)])
        M_dol = najwiekszy(a, z)
        sciag.append(M_dol * 1e6 / (z_dol * pole['dol'] * fyd))
        for strona, w in enumerate((a, z)):
            V, druga = Vabs[w, 1 - strona], Vabs[w, strona]
            z_t, M_gora, u = z_dol, 0, 0
            if ciagle[strona]:
                obok = 1000 * p['przesla'][k + (1 if strona else -1)]
                # Belka do trzech przęseł nie ma podpór środkowych innych niż pierwsza pośrednia.
                z_gora = ramie(h, (l + obok) / 2, 'skrajne')
                M_gora = max(0, -Mmin[w].min())
                sciag.append(M_gora * 1e6 / (z_gora * pole['gora'] * fyd))
                z_t = min(z_dol, z_gora)
                # Rys. 6.26: nad podporą pośrednią dolny pas jest ściskany, więc węzeł ma wysokość, która mieści jego siłę.
                u = 1e6 * M_gora / z_gora / (b * ni * fcd)
            else:
                druga = 0
                kotwione.append(M_dol * 1000 / z_dol)
            odleglosc = min(max(1000 * (M_dol + M_gora) / V, l / 4), l)
            a1 = p['podpora'] * V / (V + druga)
            strzemion = 2 * np.pi * p['strzemiona']['srednica']**2 / 4 / p['strzemiona']['rozstaw'] * fyd
            # Strzemiona podwieszają część siły, więc krzyżulec nie musi leżeć bardziej płasko, niż wynika z (6.8), ani stać bardziej stromo niż 45°.
            cot = min(odleglosc / z_t, max(1, 1000 * V / (strzemion * z_t)))
            sin = 1 / np.hypot(1, cot)
            krzyzulec.append(1000 * V / (sin * (a1 * sin + u * cot * sin) * b))
    s = p['strzemiona']
    return {
        **p, 'dlugosc': L, 'osie': osie, 'silaX': P and P['x'],
        'wyniki': {
            'momentNadPodpora': float(max(0, -Mmin[podparte[1:-1]].min())) if n > 1 else 0, 'sciag': float(max(sciag)), 'krzyzulec': float(max(krzyzulec)), 'granicaKrzyzulca': 0.6 * ni * fcd,
            'granicaWezla': 0.85 * ni * fcd, 'kotwione': [float(v) for v in kotwione], 'siatka': max(0.001 * b * 1000, 150), 'strzemiona': np.pi * s['srednica']**2 / 4 * 1000 / s['rozstaw'], 'odstep': min(2 * b, 300),
        },
    }


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    belki = [policz(losuj(r, i + 1)) for i in range(120)]
    q, l, ei, ga = 100, 2.0, 5e5, 2e6
    M, _ = belka_timoszenki(np.linspace(0, 2 * l, 41), [0, 20, 40], q, [], ei, ga)
    assert abs(-M[20, 0] / (q * l * l / 8 / (1 + 3 * ei / (ga * l * l))) - 1) < 1e-9, 'moment nad podporą dwóch przęseł z wzoru zamkniętego'
    WYNIK.write_text(json.dumps({'ziarno': ZIARNO, 'belki': belki}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{len(belki)} belek, {sum(len(b["przesla"]) for b in belki)} krótkich przęseł, zapisane w {WYNIK.name}')
