import type { Pret, Uklad, WynikBelkiStalowej } from '@strzemie/uklady';
import { jestBelkaStalowa, wynikPretaStalowego } from './belka-stalowa.ts';
import { daSieOtworzyc } from './rygiel.ts';
import { daSieOtworzycSlup } from './slup.ts';
import { rola } from './uklad.ts';
import { PRET_POZA_PROGRAMEM, SLUP_POZA_PROGRAMEM } from './zastrzezenia.ts';

export const otwieraSieJakZelbet = (u: Uklad, p: Pret): boolean => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p);

function wynikStali(u: Uklad, { id }: Pret): WynikBelkiStalowej | null {
  const element = u.elementy?.filter(jestBelkaStalowa).find((e) => e.prety.includes(id));

  return element ? wynikPretaStalowego(u, element.id) : null;
}

export const oceniaProgram = (u: Uklad, p: Pret): boolean => otwieraSieJakZelbet(u, p) || wynikStali(u, p)?.ok === true;

export function czemuBezOceny(u: Uklad, p: Pret): string | null {
  if (otwieraSieJakZelbet(u, p)) return null;
  const stal = wynikStali(u, p);

  if (stal) return stal.ok ? null : stal.uwagi[0]!.tresc;

  return p.praca !== 'osiowa' && rola(u, p) === 'slup' ? SLUP_POZA_PROGRAMEM : PRET_POZA_PROGRAMEM;
}

export const maWybraneZbrojenie = (u: Uklad, p: Pret): boolean => (u.elementy ?? []).some((e) => 'prety' in e && e.prety.includes(p.id));
