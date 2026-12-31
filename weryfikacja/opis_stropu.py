import json
import random
from pathlib import Path

import strop

WYNIK = Path(__file__).parent / 'odniesienie' / 'opis-stropu.json'


def obliczeniowe(stale, zmienne):
    G = sum(stale)
    a = strop.GAMMA_G * G + sum(strop.GAMMA_Q * strop.PSI0[d] * q for d, q in zmienne)
    grupy = {strop.GRUPA[d] for d, _ in zmienne} or {None}
    b = max(strop.KSI * strop.GAMMA_G * G + sum(strop.GAMMA_Q * (1 if strop.GRUPA[d] == wiodaca else strop.PSI0[d]) * q for d, q in zmienne) for wiodaca in grupy)
    return {'6.10a': a, '6.10b': b}


def tabela(stale, zmienne):
    zmienne = [(d, q) for d, q in zmienne if q > 0]
    return {'stale': sum(stale), 'zmienne': sum(q for _, q in zmienne), **obliczeniowe(stale, zmienne)}


def tabele(s, droga):
    plyta, zebro, podciag, slup, stopa = s['plyta'], s['zebro'], s['podciag'], s['slup'], s['stopa']
    w = strop.policz_strop(s, droga, random.Random(0))
    max_kategorii = lambda styk, slowo: [(k.split(' ')[1], v) for k, v in styk.items() if k.startswith(slowo)]
    z_plyty = [(w['plyta'][k]['stale'], max_kategorii(w['plyta'][k], 'max')) for k in s['zebra']]
    na_podciag = [[(lista[m]['stale'], max_kategorii(lista[m], 'max')) for lista in w['zebra']] for m in s['podciagi']]
    ciezar_slupa = (slup['bok'] / 1000) ** 2 * slup['H'] * 25
    obok = stopa['B'] * stopa['L'] - (slup['bok'] / 1000) ** 2
    grunt = [stopa['B'] * stopa['L'] * stopa['h'] * 25, obok * (stopa['D'] - stopa['h']) * stopa['zasypka'], obok * stopa['posadzka']]
    slupy = [([q['stale'], ciezar_slupa], [(d, v[0]) for d, v in q['skrajne'].items()]) for q in w['slupy']]
    return {
        'plyta': tabela([plyta['g'], plyta['grubosc'] * 0.025], plyta['zmienne']),
        'zebra': [tabela([G, zebro['bw'] * (zebro['h'] - zebro['hf']) * 25e-6], Q + zebro['zmienne']) for G, Q in z_plyty],
        'podciagi': [{'sily': [tabela([G], Q) for G, Q in lista], 'wlasny': tabela([podciag['g'], podciag['b'] * podciag['h'] * 25e-6], [])} for lista in na_podciag],
        'slupy': [tabela(G, Q) for G, Q in slupy],
        'stopy': [tabela(G + grunt, Q) for G, Q in slupy],
    }


TRWALOSC = {'X0': [10, 10, 10, 10, 15, 20], 'XC1': [10, 10, 10, 15, 20, 25], 'XC2': [10, 15, 20, 25, 30, 35], 'XC3': [10, 15, 20, 25, 30, 35], 'XC4': [15, 20, 25, 30, 35, 40], 'XD1': [20, 25, 30, 35, 40, 45], 'XD2': [25, 30, 35, 40, 45, 50], 'XD3': [30, 35, 40, 45, 50, 55]}
OBNIZA_KLASE = {'X0': 30, 'XC1': 30, 'XC2': 35, 'XC3': 35, 'XC4': 40, 'XD1': 40, 'XD2': 40, 'XD3': 45}
BETON = {'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C35/45': 35, 'C40/50': 40, 'C45/55': 45}
TABLICA_5_8 = {30: (60, 10, 10), 60: (80, 20, 10), 90: (100, 30, 15), 120: (120, 40, 20), 180: (150, 55, 30), 240: (175, 65, 40)}
TABLICA_5_2A = {30: [(200, 32, 4), (300, 27, 4)], 60: [(250, 46, 4), (350, 40, 4)], 90: [(350, 53, 4), (450, 40, 8)], 120: [(350, 57, 8), (450, 51, 8)], 180: [(450, 70, 8)], 240: []}


def os_slupa(b, pretow, klasa):
    punkty = [(szer, a) for szer, a, najmniej in TABLICA_5_2A[klasa] if pretow >= najmniej]
    if not punkty or b < punkty[0][0]:
        return None
    if b >= punkty[-1][0]:
        return punkty[-1][1]
    (b0, a0), (b1, a1) = punkty
    return a0 + (a1 - a0) * (b - b0) / (b1 - b0)


def losowa_otulina(los, nr):
    d = {
        'id': f'O{nr:03d}', 'element': los.choice(['plyta', 'belka', 'slup']), 'ekspozycja': los.choice(list(TRWALOSC)), 'beton': los.choice(list(BETON)), 'lata': los.choice([50, 100]), 'kruszywo': los.choice([16, 32, 40]),
        'odchylka': los.choice([5, 10]), 'pret': los.choice([8, 10, 12, 16, 20, 25, 32]), 'strzemie': los.choice([6, 8, 10, 12]), 'klasa': los.choice(list(TABLICA_5_8)), 'przesel': los.randint(1, 5), 'bok': los.choice([200, 250, 300, 350, 400, 450, 500]), 'pretow': los.choice([4, 8]),
    }
    klasa = 4 + (2 if d['lata'] == 100 else 0) - (1 if BETON[d['beton']] >= OBNIZA_KLASE[d['ekspozycja']] else 0) - (1 if d['element'] == 'plyta' else 0)
    trwalosc = TRWALOSC[d['ekspozycja']][max(klasa, 1) - 1]
    dodatek = 5 if d['kruszywo'] > 32 else 0
    nominalna = lambda fi: max(fi + dodatek, trwalosc, 10) + d['odchylka']
    otulina = nominalna(d['pret']) if d['element'] == 'plyta' else max(nominalna(d['strzemie']), nominalna(d['pret']) - d['strzemie'])
    swobodna = d['przesel'] < 3 or d['klasa'] > 60
    os = TABLICA_5_8[d['klasa']][1 if swobodna else 2] if d['element'] == 'plyta' else os_slupa(d['bok'], d['pretow'], d['klasa']) if d['element'] == 'slup' else None
    return {**d, 'wynik': {'trwalosc': trwalosc, 'otulina': otulina, 'os': os}}


def losowa_plastyczna(los, nr):
    n, podstawa = los.randint(2, 7), los.choice([1.8, 2.1, 2.4, 2.7])
    przesla = [round(podstawa * los.uniform(0.88, 1.12), 3) for _ in range(n)]
    d = {
        'id': f'W{nr:03d}', 'przesla': przesla, 'szerokosci': [los.choice([200, 250, 300]) for _ in range(n + 1)], 'grubosc': los.choice([80, 100, 120, 150]), 'g': round(los.uniform(0.5, 3), 2),
        'zmienne': [[k, round(los.uniform(1, 9), 2)] for k in los.sample(['A', 'B', 'E', 'snieg'], los.choice([1, 1, 2]))], 'srednica': los.choice([8, 10, 12]), 'rozstaw': los.choice([90, 120, 150, 190]), 'punkty': [round(los.uniform(0.02, 0.98), 4) for _ in range(6)],
    }
    osie = [0.0]
    for l in przesla:
        osie.append(osie[-1] + l)
    lica = [(osie[i] + d['szerokosci'][i] / 2000, osie[i + 1] - d['szerokosci'][i + 1] / 2000) for i in range(n)]
    ln = [b - a for a, b in lica]
    g_k = d['g'] + d['grubosc'] * 0.025
    warianty = []
    for ksi, wiodaca in [(1.0, None), *((strop.KSI, strop.GRUPA[k]) for k, _ in d['zmienne'])]:
        q = sum(strop.GAMMA_Q * (1 if strop.GRUPA[k] == wiodaca else strop.PSI0[k]) * v for k, v in d['zmienne'])
        warianty.append((strop.GAMMA_G * ksi * g_k, q))
    g, q = max(warianty, key=lambda w: w[0] + w[1])
    pelne, zastepcze = g + q, g + q / 4
    podporowe = [0.0] + [pelne * max(ln[i], ln[i + 1]) ** 2 / (11 if i in (0, n - 2) else 16) for i in range(n - 1)] + [0.0]
    przeslowe = [pelne * l**2 / (11 if i in (0, n - 1) else 16) for i, l in enumerate(ln)]
    najmniejsze = [None if i in (0, n - 1) else zastepcze * ln[i] ** 2 / 8 - (podporowe[i] + podporowe[i + 1]) / 2 for i in range(n)]
    obwiednia = []
    for i, l in enumerate(ln):
        for u in d['punkty']:
            t = u * l
            zwis = podporowe[i] * (1 - u) + podporowe[i + 1] * u
            ze_statyki = pelne * t * (l - t) / 2 - zwis
            szczyt = l * (2 / 11) ** 0.5 if i == 0 else l - l * (2 / 11) ** 0.5 if i == n - 1 else l / 2
            gora = przeslowe[i] - pelne * (t - szczyt) ** 2 / 2
            assert gora >= ze_statyki - 1e-9, (d['id'], i, u, gora, ze_statyki)
            obwiednia.append([lica[i][0] + t, min(gora, zastepcze * t * (l - t) / 2 - zwis), gora])
    pole, d_uz = 3.141592653589793 * d['srednica'] ** 2 / 4 * 1000 / d['rozstaw'], d['grubosc'] - 20 - d['srednica'] / 2
    strefa = pole * (500 / 1.15) / (25 / 1.4 * 1000 * 0.8 * d_uz)
    stosunki = [max(podporowe[i + 1] / m, m / podporowe[i + 1]) for i in range(n - 1) for m in (przeslowe[i], przeslowe[i + 1])]
    return {**d, 'wynik': {'p': pelne, 'przesla': przeslowe, 'podpory': podporowe[1:-1], 'najmniejsze': najmniejsze, 'obwiednia': obwiednia, 'wolno': max(ln) / min(ln) <= 1.2 + 1e-9 and strefa <= 0.25 and max(stosunki) <= 2 + 1e-9}}


def main():
    los = random.Random(strop.ZIARNO)
    stropy = [strop.losowy_strop(los, i) for i in range(100)]
    wynik = {'stropy': {s['id']: {droga: tabele(s, droga) for droga in ('reakcja', 'pasmo')} for s in stropy}, 'otuliny': [losowa_otulina(los, i) for i in range(400)], 'plastyczne': [losowa_plastyczna(los, i) for i in range(200)]}
    WYNIK.write_text(json.dumps(strop.zaokraglij(wynik), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(stropy)} stropów obiema drogami, {len(wynik["otuliny"])} otulin, {WYNIK.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
