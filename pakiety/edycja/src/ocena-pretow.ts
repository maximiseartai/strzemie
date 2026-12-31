import { czemuPretuStalowegoNieLiczy, rodzajMaterialuPreta, type Pret, type Uklad } from '@strzemie/uklady';
import { elementStaliPreta } from './belka-stalowa.ts';
import { daSieOtworzyc } from './rygiel.ts';
import { daSieOtworzycSlup } from './slup.ts';
import { rola } from './uklad.ts';
import { BEZ_WYTRZYMALOSCI, PRET_POZA_PROGRAMEM, SLUP_POZA_PROGRAMEM } from './zastrzezenia.ts';

export const otwieraSieJakZelbet = (u: Uklad, p: Pret): boolean => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p);

export const oceniaProgram = (u: Uklad, p: Pret): boolean => otwieraSieJakZelbet(u, p) || (elementStaliPreta(u, p.id) !== null && czemuBezOceny(u, p) === null);

export function czemuBezOceny(u: Uklad, p: Pret): string | null {
  if (otwieraSieJakZelbet(u, p)) return null;
  const stalowy = elementStaliPreta(u, p.id);

  if (stalowy) return czemuPretuStalowegoNieLiczy(u, stalowy)[0]?.tresc ?? null;

  if (rodzajMaterialuPreta(u, p) === null || u.przekroje.some((s) => s.id === p.przekroj && s.rodzaj === 'sztywnosc')) return BEZ_WYTRZYMALOSCI;

  return p.praca !== 'osiowa' && rola(u, p) === 'slup' ? SLUP_POZA_PROGRAMEM : PRET_POZA_PROGRAMEM;
}

export const maWybraneZbrojenie = (u: Uklad, p: Pret): boolean => (u.elementy ?? []).some((e) => (e.rodzaj === 'belka' || e.rodzaj === 'slup') && e.prety.includes(p.id));
