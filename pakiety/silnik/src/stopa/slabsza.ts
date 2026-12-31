import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy, WKierunkach } from './dane.ts';
import { nosnoscGruntu, type NosnoscGruntu, type Warunki } from './grunt.ts';
import type { KombinacjaStopy, StanPodstawy, WypadkowaPodstawy } from './obciazenia.ts';
import { odporGruntu } from './odpor.ts';
import { cisnienieWody, naprezenieCalkowite, numerWarstwyPod, type Podloze } from './podloze.ts';

export interface FundamentZastepczy {
  readonly strop: number;
  readonly h: number;
  readonly poszerzenie: WKierunkach<number>;
  readonly rzut: WKierunkach<number>;
  readonly ciezarBryly: number;
  readonly wyporBryly: number;
  readonly stopa: DaneStopy;
}

export type NosnoscWarstwy = NosnoscGruntu & { readonly warstwa: number; readonly nazwa: string; readonly zastepczy: FundamentZastepczy };

const POSZERZENIE = {
  punkt: 'metoda fundamentu zastępczego, jak na zajęciach',
  sypki: { plytko: 1 / 3, gleboko: 2 / 3 },
  spoisty: { plytko: 1 / 4, gleboko: 1 / 3 },
} as const;

const ZASIEG_W_SZEROKOSCIACH = 2;

const wPelnychDziesiatkach = (z: number): boolean => Math.abs(z * 10 - Math.round(z * 10)) < 1e-6;

export const nazwaWarstwy = ({ nazwa, zastepczy: { strop } }: Pick<NosnoscWarstwy, 'nazwa' | 'zastepczy'>): string => `${nazwa} na ${pl(strop, wPelnychDziesiatkach(strop) ? 1 : 2)} m`;

export interface WarstwyGlebiej {
  readonly sprawdzane: readonly number[];
  readonly pozaZasiegiem: readonly number[];
}

export function warstwyGlebiej({ stopa }: Pick<DaneStopy, 'stopa'>, podloze: Podloze): WarstwyGlebiej {
  const { glebokosc: D, rodzaj, stopnie: [podstawa] } = stopa;
  const szerokosc = rodzaj === 'lawa' ? podstawa!.B : Math.min(podstawa!.L, podstawa!.B);
  const numery = podloze.warstwy.map((_, nr) => nr).slice(numerWarstwyPod(podloze, D) + 1);
  const wZasiegu = (nr: number): boolean => podloze.warstwy[nr]!.strop <= D + ZASIEG_W_SZEROKOSCIACH * szerokosc;

  return { sprawdzane: numery.filter(wZasiegu), pozaZasiegiem: numery.filter((nr) => !wZasiegu(nr)) };
}

export function fundamentZastepczy(dane: DaneStopy, podloze: Podloze, warstwa: number): FundamentZastepczy {
  const { stopa } = dane;
  const { glebokosc: D, rodzaj, stopnie: [podstawa] } = stopa;
  const { strop } = podloze.warstwy[warstwa]!;
  const h = strop - D;
  const poDrodze = podloze.warstwy.slice(numerWarstwyPod(podloze, D), warstwa);
  const udzial = POSZERZENIE[poDrodze.some(({ spoista }) => spoista) ? 'spoisty' : 'sypki'];
  const wBok = (bok: number): number => h * (h <= bok ? udzial.plytko : udzial.gleboko);
  const poszerzenie = { L: rodzaj === 'lawa' ? 0 : wBok(podstawa!.L), B: wBok(podstawa!.B) };
  const rzut = { L: podstawa!.L + poszerzenie.L, B: podstawa!.B + poszerzenie.B };
  const pole = rzut.L * rzut.B;

  return {
    strop, h, poszerzenie, rzut,
    ciezarBryly: pole * (naprezenieCalkowite(podloze, strop) - naprezenieCalkowite(podloze, D)),
    wyporBryly: pole * (cisnienieWody(podloze, strop) - cisnienieWody(podloze, D)),
    stopa: { ...dane, stopa: { ...stopa, glebokosc: strop, stopnie: [{ ...rzut, h: strop }] } },
  };
}

function naStropieWarstwy({ h, rzut, ciezarBryly, wyporBryly }: FundamentZastepczy, stan: StanPodstawy, gamma: number, doOporu: boolean): StanPodstawy {
  const { H } = stan.slup;

  const przenies = ({ V, M }: WypadkowaPodstawy, bryla: number): WypadkowaPodstawy => {
    const sila = V + gamma * bryla;
    const moment = { L: M.L + H.L * h, B: M.B + H.B * h };
    const e = sila > 0 ? { L: moment.L / sila, B: moment.B / sila } : { L: 0, B: 0 };

    return { V: sila, M: moment, e, odpor: doOporu ? odporGruntu(rzut, sila, e) : null };
  };

  return { ...stan, calkowite: przenies(stan.calkowite, ciezarBryly), efektywne: przenies(stan.efektywne, ciezarBryly - wyporBryly) };
}

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt: POSZERZENIE.punkt });

function krokiZastepczego({ strop, h, poszerzenie, rzut, ciezarBryly }: FundamentZastepczy, { stopa: { glebokosc: D, stopnie: [podstawa] } }: DaneStopy): Krok[] {
  const dzielnik = poszerzenie.B > 0 ? h / poszerzenie.B : 0;

  return [
    krok('h', 'Od spodu stopy do tej warstwy', 'Tyle gruntu rozkłada nacisk na boki.', h, 'm', 'h = z_s - D', `${t(strop)} - ${t(D)}`),
    krok('b', 'Poszerzenie', 'Nacisk rozchodzi się na boki, więc na tej warstwie stoi szerszy fundament. W gruncie spoistym rozchodzi się mniej.', poszerzenie.B, 'm', String.raw`b = \frac{h}{${t(dzielnik, 2)}}`, String.raw`\frac{${t(h)}}{${t(dzielnik, 2)}}`),
    krok('B_z', 'Szerokość fundamentu zastępczego', 'Stopa razem z bryłą gruntu pod nią.', rzut.B, 'm', 'B_z = B + b', `${t(podstawa!.B)} + ${tex(poszerzenie.B, 3)}`),
    ...(poszerzenie.L > 0 ? [krok('L_z', 'Długość fundamentu zastępczego', 'Tak samo w drugim kierunku.', rzut.L, 'm', 'L_z = L + b_L', `${t(podstawa!.L)} + ${tex(poszerzenie.L, 3)}`)] : []),
    krok('G_{bg}', 'Ciężar bryły gruntu', 'Bryła pod stopą też ciąży na tej warstwie.', ciezarBryly, 'kN', String.raw`G_{bg} = L_z \cdot B_z \cdot (\sigma(z_s) - \sigma(D))`, String.raw`${tex(rzut.L, 3)} \cdot ${tex(rzut.B, 3)} \cdot ${tex(ciezarBryly / (rzut.L * rzut.B), 2)}`),
  ];
}

const znakiem = (v: number): string => `${v < 0 ? '-' : '+'} ${tex(Math.abs(v), 1)}`;

function krokiSil({ h, ciezarBryly, wyporBryly }: FundamentZastepczy, { charakterystyczne }: KombinacjaStopy, przeniesiona: KombinacjaStopy, warunki: Warunki, lawa: boolean): Krok[] {
  const ktore = warunki === 'zOdplywem' ? 'efektywne' : 'calkowite';
  const [przed, po] = [charakterystyczne[ktore], przeniesiona.charakterystyczne[ktore]];
  const woda = ktore === 'efektywne' ? wyporBryly : 0;
  const kierunki = lawa ? (['B'] as const) : (['L', 'B'] as const);

  return [
    krok('V_z', 'Siła na stropie warstwy', 'Siła spod stopy razem z ciężarem bryły, wartości charakterystyczne.', po.V, 'kN', woda === 0 ? 'V_z = V_k + G_{bg}' : 'V_z = V_k + G_{bg} - U', `${tex(przed.V, 1)} + ${tex(ciezarBryly, 1)}${woda === 0 ? '' : ` ${znakiem(-woda)}`}`),
    ...kierunki.flatMap((q) => (po.M[q] === 0 ? [] : [
      krok(`M_{z,${q}}`, `Moment na stropie warstwy, kierunek ${q}`, 'Siła pozioma działa teraz na dłuższym ramieniu.', po.M[q], 'kNm', String.raw`M_{z,${q}} = M_{k,${q}} + H_{k,${q}} \cdot h`, String.raw`${tex(przed.M[q], 1)} ${znakiem(charakterystyczne.slup.H[q])} \cdot ${t(h)}`),
      krok(`e_{z,${q}}`, `Mimośród na stropie warstwy, kierunek ${q}`, 'Ciężar bryły zmniejsza mimośród, a siła pozioma go zwiększa.', po.e[q], 'm', String.raw`e_{z,${q}} = \frac{M_{z,${q}}}{V_z}`, String.raw`\frac{${tex(po.M[q], 1)}}{${tex(po.V, 1)}}`),
    ])),
  ];
}

export function nosnoscWarstwy(dane: DaneStopy, podloze: Podloze, warstwa: number, kombinacja: KombinacjaStopy, warunki: Warunki, slad?: Krok[]): NosnoscWarstwy {
  const zastepczy = fundamentZastepczy(dane, podloze, warstwa);

  const przeniesiona: KombinacjaStopy = {
    ...kombinacja,
    charakterystyczne: naStropieWarstwy(zastepczy, kombinacja.charakterystyczne, 1, true),
    obliczeniowe: naStropieWarstwy(zastepczy, kombinacja.obliczeniowe, kombinacja.gammaCiezaru, false),
  };

  slad?.push(...krokiZastepczego(zastepczy, dane), ...krokiSil(zastepczy, kombinacja, przeniesiona, warunki, dane.stopa.rodzaj === 'lawa'));

  return { ...nosnoscGruntu(zastepczy.stopa, podloze, przeniesiona, warunki, slad), warstwa, nazwa: podloze.warstwy[warstwa]!.nazwa, zastepczy };
}

export function nosnoscNajgorsza(dane: DaneStopy, podloze: Podloze, warstwa: number, kombinacja: KombinacjaStopy): NosnoscWarstwy {
  const zOdplywem = nosnoscWarstwy(dane, podloze, warstwa, kombinacja, 'zOdplywem');

  if (podloze.warstwy[warstwa]!.cu === undefined) return zOdplywem;

  const bezOdplywu = nosnoscWarstwy(dane, podloze, warstwa, kombinacja, 'bezOdplywu');

  return bezOdplywu.wytezenie > zOdplywem.wytezenie ? bezOdplywu : zOdplywem;
}
