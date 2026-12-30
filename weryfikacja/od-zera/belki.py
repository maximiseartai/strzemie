"""Losowe zwykłe belki jako projekty JSON oraz ich przekrój w moim zapisie."""
from __future__ import annotations

import json
import random
from pathlib import Path

from norma import Przekroj, pole

KLASY = {'C12/15': 12, 'C16/20': 16, 'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C35/45': 35, 'C40/50': 40, 'C45/55': 45,
         'C50/60': 50, 'C55/67': 55, 'C60/75': 60, 'C70/85': 70, 'C80/95': 80, 'C90/105': 90}
WZOR = json.loads((Path(__file__).parent / 'wzor.json').read_text())             # belka domyślna programu, tylko jako kształt danych


def podpora(i, x, rodzaj='przegubowa', szer=250, **k):
    return {'id': i, 'x': x, 'rodzaj': rodzaj, 'blokujeSkrecanie': True, 'szerokosc': szer, 'osiadanie': 0, **k}


def projekt(L, podpory, przekroj, prety, strzemiona, obciazenia, beton='C30/37', stal='B500SP', ciezar=True, otulina=25, **k):
    p = json.loads(json.dumps(WZOR))
    p['belka'] = {'dlugosc': L, 'podpory': podpory, **k.pop('belka', {})}
    p['przekroj'] = przekroj
    p['materialy'].update(beton=beton, stalPodluzna=stal, stalStrzemion=k.pop('stalStrzemion', stal), **k.pop('materialy', {}))
    p['zbrojenie'].update(otulina=otulina, prety=prety, strzemiona=strzemiona, **k.pop('zbrojenie', {}))
    p['ciezarWlasny'] = ciezar
    p['obciazenia'] = obciazenia
    for g in ('parametry', 'srodowisko'):
        p[g].update(k.pop(g, {}))
    p.update(k)
    return p


def prety(i, pol, liczba, fi, L, warstwa=1, od=0, do=None, **k):
    return {'id': i, 'polozenie': pol, 'warstwa': warstwa, 'liczba': liczba, 'srednica': fi, 'odX': od, 'doX': do or L, **k}


def strzemie(i, od, do, fi, s, ramiona=2):
    return {'id': i, 'odX': od, 'doX': do, 'srednica': fi, 'ramiona': ramiona, 'rozstaw': s}


def liniowe(i, q, L, dz='G', x1=0, x2=None, e=0, q2=None, **k):
    return {'id': i, 'nazwa': i, 'dzialanie': dz, 'rodzaj': 'liniowe', 'x1': x1, 'x2': x2 or L, 'q1': q, 'q2': q if q2 is None else q2, 'mimosrod': e, **k}


def sila(i, P, x, dz='G', e=0, **k):
    return {'id': i, 'nazwa': i, 'dzialanie': dz, 'rodzaj': 'sila', 'x': x, 'P': P, 'mimosrod': e, **k}


def moj_przekroj(p, krok=2.0, fs=None) -> Przekroj:
    """Pasy i osie prętów z projektu. Warstwa 2 leży nad pierwszą w odstępie 8.2(2), (3)."""
    g = p['przekroj']
    if g['ksztalt'] == 'prostokat':
        pasy, bw = [(0, g['h'], g['b'])], g['b']
    else:
        bw, h, bf, hf = g['bw'], g['h'], g['bf'], g['hf']
        pasy = [(0, h - hf, bw), (h - hf, h, bf)] if g['polka'] == 'gora' else [(0, hf, bf), (hf, h, bw)]
    z = p['zbrojenie']
    fs = fs if fs is not None else max((s['srednica'] for s in z['strzemiona']), default=0)
    pr = []
    for strona in ('dol', 'gora'):
        y = z['otulina'] + fs
        gr = sorted((q for q in z['prety'] if q['polozenie'] == strona), key=lambda q: q['warstwa'])
        for w in sorted({q['warstwa'] for q in gr}):
            tu = [q for q in gr if q['warstwa'] == w]
            fmax = max(q['srednica'] for q in tu)
            if w > 1:
                y += max(fmax, fpop, p['materialy']['kruszywo'] + 5, 20)
            for q in tu:
                n, fi = q['liczba'], q['srednica']
                zk = bw / 2 - z['otulina'] - fs - fi / 2
                yy = y + fi / 2
                for i in range(n):
                    pr.append((yy if strona == 'dol' else g['h'] - yy, -zk + 2 * zk * i / (n - 1) if n > 1 else 0.0, pole(fi), fi))
            y += fmax
            fpop = fmax
    return Przekroj(pasy, pr, bw, g['h'], krok)


def losowa(r: random.Random, nr: int):
    """Zwykła belka: prostokąt albo teownik, 1 do 4 przęseł, wspornik, obciążenia ciągłe i siły."""
    uklad = r.choice(['swobodna', 'swobodna', 'swobodna', 'wspornik', 'zWspornikiem', 'ciagla', 'ciagla', 'utwierdzona'])
    if uklad == 'ciagla':
        prz = [round(r.uniform(3.5, 8), 1) for _ in range(r.randint(2, 4))]
    elif uklad == 'wspornik':
        prz = [round(r.uniform(1.5, 3.5), 1)]
    else:
        prz = [round(r.uniform(3.5, 9), 1)]
    gr = [0.0]
    for a in prz:
        gr.append(round(gr[-1] + a, 3))
    if uklad == 'wspornik':
        L, pod = gr[-1], [podpora('A', 0, 'utwierdzenie')]
    elif uklad == 'utwierdzona':
        L, pod = gr[-1], [podpora('A', 0, 'utwierdzenie'), podpora('B', gr[-1], r.choice(['utwierdzenie', 'przegubowa']))]
    else:
        L, pod = gr[-1], [podpora(chr(65 + i), a, szer=r.choice([200, 250, 300, 400])) for i, a in enumerate(gr)]
        if uklad == 'zWspornikiem':
            L = round(L + r.uniform(0.8, 2.0), 1)
    lmax = max(prz) if uklad != 'wspornik' else prz[0] * 2
    h = round(lmax * 1000 / r.uniform(8, 15) / 50) * 50
    h = max(h, 250)
    b = max(200, round(h * r.uniform(0.4, 0.8) / 50) * 50)
    if r.random() < 0.35:
        hf = r.choice([80, 100, 120, 150])
        ks = {'ksztalt': 'teowy', 'bw': b, 'h': h, 'bf': b + r.choice([200, 400, 800]), 'hf': min(hf, h - 100), 'polka': r.choice(['gora', 'gora', 'dol'])}
    else:
        ks = {'ksztalt': 'prostokat', 'b': b, 'h': h}
    fi1, fi2 = r.choice([12, 16, 20, 25, 28]), r.choice([12, 16, 20, 25])
    nmax = max(2, int((b - 80) / 50))
    pr = [prety('d1', 'dol', r.randint(2, nmax), fi1, L), prety('g1', 'gora', r.randint(2, nmax), fi2, L)]
    if r.random() < 0.3 and h >= 400:
        pr.append(prety('d2', 'dol', r.randint(2, nmax), fi1, L, 2))
    fs = r.choice([6, 8, 8, 10])
    s1, s2 = r.choice([75, 100, 125, 150, 200]), r.choice([100, 150, 200, 250, 300])
    str_ = [strzemie('s1', 0, round(L / 4, 3), fs, s1), strzemie('s2', round(L / 4, 3), round(3 * L / 4, 3), fs, s2), strzemie('s3', round(3 * L / 4, 3), L, fs, s1)]
    if r.random() < 0.12:
        str_ = []
    ob = [liniowe('g', round(r.uniform(3, 30), 1), L)]
    skrec = r.random() < 0.3
    e = r.choice([50, 100, 200]) if skrec else 0
    kat = r.choice(['A', 'B', 'C', 'D', 'E', 'F', 'H', 'snieg'])
    ob.append(liniowe('q', round(r.uniform(3, 30), 1), L, kat, e=e))
    if r.random() < 0.5:
        a, c = sorted((round(r.uniform(0, L), 2), round(r.uniform(0, L), 2)))
        if c - a > 0.3:
            ob.append(liniowe('q2', round(r.uniform(0, 20), 1), L, r.choice([kat, 'wiatr', 'E', 'G']), a, c, q2=round(r.uniform(0, 30), 1)))
    for i in range(r.choice([0, 1, 1, 2])):
        ob.append(sila(f'P{i}', round(r.uniform(10, 120), 0), round(r.uniform(0.2, L - 0.1), 2), r.choice(['G', kat, 'B'])))
    return {'id': f'z{nr}', 'uklad': uklad,
            'projekt': projekt(L, pod, ks, pr, str_, ob, r.choice(list(KLASY)[2:] if r.random() < 0.3 else ['C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50']),
                               r.choice(['B500SP', 'B500SP', 'B500A', 'B500B', '34GS']), otulina=r.choice([20, 25, 30, 35]))}
