/**
 * Strona rozciągana przy ścinaniu. Wzorcem jest pełny przegląd układów: każda kombinacja 6.10a i 6.10b z każdym podzbiorem przęseł, a w każdej V_Rd
 * tej strony, którą rozciąga jej własny moment.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, przypadkiPodstawowe, sladObliczen, type Projekt } from '../src/index.ts';
import { TABELA_ODDZIALYWAN } from '../src/dane/oddzialywania.ts';
import { nosnoscScinania } from '../src/sgn/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, zBledow } from './pomoc.ts';

/** Największe wytężenie ścinania w każdej stacji dalej niż d od lic podpór. Bliżej norma pozwala zmniejszyć siłę, a tego tu nie powtarzamy. */
function przeglad(projekt: Projekt): { x: Float64Array; wzorzec: Float64Array; silnik: Float64Array; obieStrony: Float64Array } {
  const { model, analiza } = policz(projekt);
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) throw new Error(statyka.blad.opis);
  const przypadki = statyka.wartosc;
  const { gammaGsup, gammaGinf, gammaQ, ksi } = projekt.parametry;
  const psi0 = przypadki.map((p) => TABELA_ODDZIALYWAN[p.dzialanie].psi?.psi0 ?? null);
  const zmienne = przypadki.flatMap((_, k) => (psi0[k] === null ? [] : [k]));
  const VRd = model.sekcje.map((s) => ({ dol: nosnoscScinania(model, s, { VEd: 1, MEd: 1, TEd: 0 }).VRd, gora: nosnoscScinania(model, s, { VEd: 1, MEd: -1, TEd: 0 }).VRd }));
  const wzorzec = new Float64Array(model.x.length);
  const obieStrony = new Float64Array(model.x.length);
  // Wszystkie obciążenia użytkowe to jedno działanie, więc wiodące są razem.
  const grupa = (k: number) => TABELA_ODDZIALYWAN[przypadki[k]!.dzialanie].grupa;
  const rodzaje = [null, ...new Set(zmienne.map(grupa))];
  for (let maska = 0; maska < 2 ** zmienne.length; maska++) {
    for (const wiodace of rodzaje) {
      for (const g of [wiodace === null ? gammaGsup : ksi * gammaGsup, gammaGinf]) {
        const c = przypadki.map((_, k) => (psi0[k] === null ? g : (maska >> zmienne.indexOf(k)) & 1 ? gammaQ * (grupa(k) === wiodace ? 1 : psi0[k]!) : 0));
        for (let i = 0; i < model.x.length; i++) {
          let [M, V] = [0, 0];
          przypadki.forEach((p, k) => { M += c[k]! * p.sily.M[i]!; V += c[k]! * p.sily.V[i]!; });
          const n = VRd[model.sekcjaStacji[i]!]!;
          if (Math.abs(M) > 1e-3) wzorzec[i] = Math.max(wzorzec[i]!, Math.abs(V) / (M > 0 ? n.dol : n.gora));
          obieStrony[i] = Math.max(obieStrony[i]!, Math.abs(V) / Math.min(n.dol, n.gora));
        }
      }
    }
  }
  const przyPodporze = (x: number) => projekt.belka.podpory.some((p) => Math.abs(x - p.x) < p.szerokosc / 2000 + projekt.przekroj.h / 1000);
  model.x.forEach((x, i) => { if (przyPodporze(x)) wzorzec[i] = NaN; });
  // Gdzie decyduje sam beton, silnik liczy tylko pręty zakotwione poza przekrojem, a wzorzec wszystkie.
  model.x.forEach((_, i) => { if (analiza.nosnosci.VRd[i]! <= analiza.nosnosci.VRdc[i]! * (1 + 1e-9)) obieStrony[i] = Infinity; });
  return { x: model.x, wzorzec, silnik: analiza.wytezenia.scinanie, obieStrony };
}

describe('strona rozciągana przy ścinaniu', () => {
  it('przy punkcie zerowania momentu decyduje układ, który daje siłę: 1,02 zamiast 0,86', () => {
    const p = zBledow('strona-scinania');
    const { analiza, jedno } = policz(p);
    const i = analiza.x.findIndex((x) => x >= 6.375);
    // Niezależny rachunek: 100,3 kN przy M bliskim zera daje 1,021.
    expect(analiza.wytezenia.scinanie[i]!).toBeCloseTo(1.021, 2);
    expect(jedno('scinanie').status).toBe('przekroczone');
  });

  it('40 losowych belek dwuprzęsłowych: nigdy mniej niż w pełnym przeglądzie i nigdy więcej niż przy słabszej stronie', () => {
    const r = losowe(66);
    let [zmienionych, porownan] = [0, 0];
    for (let k = 0; k < 40; k++) {
      const [L1, L2] = [r.miedzy(4, 7), r.miedzy(4, 7)];
      const L = L1 + L2;
      const p = belkaNaPodporach([0, L1, L], L, [
        liniowe('g', 'G', r.miedzy(5, 15), 0, L), liniowe('q', r.z(['A', 'C', 'E']), r.miedzy(5, 20), 0, L), sila('P', 'C', L1 * r.miedzy(0.45, 0.75), r.miedzy(20, 90)),
      ], (q) => {
        q.przekroj = { ksztalt: 'prostokat', b: r.z([250, 300]), h: r.z([450, 550]) };
        // Dwie warstwy z jednej strony, więc wysokości użyteczne wyraźnie się różnią.
        q.zbrojenie.prety = [
          { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: r.z([12, 16]), odX: 0, doX: L }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: r.z([20, 25]), odX: 0, doX: L },
          { id: 'g2', polozenie: 'gora', warstwa: 2, liczba: 4, srednica: 20, odX: 0, doX: L },
        ];
        q.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 6, ramiona: 2, rozstaw: r.z([200, 250]) }];
      });
      const { x, wzorzec, silnik, obieStrony } = przeglad(p);
      x.forEach((v, i) => {
        if (Number.isNaN(wzorzec[i]!)) return;
        porownan++;
        expect(silnik[i]!, `belka ${k}, x = ${v}`).toBeGreaterThanOrEqual(wzorzec[i]! * (1 - 1e-6));
        expect(silnik[i]!, `belka ${k}, x = ${v}`).toBeLessThanOrEqual(obieStrony[i]! * (1 + 1e-6));
        if (Number.isFinite(obieStrony[i]!) && silnik[i]! < obieStrony[i]! * 0.99) zmienionych++;
      });
    }
    expect(porownan).toBeGreaterThan(2000);
    // Gdyby silnik zawsze brał słabszą stronę, test by tego nie zauważył, a wynik byłby za ostrożny.
    expect(zmienionych).toBeGreaterThan(200);
  });

  it('ślad mówi, która strona jest rozciągana i jaka część siły wtedy działa', () => {
    const w = analizuj(zBledow('strona-scinania'));
    if (!w.ok) throw new Error('statyka');
    const slad = sladObliczen(w, 'scinanie');
    expect(slad[0]).toMatchObject({ symbol: 'd', punkt: '6.2.2(1), 6.2.3(1)' });
    expect(slad[0]!.opis).toMatch(/rozciągan(y jest dół|a jest góra) belki.* \d+,\d% największej\.$/);
    expect(slad.at(-1)!.wynik).toBeCloseTo(w.analiza.sprawdzenia.find((s) => s.id === 'scinanie')!.wytezenie, 9);
  });
});
