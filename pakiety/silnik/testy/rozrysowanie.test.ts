/** Poziomy nośności, końce prętów i wymiarowanie w każdym miejscu. Zadania z research/22c, rozdział 9, i wzory zamknięte. */
import { describe, expect, it } from 'vitest';
import { miejscaWymiarowania, rozrysujPrety, wymiarujZginanie, type GrupaPretow, type Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, swobodna } from './pomoc.ts';

const grupa = (id: string, polozenie: GrupaPretow['polozenie'], liczba: number, odX: number, doX: number, srednica = 20): GrupaPretow => ({ id, polozenie, warstwa: 1, liczba, srednica, odX, doX });

describe('poziomy nośności', () => {
  it('opisują pręty, które w danym miejscu są zakotwione, a między nimi zostaje skos', () => {
    const { model, analiza } = policz(swobodna(8, [liniowe('G', 'G', 20, 0, 8)], (p) => { p.zbrojenie.prety = [grupa('a', 'dol', 2, 0, 8), grupa('b', 'dol', 2, 1.5, 6.5), grupa('c', 'dol', 1, 1.5, 6.5, 16)]; }));
    const dol = rozrysujPrety(model, analiza)!.poziomy.filter((p) => p.strona === 'dol');
    expect(dol.map((p) => p.sklad.map((s) => `${s.liczba}φ${s.srednica}`).join('+'))).toEqual(['2φ20', '4φ20+1φ16', '2φ20']);
    expect(dol[0]!.do).toBeCloseTo(1.5, 6);
    expect(dol[1]!.od).toBeGreaterThan(1.5);
    expect(dol[1]!.MRd).toBeGreaterThan(2 * dol[0]!.MRd);
  });
});

describe('gdzie pręt przestaje być potrzebny', () => {
  /** Belka 8 m, w środku q·L²/8. Dwa pręty biegną do końca, dwa kończą się wcześniej. */
  const belka = (odX: number) => swobodna(8, [liniowe('G', 'G', 20, 0, 8)], (p) => { p.zbrojenie.prety = [grupa('a', 'dol', 2, 0, 8), grupa('b', 'dol', 2, odX, 8 - odX), grupa('g', 'gora', 2, 0, 8, 12)]; });

  it('tam, gdzie przesunięta parabola schodzi do nośności pozostałych', () => {
    const { model, analiza } = policz(belka(1));
    const r = rozrysujPrety(model, analiza)!;
    const [lewy, prawy] = r.konce.filter((k) => k.indeksGrupy === 1);
    const MRd = r.poziomy.find((p) => p.strona === 'dol')!.MRd;
    const q = 1.35 * 20;
    // M(x) = q·x·(8 - x)/2 = M_Rd, a potem o a_l bliżej podpory. a_l = 0,9·d·cotθ/2, cotθ = 2 przy małym ścinaniu.
    const x = 4 - Math.sqrt(16 - (2 * MRd) / q);
    const d = 500 - 25 - 8 - 10;
    expect(lewy!.zbedny.M).toBeCloseTo(MRd, 6);
    expect(lewy!.zbedny.x).toBeCloseTo(x - (0.9 * d * 2) / 2000, 2);
    expect(prawy!.zbedny.x).toBeCloseTo(8 - lewy!.zbedny.x, 6);
  });

  it('koniec w `najblizej` jeszcze wystarcza, a 5 cm dalej już nie', () => {
    const pierwszy = policz(belka(1));
    const { najblizej } = rozrysujPrety(pierwszy.model, pierwszy.analiza)!.konce.find((k) => k.indeksGrupy === 1 && k.koniec === 'odX')!;
    expect(policz(belka(najblizej - 0.002)).jedno('zginanie').wytezenie).toBeLessThanOrEqual(1.001);
    expect(policz(belka(najblizej + 0.05)).jedno('zginanie').wytezenie).toBeGreaterThan(1.005);
  });

  it('pręt tak krótki, że nie sięga miejsca, w którym jest potrzebny, dalej wie, dokąd ma sięgnąć', () => {
    const { model, analiza } = policz(swobodna(8, [liniowe('G', 'G', 20, 0, 8)], (p) => { p.zbrojenie.prety = [grupa('a', 'dol', 2, 0, 8), grupa('b', 'dol', 2, 0, 0.5)]; }));
    const pelny = policz(belka(1));
    const [krotki, dlugi] = [rozrysujPrety(model, analiza)!, rozrysujPrety(pelny.model, pelny.analiza)!].map((r) => r.konce.find((k) => k.indeksGrupy === 1 && k.koniec === 'doX')!);
    expect(krotki!.zbedny.x).toBeCloseTo(dlugi!.zbedny.x, 1);
  });

  it('bez prętów do pokazania lista jest pusta, a w belce zginanej w bok nie ma jej wcale', () => {
    const { model, analiza } = policz(swobodna(4, [liniowe('G', 'G', 5, 0, 4)]));
    expect(rozrysujPrety(model, analiza)!.konce.filter((k) => k.strona === 'gora')).toEqual([]);
    const bok = policz(swobodna(4, [{ ...liniowe('W', 'wiatr', 3, 0, 4), kat: 90 } as Projekt['obciazenia'][number]]));
    expect(rozrysujPrety(bok.model, bok.analiza)).toBeNull();
  });

  it('60 losowych belek: koniec w `najblizej` daje wykorzystanie najwyżej 1 wszędzie, gdzie pełny pręt wystarcza', () => {
    const r = losowe(77);
    let sprawdzonych = 0;
    for (let k = 0; k < 60; k++) {
      const [L1, L2] = [r.miedzy(4, 8), r.miedzy(4, 8)];
      const L = L1 + L2;
      const b = (odX: number, doX: number) => belkaNaPodporach([0, L1, L], L, [liniowe('g', 'G', 12, 0, L), liniowe('q', 'A', q, 0, L)], (p) => {
        p.belka.podpory[1]!.zespolona = zespolona;
        p.zbrojenie.prety = [grupa('d', 'dol', 4, 0, L), grupa('g', 'gora', 2, 0, L), grupa('n', 'gora', 3, odX, doX)];
      });
      const [q, zespolona] = [r.miedzy(5, 25), r.los() < 0.5];
      const pelna = policz(b(0, L));
      const konce = rozrysujPrety(pelna.model, pelna.analiza)!.konce.filter((q2) => q2.indeksGrupy === 2);
      if (konce.length < 2 || pelna.jedno('zginanie').wytezenie > 1) continue;
      const skrocona = policz(b(konce[0]!.najblizej, konce[1]!.najblizej));
      sprawdzonych++;
      // Krótszy pręt zmienia pole A_sl przy ścinaniu, a przez nie o kilka milimetrów samo a_l.
      expect(skrocona.jedno('zginanie').wytezenie, `belka ${k}`).toBeLessThanOrEqual(1.015);
    }
    expect(sprawdzonych).toBeGreaterThan(25);
  });
});

describe('wymiarowanie w każdym przęśle i nad każdą podporą', () => {
  it('zadanie 3: płyta sześcioprzęsłowa, momenty we wszystkich przęsłach i nad podporą B', () => {
    const osie = [0, 2.225, 4.325, 6.425, 8.525, 10.625, 12.58];
    const { model, analiza } = policz(belkaNaPodporach(osie, 12.58, [liniowe('G', 'G', 3.34, 0, 12.58), liniowe('Q', 'D', 6, 0, 12.58)], (p) => {
      p.przekroj = { ksztalt: 'prostokat', b: 1000, h: 100 };
      p.belka.podpory = p.belka.podpory.map((s) => ({ ...s, szerokosc: 0 }));
      p.zbrojenie.prety.forEach((g) => { g.srednica = 8; });
      p.parametry.ksi = 1.15 / 1.35;
    }));
    const M = miejscaWymiarowania(model).map((m) => [m.nazwa, wymiarujZginanie(model, analiza, m.strona, m)?.MEd] as const);
    const przesla = M.filter(([n]) => n.startsWith('Przęsło')).map(([, v]) => v!);
    expect(przesla).toHaveLength(6);
    [5.87, 3.69, 4.13, 4.01, 3.75, 4.6].forEach((v, i) => expect(Math.abs(przesla[i]! - v), `przęsło ${i + 1}`).toBeLessThan(0.006));
    expect(M.find(([n]) => n === 'Podpora B')![1]).toBeCloseTo(7.04, 2);
    // Na skrajnych podporach przegubowych nie ma czego wymiarować.
    expect(M[0]).toEqual(['Podpora A', undefined]);
    expect(M.at(-1)).toEqual(['Podpora G', undefined]);
  });

  it('wspornik i utwierdzenie też są podporami, a całość belki daje największe z miejsc', () => {
    const { model, analiza } = policz(belkaNaPodporach([1.5, 7], 7, [liniowe('G', 'G', 30, 0, 7)]));
    const miejsca = miejscaWymiarowania(model).map((m) => ({ ...m, w: wymiarujZginanie(model, analiza, m.strona, m) }));
    expect(miejsca.map((m) => [m.nazwa, m.w !== null])).toEqual([['Podpora A', true], ['Przęsło 1', true], ['Podpora B', false]]);
    for (const strona of ['dol', 'gora'] as const) {
      expect(wymiarujZginanie(model, analiza, strona)!.As1).toBe(Math.max(...miejsca.filter((m) => m.strona === strona).map((m) => m.w?.As1 ?? 0)));
    }
  });
});
