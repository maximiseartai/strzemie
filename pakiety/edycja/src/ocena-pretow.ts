import type { Pret, Uklad } from '@strzemie/uklady';
import { daSieOtworzyc } from './rygiel.ts';
import { daSieOtworzycSlup } from './slup.ts';
import { rola } from './uklad.ts';
import { PRET_POZA_PROGRAMEM, SLUP_POZA_PROGRAMEM } from './zastrzezenia.ts';

export const oceniaProgram = (u: Uklad, p: Pret): boolean => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p);

export function czemuBezOceny(u: Uklad, p: Pret): string | null {
  if (oceniaProgram(u, p)) return null;

  return p.praca !== 'osiowa' && rola(u, p) === 'slup' ? SLUP_POZA_PROGRAMEM : PRET_POZA_PROGRAMEM;
}

export const maWybraneZbrojenie = (u: Uklad, p: Pret): boolean => (u.elementy ?? []).some((e) => 'prety' in e && e.prety.includes(p.id));
