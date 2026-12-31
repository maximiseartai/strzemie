import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from sectionproperties.analysis import Section
from sectionproperties.pre.library import i_section

CCX = os.environ.get('CCX', 'ccx')
E, NU = 210_000.0, 0.3
WZDLUZ, SRODNIK, POLOWA_PASA = 48, 6, 3
W_POPRZEK_SZTYWNIEJ = 50

PROFILE = {
    'IPE 300': (300, 150, 7.1, 10.7), 'IPE 330': (330, 160, 7.5, 11.5), 'IPE 400': (400, 180, 8.6, 13.5), 'IPE 600': (600, 220, 12, 19),
    'HEA 300': (290, 300, 8.5, 14), 'HEB 220': (220, 220, 9.5, 16),
}

PRZYPADKI = [
    ('IPE 330', 5.7, 'gora', []), ('IPE 330', 5.7, 'os', []), ('IPE 330', 5.7, 'dol', []), ('IPE 300', 6.0, 'gora', []), ('IPE 300', 6.0, 'gora', [0.5]),
    ('IPE 400', 6.0, 'gora', [0.5]), ('IPE 400', 9.0, 'gora', [1 / 3, 2 / 3]), ('IPE 400', 9.0, 'gora', [0.25]), ('IPE 600', 9.0, 'gora', []), ('IPE 600', 12.0, 'gora', [0.25, 0.5, 0.75]),
    ('HEA 300', 9.0, 'gora', []), ('HEB 220', 6.0, 'gora', []), ('HEB 220', 8.0, 'os', [0.5]),
]


def siatka(nazwa, L):
    h, b, tw, tf = PROFILE[nazwa]
    y = np.r_[np.linspace(-b / 2, -tw / 2, POLOWA_PASA + 1), np.linspace(tw / 2, b / 2, POLOWA_PASA + 1)]
    z = np.r_[-h / 2, np.linspace(-h / 2 + tf, h / 2 - tf, SRODNIK + 1), h / 2]
    x = np.linspace(0, L, WZDLUZ + 1)
    wezly, elementy = {}, []

    def wezel(i, j, k):
        if (i, j, k) not in wezly:
            wsp = [t[n // 2] if n % 2 == 0 else (t[n // 2] + t[n // 2 + 1]) / 2 for t, n in ((x, i), (y, j), (z, k))]
            wezly[i, j, k] = (len(wezly) + 1, wsp)
        return wezly[i, j, k][0]

    narozne = [(0, 0, 0), (2, 0, 0), (2, 2, 0), (0, 2, 0), (0, 0, 2), (2, 0, 2), (2, 2, 2), (0, 2, 2)]
    srodkowe = [(1, 0, 0), (2, 1, 0), (1, 2, 0), (0, 1, 0), (1, 0, 2), (2, 1, 2), (1, 2, 2), (0, 1, 2), (0, 0, 1), (2, 0, 1), (2, 2, 1), (0, 2, 1)]
    for e in range(WZDLUZ):
        for j in range(len(y) - 1):
            for k in range(len(z) - 1):
                if k in (0, len(z) - 2) or j == POLOWA_PASA:
                    elementy.append([wezel(2 * e + a, 2 * j + b_, 2 * k + c) for a, b_, c in narozne + srodkowe])
    return wezly, elementy, (y, z)


def material(sztywny_kontur):
    if not sztywny_kontur:
        return ['*ELASTIC', f'{E}, {NU}']
    G = E / (2 * (1 + NU))
    w_poprzek = W_POPRZEK_SZTYWNIEJ * E
    return ['*ELASTIC, TYPE=ENGINEERING CONSTANTS', f'{E}, {w_poprzek}, {w_poprzek}, 0., 0., 0., {G:.9g}, {G:.9g},', f'{G:.9g}']


def zadanie(nazwa, L, gdzie, stezenia, sztywny_kontur):
    wezly, elementy, (y, z) = siatka(nazwa, L)
    lewy, prawy, dol, gora = 2 * POLOWA_PASA, 2 * POLOWA_PASA + 2, 0, 2 * (len(z) - 1)
    podpory, sily = [], {}
    for (i, j, k), (nr, _) in wezly.items():
        if i in (0, 2 * WZDLUZ) and lewy <= j <= prawy:
            podpory.append(f'{nr}, 2, 3, 0.')
        if i == 0 and j == lewy + 1 and k == gora // 2 + gora // 2 % 2:
            podpory.append(f'{nr}, 1, 1, 0.')
        if k == gora and j in (lewy, prawy) and any(i == round(2 * WZDLUZ * s) for s in stezenia):
            podpory.append(f'{nr}, 2, 2, 0.')
    poziom = {'gora': gora, 'os': gora // 2, 'dol': dol}[gdzie]
    for e in range(WZDLUZ):
        for a, udzial in ((0, 1 / 6), (1, 4 / 6), (2, 1 / 6)):
            for j in (lewy, prawy):
                nr = wezly[2 * e + a, j, poziom][0]
                sily[nr] = sily.get(nr, 0) - L / WZDLUZ * udzial / 2
    linie = ['*NODE, NSET=WSZYSTKIE'] + [f'{nr}, {p[0]:.9g}, {p[1]:.9g}, {p[2]:.9g}' for nr, p in wezly.values()]
    linie += ['*ELEMENT, TYPE=C3D20R, ELSET=BELKA']
    for nr, w in enumerate(elementy, 1):
        linie += [f"{nr}, {', '.join(map(str, w[:10]))},", ', '.join(map(str, w[10:]))]
    linie += ['*MATERIAL, NAME=STAL', *material(sztywny_kontur), '*SOLID SECTION, ELSET=BELKA, MATERIAL=STAL', '*BOUNDARY', *podpory]
    linie += ['*STEP', '*BUCKLE', '4, 0.001', '*CLOAD'] + [f'{nr}, 3, {s:.9g}' for nr, s in sily.items()] + ['*NODE PRINT, NSET=WSZYSTKIE, FREQUENCY=0', 'U', '*END STEP']
    return '\n'.join(linie) + '\n'


def cechy(nazwa):
    h, b, tw, tf = PROFILE[nazwa]
    przekroj = Section(i_section(d=h, b=b, t_f=tf, t_w=tw, r=0, n_r=1).create_mesh(mesh_sizes=[(tw / 2) ** 2]))
    przekroj.calculate_geometric_properties()
    przekroj.calculate_warping_properties()
    return {'h': h, 'Iz': przekroj.get_ic()[1], 'It': przekroj.get_j(), 'Iw': przekroj.get_gamma(), 'G': E / (2 * (1 + NU))}


def najmniejszy_mnoznik(nazwa, L, gdzie, stezenia, sztywny_kontur):
    with tempfile.TemporaryDirectory() as katalog:
        Path(katalog, 'belka.inp').write_text(zadanie(nazwa, L, gdzie, stezenia, sztywny_kontur))
        przebieg = subprocess.run([CCX, 'belka'], cwd=katalog, capture_output=True, text=True, env={**os.environ, 'OMP_NUM_THREADS': '1'})
        wydruk = Path(katalog, 'belka.dat')
        mnozniki = [float(m) for m in re.findall(r'^\s+\d+\s+(-?[\d.]+E[+-]\d+)\s*$', wydruk.read_text(), re.M)] if wydruk.exists() else []
    if not mnozniki:
        raise RuntimeError(przebieg.stdout[-2000:])
    return min(m for m in mnozniki if m > 0)


def policz(przypadek):
    nazwa, L_m, gdzie, stezenia = przypadek
    L = 1000 * L_m
    stal, sztywny = (najmniejszy_mnoznik(nazwa, L, gdzie, stezenia, kontur) * L**2 / 8 / 1e6 for kontur in (False, True))
    return {'nazwa': nazwa, 'L': L_m, 'obciazenie': gdzie, 'stezenia': [s * L_m for s in stezenia], 'cechy': cechy(nazwa), 'Mcr': stal, 'McrSztywnyKontur': sztywny}


if __name__ == '__main__':
    wyniki = []
    with ThreadPoolExecutor(4) as pula:
        for w in pula.map(policz, PRZYPADKI[: int(sys.argv[1])] if len(sys.argv) > 1 else PRZYPADKI):
            print(f"{w['nazwa']:8} {w['L']:5.1f} m {w['obciazenie']:5} {len(w['stezenia'])} stężeń   Mcr {w['Mcr']:8.1f} kNm, ze sztywnym konturem {w['McrSztywnyKontur']:8.1f}", file=sys.stderr, flush=True)
            wyniki.append(w)
    if len(sys.argv) == 1:
        Path(__file__).with_name('bryly.json').write_text(json.dumps({'program': 'CalculiX 2.24, bryły C3D20R', 'belki': wyniki}, ensure_ascii=False, indent=1) + '\n')
