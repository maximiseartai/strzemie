"""Rysy od spodu stopy: 200 losowych stóp płaskich i schodkowych policzonych niezależnie od silnika.

Odpór gruntu to płaszczyzna z N/A i M/W, bo losowane stopy dociskają całą podstawą. Moment w przekroju to suma po paskach wspornika. Oś obojętna przekroju
z rysą i oba momenty bezwładności to sumy po paskach co 0,25 mm. Pełzanie, rozstaw i szerokość rys są przepisane od nowa z załącznika B i z 7.3.4.

Uruchomienie w katalogu weryfikacja: `uv run rysy_stopy.py`, kilka sekund. Zapisuje `odniesienie/rysy-stopy.json`. Porównuje `porownaj-rysy-stopy.ts`.
Stopa w m, słup i pręty w mm, siły w kN i kNm, naprężenia w MPa.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np

ZIARNO = 731
ILE = 200
PASEK = 0.25
ES = 200_000


def losuj(r: random.Random, nr: int) -> dict:
    L, B, h = round(r.uniform(1.4, 4.0), 2), round(r.uniform(1.4, 4.0), 2), round(r.uniform(0.3, 0.6), 2)
    stopnie = [{'L': L, 'B': B, 'h': h}]
    if nr % 3 == 0:
        stopnie.append({'L': round(r.uniform(0.5, 0.7) * L, 2), 'B': round(r.uniform(0.5, 0.7) * B, 2), 'h': round(r.uniform(0.25, 0.4), 2)})
    slup = {'L': r.randrange(250, 451, 50), 'B': r.randrange(250, 451, 50)}
    V = r.uniform(180, 420) * L * B
    G, Q, psi2 = round(0.65 * V, 1), round(0.35 * V, 1), r.choice([0, 0.3, 0.6, 0.8, 1])
    e = [r.uniform(-0.08, 0.08), r.uniform(-0.08, 0.08)]
    M = lambda P: {'L': round(P * e[0] * L, 1), 'B': round(P * e[1] * B, 1)}
    pret = lambda: {'liczba': r.randint(8, 26), 'srednica': r.choice([12, 16, 20])}
    return {'id': f'R{nr:03d}', 'stopnie': stopnie, 'slup': slup, 'otulina': r.choice([40, 50, 60]), 'dolem': r.choice('LB'), 'L': pret(), 'B': pret(), 'wGlebi': nr % 2 == 0, 'fck': r.choice([20, 25, 30, 40]),
            'stale': {'V': G, 'M': M(G)}, 'zmienne': {'V': Q, 'M': M(Q)}, 'psi2': psi2}


def moment(d: dict, k: str, x: float, strona: int, V: float, M: dict) -> float:
    """Odpór od siły ze słupa na pasku szerokości całej stopy. Ciężar stopy i gruntu niczego nie zgina."""
    w = 'B' if k == 'L' else 'L'
    dl, szer = d['stopnie'][0][k], d['stopnie'][0][w]
    brzeg = strona * dl / 2
    n = 4000
    u = x + (brzeg - x) * (np.arange(n) + 0.5) / n
    q = V / (dl * szer) + 12 * M[k] * u / (szer * dl**3)
    return float(np.sum(q * szer * np.abs(u - x)) * abs(brzeg - x) / n)


def przekroj(d: dict, k: str, stopien: int) -> tuple[np.ndarray, np.ndarray, float]:
    w = 'B' if k == 'L' else 'L'
    h = sum(s['h'] for s in d['stopnie'][: stopien + 1]) * 1e3
    y = np.arange(PASEK / 2, h, PASEK)
    granice = np.cumsum([s['h'] * 1e3 for s in d['stopnie']])
    b = np.array([s[w] * 1e3 for s in d['stopnie']])[np.searchsorted(granice, y)]
    return y, b, h


def pelzanie(fcm: float, h0: float, RH: float = 50, t0: float = 28) -> float:
    a1, a2 = ((35 / fcm) ** 0.7, (35 / fcm) ** 0.2) if fcm > 35 else (1, 1)
    return (1 + (1 - RH / 100) / (0.1 * h0 ** (1 / 3)) * a1) * a2 * 16.8 / math.sqrt(fcm) / (0.1 + t0**0.2)


def rysa(d: dict, k: str, stopien: int, M: float) -> tuple[float, float]:
    y, b, h = przekroj(d, k, stopien)
    pret, w = d[k], 'B' if k == 'L' else 'L'
    fi, As = pret['srednica'], pret['liczba'] * math.pi * pret['srednica'] ** 2 / 4
    a = d['otulina'] + (0 if d['dolem'] == k else d[w]['srednica']) + fi / 2
    fcm = d['fck'] + 8
    fctm, Ecm = 0.3 * d['fck'] ** (2 / 3), 22_000 * (fcm / 10) ** 0.3
    szer = d['stopnie'][0][w] * 1e3
    alfa = ES * (1 + pelzanie(fcm, szer * h / (szer + h))) / Ecm
    # Moment statyczny ściskanych pasków ma równać się momentowi prętów. Suma od góry maleje, gdy oś idzie w górę.
    osie = y + PASEK / 2
    S = np.array([np.sum(b[i + 1:] * PASEK * (y[i + 1:] - o)) - alfa * As * (o - a) for i, o in enumerate(osie)])
    i = int(np.argmax(S < 0))
    os = osie[i - 1] + PASEK * S[i - 1] / (S[i - 1] - S[i])
    nad = y > os
    I = np.sum(b[nad] * PASEK * (y[nad] - os) ** 2) + alfa * As * (os - a) ** 2
    sigma = alfa * M * 1e6 * (os - a) / I
    hc = min(2.5 * a, os / 3, h / 2)
    if a > hc:
        # Pręty leżą ponad pasem, który miałyby trzymać, więc przy krawędzi nic nie zagęszcza rys, (7.14).
        return sigma, 1.3 * os * sigma / ES * os / (os - a)
    odstep = (szer - 2 * d['otulina'] - fi) / (pret['liczba'] - 1)
    zasieg = 5 * (a - fi / 2 + fi / 2)
    ro = As / (min(szer, (pret['liczba'] - 1) * odstep + zasieg) * hc)
    s = 1.3 * os if odstep > zasieg else 3.4 * (a - fi / 2) + 0.425 * 0.8 * 0.5 * fi / ro
    eps = max(sigma - 0.4 * fctm / ro * (1 + ES / Ecm * ro), 0.6 * sigma) / ES
    return sigma, s * eps


def policz(d: dict) -> dict | None:
    G, Q = d['stale'], d['zmienne']
    stan = lambda q: (G['V'] + q * Q['V'], {k: G['M'][k] + q * Q['M'][k] for k in 'LB'})
    wynik = {}
    for k in 'LB':
        najgorsza = {'w': 0.0, 'sigma': 0.0}
        for stopien in range(len(d['stopnie'])):
            slup = stopien == len(d['stopnie']) - 1
            bok = d['slup'][k] / 1e3 if slup else d['stopnie'][stopien + 1][k]
            y, b, h = przekroj(d, k, stopien)
            srodek = np.sum(b * y) / np.sum(b)
            Mcr = 0.3 * d['fck'] ** (2 / 3) * np.sum(b * PASEK * (y - srodek) ** 2) / srodek / 1e6
            for strona in (1, -1):
                x = strona * bok * (0.35 if slup and d['wGlebi'] else 0.5)
                if abs(moment(d, k, x, strona, *stan(1)) / Mcr - 1) < 1e-3:
                    return None
                if moment(d, k, x, strona, *stan(1)) <= Mcr:
                    continue
                sigma, w = rysa(d, k, stopien, moment(d, k, x, strona, *stan(d['psi2'])))
                if w > najgorsza['w']:
                    najgorsza = {'w': w, 'sigma': sigma}
        wynik[k] = najgorsza
    return wynik


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    dobre = []
    for nr in range(2 * ILE):
        d = losuj(r, nr)
        w = policz(d)
        if w is not None and len(dobre) < ILE:
            dobre.append({**d, 'wynik': {k: {n: float(f'{v:.7g}') for n, v in q.items()} for k, q in w.items()}})
    assert len(dobre) == ILE, len(dobre)
    plik = Path(__file__).parent / 'odniesienie' / 'rysy-stopy.json'
    plik.write_text(json.dumps(dobre, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{ILE} stóp, zarysowanych kierunków {sum(w['wynik'][k]['w'] > 0 for w in dobre for k in 'LB')}, schodkowych {sum(len(w['stopnie']) > 1 for w in dobre)}")
