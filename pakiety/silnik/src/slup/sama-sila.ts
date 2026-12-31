import { Liczba, podstaw, wpisz, type Dane } from '../liczba.ts';
import type { MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import { zeSladu } from '../sgn/zrodla.ts';
import type { Krok } from '../wyniki.ts';
import type { DaneSlupa, PretySlupa, PrzekrojSlupa } from './dane.ts';
import { najwiekszaSila } from './nosnosc.ts';
import type { GeometriaSlupa } from './przekroj.ts';

const wymiary = (p: Dane<PrzekrojSlupa>): readonly Liczba[] => (p.ksztalt === 'kolo' ? [p.srednica] : [p.b, p.h]);

const rzedy = (p: Dane<PretySlupa>): readonly Liczba[] => (p.uklad === 'okrag' ? [p.liczba, p.srednica] : [p.dol, p.gora, p.przod, p.tyl].flatMap((r) => [r.liczba, r.srednica]));

const ROZNE_PRETY = 'Pręty po obu stronach są różne, więc sama siła w środku przekroju może być trochę mniejsza niż ze wzoru.';

interface Przekroj {
  readonly dane: DaneSlupa;
  readonly g: GeometriaSlupa;
  readonly m: MaterialyGraniczne;
  readonly materialy: readonly Krok[];
}

export function krokSamejSily({ dane, g, m, materialy }: Przekroj, rodzaj: 'sciskanie' | 'rozciaganie', skutek = ''): Krok {
  const { przekroj, zbrojenie } = Liczba.dane(dane);
  const pole = wpisz(Liczba.zRachunku('Pole przekroju', g.A, 'mm²', wymiary(przekroj)), 0);
  const pretow = wpisz(Liczba.zRachunku('Pole prętów', g.As, 'mm²', rzedy(zbrojenie.prety)), 0);
  const fyd = zeSladu(materialy, 'f_{yd}');
  const przySkroceniu = m.Es * m.epsC2;
  const sigma = przySkroceniu < m.fyd ? Liczba.zNormy(przySkroceniu, { norma: 'EC2-1-1:2008', punkt: '3.2.7(4), tabl. 3.1', jednostka: 'MPa' }) : fyd;
  const opis = rodzaj === 'sciskanie' ? 'Tyle przenosi cały przekrój ściskany równomiernie o 2‰. Stal ma przy tym skróceniu najwyżej 400 MPa.' : 'Rozciąganie przenoszą same pręty, bo beton jest zarysowany.';

  return {
    symbol: 'N_{Rd}', nazwa: 'Największa siła', punkt: '6.1(5)', jednostka: 'kN', wynik: najwiekszaSila(g, m, rodzaj),
    opis: [opis, skutek, g.symetria.pion && g.symetria.bok ? '' : ROZNE_PRETY].filter(Boolean).join(' '),
    ...(rodzaj === 'sciskanie'
      ? { wzor: String.raw`N_{Rd} = f_{cd} \cdot (A_c - A_s) + \sigma_s(\varepsilon_{c2}) \cdot A_s`, ...podstaw`${wpisz(zeSladu(materialy, 'f_{cd}'), 2)} \cdot (${pole} - ${pretow}) + ${wpisz(sigma)} \cdot ${pretow}` }
      : { wzor: String.raw`N_{Rd} = f_{yd} \cdot A_s`, ...podstaw`${wpisz(fyd)} \cdot ${pretow}` }),
  };
}
