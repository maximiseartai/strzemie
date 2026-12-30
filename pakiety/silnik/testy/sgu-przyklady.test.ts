/**
 * Opublikowane przykłady z research/dane/przyklady-sgu.json. Każdy przeliczył też niezależny skrypt (`wynik_wlasny`).
 * Wyniki zgodne porównujemy ze źródłem i ze skryptem, a te, w których źródło ma błąd albo inną konwencję, tylko ze skryptem.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Model, type Pasmo, type Sekcja } from '../src/index.ts';
import { krzywiznaSkurczu, krzywiznaSrednia, zeta } from '../src/sgu/krzywizna.ts';
import { fazaI, fazaII, odpowiedz } from '../src/sgu/odpowiedz.ts';
import { pelzanie, skurcz } from '../src/sgu/reologia.ts';
import { betonLiniowy, betonParabolaProstokat, odksztalcenie, rownowaga, stalDwuliniowa, stalLiniowa } from '../src/sgu/rownowaga.ts';
import { asMinCzesci, kcPolki, kcSrodnika, roznicaOdksztalcen, rozstawRys, wysokoscEfektywna } from '../src/sgu/rysy.ts';
import { smukloscPodstawowa } from '../src/sgu/ugiecia.ts';
import { calkujKrzywizne } from '../src/statyka/belka.ts';

type Wyniki = Record<string, number>;
interface Przyklad {
  id: string;
  dane: Record<string, never>;
  wynik_zrodla: Wyniki;
  wynik_wlasny: Wyniki;
  status: 'zgodny' | 'blad_w_zrodle' | 'inna_konwencja' | 'dane_niepelne';
}
const { przyklady } = JSON.parse(
  readFileSync(new URL('../../../research/dane/przyklady-sgu.json', import.meta.url), 'utf8'),
) as { przyklady: Przyklad[] };

const ES = 200_000;
interface Pret { As: number; d: number }
const prostokat = (b: number, h: number): Pasmo[] => [{ y0: 0, y1: h, b }];
const przekroj = (pasma: Pasmo[], prety: Pret[]) => {
  const h = pasma[pasma.length - 1]!.y1;
  return { pasma, h, prety: prety.map(({ As, d }) => ({ As, y: h - d })) };
};
/**
 * Część źródeł mnoży pręty w betonie ściskanym lub niezarysowanym przez αe, a silnik przez αe - 1, bo pręt zajmuje miejsce betonu.
 * Pole powiększone o αe/(αe - 1) odtwarza konwencję źródła bez przełącznika w programie.
 */
const brutto = (alfaE: number, prety: Pret[]): Pret[] => prety.map(({ As, d }) => ({ d, As: (As * alfaE) / (alfaE - 1) }));

/** Belka swobodnie podparta o danym przekroju i materiałach, z jedną sekcją. */
function belka(d: { b: number; h: number; prety: Pret[]; Ecm?: number; fctm: number; L?: number }): { model: Model; sekcja: Sekcja } {
  const projekt = nowyProjekt();
  projekt.przekroj = { ksztalt: 'prostokat', b: d.b, h: d.h };
  projekt.belka.dlugosc = d.L ?? 6;
  projekt.belka.podpory[1]!.x = d.L ?? 6;
  const model = zbudujModel(projekt);
  const sekcja: Sekcja = {
    ...model.sekcje[0]!,
    prety: d.prety.map(({ As, d: wys }, nr) => ({ indeksGrupy: 0, nr, y: d.h - wys, z: 0, srednica: 20, As })),
  };
  return { model: { ...model, beton: { ...model.beton, fctm: d.fctm, Ecm: d.Ecm ?? model.beton.Ecm } }, sekcja };
}

/** Naprężenia w przekroju zarysowanym pod momentem i siłą ściskającą (kNm, kN) w połowie wysokości. */
function naprezenia(pasma: Pasmo[], prety: Pret[], alfaE: number, M: number, N = 0) {
  const p = przekroj(pasma, prety);
  const stan = rownowaga(p, { beton: betonLiniowy(1), stal: stalLiniowa(alfaE) }, -N * 1e3).dlaMomentu(M * 1e6);
  return {
    x: p.h - stan.eps0 / stan.kappa,
    sigma_c: -odksztalcenie(stan, p.h),
    sigmaS: (d: number) => alfaE * odksztalcenie(stan, p.h - d),
  };
}

function rysa(d: { h: number; d: number; b: number; x: number; As: number; c: number; fi: number; sigmaS: number; kt: number; fct: number; alfaE: number }) {
  const ro = d.As / (d.b * wysokoscEfektywna(d));
  const sr_max = rozstawRys({ c: d.c, fi: d.fi, ro, zebrowane: true });
  const d_eps = roznicaOdksztalcen({ epsS: d.sigmaS / ES, kt: d.kt, fctEff: d.fct, ro, alfaE: d.alfaE, Es: ES });
  return { sr_max, d_eps: d_eps * 1000, wk: sr_max * d_eps };
}

type Dane = Record<string, number>;
const ecp71 = (d: Dane): Wyniki => {
  // W 7.1a ściskane są też dolne pręty, bo oś obojętna leży na dolnej krawędzi.
  const dol = { As: d['As']!, d: d['d']! };
  const gora = { As: d['As2']!, d: d['d2']! };
  const wszystkieSciskane = d['N']! > 2000;
  const prety = [...(wszystkieSciskane ? brutto(15, [dol]) : [dol]), ...brutto(15, [gora])];
  const n = naprezenia(prostokat(d['b']!, d['h']!), prety, d['alfa_e']!, d['M']!, d['N']!);
  return { x: n.x, sigma_c: n.sigma_c, sigma_s: n.sigmaS(d['d']!), sigma_s2: n.sigmaS(d['d2']!) };
};

/** Skrzynka ECP 7.2: rozkład naprężeń tuż przed zarysowaniem jest liniowy, z zerem w odległości x od góry. */
const ecp72 = (d: Dane): Wyniki => {
  const [h, x, fct] = [d['h']!, d['x_przed_zarysowaniem']!, d['fct_eff']!];
  const sigma = (y: number) => (fct * (y - x)) / (h - x);
  const gora = d['hf_gora']!;
  const dol = h - d['hf_dol']!;
  const kc_srodnik = kcSrodnika(-sigma((gora + dol) / 2), h, fct);
  const Apolki = d['b_dol']! * d['hf_dol']!;
  const kc_polka = kcPolki(sigma((dol + h) / 2) * Apolki, Apolki, fct);
  return {
    kc_srodnik, kc_polka,
    As_min_srodnik: asMinCzesci(kc_srodnik, d['k']!, fct, (dol - x) * d['b_srodnik']!, d['sigma_s']!),
    As_min_polka: asMinCzesci(kc_polka, d['k']!, fct, Apolki, d['sigma_s']!),
  };
};

const ecp75 = (d: Dane & { warstwy?: Pret[] }): Wyniki => {
  const prety = d.warstwy!;
  const n = naprezenia(prostokat(d['b']!, d['h']!), prety, d['alfa_e']!, d['M']!);
  const dol = prety[0]!.d;
  const sigma_s = n.sigmaS(dol);
  const As = prety.reduce((s, p) => s + p.As, 0);
  return {
    x: n.x, sigma_s,
    ...rysa({ h: d['h']!, b: d['b']!, d: dol, x: n.x, As, c: d['c']!, fi: d['fi']!, sigmaS: sigma_s, kt: d['kt']!, fct: d['fct_eff']!, alfaE: d['alfa_e']! }),
  };
};

/** Belka ECP 7.6 z ugięciem całkowanym z krzywizny. `moment` w kNm, x w m. */
const ecp76 = (d: Dane, moment: (x: number, L: number) => number): Wyniki => {
  const L = d['L']! / 1000;
  const alfaE = d['alfa_e']!;
  const pret = { As: d['As']!, d: d['d']! };
  const { model, sekcja } = belka({ b: d['b']!, h: d['h']!, prety: [pret], fctm: d['fctm']!, L });
  const I = fazaI(przekroj(prostokat(d['b']!, d['h']!), brutto(alfaE, [pret])), alfaE);
  const silnik = odpowiedz(model, sekcja, 'dol', { rodzaj: 'liniowe', alfaE });
  const o = { ...silnik, fazaI: I, Mcr: (d['fctm']! * I.I) / I.yc };
  const krzywizna = (f: (M: number) => number) => calkujKrzywizne(model, model.x.map((x) => f(moment(x, L) * 1e6) * 1000));
  const najwieksze = (w: Float64Array) => w.reduce((a, b) => Math.max(a, b), 0);
  return {
    x_I: d['h']! - I.yc, I_I: I.I, Mcr: o.Mcr / 1e6, x_II: d['h']! - o.fazaII!.yOsi, I_II: o.fazaII!.I,
    v_I: najwieksze(krzywizna((M) => M / (o.Ec * I.I))),
    v: najwieksze(krzywizna((M) => krzywiznaSrednia(o, o.wRysie(M), { beta: d['beta']!, Mrys: M, epsCs: 0 }))),
  };
};

const pelzanieZ = (d: Dane, h0: number, t0: number, t: number, fcm = d['fck']! + 8): Wyniki => {
  const p = pelzanie({ fcm, RH: d['RH']!, h0, t0, t });
  return { h0, t0, phi0: p.phi0, phi_RH: p.phiRH, beta_fcm: p.betaFcm, beta_t0: p.betaT0, beta_H: p.betaH, beta_c: p.betaC, phi: p.phi, phi_90: p.phi };
};

const PRZELICZ: Record<string, (d: Dane & { warstwy?: Pret[]; punkty?: { rho_proc: number; fck: number }[] }) => Wyniki> = {
  'ECP-7.1a': ecp71, 'ECP-7.1b': ecp71, 'ECP-7.1c': ecp71, 'ECP-7.1e': ecp71, 'ECP-7.1f': ecp71,
  'ECP-7.2a': ecp72, 'ECP-7.2b': ecp72,
  'ECP-7.3': (d) => {
    const alfaE = d['alfa_e']!;
    const n = naprezenia(prostokat(d['b']!, d['h']!), [{ As: d['As']!, d: d['d']! }, ...brutto(alfaE, [{ As: d['As2']!, d: d['d2']! }])], alfaE, d['M']!);
    const sigma_s = n.sigmaS(d['d']!);
    return {
      x: n.x, sigma_s,
      ...rysa({ h: d['h']!, b: d['b']!, d: d['d']!, x: n.x, As: d['As']!, c: d['c']!, fi: d['fi']!, sigmaS: sigma_s, kt: d['kt']!, fct: d['fct_eff']!, alfaE }),
    };
  },
  'ECP-7.5-w03': ecp75, 'ECP-7.5-w02': ecp75, 'ECP-7.5-w01': ecp75,
  'ECP-7.6-q': (d) => ecp76(d, (x, L) => (d['q']! * x * (L - x)) / 2),
  'ECP-7.6-P': (d) => ecp76(d, (x, L) => (d['P']! * Math.min(x, L - x)) / 2),
  'ECP-6.15-pelzanie': (d) => pelzanieZ(d, d['h0']!, d['t0']!, d['t']!, d['fcm']!),
  'GRAITEC-pelzanie': (d) => pelzanieZ(d, (d['b']! * d['h']!) / (d['b']! + d['h']!), d['t0']!, Infinity),
  // Wiek 8,961 dnia po korekcie temperatury jest daną: projekt nie opisuje dojrzewania w cieple.
  'DLUBAL-2.2-pelzanie': (d) => pelzanieZ(d, d['h0']!, 8.961, d['t']!),
  'DLUBAL-2.2-skurcz': (d) => {
    const s = skurcz({ fck: d['fck']!, RH: d['RH']!, h0: d['h0']!, ts: d['ts']!, t: d['t']! });
    return { eps_cd0: s.epsCd0 * 1e3, kh: s.kh, eps_cd: s.epsCd * 1e3, eps_ca: s.epsCa * 1e3, eps_cs: s.epsCs * 1e3 };
  },
  'DLUBAL-9.1': (d) => {
    const alfaE = (ES * (1 + d['phi_w_rachunku']!)) / d['Ecm']!;
    const { model, sekcja } = belka({ b: d['b']!, h: d['h']!, prety: [{ As: d['As']!, d: d['d']! }], fctm: d['fctm']!, Ecm: d['Ecm']! });
    const silnik = odpowiedz(model, sekcja, 'dol', { rodzaj: 'liniowe', alfaE });
    // Źródło liczy moment rysujący z przekroju po pełzaniu. Silnik liczy go w chwili obciążenia i dostaje 15,07 zamiast 16,0 kNm.
    const o = { ...silnik, Mcr: (d['fctm']! * silnik.fazaI.I) / silnik.fazaI.yc };
    const M = (d['q_quasi_stale']! * (d['L']! / 1000) ** 2 * 1e6) / 8;
    const epsCs = d['eps_cs']! / 1000;
    const punkt = o.wRysie(M);
    const kappa = krzywiznaSrednia(o, punkt, { beta: d['beta']!, Mrys: M, epsCs });
    return {
      x_I: d['h']! - o.fazaI.yc, x_II: d['h']! - o.fazaII!.yOsi, Mcr: o.Mcr / 1e6,
      sigma_s: ES * odksztalcenie(punkt, d['h']! - d['d']!),
      kappa_I: (M / (o.Ec * o.fazaI.I) + krzywiznaSkurczu(o, epsCs, { yOsi: o.fazaI.yc, I: o.fazaI.I })) * 1e6,
      kappa_II: (punkt.kappa + krzywiznaSkurczu(o, epsCs, o.fazaII!)) * 1e6,
      zeta: zeta(M, o.Mcr, d['beta']!), f: (5 / 48) * d['L']! ** 2 * kappa,
    };
  },
  'WILEY-A1-pelzanie': (d) => pelzanieZ(d, d['h0']!, d['t0']!, d['t']!),
  'WILEY-A1-skurcz': (d) => {
    const w = (t: number) => skurcz({ fck: d['fck']!, RH: d['RH']!, h0: d['h0']!, ts: d['ts']!, t });
    const [koniec, po90] = [w(Infinity), w(d['t']!)];
    return { eps_cd_inf: koniec.epsCd * 1e3, eps_cs_inf: koniec.epsCs * 1e3, eps_cd_90: po90.epsCd * 1e3, eps_cs_90: po90.epsCs * 1e3 };
  },
  'PEDZIWIATR-3': (d) => {
    const alfaE = (ES * (1 + d['phi']!)) / d['Ecm']!;
    const pret = { As: d['As']!, d: d['d']! };
    const { model, sekcja } = belka({ b: d['b']!, h: d['h']!, prety: [pret], fctm: d['fctm']!, Ecm: d['Ecm']! });
    const I = fazaI(przekroj(prostokat(d['b']!, d['h']!), brutto(alfaE, [pret])), alfaE);
    const o = { ...odpowiedz(model, sekcja, 'dol', { rodzaj: 'liniowe', alfaE }), fazaI: I, Mcr: (d['fctm']! * I.I) / I.yc };
    const M = d['M_przeslo']! * 1e6;
    const punkt = o.wRysie(M);
    const sigma_s = ES * odksztalcenie(punkt, d['h']! - d['d']!);
    const x_II = d['h']! - o.fazaII!.yOsi;
    // Współczynnik ugięcia z momentem podporowym, tak jak w źródle, które zaokrągla moment w przęśle do 395 kNm.
    const alfa = (5 / 48) * (1 - d['M_podpora']! / (10 * 395));
    return {
      x_I: d['h']! - I.yc, I_I: I.I, Mcr: o.Mcr / 1e6, x_II, I_II: o.fazaII!.I, zeta: zeta(M, o.Mcr, d['beta']!), sigma_s,
      ...rysa({
        h: d['h']!, b: d['b']!, d: d['d']!, x: x_II, As: d['As']!, c: d['c']!, fi: d['fi']!, sigmaS: sigma_s, kt: d['kt']!, fct: d['fctm']!, alfaE: ES / d['Ecm']!,
      }),
      a: alfa * d['Leff']! ** 2 * krzywiznaSrednia(o, punkt, { beta: d['beta']!, Mrys: M, epsCs: 0 }),
    };
  },
  'PEDZIWIATR-4': (d) => {
    const alfaE = (ES * (1 + d['phi']!)) / d['Ecm']!;
    const pasma = [{ y0: 0, y1: d['h']! - d['hf']!, b: d['bw']! }, { y0: d['h']! - d['hf']!, y1: d['h']!, b: d['bf']! }];
    const pret = { As: d['As']!, d: d['d']! };
    const I = fazaI(przekroj(pasma, brutto(alfaE, [pret])), alfaE);
    const II = fazaII(przekroj(pasma, [pret]), alfaE);
    return { x_I: d['h']! - I.yc, I_I: I.I, Mcr: (d['fctm']! * I.I) / I.yc / 1e6, x_II: d['h']! - II.yOsi, I_II: II.I };
  },
  'JRC-3.3.2-podpora': (d) => rysaZPasem(d),
  'JRC-3.3.2-przeslo': (d) => rysaZPasem(d),
  'GRAITEC-rysa': (d) => {
    const fcm = d['fck']! + 8;
    const alfaE = (ES / (22_000 * (fcm / 10) ** 0.3)) * (1 + (d['phi']! * d['M_quasi']!) / d['M_char']!);
    const n = naprezenia(prostokat(d['b']!, d['h']!), [{ As: d['As']!, d: d['d']! }, ...brutto(alfaE, [{ As: d['As2']!, d: d['d2']! }])], alfaE, d['M_quasi']!);
    const sigma_s = n.sigmaS(d['d']!);
    return {
      alfa_e_dl: alfaE, x: n.x, sigma_s,
      ...rysa({
        h: d['h']!, b: d['b']!, d: d['d']!, x: n.x, As: d['As']!, c: d['c']!, fi: d['fi']!, sigmaS: sigma_s, kt: d['kt']!, fct: d['fctm']!, alfaE: ES / (22_000 * (fcm / 10) ** 0.3),
      }),
    };
  },
  'STRUCT4U-SGU': (d) => {
    const alfaE = ES / d['Ecm']!;
    const { model, sekcja } = belka({ b: d['b']!, h: d['h']!, prety: [{ As: d['As']!, d: d['d']! }], fctm: d['fctm']!, Ecm: d['Ecm']! });
    // Źródło pomija pręty w fazie I.
    const I = fazaI(przekroj(prostokat(d['b']!, d['h']!), []), alfaE);
    const o = { ...odpowiedz(model, sekcja, 'dol', { rodzaj: 'liniowe', alfaE }), fazaI: I, Mcr: (d['fctm']! * I.I) / I.yc };
    const M = d['M']! * 1e6;
    const kappa = krzywiznaSrednia(o, o.wRysie(M), { beta: d['beta']!, Mrys: M, epsCs: 0 });
    return { Mcr: o.Mcr / 1e6, x_II: d['h']! - o.fazaII!.yOsi, I_II: o.fazaII!.I, zeta: zeta(M, o.Mcr, d['beta']!), kappa: kappa * 1e6, EI_sieczna: M / kappa / 1e12 };
  },
  'STRUCT4U-SGN': (d) => {
    const p = przekroj(prostokat(d['b']!, d['h']!), [{ As: d['As']!, d: d['d']! }]);
    const { koniec } = rownowaga(p, {
      beton: betonParabolaProstokat(d['fcd']!, d['eps_c2']! / 1e3, d['eps_cu2']! / 1e3, d['n']!),
      stal: stalDwuliniowa(ES, d['fyd']!, d['fyd']!, 0.05, Infinity),
    }).granica()!;
    return { x_u: p.h - koniec.eps0 / koniec.kappa, M_Rd: koniec.M / 1e6, kappa_u: koniec.kappa * 1e6, eps_s: odksztalcenie(koniec, p.h - d['d']!) * 1e3 };
  },
  'TCC-C10': (d) => Object.fromEntries(d.punkty!.map(({ rho_proc, fck }) =>
    [`rho${rho_proc.toFixed(1)}_C${fck}`, smukloscPodstawowa({ K: d['K']!, fck, ro: rho_proc / 100, roPrim: d['rho2']! })])),
  'JAROMSKA': (d) => {
    const x = d['h']! - fazaII(przekroj(prostokat(d['b']!, d['h']!), [{ As: d['As']!, d: d['d']! }]), d['alfa_e']!).yOsi;
    return rysa({
      h: d['h']!, b: d['b']!, d: d['d']!, x, As: d['As']!, c: d['c_wyprowadzone']!, fi: d['fi']!, sigmaS: d['sigma_s']!, kt: d['kt']!, fct: d['fctm']!, alfaE: d['alfa_e']!,
    });
  },
};

/** Przykłady JRC podają wysokość pasa efektywnego wprost. */
function rysaZPasem(d: Dane): Wyniki {
  const ro = d['As']! / (d['b']! * d['hc_eff']!);
  const sr_max = rozstawRys({ c: d['c']!, fi: d['fi']!, ro, zebrowane: true, k2: d['k2']! });
  const d_eps = roznicaOdksztalcen({ epsS: d['sigma_s']! / ES, kt: d['kt']!, fctEff: d['fct_eff']!, ro, alfaE: d['alfa_e']!, Es: ES });
  return { sr_max, d_eps: d_eps * 1000, wk: sr_max * d_eps };
}

/** Wyniki skryptu mają cztery cyfry znaczące, a dane źródeł zwykle trzy. */
const TOLERANCJA_SKRYPTU = 0.002;
/** Największa odchyłka źródła uznanego za zgodne to 2,05% w JRC-3.3.2-przeslo i wynika z zaokrąglenia do 0,20 mm. */
const TOLERANCJA_ZRODLA = 0.022;

describe('opublikowane przykłady użytkowalności', () => {
  it('żaden przykład nie jest pominięty', () => {
    expect(przyklady.map((p) => p.id).filter((id) => !(id in PRZELICZ))).toEqual([]);
    expect(przyklady).toHaveLength(29);
  });

  it.each(przyklady.map((p) => [p.id, p] as const))('%s', (id, p) => {
    const wynik = PRZELICZ[id]!(p.dane as never);
    const porownaj = (oczekiwane: Wyniki, tolerancja: number, skad: string) => {
      for (const [nazwa, wartosc] of Object.entries(oczekiwane)) {
        expect(wynik[nazwa], `${nazwa} jest liczone`).toBeDefined();
        const odchylka = Math.abs(wynik[nazwa]! / wartosc - 1);
        if (process.env['TABELA']) console.log(`${id};${p.status};${skad};${nazwa};${wartosc};${wynik[nazwa]};${(100 * (wynik[nazwa]! / wartosc - 1)).toFixed(3)}`);
        expect.soft(odchylka, `${nazwa} (${skad}): ${wynik[nazwa]} zamiast ${wartosc}`).toBeLessThan(tolerancja);
      }
    };
    porownaj(p.wynik_wlasny, TOLERANCJA_SKRYPTU, 'skrypt');
    if (p.status === 'zgodny') porownaj(p.wynik_zrodla, TOLERANCJA_ZRODLA, 'źródło');
  });
});
