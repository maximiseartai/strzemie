"""Położenia prętów i dane materiałowe wejściowe.

Położenia liczymy własnym kodem z reguły opisanej w `przekroj/geometria.ts` (ten sam przekrój, inna implementacja).
`porownaj.ts` sprawdza, że obie implementacje dają te same rzędne.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

# gatunek: (fyk, k = ft/fy, eps_uk, żebrowana). Źródło: research/dane/stal.json (PN-EN 1992-1-1 zał. C, PN-B-03264).
STALE: dict[str, tuple[float, float, float, bool]] = {
    'B500A': (500, 1.05, 0.025, True),
    'B500B': (500, 1.08, 0.05, True),
    'B500C': (500, 1.15, 0.075, True),
    'B500SP': (500, 1.15, 0.08, True),
    'RB500W': (500, 1.08, 0.05, True),
    'St0S-b': (220, 1.364, 0.05, False),
    'St3SX-b': (240, 1.333, 0.05, False),
    '18G2-b': (355, 1.352, 0.05, True),
    '25G2S': (395, 1.342, 0.05, True),
    '34GS': (410, 1.341, 0.05, True),
    '20G2VY-b': (490, 1.204, 0.025, True),
}
ES = 200_000.0

# PN-EN 1990 tabl. A1.1, współczynnik wartości quasi-stałej.
PSI2 = {'G': 1.0, 'A': 0.3, 'B': 0.3, 'C': 0.6, 'D': 0.6, 'E': 0.8, 'F': 0.6, 'Gp': 0.3, 'H': 0.0, 'snieg': 0.0, 'wiatr': 0.0}


@dataclass(frozen=True)
class Pret:
    grupa: int
    y: float
    z: float
    fi: float

    @property
    def As(self) -> float:
        return math.pi * self.fi**2 / 4


@dataclass(frozen=True)
class Ksztalt:
    h: float
    bw: float
    bf: float
    hf: float
    polka: str | None

    @property
    def wielokat(self) -> list[tuple[float, float]]:
        b, h = self.bw / 2, self.h
        if self.polka is None:
            return [(-b, 0), (b, 0), (b, h), (-b, h)]
        f, hf = self.bf / 2, self.hf
        if self.polka == 'gora':
            return [(-b, 0), (b, 0), (b, h - hf), (f, h - hf), (f, h), (-f, h), (-f, h - hf), (-b, h - hf)]
        return [(-f, 0), (f, 0), (f, hf), (b, hf), (b, h), (-b, h), (-b, hf), (-f, hf)]

    @property
    def Ac(self) -> float:
        return self.bw * self.h + (self.bf - self.bw) * self.hf

    @property
    def u(self) -> float:
        return 2 * (self.bf + self.h)


def ksztalt(projekt: dict) -> Ksztalt:
    p = projekt['przekroj']
    if p['ksztalt'] == 'prostokat':
        return Ksztalt(p['h'], p['b'], p['b'], 0.0, None)
    return Ksztalt(p['h'], p['bw'], p['bf'], p['hf'], p['polka'])


def klasa(projekt: dict) -> float:
    return float(projekt['materialy']['beton'][1:].split('/')[0])


def fi_strzemion(projekt: dict) -> float:
    return max((s['srednica'] for s in projekt['zbrojenie']['strzemiona']), default=0.0)


def odstep_warstw(fi: float, kruszywo: float) -> float:
    return max(fi, kruszywo + 5, 20)


def rozmiesc(projekt: dict) -> list[list[Pret]]:
    """Pręty każdej grupy. Rzędne y są dokładne, z tylko rozdziela pręty (przy zginaniu jednokierunkowym nie ma znaczenia)."""
    k = ksztalt(projekt)
    grupy = projekt['zbrojenie']['prety']
    brzeg = projekt['zbrojenie']['otulina'] + fi_strzemion(projekt)
    kruszywo = projekt['materialy']['kruszywo']
    wynik: list[list[Pret]] = [[] for _ in grupy]
    zasieg = {'dol': brzeg, 'gora': brzeg}
    for strona in ('dol', 'gora'):
        for warstwa in range(1, 5):
            idx = [i for i, g in enumerate(grupy) if g['polozenie'] == strona and g['warstwa'] == warstwa]
            if not idx:
                continue
            fi_max = max(grupy[i]['srednica'] for i in idx)
            if warstwa > 1:
                zasieg[strona] += odstep_warstw(fi_max, kruszywo)
            razem = sum(grupy[i]['liczba'] for i in idx)
            zs = k.bw / 2 - brzeg - fi_max / 2
            nr = 0
            for i in idx:
                fi = grupy[i]['srednica']
                od_brzegu = zasieg[strona] + fi / 2
                y = od_brzegu if strona == 'dol' else k.h - od_brzegu
                for _ in range(grupy[i]['liczba']):
                    z = 0.0 if razem == 1 else -zs + 2 * zs * nr / (razem - 1)
                    wynik[i].append(Pret(i, y, z, fi))
                    nr += 1
            zasieg[strona] += fi_max
    y_dol, y_gora = zasieg['dol'], k.h - zasieg['gora']
    for i, g in enumerate(grupy):
        if g['polozenie'] != 'bok':
            continue
        na_scianie = math.ceil(g['liczba'] / 2)
        zb = k.bw / 2 - brzeg - g['srednica'] / 2
        for nr in range(g['liczba']):
            y = y_dol + (y_gora - y_dol) * (nr // 2 + 1) / (na_scianie + 1)
            wynik[i].append(Pret(i, y, -zb if nr % 2 == 0 else zb, g['srednica']))
    return wynik


def prety_w(projekt: dict, x: float) -> list[Pret]:
    rozmieszczone = rozmiesc(projekt)
    return [p for i, g in enumerate(projekt['zbrojenie']['prety']) if g['odX'] <= x <= g['doX'] for p in rozmieszczone[i]]


def strzemiona_w(projekt: dict, x: float) -> dict | None:
    return next((s for s in projekt['zbrojenie']['strzemiona'] if s['odX'] <= x <= s['doX']), None)


def granice_zbrojenia(projekt: dict) -> list[float]:
    L = projekt['belka']['dlugosc']
    z = projekt['zbrojenie']
    return sorted({g[k] for g in [*z['prety'], *z['strzemiona']] for k in ('odX', 'doX')} - {0.0, L})
