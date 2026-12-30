"""Ugięcie przęseł belek ciągłych: krzywizna (7.18), momenty podporowe dobrane tak, żeby belka zarysowana leżała na wszystkich podporach."""
import itertools
import json
import sys

import numpy as np

from belki import moj_przekroj
from norma import *
from porownaj_wspolne import Tabela
from statyka import PSI, Kombinacje
from uzytkowe import reologia
from zwykle import stale


def ugiecia(p, stacje):
    """Największe ugięcie każdego przęsła, mm, po wszystkich układach obciążeń, i największa niezgodność obrotu nad podporą, rad."""
    c, *_ = stale(p)
    s = moj_przekroj(p, 6.0)
    phi, ecs = reologia(p, s, c)
    K = Kombinacje(p, stacje, osobno=False)
    x = np.array(stacje)
    Mr = np.maximum(np.abs(K.obwiednia('M', 1, rodzaj='char')), np.abs(K.obwiednia('M', -1, rodzaj='char')))
    ae, E = ES * (1 + phi) / c.Ecm, c.Ecm / (1 + phi)
    st = {1: (faza1(s, ae), faza2(s, ae), faza1(s, ES / c.Ecm), s.h)}
    o = s.odwrocony()
    st[-1] = (faza1(o, ae), faza2(o, ae), faza1(o, ES / c.Ecm), s.h)
    G = sum(v['M'] for v in K.G.values())
    pp = [q['x'] for q in K.podpory]
    naj, reszta = [0.0] * (len(pp) - 1), 0.0
    for wl in itertools.product((0, 1), repeat=len(K.Q)):
        M = G + sum((PSI[k[0]][2] * v['M'] for on, (k, v) in zip(wl, K.Q.items()) if on), 0 * G)
        def ugina(X):
            """Krzywizna w punktach co L/600 przęsła, a nie w stacjach: tam, gdzie moment zmienia znak, skurcz wygina belkę w drugą stronę skokiem."""
            kr = []
            for i, (a, e) in enumerate(zip(pp, pp[1:])):
                t = np.linspace(a, e, 601)
                Mx = np.interp(t, x, M) + sum(X[j] * np.interp(t, pp, np.eye(len(pp))[j + 1]) for j in range(len(X)))
                m, dawny, kap = np.abs(Mx) * 1e6, np.interp(t, x, Mr) * 1e6, np.zeros(len(t))
                for z in (1, -1):
                    f1, f2, f0, h = st[z]
                    Mcr = c.fctm * f0.I / (h - f0.x)
                    mm = np.maximum(m, dawny)
                    ze = np.where(mm > Mcr, 1 - .5 * (Mcr / np.maximum(mm, 1)) ** 2, 0)
                    kk = ze * (m / (E * f2.I) + ecs * ae * f2.S / f2.I) + (1 - ze) * (m / (E * f1.I) + ecs * ae * f1.S / f1.I)
                    kap = np.where(np.sign(Mx) == z, z * kk * 1e3, kap)
                fi = np.concatenate([[0], np.cumsum((kap[1:] + kap[:-1]) / 2 * np.diff(t))])
                ww = -np.concatenate([[0], np.cumsum((fi[1:] + fi[:-1]) / 2 * np.diff(t))])
                p0 = -ww[-1] / (e - a)                                       # obrót na lewym końcu przęsła
                kr.append((p0, p0 - fi[-1], np.max(np.abs(ww + p0 * (t - a))) * 1e3))
            return np.array([kr[j][1] - kr[j + 1][0] for j in range(len(kr) - 1)]), [q[2] for q in kr]

        X = np.zeros(len(pp) - 2)
        r0, u = ugina(X)
        for _ in range(60):                                                  # Newton ze skracanym krokiem: ciągłość obrotu nad podporami
            if len(X) == 0 or np.max(np.abs(r0)) < 1e-7:
                break
            dk = max(1e-2, 1e-2 * np.max(np.abs(M)))
            J = np.array([(ugina(X + dk * np.eye(len(X))[j])[0] - ugina(X - dk * np.eye(len(X))[j])[0]) / (2 * dk) for j in range(len(X))]).T
            krok, k = np.linalg.solve(J, r0), 1.0
            while k > 1e-3 and np.linalg.norm(ugina(X - k * krok)[0]) >= np.linalg.norm(r0):
                k /= 2
            if k <= 1e-3:
                break
            X = X - k * krok
            r0, u = ugina(X)
        reszta = max(reszta, np.max(np.abs(r0), initial=0))
        naj = [max(q, v) for q, v in zip(naj, u)]
    return naj, reszta


if __name__ == '__main__':
    T = Tabela()
    najwieksza_reszta = 0.0
    f = f'../../.tmp/od-zera/z{sys.argv[1]}'
    we = {b['id']: b for b in json.load(open(f + '.json'))}
    for w in json.load(open(f + '.wy.json')):
        b = we[w['id']]
        if b['uklad'] != 'ciagla':
            continue
        naj, reszta = ugiecia(b['projekt'], w['x'])
        najwieksza_reszta = max(najwieksza_reszta, reszta)
        for i, m in enumerate(naj):
            e = next((q for q in w['sprawdzenia'] if q['id'] == f'sgu-ugiecie-{i + 1}'), None)
            nl = any('nl' in q['symbol'] for q in w['slady'][f'sgu-ugiecie-{i + 1}'])
            T.wpisz('ugięcie przęsła' + (', pełzanie nieliniowe' if nl else ''), w['id'], e['wartosc'], m, max(m, 1), f"przęsło {i+1} {b['uklad']} granica {e['granica']:.1f} {e['status']}")
    T.pisz(3)
    print(f'największa niezgodność obrotu nad podporą {najwieksza_reszta:.1e} rad')
