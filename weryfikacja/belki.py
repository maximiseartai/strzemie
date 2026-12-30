"""Zestaw belek: 150 losowanych z jawnym ziarnem i 15 przypadków granicznych, jako dokumenty Projekt z `schemat.ts`."""

from __future__ import annotations

import copy
import math
import random

from geometria import STALE, klasa, ksztalt, odstep_warstw, rozmiesc

ZIARNO = 20261230
LICZBA_LOSOWYCH = 150

BETONY = ['C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50', 'C45/55', 'C50/60', 'C55/67', 'C60/75', 'C70/85', 'C80/95', 'C90/105']
STALE_PODLUZNE = ['B500SP', 'B500SP', 'B500SP', 'B500A', 'B500B', '34GS', '18G2-b', 'St3SX-b', '25G2S', 'B500C', '20G2VY-b', 'St0S-b']
STALE_STRZEMION = ['B500SP', 'B500SP', 'B500SP', 'St3SX-b', 'St0S-b']
SCHEMATY = ['wolnopodparta', 'wspornik', 'ciagla2', 'przewieszona', 'utwierdzona', 'ciagla3', 'utwierdzona-przegub']
ZMIENNE = ['A', 'B', 'C', 'D', 'E', 'snieg', 'wiatr']

PARAMETRY = {
    'gammaC': 1.4, 'gammaS': 1.15, 'alfaCC': 1, 'alfaCT': 1, 'cotThetaMin': 1, 'cotThetaMax': 2, 'cotTheta': None,
    'kombinacja': '6.10ab', 'gammaGsup': 1.35, 'gammaGinf': 1, 'gammaQ': 1.5, 'ksi': 0.85, 'szachownica': True,
    'wMax': 0.3, 'ugiecieGraniczne': 250,
}


def _podpora(nr: int, x: float, rodzaj: str = 'przegubowa', osiadanie: float = 0.0) -> dict:
    return {'id': 'ABCDEFGH'[nr], 'x': x, 'rodzaj': rodzaj, 'blokujeSkrecanie': True, 'szerokosc': 250, 'osiadanie': osiadanie}


def _grupa(id_: str, polozenie: str, warstwa: int, liczba: int, fi: float, od: float, do: float) -> dict:
    return {'id': id_, 'polozenie': polozenie, 'warstwa': warstwa, 'liczba': liczba, 'srednica': fi, 'odX': od, 'doX': do}


def _strefa(nr: int, od: float, do: float, fi: float, ramiona: int, rozstaw: float) -> dict:
    return {'id': f's-{nr}', 'odX': od, 'doX': do, 'srednica': fi, 'ramiona': ramiona, 'rozstaw': rozstaw}


def _liniowe(id_: str, dzialanie: str, x1: float, x2: float, q1: float, q2: float, e: float = 0.0) -> dict:
    return {'id': id_, 'nazwa': '', 'dzialanie': dzialanie, 'rodzaj': 'liniowe', 'x1': x1, 'x2': x2, 'q1': q1, 'q2': q2, 'mimosrod': e}


def _sila(id_: str, dzialanie: str, x: float, P: float, e: float = 0.0) -> dict:
    return {'id': id_, 'nazwa': '', 'dzialanie': dzialanie, 'rodzaj': 'sila', 'x': x, 'P': P, 'mimosrod': e}


def _projekt(nazwa: str, L: float, podpory: list[dict], przekroj: dict, beton: str, stal: str, stal_s: str, prety: list[dict],
             strzemiona: list[dict], obc: list[dict], **inne) -> dict:
    return {
        'wersja': 1, 'nazwa': nazwa, 'belka': {'dlugosc': L, 'podpory': podpory}, 'przekroj': przekroj,
        'materialy': {'beton': beton, 'stalPodluzna': stal, 'stalStrzemion': stal_s, 'kruszywo': inne.get('kruszywo', 16), 'ciezar': 25},
        'srodowisko': {'ekspozycja': 'XC1', 'wilgotnosc': inne.get('wilgotnosc', 50), 'wiekObciazenia': inne.get('wiek', 28)},
        'zbrojenie': {'otulina': inne.get('otulina', 25), 'prety': prety, 'strzemiona': strzemiona},
        'ciezarWlasny': inne.get('ciezarWlasny', True), 'obciazenia': obc, 'parametry': PARAMETRY | inne.get('parametry', {}),
    }


def _schemat(r: random.Random, schemat: str) -> tuple[float, list[dict], float]:
    """(długość, podpory, rozpiętość do oszacowania momentu)."""
    p = lambda a, b: round(r.uniform(a, b) * 2) / 2
    utw = 'utwierdzenie'
    if schemat == 'wolnopodparta':
        L = p(3, 9)
        return L, [_podpora(0, 0), _podpora(1, L)], L
    if schemat == 'wspornik':
        L = p(1.5, 3.5)
        return L, [_podpora(0, 0, utw)] if r.random() < 0.6 else [_podpora(0, L, utw)], 2 * L
    if schemat == 'utwierdzona':
        L = p(4, 9)
        return L, [_podpora(0, 0, utw), _podpora(1, L, utw)], 0.8 * L
    if schemat == 'utwierdzona-przegub':
        L = p(4, 9)
        return L, [_podpora(0, 0, utw), _podpora(1, L)], L
    if schemat == 'ciagla2':
        a, b = p(3, 8), p(3, 8)
        return a + b, [_podpora(0, 0), _podpora(1, a), _podpora(2, a + b)], max(a, b)
    if schemat == 'ciagla3':
        a, b, c = p(3, 6), p(3.5, 7), p(3, 6)
        return a + b + c, [_podpora(0, 0), _podpora(1, a), _podpora(2, a + b), _podpora(3, a + b + c)], max(a, b, c)
    w1, a = p(1, 2), p(4, 7)
    if r.random() < 0.5:
        return w1 + a, [_podpora(0, w1), _podpora(1, w1 + a)], a
    w2 = p(1, 2)
    return w1 + a + w2, [_podpora(0, w1), _podpora(1, w1 + a)], a


def _przekroj(r: random.Random, nr: int, l: float) -> dict:
    h = min(max(round(l * 1000 / r.uniform(9, 14) / 50) * 50, 300), 900)
    bw = max(round(h * r.uniform(0.4, 0.65) / 50) * 50, 200)
    los = nr % 10
    if los < 6:
        return {'ksztalt': 'prostokat', 'b': bw, 'h': h}
    hf = r.choice([80, 100, 120, 150])
    return {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bw + 2 * r.choice([100, 150, 250, 400, 600]), 'hf': hf,
            'polka': 'dol' if los == 9 else 'gora'}


def _mieszcza_sie(bw: float, otulina: float, fi_s: float, fi: float, kruszywo: float) -> int:
    odstep = odstep_warstw(fi, kruszywo)
    return max(2, int((bw - 2 * (otulina + fi_s) + odstep) // (fi + odstep)))


def _warstwy(r: random.Random, strona: str, As: float, bw: float, otulina: float, fi_s: float, kruszywo: float, L: float) -> list[dict]:
    """Pręty o polu zbliżonym do As, w jednej warstwie albo w dwóch, gdy się nie mieszczą."""
    fi = r.choice([f for f in (12, 14, 16, 20, 25, 28, 32) if 2 <= math.ceil(As / (math.pi * f**2 / 4)) <= 10] or [32 if As > 5000 else 10])
    n = max(2, round(As / (math.pi * fi**2 / 4)))
    mieszcza = _mieszcza_sie(bw, otulina, fi_s, fi, kruszywo)
    grupy = [_grupa(f'{strona}-1', strona, 1, min(n, mieszcza), fi, 0, L)]
    if n > mieszcza:
        grupy.append(_grupa(f'{strona}-2', strona, 2, min(max(n - mieszcza, 2), mieszcza), fi, 0, L))
    return grupy


def _losowa(r: random.Random, nr: int) -> dict:
    schemat = SCHEMATY[nr % len(SCHEMATY)]
    beton = BETONY[(nr * 5 + nr // 12) % len(BETONY)]
    stal = STALE_PODLUZNE[(nr * 7 + nr // 12) % len(STALE_PODLUZNE)]
    L, podpory, l_obl = _schemat(r, schemat)
    przekroj = _przekroj(r, nr, l_obl)
    bw, h = przekroj.get('bw', przekroj.get('b')), przekroj['h']
    otulina, kruszywo, fi_s = r.choice([20, 25, 30, 35, 40]), r.choice([8, 16, 16, 22, 32]), r.choice([6, 8, 8, 10, 12])
    geste = nr % 7 == 3  # gęste strzemiona, przy których najkorzystniejszy kąt wypada wewnątrz przedziału
    if geste:
        fi_s = 12

    # Dolne i górne zbrojenie według schematu. Stopień zbrojenia od minimalnego do okolic granicznego.
    rho = math.exp(r.uniform(math.log(0.003), math.log(0.018)))
    glowne, drugie = rho * bw * 0.9 * h, rho * r.uniform(0.2, 0.6) * bw * 0.9 * h
    dol, gora = {'wolnopodparta': (glowne, drugie), 'wspornik': (drugie, glowne)}.get(schemat, (glowne, glowne * r.uniform(0.7, 1.2)))
    prety = _warstwy(r, 'dol', dol, bw, otulina, fi_s, kruszywo, L) + _warstwy(r, 'gora', gora, bw, otulina, fi_s, kruszywo, L)
    if nr % 6 == 4 and len(prety) == 2:
        # Dodatkowe pręty tylko na części długości, w tej samej warstwie.
        fi, od, do = prety[0]['srednica'], round(0.2 * L * 20) / 20, round(0.8 * L * 20) / 20
        wolne = _mieszcza_sie(bw, otulina, fi_s, fi, kruszywo) - prety[0]['liczba']
        if wolne > 0:
            prety.append(_grupa('dol-dod', 'dol', 1, min(r.choice([1, 2]), wolne), fi, od, do))
    skrecana = nr % 4 == 1
    if skrecana and h >= 450:
        prety.append(_grupa('bok-1', 'bok', 1, r.choice([2, 4]), 12, 0, L))

    ramiona = 4 if bw >= 400 and not skrecana else 2
    rozstaw = [50, 75] if geste else [r.choice([75, 100, 125, 150]), r.choice([150, 200, 250, 300])]
    a = round(0.25 * L * 20) / 20
    if nr % 3 == 0:
        strzemiona = [_strefa(1, 0, a, fi_s, ramiona, rozstaw[0]), _strefa(2, a, round(L - a, 2), fi_s, ramiona, rozstaw[1]),
                      _strefa(3, round(L - a, 2), L, fi_s, ramiona, rozstaw[0])]
    else:
        strzemiona = [_strefa(1, 0, L, fi_s, ramiona, r.choice(rozstaw))]

    # Obciążenie zmierza do wybranej części nośności, żeby belki były i niezarysowane, i mocno wytężone.
    fyd = STALE[stal][0] / 1.15
    q = r.choice([0.2, 0.7, 1.0, 1.2]) * 0.9 * 0.88 * h * glowne * fyd / 1e6 * 9 / l_obl**2
    e = lambda: r.choice([-100, 50, 100, 150]) if skrecana else 0
    x = lambda: round(r.uniform(0.1, 0.95) * L * 20) / 20
    Q = lambda: r.choice(ZMIENNE)
    obc = [_liniowe('q-g', 'G', 0, L, round(0.6 * q, 1), round(0.6 * q, 1))]
    rodzaje = [['liniowe'], ['sila', 'sila'], ['trapez'], ['liniowe', 'moment'], ['trapez', 'sila'], ['sila', 'moment', 'trapez']][nr % 6]
    for i, rodzaj in enumerate(rodzaje):
        w = 0.4 * q / len(rodzaje)
        if rodzaj == 'liniowe':
            obc.append(_liniowe(f'o-{i}', Q(), 0, L, round(w, 1), round(w, 1), e()))
        elif rodzaj == 'sila':
            obc.append(_sila(f'o-{i}', Q(), x(), round(w * l_obl * 0.6, 1), e()))
        elif rodzaj == 'moment':
            obc.append({'id': f'o-{i}', 'nazwa': '', 'dzialanie': Q(), 'rodzaj': 'moment', 'x': x(), 'M': round(r.choice([-1, 1]) * w * l_obl**2 / 12, 1)})
        else:
            x1 = round(r.uniform(0, 0.4) * L * 20) / 20
            x2 = round(r.uniform(0.6, 1) * L * 20) / 20
            obc.append(_liniowe(f'o-{i}', Q(), x1, x2, round(w * r.uniform(0, 1), 1), round(w * r.uniform(1, 2), 1), e()))
    if skrecana:
        obc.append({'id': 't-1', 'nazwa': '', 'dzialanie': Q(), 'rodzaj': 'skrecajacy', 'x': x(), 'T': round(q * l_obl / 40, 1)})
        if nr % 8 == 1:
            obc.append({'id': 't-2', 'nazwa': '', 'dzialanie': 'G', 'rodzaj': 'skrecajace_liniowe', 'x1': 0, 'x2': L,
                        't1': round(q / 60, 2), 't2': round(q / 30, 2)})
        if len(podpory) > 2:
            podpory[1]['blokujeSkrecanie'] = r.random() < 0.5
    if nr % 5 == 2 and len(podpory) > 1:
        podpory[-1]['osiadanie'] = r.choice([2, 5, 8])

    return _projekt(f'{schemat} {nr + 1}', L, podpory, przekroj, beton, stal, STALE_STRZEMION[nr % len(STALE_STRZEMION)], prety, strzemiona, obc,
                    otulina=otulina, kruszywo=kruszywo, wilgotnosc=r.choice([40, 50, 65, 80]), wiek=r.choice([7, 14, 28, 90]),
                    ciezarWlasny=nr % 5 != 0, parametry={'cotTheta': None if geste else [None, None, None, 1, 1.5, 2][nr % 6]})


def _graniczne() -> list[tuple[str, dict]]:
    H = lambda L: [_podpora(0, 0), _podpora(1, L)]
    prost = lambda b, h: {'ksztalt': 'prostokat', 'b': b, 'h': h}
    teowy = lambda bw, h, bf, hf, polka='gora': {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': polka}
    q = lambda v, L: [_liniowe('q-g', 'G', 0, L, v, v)]
    s8 = lambda L, s=150: [_strefa(1, 0, L, 8, 2, s)]

    def swobodna(opis, L, prz, beton, prety, v, strzemiona=None, stal='B500SP', stal_s='B500SP', **inne):
        grupy = [_grupa(f'{p}-{w}', p, w, n, fi, 0, L) for p, w, n, fi in prety]
        return opis, _projekt(opis, L, H(L), prz, beton, stal, stal_s, grupy, s8(L) if strzemiona is None else strzemiona, q(v, L), **inne)

    przypadki = [
        swobodna('bardzo mało stali, 2 pręty 6 mm w C50/60, nośność poniżej momentu rysującego', 5, prost(300, 600), 'C50/60', [('dol', 1, 2, 6)], 1),
        swobodna('jeden pręt 8 mm pod szeroką półką', 4, teowy(200, 500, 1500, 120), 'C30/37', [('dol', 1, 1, 8), ('gora', 1, 2, 8)], 1),
        swobodna('mało stali klasy A, z gałęzią wznoszącą decydowałoby zerwanie pręta', 5, prost(250, 500), 'C35/45', [('dol', 1, 2, 8), ('gora', 1, 2, 8)], 2, stal='B500A'),
        swobodna('przezbrojenie, dwie warstwy 32 mm w C20/25', 6, prost(300, 500), 'C20/25', [('dol', 1, 4, 32), ('dol', 2, 4, 32), ('gora', 1, 2, 12)], 40),
        swobodna('przezbrojenie C90/105, cztery warstwy 32 mm', 7, prost(300, 700), 'C90/105', [('dol', w, 4, 32) for w in (1, 2, 3, 4)] + [('gora', 1, 2, 16)], 120),
        swobodna('zbrojenie symetryczne, górne tak duże jak dolne', 5, prost(300, 450), 'C25/30', [('dol', 1, 4, 25), ('gora', 1, 4, 25)], 40),
        swobodna('brak strzemion, przekrój prostokątny', 4, prost(250, 400), 'C25/30', [('dol', 1, 3, 16)], 10, strzemiona=[]),
        swobodna('strzemiona tylko przy podporach, środek bez strzemion', 6, teowy(250, 550, 800, 100), 'C30/37', [('dol', 1, 4, 20), ('gora', 1, 2, 12)], 25,
                 strzemiona=[_strefa(1, 0, 1.5, 8, 2, 150), _strefa(2, 4.5, 6, 8, 2, 150)]),
    ]
    # Oś obojętna na granicy półki. Dopóki x ≤ h_f, przekrój teowy działa jak prostokąt b_f, więc x bierzemy z takiego prostokąta.
    from przekroje import Materialy, PrzekrojSc

    baza = swobodna('', 6, teowy(250, 600, 600, 100), 'C30/37', [('dol', 1, 4, 25), ('dol', 2, 4, 25), ('gora', 1, 2, 12)], 60)[1]
    prostokat = copy.deepcopy(baza)
    prostokat['przekroj'] = prost(600, 600)
    prety = [p for g in rozmiesc(baza) for p in g]
    x_osi = PrzekrojSc(ksztalt(prostokat), tuple(prety), Materialy(klasa(baza), klasa(baza) / 1.4, 500 / 1.15, 1.15, 0.08)).nosnosc('dol', netto=True)['x']
    for opis, hf in (('oś obojętna dokładnie na spodzie półki, h_f = x', round(x_osi, 1)),
                     ('oś obojętna 3 mm pod półką', round(x_osi - 3, 1)),
                     ('blok prostokątny dokładnie na spodzie półki, h_f = 0,8x', round(0.8 * x_osi, 1))):
        p = copy.deepcopy(baza)
        p['nazwa'], p['przekroj']['hf'] = opis, float(hf)
        przypadki.append((opis, p))
    przypadki += [
        swobodna('bardzo gęste strzemiona, decyduje ściskany krzyżulec', 4, prost(200, 500), 'C20/25', [('dol', 1, 2, 25), ('dol', 2, 2, 25), ('gora', 1, 2, 12)], 40,
                 strzemiona=[_strefa(1, 0, 4, 12, 2, 50)]),
        swobodna('belka szeroka i niska, k = 2 we wzorze na V_Rd,c', 5, prost(1000, 200), 'C30/37', [('dol', 1, 8, 16), ('gora', 1, 4, 10)], 12, otulina=20),
        swobodna('belka wysoka 1500 mm z prętami bocznymi', 12, prost(400, 1500), 'C40/50', [('dol', 1, 5, 28), ('gora', 1, 4, 16), ('bok', 1, 10, 12)], 60, otulina=40),
        swobodna('półka rozciągana, stal gładka St0S-b', 5, teowy(300, 500, 700, 120, 'dol'), 'C20/25', [('dol', 1, 4, 25), ('gora', 1, 2, 16)], 15, stal='St0S-b', stal_s='St0S-b'),
    ]
    return przypadki


def zestaw() -> list[dict]:
    r = random.Random(ZIARNO)
    losowe = [{'id': f'L{i + 1:03d}', 'opis': p['nazwa'], 'projekt': p} for i, p in ((i, _losowa(r, i)) for i in range(LICZBA_LOSOWYCH))]
    graniczne = [{'id': f'G{i + 1:02d}', 'opis': opis, 'projekt': p} for i, (opis, p) in enumerate(_graniczne())]
    return losowe + graniczne
