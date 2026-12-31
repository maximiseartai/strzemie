import { describe, expect, it } from 'vitest';
import { krokiPytania, mierzonaWielkosc, odwrocWyboczenie, przekrojKlockow, smukloscGraniczna, wyboczenieKlockow, type Klocek, type PretPytania, type PretSciskany, type WarunekWyboczenia } from '../src/index.ts';

const STAL = { E: 210, RH: 210, Re: 240 } as const;

const klocek = (id: string, ksztalt: Klocek['ksztalt'], x = 0, odbity = false): Klocek => ({ id, ksztalt, x, y: 0, obrot: 0, odbity, odjety: false });

function pret(klocki: readonly Klocek[], dane: PretSciskany): PretPytania | null {
  const p = przekrojKlockow(klocki);

  return p && { polePrzekrojuMm2: p.A, dane, wyboczenie: wyboczenieKlockow(p, dane) };
}

const pal = (srednica: number, L: number): PretPytania | null => pret([klocek('a', { rodzaj: 'kolo', d: srednica })], { L, mi: [1, 1], ...STAL });

const teraz = (p: PretPytania, warunek: Pick<WarunekWyboczenia, 'co' | 'plaszczyzna'>): number => mierzonaWielkosc(p, warunek);

describe('wyboczenie z pytaniem odwrotnym', () => {
  it('koło: siła dwa razy większa przy promieniu 2^(1/4) razy, a naprężenie przy √2 razy', () => {
    const obecny = pal(60, 4)!;

    for (const [co, razy] of [['silaKN', 2 ** (1 / 4)], ['naprezenieMPa', Math.SQRT2]] as const) {
      const warunek = { co, cel: 2 * teraz(obecny, { co, plaszczyzna: 'slabsza' }), plaszczyzna: 'slabsza' } as const;
      const znaleziony = odwrocWyboczenie((d) => pal(d, 4), warunek, 60)!;

      expect(znaleziony.pret.wyboczenie.wzor).toBe('euler');
      expect(znaleziony.wartosc / 60).toBeCloseTo(razy, 9);
      expect(znaleziony.wiekszeSpelnia).toBe(true);
    }
  });

  it('długość przy zadanej sile to (π/μ)·√(EI/F), a krótszy pręt ma większą siłę', () => {
    const I = (Math.PI * 60 ** 4) / 64;
    const cel = 90;
    const znaleziony = odwrocWyboczenie((L) => pal(60, L), { co: 'silaKN', cel, plaszczyzna: 'slabsza' }, 4)!;

    expect(znaleziony.wartosc).toBeCloseTo((Math.PI * Math.sqrt((210_000 * I) / (cel * 1000))) / 1000, 9);
    expect(znaleziony.wiekszeSpelnia).toBe(false);
  });

  it('naprężenie powyżej granicy proporcjonalności wyznacza smukłość z prostej Tetmajera-Jasińskiego', () => {
    const znaleziony = odwrocWyboczenie((L) => pal(60, L), { co: 'naprezenieMPa', cel: 225, plaszczyzna: 'slabsza' }, 4)!;
    const lambda = (smukloscGraniczna(210, 210) * 15) / 30;

    expect(znaleziony.wartosc).toBeCloseTo((lambda * 15) / 1000, 8);
    expect(krokiPytania({ co: 'naprezenieMPa', cel: 225, plaszczyzna: 'slabsza' }, znaleziony, true).map((k) => k.wynik)).toEqual([expect.closeTo(lambda, 8), expect.closeTo(znaleziony.wartosc, 9)]);
  });

  it('rozstaw dwóch prostokątów na granicy sprężystej: d² = (μL/λ_gr)² - b²/12', () => {
    const [b, h, L] = [40, 120, 3];
    const para = (d: number) => pret([klocek('a', { rodzaj: 'prostokat', b, h }, -d), klocek('b', { rodzaj: 'prostokat', b, h }, d, true)], { L, mi: [2, 1], ...STAL });
    const znaleziony = odwrocWyboczenie(para, { co: 'granica', cel: 0, plaszczyzna: 1 }, 60)!;

    expect(znaleziony.wartosc).toBeCloseTo(Math.sqrt((3000 / smukloscGraniczna(210, 210)) ** 2 - b ** 2 / 12), 7);
    expect(znaleziony.wiekszeSpelnia).toBe(false);
  });

  it('ostatni krok zawsze zgadza się z przekrojem o znalezionym wymiarze', () => {
    for (const warunek of [{ co: 'silaKN', cel: 60, plaszczyzna: 'slabsza' }, { co: 'naprezenieMPa', cel: 80, plaszczyzna: 0 }, { co: 'granica', cel: 0, plaszczyzna: 1 }] as const) {
      const znaleziony = odwrocWyboczenie((d) => pal(d, 3), warunek, 50)!;
      const { I, i } = znaleziony.pret.wyboczenie.plaszczyzny[0];
      const ostatni = krokiPytania(warunek, znaleziony, false).at(-1)!;

      expect(ostatni.wynik).toBeCloseTo(ostatni.jednostka === 'cm' ? i / 10 : I / 1e4, 6);
    }
  });

  it('gdy żadna wartość nie spełnia warunku, nie ma odpowiedzi', () => {
    expect(odwrocWyboczenie((d) => pal(d, 3), { co: 'naprezenieMPa', cel: 260, plaszczyzna: 'slabsza' }, 50)).toBeNull();
  });
});
