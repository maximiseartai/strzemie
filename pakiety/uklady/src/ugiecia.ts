import type { StanKombinacji } from '@strzemie/silnik';
import { ciagPreta } from './ciagi.ts';
import { miejscePreta } from './obwiednia.ts';
import { najgorszaKombinacja, stanKombinacjiRamy, wKombinacji, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { miejscaZerowe, pochodna, wartosc, type Policzony } from './wyniki.ts';

export type StanUzytkowania = Exclude<StanKombinacji, 'sgn'>;

export const DO_UGIEC = { sgn: 'charakterystyczna', charakterystyczna: 'charakterystyczna', quasiStala: 'quasiStala' } as const satisfies Record<StanKombinacji, StanUzytkowania>;

const POPRZECZNE = ['w', 'wbok'] as const;

type Poprzeczne = (typeof POPRZECZNE)[number];

type WektorGlobalny = readonly [number, number, number];

export interface Ugiecie {
  pret: string;
  xM: number;
  mm: number;
  kierunek: WektorGlobalny;
  wzgledem: 'cieciwa' | 'utwierdzonyKoniec';
}

export interface UgiecieWKombinacji extends Ugiecie {
  kombinacja: KombinacjaRamy;
}

interface Przeslo {
  prety: readonly { nr: number; id: string; od: number; L: number }[];
  dlugosc: number;
  wolny: 'od' | 'do' | null;
}

interface Miejsce {
  nr: number;
  przedzial: number;
  x: number;
}

const PROB_NA_PRECIE = 16;

const NAJWIECEJ_POPRAWEK = 8;

const TO_SAMO_M = 1e-9;

function przesloPreta({ model }: Policzony, pret: string): Przeslo {
  const { uklad, numerPreta } = model;
  let od = 0;

  const prety = ciagPreta(uklad, pret).map((id) => {
    const nr = numerPreta.get(id)!;
    const { L } = model.prety[nr]!;
    const swoj = { nr, id, od, L };
    od += L;

    return swoj;
  });

  const [pierwszy, ostatni] = [model.prety[prety[0]!.nr]!, model.prety[prety.at(-1)!.nr]!];
  const swobodny = (wezel: number) => !uklad.wezly[wezel]!.podpora && model.prety.filter((p) => p.od === wezel || p.do === wezel).length === 1;
  const [wolnyOd, wolnyDo] = [swobodny(pierwszy.od), swobodny(ostatni.do)];

  return { prety, dlugosc: od, wolny: wolnyOd === wolnyDo ? null : wolnyOd ? 'od' : 'do' };
}

const wspolczynniki = ({ przedzialy }: Policzony, { W }: Stan, co: Poprzeczne, { nr, przedzial }: Miejsce): Float64Array => {
  const p = (przedzialy[nr]! + przedzial) * NA_PRZEDZIAL + WIELKOSCI.indexOf(co) * WSPOLCZYNNIKI;

  return W.subarray(p, p + WSPOLCZYNNIKI);
};

const przesuniecie = (rama: Policzony, stan: Stan, co: Poprzeczne, m: Miejsce): number => wartosc(wspolczynniki(rama, stan, co, m), m.x - rama.obciazenia.granice[m.nr]![m.przedzial]!);

interface Odniesienie {
  wartosc: number;
  nachylenie: number;
}

function odniesienie(rama: Policzony, { prety, dlugosc, wolny }: Przeslo, co: Poprzeczne): (stan: Stan) => Odniesienie {
  const [pierwszy, ostatni] = [prety[0]!, prety.at(-1)!];
  const poczatek: Miejsce = { nr: pierwszy.nr, przedzial: 0, x: 0 };
  const koniec: Miejsce = { nr: ostatni.nr, przedzial: rama.obciazenia.granice[ostatni.nr]!.length - 2, x: ostatni.L };

  return (stan) => {
    const [a, b] = [poczatek, koniec].map((m) => przesuniecie(rama, stan, co, m)) as [number, number];

    if (wolny) return { wartosc: wolny === 'do' ? a : b, nachylenie: 0 };

    return { wartosc: a, nachylenie: (b - a) / dlugosc };
  };
}

function szczytWStanie(rama: Policzony, stan: Stan, przeslo: Przeslo, co: Poprzeczne): { miejsce: Miejsce; wartosc: number } {
  const { wartosc: a, nachylenie } = odniesienie(rama, przeslo, co)(stan);
  let naj = { miejsce: { nr: przeslo.prety[0]!.nr, przedzial: 0, x: 0 }, wartosc: 0 };

  for (const { nr, od } of przeslo.prety) {
    const granice = rama.obciazenia.granice[nr]!;

    for (let przedzial = 0; przedzial < granice.length - 1; przedzial++) {
      const [x0, h] = [granice[przedzial]!, granice[przedzial + 1]! - granice[przedzial]!];
      const w = Float64Array.from(wspolczynniki(rama, stan, co, { nr, przedzial, x: x0 }));
      w[0]! -= a + nachylenie * (od + x0);
      w[1]! -= nachylenie;

      for (const t of [0, ...miejscaZerowe(pochodna(w), h), h]) {
        const v = wartosc(w, t);

        if (Math.abs(v) > Math.abs(naj.wartosc) + TO_SAMO_M) naj = { miejsce: { nr, przedzial, x: x0 + t }, wartosc: v };
      }
    }
  }

  return naj;
}

function opisz(rama: Policzony, { wolny }: Przeslo, co: Poprzeczne, { nr, x }: Miejsce, v: number): Ugiecie {
  const { osie, dane } = rama.model.prety[nr]!;
  const [poczatek, znak] = co === 'w' ? [3, -Math.sign(v)] : [6, Math.sign(v)];

  return {
    pret: dane.id, xM: x, mm: 1000 * Math.abs(v), kierunek: [znak * osie[poczatek]! + 0, znak * osie[poczatek + 1]! + 0, znak * osie[poczatek + 2]! + 0],
    wzgledem: wolny ? 'utwierdzonyKoniec' : 'cieciwa',
  };
}

const wieksze = <U extends Ugiecie>(a: U, b: U): U => (b.mm > a.mm * (1 + 1e-9) ? b : a);

export function ugieciePrzesla(rama: Policzony, stan: Stan, pret: string): Ugiecie {
  const przeslo = przesloPreta(rama, pret);

  return POPRZECZNE.map((co) => {
    const { miejsce, wartosc: v } = szczytWStanie(rama, stan, przeslo, co);

    return opisz(rama, przeslo, co, miejsce, v);
  }).reduce(wieksze);
}

const lepsze = <T extends { wartosc: number }>(a: T, b: T): T => (Math.abs(b.wartosc) > Math.abs(a.wartosc) + TO_SAMO_M ? b : a);

export function skrajneUgiecie(r: RamaWKombinacjach, stan: StanUzytkowania, pret: string): UgiecieWKombinacji {
  const przeslo = przesloPreta(r.rama, pret);

  return POPRZECZNE.map((co) => {
    const odCzego = odniesienie(r.rama, przeslo, co);
    const od = new Map(przeslo.prety.map((p) => [p.nr, p.od]));

    const wMiejscu = (miejsce: Miejsce, znak: 1 | -1) => {
      const f = (s: Stan) => {
        const { wartosc: a, nachylenie } = odCzego(s);

        return przesuniecie(r.rama, s, co, miejsce) - a - nachylenie * (od.get(miejsce.nr)! + miejsce.x);
      };

      const { skutek, ...kombinacja } = najgorszaKombinacja(r, stan, (s) => znak * f(s));

      return { miejsce, wartosc: znak * skutek, kombinacja };
    };

    const proby = przeslo.prety.flatMap(({ nr, L }) => Array.from({ length: PROB_NA_PRECIE + 1 }, (_, i) => miejscePreta(r, nr, (L * i) / PROB_NA_PRECIE)));
    let naj = proby.flatMap((m) => [wMiejscu(m, 1), wMiejscu(m, -1)]).reduce(lepsze);

    for (let i = 0; i < NAJWIECEJ_POPRAWEK; i++) {
      const { miejsce } = szczytWStanie(r.rama, stanKombinacjiRamy(r, naj.kombinacja), przeslo, co);
      const nowe = lepsze(naj, wMiejscu(miejsce, naj.wartosc < 0 ? -1 : 1));

      if (nowe === naj) break;
      naj = nowe;
    }

    return { ...opisz(r.rama, przeslo, co, naj.miejsce, naj.wartosc), kombinacja: naj.kombinacja };
  }).reduce(wieksze);
}

export type RuchWezlaCo = 'x' | 'y' | 'z' | 'wokolX' | 'wokolY' | 'wokolZ';

const RUCHY_WEZLA = ['x', 'y', 'z', 'wokolX', 'wokolY', 'wokolZ'] as const satisfies readonly RuchWezlaCo[];

export interface ZakresRuchu {
  min: number;
  max: number;
}

export function zakresRuchuWezla(r: RamaWKombinacjach, stan: StanUzytkowania, wezel: string, co: RuchWezlaCo): ZakresRuchu {
  const i = 6 * r.rama.model.numerWezla.get(wezel)! + RUCHY_WEZLA.indexOf(co);

  const skrajny = (znak: 1 | -1): number => {
    const k = najgorszaKombinacja(r, stan, ({ ruch }) => znak * ruch[i]!);

    return 1000 * wKombinacji(r, k, ({ ruch }) => ruch[i]!) + 0;
  };

  return { min: skrajny(-1), max: skrajny(1) };
}
