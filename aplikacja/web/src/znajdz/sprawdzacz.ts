/** Web Worker z silnikiem. Sprawdza tyle belek, ile trzeba, żeby brzeg i lista składały się tylko z potwierdzonych. */
import type { WariantBelki } from '@strzemie/uproszczony';
import { ocen, type Ocena } from '@strzemie/edycja/znajdz/projekt';
import { najlepsze } from '@strzemie/edycja/znajdz/wybor';
import { odpowiadaj } from '../stan/pracownik.ts';
import type { UmowaSprawdzenia } from './praca.ts';

odpowiadaj<UmowaSprawdzenia>(({ zlecenie, widoczne, kryterium, wskazana, znane }) => {
  const oceny = new Map<WariantBelki, Ocena>();
  const nowe: [number, Ocena][] = [];

  for (const [nr, ocena] of znane) {
    const punkt = widoczne[nr];

    if (punkt) oceny.set(punkt.wariant, ocena);
  }

  const sprawdz = (wariant: WariantBelki): Ocena => {
    const ocena = oceny.get(wariant) ?? ocen(zlecenie, wariant);

    if (!oceny.has(wariant)) nowe.push([widoczne.findIndex((p) => p.wariant === wariant), ocena]);
    oceny.set(wariant, ocena);

    return ocena;
  };

  najlepsze(widoczne, kryterium, sprawdz);
  const punkt = wskazana === null ? undefined : widoczne[wskazana];

  if (punkt) sprawdz(punkt.wariant);

  return nowe;
});
