import { bezResztek, pracaWirtualna, przedzialyPreta, type Policzony, type PretModelu, type Rachunek } from '@strzemie/uklady';
import { iloczyn2, silyWezla, wypadkowePreta, type Plaski } from './kartka.ts';
import { obrotPrzekroju } from './przemieszczenie.ts';
import { odPrzyczyn, PRZYCZYNY } from './zadanie.ts';

export interface PracaSily {
  gdzie: string;
  rodzaj: 'sila' | 'moment' | 'ciagle';
  obciazenie: number;
  ruch: number;
  pracaKJ: number;
}

export type RodzajEnergii = 'zginanie' | 'podluzna' | 'skrecanie' | 'scinanie' | 'sprezyny';

export interface PracaUkladu {
  sily: PracaSily[];
  zewnetrznaKJ: number;
  wewnetrznaKJ: number;
  energia: { od: RodzajEnergii; kJ: number }[];
}

const OD_SIL = PRZYCZYNY.indexOf('sily');

const POMIJALNA_CZESC = 1e-4;

const W_PRETACH = ['zginanie', 'podluzna', 'skrecanie', 'scinanie'] as const;

const OSIE_RUCHU = ['u', 'w', 'wbok'] as const;

function naKartke({ osie }: PretModelu, [u, w, wbok]: readonly number[]): Plaski {
  const wzdluz = (k: 0 | 1): number => osie[k]! * u! - osie[3 + k]! * w! + osie[6 + k]! * wbok!;

  return [wzdluz(0), -wzdluz(1)];
}

const zPolowa = (gdzie: string, rodzaj: PracaSily['rodzaj'], obciazenie: number, ruch: number): PracaSily => ({ gdzie, rodzaj, obciazenie, ruch, pracaKJ: (obciazenie * ruch) / 2 });

function skupione(gdzie: string, sila: Plaski, moment: number, ruch: Plaski, obrot: number): PracaSily[] {
  const P = Math.hypot(...sila);

  return [...(P === 0 ? [] : [zPolowa(gdzie, 'sila', P, iloczyn2(sila, ruch) / P)]), ...(moment === 0 ? [] : [zPolowa(gdzie, 'moment', Math.abs(moment), Math.sign(moment) * obrot)])];
}

function rozlozone(wynik: Policzony, { stan }: Rachunek, nr: number): number {
  const { ciagle } = wynik.obciazenia.przypadki[OD_SIL]!.prety[nr] ?? {};

  if (!ciagle) return 0;

  return OSIE_RUCHU.reduce((suma, os, k) => suma + przedzialyPreta(wynik, stan, nr, os).reduce((s, { od, do: dokad, a }, j) => {
    const [q, przyrost, h] = [ciagle[12 * j + k]!, ciagle[12 * j + 6 + k]!, dokad - od];

    return s + a.reduce((c, wsp, i) => c + wsp * h ** (i + 1) * (q / (i + 1) + (przyrost * h) / (i + 2)), 0);
  }, 0), 0);
}

function naPrecie(wynik: Policzony, r: Rachunek, p: PretModelu): PracaSily[] {
  const wypadkowe = wypadkowePreta(p, wynik.obciazenia.granice[p.nr]!, wynik.obciazenia.przypadki[OD_SIL]!.prety[p.nr]!);

  const wMiejscu = (x: number): Plaski => naKartke(p, OSIE_RUCHU.map((os) => {
    const { od, a } = przedzialyPreta(wynik, r.stan, p.nr, os).findLast((q) => q.od <= x + 1e-9)!;

    return a.reduceRight((s, wsp) => s * (x - od) + wsp, 0);
  }));

  return wypadkowe.flatMap((q): PracaSily[] => {
    if (!q.rozlozone) return skupione(p.dane.id, q.sila, q.moment, wMiejscu(q.x), obrotPrzekroju(wynik, r.stan, p.nr, q.x));

    const calka = rozlozone(wynik, r, p.nr);
    const Q = Math.hypot(...q.sila);

    return [{ gdzie: p.dane.id, rodzaj: 'ciagle', obciazenie: Q, ruch: Q === 0 ? 0 : calka / Q, pracaKJ: calka / 2 }];
  });
}

export function pracaUkladu(wynik: Policzony): PracaUkladu {
  const r = odPrzyczyn(wynik, ['sily']);
  const { model } = wynik;

  const wWezlach = model.wezly.flatMap(({ id }, w): PracaSily[] => {
    const [X, Y, M] = silyWezla(wynik, OD_SIL, w);

    return skupione(id, [X, Y], M, [r.stan.ruch[6 * w]!, -r.stan.ruch[6 * w + 1]!], -r.stan.ruch[6 * w + 5]!);
  });

  const wszystkie = [...wWezlach, ...model.prety.flatMap((p) => naPrecie(wynik, r, p))];
  const skala = wszystkie.reduce((s, q) => s + Math.abs(q.pracaKJ), 0);
  const sily = wszystkie.filter((q) => bezResztek(q.pracaKJ, skala) !== 0);

  const { prety, sprezyny, razem } = pracaWirtualna(wynik, OD_SIL, OD_SIL);

  const energia = [...W_PRETACH.map((od) => ({ od, kJ: prety.reduce((s, p) => s + p[od], 0) / 2 })), { od: 'sprezyny' as const, kJ: sprezyny / 2 }].filter((q) => q.kJ > (POMIJALNA_CZESC * razem) / 2);

  return { sily, zewnetrznaKJ: sily.reduce((s, q) => s + q.pracaKJ, 0), wewnetrznaKJ: razem / 2, energia };
}
