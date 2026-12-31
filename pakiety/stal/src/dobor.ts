import type { ParametryKombinacji, Sprawdzenie } from '@strzemie/silnik/wspolne';
import { policzBelke, type BelkaStalowa } from './belka.ts';
import { przekrojeSerii, type PrzekrojDwuteowy, type SeriaBelek } from './przekroj.ts';
import { sprawdzeniaBelki, type IdSprawdzeniaStali } from './sprawdzenia.ts';
import { obciazenieBelki, stropNaBelce, type ObciazenieBelki, type SkladnikObciazenia } from './obciazenie.ts';

export type BelkaBezProfilu = Omit<BelkaStalowa, 'przekroj' | 'obliczenioweKNm' | 'charakterystyczneKNm'> & { skladniki: readonly SkladnikObciazenia[]; parametry: ParametryKombinacji };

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

export function belkaZProfilem({ skladniki, parametry, ...reszta }: BelkaBezProfilu, przekroj: PrzekrojDwuteowy): BelkaZObciazeniem {
  const obciazenie = obciazenieBelki(skladniki, przekroj, parametry);
  const { obliczenioweKNm, charakterystyczneKNm } = obciazenie;

  const strop = stropNaBelce(obciazenie.skladniki);

  return { obciazenie, belka: { ...reszta, przekroj, obliczenioweKNm, charakterystyczneKNm, ...(strop && { strop }) } };
}

export function probaProfilu(dane: BelkaBezProfilu, przekroj: PrzekrojDwuteowy): ProbaProfilu {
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

export function dobierzProfil(dane: BelkaBezProfilu, serie: readonly SeriaBelek[]): Dobor {
  const odNajlzejszego = serie.flatMap(przekrojeSerii).toSorted((a, b) => a.A - b.A);
  const zaLekkie: ProbaProfilu[] = [];

  const zTrzymanymPasem: BelkaBezProfilu = { ...dane, ktoTrzyma: { rodzaj: 'plyta' } };

  for (const przekroj of odNajlzejszego) {
    const najlepsza = probaProfilu(zTrzymanymPasem, przekroj);
    const proba = najlepsza.spelnia ? probaProfilu(dane, przekroj) : najlepsza;

    if (proba.spelnia) return { wybrany: proba, zaLekkie };
    zaLekkie.push(proba);
  }

  return { wybrany: null, zaLekkie };
}
