import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy, Grunt, WKierunkach } from './dane.ts';
import { nosnoscGruntu, type NosnoscGruntu, type Warunki } from './grunt.ts';
import { CIEZAR_WODY, type KombinacjaStopy, type StanPodstawy, type WypadkowaPodstawy } from './obciazenia.ts';
import { odporGruntu } from './odpor.ts';

type Parametry = Extract<Grunt, { rodzaj: 'parametry' }>;

export type GruntZeSlabsza = Parametry & { slabsza: NonNullable<Parametry['slabsza']> };

export interface FundamentZastepczy {
  readonly h: number;
  readonly poszerzenie: WKierunkach<number>;
  readonly rzut: WKierunkach<number>;
  readonly ciezarBryly: number;
  readonly wyporBryly: number;
  readonly stopa: DaneStopy;
  readonly grunt: Parametry;
}

export type NosnoscSlabszej = NosnoscGruntu & { readonly zastepczy: FundamentZastepczy };

const POSZERZENIE = {
  punkt: 'metoda fundamentu zastępczego, jak na zajęciach',
  sypki: { plytko: 1 / 3, gleboko: 2 / 3 },
  spoisty: { plytko: 1 / 4, gleboko: 1 / 3 },
} as const;

export const maSlabsza = (grunt: Grunt): grunt is GruntZeSlabsza => grunt.rodzaj === 'parametry' && grunt.slabsza !== undefined;

const jestSpoisty = ({ c, cu }: Parametry): boolean => c > 0 || cu !== undefined;

export function fundamentZastepczy(dane: DaneStopy, grunt: GruntZeSlabsza): FundamentZastepczy {
  const { stopa } = dane;
  const { slabsza, woda, ciezar } = grunt;
  const { glebokosc: D, rodzaj, stopnie: [podstawa] } = stopa;
  const pod = grunt.ciezarPod ?? ciezar;
  const strop = Math.max(D, slabsza.strop);
  const h = strop - D;
  const udzial = POSZERZENIE[jestSpoisty(grunt) ? 'spoisty' : 'sypki'];
  const wBok = (bok: number): number => h * (h <= bok ? udzial.plytko : udzial.gleboko);
  const poszerzenie = { L: rodzaj === 'lawa' ? 0 : wBok(podstawa!.L), B: wBok(podstawa!.B) };
  const rzut = { L: podstawa!.L + poszerzenie.L, B: podstawa!.B + poszerzenie.B };
  const pole = rzut.L * rzut.B;
  const wWodzie = woda === undefined ? 0 : Math.max(0, strop - Math.max(woda, D));

  return {
    h, poszerzenie, rzut, ciezarBryly: pole * h * pod, wyporBryly: pole * wWodzie * CIEZAR_WODY,
    stopa: { ...dane, stopa: { ...stopa, glebokosc: strop, stopnie: [{ ...rzut, h: strop }] } },
    grunt: {
      rodzaj: 'parametry', ciezar: (ciezar * D + pod * h) / strop, ciezarPod: slabsza.ciezar, fi: slabsza.fi, c: slabsza.c, ...(slabsza.cu === undefined ? null : { cu: slabsza.cu }), ...(woda === undefined ? null : { woda }),
    },
  };
}

function naStropieSlabszej({ h, rzut, ciezarBryly, wyporBryly }: FundamentZastepczy, stan: StanPodstawy, gamma: number): StanPodstawy {
  const { H } = stan.slup;

  const przenies = ({ V, M }: WypadkowaPodstawy, bryla: number): WypadkowaPodstawy => {
    const sila = V + gamma * bryla;
    const moment = { L: M.L + H.L * h, B: M.B + H.B * h };
    const e = sila > 0 ? { L: moment.L / sila, B: moment.B / sila } : { L: 0, B: 0 };

    return { V: sila, M: moment, e, odpor: odporGruntu(rzut, sila, e) };
  };

  return { ...stan, calkowite: przenies(stan.calkowite, ciezarBryly), efektywne: przenies(stan.efektywne, ciezarBryly - wyporBryly) };
}

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt: POSZERZENIE.punkt });

function krokiZastepczego({ h, poszerzenie, rzut, ciezarBryly }: FundamentZastepczy, { stopa: { stopnie: [podstawa] } }: DaneStopy, grunt: GruntZeSlabsza): Krok[] {
  const dzielnik = poszerzenie.B > 0 ? h / poszerzenie.B : 0;

  return [
    krok('h', 'Od spodu stopy do słabszej warstwy', 'Tyle mocniejszego gruntu rozkłada nacisk na boki.', h, 'm', 'h = z_s - D', `${t(grunt.slabsza.strop)} - ${t(grunt.slabsza.strop - h)}`),
    krok('b', 'Poszerzenie', 'Nacisk rozchodzi się na boki, więc na słabszej warstwie stoi szerszy fundament. W gruncie spoistym rozchodzi się mniej.', poszerzenie.B, 'm', String.raw`b = \frac{h}{${t(dzielnik, 2)}}`, String.raw`\frac{${t(h)}}{${t(dzielnik, 2)}}`),
    krok('B_z', 'Szerokość fundamentu zastępczego', 'Stopa razem z bryłą gruntu pod nią.', rzut.B, 'm', 'B_z = B + b', `${t(podstawa!.B)} + ${tex(poszerzenie.B, 3)}`),
    ...(poszerzenie.L > 0 ? [krok('L_z', 'Długość fundamentu zastępczego', 'Tak samo w drugim kierunku.', rzut.L, 'm', 'L_z = L + b_L', `${t(podstawa!.L)} + ${tex(poszerzenie.L, 3)}`)] : []),
    krok('G_{bg}', 'Ciężar bryły gruntu', 'Bryła pod stopą też ciąży na słabszej warstwie.', ciezarBryly, 'kN', String.raw`G_{bg} = L_z \cdot B_z \cdot h \cdot \gamma`, String.raw`${tex(rzut.L, 3)} \cdot ${tex(rzut.B, 3)} \cdot ${t(h)} \cdot ${t(grunt.ciezarPod ?? grunt.ciezar)}`),
  ];
}

export function nosnoscSlabszej(dane: DaneStopy, grunt: GruntZeSlabsza, kombinacja: KombinacjaStopy, warunki: Warunki, slad?: Krok[]): NosnoscSlabszej {
  const zastepczy = fundamentZastepczy(dane, grunt);

  const przeniesiona: KombinacjaStopy = {
    ...kombinacja,
    charakterystyczne: naStropieSlabszej(zastepczy, kombinacja.charakterystyczne, 1),
    obliczeniowe: naStropieSlabszej(zastepczy, kombinacja.obliczeniowe, kombinacja.gammaCiezaru),
  };

  slad?.push(...krokiZastepczego(zastepczy, dane, grunt));

  return { ...nosnoscGruntu(zastepczy.stopa, zastepczy.grunt, przeniesiona, warunki, slad), zastepczy };
}
