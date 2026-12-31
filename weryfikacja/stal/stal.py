import json
import re
from concurrent.futures import ProcessPoolExecutor
from math import pi, sqrt
from pathlib import Path

import numpy as np
from scipy.linalg import eigh, null_space
from sectionproperties.analysis import Section
from sectionproperties.pre.library import i_section

TU = Path(__file__).parent
DANE = TU.parent.parent / 'pakiety/silnik/src/przekroj/profile-dane.ts'
E, G = 210_000.0, 81_000.0
FY = {'S235': 235, 'S275': 275, 'S355': 355, 'S420': 420, 'S460': 460}
FALE = 120
BELEK = 240
ZIARNO = 20261231


def profile():
    tekst = DANE.read_text()
    for seria in ('IPE', 'HEA', 'HEB'):
        for wiersz in re.search(rf'\n  {seria}: `(.*?)`', tekst, re.S).group(1).strip().split('\n'):
            rozmiar, *wymiary = wiersz.split()
            yield f'{seria} {rozmiar}', tuple(map(float, wymiary))


def z_programu(para):
    nazwa, (h, b, tw, tf, r) = para
    s = Section(i_section(d=h, b=b, t_f=tf, t_w=tw, r=r, n_r=16).create_mesh(mesh_sizes=[(tw / 2.5) ** 2]))
    s.calculate_geometric_properties()
    s.calculate_warping_properties()
    s.calculate_plastic_properties()
    Iy, Iz, _ = s.get_ic()
    return {'nazwa': nazwa, 'A': s.get_area(), 'Iy': Iy, 'Iz': Iz, 'It': s.get_j(), 'Iw': s.get_gamma(), 'WelY': Iy / (h / 2), 'WplY': s.get_s()[0]}


def z_wzorow(h, b, tw, tf, r):
    pole_naroza, srodek_naroza = (4 - pi) * r**2 / 4, r * (10 - 3 * pi) / (12 - 3 * pi)
    cwiartka, srodek_cwiartki = pi * r**2 / 4, 4 * r / (3 * pi)
    wzgledem_brzegu = r**4 * (1 / 3 - pi / 16) + cwiartka * (srodek_cwiartki**2 - (r - srodek_cwiartki) ** 2)
    wlasny_naroza = wzgledem_brzegu - pole_naroza * srodek_naroza**2
    hw = h - 2 * tf
    A = 2 * b * tf + hw * tw + 4 * pole_naroza
    Iy = (b * h**3 - (b - tw) * hw**3) / 12 + 4 * (wlasny_naroza + pole_naroza * (hw / 2 - srodek_naroza) ** 2)
    Iz = (2 * tf * b**3 + hw * tw**3) / 12 + 4 * (wlasny_naroza + pole_naroza * (tw / 2 + srodek_naroza) ** 2)
    Wpl = b * tf * (h - tf) + tw * hw**2 / 4 + 4 * pole_naroza * (hw / 2 - srodek_naroza)
    D = ((r + tw / 2) ** 2 + (r + tf) ** 2 - r**2) / (2 * r + tf)
    It = 2 / 3 * (b - 0.63 * tf) * tf**3 + hw * tw**3 / 3 + 2 * tw / tf * (0.145 + 0.1 * r / tf) * D**4
    return {'A': A, 'Iy': Iy, 'Iz': Iz, 'Wel': 2 * Iy / h, 'Wpl': Wpl, 'It': It, 'Iw': tf * b**3 / 24 * (h - tf) ** 2}


def klasa(ct, granice, eps):
    return next((nr for nr, g in enumerate(granice, 1) if ct <= g * eps), 4)


def moment_krytyczny(p, L, q, h, zg, trzyma):
    x = np.linspace(0, L, 6001)
    w = np.full(x.size, L / (x.size - 1))
    w[1:-1:2] *= 4 / 3
    w[2:-1:2] *= 2 / 3
    w[[0, -1]] /= 3
    k = np.arange(1, FALE + 1) * pi / L
    S = np.sin(np.outer(x, k))
    S2 = -S * k**2
    M = q * x * (L - x) / 2
    Z = np.zeros((FALE, FALE))
    K = np.block([[np.diag(E * p['Iz'] * k**4 * L / 2), Z], [Z, np.diag((E * p['Iw'] * k**4 + G * p['It'] * k**2) * L / 2)]])
    C = (S2 * (w * M)[:, None]).T @ S
    Kg = np.block([[Z, C], [C.T, -q * zg * (S * w[:, None]).T @ S]])
    if trzyma == 'plyta':
        T = np.vstack([-h / 2 * np.eye(FALE), np.eye(FALE)])
    elif trzyma:
        s = np.sin(np.outer(trzyma, k))
        T = null_space(np.hstack([s, h / 2 * s]) * np.r_[np.full(FALE, 1.0), np.full(FALE, 2 / h)]) * np.r_[np.full(FALE, 1.0), np.full(FALE, 2 / h)][:, None]
    else:
        T = np.eye(2 * FALE)
    odwrotnosc = eigh(-(T.T @ Kg @ T), T.T @ K @ T, eigvals_only=True)[-1]
    return q * L**2 / 8 / odwrotnosc if odwrotnosc > 1e-12 else None


def cm_lt(q, L, a, b):
    m = lambda x: q * x * (L - x) / 2
    konce, srodek = sorted((m(a), m(b)), reverse=True), m((a + b) / 2)
    return max(0.4, 0.2 + 0.8 * srodek / konce[0]) if konce[0] >= srodek and konce[0] > 0 else 0.95 + 0.05 * konce[0] / srodek


def belka(d):
    h, b, tw, tf, r = d['wymiary']
    p, fy, L = z_wzorow(*d['wymiary']), FY[d['gatunek']], 1000 * d['L']
    eps = sqrt(235 / fy)
    kl = max(klasa((b - tw - 2 * r) / 2 / tf, (9, 10, 14), eps), klasa((h - 2 * tf - 2 * r) / tw, (72, 83, 124), eps))
    if kl == 4:
        return {'klasa': 4}
    gk, qk = p['A'] * 78.5e-6 + d['stale'] * d['rozstaw'], d['zmienne'] * d['rozstaw']
    q = max(1.35 * gk + 1.5 * 0.7 * qk, 0.85 * 1.35 * gk + 1.5 * qk)
    W = p['Wpl'] if kl < 3 else p['Wel']
    MEd, VEd, Mc = q * L**2 / 8, q * L / 2, W * fy
    Av = max(p['A'] - 2 * b * tf + (tw + 2 * r) * tf, 1.2 * (h - 2 * tf) * tw)
    Vpl = Av * fy / sqrt(3)
    wynik = {'klasa': kl, 'qEd': q, 'MEd': MEd / 1e6, 'VEd': VEd / 1e3, 'McRd': Mc / 1e6, 'VplRd': Vpl / 1e3, 'w': 5 / 384 * (gk + qk) * L**4 / (E * p['Iy'])}
    if VEd > Vpl / 2:
        x = np.linspace(0, L / 2 - Vpl / (2 * q), 20001)
        V, M = q * (L / 2 - x), q * x * (L - x) / 2
        rho = np.minimum(1, (2 * V / Vpl - 1) ** 2)
        wykorzystanie = M / np.minimum(Mc, (p['Wpl'] - rho * ((h - 2 * tf) * tw) ** 2 / (4 * tw)) * fy)
        wynik['zeScinaniem'] = float(np.max(wykorzystanie))
    trzyma = d['trzyma'] if d['trzyma'] == 'plyta' else [1000 * s for s in d['trzyma']]
    Mcr = moment_krytyczny(p, L, q, h, h / 2 if d['naPasie'] else 0, trzyma)
    if Mcr is None or Mcr > 25 * Mc:
        return {**wynik, 'Mcr': None, 'MbRd': Mc / 1e6}
    lam = sqrt(Mc / Mcr)
    if d['metoda'] == 'ogolna':
        a, l0, beta, f = (0.21 if h / b <= 2 else 0.34), 0.2, 1.0, 1.0
    else:
        a, l0, beta = (0.34 if h / b <= 2 else 0.49), 0.4, 0.75
        granice = [0, *trzyma, L] if trzyma != 'plyta' else [0, L]
        kc = sqrt(max(cm_lt(q, L, s, t) for s, t in zip(granice, granice[1:]) if s <= L / 2 <= t))
        f = min(1, 1 - 0.5 * (1 - kc) * (1 - 2 * (lam - 0.8) ** 2))
    fi = 0.5 * (1 + a * (lam - l0) + beta * lam**2)
    chi = 1.0 if lam <= l0 else min(1, 1 / lam**2 if beta < 1 else 1, 1 / (fi + sqrt(fi**2 - beta * lam**2)))
    return {**wynik, 'Mcr': Mcr / 1e6, 'lambda': lam, 'chi': min(1, chi / f), 'MbRd': min(1, chi / f) * Mc / 1e6}


def wylosuj():
    los, lista = np.random.default_rng(ZIARNO), list(profile())
    for nr in range(BELEK):
        nazwa, wymiary = lista[los.integers(len(lista))]
        L = round(float(los.uniform(12, 36) * wymiary[0] / 1000), 2)
        ile = int(los.integers(0, 6))
        trzyma = 'plyta' if ile == 5 else sorted(round(float(s) * L, 3) for s in los.uniform(0.08, 0.92, ile))
        yield {
            'id': f'B{nr:03}', 'profil': nazwa, 'wymiary': wymiary, 'gatunek': str(los.choice(list(FY))), 'L': L, 'rozstaw': round(float(los.uniform(1.2, 8)), 2),
            'stale': round(float(los.uniform(0.5, 9)), 2), 'zmienne': round(float(los.uniform(0, 12)), 2), 'trzyma': trzyma, 'naPasie': bool(los.integers(2)), 'metoda': str(los.choice(['walcowane', 'ogolna'])),
        }


def z_wynikiem(d):
    return {**{k: v for k, v in d.items() if k != 'wymiary'}, 'wynik': belka(d)}


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pula:
        przekroje = list(pula.map(z_programu, profile()))
        belki = list(pula.map(z_wynikiem, wylosuj()))
    (TU / 'stal.json').write_text(json.dumps({'przekroje': przekroje, 'belki': belki}, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(przekroje)} przekrojów, {len(belki)} belek')
