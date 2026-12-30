"""Reakcje podpór od każdego obciążenia osobno, bez współczynników, z PyNite. `porownaj.ts` składa z nich obwiednie wszystkich kombinacji.

Osobny skrypt, bo korzysta tylko z PyNite i liczy się w kilka sekund. Uruchomienie: `uv run reakcje.py` w katalogu weryfikacja.
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np

from geometria import ksztalt
from statyka import obciazenia, pynite

KATALOG = Path(__file__).parent / 'odniesienie'
# Przy stałej sztywności reakcje od obciążeń od niej nie zależą. Zależą tylko od osiadań, więc te liczymy z prawdziwym E_cm·I.
SZTYWNOSC = 1e5


def przeslami(projekt: dict, obc: list[dict]) -> list[dict]:
    """Obciążenia pocięte w podporach. Siły skupione zostają w całości."""
    g = sorted({0.0, projekt['belka']['dlugosc'], *(p['x'] for p in projekt['belka']['podpory'])})
    czesci = []
    for o in obc:
        if 'x' in o:
            czesci.append(o)
            continue
        a, b = ('q1', 'q2') if o['rodzaj'] == 'liniowe' else ('t1', 't2')
        w = lambda x: o[a] + (o[b] - o[a]) * (x - o['x1']) / (o['x2'] - o['x1'])
        for p, k in zip(g, g[1:]):
            x1, x2 = max(o['x1'], p), min(o['x2'], k)
            if x2 - x1 > 1e-9:
                czesci.append(o | {'x1': x1, 'x2': x2, a: w(x1), b: w(x2)})
    return czesci


def EI_betonu(projekt: dict) -> float:
    """E_cm·I samego betonu, kNm²."""
    k = ksztalt(projekt)
    fck = int(projekt['materialy']['beton'][1:].split('/')[0])
    ab, af = k.bw * k.h, (k.bf - k.bw) * k.hf
    yf = k.h - k.hf / 2 if k.polka == 'gora' else k.hf / 2
    yc = (ab * k.h / 2 + af * yf) / (ab + af)
    I = k.bw * k.h**3 / 12 + ab * (k.h / 2 - yc)**2 + (k.bf - k.bw) * k.hf**3 / 12 + af * (yf - yc)**2
    return 22e3 * ((fck + 8) / 10)**0.3 * I / 1e9


def skladowe(b: dict) -> dict:
    p = b['projekt']
    bez_osiadan = p | {'belka': p['belka'] | {'podpory': [q | {'osiadanie': 0} for q in p['belka']['podpory']]}}
    liczba = lambda v: float(f'{v:.9g}') if abs(v) > 1e-9 else 0.0
    reakcje = lambda projekt, obc, EI: [[liczba(r['R']), liczba(r['M'])] for r in pynite(projekt, obc, EI, np.array([0.0])).reakcje]
    q_wlasny = p['materialy']['ciezar'] * ksztalt(p).Ac / 1e6 if p['ciezarWlasny'] else 0.0
    stale = obciazenia(p | {'obciazenia': [o for o in p['obciazenia'] if o['dzialanie'] == 'G']}, None, q_wlasny)
    zmienne = przeslami(p, [o for o in p['obciazenia'] if o['dzialanie'] != 'G'])
    return {
        'id': b['id'],
        'stale': [reakcje(bez_osiadan, [o], SZTYWNOSC) for o in stale],
        'stalePrzeslami': [reakcje(bez_osiadan, [o], SZTYWNOSC) for o in przeslami(p, stale)],
        'osiadanie': reakcje(p, [], EI_betonu(p)) if any(q['osiadanie'] for q in p['belka']['podpory']) else None,
        'zmienne': [{'dzialanie': o['dzialanie'], 'reakcje': reakcje(bez_osiadan, [o], SZTYWNOSC)} for o in zmienne],
    }


if __name__ == '__main__':
    t = time.time()
    belki = json.loads((KATALOG / 'belki.json').read_text())['belki']
    wynik = [skladowe(b) for b in belki]
    (KATALOG / 'reakcje.json').write_text(json.dumps({'belki': wynik}, ensure_ascii=False) + '\n')
    print(f'{len(wynik)} belek, {time.time() - t:.0f} s')
