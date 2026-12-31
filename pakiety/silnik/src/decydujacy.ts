import type { Sprawdzenie } from './wyniki.ts';

export const NIE_ROSNIE_Z_OBCIAZENIEM: ReadonlySet<string> = new Set(['granicaBelki', 'smukloscBoczna', 'odrywanie']);

const bezZapasu = (s: Sprawdzenie): boolean => s.grupa === 'konstrukcja' || NIE_ROSNIE_Z_OBCIAZENIEM.has(s.id);

export const najbardziejWytezone = <S extends Sprawdzenie>(sprawdzenia: readonly S[]): S | null =>
  sprawdzenia.reduce<S | null>((naj, s) => (naj === null || s.wytezenie > naj.wytezenie ? s : naj), null);

export const decydujacy = <S extends Sprawdzenie>(sprawdzenia: readonly S[]): S | null =>
  najbardziejWytezone(sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !s.przyjete && (!bezZapasu(s) || s.wytezenie > 1)));
