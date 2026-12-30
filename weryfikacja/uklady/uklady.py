"""Losowe ramy i kratownice, płaskie i przestrzenne, policzone dwiema niezależnymi bibliotekami: PyNite i OpenSees.

Losuje je ten plik, a nie silnik. Osie prętów, znaki i to, czy układ stoi (rząd macierzy więzi z numpy), są tu policzone od nowa z opisu dokumentu.

    cd weryfikacja/uklady && uv run uklady.py        # zapisuje odniesienie.json, ok. 30 s
    npx tsx weryfikacja/uklady/porownaj.ts           # z katalogu głównego

Trzy zestawy:
- `stoja`: 240 układów, po 60 każdego rodzaju, obie biblioteki. Przeguby, podpory sztywne i sprężyste, osiadania, obrócone przekroje.
  Co trzeci jest odchudzony do statycznie wyznaczalnego.
- `dodatkowe`: 60 układów z tym, czego PyNite nie ma: podpory pod kątem, połączenia podatne, podatność na ścinanie, łączniki węzłów. Tylko OpenSees.
- `leza`: 200 układów, które nie stoją.
"""

from __future__ import annotations

import json
import math
import random
import time
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import numpy as np

ZIARNO = 20261230
NA_RODZAJ = 60
DODATKOWYCH = 60
LEZACYCH = 200
# Tylu losujemy, bo prawie chwiejne odpadają.
ZAPAS = NA_RODZAJ + 24
E, G = 30e6, 12e6  # kN/m²
RUCHY = ('x', 'y', 'z', 'wokolX', 'wokolY', 'wokolZ')
PASKI = 120
KONIEC = ('wzdluz', 'pion', 'bok', 'skret', 'obrotWBok', 'obrot')
# cm², cm⁴
PRZEKROJE = {
    'A': {'A': 1500, 'I': 312500, 'Ibok': 112500, 'J': 281700, 'Av': 1250, 'AvBok': 1250},
    'B': {'A': 900, 'I': 67500, 'Ibok': 67500, 'J': 114100, 'Av': 750, 'AvBok': 750},
    'C': {'A': 53.8, 'I': 8360, 'Ibok': 604, 'J': 20.1, 'Av': 25.7, 'AvBok': 30},
}
Z, W = 'zablokowany', 'wolny'


def sprezyna(r: random.Random, a: float, b: float) -> dict:
    return {'sztywnosc': round(10 ** r.uniform(a, b))}


# --- Osie, od nowa z opisu w schemacie ---


def osie(a: np.ndarray, b: np.ndarray, obrot: float) -> tuple[float, np.ndarray]:
    """Wiersze: x wzdłuż, y do góry przekroju, z w bok. Góra zostaje górą, a w pręcie pionowym patrzy w lewo."""
    L = float(np.linalg.norm(b - a))
    x = (b - a) / L
    gora = np.array([0.0, 1.0, 0.0]) if math.hypot(x[0], x[2]) > 1e-5 else np.array([-1.0, 0.0, 0.0])
    y = gora - x * (gora @ x)
    y /= np.linalg.norm(y)
    z = np.cross(x, y)
    f = math.radians(obrot)
    return L, np.array([x, math.cos(f) * y - math.sin(f) * z, math.cos(f) * z + math.sin(f) * y])


def osie_podpory(o: dict | None) -> np.ndarray:
    """Obrót wokół z, potem y, potem x. Wiersze to osie podpory."""
    ax, ay, az = (math.radians((o or {}).get(k, 0)) for k in 'xyz')
    rz = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]])
    ry = np.array([[math.cos(ay), 0, math.sin(ay)], [0, 1, 0], [-math.sin(ay), 0, math.cos(ay)]])
    rx = np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
    return (rz @ ry @ rx).T


def kierunek(o: dict) -> np.ndarray:
    a, b = math.radians(o.get('kat', 0)), math.radians(o.get('pochylenie', 0))
    return np.array([math.sin(b), -math.cos(b) * math.cos(a), math.cos(b) * math.sin(a)])


# --- Losowanie ---


def losuj(r: random.Random, przestrzen: bool, kratownica: bool, dodatkowe: bool) -> dict:
    nx, ny, nz = (2, r.choice([2, 2, 3]), r.choice([1, 2])) if przestrzen else (r.choice([2, 3, 4]), r.choice([2, 3]), 1)
    siatka = [(i, j, k) for k in range(nz) for j in range(ny) for i in range(nx)]
    od = lambda: r.uniform(-0.8, 0.8) if r.random() < 0.5 else 0

    def wiez(p: float) -> str | dict:
        return W if r.random() > p else sprezyna(r, 3.5, 5) if r.random() < 0.15 else Z

    wezly = []
    for nr, (i, j, k) in enumerate(siatka):
        w = {'id': f'w{nr}', 'x': round(4.5 * i + od(), 2), 'y': round(3.5 * j + (od() if j else 0), 2), 'z': round(5 * k + od(), 2) if przestrzen else 0}
        if j == 0:
            obroty = 0 if kratownica else r.choice([0, 0.5, 1])
            w['podpora'] = {'wiezy': {'x': wiez(0.85), 'y': wiez(1), 'z': wiez(0.85), 'wokolX': wiez(obroty), 'wokolY': wiez(obroty), 'wokolZ': wiez(obroty)}}
            if dodatkowe and r.random() < 0.6:
                w['podpora']['obrot'] = {k: r.choice([0, 20, -35, 60]) for k in ('xyz' if przestrzen else 'z')}
        wezly.append(w)
    prety = []
    for a in range(len(siatka)):
        for b in range(a + 1, len(siatka)):
            d = sum(abs(p - q) for p, q in zip(siatka[a], siatka[b]))
            if not kratownica and siatka[a][1] == siatka[b][1] == 0:
                continue
            if d > 1 and przez_wezel(wezly, a, b):
                continue
            if d == 1 or (d == 2 and r.random() < (0.75 if kratownica else 0.12)) or (d == 3 and kratownica and r.random() < 0.2):
                p, q = (b, a) if r.random() < 0.3 else (a, b)
                pret = {'id': f'p{len(prety)}', 'od': f'w{p}', 'do': f'w{q}', 'przekroj': r.choice('ABC'), 'material': 'm'}
                if r.random() < 0.3:
                    pret['obrot'] = r.choice([90, 30, -45]) if przestrzen else 90
                if kratownica:
                    pret['praca'] = 'osiowa'
                else:
                    for koniec in ('koniecOd', 'koniecDo'):
                        if r.random() < 0.18:
                            pret[koniec] = {'obrot': W, 'obrotWBok': W}
                        elif dodatkowe and r.random() < 0.3:
                            pret[koniec] = {'obrot': sprezyna(r, 3.5, 5), 'obrotWBok': sprezyna(r, 3.5, 5)}
                prety.append(pret)
    laczniki = []
    if dodatkowe and not kratownica and r.random() < 0.5:
        # Jeden koniec pręta dostaje własny węzeł, który z dawnym dzieli tylko część ruchów.
        pret = r.choice([p for p in prety if not next(w for w in wezly if w['id'] == p['do']).get('podpora')])
        stary = next(w for w in wezly if w['id'] == pret['do'])
        wezly.append({'id': 'wn', 'x': stary['x'], 'y': stary['y'], 'z': stary['z']})
        pret['do'] = 'wn'
        pret.pop('koniecDo', None)
        laczniki.append({'id': 'l', 'a': stary['id'], 'b': 'wn', 'wiezy': {'x': Z, 'y': Z, 'z': Z, 'wokolX': Z, 'wokolY': r.choice([W, sprezyna(r, 3.5, 5)]), 'wokolZ': r.choice([W, sprezyna(r, 3.5, 5)])}})
    uklad = {
        'rodzaj': 'uklad', 'wersja': 1, 'nazwa': 'losowy', 'wezly': wezly, 'prety': prety, 'materialy': [{'id': 'm', 'rodzaj': 'wlasny', 'E': E / 1e3, 'G': G / 1e3}],
        'przekroje': [{'id': k, 'rodzaj': 'wlasny', **v} for k, v in PRZEKROJE.items()], 'przypadki': [{'id': 'P', 'nazwa': 'P', 'dzialanie': 'G'}], 'obciazenia': [],
    }
    if dodatkowe:
        uklad['scinanie'] = r.random() < 0.6
        if uklad['scinanie']:
            # Belka Timoszenki w OpenSees nie ma przegubów, a obciążenie zna tylko równomierne na całej długości.
            for p in prety:
                for k in ('koniecOd', 'koniecDo'):
                    if W in p.get(k, {}).values():
                        del p[k]
    if laczniki:
        uklad['laczniki'] = laczniki
    if not przestrzen:
        uklad['ruchy'] = ['x', 'y', 'wokolZ']
    uklad['obciazenia'] = obciazenia(r, uklad, przestrzen, kratownica)
    if uklad.get('scinanie'):
        uklad['obciazenia'] = [uproszczone(o, uklad) for o in uklad['obciazenia']]
    return uklad


def przez_wezel(wezly: list[dict], a: int, b: int) -> bool:
    """PyNite łączy pręt z każdym węzłem, który na nim leży, także z obcym. W dokumencie taki pręt tylko go mija."""
    p, q = (np.array([wezly[i][k] for k in 'xyz'], float) for i in (a, b))
    e = q - p
    for i, w in enumerate(wezly):
        v = np.array([w[k] for k in 'xyz'], float) - p
        t = v @ e / (e @ e)
        if i not in (a, b) and 0 < t < 1 and np.linalg.norm(v - t * e) < 0.01:
            return True
    return False


def uproszczone(o: dict, u: dict) -> dict:
    if o['rodzaj'] not in ('sila', 'liniowe'):
        return o
    p = next(p for p in u['prety'] if p['id'] == o['prety'][0])
    if o['rodzaj'] == 'sila':
        return {k: v for k, v in o.items() if k not in ('prety', 'x', 'wzgledem')} | {'rodzaj': 'silaWezla', 'wezel': p['do']}
    a, b = (np.array([w['x'], w['y'], w['z']], float) for w in (next(w for w in u['wezly'] if w['id'] == p[k]) for k in ('od', 'do')))
    return o | {'x1': 0, 'x2': float(np.linalg.norm(b - a)), 'q2': o['q1']}


def obciazenia(r: random.Random, u: dict, przestrzen: bool, kratownica: bool) -> list[dict]:
    miejsce = {w['id']: np.array([w['x'], w['y'], w['z']], float) for w in u['wezly']}
    kier = lambda: {'kat': round(r.uniform(-180, 180), 1), 'pochylenie': round(r.uniform(-90, 90), 1)} if przestrzen else {'kat': r.choice([0, 180]), 'pochylenie': round(r.uniform(-90, 90), 1)}
    lista = []
    for k in range(r.randint(3, 6)):
        wspolne = {'id': f'o{k}', 'przypadek': 'P'}
        pret = r.choice(u['prety'])
        L = float(np.linalg.norm(miejsce[pret['do']] - miejsce[pret['od']]))
        x1, x2 = sorted(round(r.uniform(0.02, 0.98) * L, 3) for _ in range(2))
        # W płaskiej ramie obciążenie względem przekroju obróconego o 90° wyszłoby z płaszczyzny.
        wzgledem = {'wzgledem': 'preta'} if r.random() < 0.5 and (przestrzen or 'obrot' not in pret) else {}
        rodzaj = r.choice(['silaWezla', 'sila', 'liniowe', 'liniowe', 'osiadanie', *([] if kratownica else ['momentWezla'])])
        if rodzaj == 'silaWezla':
            lista.append({**wspolne, 'rodzaj': rodzaj, 'wezel': r.choice(u['wezly'])['id'], 'P': round(r.uniform(-60, 60), 1), **kier()})
        elif rodzaj == 'momentWezla':
            sztywne = {p[k] for p in u['prety'] for k, c in (('od', 'koniecOd'), ('do', 'koniecDo')) if c not in p}
            if sztywne:
                lista.append({**wspolne, 'rodzaj': rodzaj, 'wezel': r.choice(sorted(sztywne)), 'M': round(r.uniform(-30, 30), 1), **(kier() if przestrzen else {})})
        elif rodzaj == 'sila':
            lista.append({**wspolne, 'rodzaj': rodzaj, 'prety': [pret['id']], 'x': x1, 'P': round(r.uniform(-60, 60), 1), **kier(), **wzgledem})
        elif rodzaj == 'liniowe':
            if x2 - x1 > 0.1:
                lista.append({**wspolne, 'rodzaj': rodzaj, 'prety': [pret['id']], 'x1': x1, 'x2': x2, 'q1': round(r.uniform(-20, 20), 1), 'q2': round(r.uniform(-20, 20), 1), **kier(), **wzgledem})
        else:
            sztywne = [w for w in u['wezly'] if w.get('podpora') and w['podpora']['wiezy']['y'] == Z and not any(o['rodzaj'] == 'osiadanie' and o['wezel'] == w['id'] for o in lista)]
            if sztywne:
                lista.append({**wspolne, 'rodzaj': rodzaj, 'wezel': r.choice(sztywne)['id'], 'ruch': {'y': round(r.uniform(-10, 10), 1)}})
    return lista or [{'id': 'o', 'przypadek': 'P', 'rodzaj': 'silaWezla', 'wezel': u['wezly'][-1]['id'], 'P': 10}]


# --- Czy stoi ---


def koniec(p: dict, ktory: str) -> dict:
    return {'skret': W, 'obrot': W, 'obrotWBok': W} if p.get('praca') else p.get(ktory, {})


def wolne_ruchy(u: dict) -> int:
    """Ile ruchów sztywnych prętów i węzłów nic nie blokuje. Osobno każdy pręt (6 ruchów) i węzeł (6), więzi to wiersze macierzy."""
    nr = {w['id']: i for i, w in enumerate(u['wezly'])}
    miejsce = [np.array([w['x'], w['y'], w['z']], float) for w in u['wezly']]
    nw, n = len(u['wezly']), 6 * (len(u['wezly']) + len(u['prety']))
    czynne = np.array([r in u.get('ruchy', RUCHY) for r in RUCHY])
    wiersze: list[np.ndarray] = []

    def wiersz(*wyrazy: tuple[int, np.ndarray]) -> None:
        w = np.zeros(n)
        for od, v in wyrazy:
            w[od:od + 3] += v
        wiersze.append(w)

    for w in u['wezly']:
        i = 6 * nr[w['id']]
        o = osie_podpory(w.get('podpora', {}).get('obrot'))
        for k in range(6):
            if not czynne[k] or w.get('podpora', {}).get('wiezy', {}).get(RUCHY[k], W) != W:
                wiersz((i + (0 if k < 3 else 3), o[k % 3]))
    for b, p in enumerate(u['prety']):
        s = 6 * (nw + b)
        a, c = nr[p['od']], nr[p['do']]
        _, o = osie(miejsce[a], miejsce[c], p.get('obrot', 0))
        for wezel, ktory in ((a, 'koniecOd'), (c, 'koniecDo')):
            ramie = miejsce[wezel] - miejsce[a]
            for k in range(6):
                if koniec(p, ktory).get(KONIEC[k]) == W:
                    continue
                e = o[k % 3]
                if k < 3:  # u + obrót × ramię = ruch węzła
                    wiersz((s, e), (s + 3, np.cross(ramie, e)), (6 * wezel, -e))
                else:
                    wiersz((s + 3, e), (6 * wezel + 3, -e))
    for q in u.get('laczniki', []):
        a, b = nr[q['a']], nr[q['b']]
        for k in range(6):
            if q['wiezy'].get(RUCHY[k], W) != W:
                e = np.eye(3)[k % 3]
                od = 0 if k < 3 else 3
                wiersz((6 * a + od, e), (6 * b + od, -e))
    m = np.array(wiersze)
    m /= np.linalg.norm(m, axis=1)[:, None]
    zostaje = n - np.linalg.matrix_rank(m, tol=1e-8)
    # Węzeł z samych przegubów i pręt przegubowy z obu stron mogą się kręcić w miejscu. To nie jest mechanizm konstrukcji.
    for i in range(nw):
        zostaje -= 3 - np.linalg.matrix_rank(m[:, 6 * i + 3:6 * i + 6], tol=1e-8)
    for b, p in enumerate(u['prety']):
        _, o = osie(miejsce[nr[p['od']]], miejsce[nr[p['do']]], p.get('obrot', 0))
        zostaje -= int(np.linalg.norm(m[:, 6 * (nw + b) + 3:6 * (nw + b) + 6] @ o[0]) < 1e-8)
    return int(zostaje)


def stopien(u: dict) -> int:
    """Wymiar przestrzeni sił, które same się równoważą: niewiadome minus rząd równań równowagi."""
    nr = {w['id']: i for i, w in enumerate(u['wezly'])}
    miejsce = [np.array([w['x'], w['y'], w['z']], float) for w in u['wezly']]
    czynne = [i for i, r in enumerate(RUCHY) if r in u.get('ruchy', RUCHY)]
    kolumny: list[np.ndarray] = []
    n = 6 * len(u['wezly'])
    for p in u['prety']:
        a, b = nr[p['od']], nr[p['do']]
        L, o = osie(miejsce[a], miejsce[b], p.get('obrot', 0))
        # Sześć sił na początku pręta wyznacza siły na końcu. Przegub to warunek na te sześć liczb.
        poczatek, dokad = np.eye(6), -np.eye(6)
        dokad[5, 1], dokad[4, 2] = L, -L
        warunki = [poczatek[k] for k in range(6) if koniec(p, 'koniecOd').get(KONIEC[k]) == W] + [dokad[k] for k in range(6) if koniec(p, 'koniecDo').get(KONIEC[k]) == W]
        if 'ruchy' in u:  # płaska rama: pręt przenosi tylko N, V i M w płaszczyźnie rysunku
            glob = np.zeros((6, 6))
            glob[:3, :3] = glob[3:, 3:] = o.T
            warunki += [glob[k] for k in (2, 3, 4)]
        baza = np.eye(6)
        if warunki:
            _, s, vt = np.linalg.svd(np.array(warunki))
            baza = vt[int((s > 1e-9).sum()):].T
        for f in baza.T:
            k = np.zeros(n)
            for w, q in ((a, f), (b, dokad @ f)):
                k[6 * w:6 * w + 3] += o.T @ q[:3]
                k[6 * w + 3:6 * w + 6] += o.T @ q[3:]
            kolumny.append(k)
    for w in u['wezly']:
        o = osie_podpory(w.get('podpora', {}).get('obrot'))
        for i, r in enumerate(RUCHY):
            if i in czynne and w.get('podpora', {}).get('wiezy', {}).get(r, W) != W:
                k = np.zeros(n)
                k[6 * nr[w['id']] + (0 if i < 3 else 3):][:3] = o[i % 3]
                kolumny.append(k)
    for q in u.get('laczniki', []):
        for i in czynne:
            if q['wiezy'].get(RUCHY[i], W) != W:
                k = np.zeros(n)
                k[6 * nr[q['a']] + i], k[6 * nr[q['b']] + i] = 1, -1
                kolumny.append(k)
    m = np.array(kolumny).T[[6 * w + i for w in range(len(u['wezly'])) for i in czynne]]
    return m.shape[1] - int(np.linalg.matrix_rank(m, tol=1e-8))


# --- Biblioteki ---


class Opis:
    """Wspólne dla obu bibliotek: osie, obciążenia w osiach pręta i węzły, których obrotu nic nie trzyma."""

    def __init__(self, u: dict) -> None:
        self.u = u
        self.nr = {w['id']: i for i, w in enumerate(u['wezly'])}
        self.miejsce = [np.array([w['x'], w['y'], w['z']], float) for w in u['wezly']]
        self.osie = [osie(self.miejsce[self.nr[p['od']]], self.miejsce[self.nr[p['do']]], p.get('obrot', 0)) for p in u['prety']]
        self.nrPreta = {p['id']: i for i, p in enumerate(u['prety'])}
        sztywne = {self.nr[p[k]] for p in u['prety'] if not p.get('praca') for k, c in (('od', 'koniecOd'), ('do', 'koniecDo')) if p.get(c, {}).get('obrot') != W}
        self.jalowe = [i for i in range(len(u['wezly'])) if i not in sztywne]
        self.plaski = 'ruchy' in u
        self.osiada = {self.nr[o['wezel']]: o['ruch']['y'] / 1000 for o in u['obciazenia'] if o['rodzaj'] == 'osiadanie'}

    def w_precie(self, o: dict) -> tuple[int, np.ndarray]:
        """Numer pręta i kierunek w jego osiach."""
        b = self.nrPreta[o['prety'][0]]
        v = kierunek(o)
        return b, (v if o.get('wzgledem') == 'preta' else self.osie[b][1] @ v)

    def w_wezlach(self) -> np.ndarray:
        """Siły i momenty w osiach globalnych."""
        F = np.zeros((len(self.u['wezly']), 6))
        for o in self.u['obciazenia']:
            if o['rodzaj'] == 'silaWezla':
                F[self.nr[o['wezel']], :3] += o['P'] * kierunek(o)
            elif o['rodzaj'] == 'momentWezla':
                x, y, z = kierunek(o)
                F[self.nr[o['wezel']], 3:] += o['M'] * np.array([x, -z, y])  # zgodnie z zegarem
        return F

    def blokady(self, i: int) -> list[bool]:
        """Ruchy trzymane na sztywno, razem z tymi, których płaski układ nie ma, i z jałowymi obrotami."""
        wiezy = self.u['wezly'][i].get('podpora', {}).get('wiezy', {})
        b = [wiezy.get(r) == Z for r in RUCHY]
        if self.plaski:
            b[2] = b[3] = b[4] = True
        return b[:3] + [True] * 3 if i in self.jalowe else b


def pynite(u: dict, xs: list[list[float]]) -> dict:
    from Pynite import FEModel3D

    d = Opis(u)
    m = FEModel3D()
    m.add_material('m', E, G, 0.25, 0.0)
    for k, s in PRZEKROJE.items():
        m.add_section(k, s['A'] * 1e-4, s['Ibok'] * 1e-8, s['I'] * 1e-8, s['J'] * 1e-8)
    for i, p in enumerate(d.miejsce):
        m.add_node(f'N{i}', *p)
    for b, p in enumerate(u['prety']):
        L, o = d.osie[b]
        # PyNite ma własne osie zerowe, więc szukamy obrotu, który daje nasze.
        m.add_member(f'M{b}', f"N{d.nr[p['od']]}", f"N{d.nr[p['do']]}", 'm', p['przekroj'])
        ich = m.members[f'M{b}'].T()[:3, :3]
        m.members[f'M{b}'].rotation = math.degrees(math.atan2(o[1] @ ich[2], o[1] @ ich[1]))
        if np.abs(m.members[f'M{b}'].T()[:3, :3] - o).max() > 1e-9:
            raise RuntimeError('osie PyNite')
        k1, k2 = koniec(p, 'koniecOd'), koniec(p, 'koniecDo')
        if k1 or k2:
            m.def_releases(f'M{b}', Ryi=k1.get('obrotWBok') == W, Rzi=k1.get('obrot') == W, Ryj=k2.get('obrotWBok') == W, Rzj=k2.get('obrot') == W)
    for i, w in enumerate(u['wezly']):
        m.def_support(f'N{i}', *d.blokady(i))
        for r, s in zip(RUCHY, ('DX', 'DY', 'DZ', 'RX', 'RY', 'RZ')):
            v = w.get('podpora', {}).get('wiezy', {}).get(r)
            if isinstance(v, dict) and not (d.plaski and r in ('z', 'wokolX', 'wokolY')) and not (i in d.jalowe and r.startswith('wokol')):
                m.def_support_spring(f'N{i}', s, v['sztywnosc'])
        if i in d.osiada:
            m.def_node_disp(f'N{i}', 'DY', d.osiada[i])
    for i, F in enumerate(d.w_wezlach()):
        for v, s in zip(F, ('FX', 'FY', 'FZ', 'MX', 'MY', 'MZ')):
            if v:
                m.add_node_load(f'N{i}', s, v)
    for o in u['obciazenia']:
        if o['rodzaj'] in ('sila', 'liniowe'):
            b, e = d.w_precie(o)
            for v, s in zip(e, ('Fx', 'Fy', 'Fz')):
                if o['rodzaj'] == 'sila':
                    m.add_member_pt_load(f'M{b}', s, v * o['P'], o['x'])
                else:
                    m.add_member_dist_load(f'M{b}', s, v * o['q1'], v * o['q2'], o['x1'], o['x2'])
    m.analyze_linear(check_stability=False)
    c = 'Combo 1'
    ruch = [[getattr(m.nodes[f'N{i}'], s)[c] for s in ('DX', 'DY', 'DZ', 'RX', 'RY', 'RZ')] for i in range(len(d.miejsce))]
    reakcje = [[getattr(m.nodes[f'N{i}'], s)[c] for s in ('RxnFX', 'RxnFY', 'RxnFZ', 'RxnMX', 'RxnMY', 'RxnMZ')] for i in range(len(d.miejsce))]
    w_srodku = []
    for b, x in enumerate(xs):
        q = m.members[f'M{b}']
        t = np.array(x)
        n = len(t)
        # Znaki belki: M > 0 rozciąga dół, V = dM/dx, ugięcie w dół dodatnie.
        w_srodku.append({
            'N': (-q.axial_array(n, x_array=t)[1]).tolist(), 'V': q.shear_array('Fy', n, x_array=t)[1].tolist(), 'Vbok': (-q.shear_array('Fz', n, x_array=t)[1]).tolist(),
            'M': (-q.moment_array('Mz', n, x_array=t)[1]).tolist(), 'Mbok': q.moment_array('My', n, x_array=t)[1].tolist(), 'T': (-q.torque_array(n, x_array=t)[1]).tolist(),
            'w': (-q.deflection_array('dy', n, x_array=t)[1]).tolist(), 'wbok': q.deflection_array('dz', n, x_array=t)[1].tolist(),
        })
    return {'ruch': ruch, 'reakcje': reakcje, 'wSrodku': w_srodku}


def opensees(u: dict) -> dict:
    import openseespy.opensees as ops

    d = Opis(u)
    SZTYWNO = 1e11
    ops.wipe()
    ops.model('basic', '-ndm', 3, '-ndf', 6)
    n = len(d.miejsce)
    for i, p in enumerate(d.miejsce):
        ops.node(i + 1, *map(float, p))
    dodatkowe = {'wezel': 10_000, 'material': 1, 'element': 10_000}
    nowy = lambda co: dodatkowe.__setitem__(co, dodatkowe[co] + 1) or dodatkowe[co]

    def sprezyny(a: int, b: int, k: list[float], o: np.ndarray) -> int:
        """Element bez długości: sprężyny w podanych osiach. @return numer elementu"""
        mat, kier = [], []
        for j, v in enumerate(k):
            if v > 0:
                nr = nowy('material')
                ops.uniaxialMaterial('Elastic', nr, float(v))
                mat.append(nr)
                kier.append(j + 1)
        e = nowy('element')
        ops.element('zeroLength', e, a, b, '-mat', *mat, '-dir', *kier, '-orient', *map(float, o[0]), *map(float, o[1]))
        return e

    podpory: dict[int, int] = {}
    for i, w in enumerate(u['wezly']):
        wiezy = w.get('podpora', {}).get('wiezy', {})
        ukosna = any(w.get('podpora', {}).get('obrot', {}).values())
        zwykle = d.blokady(i)
        if ukosna:
            zwykle = [d.plaski and k in (2, 3, 4) or (i in d.jalowe and k > 2) for k in range(6)]
        if any(zwykle):
            ops.fix(i + 1, *map(int, zwykle))
        k = [0.0] * 6
        for j, r in enumerate(RUCHY):
            v = wiezy.get(r, W)
            if zwykle[j] or v == W or (d.plaski and j in (2, 3, 4)):
                continue
            k[j] = v['sztywnosc'] if isinstance(v, dict) else SZTYWNO
        if any(k):
            t = nowy('wezel')
            ops.node(t, *map(float, d.miejsce[i]))
            if i in d.osiada and ukosna:
                podpory[i] = t  # podstawa sprężyn schodzi razem z podporą
                ops.fix(t, 0, 0, 0, 1, 1, 1)
            else:
                ops.fix(t, 1, 1, 1, 1, 1, 1)
            sprezyny(t, i + 1, k, osie_podpory(w.get('podpora', {}).get('obrot')))
    for q in u.get('laczniki', []):
        k = [SZTYWNO if v == Z else v['sztywnosc'] if isinstance(v, dict) else 0.0 for v in (q['wiezy'].get(r, W) for r in RUCHY)]
        sprezyny(d.nr[q['a']] + 1, d.nr[q['b']] + 1, k, np.eye(3))
    for b, p in enumerate(u['prety']):
        L, o = d.osie[b]
        s = PRZEKROJE[p['przekroj']]
        ops.geomTransf('Linear', b + 1, *map(float, o[2]))
        konce = []
        for wezel, ktory in ((d.nr[p['od']], 'koniecOd'), (d.nr[p['do']], 'koniecDo')):
            c = koniec(p, ktory)
            if c:
                # Zwolnienia w samym elemencie OpenSees 3.8 stosuje tylko do obciążenia równomiernego na całej długości, więc przegub to osobny węzeł.
                t = nowy('wezel')
                ops.node(t, *map(float, d.miejsce[wezel]))
                if d.plaski:
                    ops.fix(t, 0, 0, 1, 1, 1, 0)
                obrot = lambda v: 0.0 if v == W else SZTYWNO if v is None else v['sztywnosc']
                sprezyny(wezel + 1, t, [SZTYWNO] * 4 + [obrot(c.get('obrotWBok')), obrot(c.get('obrot'))], o)
                konce.append(t)
            else:
                konce.append(wezel + 1)
        cechy = [s['A'] * 1e-4, E, G, s['J'] * 1e-8, s['Ibok'] * 1e-8, s['I'] * 1e-8]
        if u.get('scinanie'):
            ops.element('ElasticTimoshenkoBeam', b + 1, *konce, E, G, cechy[0], cechy[3], cechy[4], cechy[5], s['Av'] * 1e-4, s['AvBok'] * 1e-4, b + 1)
        else:
            ops.element('elasticBeamColumn', b + 1, *konce, *cechy, b + 1)
    ops.timeSeries('Linear', 1)
    ops.pattern('Plain', 1, 1)
    for i, v in d.osiada.items():
        if i in podpory:
            os = osie_podpory(u['wezly'][i]['podpora']['obrot'])[1] * v
            for j in range(3):
                ops.sp(podpory[i], j + 1, float(os[j]))
        else:
            ops.sp(i + 1, 2, float(v))
    for i, F in enumerate(d.w_wezlach()):
        if F.any():
            ops.load(i + 1, *map(float, F))
    for o in u['obciazenia']:
        if o['rodzaj'] in ('sila', 'liniowe'):
            b, e = d.w_precie(o)
            L = d.osie[b][0]
            if o['rodzaj'] == 'sila':
                x, y, z = map(float, e * o['P'])
                ops.eleLoad('-ele', b + 1, '-type', '-beamPoint', y, z, o['x'] / L, x)
            else:
                (x1, y1, z1), (x2, y2, z2) = (tuple(map(float, e * o[k])) for k in ('q1', 'q2'))
                if u.get('scinanie'):
                    ops.eleLoad('-ele', b + 1, '-type', '-beamUniform', y1, z1, x1)
                    continue
                # OpenSees 3.8 z trapezu czyta tylko pierwszą wartość, więc dostaje go w paskach o tej samej wypadkowej. Moment pojedynczego paska względem jego środka przepada.
                for j in range(PASKI):
                    t = (j + 0.5) / PASKI
                    od, do = (o['x1'] + (o['x2'] - o['x1']) * k / PASKI for k in (j, j + 1))
                    x, y, z = (p + (q - p) * t for p, q in ((x1, x2), (y1, y2), (z1, z2)))
                    ops.eleLoad('-ele', b + 1, '-type', '-beamUniform', y, z, x, od / L, do / L)
    ops.system('UmfPack')
    ops.numberer('RCM')
    ops.constraints('Transformation')
    ops.integrator('LoadControl', 1.0)
    ops.algorithm('Linear')
    ops.analysis('Static')
    if ops.analyze(1) != 0:
        raise RuntimeError('OpenSees nie policzył układu')
    wynik = {'ruch': [ops.nodeDisp(i + 1) for i in range(n)], 'konce': [ops.eleResponse(b + 1, 'localForces') for b in range(len(u['prety']))]}
    ops.wipe()
    return wynik


def zaokraglij(v):
    if isinstance(v, dict):
        return {k: zaokraglij(q) for k, q in v.items()}
    if isinstance(v, (list, tuple)):
        return [zaokraglij(q) for q in v]
    return v if isinstance(v, (int, str)) else float(f'{float(v):.7g}')


def policz(zadanie: tuple[str, dict, bool]) -> dict:
    nazwa, u, obie = zadanie
    d = Opis(u)
    # Miejsca z dala od skoków, żeby strona nie miała znaczenia.
    r = random.Random(nazwa)
    xs = []
    for b, (L, _) in enumerate(d.osie):
        skoki = [o['x'] for o in u['obciazenia'] if o['rodzaj'] == 'sila' and d.nrPreta[o['prety'][0]] == b]
        xs.append([x for x in sorted(round(r.uniform(0.05, 0.95) * L, 3) for _ in range(2)) if all(abs(x - s) > 1e-3 for s in skoki)])
    wynik = {'id': nazwa, 'stopien': stopien(u), 'jalowe': [u['wezly'][i]['id'] for i in d.jalowe], 'uklad': u, 'x': xs, 'opensees': opensees(u)}
    if obie:
        wynik['pynite'] = pynite(u, xs)
    return zaokraglij(wynik)


def rozsadny(w: dict) -> bool:
    """Prawie chwiejny układ ma przemieszczenia w metrach i sprawdza tylko zaokrąglenia, a nie wzory."""
    return max(abs(v) for q in w['opensees']['ruch'] for v in q) < 1


def odchudz(r: random.Random, u: dict, przestrzen: bool, kratownica: bool) -> dict:
    """Zdejmuje losowe więzi i pręty, dopóki układ stoi, aż zostanie statycznie wyznaczalny albo nic już nie da się zdjąć."""
    kandydaci = [('podpora', w['id'], k) for w in u['wezly'] if w.get('podpora') for k, v in w['podpora']['wiezy'].items() if v != W] + [('pret', p['id'], '') for p in u['prety']]
    if not kratownica:
        kandydaci += [('przegub', p['id'], k) for p in u['prety'] for k in ('koniecOd', 'koniecDo') if k not in p]
    r.shuffle(kandydaci)
    zostalo = stopien(u)
    for co, nazwa, k in kandydaci:
        if zostalo == 0:
            break
        if co == 'przegub' and all(p['id'] != nazwa for p in u['prety']):
            continue
        nowy = json.loads(json.dumps(u))
        if co == 'podpora':
            next(w for w in nowy['wezly'] if w['id'] == nazwa)['podpora']['wiezy'][k] = W
        elif co == 'pret':
            nowy['prety'] = [p for p in nowy['prety'] if p['id'] != nazwa]
        else:
            next(p for p in nowy['prety'] if p['id'] == nazwa)[k] = {'obrot': W, 'obrotWBok': W}
        if {p[k] for p in nowy['prety'] for k in ('od', 'do')} != {w['id'] for w in nowy['wezly']} or wolne_ruchy(nowy) > 0 or skrecany(nowy):
            continue
        u, zostalo = nowy, stopien(nowy)
    u['obciazenia'] = obciazenia(r, u, przestrzen, kratownica)
    return u


def skrecany(u: dict) -> bool:
    """Węzeł ramy przestrzennej z samych przegubów, którego obrót trzyma tylko skręcanie prętów. Biblioteki każą go zablokować, więc wynik byłby inny."""
    return 'ruchy' not in u and not any(p.get('praca') for p in u['prety']) and bool(Opis(u).jalowe)


def main() -> None:
    t = time.time()
    r = random.Random(ZIARNO)
    rodzaje = [(p, k) for p in (False, True) for k in (False, True)]
    kandydaci: list[tuple[str, dict, bool]] = []
    leza = []
    for przestrzen, kratownica in rodzaje:
        ile = zle = 0
        while ile < ZAPAS or zle < LEZACYCH // 4:
            u = losuj(r, przestrzen, kratownica, False)
            brakuje = wolne_ruchy(u)
            if brakuje == 0 and skrecany(u):
                continue
            if brakuje == 0 and ile < ZAPAS:
                ile += 1
                if ile % 3 == 0:
                    u = odchudz(r, u, przestrzen, kratownica)
                kandydaci.append((f"{'K' if kratownica else 'R'}{'3' if przestrzen else '2'}-{ile:02d}", u, True))
            elif brakuje and zle < LEZACYCH // 4:
                zle += 1
                leza.append({'id': f"L{len(leza) + 1:03d}", 'brakuje': brakuje, 'uklad': u})
    ile = 0
    while ile < DODATKOWYCH + 20:
        u = losuj(r, r.random() < 0.6, r.random() < 0.15, True)
        if wolne_ruchy(u) == 0 and not skrecany(u) and not (u['scinanie'] and any(p.get('praca') for p in u['prety'])):
            ile += 1
            kandydaci.append((f'D-{ile:02d}', u, False))
    with ProcessPoolExecutor(max_workers=4) as pula:
        policzone = [w for w in pula.map(policz, kandydaci, chunksize=8) if rozsadny(w)]
    stoja = []
    for przestrzen, kratownica in rodzaje:
        stoja += [w for w in policzone if w['id'].startswith(f"{'K' if kratownica else 'R'}{'3' if przestrzen else '2'}")][:NA_RODZAJ]
    dodatkowe = [w for w in policzone if w['id'].startswith('D')][:DODATKOWYCH]
    dane = {'biblioteki': {'PyNiteFEA': version('PyNiteFEA'), 'openseespy': version('openseespy'), 'numpy': version('numpy')}, 'ziarno': ZIARNO, 'stoja': stoja, 'dodatkowe': dodatkowe, 'leza': leza}
    plik = Path(__file__).parent / 'odniesienie.json'
    plik.write_text(json.dumps(dane, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(stoja)} układów z obu bibliotek, {len(dodatkowe)} z OpenSees, {len(leza)} nie stoi, {plik.stat().st_size / 1e6:.1f} MB, {time.time() - t:.0f} s')


if __name__ == '__main__':
    main()
