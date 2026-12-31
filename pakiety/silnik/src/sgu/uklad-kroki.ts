import { Liczba, podstaw, wpisz, zrodlaKroku } from '../liczba.ts';
import { jestZPrawej, kotwica, przebuduj, stacjaW } from '../sgn/miejsce.ts';
import { rozloz, rozpisz, type ObciazonaBelka } from '../sgn/skutek-obciazen.ts';
import { skutekWStacji, type SilaWStacji } from '../sgn/skutek-w-stacji.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { opisUkladu } from '../statyka/opis-ukladu.ts';
import { ramaPrzypadkow } from '../statyka/zrodla-ramy.ts';
import type { Krok } from '../wyniki.ts';
import { pl } from '../zapis.ts';
import type { StanUzytkowy } from './uklady.ts';

export interface UkladUzytkowy extends ObciazonaBelka {
  readonly stan: StanUzytkowy;
  readonly mnozniki: Float64Array;
  readonly i: number;
}

function skladniki(uklad: UkladUzytkowy, co: SilaWStacji) {
  const rozlozony = rozloz(uklad, skutekWStacji(uklad, uklad.i, co), uklad.mnozniki);

  return { razem: rozlozony.razem, czlon: rozpisz(uklad, rozlozony) ?? wpisz(Liczba.przyjeta('W tym układzie obciążenia nic tu nie dają', 0, rozlozony.skutek.wielkosc.jednostka), 0) };
}

export function krokiUkladu(uklad: UkladUzytkowy, slad: Krok[]): void {
  const { model, przypadki, mnozniki, stan, i } = uklad;
  const char = stan === 'charakterystyczna';
  const moment = skladniki(uklad, 'M');

  slad.push({
    symbol: 'M', punkt: char ? 'EN 1990, 6.5.3 (6.14b)' : 'EN 1990, 6.5.3 (6.16b)', jednostka: 'kNm', wynik: moment.razem,
    opis: `Moment w x = ${pl(model.x[i] ?? Number.NaN, 2)} m w układzie, który decyduje. ${opisUkladu(model, przypadki, mnozniki)}`,
    wzor: char ? String.raw`M = \sum M_G + M_{Q,1} + \sum \psi_0 \cdot M_{Q,i}` : String.raw`M = \sum M_G + \sum \psi_2 \cdot M_{Q,i}`, ...podstaw`${moment.czlon}`,
  });

  if (model.przestrzen?.bok) {
    const wBok = skladniki(uklad, 'Mbok');
    slad.push({ symbol: 'M_z', punkt: 'EN 1990, 6.5.3', jednostka: 'kNm', wynik: wBok.razem, opis: 'Moment w bok w tym samym układzie i miejscu.', wzor: String.raw`M_z = \sum \psi \cdot M_{k}`, ...podstaw`${wBok.czlon}` });
  }

  if (model.przestrzen?.N) {
    const N = skladniki(uklad, 'N');
    slad.push({ symbol: 'N', punkt: 'EN 1990, 6.5.3', jednostka: 'kN', wynik: N.razem, opis: 'Siła podłużna w tym samym układzie i miejscu, dodatnia rozciąga.', wzor: String.raw`N = \sum \psi \cdot N_{k}`, ...podstaw`${N.czlon}` });
  }
}

function odZarysowania(przypadki: readonly Przypadek[], mnozniki: Float64Array, i: number): number {
  return przypadki.reduce((suma, { poRysach }, k) => suma + (mnozniki[k] ?? 0) * (poRysach?.odObciazeniaKNm.poLatach[i] ?? 0) + (poRysach?.zCalejRamy?.odSkurczuKNm[i] ?? 0), 0);
}

export function krokMomentuPoRysach({ model, przypadki, mnozniki, i }: UkladUzytkowy, poRysach_kNm: number, slad: Krok[]): void {
  const sprezysty = slad.find((k) => k.symbol === 'M');

  if (!sprezysty || !przypadki.some((p) => p.poRysach)) return;
  const [M, gdzie, zPrawej] = [Liczba.zKroku(sprezysty), kotwica(model, model.x[i] ?? Number.NaN), jestZPrawej(model, i)];

  const zmiana = Liczba.prostoZDanych('Zmiana momentu po zarysowaniu ramy', poRysach_kNm - sprezysty.wynik, 'kNm', () => ramaPrzypadkow(przypadki)?.coZmieniaPoRysach((projekt, nowe) => {
    const inny = przebuduj(model, projekt);

    return odZarysowania(nowe, mnozniki, stacjaW(inny, gdzie.wModelu(inny), zPrawej));
  }) ?? []);

  slad.push({
    symbol: String.raw`M_{rys}`, punkt: '5.4(3)', jednostka: 'kNm', wynik: poRysach_kNm,
    opis: 'Zarysowany pręt jest bardziej podatny, więc część momentu przechodzi tam, gdzie rama pękła mniej. Program bierze sztywność każdego rygla i słupa po zarysowaniu, z pełzaniem i skurczem, i szuka momentów, przy których węzły znów do siebie pasują.',
    wzor: String.raw`M_{rys} = M + \Delta M`, ...podstaw`${wpisz(M, 2)} + (${wpisz(zmiana, 2)})`,
  });
}

export function krokZUtwierdzenia(M_kNm: number, nadPodpora: Krok, slad: Krok[]): void {
  const przyjety = zrodlaKroku(nadPodpora) ? Liczba.zKroku(nadPodpora) : Liczba.zRachunku('Moment przyjęty nad podporą', nadPodpora.wynik, 'kNm', () => []);

  slad.push({
    symbol: 'M', punkt: '5.3.2.2(3)', jednostka: 'kNm', wynik: M_kNm, opis: 'Do rys i naprężeń bierze się ten sam moment co do nośności, tylko z tą kombinacją. Tu decyduje 65% pełnego utwierdzenia.',
    wzor: String.raw`M = -M_{\text{podp}}`, ...podstaw`-${wpisz(przyjety, 2)}`,
  });
}
