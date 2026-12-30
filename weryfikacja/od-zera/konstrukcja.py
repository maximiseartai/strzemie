"""Temat 1: skręcanie ze ścinaniem, zakotwienie na podporze skrajnej, zbrojenie minimalne, rozstawy."""
import glob
import json
import sys

import numpy as np

from belki import moj_przekroj
from norma import *
from porownaj_wspolne import Tabela
from statyka import Kombinacje
from zwykle import stale

W = Tabela()


def skrecanie_najmniejsze(c, s, st, fyd, fywd, V, T, M, MRd, dd, As, Asl):
    """Najmniejsze możliwe wytężenie po wszystkich cot θ z [1; 2]: krzyżulce (6.29), strzemiona obwodowe, pręty podłużne z (6.28) i zginania.

    V, T, M w N, Nmm. Zwraca (razem, krzyżulce przy tym kącie, strzemiona, pręty, cot)."""
    g = [y for y, *_ in s.prety]
    a_osi = max(min(y, s.h - y) for y in g)
    a_osi = min(min(g), s.h - max(g))
    r = Rura(s.bw, s.h, a_osi)
    z = 0.9 * dd
    asw, a1 = st['ramiona'] * pole(st['srednica']) / st['rozstaw'], pole(st['srednica']) / st['rozstaw']
    naj = None
    for cot in np.linspace(1, 2, 41):
        kr = T / r.trdmax(c, cot) + V / vrdmax(c, s.bw, z, cot)
        strz = V / vrds(asw, z, fywd, cot) + T / r.trds(a1, fywd, cot)
        ukl = (naj is None) or max(kr, strz) < naj[0]
        if ukl:
            naj = (max(kr, strz), kr, strz, cot)
    return naj, r


for plik in sorted(glob.glob('../../.tmp/od-zera/z?.json')):
    we = {b['id']: b for b in json.load(open(plik))}
    for w in json.load(open(plik.replace('.json', '.wy.json'))):
        b = we[w['id']]
        p = b['projekt']
        c, fyd, fywd = stale(p)
        fyk, fywk = fyd * 1.15, fywd * 1.15
        s = moj_przekroj(p)
        o = s.odwrocony()
        spr = {q['id']: q for q in w['sprawdzenia']}
        K = Kombinacje(p, w['x'], osobno=True)
        x = np.array(w['x'])
        L = p['belka']['dlugosc']
        fs = max((q['srednica'] for q in p['zbrojenie']['strzemiona']), default=0)
        opis = b['uklad']

        # --- rozstawy i stopień strzemion ---
        if p['zbrojenie']['strzemiona']:
            rho = min(q['ramiona'] * pole(q['srednica']) / (q['rozstaw'] * s.bw) for q in p['zbrojenie']['strzemiona'])
            W.wpisz('ρw', w['id'], spr['stopienStrzemion']['wartosc'], rho * 100)
            W.wpisz('ρw,min (9.5N)', w['id'], spr['stopienStrzemion']['granica'], 8 * sqrt(c.fck) / fywk)
            d1, d2 = d_uzyteczne(s)[1], d_uzyteczne(o)[1]
            e = spr['rozstawStrzemion']
            W.wpisz('sl,max (9.6N)', w['id'], e['granica'], 0.75 * min(d1, d2), opis=f"{e['wartosc']} d {d1:.0f}/{d2:.0f} T={max(w['sgn']['Tmax']):.1f} {e['opis']}")
        # --- odstęp prętów w świetle 8.2(2) ---
        naj = []
        for q in p['zbrojenie']['prety']:
            n, fi = q['liczba'], q['srednica']
            if n > 1:
                naj.append(((s.bw - 2 * (p['zbrojenie']['otulina'] + fs) - n * fi) / (n - 1), max(fi, p['materialy']['kruszywo'] + 5, 20)))
        a, amin = min(naj, key=lambda q: q[0] / q[1])
        W.wpisz('odstęp w świetle', w['id'], spr['odstepPretow']['wartosc'], a, opis=f'{amin}')
        W.wpisz('odstęp, granica', w['id'], spr['odstepPretow']['granica'], amin)

        # --- As,min (9.1N) ---
        e = spr['zbrojenieMinimalne']
        moje = []
        for q, M in ((s, K.obwiednia('M', 1)), (o, -K.obwiednia('M', -1))):
            if max(M) <= 1e-6:
                continue
            As, d = d_uzyteczne(q)
            bt = s.bw if q.pasy[0][2] == s.bw else None
            if bt is None:                                                   # półka rozciągana: średnia szerokość strefy rozciąganej
                f = faza1(q, 1)
                yt = q.h - f.x
                bt = sum(bb * max(0, min(y1, yt) - y0) for y0, y1, bb in q.pasy) / yt
            amin = max(0.26 * c.fctm / fyk, 0.0013) * bt * d
            moje.append((As / amin, As, amin))
        mm = min(moje)
        W.wpisz('As/As,min (9.1N)', w['id'], e['wartosc'] / e['granica'], mm[0], opis=f"{e['wartosc']:.2f}/{e['granica']:.2f} moje {mm[1]/100:.2f}/{mm[2]/100:.2f} {opis} {p['przekroj']['ksztalt']} {p['przekroj'].get('polka')} {e['x']}")

        # --- zakotwienie dołu na skrajnej podporze przegubowej (9.3), 8.4 ---
        e = spr['zakotwienieNaPodporze']
        if p['zbrojenie']['strzemiona'] and not any(q['mimosrod'] for q in p['obciazenia']) and e['status'] != 'nieDotyczy' and e['x'] is not None:
            pod = next(q for q in K.podpory if q['x'] == e['x'])
            i = 0 if e['x'] == 0 else len(x) - 1
            V = max(K.obwiednia('V', 1)[i], -K.obwiednia('V', -1)[i]) * 1e3
            As, d = d_uzyteczne(s)
            st = p['zbrojenie']['strzemiona'][0]
            asw = st['ramiona'] * pole(st['srednica']) / st['rozstaw']
            cot = cot_najlepszy(c, s.bw, asw, fywd)
            F = V * cot / 2                                                  # (9.3) z al = z·cot θ/2
            q = p['zbrojenie']['prety'][0]
            cs = p['zbrojenie']['otulina'] + fs
            odst = (s.bw - 2 * cs - q['liczba'] * q['srednica']) / max(q['liczba'] - 1, 1)
            l = lbd(c, q['srednica'], F / As, min(odst / 2, cs))
            W.wpisz('lbd na podporze', w['id'], e['wartosc'], l, opis=f"σ={F/As:.0f} cot {cot:.2f} dost. {e['granica']} {opis} {[k['wynik'] for k in w['slady']['zakotwienieNaPodporze']][:2]}")
            W.wpisz('miejsce na zakotwienie', w['id'], e['granica'], pod['szerokosc'] - p['zbrojenie']['otulina'])

        # --- skręcanie ze ścinaniem ---
        Tm = np.maximum(np.abs(K.obwiednia('T', 1)), np.abs(K.obwiednia('T', -1)))
        if max(Tm) > 0.01 and p['zbrojenie']['strzemiona']:
            Vm = np.maximum(np.abs(K.obwiednia('V', 1)), np.abs(K.obwiednia('V', -1)))
            ut, uk = [], []
            for i, xx in enumerate(x):
                st = next(q for q in p['zbrojenie']['strzemiona'] if q['odX'] - 1e-9 <= xx <= q['doX'] + 1e-9)
                granica = any(abs(xx - g) < 1e-6 for q in p['zbrojenie']['strzemiona'] for g in (q['odX'], q['doX']))
                if granica or any(abs(xx - q['x']) < q['szerokosc'] / 2000 + 1.0 for q in K.podpory):
                    ut.append(0)
                    continue
                dol = w['sgn']['Mmax'][i] > -w['sgn']['Mmin'][i]
                As, d = d_uzyteczne(s if dol else o)
                n, r = skrecanie_najmniejsze(c, s, st, fyd, fywd, Vm[i] * 1e3, Tm[i] * 1e6, 0, 1, d, As, 0)
                bez = Tm[i] * 1e6 / r.trdc(c) + Vm[i] * 1e3 / vrdc(c, s.bw, d, As)
                ut.append(min(n[0], max(bez, n[1])) if bez <= 1 else n[0])   # (6.31): wystarcza zbrojenie minimalne
            i = int(np.argmax(ut))
            wy = {k: np.array([q or 0 for q in v]) for k, v in w['wytezenia'].items()}
            sil = np.maximum.reduce([wy['scinanie'], wy['skrecanie'], wy['scinanieISkrecanie']])
            maska = np.array(ut) > 0.05
            r = np.where(maska & ~((sil > 1) & (np.array(ut) > 1)), sil / np.maximum(ut, 1e-9), 9)     # oba przekroczone = ten sam werdykt
            j = int(np.argmin(r))
            if r[j] == 9:
                continue
            W.wpisz('V+T najgorsza stacja', w['id'], sil[i], ut[i], opis=f"x={x[i]:.2f} {opis} {p['przekroj']['ksztalt']} T={Tm[i]:.1f} V={Vm[i]:.0f}")
            W.wpisz('V+T najmniejszy stosunek', w['id'], sil[j], ut[j], opis=f"x={x[j]:.2f} {opis} {p['przekroj']['ksztalt']} T={Tm[j]:.1f} V={Vm[j]:.0f}")
W.pisz(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
