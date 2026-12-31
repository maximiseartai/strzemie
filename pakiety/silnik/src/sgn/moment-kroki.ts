import { podstaw, type Podstawione } from '../liczba.ts';
import type { Obwiednia } from '../wyniki.ts';
import { kotwica } from './miejsce.ts';
import { momentSciety, momentWPrzekroju, momentyStrefyWLicu } from './podpora-kroki.ts';
import { DOKLADNIE, rozloz, rozpisz, tyleSamo, type ObciazonaBelka, type Skutek } from './skutek-obciazen.ts';
import type { Strona } from './wspolne.ts';

export interface SzukanyMoment extends ObciazonaBelka {
  readonly obwiednia: Pick<Obwiednia, 'Mmin' | 'Mmax'>;
  readonly strona: Strona;
  readonly x: number;
  readonly zasieg_m: number;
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

  return strefa.zasada === 'wierzcholek' ? [momentSciety(nrStrefy, gdzie, x)] : [...momentyStrefyWLicu(model, nrStrefy, strefa), momentWPrzekroju(gdzie, x, strona)];
}

function gdzieWypada({ model, obwiednia, strona, x: x0, zasieg_m, MEd }: SzukanyMoment): readonly number[] {
  const wartosci = strona === 'dol' ? obwiednia.Mmax : obwiednia.Mmin.map((M) => -M);

  return [...model.x].filter((x, i) => Math.abs(x - x0) <= zasieg_m + DOKLADNIE && tyleSamo(wartosci[i] ?? Number.NaN, MEd)).toSorted((a, b) => Math.abs(a - x0) - Math.abs(b - x0));
}

export function momentZeZrodlami(szukany: SzukanyMoment): MomentZeZrodlami | null {
  for (const x of gdzieWypada(szukany)) {
    for (const skutek of skutkiW(szukany, x)) {
      const rozlozony = rozloz(szukany, skutek);
      const rozpisany = tyleSamo(rozlozony.razem, szukany.MEd) ? rozpisz(szukany, rozlozony) : null;

      if (rozpisany && skutek.przekroj) return { podstawione: podstaw`${rozpisany}`, gdzie: skutek.przekroj.gdzie.opis, x: skutek.przekroj.x };
    }
  }

  return null;
}
