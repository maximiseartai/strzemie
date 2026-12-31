import { ramaWKombinacjach, zestawienieSlupow, type Uklad } from '@strzemie/uklady';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { dlugoscCiagu, konce, pret } from '@strzemie/edycja/uklad';

export interface Broniony {
  readonly rygiel: string | null;
  readonly slup: string | null;
  readonly stopa: string | null;
}

const najwiekszy = <T>(lista: readonly T[], ile: (v: T) => number): T | null => lista.reduce<T | null>((a, b) => (a === null || ile(b) > ile(a) ? b : a), null);

export function wybierzElementy(u: Uklad): Broniony {
  const rygiel = najwiekszy(u.prety.filter((p) => daSieOtworzyc(u, p)), (p) => dlugoscCiagu(u, [p.id]))?.id ?? null;
  const r = ramaWKombinacjach(u);
  const slupy = r.ok ? zestawienieSlupow(r).filter((s) => daSieOtworzycSlup(u, pret(u, s.pret))) : [];
  const slup = najwiekszy(slupy, (s) => -(s.Nmax?.wartosc ?? 0))?.pret ?? null;
  const podstawa = slup === null ? null : konce(u, pret(u, slup)).find((w) => w.podpora !== undefined)?.id ?? null;

  return { rygiel, slup, stopa: podstawa };
}
