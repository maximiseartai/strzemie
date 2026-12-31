"""Projektowanie strzemion od siły do rozstawu, od nowa z tekstu normy (6.2, 9.2.2). Bez kodu silnika.

    cd weryfikacja && uv run strzemiona.py

240 belek jednoprzęsłowych, ze wspornikiem i ciągłych. Siła poprzeczna wychodzi z równowagi przęseł po rozwiązaniu belki metodą przemieszczeń.
Wzorów na odwrócone zadanie tu nie ma: cot θ, rozstaw i koniec odcinka znajduje połowienie, aż nośność zrówna się z siłą.
Pręty górne i dolne są takie same, więc nie ma znaczenia, która strona jest rozciągana.
"""

from __future__ import annotations

import json
import math
import random
from collections.abc import Callable
from pathlib import Path

import numpy as np

from belki import _grupa, _liniowe, _projekt, _sila, _strefa
from lico import rozwiaz
from oblicz import zaokraglij
from podpory import W, Z

ZIARNO = 1231
ILE = 240
WYNIK = Path(__file__).parent / 'odniesienie' / 'strzemiona.json'
KLASY = {'C16/20': 16, 'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C40/50': 40, 'C50/60': 50}
LISTA = [300, 250, 200, 175, 150, 125, 100, 75]
FYK, GS = 500.0, 1.15


def polowienie(f: Callable[[float], bool], tak: float, nie: float) -> float:
    """Granica między miejscem, w którym warunek zachodzi, a tym, w którym nie."""
    for _ in range(100):
        s = (tak + nie) / 2
        tak, nie = (s, nie) if f(s) else (tak, s)
    return tak


def sily(L: float, osie: list[float], q: float, P: list[tuple[float, float]]) -> Callable[[float], float]:
    """V(x) z równowagi: reakcje z belki rozwiązanej metodą przemieszczeń."""
    wezly = np.array(sorted({0.0, L, *osie, *(x for x, _ in P)}))
    podparte = [int(np.argmin(np.abs(wezly - x))) for x in osie]
    lewe, prawe = rozwiaz(wezly, [(a, b, q, q) for a, b in zip(wezly, wezly[1:])], P, podparte, [])[:2]
    # W każdym odcinku siła na początku wynika z momentów na jego końcach.
    pocz = [(lewe[i + 1] - prawe[i]) / (wezly[i + 1] - wezly[i]) + q * (wezly[i + 1] - wezly[i]) / 2 for i in range(len(wezly) - 1)]

    def V(x: float) -> float:
        i = min(max(int(np.searchsorted(wezly, x, 'right')) - 1, 0), len(pocz) - 1)
        return float(pocz[i] - q * (x - wezly[i]))

    return V


def nosnosc(bw: float, d: float, fck: float, gc: float, Asw: float) -> tuple[Callable[[float, float], float], Callable[[float], float]]:
    """Strzemiona (6.8) od rozstawu i cot θ, krzyżulce (6.9) od cot θ. kN."""
    z, nu = 0.9 * d, 0.6 * (1 - fck / 250)
    return (lambda s, cot: Asw / s * z * FYK / GS * cot / 1e3), (lambda cot: bw * z * nu * fck / gc / (cot + 1 / cot) / 1e3)


def belka(r: random.Random, nr: str) -> dict | None:
    klasa, fck = r.choice(list(KLASY.items()))
    gc = r.choice([1.4, 1.5])
    bw, h = r.choice([200, 250, 300, 350, 400]), r.randrange(350, 900, 50)
    # Pręt ściskany trzyma strzemię co najwyżej co 15 średnic. Przy ⌀20 to 300 mm, więc ta zasada tu nie decyduje. Sprawdza ją test silnika.
    fi, n, fis, ramiona, c = r.choice([20, 25]), r.choice([2, 3]), r.choice([6, 8, 10]), r.choice([2, 2, 4]), r.choice([25, 30, 35])
    d = h - c - fis - fi / 2
    t = r.choice([200, 250, 300, 400])
    przesla = [round(r.uniform(3, 8), 1) for _ in range(r.choice([1, 1, 2, 3]))]
    wspornik = r.choice([0, 0, round(r.uniform(1.2, 2.5), 1)])
    osie = [0.0]
    for p in przesla:
        osie.append(round(osie[-1] + p, 3))
    L = round(osie[-1] + wspornik, 3)
    q = round(10 ** r.uniform(0.9, 2.5) * bw * h / 150e3, 1)
    P = [] if r.random() < 0.5 else [(round(osie[k] + p * r.uniform(0.15, 0.85), 2), round(r.uniform(10, 300), 1)) for k, p in enumerate(przesla)]
    V = sily(L, osie, q, P)
    zadany = r.choice([None, None, 1.0, 1.5, 1.75])
    As = n * math.pi * fi**2 / 4
    Asw = ramiona * math.pi * fis**2 / 4
    k = min(2.0, 1 + math.sqrt(200 / d))
    VRdc = max(0.18 / gc * k * (100 * min(0.02, As / (bw * d)) * fck) ** (1 / 3), 0.035 * k**1.5 * math.sqrt(fck)) * bw * d / 1e3
    strzemion, krzyzulcow = nosnosc(bw, d, fck, gc, Asw)
    zasady = min(0.75 * d, Asw / (0.08 * math.sqrt(fck) / FYK * bw))

    miejsca = []
    najwieksza = max(abs(V(x + s)) for x in osie for s in (-1e-9, 1e-9) if 0 <= x + s <= L)
    for i, x in enumerate(osie):
        for znak in (-1, 1):
            sasiad = osie[i + znak] if 0 <= i + znak < len(osie) else (L if znak > 0 else 0.0)
            zasieg = abs(sasiad - x)
            skrajna = min(t, h) / 2000
            konczy_sie = min(x, L - x) <= t / 1000 - skrajna
            do_lica = skrajna if konczy_sie else t / 2000
            if zasieg <= do_lica:
                continue
            E = lambda a: znak * V(x + znak * min(max(a, 1e-9), zasieg - 1e-9))
            VEd = E(0)
            if VEd <= 1e-3 * najwieksza:
                continue
            polowa = min(do_lica, zasieg / 2)
            # Między dwiema podporami siła z odległości d nie może pochodzić zza połowy przęsła.
            xd = min(polowa + d / 1000, zasieg / 2 if 0 <= i + znak < len(osie) else zasieg)
            # Odejmuje się tylko obciążenie rozłożone, 6.2.1(8).
            VEdD = max(VEd - q * xd, 0.0)
            m = {'x': x, 'znak': znak, 'VEd': VEd, 'VEdD': VEdD, 'VRdc': VRdc}
            if VEdD <= VRdc:
                miejsca.append(m | {'stan': 'konstrukcyjne'})
                continue
            VEd_lico = E(polowa)
            m['VEdLico'] = VEd_lico
            wytrzyma = lambda cot: krzyzulcow(cot) >= VEd_lico
            cot = zadany or (2.0 if wytrzyma(2.0) else polowienie(wytrzyma, 1.0, 2.0))
            if not krzyzulcow(cot) >= VEd_lico * (1 - 1e-9):
                miejsca.append(m | {'stan': 'zmiazdzenie', 'cot': cot, 'VRdmax': krzyzulcow(cot)})
                continue
            s = polowienie(lambda s: strzemion(s, cot) >= VEdD, 1e-3, 1e5)
            # Siła maleje od podpory, więc koniec odcinka leży tam, gdzie pierwszy raz spadnie do nośności betonu.
            siatka = [zasieg * j / 4000 for j in range(4001)]
            ostatnia = max(a for a in siatka if E(a) > VRdc)
            lw = zasieg if ostatnia == siatka[-1] else polowienie(lambda a: E(a) > VRdc, ostatnia, ostatnia + zasieg / 4000)
            gestosc = next((v for v in LISTA if v <= min(s, zasady)), math.floor(min(s, zasady) / 10) * 10)
            # Tyle stali w rozstawie s, żeby przy cot θ = 1 popłynęła razem ze zmiażdżeniem betonu.
            najwiecej = polowienie(lambda A: A / gestosc * 0.9 * d * FYK / GS / 1e3 <= krzyzulcow(1.0), 0.0, 1e6) if gestosc else 0
            miejsca.append(m | {'stan': 'obliczeniowe', 'cot': cot, 'VRdmax': krzyzulcow(cot), 's': s, 'lw': lw, 'przyjety': gestosc, 'AswMax': najwiecej / 100})
    if not miejsca:
        return None
    podpory = [{'id': 'ABCDEFGH'[i], 'x': x, 'wiezy': {'pion': Z, 'wzdluz': Z if i == 0 else W, 'obrot': W}, 'blokujeSkrecanie': True, 'szerokosc': t, 'osiadanie': 0} for i, x in enumerate(osie)]
    p = _projekt(nr, L, podpory, {'ksztalt': 'prostokat', 'b': bw, 'h': h}, klasa, 'B500SP', 'B500SP', [_grupa(s, s, 1, n, fi, 0, L) for s in ('dol', 'gora')], [_strefa(1, 0, L, fis, ramiona, 150)],
                 [_liniowe('q', 'G', 0, L, q, q), *(_sila(f'P{i}', 'G', x, v) for i, (x, v) in enumerate(P))], ciezarWlasny=False, otulina=c)
    p['parametry'].update(kombinacja='6.10', gammaGsup=1, gammaGinf=1, gammaC=gc, cotTheta=zadany)
    return {'id': nr, 'projekt': p, 'miejsca': miejsca, 'konstrukcyjny': next((v for v in LISTA if v <= zasady), math.floor(zasady / 10) * 10)}


def main() -> None:
    r = random.Random(ZIARNO)
    belki: list[dict] = []
    while len(belki) < ILE:
        if b := belka(r, f'S{len(belki) + 1:03d}'):
            belki.append(b)
    WYNIK.write_text(json.dumps({'ziarno': ZIARNO, 'belki': zaokraglij(belki)}, ensure_ascii=False, separators=(',', ':')) + '\n')
    stany = [m['stan'] for b in belki for m in b['miejsca']]
    print(f'{ILE} belek, {len(stany)} miejsc: ' + ', '.join(f'{s} {stany.count(s)}' for s in sorted(set(stany))))


if __name__ == '__main__':
    main()
