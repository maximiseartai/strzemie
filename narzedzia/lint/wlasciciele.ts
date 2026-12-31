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
    zasada: 'które obciążenia zmienne działają razem, PN-EN 1990, 6.4.3.2, i PN-EN 1991-1-1, 3.3.2(1)',
    wlasciciel: 'pakiety/silnik/src/statyka/kombinacje.ts',
    zakazane: /\bgammaQ\b.*\bpsi0\b|\bpsi0\b.*\bgammaQ\b/u,
    zamiast: 'najgorszyUkladStanu albo wyborSzkodliwych',
    wyjatki: new Map([
      ['pakiety/powierzchnie/src/zbrojenie.ts', 'wypisuje każdy układ do kratownicy, a zgodność z właścicielem sprawdza kombinacje.test.ts'],
      ['pakiety/strop/src/zebranie.ts', 'tabela pokazuje osobno 6.10a i 6.10b, a zgodność z właścicielem sprawdza zebranie.test.ts'],
      ['pakiety/silnik/src/statyka/tablice.ts', 'tablice mają jedno obciążenie zmienne, więc nie ma czego łączyć'],
    ]),
  },
  {
    zasada: 'pozycje otwartego menu stoją pod palcem',
    wlasciciel: 'aplikacja/web/src/ui/Menu.tsx',
    zakazane: /<Menu\.(?:Popup|Positioner|Portal)\b/u,
    zamiast: 'ListaMenu',
    wyjatki: new Map(),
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
      zakazane.test(linia) ? [{ plik, linia: indeks + 1, regula: DRUGI_RACHUNEK, powod: `Zasady „${zasada}” pilnuje tylko ${wlasciciel}. Weź ${zamiast}.`, wartosc: 1 }] : [],
    ),
  );
}
