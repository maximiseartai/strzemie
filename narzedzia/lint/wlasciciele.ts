import type { Uwaga } from './reszta.ts';

interface ZasadaZWlascicielem {
  readonly zasada: string;
  readonly wlasciciel: string;
  readonly zakazane: RegExp;
  readonly zamiast: string;
  readonly wyjatki: ReadonlyMap<string, string>;
}

export const DRUGI_RACHUNEK = 'repo/jeden-wlasciciel';

export const ZASADY: readonly ZasadaZWlascicielem[] = [
  {
    zasada: 'lico podpory, 5.3.2.2(1)',
    wlasciciel: 'pakiety/silnik/src/oparcie.ts',
    zakazane: /\.szerokosc\b[^;,\n]{0,12}\/\s*2000\b|[pP]odpor\w*(?:\[[^\]\n]*\])?!?\.szerokosc\b[^;,\n]{0,12}\/\s*2\b/u,
    zamiast: 'oparcieWModelu, oparcieWProjekcie albo oparcieWPlycie',
    wyjatki: new Map([
      ['pakiety/powierzchnie/src/siatka/index.ts', 'podkładka pod płytą dwukierunkową, bez osi teoretycznej'],
      ['pakiety/silnik/src/sgn/zakotwienie-przegubu.ts', 'dwie części belki dzielą podporę na pół'],
      ['aplikacja/web/src/scena/podpory.ts', 'słup ramy stoi w osi węzła'],
    ]),
  },
  {
    zasada: 'długość podwieszenia, 9.2.5(2) i rys. 9.7',
    wlasciciel: 'pakiety/silnik/src/sgn/podwieszenie.ts',
    zakazane: /\bh \/ 3(?:000)?\b/u,
    zamiast: 'zasiegPodwieszenia_m',
    wyjatki: new Map([['pakiety/metody/src/figury.ts', 'środek ciężkości trójkąta']]),
  },
  {
    zasada: 'czego program nie sprawdza',
    wlasciciel: 'pakiety/edycja/src/zastrzezenia.ts',
    zakazane: /[pP]rogram (?:\S+ ){0,2}nie sprawdza|Liczona \S+,? bez rys/u,
    zamiast: 'zdanie z @strzemie/edycja/zastrzezenia, bo to samo mówi agent',
    wyjatki: new Map(['zakres.ts', 'poza-norma.ts', 'przekroj/kawalki.ts', 'statyka/uwagi-podpor.ts', 'sgn/przestrzennie.ts'].map((plik) => [`pakiety/silnik/src/${plik}`, 'uwaga z silnika, a tę ekran i agent dostają razem z wynikiem'])),
  },
];

const ZRODLA = /^(?:pakiety\/[^/]+|aplikacja\/[^/]+)\/src\/.*\.tsx?$/u;

export function pozaWlascicielem(plik: string, wczytaj: () => string): Uwaga[] {
  if (!ZRODLA.test(plik)) {
    return [];
  }

  const linie = wczytaj().split('\n');

  const obowiazuja = ZASADY.filter(({ wlasciciel, wyjatki }) => plik !== wlasciciel && !wyjatki.has(plik));

  return obowiazuja.flatMap(({ zasada, wlasciciel, zakazane, zamiast }) =>
    linie.flatMap((linia, indeks) =>
      zakazane.test(linia) ? [{ plik, linia: indeks + 1, regula: DRUGI_RACHUNEK, powod: `Zasadę „${zasada}” liczy tylko ${wlasciciel}. Weź ${zamiast}.`, wartosc: 1 }] : [],
    ),
  );
}
