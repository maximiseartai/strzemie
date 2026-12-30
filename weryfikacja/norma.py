"""Wzory normowe z bibliotek: structuralcodes (ścinanie, rysy, pełzanie) i Blueprints (skręcanie oraz druga kontrola).

structuralcodes 0.8.0 nie ma skręcania wg EN 1992-1-1:2004, tylko wg fib MC2010. Dlatego T_Rd bierzemy z Blueprints.
Polskie współczynniki: γ_C = 1,4, 1 ≤ cot θ ≤ 2, reszta zalecana.
"""

from __future__ import annotations

import math

from importlib import import_module

import blueprints.codes.eurocode.en_1992_1_1_2004.chapter_6_ultimate_limit_state as _bp6
import blueprints.codes.eurocode.en_1992_1_1_2004.chapter_7_serviceability_limit_state as _bp7
from scipy.optimize import brentq
from structuralcodes.codes import ec2_2004 as ec
from structuralcodes.codes.ec2_2004 import shear

from geometria import ES, Ksztalt


def _wzor(rozdzial, plik: str):
    modul = import_module(f'{rozdzial.__name__}.{plik}')
    return next(v for k, v in vars(modul).items() if k.startswith('Form') and k != 'Formula' and v.__module__ == modul.__name__)


B62, B63, B68, B69 = (_wzor(_bp6, f) for f in ('formula_6_2', 'formula_6_3n', 'formula_6_8', 'formula_6_9'))
B626, B628, B630 = (_wzor(_bp6, f) for f in ('formula_6_26', 'formula_6_28', 'formula_6_30'))
B78, B79, B711 = (_wzor(_bp7, f) for f in ('formula_7_8', 'formula_7_9', 'formula_7_11'))


def stopnie(cot: float) -> float:
    return math.degrees(math.atan(1 / cot))


def scinanie(k: Ksztalt, d: float, As: float, fck: float, fcd: float, fywk: float, strzemie: dict | None, par: dict) -> dict:
    """Siły w kN. z = 0,9·d."""
    vrdc = shear.VRdc(fck, d, As, k.bw, 0.0, k.Ac, fcd, k1=0.15, gamma_c=par['gammaC'])
    wynik: dict = {'d': d, 'VRdc': vrdc / 1e3}
    if strzemie is None:
        return wynik
    z = 0.9 * d
    Asw = strzemie['ramiona'] * math.pi * strzemie['srednica']**2 / 4
    vrds = lambda c: shear.VRds(Asw, strzemie['rozstaw'], z, stopnie(c), fywk, gamma_s=par['gammaS'])
    vrdmax = lambda c: shear.VRdmax(k.bw, z, fck, stopnie(c), 0.0, k.Ac, fcd)
    cot = par['cotTheta']
    if cot is None:
        # Najkorzystniejszy kąt to przecięcie rosnącej V_Rd,s i malejącej V_Rd,max, po obcięciu do granic krajowych.
        a, b = par['cotThetaMin'], par['cotThetaMax']
        roznica = lambda c: vrds(c) - vrdmax(c)
        cot = a if roznica(a) >= 0 else b if roznica(b) <= 0 else brentq(roznica, a, b, xtol=1e-12)
    return wynik | {'cotTheta': cot, 'VRds': vrds(cot) / 1e3, 'VRdmax': vrdmax(cot) / 1e3, 'VRd': min(vrds(cot), vrdmax(cot)) / 1e3}


def scinanie_blueprints(k: Ksztalt, d: float, As: float, fck: float, fcd: float, fywk: float, strzemie: dict | None, par: dict, cot: float | None) -> dict:
    k_ = min(1 + math.sqrt(200 / d), 2.0)
    wynik = {'VRdc': float(B62(c_rd_c=0.18 / par['gammaC'], k=k_, rho_l=min(As / (k.bw * d), 0.02), f_ck=fck, k_1=0.15, sigma_cp=0.0,
                               b_w=k.bw, d=d, v_min=float(B63(k=k_, f_ck=fck)))) / 1e3}
    if strzemie is None or cot is None:
        return wynik
    Asw = strzemie['ramiona'] * math.pi * strzemie['srednica']**2 / 4
    wynik['VRds'] = float(B68(a_sw=Asw, s=strzemie['rozstaw'], z=0.9 * d, f_ywd=fywk / par['gammaS'], theta=stopnie(cot))) / 1e3
    wynik['VRdmax'] = float(B69(b_w=k.bw, z=0.9 * d, f_cd=fcd, nu_1=shear.v(fck), alpha_cw=1.0, theta=stopnie(cot))) / 1e3
    return wynik


def skrecanie(k: Ksztalt, c_osi: float, As_podl: float, fck: float, fcd: float, fctm: float, fyd: float, fywk: float,
              strzemie: dict, par: dict, cot: float) -> dict:
    """Skręcanie samego środnika b_w × h jako przekroju pełnego, momenty w kNm.

    T_Rd,max wprost z (6.30). Nośności strzemion i prętów podłużnych to odwrócone (6.26) z (6.8) oraz (6.28): biblioteka podaje
    zbrojenie potrzebne dla T, wzory są liniowe, więc nośność to T jednostkowe razy zbrojenie obecne przez potrzebne.
    """
    A, u = k.bw * k.h, 2 * (k.bw + k.h)
    tef = max(A / u, 2 * c_osi)
    Ak, uk = (k.bw - tef) * (k.h - tef), 2 * (k.bw + k.h - 2 * tef)
    kat = stopnie(cot)
    trdmax = float(B630(nu=shear.v(fck), alpha_cw=1.0, f_cd=fcd, a_k=Ak, t_ef_i=tef, theta=kat))
    T1 = 1e6
    przeplyw = float(B626(t_ed=T1, a_k=Ak))  # N/mm, tyle siły na mm wysokości ścianki niesie jedno ramię przy T1
    ramie = math.pi * strzemie['srednica']**2 / 4
    trds_strz = T1 * float(B68(a_sw=ramie, s=strzemie['rozstaw'], z=1.0, f_ywd=fywk / par['gammaS'], theta=kat)) / przeplyw
    trds_podl = T1 * As_podl / float(B628(u_k=uk, f_yd=fyd, t_ed=T1, a_k=Ak, theta=kat))
    # T_Rd,c z (6.26) przy τ = f_ctd. f_ctk,0,05 ze wzoru 0,7·f_ctm.
    trdc = 2 * Ak * tef * ec.fctd(ec.fctk_5(fctm), par['alfaCT'], par['gammaC'])
    return {'tef': tef, 'Ak': Ak, 'uk': uk, 'TRdc': trdc / 1e6, 'TRdmax': trdmax / 1e6, 'TRdsStrzemiona': trds_strz / 1e6,
            'TRdsPodluzne': trds_podl / 1e6, 'TRd': min(trdmax, trds_strz, trds_podl) / 1e6}


def pelzanie(k: Ksztalt, fck: float, RH: float, t0: float) -> dict:
    """φ(∞, t0) wg zał. B.1, cement N, 20°C. Przy t → ∞ β_c = 1, więc φ = φ_0."""
    fcm = ec.fcm(fck)
    h0 = ec.h_0(k.Ac, k.u)
    phi_rh = ec.phi_RH(h0, fcm, RH, ec.alpha_1(fcm), ec.alpha_2(fcm))
    phi0 = ec.phi_0(phi_rh, ec.beta_fcm(fcm), ec.beta_t0(ec.t0_adj(t0, ec.alpha_cement('N'))))
    beta_h = ec.beta_H(h0, fcm, RH, ec.alpha_3(fcm))
    phi_50 = ec.phi(phi0, float(ec.beta_c(t0, 50 * 365.0, beta_h)))
    return {'h0': h0, 'phi': float(phi0), 'phi50lat': float(phi_50)}


def rysa(k: Ksztalt, strona: str, prety, c: float, x: float, sigma_s: float, Ecm: float, fctm: float, zebrowana: bool) -> dict:
    """w_k wg 7.3.4 dla jednej warstwy prętów rozciąganych, zginanie, obciążenie długotrwałe (k_t = 0,4)."""
    As = sum(p.As for p in prety)
    d = sum(p.As * (p.y if strona == 'gora' else k.h - p.y) for p in prety) / As
    hcef = ec.hc_eff(k.h, d, x)
    srednice = sorted({p.fi for p in prety})
    n = [sum(p.fi == f for p in prety) for f in srednice]
    fi = srednice[0] if len(srednice) == 1 else ec.phi_eq(n[0], n[1], srednice[0], srednice[1])
    rho = ec.rho_p_eff(As, 0.0, 0.0, k.bw * hcef)
    ae = ec.alpha_e(ES, Ecm)
    k1 = ec.k1('bond' if zebrowana else 'plain')
    eps = ec.eps_sm_eps_cm(sigma_s, ae, rho, ec.kt('long'), fctm, ES)
    sr = ec.sr_max_close(c, fi, rho, k1, ec.k2(0.0))
    wk = ec.wk(sr, eps)
    eps_bp = float(B79(sigma_s=sigma_s, k_t=0.4, f_ct_eff=fctm, rho_p_eff=rho, e_s=ES, e_cm=Ecm))
    sr_bp = float(B711(c=c, diam=fi, rho_p_eff=rho, k_1=k1, k_2=0.5, k_3=3.4, k_4=0.425))
    odstep = (k.bw - 2 * c - fi) / max(len(prety) - 1, 1)
    return {'d': d, 'hcef': hcef, 'rho': rho, 'srMax': sr, 'epsSmCm': eps, 'wk': wk,
            'gestyRozstaw': odstep <= ec.w_spacing(c, fi),
            # (7.10) liczy tylko zbrojenie leżące w A_c,eff. Gdy oś pręta jest wyżej, wzór nie ma zastosowania.
            'pretWAceff': k.h - d <= hcef, 'wkBlueprints': float(B78(s_r_max=sr_bp, epsilon_sm_minus_epsilon_cm=eps_bp))}
