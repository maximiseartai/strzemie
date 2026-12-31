"""Siły w 100 losowych stropach i 80 losowych płyt, od nowa, bez kodu Strzemienia.

    cd weryfikacja && uv run strop.py

Strop: płyta, żebra, podciągi, słupy i stopy, każda sztuka osobno. Belki liczy metoda przemieszczeń (silnik używa równania trzech momentów),
a drogę „pasmo” wzór na przęsło swobodnie podparte. Najgorszy układ obciążeń bierze się z definicji: każde pole podłogi, czyli kawałek między
dwiema podporami płyty i dwiema podporami żebra, przechodzi przez cały strop osobno i zostaje w układzie, gdy powiększa szukaną siłę.
Dodatkowo 40 losowych układów na strop liczy się wprost, od płyty do słupa, i żaden nie może dać więcej.

Płyta: obwiednia momentów i sił, nośność na zginanie z całkowania naprężeń w warstwach, ścinanie bez strzemion, potrzebne zbrojenie
z równowagi przez połowienie i warunki z 9.3 przepisane z normy.
"""

import json
import math
import random
from pathlib import Path

import numpy as np

ZIARNO = 20261231
WYNIK = Path(__file__).parent / 'odniesienie' / 'strop.json'
PSI0 = {'A': 0.7, 'B': 0.7, 'D': 0.7, 'E': 1.0, 'snieg': 0.5}
GRUPA = {'A': 'uzytkowe', 'B': 'uzytkowe', 'D': 'uzytkowe', 'E': 'uzytkowe', 'snieg': 'snieg'}
GAMMA_G, GAMMA_G_INF, GAMMA_Q, KSI = 1.35, 1.0, 1.5, 0.85


# --- Belka ---

class Belka:
    """Belka ciągła o EI = 1 na podporach nieruchomych w pionie, z podatnością na obrót `obroty` (sztywność / EI, 1/m)."""

    def __init__(self, L, podpory, obroty=None, dodatkowe=()):
        self.L, self.podpory = L, list(podpory)
        self.wezly = sorted({0.0, L, *self.podpory, *dodatkowe})
        n = len(self.wezly)
        K = np.zeros((2 * n, 2 * n))
        for i in range(n - 1):
            l = self.wezly[i + 1] - self.wezly[i]
            K[2 * i:2 * i + 4, 2 * i:2 * i + 4] += np.array(
                [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]]) / l**3
        self.K_pelna = K.copy()
        self.w_podporach = [self.wezly.index(x) for x in self.podpory]
        self.obroty = obroty or [0.0] * len(self.podpory)
        for w, k in zip(self.w_podporach, self.obroty):
            K[2 * w + 1, 2 * w + 1] += k
        stale = {2 * w for w in self.w_podporach}
        self.wolne = [i for i in range(2 * n) if i not in stale]
        self.odwrotna = np.linalg.inv(K[np.ix_(self.wolne, self.wolne)])

    def rozwiaz(self, liniowe=(), sily=()):
        """liniowe: (a, b, q) stałe na odcinku, sily: (x, P). Zwraca reakcje w górę, momenty podpór i wektor do momentów w przęsłach."""
        n = len(self.wezly)
        F = np.zeros(2 * n)
        zastepcze = []
        for i in range(n - 1):
            w0, w1 = self.wezly[i], self.wezly[i + 1]
            f = np.zeros(4)
            l = w1 - w0
            for a, b, q in liniowe:
                p, k = max(a, w0), min(b, w1)
                if k - p > 1e-12:
                    f += calka_ksztaltu(p - w0, k - w0, l) * q
            for x, P in sily:
                if w0 <= x < w1 or (x == w1 and i == n - 2):
                    f += ksztalt(x - w0, l) * P
            F[2 * i:2 * i + 4] += f
            zastepcze.append(f)
        u = np.zeros(2 * n)
        u[self.wolne] = self.odwrotna @ F[self.wolne]
        brak = self.K_pelna @ u - F
        R = np.array([-brak[2 * w] for w in self.w_podporach])
        # Moment, którym podpora działa na belkę. Znak jak w silniku: dodatni to skok wykresu M w górę przy przejściu w prawo.
        M = np.array([-k * u[2 * w + 1] for w, k in zip(self.w_podporach, self.obroty)])
        return R, M, (u, zastepcze)


def ksztalt(t, l):
    s = t / l
    return np.array([1 - 3 * s**2 + 2 * s**3, l * (s - 2 * s**2 + s**3), 3 * s**2 - 2 * s**3, l * (s**3 - s**2)])


def calka_ksztaltu(a, b, l):
    """Całka z funkcji kształtu, Gauss na trzech punktach jest tu dokładny."""
    wezly, wagi = np.polynomial.legendre.leggauss(3)
    return sum(w * (b - a) / 2 * ksztalt((a + b) / 2 + (b - a) / 2 * x, l) for x, w in zip(wezly, wagi))


def czesci(L, podpory):
    g = sorted({0.0, L, *podpory})
    return list(zip(g, g[1:]))


def swobodne(L, podpory, a, b, q, sila=None):
    """Reakcje, gdy każde przęsło leży osobno, a wspornik trzyma się sąsiedniego przęsła. Obciążenie q na (a, b) albo siła (x, P)."""
    R = np.zeros(len(podpory))
    if len(podpory) == 1:
        R[0] = q * (b - a) if sila is None else sila[1]
        return R
    for lewa, prawa in czesci(L, podpory):
        if sila is None:
            p, k = max(a, lewa), min(b, prawa)
            if k - p < 1e-12:
                continue
            P, x = q * (k - p), (p + k) / 2
        else:
            x, P = sila
            if not (lewa <= x < prawa or (x == prawa == L)):
                continue
        # Dźwignia na dwóch podporach: własnych, a dla wspornika tych z sąsiedniego przęsła.
        i = 0 if x < podpory[0] else len(podpory) - 2 if x > podpory[-1] else max(j for j in range(len(podpory) - 1) if podpory[j] <= x)
        A, B = podpory[i], podpory[i + 1]
        R[i] += P * (B - x) / (B - A)
        R[i + 1] += P * (x - A) / (B - A)
    return R


# --- Strop ---

def losowy_strop(los, nr):
    z = lambda a, b, krok=0.05: round(round(los.uniform(a, b) / krok) * krok, 4)
    def osie(ile, a, b, wspornik):
        lewy = z(0.4, 0.9) if wspornik and los.random() < 0.3 else 0.0
        x, lista = lewy, [round(lewy, 4)]
        for _ in range(ile):
            x = round(x + z(a, b), 4)
            lista.append(x)
        prawy = z(0.4, 0.9) if wspornik and los.random() < 0.3 else 0.0
        return round(x + prawy, 4), lista
    Lp, pp = osie(los.randint(2, 9), 1.5, 2.8, True)
    Lz, pz = osie(los.randint(1, 5), 4.5, 7.0, True)
    brzeg = los.choice(['sciany', 'slupy']) if len(pz) > 2 else 'slupy'
    zebra = list(range(len(pp))) if brzeg == 'slupy' else list(range(1, len(pp) - 1))
    podciagi = list(range(len(pz))) if brzeg == 'slupy' else list(range(1, len(pz) - 1))
    # Podpory podciągu to co druga albo co trzecia oś żebra, żeby żebro stało też nad słupem, i czasem przesunięte.
    x_zeber = [pp[k] for k in zebra]
    x0 = 0.0
    podpory_b = [x0]
    while Lp - podpory_b[-1] > 5.5:
        podpory_b.append(round(podpory_b[-1] + z(3.5, 5.5), 4))
    podpory_b[-1] = Lp if len(podpory_b) > 1 else podpory_b[-1]
    if len(podpory_b) == 1:
        podpory_b.append(Lp)
    slupy = list(range(len(podpory_b))) if brzeg == 'slupy' or len(podpory_b) == 2 else list(range(1, len(podpory_b) - 1))
    kategoria = los.choice(['A', 'B', 'D', 'E'])
    bw, hf, hz = los.choice([200, 250, 300]), los.choice([80, 100, 120]), los.choice([400, 450, 500])
    strop = {
        'id': f'S{nr:03d}', 'brzeg': brzeg, 'zebra': zebra, 'podciagi': podciagi, 'slupy': slupy,
        'plyta': {'L': Lp, 'podpory': pp, 'grubosc': hf, 'g': z(0.5, 3), 'zmienne': [[kategoria, z(1.5, 8)]] + ([['snieg', z(0.5, 2)]] if los.random() < 0.3 else [])},
        'zebro': {
            'L': Lz, 'podpory': pz, 'bw': bw, 'h': hz, 'hf': hf, 'bf': bw + 600,
            'zmienne': [[los.choice(['A', 'E']), z(1, 5)]] if los.random() < 0.4 else [],
            'sila': [z(0.5, Lz - 0.5), z(5, 30), los.choice(['G', 'snieg'])] if los.random() < 0.4 else None,
        },
        'podciag': {
            'L': Lp, 'podpory': podpory_b, 'b': 300, 'h': los.choice([500, 600, 700]), 'x_zeber': x_zeber,
            'obrot': [round(los.uniform(0.05, 1.5), 3) if los.random() < 0.6 else 0.0 for _ in podpory_b], 'g': z(0, 6),
        },
        'slup': {'bok': los.choice([300, 350, 400]), 'H': z(3, 6), 'podstawa': los.choice(['przegub', 'utwierdzenie']), 'dach': [z(50, 300), z(20, 150)] if los.random() < 0.4 else None},
        'stopa': {'B': z(1, 3, 0.1), 'L': z(1, 3, 0.1), 'h': z(0.3, 0.8)},
        'punkt': [z(0.05, Lp - 0.05), z(0.05, Lz - 0.05)],
    }
    # Bez losowania, żeby dołożenie gruntu nad stopą nie zmieniło pozostałych stropów.
    strop['stopa'] |= {'D': round(strop['stopa']['h'] + 0.1 * (nr % 9), 2), 'zasypka': 16 + nr % 5, 'posadzka': nr % 4}
    return strop


def reakcje_jednostkowe(L, podpory, obroty, droga, x_sil=()):
    """R[podpora][część], M jak R, od 1 kN/m na każdej części, i to samo od siły 1 kN w każdym z miejsc."""
    b = Belka(L, podpory, obroty, x_sil) if droga == 'reakcja' else None
    def jedno(liniowe=(), sily=()):
        if b:
            R, M, _ = b.rozwiaz(liniowe, sily)
            return R, M
        R = sum((swobodne(L, podpory, *q) for q in liniowe), np.zeros(len(podpory))) + sum((swobodne(L, podpory, 0, 0, 0, s) for s in sily), np.zeros(len(podpory)))
        return R, np.zeros(len(podpory))
    wszystkie = [jedno([(p, k, 1.0)]) for p, k in czesci(L, podpory)] + [jedno((), [(x, 1.0)]) for x in x_sil]
    return np.array([w[0] for w in wszystkie]).T, np.array([w[1] for w in wszystkie]).T, len(czesci(L, podpory))


def policz_strop(s, droga, los):
    plyta, zebro, podciag, slup, stopa = s['plyta'], s['zebro'], s['podciag'], s['slup'], s['stopa']
    Rp, _, np_ = reakcje_jednostkowe(plyta['L'], plyta['podpory'], None, droga)
    sila = zebro['sila']
    Rz, _, nz_ = reakcje_jednostkowe(zebro['L'], zebro['podpory'], None, droga, [sila[0]] if sila else [])
    Rb, Mb, nb_ = reakcje_jednostkowe(podciag['L'], podciag['podpory'], podciag['obrot'], droga, podciag['x_zeber'])
    g_plyty = plyta['g'] + plyta['grubosc'] * 0.025
    g_zebra = zebro['bw'] * (zebro['h'] - zebro['hf']) * 25e-6
    g_podciagu = podciag['g'] + podciag['b'] * podciag['h'] * 25e-6
    zebra, podciagi, slupy = s['zebra'], s['podciagi'], s['slupy']

    # Płyta na żebra, kN/m.
    Gp = Rp.sum(axis=1) * g_plyty
    maks_p = {d: np.maximum(Rp, 0).sum(axis=1) * q for d, q in plyta['zmienne']}
    mini_p = {d: np.minimum(Rp, 0).sum(axis=1) * q for d, q in plyta['zmienne']}
    # Żebra na podciągi, kN. Pole = (kategoria, źródło, przęsło płyty, przęsło żebra) i jego udział w reakcji [żebro][podpora].
    czesci_z = Rz[:, :nz_]
    Gz = np.array([(Gp[k] + g_zebra) * czesci_z.sum(axis=1) + (sila[1] * Rz[:, nz_] if sila and sila[2] == 'G' else 0) for k in zebra])
    pola = {}
    for d, q in plyta['zmienne']:
        for i in range(np_):
            for j in range(nz_):
                pola[(d, 'plyta', i, j)] = np.array([q * Rp[k, i] * czesci_z[:, j] for k in zebra])
    for d, q in zebro['zmienne']:
        for nr, k in enumerate(zebra):
            for j in range(nz_):
                w = np.zeros((len(zebra), len(zebro['podpory'])))
                w[nr] = q * czesci_z[:, j]
                pola[(d, f'zebro{nr}', 0, j)] = w
    if sila and sila[2] != 'G':
        for nr in range(len(zebra)):
            w = np.zeros((len(zebra), len(zebro['podpory'])))
            w[nr] = sila[1] * Rz[:, nz_]
            pola[(sila[2], f'zebro{nr}', 1, 0)] = w
    kategorie = sorted({k[0] for k in pola})
    def skrajne(lista, f):
        """Suma dodatnich i ujemnych udziałów, osobno dla każdej kategorii."""
        return {d: [sum(np.maximum(f(w), 0) for k, w in lista.items() if k[0] == d), sum(np.minimum(f(w), 0) for k, w in lista.items() if k[0] == d)] for d in sorted({k[0] for k in lista})}
    na_podciag = skrajne(pola, lambda w: w)
    # Na zajęciach żebro dostaje z płyty jedną liczbę, a potem samo szuka najgorszych przęseł.
    zajecia_z = {}
    for d in kategorie:
        z_plyty = np.array([maks_p[d][k] if d in maks_p else 0.0 for k in zebra])
        razem = np.outer(z_plyty, np.maximum(czesci_z, 0).sum(axis=1))
        for d2, q in zebro['zmienne']:
            if d2 == d:
                razem = razem + q * np.maximum(czesci_z, 0).sum(axis=1)
        if sila and sila[2] == d:
            razem = razem + np.maximum(sila[1] * Rz[:, nz_], 0)
        zajecia_z[d] = razem

    # Podciągi na słupy.
    wyniki_slupow = []
    od_sil_R, od_sil_M = Rb[:, nb_:], Mb[:, nb_:]
    for m in podciagi:
        for c in slupy:
            G = np.array([g_podciagu * Rb[c, :nb_].sum() + od_sil_R[c] @ Gz[:, m], g_podciagu * Mb[c, :nb_].sum() + od_sil_M[c] @ Gz[:, m]])
            uklad = [(k[0], np.array([od_sil_R[c] @ w[:, m], od_sil_M[c] @ w[:, m]])) for k, w in pola.items()]
            zajecia = [(d, zajecia_z[d][nr, m] * np.array([od_sil_R[c, nr], od_sil_M[c, nr]])) for d in kategorie for nr in range(len(zebra)) if zajecia_z[d][nr, m] > 0]
            if slup['dach']:
                G = G + np.array([slup['dach'][0], 0])
                dach = ('snieg', np.array([slup['dach'][1], 0.0]))
                uklad, zajecia = uklad + [dach], zajecia + [dach]
            ciezar = (slup['bok'] / 1000) ** 2 * slup['H'] * 25
            wyniki_slupow.append({
                'stale': G[0], 'staleM': G[1],
                'skrajne': {d: [sum(max(v[0], 0) for e, v in uklad if e == d), sum(min(v[0], 0) for e, v in uklad if e == d)] for d in sorted({e for e, _ in uklad})},
                'zestawyUklad': zestawy(G, uklad, ciezar, slup), 'zestawyZajecia': zestawy(G, zajecia, ciezar, slup),
            })
    # Losowe układy policzone wprost, całą drogą naraz.
    sprawdz_wprost(s, droga, los, wyniki_slupow, pola, Gz, od_sil_R, Rb, nb_, g_podciagu)
    return {
        'plyta': [{'stale': Gp[k], **{f'max {d}': maks_p[d][k] for d in maks_p}, **{f'min {d}': mini_p[d][k] for d in mini_p}} for k in range(len(plyta['podpory']))],
        'zebra': [[{'stale': Gz[nr, m], **{f'max {d}': na_podciag[d][0][nr, m] for d in na_podciag}, **{f'min {d}': na_podciag[d][1][nr, m] for d in na_podciag},
                    **{f'zajecia {d}': zajecia_z[d][nr, m] for d in kategorie}} for m in range(len(zebro['podpory']))] for nr in range(len(zebra))],
        'slupy': wyniki_slupow, 'droga': droga_punktu(s, droga), 'bilans': bilans(s),
    }


def zestawy(G, pola, ciezar, slup):
    """6.10a i 6.10b, każda grupa zmiennych po kolei wiodąca. Mnożniki wybiera się dla jednej wielkości, a druga idzie z tego samego układu."""
    przeniesiony = 0.5 if slup['podstawa'] == 'utwierdzenie' else 0.0
    grupy = sorted({GRUPA[d] for d, _ in pola}) or [None]
    # Wektor: N u góry, N u dołu, M u góry.
    wektory = [np.array([v[0], v[0], v[1]]) for _, v in pola]
    stale = np.array([G[0], G[0] + ciezar, G[1]])
    def najgorszy(waga):
        naj = None
        for ksi, tylko_psi0 in ((1.0, True), (KSI, False)):
            for wiodaca in grupy:
                g = GAMMA_G * ksi if waga @ stale >= 0 else GAMMA_G_INF
                suma = g * stale
                for (d, _), v in zip(pola, wektory):
                    if waga @ v >= -1e-12:
                        suma = suma + GAMMA_Q * (1.0 if GRUPA[d] == wiodaca and not tylko_psi0 else PSI0[d]) * v
                if naj is None or waga @ suma > waga @ naj + 1e-9 * abs(waga @ naj):
                    naj = suma
        return {'N': naj[0], 'Ndol': naj[1], 'M': naj[2], 'Mdol': przeniesiony * naj[2], 'H': (1 + przeniesiony) * naj[2] / slup['H']}
    wynik = {'Nmax': najgorszy(np.array([0.0, 1, 0]))}
    if abs(stale[2]) > 1e-9 or any(abs(v[2]) > 1e-9 for v in wektory):
        wynik |= {'Mmax': najgorszy(np.array([0.0, 0, 1])), 'Mmin': najgorszy(np.array([0.0, 0, -1]))}
    return wynik


def sprawdz_wprost(s, droga, los, wyniki, pola, Gz, od_sil_R, Rb, nb_, g_podciagu):
    klucze = list(pola)
    for _ in range(40):
        wlaczone = [k for k in klucze if los.random() < 0.5]
        P = Gz + sum((pola[k] for k in wlaczone), np.zeros_like(Gz))
        i = 0
        for m in s['podciagi']:
            for c in s['slupy']:
                N = g_podciagu * Rb[c, :nb_].sum() + od_sil_R[c] @ P[:, m] + (s['slup']['dach'][0] if s['slup']['dach'] else 0)
                w = wyniki[i]
                assert N <= w['stale'] + sum(v[0] for v in w['skrajne'].values()) + 1e-6 * abs(N), (s['id'], droga, N)
                i += 1


def droga_punktu(s, droga):
    """Ile z 1 kN w punkcie dochodzi do każdej podpory, za którą nie ma już nic w stropie, i do każdej stopy."""
    x, z = s['punkt']
    def rozdziel(e, t, obroty=None):
        if droga == 'pasmo':
            return swobodne(e['L'], e['podpory'], 0, 0, 0, (t, 1.0))
        return Belka(e['L'], e['podpory'], obroty, [t]).rozwiaz((), [(t, 1.0)])[0]
    wynik = {}
    for k, u in enumerate(rozdziel(s['plyta'], x)):
        if k not in s['zebra']:
            wynik[f'plyta {k}'] = u
            continue
        for m, v in enumerate(rozdziel(s['zebro'], z)):
            if m not in s['podciagi']:
                wynik[f'zebro {s["zebra"].index(k)} {m}'] = u * v
                continue
            for c, w in enumerate(rozdziel(s['podciag'], s['plyta']['podpory'][k], s['podciag']['obrot'])):
                gdzie = f'stopa {s["podciagi"].index(m) * len(s["slupy"]) + s["slupy"].index(c)}' if c in s['slupy'] else f'podciag {s["podciagi"].index(m)} {c}'
                wynik[gdzie] = wynik.get(gdzie, 0.0) + u * v * w
    assert abs(sum(wynik.values()) - 1) < 1e-9, (s['id'], droga, wynik)
    return wynik


def bilans(s):
    """Wszystko, co położono, z samych wymiarów i obciążeń, kN."""
    p, z, b, sl, st = s['plyta'], s['zebro'], s['podciag'], s['slup'], s['stopa']
    pole, nz, nb, ns = p['L'] * z['L'], len(s['zebra']), len(s['podciagi']), len(s['podciagi']) * len(s['slupy'])
    stale = (p['g'] + p['grubosc'] * 0.025) * pole + nz * z['bw'] * (z['h'] - z['hf']) * 25e-6 * z['L'] + nb * (b['g'] + b['b'] * b['h'] * 25e-6) * b['L']
    stale += ns * ((sl['bok'] / 1000) ** 2 * sl['H'] * 25 + st['B'] * st['L'] * st['h'] * 25 + (sl['dach'][0] if sl['dach'] else 0))
    # Zasypka i posadzka leżą na stopie wszędzie tam, gdzie nie stoi słup.
    stale += ns * (st['B'] * st['L'] - (sl['bok'] / 1000) ** 2) * ((st['D'] - st['h']) * st['zasypka'] + st['posadzka'])
    zmienne = sum(q for _, q in p['zmienne']) * pole + nz * sum(q for _, q in z['zmienne']) * z['L'] + (ns * sl['dach'][1] if sl['dach'] else 0)
    if z['sila']:
        if z['sila'][2] == 'G':
            stale += nz * z['sila'][1]
        else:
            zmienne += nz * z['sila'][1]
    return {'stale': stale, 'zmienne': zmienne}


# --- Płyta ---

BETON = {'C20/25': (20, 1.5), 'C25/30': (25, 1.8), 'C30/37': (30, 2.0), 'C35/45': (35, 2.2)}
OTULINA = {'XC1': [10, 10, 10, 15, 20, 25], 'XC2': [10, 15, 20, 25, 30, 35], 'XC3': [10, 15, 20, 25, 30, 35], 'XC4': [15, 20, 25, 30, 35, 40], 'XD1': [20, 25, 30, 35, 40, 45]}
MOCNY = {'XC1': 30, 'XC2': 35, 'XC3': 35, 'XC4': 40, 'XD1': 40}


def losowa_plyta(los, nr):
    n = los.randint(1, 6)
    podpory = [0.0]
    for _ in range(n):
        podpory.append(round(podpory[-1] + los.choice([1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.6]), 3))
    return {
        'id': f'P{nr:03d}', 'podpory': podpory, 'grubosc': los.choice([80, 100, 120, 150, 180]), 'beton': los.choice(list(BETON)), 'ekspozycja': los.choice(list(OTULINA)),
        'lata': los.choice([50, 50, 100]), 'otulina': los.choice([20, 25, 30]), 'dol': [los.choice([6, 8, 10, 12]), los.choice([90, 110, 125, 140, 170, 190, 230, 270])],
        'gora': [los.choice([6, 8, 10, 12]), los.choice([90, 110, 125, 140, 170, 190, 230, 270])], 'rozdzielcze': [los.choice([6, 8]), los.choice([150, 200, 250, 300, 350])],
        'g': round(los.uniform(0.5, 3), 2), 'q': round(los.uniform(1.5, 8), 2), 'kategoria': los.choice(['A', 'B', 'E']),
    }


def nosnosc(warstwy, fck, fyd):
    """Zginanie metra płyty: 4000 warstw betonu, wykres paraboliczno-prostokątny, stal bez wzmocnienia. Położenie osi przez połowienie. kNm.

    warstwy: (As, odległość od krawędzi ściskanej). W cienkiej płycie rozciągane bywają też pręty z drugiej strony. Ściskanych nie liczymy,
    bo nie trzymają ich strzemiona.
    """
    fcd = fck / 1.4
    def sily(x):
        t = (np.arange(4000) + 0.5) / 4000 * x
        eps = 0.0035 * (1 - t / x)
        sigma = np.where(eps >= 0.002, fcd, fcd * (1 - (1 - np.minimum(eps, 0.002) / 0.002) ** 2))
        beton = sigma * 1000 * x / 4000
        stal = [As * min(200000 * 0.0035 * max(0, d - x) / x, fyd) for As, d in warstwy]
        return beton.sum(), sum(stal), (beton * (x - t)).sum() + sum(S * (d - x) for S, (_, d) in zip(stal, warstwy))
    a, b = 1e-3, max(d for _, d in warstwy)
    for _ in range(80):
        x = (a + b) / 2
        F, S, _ = sily(x)
        a, b = (a, x) if F > S else (x, b)
    return sily(x)[2] / 1e6


def potrzebne(M, d, fck, fyd):
    """Pole prętów na metr, przy którym prostokątny blok 0,8·x równoważy moment, mm². Połowienie zamiast wzoru z μ i ξ."""
    fcd = fck / 1.4
    a, b = 0.0, fcd * 1000 * d / fyd
    for _ in range(100):
        As = (a + b) / 2
        blok = As * fyd / (fcd * 1000)
        a, b = (As, b) if As * fyd * (d - blok / 2) / 1e6 < M else (a, As)
    return As


def policz_plyte(p):
    fck, fctk = BETON[p['beton']]
    fctm, fyd = 0.3 * fck ** (2 / 3), 500 / 1.15
    h, L, podpory = p['grubosc'], p['podpory'][-1], p['podpory']
    g = p['g'] + h * 0.025
    siatka = sorted({round(x, 9) for l, r in czesci(L, podpory) for x in np.linspace(l, r, 81)})
    b = Belka(L, podpory)
    przesla = czesci(L, podpory)
    def wykresy(liniowe):
        R, _, _ = b.rozwiaz(liniowe)
        def M(x):
            return sum(r * max(0, x - s) for r, s in zip(R, podpory)) - sum(q * ((max(0, x - a)) ** 2 - (max(0, x - k)) ** 2) / 2 for a, k, q in liniowe)
        return R, np.array([M(x) for x in siatka])
    _, MG = wykresy([(0, L, g)])
    czastki = [wykresy([(a, k, p['q'])])[1] for a, k in przesla]
    psi = PSI0[p['kategoria']]
    def obwiednia(znak):
        plus = sum((np.maximum(znak * c, 0) for c in czastki), np.zeros(len(siatka)))
        gG = lambda k: np.where(znak * MG >= 0, k, 1.0) * znak * MG
        return np.maximum(gG(GAMMA_G) + GAMMA_Q * psi * plus, gG(GAMMA_G * KSI) + GAMMA_Q * plus)
    dolne, gorne = obwiednia(1), obwiednia(-1)
    pole = lambda fi, s: math.pi * fi**2 / 4 * 1000 / s
    d = {k: h - p['otulina'] - p[k][0] / 2 for k in ('dol', 'gora')}
    As = {k: pole(*p[k]) for k in ('dol', 'gora')}
    wymiarowanie = []
    for i, (a, k) in enumerate(przesla):
        w = [j for j, x in enumerate(siatka) if a <= x <= k]
        M = max(dolne[j] for j in w)
        wymiarowanie.append({'miejsce': f'Przęsło {i + 1}', 'M': M, 'As': potrzebne(M, d['dol'], fck, fyd)})
    for i, x in enumerate(podpory[1:-1]):
        M = gorne[siatka.index(round(x, 9))]
        wymiarowanie.append({'miejsce': f'Podpora {"ABCDEFGH"[i + 1]}', 'M': M, 'As': potrzebne(M, d['gora'], fck, fyd)})
    def scinanie(k):
        kk = min(2, 1 + math.sqrt(200 / d[k]))
        ro = min(0.02, As[k] / (1000 * d[k]))
        return max(0.18 / 1.4 * kk * (100 * ro * fck) ** (1 / 3), 0.035 * kk**1.5 * math.sqrt(fck)) * d[k]
    klasa = 4 - 1 + (2 if p['lata'] == 100 else 0) - (1 if fck >= MOCNY[p['ekspozycja']] else 0)
    fi_max = max(p['dol'][0], p['gora'][0])
    return {
        'wymiarowanie': wymiarowanie, 'MRdDol': nosnosc([(As['dol'], d['dol']), (As['gora'], h - d['gora'])], fck, fyd), 'MRdGora': nosnosc([(As['gora'], d['gora']), (As['dol'], h - d['dol'])], fck, fyd),
        'VRdcDol': scinanie('dol'), 'AsMinDol': max(0.26 * fctm / 500, 0.0013) * 1000 * d['dol'], 'AsMinGora': max(0.26 * fctm / 500, 0.0013) * 1000 * d['gora'],
        'AsDol': As['dol'], 'AsGora': As['gora'],
        'rozstawMax': min(2 * h, 250), 'rozdzielczeMin': 0.2 * max(As.values()), 'rozdzielczeMaxRozstaw': min(3 * h, 400), 'otulina': max(fi_max, OTULINA[p['ekspozycja']][klasa - 1], 10) + 10,
    }


def zaokraglij(o):
    if isinstance(o, dict):
        return {k: zaokraglij(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [zaokraglij(v) for v in o]
    return float(f'{float(o):.10g}') if isinstance(o, (float, np.floating)) else o


def main():
    los = random.Random(ZIARNO)
    stropy = [losowy_strop(los, i) for i in range(100)]
    plyty = [losowa_plyta(los, i) for i in range(80)]
    wynik = {
        'ziarno': ZIARNO,
        'stropy': [{**s, 'wyniki': {droga: policz_strop(s, droga, los) for droga in ('reakcja', 'pasmo')}} for s in stropy],
        'plyty': [{**p, 'wyniki': policz_plyte(p)} for p in plyty],
    }
    WYNIK.write_text(json.dumps(zaokraglij(wynik), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(stropy)} stropów, {sum(len(s["zebra"]) for s in stropy)} żeber, {sum(len(s["podciagi"]) * len(s["slupy"]) for s in stropy)} słupów, {len(plyty)} płyt, {WYNIK.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
