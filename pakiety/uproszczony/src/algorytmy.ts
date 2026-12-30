/**
 * Kod napisany przez model językowy (claude-opus-5-5), słowo w słowo taki, jaki oceniono. Dopisane są tylko nazwy i typy funkcji.
 * Zapisuje go `node eksperyment/publikuj.ts` z `eksperyment/zamrozenie.json`. Nie zmieniaj ręcznie: poprawiony kod to nowy eksperyment.
 */
import type { Wariant, Wejscie, WejscieA, Wielkosc, Wyjscie, WyjscieA } from './typy.ts';

/** Skrót SHA-256 pliku z zamrożonym kodem. */
export const ZAMROZENIE = 'c739e36931e93077a3f8cfada246423ec6c4e9faee8562e5c1a4717a2139b220';

/** Mnożniki bezpieczeństwa ze zbioru kalibracyjnego. Wynik razy k daje wersję „bezpieczną” z oceny. */
export const K: Record<Wariant, Record<Wielkosc, number>> = {
  A: { m_rd_knm: 0.9935301845721788, v_rd_kn: 0.9999771788625508, t_rd_knm: 0.9828661400790535, w_k_mm: 1.9482115245664502, f_mm: 1.1314444922404272 },
  B: { m_rd_knm: 0.9626585082027089, v_rd_kn: 0.9999778675369323, t_rd_knm: 0.9043811259001294, w_k_mm: 2.291877119876753, f_mm: 1.1303313645820132 },
  C: { m_rd_knm: 1, v_rd_kn: 0.9999778675369321, t_rd_knm: 0.3314310627268469, w_k_mm: 2.229339249105289, f_mm: 1 },
};

/** Wariant A, próba 4, runda 3. */
export function obliczA(b: WejscieA): WyjscieA {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, L = b.x14, M = b.x15;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fyd = 500/1.15)
  const bf = B * fck;
  const t = 304.35 * As / bf;
  const y1 = t * bf * Math.abs(d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(0.98571 - 0.0039429 * fck, 0);
  const r = asw / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = asw * d * 3.913e-4 * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d, e2 = e + e, A = B * h, P = B + h;
  const tef = Math.max(A / (P + P), e2, 2 * b.x4);
  const bt = B - tef, ht = h - tef;
  const S = asw / b.x9;
  const Lt = 1000 * Math.min(As, As2) / (bt + ht);
  const y3 = Math.max(0, bt * ht * 8.6957e-7 * Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany z ALL zbrojeniem sciskanym (alfa_e dlugotrwale)
  const ae = 280.6 / Math.pow(fck, 0.77);
  const p = ae / B, n1 = p * As, n2 = p * As2, s = n1 + n2;
  const x = Math.sqrt(s * s + 2 * (n1 * d + n2 * b.x4)) - s;
  const u = d - x, hx = h - x, Az = As * (d - x / 3);
  const fp = Math.pow(fck, 0.6667);
  const Ah = A * h, mr = fp * Ah * 5.349e-8 / M, cr = mr < 1;
  const ss = M / Az;
  // y4: szerokosc rys wk (EC2 7.3.4)
  const g = B * Math.min(7.5 * e, hx) / As;
  const sr = B / e2 + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * (b.x13 + b.x11) + 0.2833 * phi * g;
  const eps = Math.max(ss - fp * (4e-8 * g + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie, interpolacja zeta; krzywizna II z pelzaniem i skurczem (S = b x^2 / 2ae)
  const kI = ae * M * 5.682 / (Ah * h);
  const kII = (0.5208 * M + 2.5e-5 * x * x / p) / (Az * u);
  const zt = cr ? 1 - 0.7 * mr * mr : 0;
  const y5 = L * L * Math.abs(kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}

/** Wariant B, próba 1, runda 2. */
export function obliczB(b: Wejscie): Wyjscie {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa, fi = b.fi_dol_mm;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m, m = b.m_qp_knm, L = b.l_eff_mm;
  const c = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: parabola-prostokat (0.81, 0.416), fcd = fck/1.5, fyd = 500/1.15, stal gorna uplastyczniona, x <= 0.7d
  const fB = fck * B;
  const Cs = Math.min(As, As2);
  const Cb = 1.242e-3 * fB;
  const x0 = Math.min((As - Cs) / Cb, 0.7 * d);
  const m_rd_knm = 4.3478e-4 * (Cb * x0 * (d - 0.416 * x0) + Cs * (d - d2));
  // scinanie: z = 0.9d, 1 <= cot <= 2, nu*fcd = 0.6(1-fck/250)*fck/1.4
  const av = asw * 3.913e-4;
  const bv = (250 - fck) * fB * 7.714e-7;
  const v_rd_kn = d * (bv < av ? bv : Math.min(2 * av, Math.sqrt(av * (2 * bv - av))));
  // skrecanie: t = max(A/u, 2*(c+fi_s+fi/2)), Asl = 2*min(As, As2), 1 <= cot <= 2
  const u = 2 * c + fi;
  const Bh = B * h;
  const t = Math.max(0.5 * Bh / (B + h), u);
  const bk = Math.abs(B - t), hk = Math.abs(h - t);
  const p = asw / b.n_ciec_strz;
  const q = 1000 * Cs / (bk + hk);
  const t_rd_knm = 8.6957e-7 * bk * hk * Math.min(2 * p, q, Math.sqrt(p * q));
  // przekroj zarysowany, alfa dlugotrwale = Es(1+phi)/Ecm ~ 790/fcm
  const al = 790 / (fck + 8);
  const ft = Math.pow(fck, 0.6667);
  const y = al / B;
  const yA = y * (As + As2);
  const x = Math.sqrt(yA * yA + 2 * y * (As * d + As2 * d2)) - yA;
  const x3 = x / 3, e = d - x;
  const Ae = As * e, Ag = As2 * (x - d2);
  const J = Ae * (d - x3) + Ag * (x3 - d2);
  const Mn = 1e6 * m;
  const Bhh = Bh * h;
  const rc = 0.0542 * ft * Bhh / Mn;
  const zeta = rc < 1 ? 1 - 0.5 * rc * rc : 0;
  // rysa
  const ss = Mn * e / J;
  const ir = B * Math.min(2.5 * (h - d), (h - x) / 3) / As;
  const eps = Math.max(ss - 0.12 * ft * ir, 0.6 * ss);
  const w_k_mm = zeta && (1.7e-5 * c + 8.5e-7 * fi * ir) * eps;
  // ugiecie: obciazenie + skurcz (eps_cs ~ 0.0004), interpolacja zeta
  const k1 = 11 * Mn * al / (Bhh * h);
  const k2 = (Mn + 96 * (Ae - Ag)) / J;
  const f_mm = L * L * (k1 + zeta * (k2 - k1)) / 1.92e6;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

/** Wariant C, próba 1, runda 0. */
export function obliczC(b: Wejscie): Wyjscie {
  const fck = b.f_ck_mpa, bw = b.b_mm, h = b.h_mm, d = b.d_mm, fi = b.fi_dol_mm;
  const As1 = b.as_dol_mm2, asw = b.asw_s_mm2_m, fy = 4.348e-4, S = 120;
  // nu*fcd/5e5 (EC2 6.6N, alfa_cc=1, gamma_c=1.5), max chroni przy fck>250
  const nf = Math.max(8e-7 - fck / 3.125e8, 0) * fck;
  // ZGINANIE: blok 0.8x, x <= x_lim = 0.617d (B500, eps_cu=3.5 promila); wynik w kNm
  const lam = 5.333e-7 * bw * fck;
  const x = Math.min(As1 * fy / lam, 0.617 * d);
  const m_rd_knm = lam * x * (d - 0.4 * x);
  // ŚCINANIE: z=0.9d, 1<=cot<=2, kąt optymalny w postaci zamkniętej
  const v2 = asw * d * 7.826e-4, q = v2 / 4;
  const hc = bw * d * nf * 225;
  const v_rd_kn = Math.min(hc, v2, Math.sqrt(v2 * Math.max(hc - q, q)));
  // SKRĘCANIE: rura t_ef = max(A/u, 2c), ograniczona do bh/(b+h); jednostki /5e5
  const c = b.c_nom_mm + b.fi_strz_mm;
  const Ac = bw * h, sbh = bw + h, t0 = Ac / sbh;
  const tef = Math.min(Math.max(t0 / 2, 2 * c + fi), t0);
  const u1 = sbh - tef, Ak = Ac - tef * u1;
  const qw = asw * 8.696e-7 / b.n_ciec_strz;
  const ql = (As1 + b.as_gora_mm2) * fy / (u1 - tef);
  const ct = nf * tef;
  const t_rd_knm = Ak * Math.min(2 * qw, ql, ct / 2, Math.sqrt(qw * Math.min(ql, Math.max(ct - qw, qw))));
  // SGU: Ec,eff = 1746*sqrt(fck) (pełzanie ok. 15/sqrt(fcm)), skurcz 0.5 promila
  const ae = 114.5 / Math.sqrt(fck);
  const ar = ae * As1 / (bw * d);
  const x2 = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const dx = d - x2, zc = d - x2 / 3;
  const M = b.m_qp_knm * 1e6;
  const fctm = 0.3 * Math.pow(Math.min(fck, 55), 0.667);
  const W = Ac * h / 6, hh = h / 2, Mcr = fctm * W;
  const cr = M > Mcr;
  const zeta = cr ? 1 - 0.5 * (Mcr / M) ** 2 : 0;
  const sig = M / (As1 * zc);
  // ir = 0.4/rho_p,eff
  const ir = bw * Math.max(Math.min(h - d, (h - x2) * 0.1333), 1) / As1;
  const w_k_mm = cr ? (1.7e-5 * c + 2.125e-6 * fi * ir) * Math.max(sig - fctm * ir, 0.6 * sig) : 0;
  // krzywizny razy Es: faza I (przekrój sprowadzony) i faza II; skurcz przeliczony na 5/48
  const lev = d - hh, A = As1 * lev;
  const k1 = (M + S * A) / (W * hh / ae + A * lev);
  const k2 = sig / dx + S / zc;
  const f_mm = Math.max(5.2e-7 * b.l_eff_mm ** 2 * (k1 + zeta * (k2 - k1)), 0);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
