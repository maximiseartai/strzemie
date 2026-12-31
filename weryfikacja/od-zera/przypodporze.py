"""Ścinanie przy podporach: najmniejsze wytężenie, na jakie pozwala norma, obok wytężenia z silnika."""
import glob
import json

import numpy as np

from belki import moj_przekroj
from norma import *
from statyka import Kombinacje
from zwykle import stale


def sciana(xs, L, podp):
    """Lico podpory i jej strona dla każdej stacji: najbliższa podpora z lewej i z prawej."""
    lewa = [max((p for p in podp if p['x'] <= x + 1e-9), key=lambda p: p['x'], default=None) for x in xs]
    prawa = [min((p for p in podp if p['x'] >= x - 1e-9), key=lambda p: p['x'], default=None) for x in xs]
    return lewa, prawa


def lico(p, kier, h, L):
    t, skrajna = p['szerokosc'] / 1000, min(p['szerokosc'], h) / 2000
    if min(p['x'], L - p['x']) > t - skrajna:
        return p['x'] + kier * t / 2
    return p['x'] + kier * (0 if p['rodzaj'] == 'utwierdzenie' else skrajna)


def najmniejsze(p, w):
    """Wytężenie: siły skupione × β (6.2.2(6), 6.2.3(8)) przy nośności bez dolnej granicy v_min albo bez β, ciągłe w odległości d od lica (6.2.1(8)), VRd,max z pełną siłą w licu."""
    c, fyd, fywd = stale(p)
    s = moj_przekroj(p)
    d = {1: d_uzyteczne(s)[1], -1: d_uzyteczne(s.odwrocony())[1]}
    A = {1: d_uzyteczne(s)[0], -1: d_uzyteczne(s.odwrocony())[0]}
    K = Kombinacje(p, w['x'], osobno=True)
    x = np.array(w['x'])
    L = p['belka']['dlugosc']
    M = np.where(K.obwiednia('M', 1) > -K.obwiednia('M', -1), 1, -1)
    podp = K.podpory
    res = np.zeros(len(x))
    zer = [np.zeros(len(x)) for _ in range(2)]
    for ks, slownik in (('G', K.G), ('Q', K.Q)):
        for k, v in slownik.items():
            o = next((q for q in p['obciazenia'] if q['id'] == (k if ks == 'G' else k[1][1])), None)
            V, bez_beta = v['V'].copy(), v['V'].copy()
            for i, xx in enumerate(x):
                dd = d[M[i]] / 1000
                for pp in podp:
                    kier = 1 if xx > pp['x'] or (xx == pp['x'] and w['x'][min(i + 1, len(x) - 1)] > xx and K.x[i][1] == 'P') else -1
                    if pp['x'] == xx and ((kier == 1 and xx >= L) or (kier == -1 and xx <= 0)):
                        continue
                    lc = lico(pp, kier, p['przekroj']['h'], L)
                    if o and o['rodzaj'] == 'sila':
                        av = (o['x'] - lc) * kier
                        if (o['x'] - pp['x']) * kier > 0 and (o['x'] - xx) * kier >= 0 and av < 2 * dd and v['V'][i] * kier > 0:
                            V[i] = v['V'][i] * max(av, 0.5 * dd) / (2 * dd)
                    elif (xx - lc) * kier < dd:
                        j = int(np.argmin(np.abs(x - (lc + kier * dd))))
                        if v['V'][j] * v['V'][i] > 0 and abs(v['V'][j]) < abs(V[i]):
                            V[i] = bez_beta[i] = v['V'][j]
            v['Vr'], v['Vd'] = V, bez_beta
    Vr = np.maximum(np.abs(K.obwiednia('Vr', 1)), np.abs(K.obwiednia('Vr', -1)))
    Vd = np.maximum(np.abs(K.obwiednia('Vd', 1)), np.abs(K.obwiednia('Vd', -1)))
    V = np.maximum(np.abs(K.obwiednia('V', 1)), np.abs(K.obwiednia('V', -1)))
    N = {}
    ut = []
    for i, xx in enumerate(x):
        m = M[i]
        st = next((q for q in p['zbrojenie']['strzemiona'] if q['odX'] - 1e-9 <= xx <= q['doX'] + 1e-9), None)
        key = (m, st and st['id'])
        if key not in N:
            vc, vca = vrdc(c, s.bw, d[m], A[m]) / 1e3, vrdc_a(c, s.bw, d[m], A[m]) / 1e3
            if st:
                asw = st['ramiona'] * pole(st['srednica']) / st['rozstaw']
                cot = cot_najlepszy(c, s.bw, asw, fywd)
                krata = min(vrds(asw, .9 * d[m], fywd, cot), vrdmax(c, s.bw, .9 * d[m], cot)) / 1e3
                N[key] = max(vc, krata), max(vca, krata)
            else:
                N[key] = vc, vca
        ut.append(min(Vd[i] / N[key][0], Vr[i] / N[key][1]))
    return np.array(ut), Vr, V


if __name__ == '__main__':
    n, zle = 0, []
    for plik in sorted(glob.glob('../../.tmp/od-zera/z?.json')):
        we = {b['id']: b for b in json.load(open(plik))}
        for w in json.load(open(plik.replace('.json', '.wy.json'))):
            p = we[w['id']]['projekt']
            if any(o['mimosrod'] for o in p['obciazenia']):
                continue
            ut, Vr, V = najmniejsze(p, w)
            sil = np.array([q or 0 for q in w['wytezenia']['scinanie']])
            n += 1
            i, j = int(np.argmax(ut)), int(np.argmax(sil))
            zle.append((sil[j] / ut[i] - 1, w['id'], we[w['id']]['uklad'], round(sil[j], 3), round(w['x'][j], 3), round(ut[i], 3), round(w['x'][i], 3)))
    zle.sort()
    print(n, 'belek bez skręcania;  silnik/moje najmniejsze: ')
    for z in zle[:14] + zle[-6:]:
        print(f'{z[0]:+.1%}', *z[1:])
