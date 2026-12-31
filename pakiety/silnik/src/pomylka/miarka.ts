import { ROZRZUT_LABORATORIOW } from '../dane/rozrzut-laboratoriow.ts';
import type { Model, Sekcja } from '../model.ts';
import type { NosnoscSposobu } from '../nieliniowa/osobno.ts';
import type { FazaBelki } from '../nieliniowa/po-peknieciu.ts';
import { polePretow, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { zapisKrotko } from '../zapis.ts';
import type { Rozklad } from './rozklad.ts';

export interface Miarka {
  wMiarce: boolean;
  powody: string[];
}

const LICZY_SIE_OD = 0.2;

type Grupa = keyof typeof ROZRZUT_LABORATORIOW;

const TUZ_PRZY = 1e-6;

function cechySekcji(model: Model, sekcja: Sekcja, strona: Strona) {
  const { geometria: { bw }, beton: { fcm } } = model;
  const d = wysokoscUzyteczna(model, sekcja, strona);
  const { strzemiona } = sekcja;

  return {
    betonMPa: fcm, d, stopien: (100 * polePretow(model, sekcja, strona)) / (bw * d),
    rozstaw: strzemiona && strzemiona.rozstaw / d, stopienStrzemion: strzemiona && (100 * strzemiona.Asw) / (strzemiona.rozstaw * bw),
  };
}

function pozaBadaniami(grupa: Grupa, { betonMPa, d, stopien, rozstaw, stopienStrzemion }: ReturnType<typeof cechySekcji>): string[] {
  const { zbadano } = ROZRZUT_LABORATORIOW[grupa];
  const powody: string[] = [];

  if (betonMPa < zbadano.betonMPa[0]) powody.push(`Beton ma średnio ${zapisKrotko(betonMPa, 1)}\u202fMPa, a najsłabszy w takich badaniach miał ${zapisKrotko(zbadano.betonMPa[0], 1)}\u202fMPa.`);

  if (betonMPa > zbadano.betonMPa[1]) powody.push('Tak mocnego betonu w takich badaniach nie było.');

  if (d < zbadano.wysokoscUzytecznaMm[0]) powody.push('Tak niskiej belki w takich badaniach nie było.');

  if (d > zbadano.wysokoscUzytecznaMm[1]) powody.push('Tak wysokiej belki w takich badaniach nie było.');

  if (stopien < zbadano.stopienZbrojeniaProcent[0]) powody.push('Belki z tak małą liczbą prętów w takich badaniach nie było.');

  if (stopien > zbadano.stopienZbrojeniaProcent[1]) powody.push('Belki z tyloma prętami w takich badaniach nie było.');

  if (rozstaw && zbadano.rozstawDoWysokosci && rozstaw > zbadano.rozstawDoWysokosci[1]) powody.push('Belki z tak rzadkimi strzemionami w takich badaniach nie było.');

  if (stopienStrzemion && zbadano.stopienStrzemionProcent && stopienStrzemion < zbadano.stopienStrzemionProcent[0]) powody.push('Belki z tak słabymi strzemionami w takich badaniach nie było.');

  return powody;
}

const wMiejscu = (model: Model, { x, strona }: NosnoscSposobu) => model.sekcje.flatMap((s) => (x >= s.odX - TUZ_PRZY && x <= s.doX + TUZ_PRZY ? [cechySekcji(model, s, strona)] : []));

export function miarkaBelki([pierwsza]: readonly [FazaBelki, ...FazaBelki[]], { udzial }: Rozklad): Miarka {
  const { model, osobno: { zginanie, scinanie } } = pierwsza;
  const powody: string[] = [];

  if (udzial.pekniecieBetonu >= LICZY_SIE_OD) powody.push('Belek z prętami po złej stronie w laboratoriach nie badano.');

  if (udzial.osobnePrzesla >= LICZY_SIE_OD) powody.push('W laboratoriach belki leżały na dwóch podporach, więc nie wiadomo z badań, jak pracują po pęknięciu nad środkową.');

  if (udzial.zginanie >= LICZY_SIE_OD) powody.push(...wMiejscu(model, zginanie).flatMap((c) => pozaBadaniami('zginanie', c)));

  if (udzial.scinanie >= LICZY_SIE_OD) powody.push(...wMiejscu(model, scinanie).flatMap((c) => pozaBadaniami(c.rozstaw ? 'scinanieZeStrzemionami' : 'scinanieBezStrzemion', c)));

  return { wMiarce: powody.length === 0, powody: [...new Set(powody)] };
}
