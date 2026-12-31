/** Przypisuje uwagi z analizy do miejsc w panelu danych. Uwaga nigdy nie ginie: bez dokładnego pola trafia do grupy albo na górę panelu. */
import type { Projekt, Uwaga } from '@strzemie/silnik';
import type { IdGrupy, Zaznaczenie } from '../stan/widok.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const ELEMENT = /^(belka\.podpory|belka\.przeguby|zbrojenie\.prety|zbrojenie\.strzemiona|obciazenia)\.(\d+)/;

const POLA = new Set([
  'belka.dlugosc', 'belka.stezonaZBoku', 'belka.strzalkaOdwrotna', 'belka.przyrostGraniczny', 'belka.obrot',
  ...['b', 'bw', 'h', 'bf', 'hf', 'bg', 'hg', 'bd', 'hd', 'skosG', 'skosD', 'tw', 'tg', 'td', 'wspornik', 'usztywniony'].map((w) => `przekroj.${w}`),
  'materialy.beton', 'materialy.betonZBadan', 'materialy.stalPodluzna', 'materialy.stalStrzemion', 'materialy.rodzajKruszywa', 'materialy.kruszywo', 'materialy.ciezar', 'materialy.cement',
  'srodowisko.ekspozycja', 'srodowisko.wilgotnosc', 'srodowisko.wiekObciazenia', 'srodowisko.okresUzytkowania',
  'zbrojenie.otulina', 'zbrojenie.odchylkaOtuliny', 'zbrojenie.polki', 'ciezarWlasny',
]);

const GRUPA_POLA: Record<string, IdGrupy> = {
  belka: 'belka', przekroj: 'przekroj', materialy: 'materialy', srodowisko: 'materialy', zbrojenie: 'zbrojenie',
  obciazenia: 'obciazenia', ciezarWlasny: 'obciazenia', parametry: 'zalozenia',
};

/** Pręty półek podaje się przy kształcie, bo tylko od niego zależy, czy półka jest. */
export const grupaPola = (pole: string): IdGrupy | null => (pole.startsWith('zbrojenie.polki') ? 'przekroj' : GRUPA_POLA[wymagane(pole.split('.')[0], 'pole')] ?? null);

/** Najbliższe miejsce, w którym panel pokazuje uwagę: element listy, pole, `grupa:…` albo pusty napis dla całej belki. */
export function miejsceUwagi(pole: string): string {
  const element = ELEMENT.exec(pole);
  if (element) return element[0];
  // Pożar ma własny wiersz, który sam wybiera swoje uwagi.
  if (POLA.has(pole) || /^(parametry\.\w+|pozar\b.*)$/.test(pole)) return pole;
  const grupa = grupaPola(pole);
  return grupa ? `grupa:${grupa}` : '';
}

export function rozdzielUwagi(uwagi: readonly Uwaga[]): Map<string, Uwaga[]> {
  return Map.groupBy(uwagi, (u) => miejsceUwagi(u.pole));
}

/** Element belki, którego dotyczy uwaga, żeby można go było zaznaczyć jednym kliknięciem. */
export function zaznaczeniePola(p: Projekt, pole: string): Zaznaczenie | null {
  const [, lista, indeks] = ELEMENT.exec(pole) ?? [];
  const i = Number(indeks);
  const element = (rodzaj: Zaznaczenie['rodzaj'], id: string | undefined) => (id === undefined ? null : { rodzaj, id });
  switch (lista) {
    case 'belka.podpory': return element('podpora', p.belka.podpory[i]?.id);
    case 'belka.przeguby': return element('przegub', p.belka.przeguby?.[i]?.id);
    case 'zbrojenie.prety': return element('prety', p.zbrojenie.prety[i]?.id);
    case 'zbrojenie.strzemiona': return element('strzemiona', p.zbrojenie.strzemiona[i]?.id);
    case 'obciazenia': return element('obciazenie', p.obciazenia[i]?.id);
    case undefined:
    default: return null;
  }
}
