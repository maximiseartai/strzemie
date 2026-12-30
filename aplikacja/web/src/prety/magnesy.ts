/** Miejsca, które przyciągają koniec pręta: koniec belki i trzy, które wynikają z obwiedni. */
import { rozrysujPrety, type Projekt } from '@strzemie/silnik';
import type { Cel, Magnes } from '../schemat/gest.ts';
import { analizaProjektu } from '../stan/analiza.ts';

export function magnesyPretow(p: Projekt, cel: Cel): Magnes[] {
  const L = p.belka.dlugosc;
  const konce: Magnes[] = [{ x: 0, opis: 'koniec belki' }, { x: L, opis: 'koniec belki' }];
  const wynik = analizaProjektu(p);
  if (cel.co !== 'pret' || !wynik.ok) return konce;
  const k = rozrysujPrety(wynik.model, wynik.analiza)?.konce.find((q) => q.koniec === cel.koniec && p.zbrojenie.prety[q.indeksGrupy]!.id === cel.id);
  if (!k) return konce;
  const lewy = cel.koniec === 'odX';
  // Zawsze w stronę dłuższego pręta, żeby zaokrąglony koniec nie wszedł pod obwiednię.
  const doCentymetra = (x: number) => (lewy ? Math.floor(x * 100) : Math.ceil(x * 100)) / 100;
  const zZakotwieniem = doCentymetra(k.zbedny.x + ((lewy ? -1 : 1) * k.lbd) / 1000);
  return [
    ...konce, { x: doCentymetra(k.najblizej), opis: 'krócej się nie da' },
    ...(zZakotwieniem > 0 && zZakotwieniem < L ? [{ x: zZakotwieniem, opis: 'pełne zakotwienie za punktem' }] : []),
  ];
}
