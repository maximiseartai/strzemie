/** Kształtowniki walcowane z tablic: nazwy, wymiary i dokładny brzeg z zaokrągleniami. */
import { klucze, wymagane } from '../krotki.ts';
import { luk, zamknij, odwrocona, odwroconyLuk, type Kontur, type KrawedzLuku, type XY } from './kontur.ts';
import { WYMIARY_PROFILI } from './profile-dane.ts';

export type IdSerii = keyof typeof WYMIARY_PROFILI;

/** Przedrostek nazwy i to, czym seria jest dla czytającego. */
export const SERIE: Record<IdSerii, { przedrostek: string; nazwa: string }> = {
  IPE: { przedrostek: 'IPE', nazwa: 'Dwuteownik IPE' },
  HEA: { przedrostek: 'HEA', nazwa: 'Dwuteownik HEA' },
  HEB: { przedrostek: 'HEB', nazwa: 'Dwuteownik HEB' },
  IPN: { przedrostek: 'I', nazwa: 'Dwuteownik I (IPN)' },
  UPN: { przedrostek: 'C', nazwa: 'Ceownik C (UPN)' },
  UPE: { przedrostek: 'UPE', nazwa: 'Ceownik UPE' },
  LR: { przedrostek: 'L', nazwa: 'Kątownik równoramienny' },
  LN: { przedrostek: 'L', nazwa: 'Kątownik nierównoramienny' },
  RO: { przedrostek: 'RO', nazwa: 'Rura okrągła' },
  RK: { przedrostek: 'RK', nazwa: 'Rura kwadratowa' },
  RP: { przedrostek: 'RP', nazwa: 'Rura prostokątna' },
};

export type WymiaryProfilu =
  | { readonly rodzaj: 'dwuteownik' | 'ceownik'; readonly h: number; readonly b: number; readonly tw: number; readonly tf: number; readonly r1: number; readonly r2: number; readonly nachylenieProcent: number; readonly xtf: number }
  | { readonly rodzaj: 'katownik'; readonly h: number; readonly b: number; readonly t: number; readonly r1: number; readonly r2: number }
  | { readonly rodzaj: 'ruraOkragla'; readonly h: number; readonly t: number }
  | { readonly rodzaj: 'ruraProstokatna'; readonly h: number; readonly b: number; readonly t: number };

export interface Profil {
  nazwa: string;
  seria: IdSerii;
  wymiary: WymiaryProfilu;
}

function wymiaryZTablicy(seria: IdSerii, nazwa: string, liczby: readonly number[]): WymiaryProfilu {
  const kolejne = liczby.values();
  const nastepny = (): number => wymagane(kolejne.next().value, `wymiar profilu ${nazwa}`);
  const albo = (domyslny: number): number => kolejne.next().value ?? domyslny;

  switch (seria) {
    case 'IPE': case 'HEA': case 'HEB': case 'IPN': {
      const [h, b, tw, tf, r1] = [nastepny(), nastepny(), nastepny(), nastepny(), nastepny()];

      return { rodzaj: 'dwuteownik', h, b, tw, tf, r1, r2: albo(0), nachylenieProcent: albo(0), xtf: albo(b / 4) };
    }

    case 'UPN': case 'UPE': {
      const [h, b, tw, tf, r1] = [nastepny(), nastepny(), nastepny(), nastepny(), nastepny()];

      return { rodzaj: 'ceownik', h, b, tw, tf, r1, r2: albo(0), nachylenieProcent: albo(0), xtf: albo(b / 2) };
    }

    case 'LR': {
      const bok = nastepny();

      return { rodzaj: 'katownik', h: bok, b: bok, t: nastepny(), r1: nastepny(), r2: nastepny() };
    }

    case 'LN':
      return { rodzaj: 'katownik', h: nastepny(), b: nastepny(), t: nastepny(), r1: nastepny(), r2: nastepny() };
    case 'RO':
      return { rodzaj: 'ruraOkragla', h: nastepny(), t: nastepny() };
    case 'RK': {
      const bok = nastepny();

      return { rodzaj: 'ruraProstokatna', h: bok, b: bok, t: nastepny() };
    }

    case 'RP':
      return { rodzaj: 'ruraProstokatna', h: nastepny(), b: nastepny(), t: nastepny() };
    default:
      return seria satisfies never;
  }
}

/** Wszystkie profile, od najmniejszego w serii. */
export const PROFILE: ReadonlyMap<string, Profil> = new Map(klucze(WYMIARY_PROFILI).flatMap((seria) =>
  WYMIARY_PROFILI[seria].trim().split('\n').map((wiersz) => {
    const opis = wiersz.trim();
    const zaRozmiarem = opis.indexOf(' ');
    const nazwa = `${SERIE[seria].przedrostek} ${opis.slice(0, zaRozmiarem)}`;

    return [nazwa, { nazwa, seria, wymiary: wymiaryZTablicy(seria, nazwa, opis.slice(zaRozmiarem + 1).split(' ').map(Number)) }] as const;
  })));

export const profil = (nazwa: string): Profil => wymagane(PROFILE.get(nazwa), `profil ${nazwa}`);

export const profileSerii = (seria: IdSerii): Profil[] => [...PROFILE.values()].filter((p) => p.seria === seria);
/** Połówkę ma sens ciąć tylko z dwuteownika. */
export const jestDwuteownikiem = ({ seria }: Profil): boolean => seria === 'IPE' || seria === 'HEA' || seria === 'HEB' || seria === 'IPN';

interface Wysieg {
  h: number;
  tf: number;
  /** Zaokrąglenie przy środniku i na końcu półki. */
  r1: number;
  r2: number;
  /** Pochylenie wewnętrznej strony półki i odległość od jej końca, w której mierzy się grubość. */
  s: number;
  xtf: number;
}

/**
 * Górna półka w prawo od środnika: od jego ściany w poziomie `x0` do naroża (`x1`, h/2), w kierunku obiegu.
 * Wewnętrzna strona to prosta y = h/2 - t(x), a oba zaokrąglenia są do niej styczne.
 */
function gornaPolka(x0: number, x1: number, { h, tf, r1, r2, s, xtf }: Wysieg): (KrawedzLuku | XY)[] {
  const prosta = (x: number) => h / 2 - tf - (x1 - xtf - x) * s;
  const alfa = Math.atan(s);
  const przySrodniku = { x: x0 + r1, y: prosta(x0 + r1) - r1 * Math.hypot(1, s) };
  const naKoncu = { x: x1 - r2, y: prosta(x1 - r2) + r2 * Math.hypot(1, s) };
  return [
    luk(przySrodniku, r1, Math.PI, -(Math.PI / 2 - alfa)),
    luk(naKoncu, r2, -Math.PI / 2 + alfa, Math.PI / 2 - alfa),
    { x: x1, y: h / 2 },
  ];
}

const wDrugaStrone = (czesci: readonly (KrawedzLuku | XY)[], p: (q: XY) => XY, kat: (a: number) => number): (KrawedzLuku | XY)[] =>
  czesci.map((c) => ('a' in c ? odwroconyLuk({ a: p(c.a), b: p(c.b), luk: { ...c.luk, s: p(c.luk.s), od: kat(c.luk.od), kat: -c.luk.kat } }) : p(c))).reverse();

const wDol = (c: readonly (KrawedzLuku | XY)[]) => wDrugaStrone(c, (q) => ({ x: q.x, y: -q.y }), (a) => -a);

const wLewo = (c: readonly (KrawedzLuku | XY)[]) => wDrugaStrone(c, (q) => ({ x: -q.x, y: q.y }), (a) => Math.PI - a);

const prostokat = (b: number, h: number, r: number): Kontur => zamknij([
  luk({ x: b / 2 - r, y: -h / 2 + r }, r, -Math.PI / 2, Math.PI / 2), luk({ x: b / 2 - r, y: h / 2 - r }, r, 0, Math.PI / 2),
  luk({ x: -b / 2 + r, y: h / 2 - r }, r, Math.PI / 2, Math.PI / 2), luk({ x: -b / 2 + r, y: -h / 2 + r }, r, Math.PI, Math.PI / 2),
]);
export const okrag = (r: number): Kontur => [luk({ x: 0, y: 0 }, r, 0, Math.PI), luk({ x: 0, y: 0 }, r, Math.PI, Math.PI)];

const otwor = (k: Kontur): Kontur => k.toReversed().map((q) => odwrocona(q));

/** @param polowa sama górna połowa dwuteownika, przecięta w środku wysokości */
export function konturyProfilu({ wymiary: w }: Profil, polowa = false): Kontur[] {
  switch (w.rodzaj) {
    case 'dwuteownik': {
      const { h, b, tw, tf, r1, r2, nachylenieProcent, xtf } = w;
      const prawa = gornaPolka(tw / 2, b / 2, { h, tf, r1, r2, s: nachylenieProcent / 100, xtf });
      const gora = [...prawa, ...wLewo(prawa)];
      return [zamknij(polowa ? [{ x: tw / 2, y: 0 }, ...gora, { x: -tw / 2, y: 0 }] : [...gora, ...wDrugaStrone(gora, (q) => ({ x: q.x, y: -q.y }), (a) => -a)])];
    }

    case 'ceownik': {
      const { h, b, tw, tf, r1, r2, nachylenieProcent, xtf } = w;
      const polka = gornaPolka(tw, b, { h, tf, r1, r2, s: nachylenieProcent / 100, xtf });

      return [zamknij([...polka, { x: 0, y: h / 2 }, { x: 0, y: -h / 2 }, ...wDol(polka)])];
    }

    case 'katownik': {
      const { h, b, t, r1, r2 } = w;

      return [zamknij([
        { x: 0, y: 0 }, { x: b, y: 0 }, luk({ x: b - r2, y: t - r2 }, r2, 0, Math.PI / 2),
        luk({ x: t + r1, y: t + r1 }, r1, -Math.PI / 2, -Math.PI / 2), luk({ x: t - r2, y: h - r2 }, r2, 0, Math.PI / 2), { x: 0, y: h },
      ])];
    }

    case 'ruraOkragla':
      return [okrag(w.h / 2), otwor(okrag(w.h / 2 - w.t))];
    case 'ruraProstokatna': {
      const { h, b, t } = w;
      // PN-EN 10210-2: promień zewnętrzny 1,5 grubości, a wewnętrzny równy grubości.
      return [prostokat(b, h, 1.5 * t), otwor(prostokat(b - 2 * t, h - 2 * t, t))];
    }
    default:
      return w satisfies never;
  }
}
