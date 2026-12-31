/** Rysy i ugięcie drogą uproszczoną: tablica 7.2N i składniki smukłości. Pełne liczby porównuje z Pythonem `weryfikacja/porownaj-zajecia.ts`. */
import { describe, expect, it } from 'vitest';
import { dwieDrogi, sredniceZTablicy, type Projekt } from '../src/index.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';

describe('tablica 7.2N', () => {
  it.each([[200, 0.3, 25], [280, 0.4, 16], [400, 0.2, 4], [220, 0.3, 20.5], [100, 0.3, 32], [450, 0.4, 6]])('σ = %f MPa, w = %f mm: ⌀%f', (sigma, w, fi) => {
    expect(sredniceZTablicy(sigma, w)).toBeCloseTo(fi, 9);
  });
  it('rysa spoza nagłówków bierze węższą kolumnę, a poza zakresem nie ma odpowiedzi', () => {
    expect(sredniceZTablicy(200, 0.35)).toBe(25);
    expect([sredniceZTablicy(451, 0.4), sredniceZTablicy(430, 0.2), sredniceZTablicy(200, 0.1)]).toEqual([null, null, null]);
  });
});

describe('dwie drogi obok siebie', () => {
  const belka = (L: number, q: number, zmien?: (p: Projekt) => void) => { const w = policz(swobodna(L, [liniowe('q', 'G', q, 0, L)], zmien)); return { ...w, drogi: dwieDrogi(w) }; };
  const krok = (d: ReturnType<typeof dwieDrogi>[number], symbol: string) => d.uproszczona!.kroki.find((k) => k.symbol === symbol)?.wynik;

  it('obie mówią o tym samym warunku, a grubszy pręt nie przechodzi przez tablicę', () => {
    const { drogi: [rysa, ugiecie], jedno } = belka(6, 35, (p) => { p.zbrojenie.prety[0]!.liczba = 2; p.zbrojenie.prety[0]!.srednica = 32; });
    expect([rysa!.dokladna, ugiecie!.dokladna]).toEqual([jedno('sgu-rysa'), jedno('sgu-ugiecie-1')]);
    expect(rysa!.uproszczona).toMatchObject({ wartosc: 32, wystarcza: false });
    expect(rysa!.uproszczona!.granica).toBeLessThan(32);
  });

  it('długa belka ze ściankami ma mniejszą granicę, a bez nich pełną', () => {
    const [ze, bez] = [500, null].map((n) => belka(10, 10, (p) => { p.belka.przyrostGraniczny = n; }).drogi[1]!);
    expect([krok(ze!, String.raw`\delta_2`), krok(bez!, String.raw`\delta_2`)]).toEqual([0.7, 1]);
    expect(ze!.uproszczona!.granica).toBeCloseTo(0.7 * bez!.uproszczona!.granica, 9);
  });

  it('belka, która nie pęka, nie ma czego ograniczać', () => {
    const [rysa] = belka(4, 3).drogi;
    expect([rysa!.uproszczona, rysa!.powod]).toEqual([null, expect.stringContaining('nie pęka')]);
  });

  it('każdy krok ma nazwę i sens, a belki zginanej też w bok uproszczenia nie obejmują', () => {
    for (const d of belka(6, 35).drogi) for (const k of d.uproszczona!.kroki) expect(k.nazwa && k.opis, k.symbol).toBeTruthy();
    const { drogi } = belka(6, 20, (p) => { p.obciazenia.push({ ...liniowe('w', 'wiatr', 3, 0, 6), kat: 90 } as Projekt['obciazenia'][number]); });
    expect(drogi).toEqual([]);
  });
});
