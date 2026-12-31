import { Liczba, podstaw, type Podstawione } from '../liczba.ts';
import type { Obwiednia, Tablica } from '../wyniki.ts';
import { kotwica, przekrojBelki } from './miejsce.ts';
import { momentSciety, momentWPrzekroju, momentyStrefyWLicu } from './podpora-kroki.ts';
import { DOKLADNIE, MOMENT, rozloz, rozpisz, tyleSamo, type ObciazonaBelka, type Skutek } from './skutek-obciazen.ts';
import type { Strona } from './wspolne.ts';

export interface SzukanyMoment extends ObciazonaBelka {
  readonly obwiednia: Pick<Obwiednia, 'Mmin' | 'Mmax'>;
  readonly strona: Strona;
  readonly x: number;
  readonly zasieg_m: number;
  readonly zasieg: Liczba | null;
  readonly MEd: number;
}

export interface MomentZeZrodlami {
  readonly podstawione: Podstawione;
  readonly gdzie: string;
  readonly x: number;
}

function skutkiW({ model, strona }: SzukanyMoment, x: number): readonly Skutek[] {
  const nrStrefy = strona === 'gora' ? model.strefyPodpor.findIndex((s) => x >= s.od - DOKLADNIE && x <= s.do + DOKLADNIE) : -1;
  const strefa = model.strefyPodpor[nrStrefy];
  const gdzie = kotwica(model, x);

  if (!strefa) return [momentWPrzekroju(gdzie, x, strona)];

  return [...(strefa.zasada === 'wierzcholek' ? [momentSciety(nrStrefy, gdzie, x)] : momentyStrefyWLicu(model, nrStrefy, strefa)), momentWPrzekroju(gdzie, x, strona)];
}

function gdzieWypada({ model, obwiednia, strona, x: x0, zasieg_m, MEd }: SzukanyMoment): readonly number[] {
  const wartosci = strona === 'dol' ? obwiednia.Mmax : obwiednia.Mmin.map((M) => -M);

  return [...model.x].filter((x, i) => Math.abs(x - x0) <= zasieg_m + DOKLADNIE && tyleSamo(wartosci[i] ?? Number.NaN, MEd)).toSorted((a, b) => Math.abs(a - x0) - Math.abs(b - x0));
}

function miedzyPunktami(x: Tablica, wartosci: Tablica, v: number): number {
  const [zPrawej, zLewej] = [x.findIndex((q) => q >= v), x.findLastIndex((q) => q <= v)];
  const [a, b, A, B] = [x[zLewej], x[zPrawej], wartosci[zLewej], wartosci[zPrawej]];

  if (a === undefined || b === undefined || A === undefined || B === undefined) return Number.NaN;

  return a === b ? A : A + ((B - A) * (v - a)) / (b - a);
}

function wOdleglosciOdPrzekroju({ model, strona, x, zasieg_m }: SzukanyMoment, zasieg: Liczba, zwrot: 1 | -1): Skutek {
  const znak = strona === 'dol' ? 1 : -1;
  const sprawdzany = kotwica(model, x);
  const wModelu: Skutek['wModelu'] = (m) => ({ sily }) => znak * miedzyPunktami(m.x, sily.M, sprawdzany.wModelu(m) + zwrot * zasieg_m);
  const opis = 'w odległości a_l od sprawdzanego przekroju';

  return { wielkosc: MOMENT, udzial: null, wModelu, przekroj: { gdzie: { ...sprawdzany, opis }, x: x + zwrot * zasieg_m, policzony: Liczba.zRachunku(`Przekrój ${opis}`, x + zwrot * zasieg_m, 'm', [przekrojBelki(model, x, sprawdzany), zasieg]) } };
}

function opisany(szukany: SzukanyMoment, skutek: Skutek): MomentZeZrodlami | null {
  const rozlozony = rozloz(szukany, skutek);
  const rozpisany = tyleSamo(rozlozony.razem, szukany.MEd) ? rozpisz(szukany, rozlozony) : null;

  return rozpisany && skutek.przekroj && { podstawione: podstaw`${rozpisany}`, gdzie: skutek.przekroj.gdzie.opis, x: skutek.przekroj.x };
}

export function momentZeZrodlami(szukany: SzukanyMoment): MomentZeZrodlami | null {
  for (const x of gdzieWypada(szukany)) {
    for (const skutek of skutkiW(szukany, x)) {
      const moment = opisany(szukany, skutek);

      if (moment) return moment;
    }
  }

  const { zasieg } = szukany;

  return zasieg && (opisany(szukany, wOdleglosciOdPrzekroju(szukany, zasieg, -1)) ?? opisany(szukany, wOdleglosciOdPrzekroju(szukany, zasieg, 1)));
}
