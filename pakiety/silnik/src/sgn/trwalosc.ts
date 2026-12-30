/** Materiały dobrane do warunków: klasa betonu do środowiska (załącznik E), ciągliwość stali do obciążeń (NA.2.4), wiek betonu. */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import type { KlasaDodatkowa, KlasaEkspozycji } from '../schemat.ts';
import type { Krok, Sprawdzenie, Uwaga } from '../wyniki.ts';
import { nieDotyczy, pl, tex, zeroJedynkowe } from './wspolne.ts';

/** Tablica E.1N: najniższa klasa betonu, f_ck w MPa. Tablica nie ma XF4, wartość jest z PN-EN 206, tablica F.1. */
const NAJNIZSZA_KLASA: Record<KlasaEkspozycji | KlasaDodatkowa, readonly [fck: number, klasa: string]> = {
  X0: [12, 'C12/15'], XC1: [20, 'C20/25'], XC2: [25, 'C25/30'], XC3: [30, 'C30/37'], XC4: [30, 'C30/37'],
  XD1: [30, 'C30/37'], XD2: [30, 'C30/37'], XD3: [35, 'C35/45'], XS1: [30, 'C30/37'], XS2: [35, 'C35/45'], XS3: [35, 'C35/45'],
  XF1: [30, 'C30/37'], XF2: [25, 'C25/30'], XF3: [30, 'C30/37'], XF4: [30, 'C30/37'],
  XA1: [30, 'C30/37'], XA2: [30, 'C30/37'], XA3: [35, 'C35/45'],
};

export function klasaBetonuWSrodowisku({ model }: { model: Model }, slad?: Krok[]): Sprawdzenie {
  const { beton28: { fck }, projekt: { srodowisko: { ekspozycja, ekspozycjaDodatkowa = [] } } } = model;
  const klasy = [ekspozycja, ...ekspozycjaDodatkowa];
  const naj = klasy.reduce((a, b) => (NAJNIZSZA_KLASA[b][0] > NAJNIZSZA_KLASA[a][0] ? b : a));
  const [min, klasa] = NAJNIZSZA_KLASA[naj];
  slad?.push({
    symbol: 'f_{ck,min}', punkt: 'zał. E, tabl. E.1N', jednostka: 'MPa', wynik: min,
    opis: `Najsłabszy beton, który chroni stal w klasie ${naj}. Słabszy jest porowaty i szybko przepuszcza wodę, sól albo dwutlenek węgla.`,
    wzor: String.raw`f_{ck,min} = f(${naj})`, podstawienie: tex(min),
  });
  return zeroJedynkowe({
    id: 'klasaBetonu', nazwa: 'Klasa betonu w tym środowisku', grupa: 'konstrukcja', punkt: 'zał. E, tabl. E.1N', warunek: 'min', jednostka: 'MPa',
    wartosc: fck, granica: min, x: null,
    opis: {
      dobrze: `Beton jest dość szczelny w klasie ekspozycji ${klasy.join(', ')}.`,
      zle: `W klasie ekspozycji ${naj} beton musi mieć co najmniej ${klasa}. Zmień klasę betonu.`,
    },
  });
}

/** Najmniejsze wydłużenie stali klasy C przy zerwaniu, załącznik C. Każda stal z tabeli, która je ma, ma też wymagane wzmocnienie k ≥ 1,15. */
const EPS_UK_C = 0.075;

export function klasaStali({ model }: { model: Model }, slad?: Krok[]): Sprawdzenie {
  const { stal, projekt: { obciazenia } } = model;
  const opis = { id: 'klasaStali', nazwa: 'Ciągliwość stali', grupa: 'konstrukcja', punkt: 'NA.2.4, zał. C', warunek: 'min', jednostka: '%' } as const;
  const o = obciazenia.find((q) => q.dzialanie === 'suwnica' || TABELA_ODDZIALYWAN[q.dzialanie].grupa === 'wyjatkowe');
  if (!o) return nieDotyczy({ ...opis, opis: 'Stali klasy C wymagają dopiero obciążenia dynamiczne i wyjątkowe.' });
  slad?.push({
    symbol: String.raw`\varepsilon_{uk}`, punkt: opis.punkt, jednostka: '%', wynik: stal.epsUk * 100,
    opis: `O tyle pręt się wydłuża, zanim się zerwie. Klasa C ma co najmniej 7,5%. Stal ${stal.gatunek}.`,
    wzor: String.raw`\varepsilon_{uk} \ge 7{,}5\%`, podstawienie: tex(stal.epsUk * 100),
  });
  return zeroJedynkowe({
    ...opis, wartosc: stal.epsUk * 100, granica: EPS_UK_C * 100, x: null,
    opis: {
      dobrze: 'Pręty wydłużą się dużo przed zerwaniem, więc uderzenie ich nie zerwie nagle.',
      zle: `„${o.nazwa || TABELA_ODDZIALYWAN[o.dzialanie].nazwa}” to obciążenie dynamiczne albo wyjątkowe, a przy takim pręty muszą być z ciągliwej stali klasy C. Wybierz B500SP albo B500C.`,
    },
  });
}

/** Przed trzecim dniem norma nie podaje wzoru, tylko każe zbadać próbki. */
const DZIEN_WZORU = 3;

export function uwagiMlodegoBetonu({ beton, beton28, projekt: { srodowisko: { wiekObciazenia: wiek } } }: Model): Uwaga[] {
  if (beton === beton28) return [];
  const tresc = `Beton obciążony po ${pl(wiek)} dniach ma dopiero ${pl((100 * beton.fcm) / beton28.fcm)}% wytrzymałości: f_ck = ${pl(beton.fck, 1)} zamiast ${pl(beton28.fck)} MPa. Nośności, rysy i ugięcie są policzone dla takiego betonu.`;
  return [wiek < DZIEN_WZORU
    ? { poziom: 'ostrzezenie', pole: 'srodowisko.wiekObciazenia', tresc: `${tresc} Przed 3. dniem norma każe sprawdzić wytrzymałość na próbkach.` }
    : { poziom: 'informacja', pole: 'srodowisko.wiekObciazenia', tresc }];
}
