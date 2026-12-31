/**
 * Smukłość graniczna belki teowej, 7.4.2. Norma nie mówi, z jakiej szerokości liczyć ρ, więc rozstrzyga dokładne ugięcie z 7.4.3: metoda uproszczona
 * ma obiecywać tylko to, co ono potwierdza. Długość, przy której ugięcie wynosi L/250 przy σ_s = 310 MPa, daje dla zwykłych teowników l/d od 14 do 18.
 * Z ρ ze środnika wzór (7.16) daje od 11 do 17, a z ρ z szerokości półki od 42 do 113.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, sladObliczen, type Projekt } from '../src/index.ts';
import { smukloscPodstawowa } from '../src/sgu/ugiecia.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';

const [bw, h] = [250, 500];
const teowa = (L: number, q: number, zmien: (p: Projekt) => void = () => {}) => swobodna(L, [liniowe('g', 'G', q, 0, L)], (p) => {
  p.przekroj = { ksztalt: 'teowy', bw, h, bf: 1450, hf: 120, polka: 'gora' };
  zmien(p);
});

describe('stopień zbrojenia do (7.16) w belce teowej', () => {
  it('nie przyjmuje belki, która naprawdę ugina się za mocno', () => {
    const { jedno } = policz(teowa(8, 20));
    const [smuklosc, ugiecie] = [jedno('sgu-smuklosc-1'), jedno('sgu-ugiecie-1')];
    expect(ugiecie.wytezenie).toBeGreaterThan(1.05);
    expect(smuklosc.wartosc).toBeGreaterThan(smuklosc.granica);
    expect(smuklosc.opis).toContain('kazałaby policzyć ugięcie');
  });

  it('a krótszą, która się mieści, przyjmuje', () => {
    const { jedno } = policz(teowa(5, 40));
    expect(jedno('sgu-ugiecie-1').wytezenie).toBeLessThan(0.7);
    expect(jedno('sgu-smuklosc-1').wartosc).toBeLessThan(jedno('sgu-smuklosc-1').granica);
  });

  it('liczy ρ i ρ′ na szerokości środnika, a półkę szerszą niż 3·b_w uwzględnia mnożnikiem 0,8', () => {
    const { jedno, model } = policz(teowa(6, 30));
    const d = h - model.projekt.zbrojenie.otulina - 8 - 10;
    const As = 4 * Math.PI * 10 ** 2;
    const ro = As / (bw * d);
    const w = analizuj(teowa(6, 30));
    if (!w.ok) throw new Error('statyka');
    const kroki = sladObliczen(w, 'sgu-smuklosc-1');
    expect(kroki.find((k) => k.symbol === String.raw`\rho`)!.wynik).toBeCloseTo(ro, 9);
    expect(kroki.find((k) => k.symbol === String.raw`\delta_1`)!.wynik).toBe(0.8);
    // Tyle samo prętów po obu stronach, a ρ′ bierze się najwyżej jako połowę ρ.
    const podstawowa = smukloscPodstawowa({ K: 1, fck: 30, ro, roPrim: 0.5 * ro });
    expect((jedno('sgu-smuklosc-1').granica * jedno('sgu-stal').wartosc) / 310).toBeCloseTo(0.8 * podstawowa, 6);
  });

  it('w prostokącie nic się nie zmienia, a sama półka nie podnosi granicy', () => {
    const prostokat = policz(teowa(6, 15, (p) => { p.przekroj = { ksztalt: 'prostokat', b: bw, h }; })).jedno('sgu-smuklosc-1');
    const zPolka = policz(teowa(6, 15, (p) => { p.przekroj = { ksztalt: 'teowy', bw, h, bf: 700, hf: 120, polka: 'gora' }; }));
    // Szersza strefa ściskana trochę zmniejsza naprężenie w stali. Poza tym granica jest ta sama.
    const sigma = (p: ReturnType<typeof policz>) => p.jedno('sgu-stal').wartosc;
    const zProstokata = policz(teowa(6, 15, (p) => { p.przekroj = { ksztalt: 'prostokat', b: bw, h }; }));
    expect(zPolka.jedno('sgu-smuklosc-1').granica * sigma(zPolka)).toBeCloseTo(prostokat.granica * sigma(zProstokata), 6);
  });
});
