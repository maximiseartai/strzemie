import type { Sprawdzenie } from './wyniki.ts';

const bezZapasu = (s: Sprawdzenie): boolean => s.grupa === 'konstrukcja' || !s.rosnieZObciazeniem;

const jestPytaniem = (s: Sprawdzenie): boolean => s.przyjete !== undefined && s.wytezenie > 1;

export const najbardziejWytezone = <S extends Sprawdzenie>(sprawdzenia: readonly S[]): S | null =>
  sprawdzenia.reduce<S | null>((naj, s) => (naj === null || s.wytezenie > naj.wytezenie ? s : naj), null);

export const naGranicyBezZapasu = <S extends Sprawdzenie>(sprawdzenia: readonly S[]): S | null =>
  najbardziejWytezone(sprawdzenia.filter((s) => s.status === 'blisko' && !s.rosnieZObciazeniem));

export const decydujacy = <S extends Sprawdzenie>(sprawdzenia: readonly S[]): S | null =>
  najbardziejWytezone(sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !jestPytaniem(s) && (!bezZapasu(s) || s.wytezenie > 1)));
