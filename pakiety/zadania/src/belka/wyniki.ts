/** Wielkości, o które pyta zadanie z belką, i ich zależność od wcześniejszych kroków. Wszystko liczy silnik, tu są tylko nazwy i kolejność. */
import {
  analizuj, bezWymiarowania, silyWPrzedzialach, trzyma, wymiarujZginanie, zbudujModel,
  type Analiza, type Model, type Projekt, type Reakcja, type Wymiarowanie,
} from '@strzemie/silnik';
import type { Obliczenie, PowodOdrzucenia, Wielkosc, Wyniki } from '../element.ts';
import { tenSamUklad } from './geometria.ts';

type Strona = 'dol' | 'gora';
const STRONY: readonly Strona[] = ['dol', 'gora'];
const KONCOWKA = { dol: '', gora: '_podpora' } as const;
/** Mniejsza część największej wartości to zaokrąglenie, a nie wynik. */
const PROG = 1e-3;

export const GRUPY = { statyka: 'Siły bez współczynników', sily: 'Siły obliczeniowe', wymiarowanie: 'Wymiarowanie na zginanie', belka: 'Belka z podanymi prętami' } as const;

function wszystkieWielkosci({ belka: { podpory } }: Projekt): Wielkosc[] {
  const { statyka, sily, wymiarowanie, belka } = GRUPY;
  const strona = (s: Strona): Wielkosc[] => {
    const [k, i, gdzie] = s === 'dol' ? ['', '', 'pręty dolne'] : ['_podpora', ',g', 'pręty górne'];
    return [
      { id: `d${k}`, symbol: s === 'dol' ? 'd' : 'd_g', nazwa: `Wysokość użyteczna, ${gdzie}`, jednostka: 'mm', grupa: wymiarowanie },
      { id: `mi${k}`, symbol: `μ_eff${i}`, nazwa: `Względny moment, ${gdzie}`, jednostka: '', grupa: wymiarowanie },
      { id: `ksi${k}`, symbol: `ξ_eff${i}`, nazwa: `Względna wysokość strefy ściskanej, ${gdzie}`, jednostka: '', grupa: wymiarowanie },
      { id: `dzeta${k}`, symbol: `ζ_eff${i}`, nazwa: `Względne ramię sił, ${gdzie}`, jednostka: '', grupa: wymiarowanie },
      { id: `A_s1${k}`, symbol: `A_s1${i}`, nazwa: `Potrzebne pole prętów, ${gdzie}`, jednostka: 'cm²', grupa: wymiarowanie },
    ];
  };
  return [
    ...podpory.flatMap((p): Wielkosc[] => [
      ...(trzyma(p.wiezy.pion) ? [{ id: `R_${p.id}`, symbol: `R_${p.id}`, nazwa: `Reakcja ${p.id}, dodatnia w górę`, jednostka: 'kN', grupa: statyka }] : []),
      ...(trzyma(p.wiezy.obrot) ? [{ id: `M_${p.id}`, symbol: `M_${p.id}`, nazwa: `Moment podpory ${p.id}, dodatni zgodnie z zegarem`, jednostka: 'kNm', grupa: statyka }] : []),
    ]),
    { id: 'M_max', symbol: 'M_max', nazwa: 'Największy moment, rozciąga dół', jednostka: 'kNm', grupa: statyka },
    { id: 'M_min', symbol: 'M_min', nazwa: 'Najmniejszy moment, ujemny rozciąga górę', jednostka: 'kNm', grupa: statyka },
    { id: 'V_max', symbol: 'V_max', nazwa: 'Największa siła poprzeczna, bez znaku', jednostka: 'kN', grupa: statyka, bezZnaku: true },
    { id: 'M_Ed', symbol: 'M_Ed', nazwa: 'Moment obliczeniowy, rozciągany dół', jednostka: 'kNm', grupa: sily, bezZnaku: true },
    { id: 'M_Ed_podpora', symbol: 'M_Ed,g', nazwa: 'Moment obliczeniowy, rozciągana góra', jednostka: 'kNm', grupa: sily, bezZnaku: true },
    { id: 'V_Ed', symbol: 'V_Ed', nazwa: 'Siła poprzeczna obliczeniowa', jednostka: 'kN', grupa: sily, bezZnaku: true },
    ...STRONY.flatMap(strona),
    { id: 'M_Rd', symbol: 'M_Rd', nazwa: 'Nośność na zginanie, pręty dolne', jednostka: 'kNm', grupa: belka, bezZnaku: true, zPretow: true },
    { id: 'M_Rd_podpora', symbol: 'M_Rd,g', nazwa: 'Nośność na zginanie, pręty górne', jednostka: 'kNm', grupa: belka, bezZnaku: true, zPretow: true },
    { id: 'V_Rd', symbol: 'V_Rd', nazwa: 'Nośność na ścinanie', jednostka: 'kN', grupa: belka, bezZnaku: true, zPretow: true },
    { id: 'w_k', symbol: 'w_k', nazwa: 'Szerokość rysy', jednostka: 'mm', grupa: belka, bezZnaku: true, zPretow: true },
    { id: 'u', symbol: 'u', nazwa: 'Ugięcie', jednostka: 'mm', grupa: belka, bezZnaku: true, zPretow: true },
  ];
}

export function wielkosci(wzor: Projekt): Wielkosc[] {
  const wszystkie = wszystkieWielkosci(wzor);
  const obliczenie = policzZBledem(wzor);
  if (!obliczenie) return wszystkie;
  return wszystkie.filter((w) => obliczenie.wyniki[w.id] !== undefined);
}

export function policz(projekt: Projekt, wzor: Projekt): Obliczenie | { ok: false; powod: PowodOdrzucenia } {
  if (!tenSamUklad(wzor, projekt)) return { ok: false, powod: 'uklad' };
  const wynik = analizuj(projekt);
  if (!wynik.ok) return { ok: false, powod: 'mechanizm' };
  if (!daSieZazbroic(wynik.model, wynik.analiza)) return { ok: false, powod: 'zbrojenie' };
  return obliczenie(wynik.model, wynik.analiza);
}

export function policzZBledem(projekt: Projekt): Obliczenie | null {
  const wynik = analizuj(projekt);
  return wynik.ok ? obliczenie(wynik.model, wynik.analiza) : null;
}

// ---------------------------------------------------------------- czy da się zazbroić

/**
 * Pręty na moment mieszczą się w przekroju po obu stronach, wystarcza zbrojenie pojedyncze, więc każdy student ma te same kroki, a beton nie zmiażdży się od siły
 * poprzecznej, na co strzemiona już nie pomogą. Gdy wzory z zajęć nie pasują do przekroju, liczy się to, czy wytrzyma belka z podanymi prętami.
 */
function daSieZazbroic(model: Model, analiza: Analiza): boolean {
  if (bezWymiarowania(model)) return analiza.sprawdzenia.every((s) => s.grupa !== 'nosnosc' || s.status !== 'przekroczone');
  for (const strona of STRONY) {
    if (momentObliczeniowy(analiza, strona) === undefined) continue;
    const w = wymiarujZginanie(model, analiza, strona);
    if (!w?.prety || w.As2 > 0) return false;
  }
  const { VRdmax, cotTheta } = analiza.nosnosci;
  const { cotThetaMin } = model.projekt.parametry;
  /** Nośność ściskanych ukośnie pasów betonu zależy od kąta i jest największa przy najmniejszym dozwolonym cot θ. */
  const udzial = (cot: number) => cot / (1 + cot * cot);
  return analiza.x.every((_, i) => Math.max(Math.abs(analiza.sgn.Vmin[i]!), Math.abs(analiza.sgn.Vmax[i]!)) <= (VRdmax[i]! * udzial(cotThetaMin)) / udzial(cotTheta[i]!));
}

/** undefined = po tej stronie nic nie jest rozciągane. */
function momentObliczeniowy({ sgn }: Pick<Analiza, 'sgn'>, strona: Strona): number | undefined {
  const [dol, gora] = [Math.max(...sgn.Mmax), -Math.min(...sgn.Mmin)];
  const M = strona === 'dol' ? dol : gora;
  return M > PROG * Math.max(1, dol, gora) ? M : undefined;
}

// ---------------------------------------------------------------- wielkości

function obliczenie(model: Model, analiza: Analiza): Obliczenie {
  const stale = nieZalezneOdKrokow(model, analiza);
  const wymiarowanie = !bezWymiarowania(model);
  const licz = (przyjete: Readonly<Wyniki>, wysokosci: Readonly<Wyniki> = {}): Wyniki => Object.fromEntries(Object.entries({
    ...statyka(model, analiza.reakcje.teraz, przyjete), ...stale,
    ...(wymiarowanie ? { ...zginanie(model, analiza, 'dol', przyjete, wysokosci), ...zginanie(model, analiza, 'gora', przyjete, wysokosci) } : {}),
  }).filter((w): w is [string, number] => w[1] !== undefined));
  const wyniki = licz({});
  return {
    ok: true, wyniki,
    odLiczb: (przyjete) => {
      if (Object.keys(przyjete).length === 0) return [wyniki];
      // Od większego momentu prętów bywa więcej, więc idą w dwa rzędy i d maleje. Kto tego nie zauważył, liczy dalej od swojego d i też liczy dobrze.
      return przyjete.M_Ed === undefined && przyjete.M_Ed_podpora === undefined ? [licz(przyjete)] : [licz(przyjete), licz(przyjete, wyniki)];
    },
  };
}

/** Siły z reakcji i obciążeń, od lewego końca. Gdy student ma inną reakcję, jego momenty wychodzą z niej. */
function statyka(model: Model, reakcje: readonly Reakcja[], przyjete: Readonly<Wyniki>): Partial<Wyniki> {
  const { podpory } = model.projekt.belka;
  const L = model.projekt.belka.dlugosc;
  const wlasne = reakcje.map((r) => ({ ...r, R: przyjete[`R_${r.idPodpory}`] ?? r.R, M: przyjete[`M_${r.idPodpory}`] ?? r.M }));
  const przedzialy = silyWPrzedzialach(model, wlasne);
  const wartosc = (a: readonly number[], t: number) => a.reduceRight((s, v) => s * t + v, 0);
  const koniec = (x: number) => Math.abs(x) < 1e-6 || Math.abs(x - L) < 1e-6;
  const utwierdzony = (x: number) => podpory.some((p) => Math.abs(p.x - x) < 1e-6 && trzyma(p.wiezy.obrot));
  // Na wolnym końcu moment jest zerem. Z błędną reakcją wykres się tam nie domyka, ale nikt nie bierze tego za wynik.
  const M = przedzialy.flatMap((p) => [
    ...p.ekstrema.map((e) => e.M),
    ...[p.od, p.do].filter((x) => !koniec(x) || utwierdzony(x)).map((x) => wartosc(p.M, x - p.od)),
  ]);
  const V = przedzialy.flatMap((p) => [p.od, ...p.zeraV, p.do].map((x) => Math.abs(wartosc(p.V, x - p.od))));
  const [Mmax, Mmin] = [Math.max(0, ...M), Math.min(0, ...M)];
  const prog = PROG * Math.max(Mmax, -Mmin, 1);
  return {
    ...Object.fromEntries(podpory.flatMap((p, i) => {
      const { R, M: utwierdzenia } = reakcje[i]!;
      const trzymane: [string, number][] = [];

      if (trzyma(p.wiezy.pion)) trzymane.push([`R_${p.id}`, R]);

      if (trzyma(p.wiezy.obrot)) trzymane.push([`M_${p.id}`, utwierdzenia]);

      return trzymane;
    })),
    ...(Mmax > prog && { M_max: Mmax }), ...(-Mmin > prog && { M_min: Mmin }), V_max: Math.max(...V),
  };
}

/** Siły obliczeniowe z obwiedni i to, co zależy od prętów w belce. Żaden wcześniejszy krok na nie nie wpływa. */
function nieZalezneOdKrokow({ projekt }: Model, analiza: Analiza): Partial<Wyniki> {
  const { sgn, nosnosci, sprawdzenia } = analiza;
  const warunek = (id: string) => sprawdzenia.find((s) => s.id === id && s.status !== 'nieDotyczy');
  const ugiecia = sprawdzenia.filter((s) => s.id.startsWith('sgu-ugiecie-')).map((s) => s.wartosc);
  const przy = (nosnosc: ArrayLike<number>, momenty: ArrayLike<number>, znak: 1 | -1) => {
    let naj = 0;
    for (let i = 1; i < momenty.length; i++) if (znak * momenty[i]! > znak * momenty[naj]!) naj = i;
    return nosnosc[naj]!;
  };
  const [dol, gora] = STRONY.map((s) => momentObliczeniowy(analiza, s));
  return {
    ...(dol && { M_Ed: dol, M_Rd: przy(nosnosci.MRdDol, sgn.Mmax, 1) }), ...(gora && { M_Ed_podpora: gora, M_Rd_podpora: przy(nosnosci.MRdGora, sgn.Mmin, -1) }),
    V_Ed: Math.max(...sgn.Vmax, ...sgn.Vmin.map((v) => -v)),
    ...(projekt.zbrojenie.strzemiona.length > 0 && { V_Rd: warunek('scinanie')?.granica }),
    w_k: warunek('sgu-rysa')?.wartosc ?? 0, ...(ugiecia.length > 0 && { u: Math.max(...ugiecia) }),
  };
}

/**
 * Kroki wymiarowania po kolei: M_Ed, d, μ, ξ, ζ, A_s1. Każdy bierze liczbę studenta z kroku wcześniejszego, jeżeli jest inna niż poprawna.
 * Moment i wysokość użyteczną dostaje silnik, więc wzory teownika też liczy on, a nie druga kopia tych wzorów.
 */
function zginanie(model: Model, analiza: Analiza, strona: Strona, przyjete: Readonly<Wyniki>, wysokosci: Readonly<Wyniki>): Partial<Wyniki> {
  const k = KONCOWKA[strona];
  const poprawny = momentObliczeniowy(analiza, strona);
  if (poprawny === undefined) return {};
  const M = Math.abs(przyjete[`M_Ed${k}`] ?? poprawny);
  const zMomentem = wymiaruj(model, analiza, strona, M / poprawny);
  if (!zMomentem) return {};
  const d = wysokoscUzyteczna(zMomentem);
  const wlasneD = przyjete[`d${k}`] ?? wysokosci[`d${k}`];
  const w = wlasneD === undefined || Math.abs(wlasneD - d) < 1e-6 ? zMomentem : zWysokoscia(model, analiza, strona, M / poprawny, wlasneD);
  if (!w || w.xiEff === null) return { [`d${k}`]: d };
  const mi = przyjete[`mi${k}`] ?? w.muEff;
  const ksi = mi <= 0.5 ? 1 - Math.sqrt(1 - 2 * mi) : NaN;
  const dzeta = 1 - (przyjete[`ksi${k}`] ?? ksi) / 2;
  // Wysięgi półki teownika mają własne pręty, które od ζ środnika nie zależą.
  const naPolke = 100 * (w.kroki.find((q) => q.symbol === 'A_{s1,1}')?.wynik ?? 0);
  const As1 = w.As2 > 0 ? w.As1 : naPolke + ((w.As1 - naPolke) * w.zetaEff) / (przyjete[`dzeta${k}`] ?? dzeta);
  return { [`d${k}`]: d, [`mi${k}`]: w.muEff, [`ksi${k}`]: ksi, [`dzeta${k}`]: dzeta, [`A_s1${k}`]: As1 / 100 };
}

const wysokoscUzyteczna = (w: Wymiarowanie): number => w.kroki.find((k) => k.symbol === 'd')!.wynik;

/** Wymiarowanie z momentem pomnożonym przez `razy`. */
const wymiaruj = (model: Model, { sgn, sprawdzenia }: Analiza, strona: Strona, razy: number): Wymiarowanie | null =>
  wymiarujZginanie(model, { sprawdzenia, sgn: razy === 1 ? sgn : { ...sgn, Mmax: sgn.Mmax.map((v) => v * razy), Mmin: sgn.Mmin.map((v) => v * razy) } }, strona);

/** Tak grube pręty mieszczą się w jednym rzędzie, więc d zależy tylko od wysokości belki. Na μ, ξ i pole prętów średnica nie wpływa. */
const GRUBE = 40;

/** To samo z podaną wysokością użyteczną: belka jest wyższa albo niższa o tyle, ile brakuje do tego d. null = tak się nie da. */
function zWysokoscia(model: Model, analiza: Analiza, strona: Strona, razy: number, d: number): Wymiarowanie | null {
  const { przekroj, zbrojenie } = model.projekt;
  const licz = (h: number) => (h <= (przekroj.ksztalt === 'teowy' ? przekroj.hf : 0) ? null : wymiaruj(zbudujModel({
    ...model.projekt, przekroj: { ...przekroj, h }, zbrojenie: { ...zbrojenie, prety: zbrojenie.prety.map((g) => (g.polozenie === strona ? { ...g, srednica: GRUBE } : g)) },
  }), analiza, strona, razy));
  const pierwsze = licz(przekroj.h);
  const w = pierwsze && licz(przekroj.h + d - wysokoscUzyteczna(pierwsze));
  return w && Math.abs(wysokoscUzyteczna(w) - d) < 1e-6 ? w : null;
}
