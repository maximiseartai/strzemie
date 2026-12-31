import type { ParametryKombinacji, Sprawdzenie } from '@strzemie/silnik/wspolne';
import { policzBelke, type BelkaStalowa } from './belka.ts';
import { przekrojeSerii, type PrzekrojDwuteowy, type SeriaBelek } from './przekroj.ts';
import { sprawdzeniaBelki, type IdSprawdzeniaStali } from './sprawdzenia.ts';
import { obciazenieBelki, type ObciazenieBelki, type PasStropu } from './strop.ts';

export type BelkaStropowa = Omit<BelkaStalowa, 'przekroj' | 'obliczenioweKNm' | 'charakterystyczneKNm'> & { pas: PasStropu; parametry: ParametryKombinacji };

export interface ProbaProfilu {
  przekroj: PrzekrojDwuteowy;
  belka: BelkaStalowa;
  obciazenie: ObciazenieBelki;
  decyduje: (Sprawdzenie & { id: IdSprawdzeniaStali }) | null;
  spelnia: boolean;
}

interface BelkaZObciazeniem {
  belka: BelkaStalowa;
  obciazenie: ObciazenieBelki;
}

export function belkaZProfilem({ pas, parametry, ...reszta }: BelkaStropowa, przekroj: PrzekrojDwuteowy): BelkaZObciazeniem {
  const obciazenie = obciazenieBelki(pas, przekroj, parametry);
  const { obliczenioweKNm, charakterystyczneKNm } = obciazenie;

  return { obciazenie, belka: { ...reszta, przekroj, obliczenioweKNm, charakterystyczneKNm } };
}

export function probaProfilu(dane: BelkaStropowa, przekroj: PrzekrojDwuteowy): ProbaProfilu {
  const { belka, obciazenie } = belkaZProfilem(dane, przekroj);
  const policzona = policzBelke(belka);

  if (!policzona.ok) return { przekroj, belka, obciazenie, decyduje: null, spelnia: false };
  const sprawdzenia = sprawdzeniaBelki(belka, policzona.wynik);
  const decyduje = sprawdzenia.filter((s) => s.grupa !== 'konstrukcja' || s.status === 'przekroczone').reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));

  return { przekroj, belka, obciazenie, decyduje, spelnia: sprawdzenia.every((s) => s.status !== 'przekroczone') };
}

export interface Dobor {
  wybrany: ProbaProfilu | null;
  zaLekkie: ProbaProfilu[];
}

export function dobierzProfil(dane: BelkaStropowa, serie: readonly SeriaBelek[]): Dobor {
  const odNajlzejszego = serie.flatMap(przekrojeSerii).toSorted((a, b) => a.A - b.A);
  const zaLekkie: ProbaProfilu[] = [];

  for (const przekroj of odNajlzejszego) {
    const proba = probaProfilu(dane, przekroj);

    if (proba.spelnia) return { wybrany: proba, zaLekkie };
    zaLekkie.push(proba);
  }

  return { wybrany: null, zaLekkie };
}
