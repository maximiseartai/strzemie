/** Wartości podane przez użytkownika, które wychodzą poza normę: program liczy dalej, ale nazywa każdą jednym zdaniem. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { betonZBadan, nowyProjekt, projektStartowy, PRZYKLADY, zProjekt, type Projekt } from '../src/index.ts';
import { odczytajJson } from '../src/granica.ts';
import { uwagiPozaNorma } from '../src/poza-norma.ts';
import { liniowe, losowe, policz, sila, swobodna, zBledow } from './pomoc.ts';

const BEZ_SENSU = new URL('../../../weryfikacja/od-zera/bledy/poza-norma.json', import.meta.url);

const zParametrami = (zmiany: Partial<Projekt['parametry']>): Projekt => ({ ...nowyProjekt(), parametry: { ...nowyProjekt().parametry, ...zmiany } });

describe('wartości poza normą', () => {
  it('projekty z wartościami z załącznika krajowego nie dostają żadnej uwagi', () => {
    for (const p of [nowyProjekt(), projektStartowy(), ...PRZYKLADY.map((q) => q.projekt)]) expect(uwagiPozaNorma(p), p.nazwa).toEqual([]);
  });

  it.each([
    ['cotThetaMax', { cotThetaMax: 2.5 }, 'NA.2.5'], ['cotTheta', { cotTheta: 2.3, cotThetaMax: 2.5 }, 'NA.2.5'], ['cotThetaMin', { cotThetaMin: 1.8, cotThetaMax: 1.5 }, 'program bierze największy: 1,50'],
    ['gammaC', { gammaC: 1 }, 'NA.2'], ['gammaS', { gammaS: 1 }, 'NA.2'], ['gammaQ', { gammaQ: 0 }, 'A1.2(B)'], ['gammaQ', { gammaQ: 1.2 }, 'A1.2(B)'], ['gammaGsup', { gammaGsup: 1 }, 'A1.2(B)'],
    ['alfaCC', { alfaCC: 1.1 }, '3.1.6(1)P'], ['alfaCT', { alfaCT: 1.2 }, '3.1.6(2)P'],
  ] as const)('%s: jedno zdanie przy właściwym polu', (pole, zmiany, tresc) => {
    const uwagi = uwagiPozaNorma(zParametrami(zmiany));
    expect(uwagi.map((u) => u.pole)).toEqual([`parametry.${pole}`]);
    expect(uwagi[0]!.tresc).toContain(tresc);
    expect(uwagi[0]!.tresc.match(/\.(\s|$)/g)).toHaveLength(1);
    // Belka dalej się liczy, a zdanie stoi przy jej wyniku.
    expect(policz(zParametrami(zmiany)).analiza.uwagi).toContainEqual(uwagi[0]);
  });

  it('projekt z γQ = 0 i cot θ = 2,6 już się nie otwiera, a przy każdej wartości stoi, co wpisać', () => {
    const w = odczytajJson(zProjekt, readFileSync(BEZ_SENSU, 'utf8'));

    expect(w.ok ? '' : w.powod).toMatch(/cot θ: od 1 do 2,5\.[^]*parametry\.cotThetaMin[^]*γQ: od 1 do 3\.[^]*parametry\.gammaQ/);
  });

  it('γQ = 1,35 jest poprawne dla suwnicy, a dla stropu za małe', () => {
    const p = (dzialanie: 'suwnica' | 'A') => ({ ...swobodna(6, [sila('P', dzialanie, 3, 50)]), parametry: { ...nowyProjekt().parametry, gammaQ: 1.35 } });
    expect(uwagiPozaNorma(p('suwnica'))).toEqual([]);
    expect(uwagiPozaNorma(p('A')).map((u) => u.pole)).toEqual(['parametry.gammaQ']);
    // Bez obciążeń zmiennych współczynnik niczego nie zmienia.
    expect(uwagiPozaNorma({ ...swobodna(6, [liniowe('g', 'G', 10, 0, 6)]), parametry: { ...nowyProjekt().parametry, gammaQ: 0 } })).toEqual([]);
  });

  it('betonowi z odwiertów wolno mieć γC = 1,3, a nowemu nie', () => {
    const p = zParametrami({ gammaC: 1.3 });
    expect(uwagiPozaNorma(p)).toHaveLength(1);
    expect(uwagiPozaNorma({ ...p, materialy: { ...p.materialy, betonZBadan: { srednia: 33 } } })).toEqual([]);
  });

  it('pręt fi 40: zdanie o 8.8, a fi 32 jeszcze nie', () => {
    const p = (srednica: number) => swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (q) => { q.zbrojenie.prety.forEach((g) => { g.srednica = srednica; g.liczba = 2; }); });
    expect(uwagiPozaNorma(p(32))).toEqual([]);
    // Dwie grupy o tej samej średnicy to jedno zdanie.
    expect(uwagiPozaNorma(p(40)).map((u) => u.pole)).toEqual(['zbrojenie.prety.0']);
  });
});

describe('beton z badań mocniejszy od C90/105', () => {
  it('f_ck = 260 MPa liczy się jak 90 i nic nie ma ujemnej wytrzymałości', () => {
    const p = zBledow('fck-ponad-90');
    const { jedno, analiza } = policz(p);
    // 0,85·(1 − 90/250)·90/1,4, a przed naprawą −6,31.
    expect(jedno('docisk').granica).toBeCloseTo(34.97, 2);
    expect(analiza.uwagi.filter((u) => u.tresc.includes('C90/105'))).toHaveLength(1);
  });

  it('losowe wytrzymałości: do 90 MPa bez zmian, a wyżej zawsze ten sam beton', () => {
    const r = losowe(90);
    const najmocniejszy = betonZBadan({ charakterystyczna: 90 });
    for (let k = 0; k < 60; k++) {
      const fck = r.miedzy(5, 1000);
      const b = betonZBadan(r.los() < 0.5 ? { charakterystyczna: fck } : { srednia: Math.min(fck + 8, 2 * fck) });
      if (fck > 90) expect(b).toEqual(najmocniejszy);
      else expect(b.fck).toBeCloseTo(fck, 9);
      const w = policz({ ...nowyProjekt(), materialy: { ...nowyProjekt().materialy, betonZBadan: { charakterystyczna: fck } } });
      for (const s of w.analiza.sprawdzenia) expect(s.granica, `${s.id} przy ${fck}`).toBeGreaterThanOrEqual(0);
      expect(w.analiza.uwagi.some((u) => u.tresc.includes('C90/105'))).toBe(fck > 90);
    }
  });
});
