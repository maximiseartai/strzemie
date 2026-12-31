import type { Pret, Uklad, WynikBelkiStalowej } from '@strzemie/uklady';
import { rodzajMaterialuPreta } from '@strzemie/uklady';
import { elementStaliPreta, wynikPretaStalowego } from './belka-stalowa.ts';
import { daSieOtworzyc } from './rygiel.ts';
import { daSieOtworzycSlup } from './slup.ts';
import { rola } from './uklad.ts';
import { BEZ_WYTRZYMALOSCI, PRET_POZA_PROGRAMEM, SLUP_POZA_PROGRAMEM } from './zastrzezenia.ts';

export const otwieraSieJakZelbet = (u: Uklad, p: Pret): boolean => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p);

function wynikStali(u: Uklad, { id }: Pret): WynikBelkiStalowej | null {
  const element = elementStaliPreta(u, id);

  return element ? wynikPretaStalowego(u, element.id) : null;
}

export const oceniaProgram = (u: Uklad, p: Pret): boolean => otwieraSieJakZelbet(u, p) || wynikStali(u, p)?.ok === true;

export function czemuBezOceny(u: Uklad, p: Pret): string | null {
  if (otwieraSieJakZelbet(u, p)) return null;
  const stal = wynikStali(u, p);

  if (stal) return stal.ok ? null : stal.uwagi[0]!.tresc;

  if (rodzajMaterialuPreta(u, p) === null || u.przekroje.some((s) => s.id === p.przekroj && s.rodzaj === 'sztywnosc')) return BEZ_WYTRZYMALOSCI;

  return p.praca !== 'osiowa' && rola(u, p) === 'slup' ? SLUP_POZA_PROGRAMEM : PRET_POZA_PROGRAMEM;
}

export const maWybraneZbrojenie = (u: Uklad, p: Pret): boolean => (u.elementy ?? []).some((e) => (e.rodzaj === 'belka' || e.rodzaj === 'slup') && e.prety.includes(p.id));
