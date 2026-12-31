/** Pomyłki w zebraniu obciążeń, których nie wykryje żadne dalsze sprawdzenie belki. */
import type { Projekt, Strop, Uwaga, Warstwa } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';

export interface UwagaStropu extends Pick<Uwaga, 'poziom' | 'tresc'> {
  /** Numer warstwy, której dotyczy. null = całego stropu. */
  warstwa: number | null;
}

/** Najcieńsza płyta w tablicy 5.8 normy PN-EN 1992-1-2, mm. */
const NAJCIENSZA_PLYTA = 60;
/** Lżejszego stropu nośnego nie ma, kN/m². */
const NAJLZEJSZY_STROP = 1.5;

const plyta = (nazwa: string): boolean => nazwa === 'Żelbet' || nazwa === 'Beton';

export const uwagiPodlogi = (warstwy: readonly Warstwa[]): UwagaStropu[] => warstwy.flatMap((w, nr): UwagaStropu[] => ('grubosc' in w && plyta(w.nazwa) && w.grubosc >= NAJCIENSZA_PLYTA
  ? [{ poziom: 'informacja', warstwa: nr, tresc: 'Płytę stropu program liczy osobno, z jej grubości. Zostaw tu tylko beton, który leży na płycie.' }] : []));

export type Niosacy = Pick<Projekt, 'przekroj' | 'ciezarWlasny'> & { materialy: Pick<Projekt['materialy'], 'ciezar'> };

export function uwagiStropu(strop: Strop, niosacy: Niosacy | null): UwagaStropu[] {
  const plyty = strop.warstwy.flatMap((w, nr) => ('grubosc' in w && plyta(w.nazwa) ? [{ nr, grubosc: w.grubosc }] : []));
  const najgrubsza = plyty.toSorted((a, b) => b.grubosc - a.grubosc)[0];
  const niesie = (najgrubsza?.grubosc ?? 0) >= NAJCIENSZA_PLYTA || strop.warstwy.some((w) => 'g' in w && w.g >= NAJLZEJSZY_STROP);
  const uwagi: UwagaStropu[] = [];
  if (!niesie) {
    uwagi.push({
      poziom: 'ostrzezenie',
      warstwa: najgrubsza?.nr ?? null,
      tresc: najgrubsza
        ? `Płyta ma tylko ${zJednostka(najgrubsza.grubosc, 'wymiar')}. Grubość wpisuje się w milimetrach.`
        : 'Brakuje płyty, która niesie strop. Ona też obciąża belkę.',
    });
  }

  if (niosacy === null) return uwagi;
  const { przekroj: s, ciezarWlasny, materialy } = niosacy;

  if (plyty.length > 0 && ciezarWlasny && (s.ksztalt === 'teowy' || s.ksztalt === 'katowy') && s.polka === 'gora') {
    const podwojnie = (((s.bf - s.bw) * s.hf) / 1e6) * materialy.ciezar;
    uwagi.push({ poziom: 'informacja', warstwa: null, tresc: `Półka belki liczy się dwa razy: w płycie stropu i w ciężarze własnym. To zapas ${liczba(podwojnie, 'liniowe')}\u202fkN/m.` });
  }
  return uwagi;
}
