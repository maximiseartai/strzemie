import type { ObciazenieUkladu } from './schemat.ts';

export type Pojazd = Extract<ObciazenieUkladu, { rodzaj: 'pojazd' }>;

export interface UstawieniePojazdu {
  readonly pojazd: string;
  readonly polozenieM: number | null;
  readonly wBok: 1 | -1 | null;
  readonly osobneOddzialywanie: boolean;
}

interface Ustawiony {
  readonly pojazd: Pojazd;
  readonly polozenieM: number | null;
  readonly wBok: 1 | -1 | null;
}

const CZESCI_PRETA = 80;

const NAJWIECEJ_OSI_PROWADZACYCH = 3;

const TUZ_PRZY_WEZLE_M = 0.001;

const naMilimetr = (m: number): number => Math.round(m * 1e3) / 1e3;

function* miejscaNaDrodze(dlugosciM: readonly number[]): Generator<number> {
  let od = 0;

  for (const L of dlugosciM) {
    yield* [od, od + TUZ_PRZY_WEZLE_M];

    for (let i = 1; i < CZESCI_PRETA; i++) yield od + (L * i) / CZESCI_PRETA;
    yield od + L - TUZ_PRZY_WEZLE_M;
    od += L;
  }

  yield od;
}

function polozenia({ osie }: Pojazd, dlugosciM: readonly number[]): number[] {
  const prowadzace = osie.toSorted((a, b) => b.P - a.P).slice(0, NAJWIECEJ_OSI_PROWADZACYCH);
  const miejsca = [...miejscaNaDrodze(dlugosciM)];

  return [...new Set(prowadzace.flatMap(({ dx }) => miejsca.map((m) => naMilimetr(m - dx))))];
}

interface NaZmiane {
  readonly wObieStrony: boolean;
}

const pchaWBok = ({ poziome }: Pojazd, { wObieStrony }: NaZmiane): boolean => wObieStrony && poziome !== undefined && poziome.H !== 0;

export const maUstawienia = (o: ObciazenieUkladu, naZmiane: NaZmiane): o is Pojazd => o.rodzaj === 'pojazd' && (o.przejazd || pchaWBok(o, naZmiane));

export function ustawieniaPojazdu(o: Pojazd, dlugosciM: readonly number[], naZmiane: NaZmiane): Ustawiony[] {
  const { poziome } = o;
  const strony = poziome && pchaWBok(o, naZmiane) ? ([1, -1] as const).map((wBok) => ({ wBok, wStrone: { ...o, poziome: { ...poziome, H: wBok * poziome.H } } })) : [{ wBok: null, wStrone: o }];

  return [null, ...(o.przejazd ? polozenia(o, dlugosciM) : [])].flatMap((polozenieM) => strony.map(({ wBok, wStrone }) => ({ wBok, polozenieM, pojazd: { ...wStrone, x: polozenieM ?? o.x } })));
}
