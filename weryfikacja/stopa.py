"""Stopa fundamentowa: 300 losowych stóp policzonych niezależnie od silnika.

Odpór gruntu: płaszczyznę naprężeń bez rozciągania znajduje scipy z trzech równań równowagi na 20 000 pasków, a potem suma po siatce
500 × 500 kwadracików musi oddać siłę i oba momenty. Momenty i ścinanie to sumy po tej samej siatce. Obwody przebicia i odpór wewnątrz nich buduje shapely (`buffer` wokół słupa i część
wspólna ze stopą), bo siatka jest za rzadka na wąskie paski przy krawędzi. Wskaźnik obwodu to suma |e|·dl po krótkich odcinkach. Nośność gruntu jest przepisana od nowa
z załącznika D. Najgorszego obwodu szuka przegląd całego zakresu, bez żadnej optymalizacji.

Uruchomienie w katalogu weryfikacja: `uv run stopa.py`, kilkanaście sekund. Zapisuje `odniesienie/stopa.json`. Porównuje `porownaj-stopa.ts`.
Bryła i grunt w m, słup i pręty w mm, siły w kN, naprężenia w gruncie w kPa, w betonie w MPa.
"""

from __future__ import annotations

import json
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import root
from shapely import LineString, Point, Polygon, box

ZIARNO = 2026
ILE = 300
SIATKA = 500
GAMMA_W = 9.81


def losuj(r: random.Random, nr: int) -> dict:
    """Dane w układzie `DaneStopy`. Co trzecia stopa ma siłę daleko poza rdzeniem, co piąta słup z boku."""
    L, B, h = (round(r.uniform(1.2, 4.5), 2), round(r.uniform(1.2, 4.5), 2), round(r.uniform(0.4, 1.1), 2))
    kolo = r.random() < 0.2
    slup = {'ksztalt': 'kolo', 'srednica': r.randint(250, 600)} if kolo else {'ksztalt': 'prostokat', 'L': r.randint(200, 700), 'B': r.randint(200, 700)}
    zapas = [(w - (slup['srednica'] if kolo else slup[k]) / 1000) / 2 for w, k in ((L, 'L'), (B, 'B'))]
    bok = r.random() < 0.3
    przes = {k: round(r.uniform(-0.9, 0.9) * z, 3) if bok else 0.0 for k, z in zip('LB', zapas)}
    glebokosc = round(h + r.uniform(0, 1), 2)
    V = r.uniform(150, 2500)
    daleko = nr % 3 == 0
    mimosrod = r.uniform(0.2, 0.42) if daleko else r.uniform(0, 0.14)
    kat = r.uniform(0, 2 * math.pi)
    eL, eB = mimosrod * L * math.cos(kat), mimosrod * B * math.sin(kat)
    poziom = round(r.uniform(h, glebokosc), 2)
    H = {'L': round(r.uniform(-0.08, 0.08) * V, 1), 'B': round(r.uniform(-0.08, 0.08) * V, 1)}
    # Moment dobrany tak, żeby wypadkowa sił ze słupa stanęła mniej więcej na zadanym mimośrodzie.
    M = {k: round(V * (e - przes[k]) - H[k] * poziom, 1) for k, e in (('L', eL), ('B', eB))}
    udzial = r.uniform(0, 0.5)
    czesc = lambda x: {'V': x * round(V, 1), 'H': {k: x * v for k, v in H.items()}, 'M': {k: x * v for k, v in M.items()}}
    grunt = {'rodzaj': 'parametry', 'ciezar': round(r.uniform(16, 22), 1), 'fi': round(r.uniform(8, 38), 1), 'c': r.choice([0, round(r.uniform(2, 40), 1)]), 'cu': round(r.uniform(40, 220), 0)}
    if r.random() < 0.4:
        grunt['woda'] = round(r.uniform(0, 3), 2)
    if r.random() < 0.3:
        grunt['ciezarPod'] = round(r.uniform(16, 22), 1)
    # Co czwarta stopa ma pręty zagięte w górę. Długość wynika z numeru, żeby nie ruszać losowania reszty danych.
    zagiecie = {'zagiecie': 100 + 50 * (nr % 5)} if nr % 4 == 1 else {}
    return {
        'id': f'S{nr:03d}',
        'stopa': {
            'rodzaj': 'stopa', 'stopnie': [{'L': L, 'B': B, 'h': h}], 'slup': slup, 'przesuniecie': przes, 'glebokosc': glebokosc, 'zasypka': round(r.uniform(16, 20), 1), 'naziom': r.choice([0, 6]), 'poziomSil': poziom,
            'zbrojenie': {**zagiecie, 'otulina': r.choice([40, 50, 70]), 'dolem': r.choice('LB'), 'L': {'liczba': r.randint(6, 25), 'srednica': r.choice([12, 16, 20])}, 'B': {'liczba': r.randint(6, 25), 'srednica': r.choice([12, 16, 20])}},
        },
        'grunt': grunt, 'fck': r.choice([20, 25, 30, 40]), 'stale': czesc(1 - udzial), 'zmienne': czesc(udzial),
    }


RODZAJE = {'piasekSredni': False, 'piasekDrobny': False, 'zwir': False, 'glina': True, 'glinaPiaszczysta': True, 'pyl': True, 'il': True}
ORGANICZNE = {'torf': 0.07, 'namul': 0.06}


def losowa_warstwa(r: random.Random, strop: float) -> dict:
    rodzaj = r.choice(list(RODZAJE))
    ciezar = round(r.uniform(16, 21), 1)
    w = {'rodzaj': rodzaj, 'strop': strop, 'ciezar': ciezar, 'fi': round(r.uniform(5, 35), 1), 'c': round(r.uniform(2, 30), 1) if RODZAJE[rodzaj] else 0, 'cu': round(r.uniform(30, 120), 0)}
    w['M0'] = round(r.uniform(8, 120), 1)
    if r.random() < 0.7:
        w['M'] = round(w['M0'] * r.uniform(1, 1.7), 1)
    if r.random() < 0.6:
        w['ciezarPodWoda'] = round(ciezar - r.uniform(6.5, 9.5), 1)
    return w


def losowy_profil(r: random.Random, D: float, szerokosc: float) -> dict:
    """Od dwóch do pięciu warstw. W co drugim profilu woda swobodna, w co trzecim jedna warstwa z wodą pod ciśnieniem."""
    granice = sorted({round(r.uniform(0.3, D + 2.4 * szerokosc), 2) for _ in range(r.randint(1, 4))})
    warstwy = [losowa_warstwa(r, z) for z in [0, *granice]]
    profil = {'rodzaj': 'profil', 'warstwy': warstwy}
    if r.random() < 0.5:
        profil['woda'] = round(r.uniform(0.2, D + 2), 2)
    if r.random() < 0.34:
        w = r.choice(warstwy[1:])
        w['wodaUstabilizowana'] = round(max(0, w['strop'] - r.uniform(-0.3, 0.7) * w['strop']), 2)
    return profil


def dodaj_teren(d: dict, nr: int) -> dict:
    r = random.Random(700_000 + nr)
    s, g = d['stopa'], d['grunt']
    szerokosc = min(s['stopnie'][0]['L'], s['stopnie'][0]['B'])
    s['naziomZObuStron'] = nr % 2 == 0
    s['naziomZmienny'] = r.choice([0, 3, 8])
    if nr % 3 == 0:
        g['slabsza'] = {
            'strop': round(s['glebokosc'] + r.uniform(-0.2, 1.4 * szerokosc), 2), 'ciezar': round(r.uniform(16, 21), 1),
            'fi': round(r.uniform(5, 25), 1), 'c': round(r.uniform(0, 25), 1), 'cu': round(r.uniform(30, 90), 0),
        }
    if nr % 3 == 1:
        d['grunt'] = losowy_profil(r, s['glebokosc'], szerokosc)
        d['odprezenie'] = r.choice(['sztywne', 'wiotkie', 'pominiete'])
    return d


def warstwy_gruntu(d: dict) -> list[dict]:
    """Każdy sposób opisu gruntu jako lista warstw od terenu, z ciężarem nad wodą i pod nią."""
    g, D = d['grunt'], d['stopa']['glebokosc']
    if g['rodzaj'] == 'profil':
        lista = [{**w, 'spoista': RODZAJE.get(w['rodzaj'], True)} for w in g['warstwy']]
    else:
        glowna = {k: g[k] for k in ('fi', 'c', 'cu')}
        lista = [{**glowna, 'strop': 0, 'ciezar': g['ciezar']}, {**glowna, 'strop': D, 'ciezar': g.get('ciezarPod', g['ciezar'])}]
        if 'slabsza' in g:
            lista = [w for w in lista if w['strop'] < g['slabsza']['strop']] + [dict(g['slabsza'])]
        for w in lista:
            w['spoista'] = True
    return [{**w, 'pod_woda': w.get('ciezarPodWoda', w['ciezar'] - GAMMA_W)} for w in lista]


class Grunt:
    """Naprężenia od ciężaru gruntu i ciśnienie wody, zsumowane po plasterkach grubości 5 mm."""

    KROK = 0.005

    def __init__(self, d: dict):
        self.warstwy = warstwy_gruntu(d)
        self.swobodna = d['grunt'].get('woda', math.inf)
        self.z = np.arange(0, 40, self.KROK)
        srodki = self.z + self.KROK / 2
        nr = np.searchsorted([w['strop'] for w in self.warstwy], srodki, side='right') - 1
        mokro = np.array([self.mokro(z) for z in srodki])
        suchy, zanurzony = (np.array([w[k] for w in self.warstwy])[nr] for k in ('ciezar', 'pod_woda'))
        waga = np.where(mokro, zanurzony + GAMMA_W, suchy)
        self.suma = np.concatenate([[0], np.cumsum(waga * self.KROK)])

    def ktora(self, z: float) -> int:
        return max(i for i, w in enumerate(self.warstwy) if w['strop'] <= z + 1e-9)

    def poziom_nad(self, i: int) -> float:
        """Zwierciadło, od którego woda nad warstwą i jest hydrostatyczna."""
        wyzej = [w['wodaUstabilizowana'] for w in self.warstwy[: i + 1] if 'wodaUstabilizowana' in w]
        return wyzej[-1] if wyzej else self.swobodna

    def w_uszczelnieniu(self, z: float):
        i = self.ktora(z)
        if i + 1 < len(self.warstwy) and 'wodaUstabilizowana' in self.warstwy[i + 1]:
            return self.warstwy[i]['strop'], self.warstwy[i + 1]['strop'], self.poziom_nad(i), self.warstwy[i + 1]['wodaUstabilizowana']
        return None

    def mokro(self, z: float) -> bool:
        u = self.w_uszczelnieniu(z)
        if u is None:
            return z > self.poziom_nad(self.ktora(z))
        gora, _, nad, pod = u
        return nad < gora or z > min(nad, pod)

    def u(self, z: float) -> float:
        szczelna = self.w_uszczelnieniu(z)
        if szczelna is None:
            return GAMMA_W * max(0, z - self.poziom_nad(self.ktora(z)))
        gora, dol, nad, pod = szczelna
        start, uS = (gora, GAMMA_W * (gora - nad)) if nad < gora else (min(dol, max(gora, min(nad, pod))), 0)
        uD = GAMMA_W * max(0, dol - pod)
        return uS + (uD - uS) * (z - start) / (dol - start) if dol > start and z >= start else 0

    def calkowite(self, z: float) -> float:
        return float(np.interp(z, np.append(self.z, 40), self.suma))

    def efektywne(self, z: float) -> float:
        return self.calkowite(z) - self.u(z)


def siatka(L: float, B: float):
    x = (np.arange(SIATKA) + 0.5) / SIATKA - 0.5
    X, Y = np.meshgrid(x * L, x * B, indexing='ij')
    return X, Y, L * B / SIATKA**2


def odpor(L: float, B: float, V: float, eL: float, eB: float):
    """Płaszczyzna naprężeń bez rozciągania. Podstawa 1 × 1 jest pocięta na 20 000 pasków, a w pasku całka po dociskanym odcinku jest dokładna."""
    u, w = eL / L, eB / B
    x = (np.arange(20_000) + 0.5) / 20_000 - 0.5

    def reszta(p):
        alfa, beta = p[0] + p[1] * x, p[2] if abs(p[2]) > 1e-12 else 1e-12
        zero = np.clip(-alfa / beta, -0.5, 0.5)
        od, do = (zero, np.full_like(x, 0.5)) if beta > 0 else (np.full_like(x, -0.5), zero)
        q = alfa * (do - od) + beta * (do**2 - od**2) / 2
        qy = alfa * (do**2 - od**2) / 2 + beta * (do**3 - od**3) / 3
        return [q.mean() - 1, (q * x).mean() - u, qy.mean() - w]

    start = np.array([1, 12 * u, 12 * w])
    if abs(u) + abs(w) > 1 / 6:
        for skala in (1, 0.5, 0.25, 0.1, 2):
            s = root(reszta, start * skala, method='hybr', tol=1e-13)
            if np.abs(reszta(s.x)).max() < 1e-9:
                break
        else:
            raise RuntimeError(f'brak równowagi przy e = {u}, {w}')
        start = s.x
    sr = V / (L * B)
    return sr * start[0], sr * start[1] / L, sr * start[2] / B


def nosnosc(s: dict, grunt: Grunt, D: float, V: float, H: tuple[float, float], e: tuple[float, float], odplyw: bool) -> float:
    """Opór charakterystyczny z załącznika D na głębokości D, kN. `s` ma wymiary podstawy, która tam stoi."""
    L, B = s['L'], s['B']
    w = grunt.warstwy[grunt.ktora(D)]
    boki = sorted([(B - 2 * abs(e[1]), 'B'), (L - 2 * abs(e[0]), 'L')])
    (b, nazwa), (l, _) = boki
    if b <= 0:
        return 0.0
    A = b * l
    HL, HB = H
    h_krotszy, h_dluzszy = (HB, HL) if nazwa == 'B' else (HL, HB)
    h = math.hypot(HL, HB)
    if not odplyw:
        if h > A * w['cu']:
            return 0.0
        return A * ((math.pi + 2) * w['cu'] * (1 + 0.2 * b / l) * 0.5 * (1 + math.sqrt(1 - h / (A * w['cu']))) + grunt.calkowite(D) + s['posadzka'])
    fi = math.radians(w['fi'])
    q = max(0, grunt.efektywne(D)) + s['posadzka']
    klin = min(L, B)
    pod = max(0, (grunt.efektywne(D + klin) - grunt.efektywne(D)) / klin)
    Nq = math.exp(math.pi * math.tan(fi)) * (1 + math.sin(fi)) / (1 - math.sin(fi))
    Nc = (Nq - 1) / math.tan(fi)
    Ng = 2 * (Nq - 1) * math.tan(fi)
    sq, sg = 1 + b / l * math.sin(fi), 1 - 0.3 * b / l
    sc = (sq * Nq - 1) / (Nq - 1)
    mB, mL = (2 + b / l) / (1 + b / l), (2 + l / b) / (1 + l / b)
    teta = math.atan2(abs(h_krotszy), abs(h_dluzszy))
    m = mL * math.cos(teta) ** 2 + mB * math.sin(teta) ** 2
    baza = max(0, 1 - h / (V + A * w['c'] / math.tan(fi)))
    iq, ig = baza**m, baza ** (m + 1)
    ic = max(0, iq - (1 - iq) / (Nc * math.tan(fi)))
    return A * (w['c'] * Nc * sc * ic + q * Nq * sq * iq + 0.5 * pod * b * Ng * sg * ig)


def nosnosc_glebiej(s: dict, grunt: Grunt, D: float, nr: int, V: float, H: tuple[float, float], M: list[float], odplyw: bool) -> float:
    """Fundament zastępczy na stropie warstwy nr."""
    strop = grunt.warstwy[nr]['strop']
    h = strop - D
    spoiscie = any(w['spoista'] for w in grunt.warstwy[grunt.ktora(D) : nr])
    blisko, daleko = (4, 3) if spoiscie else (3, 1.5)
    Lz, Bz = (bok + h / (blisko if h <= bok else daleko) for bok in (s['L'], s['B']))
    naprezenie = grunt.efektywne if odplyw else grunt.calkowite
    Vz = V + Lz * Bz * (naprezenie(strop) - naprezenie(D))
    e = tuple((m + x * h) / Vz for m, x in zip(M, H))
    return nosnosc({'L': Lz, 'B': Bz, 'posadzka': s['posadzka']}, grunt, strop, Vz, H, e, odplyw)


WEZLY, WAGI = np.polynomial.legendre.leggauss(64)


def pod_punktem(x: np.ndarray, y: np.ndarray, L: float, B: float, z: float) -> np.ndarray:
    """Naprężenie w głębi pod punktem (x, y) prostokąta z obciążeniem 1: cztery prostokąty, które mają w nim wspólne naroże."""
    suma = np.zeros_like(x)
    for l in (x, L - x):
        for b in (y, B - y):
            r = np.sqrt(l * l + b * b + z * z)
            suma += (np.arctan(l * b / (z * r)) + l * b * z / r * (1 / (l * l + z * z) + 1 / (b * b + z * z))) / (2 * math.pi)
    return suma


def srednio_pod_podstawa(L: float, B: float, z: float) -> float:
    X, Y = np.meshgrid((WEZLY + 1) / 2 * L, (WEZLY + 1) / 2 * B)
    return float((pod_punktem(X, Y, L, B, z) * np.outer(WAGI, WAGI)).sum() / 4)


def osiadanie(grunt: Grunt, L: float, B: float, D: float, p: float, odprezenie: str) -> dict:
    """Suma warstewek nie grubszych niż 1/8 krótszego boku, do 20% naprężenia pierwotnego albo do spągu warstwy dwa razy miększej od następnej."""
    p0, stropy, krok = grunt.efektywne(D), [w['strop'] for w in grunt.warstwy], min(L, B) / 8
    srodek = (np.array([L / 2]), np.array([B / 2]))

    def naprezenia(z: float) -> tuple[float, float]:
        od_stopy = srednio_pod_podstawa(L, B, z) * p
        zdjete = (float(pod_punktem(*srodek, L, B, z)[0]) if odprezenie == 'wiotkie' else srednio_pod_podstawa(L, B, z)) * p0
        return max(0, od_stopy - zdjete), 0 if odprezenie == 'pominiete' else min(od_stopy, zdjete)

    z, s, pelzanie = D, 0.0, 0.0
    while True:
        nr = grunt.ktora(z)
        w = grunt.warstwy[nr]
        nastepny = stropy[nr + 1] if nr + 1 < len(stropy) else math.inf
        dol = min(z + krok, nastepny)
        dodatkowe, wtorne = naprezenia((z + dol) / 2 - D)
        s += (dol - z) * (dodatkowe / w['M0'] + wtorne / w.get('M', w['M0']))
        # Prosta w skali logarytmicznej: przyrost naprężenia dziesięć razy daje C_c, a czasu dziesięć razy ułamek tego. Nachylenie C_c wynika ze stycznego modułu M0.
        koncowe = grunt.efektywne((z + dol) / 2) + dodatkowe
        nachylenie = koncowe / (w['M0'] * 1e3) * math.log(10)
        pelzanie += 1e3 * (dol - z) * ORGANICZNE.get(w.get('rodzaj'), 0) * nachylenie * math.log10(50 * 12 / 3) if dodatkowe > 0 else 0
        z = dol
        dosc = naprezenia(z - D)[0] <= 0.2 * grunt.efektywne(z)
        miekka = nastepny < math.inf and z < nastepny - 1e-9 and grunt.warstwy[nr + 1]['M0'] >= 2 * w['M0']
        if dosc and not miekka:
            return {'s': s + pelzanie, 'zasieg': z - D} | ({'pelzanie': pelzanie} if pelzanie > 0 else {})


def policz(d: dict) -> dict | None:
    s = d['stopa']
    grunt = Grunt(d)
    L, B, h = (s['stopnie'][0][k] for k in 'LBh')
    slup, prz, D = s['slup'], s['przesuniecie'], s['glebokosc']
    kolo = slup['ksztalt'] == 'kolo'
    Asl = math.pi * slup['srednica'] ** 2 / 4e6 if kolo else slup['L'] * slup['B'] / 1e6
    # Ciężary i ich momenty: zasypka i posadzka z dziurą na słup.
    beton = L * B * h * 25
    trzon = Asl * (s['poziomSil'] - h) * 25
    na_m2 = (D - h) * s['zasypka'] + s['naziom']
    W = beton + trzon + (L * B - Asl) * na_m2
    MW = [(trzon - Asl * na_m2) * prz[k] for k in 'LB']
    zmienne_W = (L * B - Asl) * s['naziomZmienny']
    zmienne_MW = [-Asl * s['naziomZmienny'] * prz[k] for k in 'LB']
    U = grunt.u(D) * L * B

    def stan(gG: float, gQ: float, gW: float):
        st, zm = d['stale'], d['zmienne']
        V = gG * st['V'] + gQ * zm['V']
        H = [gG * st['H'][k] + gQ * zm['H'][k] for k in 'LB']
        M = [gG * st['M'][k] + gQ * zm['M'][k] + x * s['poziomSil'] for k, x in zip('LB', H)]
        Mspod = [m + V * prz[k] + gW * mw + gQ * zmw for m, k, mw, zmw in zip(M, 'LB', MW, zmienne_MW)]
        return V, H, M, Mspod, gW * W + gQ * zmienne_W, gW * U

    V, H, M, Mspod, Wd, Ud = stan(1.35, 1.5, 1.35)
    Vk, Hk, _, Mk, W1, U1 = stan(1, 1, 1)
    ef, efk = V + Wd - Ud, Vk + W1 - U1
    wynik: dict = {}
    if min(ef, efk) <= 0:
        return None
    e = [m / ef for m in Mspod]
    if max(abs(e[0]) / L, abs(e[1]) / B) > 0.44:
        return None
    ek, ekc = [m / efk for m in Mk], [m / (Vk + W1) for m in Mk]
    podstawa_stopy = {'L': L, 'B': B, 'posadzka': s['naziom'] if s['naziomZObuStron'] else 0}
    wynik['RkZ'], wynik['RkBez'] = (nosnosc(podstawa_stopy, grunt, D, sila, tuple(Hk), tuple(m), o) for sila, m, o in ((efk, ek, True), (Vk + W1, ekc, False)))
    w_zasiegu = [nr for nr in range(grunt.ktora(D) + 1, len(grunt.warstwy)) if grunt.warstwy[nr]['strop'] <= D + 2 * min(L, B) + 1e-12]
    wynik['glebiej'] = [{'nr': nr, 'RkZ': nosnosc_glebiej(podstawa_stopy, grunt, D, nr, efk, tuple(Hk), Mk, True), 'RkBez': nosnosc_glebiej(podstawa_stopy, grunt, D, nr, Vk + W1, tuple(Hk), Mk, False)} for nr in w_zasiegu]
    if d['grunt']['rodzaj'] == 'profil':
        wynik['osiadanie'] = osiadanie(grunt, L, B, D, efk / (L * B), d['odprezenie'])
    p = odpor(L, B, ef, *e)
    X, Y, dA = siatka(L, B)
    q = np.maximum(0, p[0] + p[1] * X + p[2] * Y)
    MWd = [1.35 * a + 1.5 * b for a, b in zip(MW, zmienne_MW)]
    wlasny = (Wd - Ud) / (L * B) + 12 * MWd[0] / (L**3 * B) * X + 12 * MWd[1] / (B**3 * L) * Y
    netto = q - wlasny
    # Drugie sprawdzenie, już na siatce: suma po kwadracikach musi dać siłę i oba momenty.
    for f, ma, skala in ((1, ef, ef), (X, Mspod[0], ef * L), (Y, Mspod[1], ef * B)):
        assert abs((q * f).sum() * dA - ma) < 1e-4 * skala, d['id']
    naroza = [max(0, p[0] + p[1] * a * L / 2 + p[2] * b * B / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    wynik.update(V=ef, e=e, naroza=naroza, udzial=float((q > 0).mean()))

    # Wsporniki od 0,15 szerokości słupa za licem. Koło jak kwadrat o tym samym polu.
    c = {'L': math.sqrt(Asl), 'B': math.sqrt(Asl)} if kolo else {k: slup[k] / 1000 for k in 'LB'}
    wym = {'L': L, 'B': B}
    osie = {'L': X, 'B': Y}
    fck, gc = d['fck'], 1.4
    zb = s['zbrojenie']
    a_pret = {k: zb['otulina'] + zb[k]['srednica'] / 2 + (0 if zb['dolem'] == k else zb['B' if k == 'L' else 'L']['srednica']) for k in 'LB'}
    dk = {k: h * 1000 - a_pret[k] for k in 'LB'}
    As = {k: zb[k]['liczba'] * math.pi * zb[k]['srednica'] ** 2 / 4 for k in 'LB'}

    def pas(k: str, znak: int, od: float, ramie: float | None) -> float:
        """Suma po kwadracikach za prostą `od`. Kwadraciki przecięte prostą liczą się w części."""
        krok = wym[k] / SIATKA
        t = znak * (osie[k] - od)
        czesc = np.clip(t / krok + 0.5, 0, 1)
        if ramie is None:
            return float((netto * czesc).sum() * dA)
        srodek = np.where((t < krok / 2) & (t > -krok / 2), (t + krok / 2) / 2, t)
        return float((netto * czesc * srodek).sum() * dA)

    momenty, trapezy, V_max = {}, {}, None
    for k, inny in (('L', 'B'), ('B', 'L')):
        momenty[k] = max(pas(k, z, prz[k] + z * 0.35 * c[k], 0) for z in (1, -1) if z * (z * wym[k] / 2 - prz[k] - z * 0.35 * c[k]) > 0)
        tr = []
        for z in (1, -1):
            od, kraw = prz[k] + z * 0.35 * c[k], z * wym[k] / 2
            t = (osie[k] - od) / (kraw - od)
            dol = (prz[inny] - c[inny] / 2) * (1 - t) + (-wym[inny] / 2) * t
            gora = (prz[inny] + c[inny] / 2) * (1 - t) + (wym[inny] / 2) * t
            w_tr = (t > 0) & (osie[inny] > dol) & (osie[inny] < gora)
            tr.append(float((netto * w_tr * abs(osie[k] - od)).sum() * dA))
        trapezy[k] = max(tr)
        kk = min(2, 1 + math.sqrt(200 / dk[k]))
        szer = wym[inny] * 1000
        # Pręt wchodzi do ρ_l tylko wtedy, gdy sięga l_bd + d za przekrój (rys. 6.3), a zagięcie w górę też kotwi. Przeglądamy wszystkie przekroje
        # od d za licem do krawędzi, bo dalej siła maleje, ale w pewnym miejscu pręty przestają się liczyć.
        fi, pionowo = zb[k]['srednica'], zb.get('zagiecie', 0)
        swiatlo = (szer - 2 * zb['otulina'] - fi) / (zb[k]['liczba'] - 1) - fi
        cd, prog = min(zb['otulina'], swiatlo / 2), (3 if pionowo else 1) * fi
        alfy = (0.7 if pionowo and cd > prog else 1) * min(1, max(0.7, 1 - 0.15 * (cd - prog) / fi))
        lbrqd = fi / 4 * (500 / 1.15) / (2.25 * 0.7 * 0.3 * fck ** (2 / 3) / gc)
        potrzeba = (max(alfy * lbrqd, 0.3 * lbrqd, 10 * fi, 100) + dk[k]) / 1000
        paski = netto.sum(axis=1 if osie[k][0, 0] != osie[k][-1, 0] else 0) * dA
        krawedzie = np.linspace(-wym[k] / 2, wym[k] / 2, SIATKA + 1)
        narastajaco = np.concatenate([[0], np.cumsum(paski)])
        for z in (1, -1):
            od, kraw = prz[k] + z * (c[k] / 2 + dk[k] / 1000), z * wym[k] / 2
            if z * (kraw - od) <= 1e-9:
                continue
            konce = wym[k] / 2 - zb['otulina'] / 1000 + pionowo / 1000
            granica = z * (konce - potrzeba) + z * 1e-9
            miejsca = np.array([od, *([granica] if z * (granica - od) > 0 and z * (kraw - granica) > 0 else []), *np.linspace(od, kraw, 400)])
            V_za = np.interp(miejsca, krawedzie, narastajaco)
            V_za = narastajaco[-1] - V_za if z > 0 else V_za
            liczy = (z * (z * konce - miejsca) >= potrzeba) & (z * miejsca + konce >= potrzeba)
            v = [max(0.18 / gc * kk * (100 * min(0.02, q_as / (szer * dk[k])) * fck) ** (1 / 3), 0.035 * kk**1.5 * math.sqrt(fck)) for q_as in (0, As[k])]
            w = float(np.max(np.maximum(0, V_za) / (np.where(liczy, v[1], v[0]) * szer * dk[k] / 1000)))
            V_max = w if V_max is None else max(V_max, w)
    wynik.update(momenty=momenty, trapezy=trapezy, scinanie=V_max)

    # Przebicie: bufor słupa z shapely, przycięty do stopy.
    ds = (dk['L'] + dk['B']) / 2
    ro = min(0.02, math.sqrt(As['L'] / (B * 1000 * dk['L']) * As['B'] / (L * 1000 * dk['B'])))
    k0 = min(2, 1 + math.sqrt(200 / ds))
    vRdc = max(0.18 / gc * k0 * (100 * ro * fck) ** (1 / 3), 0.035 * k0**1.5 * math.sqrt(fck))
    podstawa = box(-L / 2, -B / 2, L / 2, B / 2)
    srodek = Point(prz['L'], prz['B'])
    if kolo:
        ksztalt = srodek.buffer(slup['srednica'] / 2000, quad_segs=100)
        udz = {'L': 0.6, 'B': 0.6}
    else:
        ksztalt = box(prz['L'] - c['L'] / 2, prz['B'] - c['B'] / 2, prz['L'] + c['L'] / 2, prz['B'] + c['B'] / 2)
        udz = {k: float(np.interp(c[k] / c[i], [0.5, 1, 2, 3], [0.45, 0.6, 0.7, 0.8])) for k, i in (('L', 'B'), ('B', 'L'))}

    # Dociskana część podstawy: półpłaszczyzna zbudowana jako duży kwadrat z jednym bokiem na linii oderwania.
    dlug = math.hypot(p[1], p[2])
    if max(naroza) > 0 and (q > 0).all():
        docisk = podstawa
    else:
        nx, ny = p[1] / dlug, p[2] / dlug
        x0, y0 = -p[0] * nx / dlug, -p[0] * ny / dlug
        docisk = podstawa.intersection(Polygon([(x0 - 99 * ny, y0 + 99 * nx), (x0 + 99 * ny, y0 - 99 * nx), (x0 + 99 * (ny + nx), y0 - 99 * (nx - ny)), (x0 - 99 * (ny - nx), y0 + 99 * (nx + ny))]))
    pw = ((Wd - Ud) / (L * B), 12 * MWd[0] / (L**3 * B), 12 * MWd[1] / (B**3 * L))

    def suma(figura, plaszcz) -> np.ndarray:
        """Całki z płaszczyzny razy 1, x i y. Trójkąty od środka figury, w każdym wartości w połowach boków, co dla parabol jest dokładne."""
        if figura.is_empty or figura.area == 0:
            return np.zeros(3)
        w = np.asarray(figura.exterior.coords)
        s0 = np.array([figura.centroid.x, figura.centroid.y])
        a1, b1 = w[:-1], w[1:]
        pole = np.abs((a1[:, 0] - s0[0]) * (b1[:, 1] - s0[1]) - (b1[:, 0] - s0[0]) * (a1[:, 1] - s0[1])) / 2
        razem = np.zeros(3)
        for m in ((a1 + b1) / 2, (a1 + s0) / 2, (b1 + s0) / 2):
            f = (plaszcz[0] + plaszcz[1] * m[:, 0] + plaszcz[2] * m[:, 1]) * pole / 3
            razem += [f.sum(), (f * m[:, 0]).sum(), (f * m[:, 1]).sum()]
        return razem

    def obwod(a: float, luk: int = 30) -> dict:
        r = slup['srednica'] / 2000 if kolo else 0
        figura = srodek.buffer(r + a, quad_segs=luk) if kolo else ksztalt.buffer(a, quad_segs=luk)
        # Granica stopy nie jest częścią obwodu, więc przycinamy samą linię.
        linia = LineString(figura.exterior.coords).intersection(podstawa.buffer(-1e-9))
        kawalki = [linia] if linia.geom_type == 'LineString' else list(linia.geoms)
        punkty, dl = [], []
        for kaw in kawalki:
            w = np.asarray(kaw.coords)
            if len(w) < 2:
                continue
            # Łuki są już pocięte, a długie boki tniemy na 100 części.
            dlugosci = np.hypot(*(w[1:] - w[:-1]).T)
            for i, l in enumerate(dlugosci):
                n = 100 if l > 0.06 else 1
                t = (np.arange(n) + 0.5) / n
                punkty.append(w[i] + np.outer(t, w[i + 1] - w[i]))
                dl.append(np.full(n, l / n))
        if not punkty:
            return {'u': 0.0, 'w': 0.0}
        P, dl = np.vstack(punkty), np.concatenate(dl)
        u = dl.sum()
        g0 = (P * dl[:, None]).sum(0) / u
        Wsk = [(np.abs(P[:, i] - g0[i]) * dl).sum() for i in (0, 1)]
        # Odpór pod stożkiem bez ciężaru, który leży nad nim.
        wycinek = figura.intersection(podstawa)
        R, *Mw = suma(wycinek.intersection(docisk), p) - suma(wycinek, pw)
        cale = podstawa.buffer(-1e-9).contains(figura)
        Mo = M if cale else [M[i] + V * (prz[k] - g0[i]) - (Mw[i] - g0[i] * R) for i, k in enumerate('LB')]
        Vr = max(0, V - R)
        v = (Vr / u + sum(udz[k] * abs(Mo[i]) / Wsk[i] for i, k in enumerate('LB') if Wsk[i] > 0)) / ds
        return {'a': a, 'u': u, 'W': Wsk, 'VRed': Vr, 'vEd': v, 'cale': bool(cale), 'w': v / (vRdc * 2 * ds / (a * 1000))}

    zakres = 2 * ds / 1000
    wynik['obwody'] = [obwod(f * zakres, 1500) for f in (0.15, 0.4, 0.7, 1)]
    zgrubnie = [obwod(zakres * i / 80) for i in range(1, 81)]
    naj = max(zgrubnie, key=lambda o: o['w'])
    if naj['u'] > 0:
        gesto = [obwod(x) for x in np.linspace(max(1e-4, naj['a'] - zakres / 80), min(zakres, naj['a'] + zakres / 80), 25)]
        naj = obwod(max([naj, *gesto], key=lambda o: o['w'])['a'], 1500)
    wynik['przebicie'], wynik['vRdc'] = naj['w'], vRdc
    return wynik


def zadanie(d: dict) -> dict | None:
    w = policz(d)
    return None if w is None else {**d, 'wynik': w}


def zaokraglij(x):
    if isinstance(x, float):
        return float(f'{x:.9g}')
    if isinstance(x, dict):
        return {k: zaokraglij(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [zaokraglij(v) for v in x]
    return x


if __name__ == '__main__':
    r = random.Random(ZIARNO)
    kandydaci = [dodaj_teren(losuj(r, i), i) for i in range(int(1.3 * ILE))]
    with ProcessPoolExecutor(4) as pula:
        dobre = [w for w in pula.map(zadanie, kandydaci, chunksize=4) if w is not None][:ILE]
    assert len(dobre) == ILE, len(dobre)
    plik = Path(__file__).parent / 'odniesienie' / 'stopa.json'
    plik.write_text(json.dumps(zaokraglij(dobre), ensure_ascii=False, separators=(',', ':')) + '\n')
    oderwane = [w for w in dobre if w['wynik']['udzial'] < 0.9999]
    print(f"{ILE} stóp, odrywa się {len(oderwane)}, najmniej dociska {min(w['wynik']['udzial'] for w in dobre):.2f} podstawy, "
          f"ucięty najgorszy obwód w {sum(not w['wynik']['obwody'][2].get('cale', True) for w in dobre)}")
