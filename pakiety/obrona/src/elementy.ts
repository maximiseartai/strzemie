import { ramaWKombinacjach, zestawienieSlupow, type Uklad } from '@strzemie/uklady';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { dlugoscCiagu, konce, nazwaPreta, pret, rola, wWezle } from '@strzemie/edycja/uklad';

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

export interface MozliwyElement {
  readonly id: string;
  readonly nazwa: string;
}

export function mozliweElementy(u: Uklad): Readonly<Record<keyof Broniony, readonly MozliwyElement[]>> {
  const prety = (pasuje: typeof daSieOtworzyc): MozliwyElement[] => u.prety.flatMap((p) => (pasuje(u, p) ? [{ id: p.id, nazwa: nazwaPreta(u, p) }] : []));
  const podSlupem = u.wezly.filter((w) => w.podpora !== undefined && wWezle(u, w.id).some((p) => rola(u, p) === 'slup' && daSieOtworzycSlup(u, p)));

  return { rygiel: prety(daSieOtworzyc), slup: prety(daSieOtworzycSlup), stopa: podSlupem.map((w) => ({ id: w.id, nazwa: `Stopa ${w.id}` })) };
}
