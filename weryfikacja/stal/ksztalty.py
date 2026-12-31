import json
import re
from concurrent.futures import ProcessPoolExecutor
from math import atan, hypot

from sectionproperties.analysis import Section
from sectionproperties.pre.library import angle_section, circular_hollow_section, i_section, rectangular_hollow_section, tapered_flange_channel, tapered_flange_i_section

from stal import DANE, TU

CO_KTORY = {'IPE': 6, 'HEA': 8, 'HEB': 8, 'IPN': 4, 'UPN': 4, 'UPE': 4, 'LR': 14, 'LN': 6, 'RO': 14, 'RK': 20, 'RP': 24}
PRZEDROSTEK = {'IPN': 'I', 'UPN': 'C', 'LR': 'L', 'LN': 'L'}


def lista():
    tekst = DANE.read_text()
    for seria, co_ktory in CO_KTORY.items():
        wiersze = re.search(rf'\n  {seria}: `(.*?)`', tekst, re.S).group(1).strip().split('\n')
        for wiersz in wiersze[co_ktory // 2 :: co_ktory]:
            rozmiar, *wymiary = wiersz.split()
            yield seria, f'{PRZEDROSTEK.get(seria, seria)} {rozmiar}', tuple(map(float, wymiary))


def geometria(seria, w):
    if seria in ('IPE', 'HEA', 'HEB'):
        return i_section(d=w[0], b=w[1], t_f=w[3], t_w=w[2], r=w[4], n_r=16), w[2]
    if seria == 'IPN':
        h, b, tw, tf, r1, r2, spadek, _ = w
        return tapered_flange_i_section(d=h, b=b, t_f=tf, t_w=tw, r_r=r1, r_f=r2, alpha=57.29578 * atan(spadek / 100), n_r=16), tw
    if seria in ('UPN', 'UPE'):
        h, b, tw, tf, r1, *reszta = w
        r2, spadek = (reszta[0], reszta[1]) if reszta else (0.001, 0)
        return tapered_flange_channel(d=h, b=b, t_f=tf, t_w=tw, r_r=r1, r_f=r2, alpha=57.29578 * atan(spadek / 100), n_r=16), tw
    if seria in ('LR', 'LN'):
        h, b, t, r1, r2 = (w[0], *w) if seria == 'LR' else w
        return angle_section(d=h, b=b, t=t, r_r=r1, r_t=r2, n_r=16), t
    if seria == 'RO':
        return circular_hollow_section(d=w[0], t=w[1], n=128), w[1]
    h, b, t = (w[0], *w) if seria == 'RK' else w
    return rectangular_hollow_section(d=h, b=b, t=t, r_out=1.5 * t, n_r=16), t


def policz(para):
    seria, nazwa, w = para
    ksztalt, scianka = geometria(seria, w)
    s = Section(ksztalt.create_mesh(mesh_sizes=[(scianka / 2.2) ** 2]))
    s.calculate_geometric_properties()
    s.calculate_warping_properties()
    s.calculate_plastic_properties()
    Iy, Iz, Iyz = s.get_ic()
    najmniejszy = (Iy + Iz) / 2 - hypot((Iy - Iz) / 2, Iyz)
    gora, dol, prawo, lewo = s.get_z()
    return {'nazwa': nazwa, 'seria': seria, 'A': s.get_area(), 'Iy': Iy, 'Iz': Iz, 'Imin': najmniejszy, 'It': s.get_j(), 'Iw': s.get_gamma(), 'WelY': min(gora, dol), 'WelZ': min(prawo, lewo), 'WplY': s.get_s()[0], 'WplZ': s.get_s()[1], 'srodek': hypot(s.get_sc()[0] - s.get_c()[0], s.get_sc()[1] - s.get_c()[1])}


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pula:
        ksztalty = list(pula.map(policz, lista()))
    (TU / 'ksztalty.json').write_text(json.dumps({'ksztalty': ksztalty}, ensure_ascii=False, indent=1) + '\n')
    print(len(ksztalty))
