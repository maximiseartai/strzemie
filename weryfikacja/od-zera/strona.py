"""Ścinanie, w którym strona rozciągana pochodzi z tej samej kombinacji co V. Pełny przegląd kombinacji (6.10a, 6.10b, szachownica)."""
import itertools

import numpy as np

from statyka import PSI, Kombinacje
from zwykle import przekroje


def wytezenie_wspolczesne(p, w, prog=0.0):
    """Stacje dalej niż d od lica podpory (6.2.1(8)). `prog`: pomiń |M| < prog·MRd. Zwraca wytężenia moje i silnika, x oraz M i V tej kombinacji."""
    K = Kombinacje(p, w['x'])
    x = np.array(w['x'])
    N = przekroje(p)
    strefy = lambda xx: [q['id'] for q in p['zbrojenie']['strzemiona'] if q['odX'] - 1e-9 <= xx <= q['doX'] + 1e-9] or ['brak']
    VR = {s: np.array([max(N[q]['VRd' + s] for q in strefy(xx)) for xx in x]) for s in ('Dol', 'Gora')}
    MRmin = min(min(n['MRdDol'], n['MRdGora']) for n in N.values())
    dd = max(max(n['dDol'], n['dGora']) for n in N.values()) / 1000
    dobre = np.array([all(abs(xx - q['x']) >= q['szerokosc'] / 2000 + dd for q in K.podpory) for xx in x])
    G = {k: sum(v[k] for v in K.G.values()) + np.zeros(len(x)) for k in 'MV'}
    kat = sorted({k for k, _ in K.Q})
    ut, Mk, Vk = np.zeros(len(x)), np.zeros(len(x)), np.zeros(len(x))
    for wl in itertools.product((0, 1), repeat=len(K.Q)):
        for wiod in [None, *kat]:
            for g in ((1.35 if wiod is None else 1.1475), 1.0):
                M, V = g * G['M'], g * G['V']
                for on, k in zip(wl, K.Q):
                    if on:
                        f = 1.5 * (1 if k[0] == wiod else PSI[k[0]][0])
                        M, V = M + f * K.Q[k]['M'], V + f * K.Q[k]['V']
                u = np.where(np.abs(M) > max(1e-3, prog * MRmin), np.abs(V) / np.where(M > 0, VR['Dol'], VR['Gora']), 0) * dobre
                Mk, Vk, ut = np.where(u > ut, M, Mk), np.where(u > ut, V, Vk), np.maximum(u, ut)
    return ut, np.array([q or 0 for q in w['wytezenia']['scinanie']]), x, Mk, Vk
