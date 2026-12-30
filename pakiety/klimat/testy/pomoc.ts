import { policzKlimat, type Czesc, type DaneHali, type Pasmo, type Schemat } from '../src/index.ts';

type Zmiany = { wysokoscNpm?: number; snieg?: Partial<DaneHali['snieg']>; wiatr?: Partial<DaneHali['wiatr']>; hala?: Partial<DaneHali['hala']> };

/** Zwykła hala 18 × 60 m, w której zmienia się tylko to, o czym jest test. */
export const hala = ({ wysokoscNpm = 100, ...z }: Zmiany = {}): DaneHali => ({
  wysokoscNpm,
  snieg: { strefa: 2, teren: 'normalny', ...z.snieg },
  wiatr: { strefa: 1, teren: 'II', ...z.wiatr },
  hala: { rozpietosc: 18, dlugosc: 60, okap: 6, dach: { rodzaj: 'dwuspadowy', spadek: 15 }, rozstaw: 6, ...z.hala },
});

export function policzone(c: Czesc): Extract<Czesc, { ok: true }> {
  if (!c.ok) throw new Error(c.powod);
  return c;
}
export const snieg = (z?: Zmiany) => policzone(policzKlimat(hala(z)).snieg);
export const wiatr = (z?: Zmiany) => policzone(policzKlimat(hala(z)).wiatr);

export const schemat = (c: { schematy: Schemat[] }, nazwa: RegExp): Schemat => {
  const pasujace = c.schematy.filter((s) => nazwa.test(s.nazwa));
  if (pasujace.length !== 1) throw new Error(`${nazwa}: ${pasujace.length} schematów, a miał być jeden. Są: ${c.schematy.map((s) => s.nazwa).join(' | ')}`);
  return pasujace[0]!;
};
export const pasmo = (s: Schemat, powierzchnia: Pasmo['powierzchnia'], pole?: string): Pasmo => s.pasma.find((p) => p.powierzchnia === powierzchnia && (pole === undefined || p.pole === pole))!;
/** kN: pole pod wykresem obciążenia. */
export const suma = (pasma: readonly Pasmo[]): number => pasma.reduce((s, p) => s + ((p.q1 + p.q2) / 2) * (p.do - p.od), 0);
export const wynikKroku = (c: { rozdzialy: { kroki: { symbol: string; wynik: number }[] }[] }, symbol: string): number => c.rozdzialy.flatMap((r) => r.kroki).find((k) => k.symbol === symbol)!.wynik;
