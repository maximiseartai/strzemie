import { najcienszaWystarczajaca, scinaniePasma, type PasmoScinane, type WynikScinaniaPasma } from '@strzemie/silnik';
import { scinaniePrzyLinii, type PoliczonaPlyta, type StronaLinii, type StanPlyty } from './plyta.ts';
import type { PretyWarstw } from './przebicie.ts';
import type { Plyta, PodporaPlyty, Punkt } from './schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, zakresNaKrawedzi } from './siatka/index.ts';
import { liniowoZPrzypadkow, naGrubosci, stanyPrzypadkow, type SilyNaPodporach } from './stany.ts';
import { kombinacjeSgn, wysokosciUzyteczne, wytrzymalosci, type PretyNaMetr } from './zbrojenie.ts';

type PodporaLiniowa = Exclude<PodporaPlyty, { rodzaj: 'slup' }>;

type NaKierunki = Readonly<Record<'x' | 'y', number>>;

export interface ScinaniePrzyPodporze {
  readonly podpora: PodporaLiniowa;
  readonly strona: StronaLinii | null;
  readonly miejsce: Punkt;
  readonly srednioNaM: number;
  readonly rozciagane: 'gora' | 'dol' | 'obie';
  readonly As: NaKierunki;
  readonly udzial: NaKierunki;
  readonly mnozniki: readonly number[];
  readonly wynik: WynikScinaniaPasma;
  readonly gruboscBezPretowMm: number | null;
  readonly wykorzystanie: number;
}

interface Pasmo {
  readonly podpora: PodporaLiniowa;
  readonly strona: StronaLinii | null;
}

interface Szczyt {
  readonly v: number;
  readonly s: number;
  readonly szerokosc: number;
}

const NIC_M = 1e-9;

function calka(s: Float64Array, q: Float64Array): (dokad: number) => number {
  const narastajaco = new Float64Array(s.length);

  s.forEach((v, i) => { if (i > 0) narastajaco[i] = (narastajaco[i - 1] ?? 0) + (((q[i] ?? 0) + (q[i - 1] ?? 0)) * (v - (s[i - 1] ?? v))) / 2; });

  return (dokad) => {
    const i = Math.max(1, s.findIndex((v) => v >= dokad - NIC_M));
    const [od, l] = [s[i - 1] ?? 0, (s[i] ?? 0) - (s[i - 1] ?? 0)];
    const t = l > NIC_M ? (dokad - od) / l : 0;
    const [q0, q1] = [q[i - 1] ?? 0, q[i] ?? 0];

    return (narastajaco[i - 1] ?? 0) + l * (q0 * t + ((q1 - q0) * t * t) / 2);
  };
}

export function najwiekszaSrednia(s: Float64Array, q: Float64Array, naSzerokosci: number): Szczyt {
  const [poczatek, koniec] = [s[0] ?? 0, s.at(-1) ?? 0];
  const szerokosc = Math.min(naSzerokosci, koniec - poczatek);
  const I = calka(s, q);
  let naj: Szczyt = { v: 0, s: (poczatek + koniec) / 2, szerokosc };

  for (const v of s) for (const od of [v, v - szerokosc, v - szerokosc / 2]) {
    if (od < poczatek - NIC_M || od + szerokosc > koniec + NIC_M) continue;
    const srednia = (I(od + szerokosc) - I(od)) / szerokosc;

    if (Math.abs(srednia) > Math.abs(naj.v)) naj = { v: srednia, s: od + szerokosc / 2, szerokosc };
  }

  return naj;
}

function reakcjaKrawedzi({ reakcje, naroza }: StanPlyty, { id }: PodporaLiniowa, konce: readonly [Punkt, Punkt]): Float64Array {
  const r = reakcje.find((v) => v.idPodpory === id)?.rozklad;

  if (!r) return new Float64Array(0);
  const q = r.q.slice();
  const swoje = naroza.filter((n) => n.podpory.length === 1 && n.podpory[0] === id && n.R > 0);

  konce.forEach((p, k) => {
    const [i, obok] = k === 0 ? [0, 1] : [q.length - 1, q.length - 2];
    const l = Math.abs((r.s[i] ?? 0) - (r.s[obok] ?? 0)) / 2;
    const R = swoje.filter((n) => Math.hypot(n.miejsce.x - p.x, n.miejsce.y - p.y) < 1e-6).reduce((suma, n) => suma + n.R, 0);

    if (l > NIC_M) q[i] = (q[i] ?? 0) + R / l;
  });

  return q;
}

const poleWarstwy = (q: PretyNaMetr | 'zaGesto' | null): number => (q === null || q === 'zaGesto' ? 0 : q.As);

function geometria(p: Plyta, v: PodporaLiniowa): { readonly miejsce: (s: number) => Punkt; readonly konce: readonly [Punkt, Punkt] } | null {
  if (v.rodzaj === 'linia') {
    const l = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);

    return { miejsce: (s) => ({ x: v.a.x + ((v.b.x - v.a.x) * s) / l, y: v.a.y + ((v.b.y - v.a.y) * s) / l }), konce: [v.a, v.b] };
  }

  const k = krawedzieKsztaltu(p).find((q) => q.id === v.krawedz);

  if (!k) return null;
  const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);

  return { miejsce: (s) => naKrawedzi(k, s), konce: [naKrawedzi(k, od), naKrawedzi(k, dokad)] };
}

const KROK_STYCZNEJ_M = 1e-4;

const PROSTOPADLE = 1 - 1e-6;

interface PoprzekPodpory {
  readonly udzial: NaKierunki;
  readonly d: (p: Pick<Plyta, 'grubosc' | 'zbrojenie'>) => number;
}

function wPoprzek(miejsce: (s: number) => Punkt, s: number): PoprzekPodpory {
  const [p, q] = [miejsce(s - KROK_STYCZNEJ_M), miejsce(s + KROK_STYCZNEJ_M)];
  const l = Math.hypot(q.x - p.x, q.y - p.y);
  const [nx2, ny2] = [((q.y - p.y) / l) ** 2, ((q.x - p.x) / l) ** 2];

  return {
    udzial: { x: nx2 ** 2, y: ny2 ** 2 },
    d: (plyta) => {
      const { x, y } = wysokosciUzyteczne(plyta);

      return nx2 > PROSTOPADLE ? x : ny2 > PROSTOPADLE ? y : Math.min(x, y);
    },
  };
}

function zbrojeniePrzy(v: PodporaLiniowa, prety: PretyWarstw): Pick<ScinaniePrzyPodporze, 'rozciagane' | 'As'> {
  const [gora, dol] = [{ x: poleWarstwy(prety.goraX), y: poleWarstwy(prety.goraY) }, { x: poleWarstwy(prety.dolX), y: poleWarstwy(prety.dolY) }];

  if (v.rodzaj === 'linia' || v.obrot === 'zablokowany') return { rozciagane: 'gora', As: gora };

  if (v.obrot === 'wolny') return { rozciagane: 'dol', As: dol };

  return { rozciagane: 'obie', As: { x: Math.min(gora.x, dol.x), y: Math.min(gora.y, dol.y) } };
}

const NAJWIEKSZE_RO = 0.02;

const CM2_NA_M_W_MM = 0.1;

const SZCZYT_NA_D = 2;

const silyPasma = ({ podpora, strona }: Pasmo, konce: readonly [Punkt, Punkt]) => (policzona: PoliczonaPlyta): SilyNaPodporach => {
  const naSiatce = policzona.podpory.find((v) => v.podpora.id === podpora.id);

  return {
    s: stanyPrzypadkow(policzona)[0]?.reakcje.find((r) => r.idPodpory === podpora.id)?.rozklad?.s ?? new Float64Array(0),
    wKombinacji: liniowoZPrzypadkow(policzona, (stan, mnozniki) => {
      if (strona === null || !naSiatce) return reakcjaKrawedzi(stan, podpora, konce);

      return scinaniePrzyLinii(policzona, naSiatce, stan, mnozniki).find((q) => q.strona === strona)?.rozklad.q ?? new Float64Array(0);
    }),
  };
};

export function scinaniePlyty(w: PoliczonaPlyta, prety: PretyWarstw): ScinaniePrzyPodporze[] {
  const p = w.dokument;
  const kombinacje = kombinacjeSgn(p).map(({ mnozniki }) => mnozniki);
  const { beton: { fck }, fcd, fyk, fyd } = wytrzymalosci(p);
  const beton = { fck, fcd, gammaC: p.parametry.gammaC };

  return p.podpory.flatMap((podpora) => {
    const g = podpora.rodzaj === 'slup' ? null : geometria(p, podpora);

    if (podpora.rodzaj === 'slup' || !g || silyPasma({ podpora, strona: null }, g.konce)(w).s.length < 2) return [];
    const pasma: readonly (StronaLinii | null)[] = podpora.rodzaj === 'linia' ? ['lewa', 'prawa'] : [null];

    const wyniki = pasma.map((strona): ScinaniePrzyPodporze => {
      const sily = silyPasma({ podpora, strona }, g.konce);
      const { rozciagane, As } = zbrojeniePrzy(podpora, prety);

      const najmniejszeD = (h: number): number => Math.min(...Object.values(wysokosciUzyteczne({ ...p, grubosc: h })));

      const najgorsza = (h: number, { s, wKombinacji }: SilyNaPodporach): Szczyt & { readonly mnozniki: readonly number[] } =>
        kombinacje.map((mnozniki) => ({ ...najwiekszaSrednia(s, wKombinacji(mnozniki), (SZCZYT_NA_D * najmniejszeD(h)) / 1e3), mnozniki })).reduce((naj, q) => (Math.abs(q.v) > Math.abs(naj.v) ? q : naj));

      const naj = najgorsza(p.grubosc, sily(w));
      const { udzial, d } = wPoprzek(g.miejsce, naj.s);

      const pasmo = (h: number, v: number): PasmoScinane => {
        const plyta = { ...p, grubosc: h };
        const [wysokosci, dPasma] = [wysokosciUzyteczne(plyta), d(plyta)];

        return { v, h, d: dPasma, ro: Math.min(NAJWIEKSZE_RO, CM2_NA_M_W_MM * ((As.x * udzial.x) / wysokosci.x + (As.y * udzial.y) / wysokosci.y)), beton, fyk, fywd: fyd };
      };

      const wynik = scinaniePasma(pasmo(p.grubosc, naj.v));

      const grubosc = (): number | null => {
        const { przy, granica } = naGrubosci(w, sily);

        return najcienszaWystarczajaca(p.grubosc, (h) => scinaniePasma(pasmo(h, najgorsza(h, przy(h)).v)).samBeton <= granica);
      };

      return { podpora, strona, miejsce: g.miejsce(naj.s), srednioNaM: naj.szerokosc, rozciagane, As, udzial, mnozniki: naj.mnozniki, wynik, gruboscBezPretowMm: wynik.zbrojenie.rodzaj === 'niepotrzebne' ? null : grubosc(), wykorzystanie: wynik.wykorzystanie };
    });

    return [wyniki.reduce((naj, q) => (q.wykorzystanie > naj.wykorzystanie ? q : naj))];
  });
}
