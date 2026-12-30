"""Liczy wartości odniesienia dla całego zestawu belek i zapisuje `odniesienie/*.json`.

Uruchomienie: `uv run oblicz.py` w katalogu weryfikacja.
"""

from __future__ import annotations

import os

for zmienna in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ.setdefault(zmienna, '1')

import json
import math
import time
import warnings
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from importlib.metadata import version
from pathlib import Path

import numpy as np

import belki
import norma
from geometria import PSI2, STALE, Ksztalt, fi_strzemion, granice_zbrojenia, klasa, ksztalt, prety_w, rozmiesc, strzemiona_w
from przekroje import Materialy, PrzekrojCp, PrzekrojSc, naprezenia
from statyka import STRONA, anastruct_mv, obciazenia, pynite

KATALOG = Path(__file__).parent / 'odniesienie'
PROCESY = 4
UDZIALY_KRZYWEJ = (0.05, 0.2, 0.5, 0.9)
ODCINKI_UGIECIA = 40


def zaokraglij(v):
    """7 cyfr znaczących: więcej niż dokładność bibliotek, a plik jest powtarzalny."""
    if isinstance(v, dict):
        return {k: zaokraglij(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [zaokraglij(x) for x in v]
    if isinstance(v, (float, np.floating)):
        return float(f'{v:.7g}') if abs(v) > 1e-9 else 0.0
    if isinstance(v, (np.integer, np.bool_)):
        return v.item()
    return v


def skoki(projekt: dict) -> list[float]:
    L = projekt['belka']['dlugosc']
    s = {p['x'] for p in projekt['belka']['podpory']} | {o['x'] for o in projekt['obciazenia'] if 'x' in o}
    return sorted(x for x in s if 0 < x < L)


def stacje(projekt: dict) -> list[tuple[float, str | None]]:
    L = projekt['belka']['dlugosc']
    s = skoki(projekt)
    zwykle = [(L * i / 20, None) for i in range(21) if all(abs(L * i / 20 - x) > 1e-6 for x in s)]
    return sorted(zwykle + [(x, strona) for x in s for strona in 'LP'], key=lambda t: (t[0], t[1] or ''))


def zmienne_przeslami(projekt: dict) -> list[dict]:
    """Obciążenia zmienne z ψ₂, każde pocięte na przęsła i wsporniki.

    PN-EN 1990 pozwala pominąć obciążenie zmienne tam, gdzie działa korzystnie, a norma nie mówi, który układ ma pokazać program.
    `porownaj.ts` sprawdza więc, czy stan quasi-stały silnika jest sumą G i jakiegoś podzbioru tych części.
    """
    L = projekt['belka']['dlugosc']
    g = sorted({0.0, L, *(p['x'] for p in projekt['belka']['podpory'])})
    czesci = []
    for o in obciazenia(projekt | {'obciazenia': [o for o in projekt['obciazenia'] if o['dzialanie'] != 'G']}, PSI2):
        if 'x' in o:
            czesci.append(o)
            continue
        a, b = ('q1', 'q2') if o['rodzaj'] == 'liniowe' else ('t1', 't2')
        for p, k in zip(g, g[1:]):
            x1, x2 = max(o['x1'], p), min(o['x2'], k)
            if x2 - x1 > 1e-9:
                w = lambda x: o[a] + (o[b] - o[a]) * (x - o['x1']) / (o['x2'] - o['x1'])
                czesci.append(o | {'x1': x1, 'x2': x2, a: w(x1), b: w(x2)})
    return czesci


def wyznaczalna(projekt: dict) -> bool:
    return sum(2 if p['rodzaj'] == 'utwierdzenie' else 1 for p in projekt['belka']['podpory']) == 2


class Belka:
    def __init__(self, projekt: dict) -> None:
        self.projekt = projekt
        self.k: Ksztalt = ksztalt(projekt)
        self.par = projekt['parametry']
        self.fck = klasa(projekt)
        fyk, wzm, eps_uk, self.zebrowana = STALE[projekt['materialy']['stalPodluzna']]
        self.fyk, self.fywk = fyk, STALE[projekt['materialy']['stalStrzemion']][0]
        self.fcd = self.par['alfaCC'] * self.fck / self.par['gammaC']
        self.m = Materialy(self.fck, self.fcd, fyk / self.par['gammaS'], wzm, eps_uk)
        self.L = projekt['belka']['dlugosc']
        self.q_wlasny = projekt['materialy']['ciezar'] * self.k.Ac / 1e6 if projekt['ciezarWlasny'] else 0.0
        self.pelz = norma.pelzanie(self.k, self.fck, projekt['srodowisko']['wilgotnosc'], projekt['srodowisko']['wiekObciazenia'])
        self.Eceff = self.m.Ecm / (1 + self.pelz['phi'])
        self.sc = lru_cache(None)(lambda prety: PrzekrojSc(self.k, prety, self.m))
        self.f1 = lru_cache(None)(lambda prety, Ec: self.sc(prety).faza1(Ec))
        self.f2 = lru_cache(None)(lambda prety, strona, Ec, netto: self.sc(prety).faza2(strona, Ec, netto))

    @property
    def EI_brutto(self) -> float:
        """E_cm·I samego betonu, kNm²."""
        k = self.k
        ab, af = k.bw * k.h, (k.bf - k.bw) * k.hf
        yf = k.h - k.hf / 2 if k.polka == 'gora' else k.hf / 2
        yc = (ab * k.h / 2 + af * yf) / (ab + af)
        I = k.bw * k.h**3 / 12 + ab * (k.h / 2 - yc)**2 + (k.bf - k.bw) * k.hf**3 / 12 + af * (yf - yc)**2
        return self.m.Ecm * I / 1e9

    def EI_sprowadzone(self) -> tuple[list[float], list[float]]:
        w = [0.0, *granice_zbrojenia(self.projekt), self.L]
        return w, [self.f1(tuple(prety_w(self.projekt, (a + b) / 2)), self.m.Ecm)[0] / 1e9 for a, b in zip(w, w[1:])]

    def moment_rysujacy(self, prety, strona: str) -> float:
        EI, ys = self.f1(prety, self.m.Ecm)
        return self.m.fctm * EI / self.m.Ecm / (ys if strona == 'dol' else self.k.h - ys) / 1e6


def statyka(b: Belka, bledy: dict) -> dict:
    p = b.projekt
    st = stacje(p)
    x = np.array([v + {'L': -STRONA, 'P': STRONA, None: 0.0}[s] for v, s in st])
    osiada = any(q['osiadanie'] for q in p['belka']['podpory'])
    spr = b.EI_sprowadzone()
    wynik = {'x': [v for v, _ in st], 'strona': [s for _, s in st]}
    sztywnosci = {'EIbrutto': b.EI_brutto}
    if not wyznaczalna(p):
        sztywnosci['EIsprowadzone'] = spr
    sily = lambda r: {'M': r.M, 'V': r.V, 'T': r.T, 'reakcje': r.reakcje}

    obc = obciazenia(p, None, b.q_wlasny)
    teraz = {n: pynite(p, obc, EI, x) for n, EI in sztywnosci.items()}
    wynik['teraz'] = {n: sily(r) for n, r in teraz.items()}
    # Pewność z zapasem 10% i bez wytrzymałości na zginanie f_ctm,fl, żeby nie zależeć od wyboru silnika.
    mcr = min(b.moment_rysujacy(tuple(prety_w(p, v)), s) for v in x for s in ('dol', 'gora'))
    wynik['niezarysowana'] = bool(np.abs(teraz['EIbrutto'].M).max() < 0.9 * mcr)
    sprez = teraz.get('EIsprowadzone') or pynite(p, obc, spr, x)
    wynik['ugiecieSprezyste'] = {'EIbrutto': teraz['EIbrutto'].f, 'EIsprowadzone': sprez.f}
    if not osiada:
        xa, M, V = anastruct_mv(p, obc, b.EI_brutto)
        r = pynite(p, obc, b.EI_brutto, xa)
        bledy['M: anastruct / PyNite'].append(np.abs(M - r.M).max() / max(np.abs(r.M).max(), 1e-9))
        bledy['V: anastruct / PyNite'].append(np.abs(V - r.V).max() / max(np.abs(r.V).max(), 1e-9))
    if wyznaczalna(p):
        f = {f'beta{beta}': ugiecie_zarysowane(b, obc, x, beta) for beta in (1.0, 0.5)}
        if all(v is not None for v in f.values()):
            wynik['ugiecieZarysowane'] = f

    bez_osiadan = p | {'belka': p['belka'] | {'podpory': [q | {'osiadanie': 0} for q in p['belka']['podpory']]}}
    stale = [o for o in obciazenia(p, defaultdict(float, G=1.0), b.q_wlasny)]
    czesci = zmienne_przeslami(p)
    wynik['quasiStala'] = {
        n: {'baza': sily(pynite(p, stale, EI, x)), 'zmienne': [sily(pynite(bez_osiadan, [o], EI, x)) for o in czesci]} for n, EI in sztywnosci.items()}
    if osiada and not wyznaczalna(p):
        # Siły od osiadania są proporcjonalne do sztywności, a ta maleje przez pełzanie. Reszta od skali sztywności nie zależy.
        pelz = (spr[0], [v / (1 + b.pelz['phi']) for v in spr[1]])
        wynik['quasiStala']['EIpelzanie'] = {'baza': sily(pynite(p, stale, pelz, x)), 'zmienne': wynik['quasiStala']['EIsprowadzone']['zmienne']}
    return wynik


def ugiecie_zarysowane(b: Belka, obc: list[dict], x: np.ndarray, beta: float) -> np.ndarray | None:
    """Ugięcie doraźne wg 7.4.3: E_cm, bez pełzania i skurczu, krzywizna z (7.18), (7.19). Tylko belki wyznaczalne,
    bo tam M nie zależy od sztywności, więc wystarczy podstawić EI = M/κ na krótkich odcinkach.
    None, gdy stal gdziekolwiek się uplastycznia, bo wtedy ten liniowy model nie obowiązuje."""
    w = sorted({*np.linspace(0, b.L, ODCINKI_UGIECIA + 1).round(6).tolist(), *granice_zbrojenia(b.projekt)})
    srodki = np.array([(p + q) / 2 for p, q in zip(w, w[1:])])
    M = pynite(b.projekt, obc, b.EI_brutto, srodki).M
    EI = []
    for s, m in zip(srodki, M):
        prety = tuple(prety_w(b.projekt, s))
        strona = 'dol' if m > 0 else 'gora'
        k1 = 1 / b.f1(prety, b.m.Ecm)[0]
        mcr = b.moment_rysujacy(prety, strona)
        zeta = 0.0 if abs(m) <= mcr else 1 - beta * (mcr / abs(m))**2
        k2 = 0.0
        if zeta:
            EI2, xii = b.f2(prety, strona, b.m.Ecm, True)
            if max(naprezenia(EI2, xii, m, strona, b.k.h, b.m.Ecm, list(prety))['prety'].values()) > b.fyk:
                return None
            k2 = 1 / EI2
        EI.append(1 / (zeta * k2 + (1 - zeta) * k1) / 1e9)
    return pynite(b.projekt, obc, (w, EI), x).f


def miejsca(b: Belka) -> list[tuple[float, str]]:
    """Do dwóch przekrojów: największy moment dodatni i ujemny, na siatce L/40, z dala od końców, skoków i zmian zbrojenia."""
    zakazane = [0.0, b.L, *skoki(b.projekt), *granice_zbrojenia(b.projekt)]
    x = np.array([v for v in (b.L * i / 40 for i in range(41)) if all(abs(v - z) > b.L / 60 for z in zakazane)])
    M = pynite(b.projekt, obciazenia(b.projekt, None, b.q_wlasny), b.EI_brutto, x).M
    prog = 0.05 * np.abs(M).max()
    kandydaci = [(int(i), s) for i, s in ((M.argmax(), 'dol'), (M.argmin(), 'gora')) if M[i] * (1 if s == 'dol' else -1) > prog]
    kandydaci.sort(key=lambda t: -abs(M[t[0]]))
    return [(float(x[i]), s) for i, s in kandydaci]


def ma_rozciagane(b: Belka, prety, strona: str) -> bool:
    return any(p.y < b.k.h / 2 if strona == 'dol' else p.y > b.k.h / 2 for p in prety)


def trzymane(b: Belka, prety, strona: str, x: float) -> tuple:
    """Pręty do M_Rd bez ściskanych, których nie trzymają strzemiona o rozstawie do 15φ, 9.2.1.2(3).

    Przy małym x pręty przeciwnej strony są rozciągane i zostają. O tym decyduje oś obojętna przekroju ze wszystkimi prętami.
    """
    strz = strzemiona_w(b.projekt, x)
    os_ = b.sc(prety).nosnosc(strona, True)['x']
    sciskany = lambda q: (b.k.h - q.y if strona == 'dol' else q.y) < os_
    return tuple(q for q in prety if not sciskany(q) or (strz is not None and strz['rozstaw'] <= 15 * q.fi))


def przekroj(b: Belka, x: float, strona: str, glowny: bool, bledy: dict) -> dict:
    p, k, m = b.projekt, b.k, b.m
    prety = tuple(prety_w(p, x))
    sc, cp = b.sc(prety), PrzekrojCp(k, prety, m)
    rozne = lambda nazwa, a, c: bledy[nazwa].append(abs(a / c - 1))
    # Pręt ucięty w przęśle blisko x niesie tylko część siły (8.4). Końce belki pomijamy, bo tam zakłada się pełne zakotwienie.
    konce = [abs(x - v) * 1000 for q in prety for v in (p['zbrojenie']['prety'][q.grupa]['odX'], p['zbrojenie']['prety'][q.grupa]['doX']) if 0 < v < b.L]
    wynik: dict = {'x': x, 'strona': strona, 'bliskoKoncaPreta': bool(konce) and min(konce) < 50 * max(q.fi for q in prety) + k.h, 'MRd': {}}

    for s in ('dol', 'gora'):
        if not ma_rozciagane(b, prety, s):
            continue
        nosne = trzymane(b, prety, s, x)
        scn = b.sc(nosne)
        w = {'scNetto': scn.nosnosc(s, True), 'scBrutto': scn.nosnosc(s, False), 'scWzmocnienie': scn.nosnosc(s, True, wzmocnienie=True)}
        rozne('MRd: beton w miejscu prętów brutto / netto', w['scBrutto']['MRd'], w['scNetto']['MRd'])
        rozne('MRd: stal ze wzmocnieniem / pozioma', w['scWzmocnienie']['MRd'], w['scNetto']['MRd'])
        if glowny or s == strona:
            w['cp'] = (cp if nosne == prety else PrzekrojCp(k, nosne, m)).nosnosc(s)
            rozne('MRd: concreteproperties / structuralcodes', w['cp']['MRd'], w['scNetto']['MRd'])
            rozne('x: concreteproperties / structuralcodes', w['cp']['x'], w['scNetto']['x'])
        wynik['MRd'][s] = w

    if glowny:
        # Krzywa opisuje przekrój ze wszystkimi prętami, bo odpowiada na pytanie, jak belka się zachowa, a nie ile wolno policzyć.
        kappa = [f * sc.nosnosc(strona, True)['krzywizna'] for f in UDZIALY_KRZYWEJ]
        a, eps = sc.krzywa(strona, kappa, True)
        c = cp.krzywa(strona, kappa, eps)
        wynik['krzywaMK'] = {'krzywizna': kappa, 'scNetto': a, 'cp': c}
        for u, v in zip(a, c):
            rozne('M(κ): concreteproperties / structuralcodes', v, u)

    # Przekrój zarysowany.
    mcr = b.moment_rysujacy(prety, strona)
    wynik['Mcr'] = {'sprowadzony': mcr, 'cp': cp.moment_rysujacy(strona)}
    rozne('Mcr: concreteproperties / structuralcodes', wynik['Mcr']['cp'], mcr)
    wynik['naprezenia'] = {}
    for stan, wsp, Ec in (('teraz', None, m.Ecm), ('quasiStala', PSI2, b.Eceff)):
        M = float(pynite(p, obciazenia(p, wsp, b.q_wlasny), b.EI_brutto, np.array([x])).M[0])
        if M * (1 if strona == 'dol' else -1) <= 0:
            continue
        w = {'M': M}
        for nazwa, (EI, xii) in (('scNetto', b.f2(prety, strona, Ec, True)), ('scBrutto', b.f2(prety, strona, Ec, False)), ('cp', cp.faza2(strona, Ec))):
            w[nazwa] = {'x': xii} | naprezenia(EI, xii, M, strona, k.h, Ec, prety)
        rozne('σ_c zarysowany: concreteproperties / structuralcodes', w['cp']['betonSkrajny'], w['scNetto']['betonSkrajny'])
        rozne('σ_c zarysowany: brutto / netto', w['scBrutto']['betonSkrajny'], w['scNetto']['betonSkrajny'])
        skrajny = max(w['scNetto']['prety'], key=lambda g: w['scNetto']['prety'][g])
        rozne('σ_s zarysowany: concreteproperties / structuralcodes', w['cp']['prety'][skrajny], w['scNetto']['prety'][skrajny])
        rozne('σ_s zarysowany: brutto / netto', w['scBrutto']['prety'][skrajny], w['scNetto']['prety'][skrajny])
        wynik['naprezenia'][stan] = w

    # d i A_sl do ścinania: wszystkie pręty strony rozciąganej (bez bocznych).
    rozc = [q for q in prety if p['zbrojenie']['prety'][q.grupa]['polozenie'] == strona]
    otulina_podl = p['zbrojenie']['otulina'] + fi_strzemion(p)
    if rozc:
        As = sum(q.As for q in rozc)
        d = sum(q.As * (k.h - q.y if strona == 'dol' else q.y) for q in rozc) / As
        strz = strzemiona_w(p, x)
        s = norma.scinanie(k, d, As, b.fck, b.fcd, b.fywk, strz, b.par)
        bp = norma.scinanie_blueprints(k, d, As, b.fck, b.fcd, b.fywk, strz, b.par, s.get('cotTheta'))
        for n, v in bp.items():
            rozne(f'{n}: Blueprints / structuralcodes', v, s[n])
        fi_max = max(q.fi for q in rozc)
        # A_sl liczy się tylko, gdy pręty sięgają l_bd + d poza przekrój. Przyjmujemy l_bd = 50φ.
        zapas = min(min(x - g['odX'], g['doX'] - x) for g in (p['zbrojenie']['prety'][q.grupa] for q in rozc)) * 1000
        s['pelneZakotwienie'] = zapas >= 50 * fi_max + d
        wynik['scinanie'] = s
        if strz is not None:
            osie = {otulina_podl + q.fi / 2 for q in prety if p['zbrojenie']['prety'][q.grupa]['polozenie'] != 'bok'}
            # (6.28) wymaga sumy prętów po obwodzie. Gdy pasy są nierówne, bezpieczniej policzyć dwa razy słabszy pas,
            # z prętami bocznymi po połowie.
            polozenie = lambda q: p['zbrojenie']['prety'][q.grupa]['polozenie']
            pas = lambda gdzie: sum(q.As * {gdzie: 1.0, 'bok': 0.5}.get(polozenie(q), 0.0) for q in prety)
            As_podl = {'suma': sum(q.As for q in prety), 'slabszyPas': 2 * min(pas('dol'), pas('gora'))}
            wynik['skrecanie'] = {
                f'{n}-{na}': norma.skrecanie(k, c, Asl, b.fck, b.fcd, m.fctm, m.fyd, b.fywk, strz, b.par, s['cotTheta'])
                for n, c in (('osMin', min(osie)), ('osMax', max(osie))) for na, Asl in As_podl.items()}

    # Rysa: tylko jedna warstwa rozciągana w środniku, bo dla półki rozciąganej norma nie rozstrzyga szerokości A_c,eff.
    qs = wynik['naprezenia'].get('quasiStala')
    if rozc and qs and k.polka != strona and all(p['zbrojenie']['prety'][q.grupa]['warstwa'] == 1 for q in rozc):
        wynik['rysa'] = {}
        for wariant in ('scNetto', 'scBrutto'):
            sigma = max(qs[wariant]['prety'][str(q.grupa)] for q in rozc)
            r = norma.rysa(k, strona, rozc, otulina_podl, qs[wariant]['x'], sigma, m.Ecm, m.fctm, b.zebrowana)
            wynik['rysa'][wariant] = r | {'sigmaS': sigma}
            rozne('wk: Blueprints / structuralcodes', r.pop('wkBlueprints'), r['wk'])
            wynik['rysa'][wariant].pop('wkBlueprints')
    return wynik


def policz(b: dict) -> tuple[dict, dict]:
    warnings.filterwarnings('ignore', category=RuntimeWarning)
    bledy: dict = defaultdict(list)
    belka = Belka(b['projekt'])
    try:
        wynik = {
            'id': b['id'],
            'yPretow': [g[0].y for g in rozmiesc(b['projekt'])],
            'wyznaczalna': wyznaczalna(b['projekt']),
            'osiadanie': any(p['osiadanie'] for p in b['projekt']['belka']['podpory']),
            'pelzanie': belka.pelz,
            'statyka': statyka(belka, bledy),
            'przekroje': [przekroj(belka, x, s, i == 0, bledy) for i, (x, s) in enumerate(miejsca(belka))],
        }
    except Exception as e:
        raise RuntimeError(f'belka {b["id"]} ({b["opis"]})') from e
    return zaokraglij(wynik), dict(bledy)


def wzory_zamkniete() -> list[dict]:
    """Kontrola PyNite na wzorach, zanim cokolwiek od niego zależy."""
    EI, L, q, P, a, d = 5e4, 6.0, 12.0, 80.0, 2.0, 0.004
    pod = lambda *t: [{'id': str(i), 'x': x, 'rodzaj': r, 'blokujeSkrecanie': True, 'szerokosc': 0, 'osiadanie': o} for i, (x, r, o) in enumerate(t)]
    H, U = 'przegubowa', 'utwierdzenie'
    ciagle = {'rodzaj': 'liniowe', 'x1': 0.0, 'x2': L, 'q1': q, 'q2': q, 'mimosrod': 100}
    trojkat = ciagle | {'q1': 0.0, 'mimosrod': 0}
    sila = {'rodzaj': 'sila', 'x': a, 'P': P, 'mimosrod': 0}
    licz = lambda podpory, obc, x: pynite({'belka': {'dlugosc': L, 'podpory': podpory}}, obc, EI, np.array([x]))
    b = L - a
    r1, r2 = licz(pod((0.0, H, 0), (L, H, 0)), [ciagle], L / 2), licz(pod((0.0, U, 0), (L, U, 0)), [sila], a)
    r3, r4 = licz(pod((0.0, U, 0), (L, H, d * 1000)), [], 0.0), licz(pod((0.0, U, 0), (L, H, 0)), [trojkat], 0.0)
    r5 = licz(pod((0.0, H, 0), (L, H, 0)), [ciagle], 0.0)
    lista = [
        ('swobodna, q: M = qL²/8', r1.M[0], q * L**2 / 8),
        ('swobodna, q: f = 5qL⁴/384EI', r1.f[0], 5 * q * L**4 / 384 / EI * 1000),
        ('swobodna, q na mimośrodzie e: T(0) = qeL/2', abs(r5.T[0]), q * 0.1 * L / 2),
        ('utwierdzona, P w a: M_A = -Pab²/L²', -r2.reakcje[0]['M'], -P * a * b**2 / L**2),
        ('utwierdzona, P w a: f(a) = Pa³b³/3EIL³', r2.f[0], P * a**3 * b**3 / (3 * EI * L**3) * 1000),
        ('utwierdzona z przegubem, osiadanie δ: M_A = -3EIδ/L²', r3.M[0], -3 * EI * d / L**2),
        ('utwierdzona z przegubem, trójkąt rosnący do przegubu: M_A = -7qL²/120', r4.M[0], -7 * q * L**2 / 120),
    ]
    for nazwa, v, wzor in lista:
        assert abs(v / wzor - 1) < 1e-8, (nazwa, v, wzor)
    return [{'wzor': n, 'PyNite': float(v), 'wartosc': w} for n, v, w in lista]


def main() -> None:
    t = time.time()
    wzory = wzory_zamkniete()
    zestaw = belki.zestaw()
    # ProcessPoolExecutor zgłasza śmierć procesu (biblioteki w C potrafią paść), a multiprocessing.Pool czekałby bez końca.
    with ProcessPoolExecutor(PROCESY) as pula:
        wyniki = list(pula.map(policz, zestaw, chunksize=3))
    razem: dict = defaultdict(list)
    for _, bledy in wyniki:
        for n, v in bledy.items():
            razem[n] += v
    zgodnosc = {n: {'liczba': len(v), 'mediana': float(np.median(v)), 'p95': float(np.quantile(v, 0.95)), 'max': float(max(v))} for n, v in sorted(razem.items())}
    biblioteki = {n: version(n) for n in ('structuralcodes', 'concreteproperties', 'sectionproperties', 'blue-prints', 'PyNiteFEA', 'anastruct', 'numpy', 'scipy')}
    KATALOG.mkdir(exist_ok=True)
    zapisz = lambda nazwa, dane, **k: (KATALOG / nazwa).write_text(json.dumps(dane, ensure_ascii=False, **k) + '\n')
    zapisz('belki.json', {'ziarno': belki.ZIARNO, 'belki': zestaw})
    zapisz('wartosci.json', {'biblioteki': biblioteki, 'belki': [w for w, _ in wyniki]})
    zapisz('zgodnosc.json', {'biblioteki': biblioteki, 'wzoryZamkniete': zaokraglij(wzory), 'rozniceWzgledne': zaokraglij(zgodnosc)}, indent=1)
    for n, v in zgodnosc.items():
        print(f'{n:62} n={v["liczba"]:4}  mediana {v["mediana"]:.1e}  95% {v["p95"]:.1e}  max {v["max"]:.1e}')
    print(f'{len(zestaw)} belek, {time.time() - t:.0f} s')


if __name__ == '__main__':
    main()
