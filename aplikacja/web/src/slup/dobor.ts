import type { PropozycjaSlupa } from '@strzemie/silnik';
import { dobierzZbrojenieSlupa, type Uklad } from '@strzemie/uklady';
import { zmienZbrojenie } from '@strzemie/edycja/slup';
import { wymagane } from '@strzemie/silnik/krotki';
import { przyDokumencie } from '../stan/przy-dokumencie.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import type { PoliczonySlup } from './wynik.ts';

type Dobor = { readonly idPreta: string } & ({ readonly propozycje: readonly PropozycjaSlupa[]; readonly wzieta: number } | { readonly uwaga: string });

const { dopisz, useDopisane } = przyDokumencie<Uklad, Dobor>();

const naEkranie = (): Uklad => wymagane(useUklad.getState().uklad, 'konstrukcja ze słupem');

export function wezPropozycje(propozycje: readonly PropozycjaSlupa[], wzieta: number, idPreta: string): void {
  const { zbrojenie } = wymagane(propozycje[wzieta], 'propozycja zbrojenia');

  zmienUklad((u) => zmienZbrojenie(u, idPreta, () => zbrojenie));
  dopisz(naEkranie(), { idPreta, propozycje, wzieta });
}

export function dobierz({ s }: Pick<PoliczonySlup, 's'>, idPreta: string): void {
  const { propozycje, uwaga } = dobierzZbrojenieSlupa(s);

  if (propozycje.length === 0) dopisz(naEkranie(), { idPreta, uwaga: uwaga ?? 'Nic nie pasuje.' });
  else wezPropozycje(propozycje, 0, idPreta);
}

export function useDobor(uklad: Uklad, idPreta: string): Dobor | null {
  const dobor = useDopisane(uklad);

  return dobor?.idPreta === idPreta ? dobor : null;
}
