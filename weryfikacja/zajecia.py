"""Wymiary wstępne oraz rysy i ugięcie drogą uproszczoną, od nowa z tekstu normy (7.3.3, 7.4.2, załącznik B). Bez kodu silnika.

    cd weryfikacja && uv run zajecia.py

240 belek swobodnie podpartych, prostokątnych i teowych. Wysokość użyteczną do założonego stopnia zbrojenia znajduje połowienie: rośnie, aż pręty z równowagi
przekroju zajmą tyle, ile założono. Strefa ściskana w rysie też wychodzi z połowienia momentu statycznego, a nie z równania kwadratowego.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

from belki import _grupa, _liniowe, _projekt, _strefa
from oblicz import zaokraglij
from podpory import W, Z
from studia import KLASY, zbrojenie

ZIARNO = 1231
ILE = 240
WYNIK = Path(__file__).parent / 'odniesienie' / 'zajecia.json'
FYK, ES = 500.0, 200_000.0
PSI2 = {'A': 0.3, 'C': 0.6, 'E': 0.8}
# Tablica 7.2N, przepisana z EN 1992-1-1:2004: naprężenie i największa średnica przy rysie 0,4, 0,3 i 0,2 mm.
T72 = {160: (40, 32, 25), 200: (32, 25, 16), 240: (20, 16, 12), 280: (16, 12, 8), 320: (12, 10, 6), 360: (10, 8, 5), 400: (8, 6, 4), 450: (6, 5, None)}


def beton(fck: float) -> dict:
    fcm = fck + 8
    fctm = 0.3 * fck ** (2 / 3) if fck <= 50 else 2.12 * math.log(1 + fcm / 10)
    return {'fcm': fcm, 'fctm': fctm, 'Ecm': 22e3 * (fcm / 10) ** 0.3}


def pelzanie(fcm: float, RH: float, h0: float, t0: float) -> float:
    a = (35 / fcm) if fcm > 35 else 1
    return (1 + (1 - RH / 100) / (0.1 * h0 ** (1 / 3)) * a**0.7) * a**0.2 * 16.8 / math.sqrt(fcm) / (0.1 + t0**0.2)


def polowienie(f, a: float, b: float) -> float:
    """Zero funkcji rosnącej."""
    for _ in range(200):
        s = (a + b) / 2
        a, b = (s, b) if f(s) < 0 else (a, s)
    return (a + b) / 2


def faza2(M: float, alfa: float, bw: float, bf: float, hf: float, prety: list[tuple[float, float]]) -> float:
    """Naprężenie w pręcie najdalej od krawędzi ściskanej. `prety`: (pole, odległość od tej krawędzi)."""
    pasy = [(0, hf, bf), (hf, 1e9, bw)] if hf else [(0, 1e9, bw)]

    def statyczny(x: float) -> float:
        betonu = sum(b * (min(x, d) - g) * (x - (min(x, d) + g) / 2) for g, d, b in pasy if x > g)
        # Pręt w ściskanym betonie zajmuje jego miejsce.
        return betonu + sum((alfa - 1 if y < x else alfa) * A * (x - y) for A, y in prety)

    x = polowienie(statyczny, 1.0, max(y for _, y in prety))
    I = sum(b * ((x - g) ** 3 - max(x - d, 0) ** 3) / 3 for g, d, b in pasy if x > g) + sum((alfa - 1 if y < x else alfa) * A * (x - y) ** 2 for A, y in prety)
    return alfa * M * (max(y for _, y in prety) - x) / I


def srednica(sigma: float, w: float) -> float | None:
    k = 0 if w >= 0.4 else 1 if w >= 0.3 else 2
    wiersze = sorted(T72)
    if sigma <= wiersze[0]:
        return T72[wiersze[0]][k]
    for a, b in zip(wiersze, wiersze[1:]):
        if sigma <= b:
            return None if T72[b][k] is None else T72[a][k] + (T72[b][k] - T72[a][k]) * (sigma - a) / (b - a)
    return None


def belka(r: random.Random, nr: str) -> dict | None:
    klasa, fck = r.choice([(k, v) for k, v in KLASY.items() if v <= 60])
    b = beton(fck)
    gc = 1.4
    teowy = r.random() < 0.3
    bw, h = r.choice([200, 250, 300, 350, 400]), r.randrange(350, 850, 50)
    bf, hf = (bw + 2 * r.randrange(100, 500, 50), r.choice([100, 120, 150])) if teowy else (bw, 0)
    L = round(r.uniform(4, 11), 1)
    # Szersza półka współpracowałaby tylko w części, a to inna droga, sprawdzana gdzie indziej.
    if teowy and (bf - bw) / 2 > 0.2 * L * 1000:
        return None
    fi, n, n2, fi2, fis, c = r.choice([12, 16, 20, 25]), r.choice([2, 3, 4]), 2, 12, 8, r.choice([25, 30])
    if (bw - 2 * (c + fis) - n * fi) / (n - 1) < max(fi, 21):
        return None
    As, As2 = n * math.pi * fi**2 / 4, n2 * math.pi * fi2**2 / 4
    d, a2 = h - c - fis - fi / 2, c + fis + fi2 / 2
    M = r.uniform(0.35, 0.75) * As * FYK * 0.9 * d
    udzial, kategoria = r.uniform(0.4, 0.8), r.choice(list(PSI2))
    q = 8 * M / 1e6 / L**2
    g, p = udzial * q, (1 - udzial) * q
    Mchar, Mqp = (g + p) * L**2 / 8 * 1e6, (g + PSI2[kategoria] * p) * L**2 / 8 * 1e6

    A = bw * h + (bf - bw) * hf
    u = 2 * (h + bf)
    alfa = ES * (1 + pelzanie(b['fcm'], 50, 2 * A / u, 28)) / b['Ecm']
    prety = [(As, d), (As2, a2)]
    # Przed rysą: oś z całego przekroju, pręty zastępują beton sztywniejszym materiałem.
    aI = ES / b['Ecm'] - 1
    yc = (bw * h * h / 2 + (bf - bw) * hf * (h - hf / 2) + aI * (As * (h - d) + As2 * (h - a2))) / (A + aI * (As + As2))
    I1 = bw * h**3 / 12 + bw * h * (yc - h / 2) ** 2 + (bf - bw) * hf**3 / 12 + (bf - bw) * hf * (h - hf / 2 - yc) ** 2 + aI * (As * (h - d - yc) ** 2 + As2 * (h - a2 - yc) ** 2)
    wmax = r.choice([0.2, 0.3, 0.4])
    wynik: dict = {'pekaQP': bool(Mchar * yc / I1 > 1.3 * b['fctm'] and Mqp * yc / I1 > 1.3 * b['fctm'])}
    if wynik['pekaQP']:
        s = faza2(Mqp, alfa, bw, bf, hf, prety)
        z = srednica(s, wmax)
        wynik |= {'sigmaQP': s, 'zTablicy': z, 'fiMax': None if z is None else z * b['fctm'] / 2.9 * 0.4 * yc / (2 * (h - d))}
    ro, ro2, ro0 = As / (bw * d), min(As2 / (bw * d), 0.5 * As / (bw * d)), math.sqrt(fck) / 1000
    f = math.sqrt(fck)
    podstawowa = 11 + 1.5 * f * ro0 / ro + 3.2 * f * (ro0 / ro - 1) ** 1.5 if ro <= ro0 else 11 + 1.5 * f * ro0 / (ro - ro2) + f / 12 * math.sqrt(ro2 / ro0)
    delty = [0.8 if bf > 3 * bw else 1, min(1, 7 / L), 310 / faza2(Mchar, alfa, bw, bf, hf, prety)]
    wynik |= {'ld': L * 1000 / d, 'podstawowa': podstawowa, 'delty': delty, 'ldLim': podstawowa * math.prod(delty)}

    projekt = _projekt(nr, L, [
        {'id': q_, 'x': x, 'wiezy': {'pion': Z, 'wzdluz': wz, 'obrot': W}, 'blokujeSkrecanie': True, 'szerokosc': 250, 'osiadanie': 0} for q_, x, wz in (('A', 0, Z), ('B', L, W))
    ], {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora'} if teowy else {'ksztalt': 'prostokat', 'b': bw, 'h': h}, klasa, 'B500SP', 'B500SP',
        [_grupa('d', 'dol', 1, n, fi, 0, L), _grupa('g', 'gora', 1, n2, fi2, 0, L)], [_strefa(1, 0, L, fis, 2, 150)],
        [_liniowe('g', 'G', 0, L, g, g), _liniowe('p', kategoria, 0, L, p, p)], ciezarWlasny=False, otulina=c, parametry={'wMax': wmax, 'kombinacja': '6.10'})

    if not teowy:
        MEd = (1.35 * g + 1.5 * p) * L**2 / 8
        stopien, szer = r.choice([0.008, 0.01, 0.0125, 0.015]), r.choice([200, 250, 300, 400])
        # Dla mocnego zbrojenia i słabego betonu pręty rozciągane by nie popłynęły, a wtedy wzory z zajęć nie obowiązują.
        if stopien * FYK / 1.15 < 0.45 * fck / gc and fck <= 50:
            dd = polowienie(lambda v: stopien - zbrojenie(MEd * 1e6, v, a2, szer, szer, 0, fck, gc)['As1'] / (szer * v), 80.0, 4000.0)
            surowa = dd + c + fis + fi / 2
            krok = 100 if surowa > 800 else 50
            wynik['wstepne'] = {'MEd': MEd, 'ro': stopien, 'b': szer, 'd': dd, 'h': math.ceil(surowa / krok - 1e-9) * krok}
    return {'id': nr, 'projekt': projekt, **wynik}


def main() -> None:
    r = random.Random(ZIARNO)
    belki: list[dict] = []
    while len(belki) < ILE:
        if b := belka(r, f'J{len(belki) + 1:03d}'):
            belki.append(b)
    WYNIK.write_text(json.dumps({'ziarno': ZIARNO, 'belki': zaokraglij(belki)}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{ILE} belek, {sum(b["pekaQP"] for b in belki)} z rysami, {sum("wstepne" in b for b in belki)} z wymiarami wstępnymi, {sum(b["projekt"]["przekroj"]["ksztalt"] == "teowy" for b in belki)} teowych')


if __name__ == '__main__':
    main()
