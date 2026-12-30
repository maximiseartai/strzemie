import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, KSZTALTY, nowyProjekt, przekrojSprezysty, rdzenPrzekroju, stanOdSily, tenSamBeton, type Przekroj } from '@strzemie/silnik';
import {
  miejscePodpisu, miejsceSily, mimosrodNaStart, mimosrodPunktu, mimosrodZEkranu, opisNaprezen, osWPolu, prostaWPolu, punktSilyNaPrzekroju, ramkaTekstu, silaNaStart,
  utworzPole, wierszeCharakterystyk,
} from '../src/przekroj/rdzen.ts';

const przekroje = KSZTALTY.map((k): Przekroj => tenSamBeton(nowyProjekt().przekroj, k).przekroj);
/** Od najwęższego do najszerszego panelu bocznego, bez marginesów, i telefon. */
const SZEROKOSCI = [232, 312, 358, 512];

describe('rdzeń na rysunku', () => {
  it('przekrój i jego otoczenie mieszczą się w panelu każdej szerokości', () => {
    for (const p of przekroje) {
      const g = geometriaPrzekroju(p);
      for (const szerokosc of SZEROKOSCI) {
        const pole = utworzPole(g, szerokosc);
        const xy = g.obrys.map((q) => [pole.z(q.z), pole.y(q.y)] as const);
        expect(Math.min(...xy.map(([x]) => x))).toBeGreaterThanOrEqual(51);
        expect(Math.max(...xy.map(([x]) => x))).toBeLessThanOrEqual(szerokosc - 51);
        expect(Math.min(...xy.map(([, y]) => y))).toBeGreaterThanOrEqual(31);
        expect(Math.max(...xy.map(([, y]) => y))).toBeLessThanOrEqual(pole.wysokosc - 31);
      }
    }
  });

  it('siła stoi tam, gdzie ją puszczono: w prawo na ekranie to dodatni mimośród', () => {
    const g = geometriaPrzekroju({ ksztalt: 'prostokat', b: 300, h: 500 });
    const p = przekrojSprezysty(g);
    const pole = utworzPole(g, 312);
    const [x0, y0] = [pole.z(0), pole.y(250)];
    const e = mimosrodZEkranu(p, pole, x0 + 22, y0 - 44, false);
    expect(e).toEqual({ wBok: 50, wGore: 100 });
    expect(miejsceSily(p, pole, e)).toEqual({ x: expect.closeTo(x0 + 22, 6), y: expect.closeTo(y0 - 44, 6), poza: false });
    expect(mimosrodPunktu(p, punktSilyNaPrzekroju(p, e))).toEqual(e);
    // Przy osi siła na nią przeskakuje, a z klawiszem Alt nie.
    expect(mimosrodZEkranu(p, pole, x0 + 4, y0 - 44, false).wBok).toBe(0);
    expect(mimosrodZEkranu(p, pole, x0 + 4, y0 - 44, true).wBok).toBe(9);
    // Siła z belki bywa daleko poza przekrojem. Zostaje wtedy na brzegu rysunku.
    const daleko = miejsceSily(p, pole, { wBok: 0, wGore: 5000 });
    expect(daleko.poza).toBe(true);
    expect(daleko.y).toBeCloseTo(12, 6);
  });

  it('na start wszystko jest ściskane, ale już nierówno', () => {
    for (const przekroj of przekroje) {
      const g = geometriaPrzekroju(przekroj);
      const p = przekrojSprezysty(g);
      const s = stanOdSily(p, -silaNaStart(p.A) * 1e3, punktSilyNaPrzekroju(p, mimosrodNaStart(p, rdzenPrzekroju(p))));
      expect(s.max).toBeLessThan(0);
      expect(s.max - s.min).toBeGreaterThan(0.5);
      expect(opisNaprezen(s, 2.9)).toBe('Cały przekrój jest ściskany.');
    }
  });

  it('zdanie mówi o tym samym, co liczby', () => {
    expect(opisNaprezen({ min: -5, max: 1 }, 2.9)).toBe('Część przekroju jest rozciągana.');
    expect(opisNaprezen({ min: -5, max: 3 }, 2.9)).toBe('Rozciągany beton pęknie.');
    expect(opisNaprezen({ min: 0.5, max: 1 }, 2.9)).toBe('Cały przekrój jest rozciągany.');
    expect(opisNaprezen({ min: 0, max: 0 }, 2.9)).toBe('Bez siły nie ma naprężeń.');
  });

  it('prosta sięga brzegów pola, a ta poza polem znika', () => {
    const pole = { szerokosc: 300, wysokosc: 200 };
    expect(prostaWPolu({ x: 100, y: 50 }, 0, pole)).toEqual([0, 50, 300, 50]);
    expect(prostaWPolu({ x: 100, y: 50 }, 90, pole)!.map((v) => Math.round(v))).toEqual([100, 0, 100, 200]);
    expect(prostaWPolu({ x: 100, y: 250 }, 0, pole)).toBeNull();
  });

  it('podpis osi nie zasłania liczb, siły ani rdzenia, gdziekolwiek stoi siła', () => {
    for (const przekroj of przekroje) {
      const g = geometriaPrzekroju(przekroj);
      const p = przekrojSprezysty(g);
      const rdzen = rdzenPrzekroju(p);
      for (const szerokosc of SZEROKOSCI) {
        const pole = utworzPole(g, szerokosc);
        const xy = rdzen.map((q) => [pole.z(q.z), pole.y(q.y)] as const);
        const srodek = { x0: Math.min(...xy.map(([x]) => x)), y0: Math.min(...xy.map(([, y]) => y)), x1: Math.max(...xy.map(([x]) => x)), y1: Math.max(...xy.map(([, y]) => y)) };
        const beton = { x0: pole.z(g.szerokoscCalkowita.do), y0: pole.y(g.h), x1: pole.z(g.szerokoscCalkowita.od), y1: pole.y(0) };
        for (let kat = 0; kat < 360; kat += 15) {
          const e = mimosrodZEkranu(p, pole, pole.z(p.zc) + 60 * Math.cos((kat * Math.PI) / 180), pole.y(p.yc) + 60 * Math.sin((kat * Math.PI) / 180), true);
          const os = osWPolu(stanOdSily(p, -1e6, punktSilyNaPrzekroju(p, e)).os!, pole);
          if (!os) continue;
          const miejsce = miejscePodpisu('oś obojętna', os, pole, beton, [srodek]);
          const r = ramkaTekstu('oś obojętna', miejsce.x, miejsce.y);
          expect(r.x0 >= 0 && r.x1 <= pole.szerokosc && r.y0 >= 0 && r.y1 <= pole.wysokosc).toBe(true);
          expect(r.x0 < srodek.x1 && srodek.x0 < r.x1 && r.y0 < srodek.y1 && srodek.y0 < r.y1, `${przekroj.ksztalt}, ${szerokosc} px, ${kat}°`).toBe(false);
        }
      }
    }
  });

  it('tabela podaje charakterystyki w centymetrach, a momenty główne tylko bez osi symetrii', () => {
    const wiersze = (przekroj: Przekroj) => Object.fromEntries(wierszeCharakterystyk(przekrojSprezysty(geometriaPrzekroju(przekroj)), null).map((w) => [w.nazwa, w.wartosci.map((v) => v.replace(/\s/g, ' '))]));
    // 30 × 50 cm: A = 1500, I = 30·50³/12 i 50·30³/12, i = h/√12 i b/√12, W = b·h²/6 i h·b²/6.
    expect(wiersze({ ksztalt: 'prostokat', b: 300, h: 500 })).toEqual({
      Pole: ['1 500'], 'Środek ciężkości': ['25,0'], 'Moment bezwładności': ['312 500', '112 500'], 'Promień bezwładności': ['14,4', '8,7'], 'Wskaźnik wytrzymałości': ['12 500', '7 500'],
    });
    expect(wiersze(tenSamBeton(nowyProjekt().przekroj, 'katowy').przekroj)).toHaveProperty(['Największy moment główny']);
  });
});
