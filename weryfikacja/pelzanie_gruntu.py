"""Torf i namuł pod stopą: 60 losowych profili, osiadanie razem z pełzaniem przez 50 lat.

Naprężenia pod stopą liczy `stopa.py`: średnia po rzucie ze wzoru na naroże prostokąta, a nie gotowy wzór dla sztywnej podstawy.

Uruchomienie w katalogu weryfikacja: `uv run pelzanie_gruntu.py`, kilka sekund. Zapisuje `odniesienie/pelzanie-gruntu.json`. Porównuje `porownaj-pelzanie-gruntu.ts`.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

from stopa import Grunt, ORGANICZNE, losowa_warstwa, osiadanie, zaokraglij

ZIARNO = 1912
ILE = 60


def losuj(r: random.Random, nr: int) -> dict:
    L, B, D = round(r.uniform(1.2, 3.5), 2), round(r.uniform(1.2, 3.5), 2), round(r.uniform(0.8, 1.6), 2)
    warstwy = [losowa_warstwa(r, z) for z in (0, round(D + r.uniform(0, 1.2), 2), round(D + r.uniform(1.6, 3.5), 2))]
    warstwy[1] |= {'rodzaj': r.choice(list(ORGANICZNE)), 'ciezar': round(r.uniform(11, 15), 1), 'fi': 8, 'c': 8, 'M0': round(r.uniform(0.5, 2), 2), 'M': round(r.uniform(2, 3), 2)}
    warstwy[1].pop('ciezarPodWoda', None)
    if nr % 4 == 0:
        warstwy = warstwy[:2]
    profil = {'rodzaj': 'profil', 'warstwy': warstwy} | ({'woda': round(r.uniform(0.4, D + 1), 2)} if nr % 2 else {})
    return {'id': f'T{nr:03d}', 'L': L, 'B': B, 'D': D, 'h': 0.5, 'nacisk': round(r.uniform(60, 180), 1), 'grunt': profil}


def zadanie(d: dict) -> dict:
    return {**d, 'wynik': osiadanie(Grunt({'grunt': d['grunt'], 'stopa': {'glebokosc': d['D']}}), d['L'], d['B'], d['D'], d['nacisk'], 'sztywne')}


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    wyniki = [zadanie(losuj(r, nr)) for nr in range(ILE)]
    plik = Path(__file__).parent / 'odniesienie' / 'pelzanie-gruntu.json'
    plik.write_text(json.dumps(zaokraglij(wyniki), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{ILE} stóp, torf albo namuł w zasięgu ma {sum('pelzanie' in w['wynik'] for w in wyniki)}, największe osiadanie {max(w['wynik']['s'] for w in wyniki):.0f} mm")
