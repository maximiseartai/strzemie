import { analizuj } from '@strzemie/silnik';
import { pasmoUgiecia, zdaniePasma } from '@strzemie/edycja/pasmo-ugiecia';
import { daSieOtworzyc, rygielRamy } from '@strzemie/edycja/rygiel';
import { ugiecieRygla, wierszeUgieciaRygla } from '@strzemie/edycja/ugiecie-rygla';
import { policzUklad, ramaWKombinacjach, skrajneUgiecie } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';

const RAMY = [1, 2, 3, 4, 5, 6, 7, 8].map((ziarno) => ({ ziarno, u: losowaRama(ziarno) }));

const rygle = (u: ReturnType<typeof losowaRama>): string[] => u.prety.flatMap((p) => (daSieOtworzyc(u, p) ? [p.id] : []));

describe('ugięcie rygla po latach na losowych ramach', () => {
  it.each(RAMY)('rama $ziarno: ma je każdy rygiel, a panel ramy i rygiel otwarty jak belka podają tę samą liczbę', ({ u }) => {
    expect(policzUklad(u).ok).toBe(true);

    for (const id of rygle(u)) {
      const zPanelu = ugiecieRygla(u, id);
      const r = rygielRamy(u, id);
      const w = r.popraw(analizuj(r.poczatek, undefined, r.sily(r.poczatek) ?? undefined));

      if (!w.ok || !zPanelu) throw new Error(`${id} nie ma ugięcia.`);

      const sprawdzenie = (co: string): number[] => w.analiza.sprawdzenia.flatMap((s) => (s.id === co ? [s.wartosc, s.granica] : []));

      const [mm = NaN, granicaMm = NaN, przyrostMm = NaN, granicaPrzyrostuMm = NaN] = [...sprawdzenie('sgu-ugiecie-1'), ...sprawdzenie('sgu-przyrost-1')];

      expect(zPanelu.mm).toBeCloseTo(mm, 9);
      expect(zPanelu.granicaMm).toBeCloseTo(granicaMm, 9);
      expect(zPanelu.przyrost?.mm).toBeCloseTo(przyrostMm, 9);
      expect(zPanelu.przyrost?.granicaMm).toBeCloseTo(granicaPrzyrostuMm, 9);
      expect(w.analiza.sprawdzenia.find((s) => s.id === 'sgu-ugiecie-1')?.opis).toContain(zdaniePasma({ ugiecieMm: zPanelu.mm, rozpietoscM: zPanelu.rozpietoscM, wysokoscM: zPanelu.wysokoscM }));
    }
  });

  it('po latach jest większe od sprężystego z tej samej kombinacji prawie stałej', () => {
    const stosunki = RAMY.flatMap(({ u }) => {
      const r = ramaWKombinacjach(u);

      if (!r.ok) throw new Error('Rama się nie policzyła.');

      return rygle(u).flatMap((id) => {
        const [poLatach, bezRys] = [ugiecieRygla(u, id)?.mm ?? 0, skrajneUgiecie(r, 'quasiStala', id).mm];

        return bezRys > 1 ? [poLatach / bezRys] : [];
      });
    });

    expect(stosunki.length).toBeGreaterThan(5);
    expect(Math.min(...stosunki)).toBeGreaterThan(1.5);
  });
});

describe('pasmo ugięcia', () => {
  it('30% w obie strony, a przy L/h poniżej 10 do dwóch razy więcej, tak jak w badaniu ramy Vecchio i Balopoulou (1990)', () => {
    expect(pasmoUgiecia({ ugiecieMm: 10, rozpietoscM: 6, wysokoscM: 0.5 })).toEqual({ odMm: 7, doMm: 13, smuklosc: 12, krepy: false });
    expect(pasmoUgiecia({ ugiecieMm: 10, rozpietoscM: 3.2, wysokoscM: 0.4 })).toEqual({ odMm: 7, doMm: 20, smuklosc: 8, krepy: true });
  });

  it('zawsze jest w nim liczba', () => {
    expect(zdaniePasma({ ugiecieMm: 17.8, rozpietoscM: 7.33, wysokoscM: 0.5 })).toBe('Prawdziwe zwykle mieści się od 12,5 do 23,1\u202Fmm: o tyle rachunek mijał się z badaniami belek.');
    expect(zdaniePasma({ ugiecieMm: 5, rozpietoscM: 3.2, wysokoscM: 0.4 })).toContain('od 3,5 do 10,0\u202Fmm: rygiel jest krótki i wysoki (L/h = 8,0)');
  });

  it('wiersz mówi, ile jest i ile wolno, a czerwony jest tylko po przekroczeniu', () => {
    const w = { numerPrzesla: 1, xM: 3, mm: 31, wGore: false, granicaMm: 29.32, mianownik: 250, rozpietoscM: 7.33, wysokoscM: 0.5, zbrojeniePrzykladowe: true, momentyPoRysach: true, przyrost: { mm: 20, granicaMm: 14.66, mianownik: 500, podane: false } };

    expect(wierszeUgieciaRygla(w)).toEqual([
      { nazwa: 'Ugięcie po latach, L/250', wartosc: '31,0 z 29,3\u202Fmm', przekroczona: true },
      { nazwa: 'Przyrost ugięcia, L/500', wartosc: '20,0 z 14,7\u202Fmm', przekroczona: false },
    ]);
  });
});
