"""Moment nad podporą pośrednią według 5.3.2.2(3) i (4), od nowa z tekstu normy. Bez kodu silnika.

    cd weryfikacja && uv run lico.py

100 losowanych belek ciągłych. Siły liczy metoda przemieszczeń z węzłami w licach, a najgorszy układ to przegląd wszystkich
kombinacji 6.10a i 6.10b, każdej z osobna: moment w licu, moment w osi mniejszy o F·t/8 i 65% pełnego utwierdzenia z osobnej belki
o rozpiętości w świetle. Silnik szuka układu inaczej i pełne utwierdzenie bierze z pola wykresu momentów.
"""

import itertools
import json
import random
from pathlib import Path

import numpy as np

ZIARNO = 20261230
WYNIK = Path(__file__).parent / 'odniesienie' / 'lico.json'
GAMMA_G, GAMMA_Q, KSI = 1.35, 1.5, 0.85
PSI0 = {'A': 0.7, 'E': 1.0}
H = 500


def rozwiaz(wezly, liniowe, sily, zamkniete, obroty, sprezyny=()):
    """Belka Bernoulliego, EI = 1. Zwraca momenty w węzłach (z lewej, z prawej) i reakcje pionowe. Obciążenie w dół dodatnie.

    liniowe: (a, b, qa, qb), sily: (x, P), zamkniete: węzły podparte w pionie, obroty: węzły bez obrotu, sprezyny: (węzeł, k)
    """
    n = len(wezly)
    K, F = np.zeros((2 * n, 2 * n)), np.zeros(2 * n)
    lokalne = []
    for i in range(n - 1):
        l = wezly[i + 1] - wezly[i]
        k = np.array([[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]]) / l**3
        f = np.zeros(4)
        for a, b, qa, qb in liniowe:
            p, q = max(a, wezly[i]), min(b, wezly[i + 1])
            if q - p < 1e-12:
                continue
            assert abs(p - wezly[i]) < 1e-9 and abs(q - wezly[i + 1]) < 1e-9
            w = lambda x: qa + (qb - qa) * (x - a) / (b - a)
            w1, w2 = w(p), w(q)
            # Siły węzłowe zastępcze od obciążenia trapezowego, w dół.
            f += l * np.array([(7 * w1 + 3 * w2) / 20, l * (3 * w1 + 2 * w2) / 60, (3 * w1 + 7 * w2) / 20, -l * (2 * w1 + 3 * w2) / 60])
        d = slice(2 * i, 2 * i + 4)
        K[d, d] += k
        F[d] += f
        lokalne.append((k, f))
    for x, P in sily:
        F[2 * int(np.argmin(np.abs(wezly - x)))] += P
    for w, s in sprezyny:
        K[2 * w + 1, 2 * w + 1] += s
    stale = [2 * w for w in zamkniete] + [2 * w + 1 for w in obroty]
    wolne = [i for i in range(2 * n) if i not in stale]
    u = np.zeros(2 * n)
    u[wolne] = np.linalg.solve(K[np.ix_(wolne, wolne)], F[wolne])
    # Przemieszczenie w dół, więc moment rozciągający dół to -EI·w''.
    lewe, prawe = np.zeros(n), np.zeros(n)
    for i, (k, f) in enumerate(lokalne):
        s = k @ u[2 * i:2 * i + 4] - f
        prawe[i], lewe[i + 1] = s[1], -s[3]
    if n > 1:
        lewe[0], prawe[-1] = prawe[0], lewe[-1]
    reakcje = {w: F[2 * w] - K[2 * w] @ u for w in zamkniete}
    return lewe, prawe, reakcje


def losuj(r, nr):
    przesel = r.choice([2, 2, 3, 3, 4])
    lewy, prawy = (round(r.uniform(0.8, 2), 2) if r.random() < 0.25 else 0 for _ in range(2))
    osie = [lewy]
    for _ in range(przesel):
        osie.append(round(osie[-1] + r.uniform(3, 8), 2))
    L = round(osie[-1] + prawy, 2)
    podpory = []
    for i, x in enumerate(osie):
        posrednia = 0 < x < L
        podpory.append({
            'x': x, 'szerokosc': r.choice([150, 250, 350, 500, 800]), 'zespolona': posrednia and r.random() < 0.5,
            # Słup, który hamuje obrót, w kNm/rad.
            'obrot': round(10 ** r.uniform(3, 5)) if posrednia and r.random() < 0.2 else 0,
        })
    g = [round(r.uniform(3, 25), 1) for _ in range(2)]
    sila = {'x': round(r.uniform(0.5, L - 0.5), 1), 'P': round(r.uniform(10, 120), 1)} if r.random() < 0.5 else None
    if sila and any(abs(sila['x'] - p['x']) < 1e-9 for p in podpory):
        sila['x'] = round(sila['x'] + 0.1, 1)
    return {'id': f'M{nr:03d}', 'L': L, 'podpory': podpory, 'g': g, 'q': round(r.uniform(5, 40), 1), 'kategoria': r.choice(['A', 'E']), 'sila': sila}


def sztywnosc(b, h, Ecm):
    return Ecm * 1e6 * b * h**3 / 12


def skrajna(p):
    return min(p['szerokosc'], H)


def policz(b, EI):
    L, podpory, sila = b['L'], b['podpory'], b['sila']
    osie = [p['x'] for p in podpory]
    posrednie = [i for i, p in enumerate(podpory) if min(p['x'], L - p['x']) > (p['szerokosc'] - skrajna(p) / 2) / 1000]
    lica = {}
    for i, p in enumerate(podpory):
        sasiednie = [osie[j] for j in (i - 1, i + 1) if 0 <= j < len(osie)]
        pol = min([(skrajna(p) if i not in posrednie else p['szerokosc']) / 2000] + [abs(x - p['x']) / 2 for x in sasiednie])
        lica[i] = (p['x'] - pol, p['x'] + pol)
    wezly = {0.0, L, *osie, *([sila['x']] if sila else [])}
    for i in posrednie:
        a, c = lica[i]
        wezly |= {a, (a + osie[i]) / 2, (c + osie[i]) / 2, c}
    wezly = np.array(sorted(round(w, 9) for w in wezly))
    wezly = wezly[np.insert(np.diff(wezly) > 1e-7, 0, True)]
    nr = lambda x: int(np.argmin(np.abs(wezly - x)))
    q_g = lambda a, c: (a, c, b['g'][0] + (b['g'][1] - b['g'][0]) * a / L, b['g'][0] + (b['g'][1] - b['g'][0]) * c / L)
    granice = sorted({0.0, L, *osie})
    czesci = list(zip(granice[:-1], granice[1:]))
    stale = [([q_g(0, L)], [])] + ([([], [(sila['x'], sila['P'])])] if sila else [])
    zmienne = [([(a, c, b['q'], b['q'])], []) for a, c in czesci]
    przypadki = stale + zmienne
    pion, sprezyny = [nr(x) for x in osie], [(nr(p['x']), p['obrot'] / EI) for p in podpory if p['obrot']]

    # Belka ciągła i osobno każde przęsło w świetle, od każdego obciążenia ze współczynnikiem 1.
    ciagla = [rozwiaz(wezly, pocietne(lin, wezly), s, pion, [], sprezyny) for lin, s in przypadki]
    utwierdzenia = {}
    for i in posrednie:
        for znak in (-1, 1):
            j = i + znak
            if not 0 <= j < len(osie):
                continue
            a, c = (lica[i][1], lica[j][0]) if znak > 0 else (lica[j][1], lica[i][0])
            przegub = not 0 <= j + znak < len(osie) and not podpory[j]['obrot']
            siatka = np.array(sorted({a, c, *([sila['x']] if sila and a < sila['x'] < c else [])}))
            wartosci = []
            for lin, s in przypadki:
                obroty = [0, len(siatka) - 1]
                if przegub:
                    obroty.remove(len(siatka) - 1 if znak > 0 else 0)
                lewe, prawe, _ = rozwiaz(siatka, pocietne(lin, siatka), [(x, P) for x, P in s if a < x < c], [0, len(siatka) - 1], obroty)
                wartosci.append(prawe[0] if znak > 0 else lewe[-1])
            utwierdzenia[i, znak] = np.array(wartosci)

    psi0 = PSI0[b['kategoria']]
    wspolczynniki = np.array([
        [*(gora if k else 1.0 for k in ktore), *(zmienny if d else 0.0 for d in dziala)]
        for gora, zmienny in ((GAMMA_G, GAMMA_Q * psi0), (KSI * GAMMA_G, GAMMA_Q))
        for ktore in itertools.product((0, 1), repeat=len(stale)) for dziala in itertools.product((0, 1), repeat=len(zmienne))
    ])
    najgorszy = lambda v: max(0.0, float(-(wspolczynniki @ v).min()))
    wynik = []
    for i in posrednie:
        p, (a, c), x = podpory[i], lica[i], osie[i]
        t = c - a
        M = lambda w, strona: np.array([k[strona][nr(w)] for k in ciagla])
        R = np.array([k[2][nr(x)] for k in ciagla])
        w_osi = max(najgorszy(M(x, 0)), najgorszy(M(x, 1)))
        o = {'x': x, 'wOsi': w_osi}
        if p['zespolona'] or p['obrot']:
            strony = [(-1, a, 0), (1, c, 1)]
            lico = [najgorszy(M(w, s)) for _, w, s in strony]
            najmniej = [0.65 * najgorszy(utwierdzenia[i, z]) if (i, z) in utwierdzenia else 0.0 for z, _, _ in strony]
            o |= {'zasada': 'lico', 'lico': max(lico), 'najmniej': max(najmniej), 'przyjety': max(map(max, zip(lico, najmniej))), 'wLicach': [max(q) for q in zip(lico, najmniej)]}
        else:
            # Reakcja rozłożona równo na szerokości t: w odległości s od osi zmniejsza moment o F·(t/2 - s)²/(2t), a w osi o F·t/8.
            o |= {'zasada': 'wierzcholek', 'przyjety': najgorszy(M(x, 0) + R * t / 8), 'wLicach': [najgorszy(M(a, 0)), najgorszy(M(c, 1))],
                  'wPolowie': [najgorszy(M((a + x) / 2, 0) + R * t / 32), najgorszy(M((c + x) / 2, 1) + R * t / 32)]}
        wynik.append(o)
    return wynik


def pocietne(liniowe, wezly):
    """Obciążenia rozłożone podzielone w węzłach siatki i przycięte do niej."""
    czesci = []
    for a, b, qa, qb in liniowe:
        q = lambda x: qa + (qb - qa) * (x - a) / (b - a)
        for p, k in zip(wezly[:-1], wezly[1:]):
            s, e = max(a, p), min(b, k)
            if e - s > 1e-9:
                czesci.append((p, k, q(p), q(k)))
    return czesci


def zaokraglij(v):
    if isinstance(v, dict):
        return {k: zaokraglij(w) for k, w in v.items()}
    if isinstance(v, (list, tuple)):
        return [zaokraglij(w) for w in v]
    return float(f'{v:.9g}') if isinstance(v, float) else v


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    # Belka 300 × 500 z C30/37. Sztywność liczy się tylko przy sprężynach na obrót.
    EI = sztywnosc(0.3, H / 1000, 32.8366)
    belki = [losuj(r, i + 1) for i in range(100)]
    for b in belki:
        b['momenty'] = policz(b, EI)
    WYNIK.write_text(json.dumps(zaokraglij({'EI': EI, 'belki': belki}), ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    print(f"{len(belki)} belek, {sum(len(b['momenty']) for b in belki)} podpór pośrednich")
