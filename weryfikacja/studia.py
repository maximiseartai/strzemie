"""To, co student oddaje w projekcie: linie wpływu, siły w przedziałach, reakcje i wymiarowanie na zginanie, policzone niezależnie od silnika.

240 belek na wszystkich rodzajach podpór i z przegubami, połowa statycznie wyznaczalna. Linie wpływu są tu wprost z definicji: siła 1 kN
staje po kolei w 12 miejscach, a siły liczy PyNite. Silnik ma je z kształtu belki po usunięciu więzi, więc obie drogi nic nie dzielą.
Drugi zestaw to 240 przekrojów prostokątnych i teowych. Zbrojenie wychodzi tu z równowagi prostokątnego wykresu naprężeń, znalezionej
przez połowienie, bez wzorów z μ i ξ.

Uruchomienie: `uv run studia.py` w katalogu weryfikacja. Zapisuje `odniesienie/studia.json`. Porównuje `porownaj-studia.ts`.
Znaki jak w `podpory.py`.
"""

from __future__ import annotations

import json
import math
import random
import time
from importlib.metadata import version
from pathlib import Path

from Pynite import FEModel3D

from belki import _grupa, _liniowe, _projekt, _strefa
from oblicz import zaokraglij
from podpory import B, ECM, H, W, Z, braki, projekt_belki, stopien, uklad
from statyka import _podzial, _rozloz
from timoszenko import moze_byc_krotka, ze_scinaniem

ZIARNO = 2030
ILE = 120
MIEJSC = 12


def model(projekt: dict) -> tuple[FEModel3D, list[float]]:
    """Belka bez obciążeń."""
    belka = projekt['belka']
    L, podpory, przeguby = belka['dlugosc'], {p['x']: p for p in belka['podpory']}, {g['x']: g['zwalnia'] for g in belka['przeguby']}
    xs = sorted({0.0, L, *podpory, *przeguby})
    m = FEModel3D()
    m.add_material('E', ECM, ECM / 2.4, 0.2, 0.0)
    m.add_section('S', B * H, B**3 * H / 12, B * H**3 / 12, 1e-3)
    for i, v in enumerate(xs):
        m.add_node(f'N{i}', v, 0, 0)
    for i in range(len(xs) - 1):
        m.add_member(f'M{i}', f'N{i}', f'N{i + 1}', 'E', 'S')
    for i, v in enumerate(xs):
        w = podpory[v]['wiezy'] if v in podpory else {'pion': W, 'wzdluz': W, 'obrot': W}
        m.def_support(f'N{i}', w['wzdluz'] == Z, w['pion'] == Z, True, True, True, w['obrot'] == Z)
        for kierunek, swoboda in (('pion', 'DY'), ('wzdluz', 'DX'), ('obrot', 'RZ')):
            if isinstance(w[kierunek], dict):
                m.def_support_spring(f'N{i}', swoboda, w[kierunek]['sztywnosc'])
        if v in przeguby:
            z = przeguby[v]
            m.def_releases(f'M{i - 1}', Dxj=z['wzdluz'], Dyj=z['pion'], Rzj=z['obrot'])
    return m, xs


def sily(m: FEModel3D, xs: list[float], x: float, combo: str) -> dict:
    i, lx = _podzial(xs, x)
    q = m.members[f'M{i}']
    return {'M': -q.moment('Mz', lx, combo), 'V': q.shear('Fy', lx, combo)}


def reakcje(m: FEModel3D, xs: list[float], projekt: dict, combo: str) -> list[dict]:
    w = [m.nodes[f'N{xs.index(p["x"])}'] for p in projekt['belka']['podpory']]
    return [{'R': float(q.RxnFY[combo]), 'Mu': float(-q.RxnMZ[combo])} for q in w]


def belka(r: random.Random, nr: str, L: float, podpory: list[dict], przeguby: list[dict]) -> dict:
    for p in podpory:
        p['osiadanie'] = 0
    projekt = projekt_belki(r, nr, L, podpory, przeguby, False)
    m, xs = model(projekt)
    zajete = {*xs, *(v for o in projekt['obciazenia'] for k, v in o.items() if k in ('x', 'x1', 'x2'))}

    def wolne() -> float:
        while True:
            x = round(r.uniform(0.02, 0.98) * L, 2)
            if x not in zajete:
                zajete.add(x)
                return x

    przekroj = wolne()
    miejsca = [0.0, L, *(wolne() for _ in range(MIEJSC - 2))]
    punkty = [wolne() for _ in range(12)]
    dane = {'przekroj': przekroj, 'miejsca': miejsca, 'punkty': punkty}
    krotka = moze_byc_krotka(L, [q['x'] for q in (*podpory, *przeguby)], H)
    return {'id': nr, 'stopien': int(stopien(podpory, przeguby)), 'projekt': projekt, 'przekroj': przekroj, **wyniki(projekt, m, xs, dane), 'zeScinaniem': wyniki_ze_scinaniem(projekt, dane) if krotka else None}


def wyniki_ze_scinaniem(projekt: dict, dane: dict) -> dict:
    with ze_scinaniem():
        return wyniki(projekt, *model(projekt), dane)


def wyniki(projekt: dict, m: FEModel3D, xs: list[float], dane: dict) -> dict:
    przekroj, miejsca, punkty = dane['przekroj'], dane['miejsca'], dane['punkty']
    for o in projekt['obciazenia']:
        if o['rodzaj'] == 'liniowe':
            for i, a, b, od, do in _rozloz(xs, o['x1'], o['x2'], o['q1'], o['q2']):
                m.add_member_dist_load(f'M{i}', 'Fy', -a, -b, od, do, case='q')
        else:
            i, lx = _podzial(xs, o['x'])
            m.add_member_pt_load(f'M{i}', *(('Mz', -o['M']) if o['rodzaj'] == 'moment' else ('Fy', -o['P'])), lx, case='q')
    m.add_load_combo('q', {'q': 1})
    for k, x in enumerate(miejsca):
        i, lx = _podzial(xs, x)
        m.add_member_pt_load(f'M{i}', 'Fy', -1.0, lx, case=f's{k}')
        m.add_load_combo(f's{k}', {f's{k}': 1})
    m.analyze_linear(check_stability=False)
    return {
        'wplyw': [{'x': x, **sily(m, xs, przekroj, f's{k}'), 'reakcje': reakcje(m, xs, projekt, f's{k}')} for k, x in enumerate(miejsca)],
        'punkty': [{'x': x, **sily(m, xs, x, 'q')} for x in punkty],
        'reakcje': reakcje(m, xs, projekt, 'q'),
        'wPrzekroju': sily(m, xs, przekroj, 'q'),
    }


# --- Wymiarowanie ---

KLASY = {'C16/20': 16, 'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C40/50': 40, 'C50/60': 50, 'C60/75': 60, 'C80/95': 80}
FYK, ES = 500.0, 200_000.0


def beton(fck: float) -> tuple[float, float, float, float]:
    """λ, η, ε_cu3 i f_ctm ze wzorów normy."""
    if fck <= 50:
        return 0.8, 1.0, 3.5e-3, 0.3 * fck ** (2 / 3)
    return 0.8 - (fck - 50) / 400, 1 - (fck - 50) / 200, (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1e3, 2.12 * math.log(1 + (fck + 8) / 10)


def blok(a: float, bw: float, bf: float, hf: float) -> tuple[float, float]:
    """Pole ściskanego betonu do głębokości `a` i jego moment statyczny względem ściskanej krawędzi."""
    t = min(a, hf)
    return bw * a + (bf - bw) * t, bw * a * a / 2 + (bf - bw) * t * t / 2


def zbrojenie(M: float, d: float, a2: float, bw: float, bf: float, hf: float, fck: float, gc: float) -> dict:
    """Równowaga przekroju: głębokość bloku z momentu względem prętów rozciąganych, a pręty z sumy sił."""
    lam, eta, ecu, _ = beton(fck)
    fc, fy = eta * fck / gc, FYK / 1.15
    moment = lambda a: fc * (blok(a, bw, bf, hf)[0] * d - blok(a, bw, bf, hf)[1])
    a_lim = lam * ecu / (ecu + fy / ES) * d
    if moment(a_lim) >= M:
        od, do = 0.0, a_lim
        for _ in range(200):
            s = (od + do) / 2
            od, do = (s, do) if moment(s) < M else (od, s)
        return {'a': do, 'As1': fc * blok(do, bw, bf, hf)[0] / fy, 'As2': 0.0}
    x = a_lim / lam
    s2 = min(ES * ecu * (x - a2) / x, fy)
    As2 = (M - moment(a_lim)) / (s2 * (d - a2))
    return {'a': a_lim, 'As1': (fc * blok(a_lim, bw, bf, hf)[0] + As2 * s2) / fy, 'As2': As2}


def przekroj(r: random.Random, nr: str) -> dict | None:
    L = 8.0
    klasa, fck = r.choice(list(KLASY.items()))
    teowy = r.random() < 0.55
    bw, h = r.choice([200, 250, 300, 350, 400]), r.randrange(400, 1000, 50)
    bf, hf = (bw + 2 * r.randrange(50, 600, 50), r.choice([80, 100, 120, 150])) if teowy else (bw, 0)
    fi, fi2, otulina, fis, dg = r.choice([16, 20, 25, 32]), r.choice([12, 16, 20]), r.choice([25, 30, 35]), r.choice([6, 8, 10]), 16
    lam, eta, _, fctm = beton(fck)
    gc = 1.4
    M = round(r.uniform(0.02, 0.5) * fck / gc * bw * h * h * (1 + 0.5 * (bf > bw)) / 1e6, 1)
    a0, s = otulina + fis + fi / 2, max(fi, dg + 5, 20)
    w_rzedzie = int((bw - 2 * (otulina + fis) + s) // (fi + s))
    if w_rzedzie < 2:
        return None
    pole = math.pi * fi * fi / 4
    for n in range(2, 3 * w_rzedzie + 1):
        d = h - sum(a0 + (k // w_rzedzie) * (fi + s) for k in range(n)) / n
        z = zbrojenie(M * 1e6, d, otulina + fis + fi2 / 2, bw, bf, hf, fck, gc)
        if n * pole >= max(z['As1'], max(0.26 * fctm / FYK, 0.0013) * bw * d) - 1e-6:
            break
    else:
        return None
    p = _projekt(nr, L, [
        {'id': q, 'x': x, 'wiezy': {'pion': Z, 'wzdluz': wz, 'obrot': W}, 'blokujeSkrecanie': True, 'szerokosc': 250, 'osiadanie': 0} for q, x, wz in (('A', 0, Z), ('B', L, W))
    ], {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora'} if teowy else {'ksztalt': 'prostokat', 'b': bw, 'h': h}, klasa, 'B500SP', 'B500SP',
        [_grupa('d', 'dol', 1, 2, fi, 0, L), _grupa('g', 'gora', 1, 2, fi2, 0, L)], [_strefa(1, 0, L, fis, 2, 150)], [_liniowe('q', 'G', 0, L, 8 * M / L**2, 8 * M / L**2)], ciezarWlasny=False)
    p['zbrojenie']['otulina'] = otulina
    p['materialy']['kruszywo'] = dg
    p['parametry'].update(kombinacja='6.10', gammaGsup=1, gammaGinf=1, gammaC=gc, gammaS=1.15, alfaCC=1)
    return {'id': nr, 'projekt': p, 'M': M, 'd': d, 'n': n, 'xi': z['a'] / d, 'zeta': 1 - blok(z['a'], bw, bf, hf)[1] / blok(z['a'], bw, bf, hf)[0] / d, 'As1': z['As1'], 'As2': z['As2']}


def main() -> None:
    t = time.time()
    r = random.Random(ZIARNO)
    belki: list[dict] = []
    zostalo = {True: ILE, False: ILE}
    while any(zostalo.values()):
        L, podpory, przeguby = uklad(r)
        wyznaczalna = stopien(podpory, przeguby) == 0
        if sum(braki(L, podpory, przeguby)) or not zostalo[wyznaczalna]:
            continue
        zostalo[wyznaczalna] -= 1
        belki.append(belka(r, f'W{len(belki) + 1:03d}', L, podpory, przeguby))
    przekroje: list[dict] = []
    while len(przekroje) < 240:
        if p := przekroj(r, f'Z{len(przekroje) + 1:03d}'):
            przekroje.append(p)
    dane = {'biblioteki': {'PyNiteFEA': version('PyNiteFEA')}, 'ziarno': ZIARNO, 'belki': zaokraglij(belki), 'przekroje': zaokraglij(przekroje)}
    (Path(__file__).parent / 'odniesienie' / 'studia.json').write_text(json.dumps(dane, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(belki)} belek po {MIEJSC} położeń siły i {len(przekroje)} przekrojów, w tym {sum(p["As2"] > 0 for p in przekroje)} podwójnie zbrojonych, w {time.time() - t:.0f} s')


if __name__ == '__main__':
    main()
