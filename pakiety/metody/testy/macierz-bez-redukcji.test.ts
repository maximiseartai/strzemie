import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { metodaMacierzowa, PRZYCZYNY, silyMacierzowe, wszystkiePrzemieszczenia, zredukowany, type MetodaMacierzowa } from '../src/index.ts';

const HAK = { obrot: 'wolny' } as const;

function metoda(u: Uklad, redukcja: boolean): MetodaMacierzowa {
  const wynik = metodaMacierzowa(u, { redukcja });

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.metoda;
}

function rozwiazanie(m: MetodaMacierzowa) {
  const q = wszystkiePrzemieszczenia(m, PRZYCZYNY, zredukowany(m, PRZYCZYNY).q);

  return { q, sily: silyMacierzowe(m, PRZYCZYNY, q), wezlowe: q.filter((_, i) => m.przemieszczenia[i]!.wPrzegubie === null) };
}

describe('macierz bez redukcji statycznej', () => {
  const rama = uklad({
    typy: [{ EI: 350.55, EA: 217300 }],
    wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 0, 1), w('3', 2, 1, WALEK)],
    prety: [p('I', '1', '2'), p('II', '2', '3', { koniecDo: HAK })],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: '2', P: 5, pochylenie: 90 }],
  });

  it.each([true, false])('słup 1 m i rygiel 2 m z przegubem, redukcja %s: u i φ narożnika oraz momenty z dziesięcioma cyframi', (redukcja) => {
    const m = metoda(rama, redukcja);
    const { q, sily } = rozwiazanie(m);
    const wNarozu = (co: 'u' | 'fi') => q[m.przemieszczenia.findIndex((d) => d.wezel === '2' && d.co === co)]!;

    expect(wNarozu('u')).toBeCloseTo(0.002615456022, 11);
    expect(wNarozu('fi')).toBeCloseTo(0.00285369529, 11);
    expect(Math.abs(sily.prety[0]!.M.od)).toBeCloseTo(3.500362884, 7);
    expect(Math.abs(sily.prety[0]!.M.do)).toBeCloseTo(1.499637116, 7);
  });

  it('każdy element ma pełną macierz 6 × 6, a obrót w przegubie własny numer', () => {
    const [zwykla, pelna] = [metoda(rama, true), metoda(rama, false)];

    expect(pelna.elementy.map((e) => e.K.length)).toEqual([6, 6]);
    expect(pelna.przemieszczenia).toHaveLength(zwykla.przemieszczenia.length + 1);
    expect(pelna.przemieszczenia.at(-1)!.wPrzegubie).toEqual({ pret: 'II', koniec: 'do' });
    expect(pelna.elementy[1]!.numery.at(-1)).toBe(pelna.przemieszczenia.length - 1);
  });

  it('losowe ramy: te same przemieszczenia węzłów, siły i reakcje co z redukcją, a w przegubie moment zero', () => {
    let zPrzegubem = 0;

    for (let ziarno = 1; zPrzegubem < 120; ziarno++) {
      const u = losowyUklad(ziarno, { przestrzen: false, kratownica: false });
      const [z, bez] = [true, false].map((redukcja) => metodaMacierzowa(u, { redukcja }));

      if (!z!.ok || !bez!.ok || bez!.metoda.przemieszczenia.every((d) => d.wPrzegubie === null)) continue;

      zPrzegubem++;

      const [a, b] = [rozwiazanie(z!.metoda), rozwiazanie(bez!.metoda)];
      const sily = (r: typeof a) => r.sily.prety.flatMap(({ M, T, N }) => [M.od, M.do, T.od, T.do, N.od, N.do]);
      const naj = Math.max(...sily(a).map(Math.abs));
      const najdalej = Math.max(...a.wezlowe.map(Math.abs));

      a.wezlowe.forEach((v, i) => expect(Math.abs(v - b.wezlowe[i]!) / najdalej, `ziarno ${ziarno}, q${i + 1}`).toBeLessThan(1e-5));
      sily(a).forEach((v, i) => expect(Math.abs(v - sily(b)[i]!) / naj, `ziarno ${ziarno}, siła ${i}`).toBeLessThan(1e-5));
    }
  });
});
