"""Połączenie słupa ze stopą: 120 losowych stóp policzonych niezależnie od silnika.

Pole docisku to część przekroju słupa, która po odbiciu względem punktu siły dalej leży w słupie. Liczy je siatka punktów, tak samo dla prostokąta i koła.
Nośność słupa i styku to suma po siatce włókien z wykresem paraboliczno-prostokątnym. Oś obojętną znajduje przegląd zwężany, a najmniejszy nacisk betonu
i kierunek osi połowienie. Rozszczepienie, zakotwienie i zakład są przepisane od nowa z 6.5.3(3), 8.4 i 8.7.

Uruchomienie w katalogu weryfikacja: `uv run slup_na_stopie.py`, około pół minuty. Zapisuje `odniesienie/slup-na-stopie.json`. Porównuje `porownaj-slup-na-stopie.ts`.
Stopa w m, słup i pręty w mm, siły w kN i kNm, naprężenia w MPa. Wewnątrz N i mm.
"""

from __future__ import annotations

import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ZIARNO = 3112
ILE = 120
WLOKIEN = 90
GESTO = 2000
GAMMA_C, GAMMA_S, FYK, ES = 1.4, 1.15, 500, 200_000
FYD = FYK / GAMMA_S
EPS_C2, EPS_CU2 = 0.002, 0.0035


def losuj(r: random.Random, nr: int) -> dict:
    """Co trzeci słup jest okrągły, co drugi zginany w dwóch kierunkach, co czwarty ma mały mimośród."""
    kolo = nr % 3 == 0
    srednica = r.choice([12, 16, 20, 25])
    c = {'L': r.randrange(250, 601, 50), 'B': r.randrange(250, 601, 50)}
    if kolo:
        c['B'] = c['L']
    slup = {'ksztalt': 'kolo', 'srednica': c['L']} if kolo else {'ksztalt': 'prostokat', **c}
    prety = {'liczba': r.randint(6, 12)} if kolo else {'wzdluzB': r.randint(2, 4), 'wzdluzL': r.randint(2, 4)}
    L, B, h = (round(r.uniform(1.2, 3.5), 2), round(r.uniform(1.2, 3.5), 2), round(r.uniform(0.35, 1.0), 2))
    fck, fck_slupa = r.choice([20, 25, 30]), r.choice([25, 30, 40, 50])
    pole = math.pi * c['L'] ** 2 / 4 if kolo else c['L'] * c['B']
    N = round(r.uniform(0.15, 0.95) * pole * fck_slupa / GAMMA_C / 1e3, 1)
    mimosrod = r.uniform(0.02, 0.1) if nr % 4 == 0 else r.uniform(0.1, 0.45)
    kat = r.uniform(0.15, math.pi / 2 - 0.15) if nr % 2 == 0 else r.choice([0, math.pi / 2])
    M = {'L': round(N * mimosrod * c['L'] / 1e3 * math.cos(kat), 1), 'B': round(N * mimosrod * c['B'] / 1e3 * math.sin(kat), 1)}
    przesuniecie = {k: round(r.uniform(-0.3, 0.3) * (w - c[k] / 1e3), 3) if nr % 5 == 0 else 0.0 for k, w in (('L', L), ('B', B))}
    return {'id': f'P{nr:03d}', 'stopa': {'L': L, 'B': B, 'h': h, 'przesuniecie': przesuniecie, 'otulina': r.choice([40, 50]), 'siatka': r.choice([12, 16, 20])}, 'slup': slup, 'prety': {**prety, 'srednica': srednica},
            'otulina': 35, 'strzemie': 8, 'fck': fck, 'fckSlupa': fck_slupa, 'N': N, 'M': M}


def przekroj(d: dict) -> dict:
    """Włókna betonu i pręty w osiach stopy, x wzdłuż L, y wzdłuż B, od środka słupa."""
    s, p = d['slup'], d['prety']
    kolo = s['ksztalt'] == 'kolo'
    a, b = (s['srednica'], s['srednica']) if kolo else (s['L'], s['B'])
    x, y = np.meshgrid((np.arange(WLOKIEN) + 0.5) / WLOKIEN * a - a / 2, (np.arange(WLOKIEN) + 0.5) / WLOKIEN * b - b / 2)
    x, y = x.ravel(), y.ravel()
    if kolo:
        w = np.hypot(x, y) < a / 2
        x, y = x[w], y[w]
    pole = math.pi * a * a / 4 if kolo else a * b
    do_preta = d['otulina'] + d['strzemie'] + p['srednica'] / 2
    if kolo:
        katy = 2 * math.pi * np.arange(p['liczba']) / p['liczba']
        # Pierwszy pręt leży na dole przekroju słupa, a w stopie to strona dodatnich L.
        prety = np.array([[(a / 2 - do_preta) * math.cos(t), (a / 2 - do_preta) * math.sin(t)] for t in katy])
    else:
        xs, ys = np.linspace(-a / 2 + do_preta, a / 2 - do_preta, p['wzdluzL']), np.linspace(-b / 2 + do_preta, b / 2 - do_preta, p['wzdluzB'])
        prety = np.array([[u, v] for i, u in enumerate(xs) for j, v in enumerate(ys) if i in (0, len(xs) - 1) or j in (0, len(ys) - 1)])
    return {'x': x, 'y': y, 'dA': pole / len(x), 'pole': pole, 'prety': prety, 'As1': math.pi * p['srednica'] ** 2 / 4, 'kolo': kolo, 'a': a, 'b': b}


def beton(eps: np.ndarray, f: float) -> np.ndarray:
    return f * np.where(eps <= 0, 0.0, 1 - (1 - np.minimum(eps, EPS_C2) / EPS_C2) ** 2)


def stan(q: dict, f: float, fsc: float, kat: float, osie: np.ndarray) -> dict:
    """Siły przy odkształceniach granicznych dla wielu wysokości strefy ściskanej naraz."""
    nx, ny = math.cos(kat), math.sin(kat)
    s, sp = q['x'] * nx + q['y'] * ny, q['prety'] @ np.array([nx, ny])
    gora = q['a'] / 2 if q['kolo'] else (q['a'] * abs(nx) + q['b'] * abs(ny)) / 2
    H, x = 2 * gora, osie[:, None]
    skala = np.where(x <= H, EPS_CU2 / x, EPS_C2 / np.maximum(x - (1 - EPS_C2 / EPS_CU2) * H, 1e-9))
    eps, epsp = skala * (x - (gora - s)), skala * (x - (gora - sp))
    sc = beton(eps, f)
    ss = np.clip(ES * epsp, -FYD, fsc) - beton(epsp, f)
    Fc, Fs = sc * q['dA'], ss * q['As1']
    return {'N': Fc.sum(1) + Fs.sum(1), 'ML': Fc @ q['x'] + Fs @ q['prety'][:, 0], 'MB': Fc @ q['y'] + Fs @ q['prety'][:, 1], 'Fc': Fc.sum(1), 'cx': Fc @ q['x'], 'cy': Fc @ q['y'], 'eps': epsp.min(1)}


def przy_sile(q: dict, f: float, fsc: float, kat: float, N: float) -> dict | None:
    od, do = 1.0, 40 * max(q['a'], q['b'])
    for _ in range(5):
        osie = np.geomspace(od, do, 28)
        w = stan(q, f, fsc, kat, osie)
        i = int(np.searchsorted(w['N'], N))
        if i == 0 or i == len(osie):
            return None
        od, do = osie[i - 1], osie[i]
    t = (N - w['N'][i - 1]) / (w['N'][i] - w['N'][i - 1])
    return {k: (1 - t) * v[i - 1] + t * v[i] for k, v in w.items()}


def nosnosc(q: dict, f: float, fsc: float, N: float, M: tuple[float, float]) -> dict | None:
    """Moment graniczny w kierunku M przy sile N. None = sama siła jest za duża."""
    kier = math.atan2(M[1], M[0])
    if min(abs(M[0]), abs(M[1])) == 0:
        w = przy_sile(q, f, fsc, kier, N)
        return w and {**w, 'MRd': math.hypot(w['ML'], w['MB'])}
    od, do = kier - math.pi / 2 + 1e-3, kier + math.pi / 2 - 1e-3
    for _ in range(18):
        srodek = (od + do) / 2
        w = przy_sile(q, f, fsc, srodek, N)
        if w is None:
            return None
        if w['ML'] * M[1] - w['MB'] * M[0] > 0:
            od = srodek
        else:
            do = srodek
    return {**w, 'MRd': math.hypot(w['ML'], w['MB'])}


def pole_docisku(q: dict, ex: float, ey: float) -> float:
    x, y = np.meshgrid((np.arange(GESTO) + 0.5) / GESTO * q['a'] - q['a'] / 2, (np.arange(GESTO) + 0.5) / GESTO * q['b'] - q['b'] / 2)
    w_slupie = lambda u, v: np.hypot(u, v) < q['a'] / 2 if q['kolo'] else (np.abs(u) < q['a'] / 2) & (np.abs(v) < q['b'] / 2)
    return float((w_slupie(x, y) & w_slupie(2 * ex - x, 2 * ey - y)).mean() * q['a'] * q['b'])


def boki_docisku(q: dict, ex: float, ey: float, pole: float) -> tuple[float, float]:
    if not q['kolo']:
        return q['a'] - 2 * abs(ex), q['b'] - 2 * abs(ey)
    wezszy = q['a'] - 2 * math.hypot(ex, ey)
    return (wezszy, pole / wezszy) if abs(ex) >= abs(ey) else (pole / wezszy, wezszy)


def policz(d: dict) -> dict | None:
    q, s = przekroj(d), d['stopa']
    N, M = d['N'] * 1e3, (d['M']['L'] * 1e6, d['M']['B'] * 1e6)
    fcd, fcd_slupa = d['fck'] / GAMMA_C, d['fckSlupa'] / GAMMA_C
    fi, h = d['prety']['srednica'], s['h'] * 1e3
    fbd = lambda fck: 2.25 * 0.7 * 0.3 * fck ** (2 / 3) / GAMMA_C
    podstawowa = fi / 4 * FYD / fbd(d['fck'])
    prosto = h - s['otulina'] - 2 * s['siatka']
    fsc = FYD * min(1, prosto / podstawowa)

    def rozdzial(ex: float, ey: float, a: float, b: float) -> float:
        pasma = [(w * 1e3 / 2 - abs(p * 1e3 + e)) * 2 / bok for w, p, e, bok in ((s['L'], s['przesuniecie']['L'], ex, a), (s['B'], s['przesuniecie']['B'], ey, b))]
        return max(1, min(3, 1 + h / a, 1 + h / b, *pasma))

    pelny = nosnosc(q, fcd_slupa, fsc, N, M)
    if pelny is None or pelny['MRd'] < math.hypot(*M):
        return None

    ex, ey = M[0] / N, M[1] / N
    pole = pole_docisku(q, ex, ey)
    z_pretami = pole <= 0 or N / pole > fcd_slupa
    if z_pretami:
        malo, dosc = 0.0, fcd_slupa
        for _ in range(11):
            srodek = (malo + dosc) / 2
            w = nosnosc(q, srodek, fsc, N, M)
            malo, dosc = (malo, srodek) if w is not None and w['MRd'] >= math.hypot(*M) else (srodek, dosc)
        sigma, w = dosc, nosnosc(q, dosc, fsc, N, M)
        if w is None or w['Fc'] <= 0:
            return None
        srodek_sily = (w['cx'] / w['Fc'], w['cy'] / w['Fc'])
        if pole_docisku(q, *srodek_sily) > pole:
            ex, ey = srodek_sily
            pole = pole_docisku(q, ex, ey)
    else:
        sigma = N / pole
    if min(q['a'], q['b']) * 0.05 > min(boki_docisku(q, ex, ey, pole)):
        return None
    a, b = boki_docisku(q, ex, ey, pole)
    F = sigma * pole

    rozpychanie = 0.0
    for bok, szer, p, e in ((a, s['L'], s['przesuniecie']['L'], ex), (b, s['B'], s['przesuniecie']['B'], ey)):
        pasmo = 2 * (szer * 1e3 / 2 - abs(p * 1e3 + e))
        rozpychanie = max(rozpychanie, F / 4 * ((pasmo - bok) / pasmo if pasmo <= h else 1 - 0.7 * bok / h))

    f_styku = min(fcd_slupa, rozdzial(0, 0, q['a'], q['b']) * fcd)
    styk = nosnosc(q, f_styku, fsc, N, M)
    if styk is None:
        return None
    uzycie = math.hypot(*M) / styk['MRd']
    sigma_s = max(0.0, min(FYD, -ES * styk['eps'])) * min(1, uzycie)
    ciagniony = max(podstawowa * sigma_s / FYD, 10 * fi, 100)

    dzwiga = lambda ile: (w := nosnosc(q, f_styku, ile, N, M)) is not None and w['MRd'] >= math.hypot(*M)
    malo, dosc = 0.0, fsc
    for _ in range(14 if dzwiga(fsc) and not dzwiga(0.0) else 0):
        srodek = (malo + dosc) / 2
        malo, dosc = (malo, srodek) if dzwiga(srodek) else (srodek, dosc)
    trzeba = 0.0 if dzwiga(0.0) else dosc
    sciskany = max(1, uzycie) * max(podstawowa * trzeba / FYD, 10 * fi, 100) if trzeba > 0 else 0.0
    zaklad = 1.5 * fi / 4 * FYD / fbd(d['fckSlupa'])

    return {'zPretami': z_pretami, 'Ac0': pole / 1e6, 'sigma': sigma, 'granica': rozdzial(ex, ey, a, b) * fcd, 'T': rozpychanie / 1e3, 'fcdStyku': f_styku, 'sciskanie': fsc, 'MRd': styk['MRd'] / 1e6,
            'ciagniony': ciagniony, 'sciskany': sciskany, 'zaklad': math.ceil(zaklad / 10 - 1e-6) * 10}


def zadanie(d: dict) -> dict | None:
    w = policz(d)
    return None if w is None else {**d, 'wynik': w}


def zaokraglij(x):
    if isinstance(x, float):
        return float(f'{x:.7g}')
    if isinstance(x, dict):
        return {k: zaokraglij(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [zaokraglij(v) for v in x]
    return x


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    kandydaci = [losuj(r, i) for i in range(2 * ILE)]
    with ProcessPoolExecutor(4) as pula:
        dobre = [w for w in pula.map(zadanie, kandydaci, chunksize=4) if w is not None][:ILE]
    assert len(dobre) == ILE, len(dobre)
    plik = Path(__file__).parent / 'odniesienie' / 'slup-na-stopie.json'
    plik.write_text(json.dumps(zaokraglij(dobre), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{ILE} stóp, z prętami niesie {sum(w['wynik']['zPretami'] for w in dobre)}, okrągłych słupów {sum(w['slup']['ksztalt'] == 'kolo' for w in dobre)}")
