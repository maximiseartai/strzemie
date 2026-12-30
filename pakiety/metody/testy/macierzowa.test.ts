/** Ujęcie macierzowe: belka z wykładu liczba po liczbie, wzory elementów wobec macierzy silnika i 200 losowych układów. */
import { describe, expect, it } from 'vitest';
import { kondensuj, macierzPreta, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { EI, HAK, p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  kontroleRozwiazania, metodaMacierzowa, odPrzyczyn, PRZYCZYNY, PROG_KONTROLI, silyElementu, silyMacierzowe, stanPrzyQ, wszystkiePrzemieszczenia, wzoryElementu, zredukowany, type MetodaMacierzowa, type Przyczyna,
} from '../src/index.ts';

const jakWZrodle = (nasza: number, zrodlo: number, wzgledem = 1e-3) => expect(Math.abs(nasza - zrodlo), `${nasza} zamiast ${zrodlo}`).toBeLessThanOrEqual(wzgledem * Math.abs(zrodlo) + 1e-12);
function metoda(u: Uklad): MetodaMacierzowa {
  const m = metodaMacierzowa(u);
  if (!m.ok) throw new Error(m.powod);
  return m.metoda;
}

describe('zadanie 9: belka 5 + 4 + 6 m, 2EI, EI, EI, przegub w 9 m, https://przemyslaw.litewka.pracownik.put.poznan.pl/macierzowa-met-prz.pdf', () => {
  const m = metoda(uklad({
    wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 5, 0, WALEK), w('3', 9, 0), w('4', 15, 0, UTWIERDZENIE)], typy: [{ EI: 2 * EI }, {}],
    prety: [p('12', '1', '2'), p('23', '2', '3', { przekroj: '2', koniecDo: HAK }), p('34', '3', '4', { przekroj: '2', koniecOd: HAK })], reszta: { zapis: { EI } },
    obciazenia: [{ rodzaj: 'liniowe', prety: ['12'], x1: 0, x2: 5, q1: 6, q2: 6 }, { rodzaj: 'sila', prety: ['23'], x: 2, P: 16 }, { rodzaj: 'silaWezla', wezel: '3', P: 20 }],
  }));
  const macierz = (nasza: readonly (readonly number[])[], zrodlo: number[][]) => zrodlo.forEach((wiersz, i) => wiersz.forEach((v, j) => jakWZrodle(nasza[i]![j]! / EI, v)));

  it('siedem przemieszczeń i tablica powiązań', () => {
    expect(m.rodzaj).toBe('belka');
    expect(m.przemieszczenia.map((q) => `${q.co}${q.wezel}`)).toEqual(['v1', 'fi1', 'v2', 'fi2', 'v3', 'v4', 'fi4']);
    expect(m.elementy.map((e) => e.numery.map((i) => i + 1))).toEqual([[1, 2, 3, 4], [3, 4, 5], [5, 6, 7]]);
    expect(m.elementy.map((e) => e.typ)).toEqual(['sztywny', 'przegubDo', 'przegubOd']);
  });
  it('macierze elementów i siły węzłowe od obciążenia', () => {
    macierz(m.elementy[0]!.K, [[0.192, 0.48, -0.192, 0.48], [0.48, 1.6, -0.48, 0.8], [-0.192, -0.48, 0.192, -0.48], [0.48, 0.8, -0.48, 1.6]]);
    macierz(m.elementy[1]!.K, [[0.04688, 0.1875, -0.04688], [0.1875, 0.75, -0.1875], [-0.04688, -0.1875, 0.04688]]);
    macierz(m.elementy[2]!.K, [[0.01389, -0.01389, 0.08333], [-0.01389, 0.01389, -0.08333], [0.08333, -0.08333, 0.5]]);
    [[-15, -12.5, -15, 12.5], [-11, -12, -5], [0, 0, 0]].forEach((R, e) => R.forEach((v, i) => expect(m.elementy[e]!.R0.sily[i]).toBeCloseTo(v, 9)));
  });
  it('agregacja', () => {
    macierz(m.K, [
      [0.192, 0.48, -0.192, 0.48, 0, 0, 0], [0.48, 1.6, -0.48, 0.8, 0, 0, 0], [-0.192, -0.48, 0.2389, -0.2925, -0.04688, 0, 0], [0.48, 0.8, -0.2925, 2.35, -0.1875, 0, 0],
      [0, 0, -0.04688, -0.1875, 0.06077, -0.01389, 0.08333], [0, 0, 0, 0, -0.01389, 0.01389, -0.08333], [0, 0, 0, 0, 0.08333, -0.08333, 0.5],
    ]);
    [-15, -12.5, -26, 0.5, -5, 0, 0].forEach((v, i) => expect(m.R0.sily[i]).toBeCloseTo(v, 9));
    [0, 0, 0, 0, 20, 0, 0].forEach((v, i) => expect(m.P[i]).toBeCloseTo(v, 9));
  });
  it('po skreśleniu podpór zostają q₄ i q₅', () => {
    expect(m.wolne.map((i) => i + 1)).toEqual([4, 5]);
    const u = zredukowany(m, ['sily']);
    macierz(u.K, [[2.35, -0.1875], [-0.1875, 0.06077]]);
    jakWZrodle(u.q[0]! * EI, 43.26);
    jakWZrodle(u.q[1]! * EI, 544.9);
  });
  it('siły elementów, reakcje i kontrola kinematyczna', () => {
    const q = wszystkiePrzemieszczenia(m, ['sily'], zredukowany(m, ['sily']).q);
    [[5.765, 22.11, -35.76, 81.72], [-28.43, -81.72, 12.43], [7.569, -7.569, 45.41]].forEach((R, e) => R.forEach((v, i) => jakWZrodle(silyElementu(m.elementy[e]!, ['sily'], q)[i]!, v, 1.5e-3)));
    const s = silyMacierzowe(m, ['sily'], q);
    // W źródle siła poprzeczna na końcu elementu ma znak z wykresu.
    jakWZrodle(s.prety[0]!.T.od, -5.76, 2e-3);
    jakWZrodle(s.prety[1]!.T.od, 28.43);
    jakWZrodle(s.prety[2]!.T.od, -7.57);
    jakWZrodle(-s.reakcje[1]![1], 64.19);
    const kontrole = kontroleRozwiazania(m.wprost, stanPrzyQ(m, ['sily'], wszystkiePrzemieszczenia(m, ['sily'], zredukowany(m, ['sily'], 4).q)), ['sily']);
    expect(kontrole.length).toBeGreaterThan(0);
    for (const k of kontrole) expect(k.blad).toBeLessThan(PROG_KONTROLI);
  });
});

it('wzory czterech rodzajów elementu to macierz silnika po redukcji statycznej', () => {
  const [L, E, A] = [4.2, 13_000, 900_000];
  const pelna = macierzPreta(L, A, 1, { c11: 1 / E, c12: 0, c22: 1 / E, s: 0, sBok: 0 }, { wzdluz: true, pion: true, bok: false, skret: false });
  // Silnik ma y w górę i obrót przeciwny do zegara, a kartka na odwrót, więc oba znaki się zmieniają.
  const miejsce = { u: [0, 1], v: [1, -1], fi: [5, -1] } as const;
  for (const [typ, przeguby] of [['sztywny', []], ['przegubOd', [5]], ['przegubDo', [11]], ['przegubowy', [5, 11]]] as const) {
    const { k } = kondensuj(pelna, Float64Array.from({ length: 12 }, (_, i) => ((przeguby as readonly number[]).includes(i) ? 0 : Infinity)));
    const { swoje, wzory } = wzoryElementu(typ, true);
    swoje.forEach((a, i) => swoje.forEach((b, j) => {
      const [r, zr] = miejsce[a.co];
      const [c, zc] = miejsce[b.co];
      const q = wzory[i]![j];
      const nasz = q ? (q.k * (q.czego === 'EA' ? A : E)) / L ** q.potega : 0;
      expect(nasz).toBeCloseTo(zr * zc * k[12 * (r + (a.koniec === 'od' ? 0 : 6)) + c + (b.koniec === 'od' ? 0 : 6)]!, 5);
    }));
  }
});

describe('200 losowych ram i kratownic: te same przemieszczenia, siły i reakcje co w silniku', () => {
  const zadania: { m: MetodaMacierzowa; ziarno: number }[] = [];
  for (let ziarno = 1; zadania.length < 200; ziarno++) {
    const u = losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 4 === 0 });
    const hak = (k: Uklad['prety'][number]['koniecOd']) => k?.obrot === 'wolny' || k?.obrotWBok === 'wolny';
    const m = metodaMacierzowa({ ...u, prety: u.prety.map(({ koniecOd, koniecDo, obrot: _o, ...q }) => ({ ...q, ...(hak(koniecOd) && { koniecOd: HAK }), ...(hak(koniecDo) && { koniecDo: HAK }) })) });
    if (m.ok) zadania.push({ m: m.metoda, ziarno });
  }
  it('K jest symetryczna, a każda jej kolumna to reakcje w blokadach po przesunięciu jednej z nich o 1', () => {
    for (const { m, ziarno } of zadania.slice(0, 60)) {
      const naj = Math.max(...m.K.map((w, i) => w[i]!));
      m.K.forEach((wiersz, i) => wiersz.forEach((v, j) => {
        expect(Math.abs(v - m.K[j]![i]!) / naj, `ziarno ${ziarno}`).toBeLessThan(1e-12);
        const { nr, kierunek, podpora } = m.przemieszczenia[i]!;
        const R = m.podstawowy.stany[PRZYCZYNY.length + j]!.reakcje;
        const silnik = kierunek ? R[6 * nr]! * kierunek[0] - R[6 * nr + 1]! * kierunek[1] : -R[6 * nr + 5]!;
        expect(Math.abs(v - (i === j && typeof podpora === 'number' ? podpora : 0) - silnik) / naj, `ziarno ${ziarno}, k ${i + 1},${j + 1}`).toBeLessThan(1e-9);
      }));
    }
  });
  it('siły, reakcje i przemieszczenia', () => {
    let porownane = 0;
    for (const { m, ziarno } of zadania) {
      for (const przyczyny of [['sily'], ['temperatura'], ['osiadanie'], PRZYCZYNY] as readonly (readonly Przyczyna[])[]) {
        const q = wszystkiePrzemieszczenia(m, przyczyny, zredukowany(m, przyczyny).q);
        const s = silyMacierzowe(m, przyczyny, q);
        const silnik = odPrzyczyn(m.wprost, przyczyny).stan;
        const skala = Math.max(1, silnik.konce.reduce((a, v) => Math.max(a, Math.abs(v)), 0));
        const blisko = (a: number, b: number, opis: string) => { porownane++; expect(Math.abs(a - b) / skala, `ziarno ${ziarno}, ${przyczyny.join()}, ${opis}: ${a} i ${b}`).toBeLessThan(1e-7); };
        m.wprost.model.prety.forEach(({ osie }, nr) => {
          const k = silnik.konce.subarray(12 * nr, 12 * nr + 12);
          const strona = Math.sign(osie[0]! * osie[4]! - osie[1]! * osie[3]!);
          blisko(s.prety[nr]!.M.od, -osie[8]! * k[5]!, 'M'); blisko(s.prety[nr]!.M.do, -osie[8]! * k[11]!, 'M');
          blisko(s.prety[nr]!.T.od, strona * k[1]!, 'T'); blisko(s.prety[nr]!.T.do, -strona * k[7]!, 'T');
          blisko(s.prety[nr]!.N.od, -k[0]!, 'N'); blisko(s.prety[nr]!.N.do, k[6]!, 'N');
        });
        s.reakcje.forEach((R, nr) => R && [silnik.reakcje[6 * nr]!, -silnik.reakcje[6 * nr + 1]!, -silnik.reakcje[6 * nr + 5]!].forEach((v, i) => blisko(R[i]!, v, `reakcja w ${nr}`)));
        stanPrzyQ(m, przyczyny, q).stan.konce.forEach((v, i) => blisko(v, silnik.konce[i]!, 'rysunek'));
      }
    }
    expect(porownane).toBeGreaterThan(20_000);
  });
});
