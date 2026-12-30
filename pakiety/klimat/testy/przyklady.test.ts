/**
 * Przykłady policzone przez innych i opublikowane w sieci. Liczby są z nich, a nie z tego pakietu.
 *
 * PWr: Politechnika Wrocławska, „Obciążenie wiatrem, przykłady”, wbliw.pwr.edu.pl, plik obciazenie_wiatrem_przyklady_5.pdf.
 * SX016: Access Steel SX016a-PL-EU, „Zestawienie obciążeń działających na powierzchnię budynku”,
 * https://www.piks.com.pl/wp-content/uploads/2015/05/SX016a-PL-EU-corr.pdf
 */
import { describe, expect, test } from 'vitest';
import { cisnienieSzczytowe } from '../src/index.ts';
import { pasmo, schemat, wiatr, wynikKroku } from './pomoc.ts';

/** Bez ciśnienia w środku i przy pasmie 1 m obciążenie w kN/m to ciśnienie zewnętrzne w kN/m². */
const naMetr = { rozstaw: 1 } as const;
const samoZewnetrzne = { wewnetrzne: [0], cisnienie: 'wzor' as const };

describe('PWr, przykład 1: ściany, strefa 1, teren I, h/d = 0,889', () => {
  const w = wiatr({ wysokoscNpm: 150, wiatr: { strefa: 1, teren: 'I', kierunkowy: 0.8, ...samoZewnetrzne }, hala: { rozpietosc: 9, dlugosc: 15, okap: 8, dach: { rodzaj: 'plaski' }, ...naMetr } });
  test('ciśnienie 0,539 kN/m² ze wzoru (4.8)', () => expect(wynikKroku(w, 'q_p(z_e)')).toBeCloseTo(0.5386, 4));
  test('pole D 0,423 i E −0,253 kN/m²', () => {
    const s = schemat(w, /z lewej, pole I ssane/);
    expect(pasmo(s, 'scianaLewa').q1).toBeCloseTo(0.423, 3);
    expect(pasmo(s, 'scianaPrawa').q1).toBeCloseTo(-0.253, 3);
  });
});

describe('PWr, przykład 2: strefa 3 na 800 m n.p.m., teren III', () => {
  const dane = { strefa: 3 as const, teren: 'III' as const, kierunkowy: 0.8, ...samoZewnetrzne };
  test('rzadsze powietrze i mocniejszy wiatr dają 0,579 kN/m²', () => expect(cisnienieSzczytowe(dane, 800, 10)).toBeCloseTo(0.5791, 4));
  test('wiatr na dłuższy bok: D 0,463, E −0,299 kN/m²', () => {
    const s = schemat(wiatr({ wysokoscNpm: 800, wiatr: dane, hala: { rozpietosc: 7.5, dlugosc: 30, okap: 10, dach: { rodzaj: 'plaski' }, ...naMetr } }), /z lewej, pole I ssane|z lewej, dach ssany/);
    expect(pasmo(s, 'scianaLewa').q1).toBeCloseTo(0.463, 3);
    expect(pasmo(s, 'scianaPrawa').q1).toBeCloseTo(-0.299, 3);
  });
  test.each([['A', 0.75, -0.695], ['B', 4, -0.463], ['C', 15, -0.29]])('wiatr na krótszy bok: pole %s', (pole, odSzczytu, q) => {
    const w = wiatr({ wysokoscNpm: 800, wiatr: dane, hala: { rozpietosc: 7.5, dlugosc: 30, okap: 10, dach: { rodzaj: 'plaski' }, odSzczytu, ...naMetr } });
    expect(pasmo(w.schematy.find((s) => s.nazwa.includes('wzdłuż hali'))!, 'scianaLewa', pole).q1).toBeCloseTo(q, 3);
  });
});

describe('PWr, przykład 3: dach dwuspadowy 25°, strefa 2, teren II, h = 10 m', () => {
  const okap = 10 - 3.75 * Math.tan((25 * Math.PI) / 180);
  const dach = (odSzczytu?: number) => wiatr({
    wiatr: { strefa: 2, teren: 'II', ...samoZewnetrzne },
    hala: { rozpietosc: 7.5, dlugosc: 30, okap, dach: { rodzaj: 'dwuspadowy', spadek: 25 }, ...naMetr, ...(odSzczytu !== undefined && { odSzczytu }) },
  });
  const q = (s: ReturnType<typeof schemat>) => Object.fromEntries(s.pasma.filter((p) => p.powierzchnia === 'dach').map((p) => [p.pole, Number(p.q1.toFixed(3))]));
  test('ciśnienie 0,981 kN/m²', () => expect(wynikKroku(dach(), 'q_p(z_e)')).toBeCloseTo(0.9807, 4));
  test('cztery przypadki w środku hali', () => {
    const w = dach();
    expect(q(schemat(w, /z lewej, nawietrzna dociskana, zawietrzna bez/))).toEqual({ G: 0.523, H: 0.327, J: 0, I: 0 });
    expect(q(schemat(w, /z lewej, nawietrzna ssana, zawietrzna ssana/))).toEqual({ G: -0.588, H: -0.229, J: -0.654, I: -0.392 });
    expect(q(schemat(w, /z lewej, nawietrzna dociskana, zawietrzna ssana/))).toEqual({ G: 0.523, H: 0.327, J: -0.654, I: -0.392 });
    expect(q(schemat(w, /z lewej, nawietrzna ssana, zawietrzna bez/))).toEqual({ G: -0.588, H: -0.229, J: 0, I: 0 });
  });
  test('przy szczycie zamiast G jest F: −0,621 kN/m²', () => expect(q(schemat(dach(3), /z lewej, nawietrzna ssana, zawietrzna ssana/)).F).toBe(-0.621));
  test('wiatr na szczyt: I −0,490, H −0,719 kN/m²', () => {
    expect(q(dach().schematy.at(-1)!)).toEqual({ I: -0.49 });
    expect(q(dach(3).schematy.find((s) => s.nazwa.includes('wzdłuż hali'))!)).toEqual({ H: -0.719 });
  });
});

describe('SX016: hala 72 × 30 m, spadek 5°, ramy co 7,2 m', () => {
  /** Przykład ma inny wzór na ciśnienie (4.4), a załącznik polski własny na c_r. Ten iloraz przenosi wynik na ciśnienie z przykładu. */
  const w = wiatr({ wiatr: { strefa: 2, teren: 'II', cisnienie: 'wzor' }, hala: { rozpietosc: 30, dlugosc: 72, okap: 7.3 - 15 * Math.tan((5 * Math.PI) / 180), dach: { rodzaj: 'dwuspadowy', spadek: 5 }, rozstaw: 7.2 } });
  const skala = 0.911 / wynikKroku(w, 'q_p(z_e)');
  const s = schemat(w, /z lewej, nawietrzna ssana, zawietrzna ssana, c_pi = \+0,2/);
  test('wysokość okapu 5,988 m i pole G na 1,46 m', () => {
    expect(pasmo(s, 'scianaLewa').do).toBeCloseTo(5.988, 3);
    expect(pasmo(s, 'dach', 'G').do).toBeCloseTo(1.46, 2);
  });
  test('zawietrzna ściana i dach w kN/m: E 3,28, G 9,18, H, I i J 5,25', () => {
    expect(-pasmo(s, 'scianaPrawa').q1 * skala).toBeCloseTo(3.28, 2);
    expect(-pasmo(s, 'dach', 'G').q1 * skala).toBeCloseTo(9.18, 2);
    for (const pole of ['H', 'I', 'J']) expect(-pasmo(s, 'dach', pole).q1 * skala).toBeCloseTo(5.25, 2);
  });
  test('nawietrzna ściana: 4,59 kN/m to w przykładzie samo ciśnienie z zewnątrz', () => {
    const zewnatrz = wiatr({ wiatr: { strefa: 2, teren: 'II', cisnienie: 'wzor', wewnetrzne: [0] }, hala: { rozpietosc: 30, dlugosc: 72, okap: 5.988, dach: { rodzaj: 'dwuspadowy', spadek: 5 }, rozstaw: 7.2 } });
    expect(pasmo(schemat(zewnatrz, /z lewej, nawietrzna ssana, zawietrzna ssana/), 'scianaLewa').q1 * skala).toBeCloseTo(4.59, 2);
  });
});
