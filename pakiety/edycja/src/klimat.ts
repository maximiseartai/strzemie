import { klimatRamy, MIASTA } from '@strzemie/klimat';
import { type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';

export const KLIMAT_NA_POCZATEK: UstawieniaKlimatu = { wysokoscNpm: 100, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 48, rozstaw: 6 } };

export const wMiejscowosci = (nazwa: string | null) => (przed: UstawieniaKlimatu): UstawieniaKlimatu => {
  const { miejscowosc: _, ...k } = przed;
  const m = MIASTA.find((q) => q.nazwa === nazwa);

  return m ? { ...k, miejscowosc: m.nazwa, wysokoscNpm: m.stacjaNpm, snieg: { ...k.snieg, strefa: m.snieg }, wiatr: { ...k.wiatr, strefa: m.wiatr } } : k;
};

export function czegoKlimatNieDal(u: Uklad): string[] {
  if (!u.klimat) return [];
  const k = klimatRamy(u, u.klimat);

  if (!k.ok) return [k.powod];

  return [k.snieg, k.wiatr].flatMap((czesc) => (czesc.ok ? czesc.uwagi : [czesc.powod]));
}
