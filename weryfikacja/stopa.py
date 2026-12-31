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


def dodaj_teren(d: dict, nr: int) -> dict:
    r = random.Random(700_000 + nr)
    s, g = d['stopa'], d['grunt']
    s['naziomZObuStron'] = nr % 2 == 0
    s['naziomZmienny'] = r.choice([0, 3, 8])
    if nr % 3 != 2:
        g['slabsza'] = {
            'strop': round(s['glebokosc'] + r.uniform(-0.2, 1.4 * min(s['stopnie'][0]['L'], s['stopnie'][0]['B'])), 2), 'ciezar': round(r.uniform(16, 21), 1),
            'fi': round(r.uniform(5, 25), 1), 'c': round(r.uniform(0, 25), 1), 'cu': round(r.uniform(30, 90), 0),
        }
    return d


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


def nosnosc(d: dict, V: float, H: tuple[float, float], e: tuple[float, float], odplyw: bool) -> float:
    """Opór charakterystyczny z załącznika D, kN."""
    s, g = d['stopa'], d['grunt']
    L, B, D = s['stopnie'][0]['L'], s['stopnie'][0]['B'], s['glebokosc']
    boki = sorted([(B - 2 * abs(e[1]), 'B'), (L - 2 * abs(e[0]), 'L')])
    (b, nazwa), (l, _) = boki
    if b <= 0:
        return 0.0
    A = b * l
    HL, HB = H
    h_krotszy, h_dluzszy = (HB, HL) if nazwa == 'B' else (HL, HB)
    h = math.hypot(HL, HB)
    q = g['ciezar'] * D + (s['naziom'] if s['naziomZObuStron'] else 0)
    if not odplyw:
        if h > A * g['cu']:
            return 0.0
        return A * ((math.pi + 2) * g['cu'] * (1 + 0.2 * b / l) * 0.5 * (1 + math.sqrt(1 - h / (A * g['cu']))) + q)
    fi = math.radians(g['fi'])
    pod = g.get('ciezarPod', g['ciezar'])
    if 'woda' in g:
        zw = g['woda']
        q -= GAMMA_W * max(0, D - zw)
        zanurzona = 1 - min(1, max(0, zw - D) / min(L, B))
        pod -= GAMMA_W * zanurzona
    Nq = math.exp(math.pi * math.tan(fi)) * (1 + math.sin(fi)) / (1 - math.sin(fi))
    Nc = (Nq - 1) / math.tan(fi)
    Ng = 2 * (Nq - 1) * math.tan(fi)
    sq, sg = 1 + b / l * math.sin(fi), 1 - 0.3 * b / l
    sc = (sq * Nq - 1) / (Nq - 1)
    mB, mL = (2 + b / l) / (1 + b / l), (2 + l / b) / (1 + l / b)
    teta = math.atan2(abs(h_krotszy), abs(h_dluzszy))
    m = mL * math.cos(teta) ** 2 + mB * math.sin(teta) ** 2
    baza = max(0, 1 - h / (V + A * g['c'] / math.tan(fi)))
    iq, ig = baza**m, baza ** (m + 1)
    ic = max(0, iq - (1 - iq) / (Nc * math.tan(fi)))
    return A * (g['c'] * Nc * sc * ic + q * Nq * sq * iq + 0.5 * pod * b * Ng * sg * ig)


def nosnosc_slabszej(d: dict, V: float, H: tuple[float, float], M: list[float], odplyw: bool) -> float:
    s, g = d['stopa'], d['grunt']
    slaba = g['slabsza']
    L, B, D = s['stopnie'][0]['L'], s['stopnie'][0]['B'], s['glebokosc']
    strop = max(D, slaba['strop'])
    h = strop - D
    pod = g.get('ciezarPod', g['ciezar'])
    blisko, daleko = (4, 3) if g['c'] > 0 or 'cu' in g else (3, 1.5)
    Lz, Bz = (bok + h / (blisko if h <= bok else daleko) for bok in (L, B))
    nacisk_bryly = h * pod
    if odplyw and 'woda' in g:
        nacisk_bryly -= GAMMA_W * (max(0, strop - g['woda']) - max(0, D - g['woda']))
    Vz = V + Lz * Bz * nacisk_bryly
    e = tuple((m + x * h) / Vz for m, x in zip(M, H))
    zastepczy = {
        'stopa': {**s, 'stopnie': [{'L': Lz, 'B': Bz, 'h': h}], 'glebokosc': strop},
        'grunt': {**{k: g[k] for k in ('woda',) if k in g}, 'ciezar': (g['ciezar'] * D + pod * h) / strop, 'ciezarPod': slaba['ciezar'], 'fi': slaba['fi'], 'c': slaba['c'], 'cu': slaba['cu']},
    }
    return nosnosc(zastepczy, Vz, H, e, odplyw)


def policz(d: dict) -> dict | None:
    s, g = d['stopa'], d['grunt']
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
    U = GAMMA_W * max(0, D - g['woda']) * L * B if 'woda' in g else 0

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
    wynik['RkZ'], wynik['RkBez'] = nosnosc(d, efk, tuple(Hk), tuple(ek), True), nosnosc(d, Vk + W1, tuple(Hk), tuple(ekc), False)
    if 'slabsza' in g:
        wynik['RkSlabszejZ'], wynik['RkSlabszejBez'] = nosnosc_slabszej(d, efk, tuple(Hk), Mk, True), nosnosc_slabszej(d, Vk + W1, tuple(Hk), Mk, False)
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
