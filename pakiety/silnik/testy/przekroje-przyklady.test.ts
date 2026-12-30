/**
 * Opublikowane przykłady przekrojów innych niż prostokąt, research/dane/przyklady-przekroje.json.
 *
 * Oczekiwana wartość to wynik źródła w tolerancji z rekordu. Tam, gdzie rekord wskazuje błąd źródła, bierzemy niezależne
 * obliczenie w Pythonie, a gdzie źródło odbiega od normy, wynik wg normy. Zbrojenie sprawdzamy odwrotnie: to ze źródła
 * musi dać nośność równą sile, na którą je dobrano.
 */
import { describe, expect, it } from 'vitest';
import dane from '../../../research/dane/przyklady-przekroje.json' with { type: 'json' };
import { geometriaPrzekroju, naprezeniaStyczne, type Geometria, type Krok, type Przekroj } from '../src/index.ts';
import { nosnoscScinania, nosnoscSkrecania, polaczeniePolki, silaWSciance, stykiPolek } from '../src/sgn/index.ts';
import { zbrojenieMinimalne } from '../src/sgu/rysy.ts';
import { stanPrzekroju } from '../src/sgu/stan-przekroju.ts';
import { przekrojTestowy } from './przekroj-testowy.ts';

type Liczby = Record<string, number>;
interface Przyklad {
  id: string;
  ksztalt: string;
  dane: Liczby;
  wynik_zrodla: Liczby;
  obliczenie_wlasne: Liczby;
  wynik_wg_normy?: Liczby;
  bledy_zrodla: Record<string, string>;
  tolerancja_proc: number;
}
const PRZYKLADY = dane.przyklady as unknown as Przyklad[];

/** Każde pominięcie ma powód, żeby żadna wartość nie zniknęła po cichu. */
const POMINIETE: Record<string, string> = {
  'BE9-4-rura': 'przekrój pierścieniowy jest poza zakresem programu',
  'BE9-5-teowy/J_cm4': 'źródło podaje J z MES, a program zna tylko J prostokątów do podziału momentu',
  'BE9-6-dwuteowy/J_cm4': 'jak wyżej',
  'BE9-7-skrzynka/J_cm4': 'źródło podaje J z MES, a program liczy skrzynkę wzorem Bredta, który sprawdzamy osobno',
  'BE9-9-skrzynka/J_cm4': 'jak wyżej',
  'SOF-25-skrzynka/As_lewa': 'suma z As_T, które źródło liczy z A_k większego, niż pozwala 6.3.2(1). Składniki sprawdzamy osobno',
  'SOF-25-skrzynka/As_prawa': 'jak wyżej, różnica zamiast sumy',
};

const IN = 25.4;

function przekroj({ ksztalt, dane: d, id }: Przyklad): Przekroj {
  const m = (klucz: string) => d[klucz] ?? d[`${klucz}_cal`]! * IN;
  switch (ksztalt) {
    case 'teowy': return { ksztalt: 'teowy', bw: d.bw!, h: d.h!, bf: d.bf!, hf: d.hf!, polka: 'gora' };
    case 'teowy_odwrocony': return { ksztalt: 'teowy', bw: m('bw'), h: m('h'), bf: m('bf'), hf: m('hf'), polka: 'dol' };
    case 'trapezowy': return { ksztalt: 'trapezowy', bg: d.b_gora!, bd: d.b_dol!, h: d.h! };
    case 'dwuteowy':
      if (id.startsWith('NCD')) {
        const h = ['h_gora', 'skos_gora', 'h_srodnik', 'skos_dol', 'h_dol'].reduce((s, k) => s + m(k), 0);
        return { ksztalt: 'dwuteowy', h, bw: m('bw'), bg: m('b_gora'), hg: m('h_gora'), skosG: m('skos_gora'), bd: m('b_dol'), hd: m('h_dol'), skosD: m('skos_dol') };
      }
      // Katalog podaje tylko pola półek, więc wysokość dźwigara jest dowolna.
      if (id.startsWith('CON')) return { ksztalt: 'dwuteowy', h: 1500, bw: d.B3!, bg: d.B1!, hg: d.H1!, skosG: d.H2!, bd: d.B2!, hd: d.H5!, skosD: d.H4! };
      if (d.t) return { ksztalt: 'dwuteowy', h: d.h!, bw: d.t, bg: d.b!, hg: d.t, bd: d.b!, hd: d.t, skosG: 0, skosD: 0 };
      return { ksztalt: 'dwuteowy', h: d.h!, bw: d.bw!, bg: d.bg!, hg: d.hg!, bd: d.bd!, hd: d.hd!, skosG: 0, skosD: 0 };
    case 'skrzynkowy': {
      const t = d.t ?? d.t_min;
      // Pochyłe ścianki skrzynki ACI zastępujemy pionowymi o średniej szerokości. Pole i obwód zostają.
      const b = d.b ?? (d.t_min ? (d.b_gora! + d.b_dol!) / 2 : d.b_dol!);
      const plyta = d.t_pozioma ?? d.hf ?? t;
      return {
        ksztalt: 'skrzynkowy', b, h: d.h!, tw: d.tw ?? t!, tg: d.h_gora ?? plyta!, td: d.h_dol ?? plyta!,
        wspornik: d.t_min || !d.b_gora ? 0 : (d.b_gora - d.b_dol!) / 2,
      };
    }
    default: throw new Error(`Nieznany kształt ${ksztalt}`);
  }
}

/** τ po obu stronach styku półki: w środniku i w półce. */
function naStyku(p: Przyklad, y: number): [number, number] {
  const { model, sekcja } = przekrojTestowy(przekroj(p));
  const punkty = naprezeniaStyczne(model, sekcja, { M: 0, V: p.dane.V_kN!, T: 0 }, false).rozklad.filter((q) => Math.abs(q.y - y) < 1e-9);
  expect(punkty).toHaveLength(2);
  const [a, b] = punkty.map((q) => q.tau) as [number, number];
  return [Math.max(a, b), Math.min(a, b)];
}

/** Wielkości, które program liczy dla danego przykładu, pod nazwami ze źródła. */
function policz(p: Przyklad, zrodlo: Liczby): Liczby {
  const { id, dane: d } = p;
  if (id === 'ACI-9.5-nosnosc') return skrzynkaAci(d, zrodlo);
  const P = przekroj(p);
  const g = geometriaPrzekroju(P);
  const wynik: Liczby = {
    A: g.A, yc: g.yc, I: g.I, y_od_gory: g.h - g.yc, W_dol: g.I / g.yc, I_cm4: g.I / 1e4,
    A_cal2: g.A / IN ** 2, yc_cal: g.yc / IN, I_cal4: g.I / IN ** 4,
  };
  if (P.ksztalt === 'dwuteowy') {
    wynik.A_polka_gorna = g.nad(P.h - P.hg - P.skosG).A;
    wynik.A_polka_dolna = g.A - g.nad(P.hd + P.skosD).A;
  }
  if (d.V_kN && !d.T_kNm) {
    const { model, sekcja } = przekrojTestowy(P);
    const { najwieksze } = naprezeniaStyczne(model, sekcja, { M: 0, V: d.V_kN, T: 0 }, false);
    const tau = (y: number) => (d.V_kN! * 1e3 * g.S(y)) / (g.I * g.szerokosc(y));
    Object.assign(wynik, { tau_max: najwieksze.tau, y_tau_max: najwieksze.y, tau_os: tau(g.yc), tau_120_pod_osia: tau(g.yc - 120) });
    if ('tau_polka' in zrodlo) [wynik.tau_srodnik, wynik.tau_polka] = naStyku(p, id === 'DUN-Z1-dwuteowy' ? d.hd! : d.h! - (d.hf ?? d.hg)!);
  }
  if (d.M_kNm && !d.dx) {
    const { model, sekcja } = przekrojTestowy(P);
    const { beton } = stanPrzekroju(model, sekcja, d.M_kNm, { rodzaj: 'liniowe', alfaE: 1 }, false);
    Object.assign(wynik, { sigma_dol: beton[0]!.sigma, sigma_gora: -beton.at(-1)!.sigma, sigma_max: Math.max(...beton.map((q) => Math.abs(q.sigma))) });
  }
  if (id === 'HK-3.16-teowy') Object.assign(wynik, podzialNaProstokaty(g, d.T_kNm!));
  if (P.ksztalt === 'skrzynkowy') {
    const { Ak, uk, tef, rury } = g.rury(d.c_osi ?? 1e3)[0]!;
    Object.assign(wynik, { Ak, uk, tef, u: rury[0]!.u, J_Bredt_cm4: g.rury(0)[0]!.rury[0]!.J / 1e4 });
    if (id === 'ACI-9.5-geometria') wynik.A = rury[0]!.A;
  }
  if (id === 'ECP-7.2-zbrojenie-minimalne') Object.assign(wynik, minimumSkrzynki(P, d));
  if (id === 'ECP-6.6-skrzynka') Object.assign(wynik, skrzynkaEcp(P, d, zrodlo));
  if (id === 'SOF-25-skrzynka') Object.assign(wynik, plytaSkrzynki(P, d));
  if (id === 'SOF-10-teowy') Object.assign(wynik, polkaTeowego(P, d));
  return wynik;
}

function podzialNaProstokaty(g: Geometria, T: number): Liczby {
  const [, A, B] = g.rury(0);
  const suma = (w: typeof A) => w!.rury.reduce((s, r) => s + r.J, 0);
  const udzial = (czesc: string) => B!.udzialy[B!.rury.findIndex((r) => r.czesc === czesc)]!;
  return { J_podzial_A: suma(A), J_podzial_B: suma(B), T_polka: T * udzial('gora'), T_srodnik: T * udzial('srodnik') };
}

function minimumSkrzynki(P: Przekroj, d: Liczby): Liczby {
  const { model, sekcja } = przekrojTestowy(P);
  const slad: Krok[] = [];
  zbrojenieMinimalne({ ...model, beton28: { ...model.beton28, fctm: d.fct_eff! }, stal: { ...model.stal, fyk: d.sigma_s! } }, sekcja, 'dol', slad);
  const [plyta, scianki] = slad.map((k) => k.wynik);
  return { As_plyta_dolna: plyta!, As_scianka: scianki! / 2 };
}

/** Ramię sił w źródle to odległość osi płyt, więc d dobieramy tak, żeby 0,9·d dało to samo. */
function skrzynkaEcp(P: Przekroj, { V_kN: V, T_kNm: T, nu_fcd, fyd }: Liczby, z: Liczby): Liczby {
  const zbuduj = (asw: number, cotTheta: number | null) => przekrojTestowy(P, {
    nuFcd: nu_fcd!, fyd: fyd!, parametry: { cotTheta, cotThetaMax: 2.5 },
    dol: [{ As: 1e5, y: 0 }], gora: [{ As: 1e5, y: 1450 }], strzemiona: { Asw: 2000 * asw, Asw1: 1000 * asw, rozstaw: 1000 },
  });
  const pion = zbuduj(z.Asw_s_pion!, null);
  const v = nosnoscScinania(pion.model, pion.sekcja, { VEd: V!, MEd: 0, TEd: T! });
  const przy45 = zbuduj(1, 1);
  const Vi = silaWSciance(nosnoscSkrecania(pion.model, pion.sekcja, 1).rury[0]!, V!, T!);
  const poziom = zbuduj(z.Asw_s_poziom!, null);
  const prety = przekrojTestowy(P, { fyd: fyd!, dol: [{ As: z.Asl! / 2, y: 0 }], gora: [{ As: z.Asl! / 2, y: 1450 }] });
  return {
    V_scianka_kN: Vi, cot_theta: v.cotTheta,
    VRdmax_scianka_kN: nosnoscScinania(przy45.model, przy45.sekcja, { VEd: V!, MEd: 0, TEd: 0 }).VRdmax / 2,
    Asw_s_pion: (z.Asw_s_pion! * Vi) / (v.VRds / 2),
    Asw_s_poziom: (z.Asw_s_poziom! * T!) / nosnoscSkrecania(poziom.model, poziom.sekcja, z.cot_theta!).TRdsStrzemiona,
    Asl: (z.Asl! * T!) / nosnoscSkrecania(prety.model, prety.sekcja, z.cot_theta!).TRdsPodluzne,
  };
}

function skrzynkaAci(d: Liczby, z: Liczby): Liczby {
  const cot = (stopnie: number) => 1 / Math.tan((stopnie * Math.PI) / 180);
  const wspolne = { nuFcd: d.nu! * d.alfa_cw! * d.fcd!, fyd: d.fyd! };
  const wynik: Liczby = {};
  // b i h z A_k i u_k źródła: (b - t)(h - t) = A_k, 2(b + h - 2t) = u_k.
  const polowa = d.uk! / 2;
  const krotszy = (polowa - Math.sqrt(polowa ** 2 - 4 * d.Ak!)) / 2;
  const t = d.tef!;
  const rura: Przekroj = { ksztalt: 'skrzynkowy', b: polowa - krotszy + t, h: krotszy + t, tw: t, tg: t, td: t, wspornik: 0 };
  for (const kat of [45, 35, 22]) {
    const As = z[`Asl_${kat}`]! / 2;
    const s = przekrojTestowy(rura, { ...wspolne, dol: [{ As, y: 60 }], gora: [{ As, y: rura.h - 60 }], strzemiona: { Asw: 2 * z.Asw1_s_45!, Asw1: z.Asw1_s_45!, rozstaw: 1 } });
    const n = nosnoscSkrecania(s.model, s.sekcja, cot(kat));
    wynik[`TRdmax_${kat}`] = n.TRdmax;
    wynik[`Asl_${kat}`] = (z[`Asl_${kat}`]! * d.T_kNm!) / n.TRdsPodluzne;
    if (kat === 45) wynik.Asw1_s_45 = (z.Asw1_s_45! * d.T_kNm!) / n.TRdsStrzemiona;
    const h = d.z! / 0.9 + 100;
    const v = przekrojTestowy({ ...rura, tw: d.bw! / 2, h }, {
      ...wspolne, parametry: { cotTheta: cot(kat) }, dol: [{ As: 1000, y: 100 }], strzemiona: { Asw: 1, Asw1: 1, rozstaw: 1 },
    });
    wynik[`VRdmax_${kat}`] = nosnoscScinania(v.model, v.sekcja, { VEd: 1, MEd: 1, TEd: 0 }).VRdmax;
  }
  return wynik;
}

/** ν·f_cd, przy którym najmniejsze zbrojenie wypada dokładnie dla kąta przyjętego w źródle. */
const nuDlaKata = (v: number, cot: number): number => v * (cot + 1 / cot);

function plytaSkrzynki(P: Przekroj, d: Liczby): Liczby {
  const g = geometriaPrzekroju(P);
  const { Ak } = g.rury(0)[0]!;
  const v = (d.dF_kN! * 1e3) / (d.hf! * d.dx!);
  const { model, sekcja } = przekrojTestowy(P, { fyd: d.fyd!, nuFcd: nuDlaKata(v, d.cot_theta!) });
  const styk = stykiPolek(model, sekcja, 'dol').find((s) => s.rodzaj === 'sciskana')!;
  const n = polaczeniePolki(model, { VEd: (d.dF_kN! * styk.calosc) / styk.zaStykiem, z: d.dx!, styk })!;
  const { skrecanie } = naprezeniaStyczne(model, sekcja, { M: 0, V: 0, T: d.T_kNm! }, true);
  const plyta = skrecanie.find((s) => s.od.y === s.do.y)!;
  return { Ak, v_Ed: n.vEd, As_V: n.AsfNaS * 10, tau_T: plyta.tau, As_T: (plyta.q / (d.fyd! * d.cot_theta!)) * 10 };
}

function polkaTeowego(P: Przekroj, d: Liczby): Liczby {
  const { model } = przekrojTestowy(P, { nuFcd: d.nu_fcd! });
  const n = polaczeniePolki(model, { VEd: (d.M_kNm! * 1e3) / d.dx!, z: d.z! })!;
  const naOdcinku = (v: number) => (v * d.hf! * d.dx!) / 1e3;
  // Program podaje v_Rd,max przy 45°, a źródło przy swoim kącie.
  return { v_Ed: n.vEd, dF_kN: naOdcinku(n.vEd), VRdmax_kN: naOdcinku((2 * n.vRdmax) / (d.cot_theta! + 1 / d.cot_theta!)) };
}

const powod = (id: string, klucz: string) => POMINIETE[id] ?? POMINIETE[`${id}/${klucz}`];

describe('przykłady z literatury', () => {
  it('wszystkie 27 rekordów ma zadanie albo powód pominięcia, a każdy powód do czegoś się odnosi', () => {
    expect(PRZYKLADY).toHaveLength(27);
    const klucze = PRZYKLADY.flatMap((p) => [p.id, ...Object.keys(p.wynik_zrodla).map((k) => `${p.id}/${k}`)]);
    expect(Object.keys(POMINIETE).filter((k) => !klucze.includes(k))).toEqual([]);
  });

  for (const p of PRZYKLADY) {
    const wielkosci = Object.keys(p.wynik_zrodla);
    for (const k of wielkosci.filter((w) => powod(p.id, w))) it.skip(`${p.id}/${k}: ${powod(p.id, k)}`, () => {});
    const liczone = wielkosci.filter((w) => !powod(p.id, w));
    if (liczone.length === 0) continue;
    it(`${p.id}: ${liczone.join(', ')}`, () => {
      const wynik = policz(p, p.wynik_zrodla);
      const wgNormy = p.id === 'SOF-25-skrzynka' ? p.wynik_wg_normy! : {};
      for (const k of liczone) {
        const oczekiwane = wgNormy[k] ?? (k in p.bledy_zrodla ? p.obliczenie_wlasne[k]! : p.wynik_zrodla[k]!);
        expect(wynik[k], k).toBeDefined();
        expect(Math.abs(wynik[k]! / oczekiwane - 1) * 100, `${k}: ${wynik[k]} zamiast ${oczekiwane}`).toBeLessThanOrEqual(p.tolerancja_proc);
      }
    });
  }
});
