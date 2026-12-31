import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, KSZTALTY, PRZEKROJE_DOMYSLNE, zPrzekroj, type NaprezeniaStyczne, type Przekroj } from '@strzemie/silnik';
import { bledyWymiarow, nowyKsztalt, pochodzenie, przeciagnietyWymiar, przelaczWymiary, wymiar, zWymiarem } from '../src/przekroj/ksztalt.ts';
import { linieWymiarowe } from '../src/przekroj/linie.ts';
import { obrotNaRysunku, petlePrzeplywu, stopnie } from '../src/przekroj/obrot.ts';
import { gladkiRozklad, skokTau } from '../src/przekroj/odczyt.ts';
import { utworzRzut } from '../src/przekroj/uklad.ts';
import { dopasujKadr } from '../src/przekroj/WymiaryPrzekroju.tsx';

const PROSTOKAT: Przekroj = { ksztalt: 'prostokat', b: 300, h: 500 };
const pole = (p: Przekroj) => geometriaPrzekroju(p).A;

describe('zmiana kształtu', () => {
  it.each(KSZTALTY.filter((id) => id !== 'prostokat'))('%s: tyle samo betonu, a powrót przywraca prostokąt co do milimetra', (id) => {
    const nowy = nowyKsztalt(PROSTOKAT, id);
    expect(pole(nowy) / 150_000).toBeCloseTo(1, 3);
    expect(nowyKsztalt(nowy, 'prostokat')).toBe(PROSTOKAT);
  });
  it('typowe wymiary i z powrotem, a następny kształt zostaje przy tym samym wyborze', () => {
    const teowy = nowyKsztalt(PROSTOKAT, 'teowy');
    const typowy = przelaczWymiary(teowy, 'typowe');
    expect(typowy).toEqual(PRZEKROJE_DOMYSLNE.teowy);
    expect(nowyKsztalt(typowy, 'dwuteowy')).toEqual(PRZEKROJE_DOMYSLNE.dwuteowy);
    expect(przelaczWymiary(typowy, 'beton')).toEqual(teowy);
  });
  it('po ręcznej zmianie wymiaru punktem odniesienia jest nowy przekrój', () => {
    const wyzszy = zWymiarem(nowyKsztalt(PROSTOKAT, 'dwuteowy'), 'h', 700);
    expect(pochodzenie(wyzszy)?.wymiary).toBeNull();
    expect(pole(nowyKsztalt(wyzszy, 'prostokat')) / pole(wyzszy)).toBeCloseTo(1, 3);
  });
});

describe('wymiary', () => {
  const DWUTEOWY = PRZEKROJE_DOMYSLNE.dwuteowy;
  it('komunikat trafia do wymiaru, którego dotyczy', () => {
    expect([...bledyWymiarow({ ...DWUTEOWY, bw: 620 }).keys()]).toEqual(['bw']);
    expect([...bledyWymiarow({ ...DWUTEOWY, h: 200 }).keys()]).toEqual(['h']);
    expect(bledyWymiarow(DWUTEOWY).size).toBe(0);
  });
  it('przeciąganie zatrzymuje się na ostatnim poprawnym wymiarze', () => {
    // Środnik 180 nie może wyjść poza półki 500, a półki 150 + 180 muszą zostać niższe od belki.
    expect(przeciagnietyWymiar(DWUTEOWY, 'bw', 900, 5)).toBe(500);
    expect(przeciagnietyWymiar(DWUTEOWY, 'h', 100, 5)).toBe(335);
    expect(przeciagnietyWymiar(DWUTEOWY, 'h', 951, 5)).toBe(950);
    expect(przeciagnietyWymiar({ ...DWUTEOWY, bw: 187.5 }, 'bw', 203, 1)).toBe(203);
  });
  it.each(KSZTALTY)('%s: wymiar rośnie dokładnie o tyle, o ile odsuwa się uchwyt', (id) => {
    const p = PRZEKROJE_DOMYSLNE[id];
    for (const l of linieWymiarowe(p)) {
      const wiekszy = { ...p, [l.klucz]: wymiar(p, l.klucz) + 10 } as Przekroj;
      expect(zPrzekroj.safeParse(wiekszy).success).toBe(true);
      const po = linieWymiarowe(wiekszy).find((q) => q.klucz === l.klucz)!;
      const ruch = po.do.y - l.do.y + (po.do.z - l.do.z);
      // Wysokość całej belki przesuwa też inne linie, więc sprawdzamy tylko uchwyt tego wymiaru.
      expect(ruch * l.mnoznik, l.klucz).toBeCloseTo(10, 9);
      expect(Math.abs(l.do.y - l.od.y) + Math.abs(l.do.z - l.od.z), l.klucz).toBeCloseTo(wymiar(p, l.klucz), 9);
    }
  });
  it('chwycona krawędź zostaje pod palcem, dopóki przekrój się mieści', () => {
    const g = (h: number) => geometriaPrzekroju({ ...PROSTOKAT, h });
    const start = dopasujKadr(null, g(500), 'prostokat', 312, false);
    expect(dopasujKadr(start, g(540), 'prostokat', 312, true)).toBe(start);
    const pelny = dopasujKadr(start, g(900), 'prostokat', 312, true);
    expect(pelny.dol).toBe(start.dol);
    expect(pelny.dol - 900 * pelny.skala).toBeCloseTo(26, 6);
    expect(dopasujKadr(start, g(150), 'prostokat', 312, true)).toBe(start);
    expect(dopasujKadr(start, g(150), 'prostokat', 312, false).skala).toBeGreaterThan(start.skala);
  });
});

describe('naprężenia styczne na rysunku', () => {
  const tau = (rozklad: NaprezeniaStyczne['rozklad']): NaprezeniaStyczne => ({ rozklad, najwieksze: rozklad[0]!, skrecanie: [] });
  it('znajduje największy skok na styku półki, a nie na wysokości prętów', () => {
    const { polki } = geometriaPrzekroju(PRZEKROJE_DOMYSLNE.dwuteowy);
    const wynik = skokTau(tau([
      { y: 0, tau: 0 }, { y: 40, tau: 0 }, { y: 40, tau: 0.4 }, { y: 180, tau: 0.4 }, { y: 180, tau: 1.1 }, { y: 750, tau: 1.8 }, { y: 750, tau: 0.6 }, { y: 900, tau: 0 },
    ]), polki);
    expect(wynik).toEqual({ y: 750, strona: 'gora', wPolce: 0.6, wSrodniku: 1.8 });
    expect(skokTau(tau([{ y: 0, tau: 0 }, { y: 500, tau: 0 }]), geometriaPrzekroju(PROSTOKAT).polki)).toBeNull();
  });
  it('zagęszcza parabolę dokładnie i nie rusza skoków', () => {
    const p = (y: number) => ({ y, tau: (y * (100 - y)) / 2500 });
    const gesty = gladkiRozklad([p(0), p(50), p(100), { y: 100, tau: 3 }, { y: 200, tau: 3 }]);
    for (const q of gesty.filter((v) => v.y < 100)) expect(q.tau).toBeCloseTo(p(q.y).tau, 12);
    expect(gesty).toHaveLength(11);
    expect(gesty.slice(-2)).toEqual([{ y: 100, tau: 3 }, { y: 200, tau: 3 }]);
  });
});

describe('skręcanie na rysunku', () => {
  const x = Float64Array.from([0, 3, 6]);
  it('podaje kąt w stopniach i powiększenie wspólne dla całej belki', () => {
    // 2 mrad = 0,1146°. Do 12° brakuje 104 razy, więc z szeregu 1, 2, 5 zostaje 100.
    const kat = Float64Array.from([0, 2, 0]);
    expect(obrotNaRysunku(x, kat, 3).katowo).toBeCloseTo(0.114592, 6);
    expect(obrotNaRysunku(x, kat, 1.5).katowo).toBeCloseTo(0.057296, 6);
    expect([1.5, 3].map((v) => obrotNaRysunku(x, kat, v).powiekszenie)).toEqual([100, 100]);
    expect(obrotNaRysunku(x, new Float64Array(3), 3)).toEqual({ katowo: 0, powiekszenie: 1 });
    expect([0.114592, 0.0090123, 1.234, 0].map(stopnie)).toEqual(['0,11°', '0,009°', '1,2°', '0°']);
  });
  it('składa jedną pętlę z każdej rury, także przy odwrotnym zwrocie momentu', () => {
    const naroza = [{ y: 0, z: -50 }, { y: 0, z: 50 }, { y: 100, z: 50 }, { y: 100, z: -50 }];
    const obwod = (rura: number) => naroza.map((od, i) => ({ rura, od, do: naroza[(i + 1) % 4]!, t: 20, q: 1, tau: 1 }));
    const wstecz = (rura: number) => obwod(rura).map((s) => ({ ...s, od: s.do, do: s.od }));
    const r = utworzRzut({ skala: 1, x0: 100, dol: 100 });
    const petle = petlePrzeplywu([...obwod(0), ...wstecz(1)], r);
    expect(petle.map((p) => [p.rura, p.groty.length, p.grubosc])).toEqual([[0, 4, 20], [1, 4, 20]]);
    const wierzcholki = (d: string) => new Set(d.replaceAll(/[MZ]/g, '').split('L'));
    expect(wierzcholki(petle[0]!.linia)).toEqual(new Set(['150 100', '50 100', '50 0', '150 0']));
    expect(wierzcholki(petle[1]!.linia)).toEqual(wierzcholki(petle[0]!.linia));
    expect(petle[0]!.groty).not.toEqual(petle[1]!.groty);
  });
});
