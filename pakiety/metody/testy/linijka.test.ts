import { describe, expect, it } from 'vitest';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { losowe, p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { linijkaMnozenia, metodaSil, przemieszczenie, PRZYCZYNY, przygotujPrzemieszczenie, type Praca } from '../src/index.ts';

const naLiczbe = (tekst: string): number => Number(tekst.replaceAll(/\s/g, '').replace(',', '.'));

function policzSkladnik(tekst: string): number {
  const [iloczyn, przez = '1'] = tekst.split(' : ');

  const czynniki = iloczyn!.split(' · ').map((c) => {
    const [licznik, mianownik = '1'] = c.split('/');

    return naLiczbe(licznik!) / naLiczbe(mianownik);
  });

  return czynniki.reduce((s, c) => s * c, 1) / naLiczbe(przez);
}

interface PoliczonyWiersz {
  suma: number;
  skladniki: number[];
}

function policzLinijke(tekst: string): PoliczonyWiersz {
  const [, nawias] = /\((.*)\)/.exec(tekst)!;
  const skladniki = nawias!.split(/ (?=[-+] )/).map((s) => (s.startsWith('-') ? -1 : 1) * policzSkladnik(s.replace(/^[-+] ?/, '')));

  return { suma: skladniki.reduce((s, v) => s + v, 0), skladniki };
}

const glowny = (praca: Praca) => praca.mnozenia.find((m) => m.wielkosc === 'M');

describe('δ w jednym wierszu do przepisania', () => {
  it('słup 4 m z ryglem 3 + 1 m: δ₁₁ = 45/EI i δ₁P = −2037/EI z dwóch figur na pręt', () => {
    const rama = uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 3, 4, WALEK), w('D', 4, 4)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'D', P: 30 }, { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 4, q1: 6, q2: 6, pochylenie: 90 }],
    });

    const m = metodaSil(rama, [{ co: 'podpora', wezel: 'C', ruch: 'y' }])!;
    const linijka = linijkaMnozenia(glowny(m.delta[0]![0]!)!, m.EI, 'EI', String.raw`\delta_{11}`);

    expect(linijka.tekst).toBe('δ11 = (3 · 4 · 3 + 1/2 · 3 · 3 · 2) / EI = 45 / EI');
    expect(linijka.tex).toContain(String.raw`\tfrac{1}{2} \cdot 3 \cdot 3 \cdot 2`);
    expect(m.wolne.sily[0]!.razem * m.EI).toBeCloseTo(-2037, 0);
  });

  it('losowe układy: policzony na kalkulatorze wiersz daje to, co stoi po znaku równości', () => {
    let policzone = 0;

    for (let ziarno = 1; policzone < 200; ziarno++) {
      const u = losowyUklad(ziarno, { przestrzen: false, kratownica: false });
      const z = przygotujPrzemieszczenie(u, { wezel: losowe(ziarno).z(u.wezly).id });

      if (!z.ok) continue;

      const iloczyn = glowny(przemieszczenie(z, PRZYCZYNY, z.kierunki[0]!));

      if (!iloczyn) continue;

      const EI = iloczyn.odcinki[0]!.sztywnosc;
      const { suma, skladniki } = policzLinijke(linijkaMnozenia(iloczyn, EI, 'EI', 'v').tekst);
      const najwiekszy = Math.max(...skladniki.map(Math.abs));

      expect(skladniki).toHaveLength(iloczyn.figury.length);
      expect(Math.abs(suma - iloczyn.suma * EI) / najwiekszy, `ziarno ${ziarno}`).toBeLessThan(2e-3 * Math.sqrt(skladniki.length));
      policzone++;
    }
  });
});
