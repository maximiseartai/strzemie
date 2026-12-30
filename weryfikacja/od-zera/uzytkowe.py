"""Temat 1: rysy, naprężenia i ugięcia. Ugięcie w belkach statycznie wyznaczalnych z podwójnego całkowania krzywizny."""
import glob
import json
import sys

import numpy as np

from belki import moj_przekroj
from norma import *
from porownaj_wspolne import Tabela
from statyka import Kombinacje
from zwykle import stale


def reologia(p, s, c):
    h0 = 2 * s.A / s.obwod                                                   # B.1, obwód wysychający = cały obrys
    r = p['srodowisko']
    return pelzanie(c, h0, r['wilgotnosc'], r['wiekObciazenia']), skurcz(c, h0, r['wilgotnosc'])


def najwieksza_rysa(p, Mq, Mch, x):
    """wk z momentu prawie stałego, w przekroju zarysowanym przez kombinację charakterystyczną."""
    c, *_ = stale(p)
    s = moj_przekroj(p)
    phi, _ = reologia(p, s, c)
    gl = p['materialy']['stalPodluzna'] in GLADKIE
    fs = max((q['srednica'] for q in p['zbrojenie']['strzemiona']), default=0)
    naj = (0, None, None)
    for M, Mc, q in ((Mq[0], Mch[0], s), (-Mq[1], -Mch[1], s.odwrocony())):
        i = int(np.argmax(M))
        if M[i] <= 0:
            continue
        ae = ES * (1 + phi) / c.Ecm
        f1 = faza1(q, ES / c.Ecm)
        Mcr = c.fctm * f1.I / (q.h - f1.x)
        if max(Mc[i], M[i]) * 1e6 <= Mcr:
            continue
        w = rysa(q, c, M[i] * 1e6, phi, p['zbrojenie']['otulina'] + fs, gl, b_rozc=None)
        if w and w[0] > naj[0]:
            naj = (w[0], w[1], w[2], x[i])
    return naj


def ugiecie(p, M, Mrys, uklad, x):
    """Całka M·κ metodą pracy wirtualnej na 600 punktach nie jest potrzebna: podwójne całkowanie i warunki podpór."""
    c, *_ = stale(p)
    s = moj_przekroj(p, 4.0)
    phi, ecs = reologia(p, s, c)
    L = p['belka']['dlugosc']
    n = 400
    t = np.linspace(0, L, n + 1)
    Mt, Mr = np.interp(t, x, M), np.interp(t, x, Mrys)
    o = s.odwrocony()
    pom = {}

    def fazy(q, k):
        if k not in pom:
            ae = ES * (1 + phi) / c.Ecm
            pom[k] = faza1(q, ae), faza2(q, ae), faza1(q, ES / c.Ecm)              # Mcr z chwili zarysowania, bez pełzania
        return pom[k]

    kap = []
    E, ae = c.Ecm / (1 + phi), ES * (1 + phi) / c.Ecm
    for m, mr in zip(Mt, Mr):
        q, zn = (s, 1) if m >= 0 else (o, -1)
        f1, f2, f0 = fazy(q, zn)
        Mcr = c.fctm * f0.I / (q.h - f0.x)
        mm = max(abs(m), mr) * 1e6
        z = 1 - 0.5 * (Mcr / mm) ** 2 if mm > Mcr else 0
        kap.append(zn * (z * (abs(m) * 1e6 / (E * f2.I) + ecs * ae * f2.S / f2.I) + (1 - z) * (abs(m) * 1e6 / (E * f1.I) + ecs * ae * f1.S / f1.I)))
    kap = np.array(kap) * 1e3                                                # 1/m
    h = L / n
    fi = np.concatenate([[0], np.cumsum((kap[1:] + kap[:-1]) / 2 * h)])
    w = -np.concatenate([[0], np.cumsum((fi[1:] + fi[:-1]) / 2 * h)])        # w'' = −κ, w w dół
    pp = sorted(q['x'] for q in p['belka']['podpory'])
    if uklad == 'wspornik':
        return t, -(-w) * 1e3 if False else w * 1e3
    a, b = pp
    wa, wb = np.interp(a, t, w), np.interp(b, t, w)
    return t, (w - wa - (wb - wa) * (t - a) / (b - a)) * 1e3


if __name__ == '__main__':
    T = Tabela()
    for plik in sorted(glob.glob('../../.tmp/od-zera/z?.json')):
        we = {b['id']: b for b in json.load(open(plik))}
        for w in json.load(open(plik.replace('.json', '.wy.json'))):
            b = we[w['id']]
            p = b['projekt']
            K = Kombinacje(p, w['x'], osobno=True)
            Mq = K.obwiednia('M', 1, rodzaj='quasi'), K.obwiednia('M', -1, rodzaj='quasi')
            Mc = K.obwiednia('M', 1, rodzaj='char'), K.obwiednia('M', -1, rodzaj='char')
            spr = {q['id']: q for q in w['sprawdzenia']}
            wk, ss, sr, *_ = najwieksza_rysa(p, Mq, Mc, w['x'])
            g = p['przekroj']
            wpolce = g['ksztalt'] == 'teowy' and (g['polka'] == 'gora') == (Mq[1][int(np.argmin(np.abs(np.array(w['x']) - (spr['sgu-rysa']['x'] or 0))))] < -Mq[0][int(np.argmin(np.abs(np.array(w['x']) - (spr['sgu-rysa']['x'] or 0))))])
            rodz = 'półka rozciągana, pręty w środniku' if wpolce else 'dwie warstwy' if any(q['warstwa'] > 1 for q in p['zbrojenie']['prety']) else 'jedna warstwa'
            T.wpisz('rysa wk, ' + rodz, w['id'], spr['sgu-rysa']['wartosc'], wk, max(wk, .05), f"{b['uklad']} x={spr['sgu-rysa']['x']} σs={ss} sr={sr} φpręt {p['przekroj']['ksztalt']}{p['przekroj'].get('polka','')}")
            if b['uklad'] in ('swobodna', 'wspornik', 'zWspornikiem'):
                pp = [q['x'] for q in p['belka']['podpory']]
                L = p['belka']['dlugosc']
                Mrys = np.maximum(np.abs(Mc[0]), np.abs(Mc[1]))
                t, f = ugiecie(p, Mq[0] if b['uklad'] != 'wspornik' else Mq[1], Mrys, b['uklad'], w['x'])
                if b['uklad'] == 'zWspornikiem':
                    continue
                f1 = max(np.abs(f))
                e = spr['sgu-ugiecie-1']
                nl = any('nl' in q['symbol'] for q in w['slady']['sgu-ugiecie-1'])
                T.wpisz('ugięcie ' + b['uklad'] + (', pełzanie nieliniowe' if nl else ''), w['id'], e['wartosc'], f1, None, f"x={e['x']} MRd? {p['materialy']['beton']} {e['status']}")
    T.pisz(int(sys.argv[1]) if len(sys.argv) > 1 else 6)
