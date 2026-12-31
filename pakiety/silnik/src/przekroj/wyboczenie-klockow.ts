/**
 * Pręt ściskany osiowo o przekroju z klocków, tak jak liczy się go na wytrzymałości: smukłość w dwóch płaszczyznach, smukłość graniczna,
 * a potem wzór Eulera albo prosta Tetmajera-Jasińskiego. To nie jest nośność z normy: nie ma imperfekcji ani współczynników.
 */
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { osieGlowne } from './klocki-kroki.ts';
import type { Zlozony } from './klocki.ts';
import { miejscaDlaCyfr, texKrotko } from '../zapis.ts';

export interface PretSciskany {
  /** m. */
  L: number;
  /** Współczynniki długości wyboczeniowej przy zginaniu wokół osi y (albo 1) i z (albo 2). */
  mi: readonly [number, number];
  /** GPa. */
  E: number;
  /** Granica proporcjonalności i plastyczności, MPa. */
  RH: number;
  Re: number;
}

export interface PlaszczyznaWyboczenia {
  /** Oś, wokół której pręt się zgina. W przekroju bez osi symetrii to osie główne 1 i 2. */
  os: 'y' | 'z' | '1' | '2';
  mi: number;
  /** mm⁴, mm, m. */
  I: number;
  i: number;
  lw: number;
  lambda: number;
}

export interface Wyboczenie {
  plaszczyzny: readonly [PlaszczyznaWyboczenia, PlaszczyznaWyboczenia];
  /** Numer płaszczyzny o większej smukłości: w niej pręt się wyboczy. */
  decyduje: 0 | 1;
  lambdaGr: number;
  wzor: 'euler' | 'tetmajer';
  /** MPa i kN. */
  sigmaKr: number;
  Fkr: number;
}

/** Naprężenie krytyczne przy tej smukłości, MPa. Oba wzory spotykają się w λ_gr, gdzie dają R_H. */
export function naprezenieKrytyczne(lambda: number, { E, RH, Re }: Pick<PretSciskany, 'E' | 'RH' | 'Re'>): number {
  const lambdaGr = smukloscGraniczna(E, RH);
  return lambda >= lambdaGr ? (Math.PI ** 2 * E * 1e3) / lambda ** 2 : Re - ((Re - RH) * lambda) / lambdaGr;
}
export const smukloscGraniczna = (E: number, RH: number): number => Math.PI * Math.sqrt((E * 1e3) / RH);

export function wyboczenieKlockow(p: Pick<Zlozony, 'A' | 'Ix' | 'Iy' | 'Ixy'>, d: PretSciskany): Wyboczenie {
  const glowne = osieGlowne(p);

  const plaszczyzna = (os: PlaszczyznaWyboczenia['os'], I: number, mi: number): PlaszczyznaWyboczenia => {
    const i = Math.sqrt(I / p.A);

    return { os, mi, I, i, lw: mi * d.L, lambda: (mi * d.L * 1e3) / i };
  };

  const [mi1, mi2] = d.mi;
  const plaszczyzny: Wyboczenie['plaszczyzny'] = p.Ixy === 0 ? [plaszczyzna('y', p.Ix, mi1), plaszczyzna('z', p.Iy, mi2)] : [plaszczyzna('1', glowne.I1, mi1), plaszczyzna('2', glowne.I2, mi2)];
  const decyduje = plaszczyzny[1].lambda > plaszczyzny[0].lambda ? 1 : 0;
  const { lambda } = plaszczyzny[decyduje];
  const lambdaGr = smukloscGraniczna(d.E, d.RH);
  const sigmaKr = naprezenieKrytyczne(lambda, d);
  return { plaszczyzny, decyduje, lambdaGr, wzor: lambda >= lambdaGr ? 'euler' : 'tetmajer', sigmaKr, Fkr: (sigmaKr * p.A) / 1e3 };
}

/** Cztery cyfry znaczące, tyle ile na kartce. */
const t = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 4));

/** W centymetrach i kN, jak na kartce. */
export function krokiWyboczenia({ A }: Pick<Zlozony, 'A'>, d: PretSciskany, w: Wyboczenie): Krok[] {
  const { lambda, os } = w.plaszczyzny[w.decyduje];
  const { E, RH, Re } = d;
  const a = A / 100;
  return [
    ...w.plaszczyzny.flatMap((q): Krok[] => [
      {
        symbol: `i_${q.os}`, nazwa: `Promień bezwładności, oś ${q.os}`, opis: 'Mówi, jak daleko od osi leży średnio materiał. Im większy, tym trudniej pręt wygiąć w tę stronę.', ...Z_MECHANIKI, jednostka: 'cm',
        wzor: `i_${q.os} = \\sqrt{\\frac{I_${q.os}}{A}}`, podstawienie: `\\sqrt{\\frac{${t(q.I / 1e4)}}{${t(a)}}}`, wynik: q.i / 10,
      },
      {
        symbol: `\\lambda_${q.os}`, nazwa: `Smukłość, oś ${q.os}`, opis: `Długość wyboczeniowa podzielona przez promień bezwładności. Współczynnik μ zależy od podparcia końców przy zginaniu wokół osi ${q.os}.`, ...Z_MECHANIKI, jednostka: '',
        wzor: `\\lambda_${q.os} = \\frac{\\mu_${q.os}\\,L}{i_${q.os}}`, podstawienie: `\\frac{${t(q.mi)} \\cdot ${t(100 * d.L)}}{${t(q.i / 10)}}`, wynik: q.lambda,
      },
    ]),
    {
      symbol: '\\lambda_{gr}', nazwa: 'Smukłość graniczna', opis: 'Powyżej niej materiał jest jeszcze sprężysty, gdy pręt się wybacza, więc działa wzór Eulera.', ...Z_MECHANIKI, jednostka: '',
      wzor: '\\lambda_{gr} = \\pi\\sqrt{\\frac{E}{R_H}}', podstawienie: `\\pi\\sqrt{\\frac{${t(E * 1e3)}}{${t(RH)}}}`, wynik: w.lambdaGr,
    },
    w.wzor === 'euler' ? {
      symbol: '\\sigma_{kr}', nazwa: 'Naprężenie krytyczne, Euler', opis: `Większa smukłość to λ wokół osi ${os} i jest nie mniejsza niż graniczna. Smukłość wchodzi do wzoru w kwadracie.`, ...Z_MECHANIKI, jednostka: 'MPa',
      wzor: '\\sigma_{kr} = \\frac{\\pi^2 E}{\\lambda^2}', podstawienie: `\\frac{\\pi^2 \\cdot ${t(E * 1e3)}}{${t(lambda)}^2}`, wynik: w.sigmaKr,
    } : {
      symbol: '\\sigma_{kr}', nazwa: 'Naprężenie krytyczne, Tetmajer-Jasiński', opis: `Większa smukłość to λ wokół osi ${os} i jest mniejsza niż graniczna. Euler dałby za dużo, więc bierze się prostą od granicy plastyczności do proporcjonalności.`, ...Z_MECHANIKI, jednostka: 'MPa',
      wzor: '\\sigma_{kr} = R_e - (R_e - R_H)\\,\\frac{\\lambda}{\\lambda_{gr}}', podstawienie: `${t(Re)} - (${t(Re)} - ${t(RH)}) \\cdot \\frac{${t(lambda)}}{${t(w.lambdaGr)}}`, wynik: w.sigmaKr,
    },
    {
      symbol: 'F_{kr}', nazwa: 'Siła krytyczna', opis: 'Najmniejsza siła osiowa, przy której prosty pręt przestaje być stateczny i może się nagle wygiąć w bok. 1 kN/cm² to 10 MPa.', ...Z_MECHANIKI, jednostka: 'kN',
      wzor: 'F_{kr} = \\sigma_{kr}\\,A', podstawienie: `${t(w.sigmaKr / 10)} \\cdot ${t(a)}`, wynik: w.Fkr,
    },
  ];
}
