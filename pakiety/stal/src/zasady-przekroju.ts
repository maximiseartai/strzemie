import type { GatunekStali } from './gatunki.ts';
import { poleScinania, wysokoscSrodnika } from './nosnosc.ts';
import { poleWspolpracujace } from './pole-wspolpracujace.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import { klasaPrzySile, type Klasa } from './klasa.ts';
import { krzywaWyboczeniaWPionie } from './wyboczenie.ts';
import { krzywaWyboczeniaWBok, type KrzywaWyboczenia } from './wychylenie.ts';

export const jestZamkniety = ({ rodzaj }: Pick<PrzekrojStalowy, 'rodzaj'>): boolean => rodzaj === 'ruraProstokatna' || rodzaj === 'ruraOkragla';

export const plastycznieZSila = ({ rodzaj }: Pick<PrzekrojStalowy, 'rodzaj'>): boolean => rodzaj === 'dwuteownik' || jestZamkniety({ rodzaj });

export type PolaScinania = Record<'z' | 'y', number>;

export function polaScinania(p: PrzekrojStalowy): PolaScinania {
  switch (p.rodzaj) {
    case 'dwuteownik': return { z: poleScinania(p), y: p.A - wysokoscSrodnika(p) * p.tw };
    case 'ceownik': return { z: p.A - 2 * p.b * p.tf + (p.tw + p.r) * p.tf, y: p.A - wysokoscSrodnika(p) * p.tw };
    case 'ruraProstokatna': return { z: (p.A * p.h) / (p.b + p.h), y: (p.A * p.b) / (p.b + p.h) };
    case 'ruraOkragla': return { z: (2 * p.A) / Math.PI, y: (2 * p.A) / Math.PI };
    case 'katownik': return { z: p.h * p.t, y: p.b * p.t };
    case 'pelny': return { z: p.A, y: p.A };
    case 'podany': return { z: p.AvZ, y: p.AvY };
    default: return p satisfies never;
  }
}

export interface NaprezeniaSkrecania {
  wPasie: number;
  wSrodniku: number;
  odSpaczenia: number;
}

export function naprezeniaSkrecania(p: PrzekrojStalowy, { swobodne, spaczeniowe }: { swobodne: number; spaczeniowe: number }): NaprezeniaSkrecania {
  const [Tt, Tw] = [Math.abs(swobodne), Math.abs(spaczeniowe)];

  switch (p.rodzaj) {
    case 'dwuteownik': return { wPasie: (Tt * p.tf) / p.It, wSrodniku: (Tt * p.tw) / p.It, odSpaczenia: (Tw * p.b ** 2 * (p.h - p.tf)) / (16 * p.Iw) };
    case 'ceownik': return { wPasie: (Tt * p.tf) / p.It, wSrodniku: (Tt * p.tw) / p.It, odSpaczenia: (1.5 * Tw) / ((p.h - p.tf) * p.b * p.tf) };

    case 'ruraProstokatna': {
      const wSciance = Tt / p.wskaznikSkrecania;

      return { wPasie: wSciance, wSrodniku: wSciance, odSpaczenia: 0 };
    }

    case 'ruraOkragla': return { wPasie: (Tt * p.h) / (2 * p.It), wSrodniku: (Tt * p.h) / (2 * p.It), odSpaczenia: 0 };
    case 'katownik': return { wPasie: (Tt * p.t) / p.It, wSrodniku: (Tt * p.t) / p.It, odSpaczenia: 0 };
    case 'pelny':
    case 'podany': return { wPasie: (Tt * Math.min(p.b, p.h)) / p.It, wSrodniku: (Tt * Math.min(p.b, p.h)) / p.It, odSpaczenia: 0 };
    default: return p satisfies never;
  }
}

export function naprezenieBimomentu(p: PrzekrojStalowy, bimoment: number): number {
  if (p.rodzaj === 'dwuteownik') return Math.abs(bimoment) / (p.h - p.tf) / ((p.tf * p.b ** 2) / 6);

  return p.rodzaj === 'ceownik' ? (Math.abs(bimoment) * p.wycinkowa) / p.Iw : 0;
}

export interface ZSilaPodluzna {
  MNy: number;
  MNz: number;
  alfa: number;
  beta: number;
}

const NAJWIEKSZY_WYKLADNIK = 6;

export function zSilaPodluzna(p: PrzekrojStalowy, { n: zadane, MyRd, MzRd, najmniej }: { n: number; MyRd: number; MzRd: number; najmniej: number }): ZSilaPodluzna {
  const n = Math.min(1, zadane);

  switch (p.rodzaj) {
    case 'ruraProstokatna': {
      const [aw, af] = [Math.min(0.5, (p.A - 2 * p.b * p.t) / p.A), Math.min(0.5, (p.A - 2 * p.h * p.t) / p.A)];
      const wykladnik = 1.13 * n ** 2 >= 1 ? NAJWIEKSZY_WYKLADNIK : Math.min(NAJWIEKSZY_WYKLADNIK, 1.66 / (1 - 1.13 * n ** 2));
      const zostaje = Math.max(najmniej, 1 - n);

      return { MNy: MyRd * Math.min(1, zostaje / (1 - 0.5 * aw)), MNz: MzRd * Math.min(1, zostaje / (1 - 0.5 * af)), alfa: wykladnik, beta: wykladnik };
    }

    case 'ruraOkragla': {
      const zostaje = Math.max(najmniej, 1 - n ** 1.7);

      return { MNy: MyRd * zostaje, MNz: MzRd * zostaje, alfa: 2, beta: 2 };
    }

    case 'dwuteownik': {
      const a = Math.min(0.5, (p.A - 2 * p.b * p.tf) / p.A);

      return { MNy: MyRd * Math.min(1, Math.max(najmniej, 1 - n) / (1 - 0.5 * a)), MNz: MzRd * (n <= a ? 1 : Math.max(najmniej, 1 - ((n - a) / (1 - a)) ** 2)), alfa: 2, beta: Math.max(1, 5 * n) };
    }

    case 'ceownik':
    case 'katownik':
    case 'pelny':
    case 'podany': return { MNy: MyRd, MNz: MzRd, alfa: 1, beta: 1 };
    default: return p satisfies never;
  }
}

export function krzyweWyboczenia(p: PrzekrojStalowy, gatunek: GatunekStali): Record<'y' | 'z', KrzywaWyboczenia> {
  switch (p.rodzaj) {
    case 'dwuteownik': return { y: krzywaWyboczeniaWPionie(p, gatunek), z: krzywaWyboczeniaWBok(p, gatunek) };
    case 'ruraProstokatna':
    case 'ruraOkragla': { const krzywa = gatunek === 'S460' ? 'a0' : 'a';

      return { y: krzywa, z: krzywa }; }

    case 'katownik': return { y: 'b', z: 'b' };
    case 'ceownik':
    case 'pelny': return { y: 'c', z: 'c' };
    case 'podany': return { y: 'd', z: 'd' };
    default: return p satisfies never;
  }
}

const ZGINANIE = { y: { sciskajacaN: 0, zginaWPionie: true, zginaWBok: false }, z: { sciskajacaN: 0, zginaWPionie: false, zginaWBok: true } } as const;

export function czescWskaznika(p: PrzekrojStalowy, fy: number, os: 'y' | 'z'): number {
  if (p.rodzaj === 'dwuteownik' || klasaPrzySile(p, fy, ZGINANIE[os]).klasa !== 4) return 1;
  const { srodnik, pas } = poleWspolpracujace(p, fy);

  return Math.min(srodnik.rho, pas.rho);
}

export const wskaznikW = (p: PrzekrojStalowy, klasa: Klasa, { fy, os }: { fy: number; os: 'y' | 'z' }): number => {
  if (klasa <= 2) return os === 'y' ? p.WplY : p.WplZ;

  return (os === 'y' ? p.WelY : p.WelZ) * (klasa === 4 ? czescWskaznika(p, fy, os) : 1);
};
