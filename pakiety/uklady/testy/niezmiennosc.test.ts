/** Układy, które nie stoją: czy program je poznaje, czy ruch jest naprawdę ruchem bez oporu i czy każda poprawka wystarcza. */
import { describe, expect, it } from 'vitest';
import { policzUklad, RUCHY, wolneRuchy, zmienUklad, type Uklad, type UkladZmienny } from '../src/index.ts';
import { HAK, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Skladniki } from './pomoc.ts';
import { losowyUklad } from './losowy-uklad.ts';

function mechanizm(s: Skladniki): UkladZmienny & { uklad: Uklad } {
  const u = uklad(s);
  const wynik = policzUklad(u);
  if (wynik.ok || !wynik.mechanizm) throw new Error('Ten układ stoi.');
  return { ...wynik.mechanizm, uklad: u };
}

const osiowy = { praca: 'osiowa' } as const;

describe('znane mechanizmy', () => {
  it('rama z czterema przegubami przewraca się na bok', () => {
    const m = mechanizm({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 3), w('C', 5, 3), w('D', 5, 0, PRZEGUB)], prety: [p('s1', 'A', 'B'), p('r', 'B', 'C', { koniecOd: HAK, koniecDo: HAK }), p('s2', 'D', 'C')],
    });
    expect(m.brakuje).toBe(1);
    expect(m.chwiejny).toBe(false);
    expect(m.wezly).toEqual(['B', 'C']);
    expect(m.opis).toBe('Węzły B i C przesuną się w poziomie pod obciążeniem. Układ jest geometrycznie zmienny: brakuje mu jednej więzi. Podeprzyj węzeł B w poziomie, dodaj pręt między A i C albo połącz sztywno pręt r na początku.');
    const [, b, c] = m.ruch.wezly;
    expect(b!.przesuniecie[0]).toBeCloseTo(c!.przesuniecie[0], 9);
    expect(Math.abs(b!.przesuniecie[0])).toBeCloseTo(1, 9);
    expect(m.poprawki.map((z) => z[0]!.co)).toEqual(['podeprzyj', 'dodajPret', 'polaczSztywno', 'utwierdz']);
  });
  it('belka na dwóch wałkach przesuwa się cała', () => {
    const m = mechanizm({ wezly: [w('A', 0, 0, WALEK), w('B', 5, 0, WALEK)], prety: [p('1', 'A', 'B')] });
    expect(m.opis).toBe('Cała konstrukcja przesunie się w poziomie. Układ jest geometrycznie zmienny: brakuje mu jednej więzi. Zablokuj na podporze A przesuw w poziomie.');
    expect(m.poprawki).toEqual([[{ co: 'podeprzyj', wezel: 'A', ruch: 'x' }]]);
  });
  it('trzy przeguby na jednej prostej: więzi dość, a układ chwiejny', () => {
    const m = mechanizm({ wezly: [w('A', 0, 0, PRZEGUB), w('K', 4, 0), w('B', 8, 0, PRZEGUB)], prety: [p('1', 'A', 'K', { koniecDo: HAK }), p('2', 'K', 'B')] });
    expect(m.chwiejny).toBe(true);
    expect(m.opis).toMatch(/^Węzeł K przesunie się w pionie pod obciążeniem\. Więzi jest dość, ale źle stoją, więc układ jest chwiejny\./);
    expect(m.poprawki).toContainEqual([{ co: 'podeprzyj', wezel: 'K', ruch: 'y' }]);
  });
  it('trzy przeguby odchylone o milimetr stoją, a o setną milimetra nie', () => {
    const wygiety = (f: number) => policzUklad(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('K', 4, f), w('B', 8, 0, PRZEGUB)], prety: [p('1', 'A', 'K', { koniecDo: HAK }), p('2', 'K', 'B')] })).ok;
    expect(wygiety(1e-3)).toBe(true);
    expect(wygiety(1e-5)).toBe(false);
  });
  it('trzy podpory o reakcjach przecinających się w jednym punkcie', () => {
    const m = mechanizm({
      wezly: [w('A', 0, 0, WALEK), w('B', 4, 0, WALEK), w('C', 2, 3, trzyma({ y: true }))], prety: [p('1', 'A', 'C'), p('2', 'B', 'C')],
    });
    expect(m.chwiejny).toBe(true);
    expect(m.wezly).toHaveLength(3);
  });
  it('kratownica bez krzyżulca i kratownica z dwoma brakującymi', () => {
    const pola = (ile: number, krzyzulce: number[]): Skladniki => ({
      wezly: Array.from({ length: ile + 1 }, (_, i) => [w(`d${i}`, 3 * i, 0, i === 0 ? PRZEGUB : i === ile ? WALEK : undefined), w(`g${i}`, 3 * i, 3)]).flat(),
      prety: [
        ...Array.from({ length: ile }, (_, i) => [p(`pd${i}`, `d${i}`, `d${i + 1}`, osiowy), p(`pg${i}`, `g${i}`, `g${i + 1}`, osiowy)]).flat(),
        ...Array.from({ length: ile + 1 }, (_, i) => p(`s${i}`, `d${i}`, `g${i}`, osiowy)), ...krzyzulce.map((i) => p(`k${i}`, `d${i}`, `g${i + 1}`, osiowy)),
      ],
    });
    const jeden = mechanizm(pola(4, [0, 1, 3]));
    expect(jeden.brakuje).toBe(1);
    expect(jeden.poprawki).toContainEqual([{ co: 'dodajPret', od: 'd2', do: 'g3' }]);
    const dwa = mechanizm(pola(4, [0, 3]));
    expect(dwa.brakuje).toBe(2);
    expect(dwa.poprawki.some((z) => z.length === 2 && z.every((q) => q.co === 'dodajPret'))).toBe(true);
  });
  it('w przestrzeni: rama płaska bez podparcia z boku i pręt, który może się kręcić', () => {
    const wszystkie = { ruchy: [...RUCHY] };
    const bok = mechanizm({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 3), w('C', 5, 3), w('D', 5, 0, PRZEGUB)], prety: [p('s1', 'A', 'B'), p('r', 'B', 'C'), p('s2', 'D', 'C')], reszta: wszystkie });
    expect(bok.opis).toMatch(/^Węzły B i C przesuną się w bok pod obciążeniem\./);
    const skret = mechanizm({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, PRZEGUB)], prety: [p('1', 'A', 'B')], reszta: wszystkie });
    expect(skret.opis).toMatch(/^Pręt 1 obróci się wokół własnej osi\./);
    expect(skret.ruch.prety[0]!.skret).not.toBe(0);
    expect(skret.poprawki).toContainEqual([{ co: 'utwierdz', wezel: 'A' }]);
  });
  it('pręt, którego połączenia puszczają za dużo', () => {
    const m = mechanizm({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, UTWIERDZENIE)], prety: [p('1', 'A', 'B', { koniecOd: { obrot: 'wolny', pion: 'wolny' }, koniecDo: HAK })],
    });
    expect(m.opis).toMatch(/^Pręt 1 nie utrzyma się między węzłami/);
    expect(m.poprawki).toContainEqual([{ co: 'polaczSztywno', pret: '1', koniec: 'od' }]);
  });
  it('moment w węźle z samych przegubów i skręcanie pręta kratownicy to osobny powód, a nie mechanizm', () => {
    const kratownica = (o: Skladniki['obciazenia'], reszta = {}) => policzUklad(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, UTWIERDZENIE), w('C', 2, 3, undefined)], prety: [p('1', 'A', 'C', osiowy), p('2', 'B', 'C', osiowy)], obciazenia: o!, reszta,
    }));
    const moment = kratownica([{ rodzaj: 'momentWezla', wezel: 'C', M: 5 }]);
    expect(moment.ok || moment.uwagi[0]!.tresc).toMatch(/^Moment w węźle C nie ma czego zgiąć/);
    expect(moment.ok || moment.mechanizm).toBeNull();
    const przestrzenna = kratownica([{ rodzaj: 'skrecajacy', prety: ['1'], x: 1, T: 2 }], { ruchy: [...RUCHY], wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, UTWIERDZENIE), w('C', 2, 3, trzyma({ z: true }))] });
    expect(przestrzenna.ok || przestrzenna.uwagi[0]!.tresc).toMatch(/^Pręt 1 obróci się wokół własnej osi, bo obciążenie go skręca/);
  });
});

describe('losowe układy, które nie stoją', () => {
  const lista = [{ przestrzen: false }, { przestrzen: true }, { przestrzen: false, kratownica: true }, { przestrzen: true, kratownica: true }].flatMap((opcje) =>
    Array.from({ length: 150 }, (_, i) => losowyUklad(i + 1, opcje)).flatMap((u) => {
      const wynik = policzUklad(u);
      return !wynik.ok && wynik.mechanizm ? [{ u, m: wynik.mechanizm }] : [];
    }));

  it('jest ich dość dużo, a liczba brakujących więzi zgadza się z liczbą wolnych ruchów', () => {
    expect(lista.length).toBeGreaterThan(80);
    for (const { u, m } of lista) expect(m.brakuje).toBe(wolneRuchy(u));
  });
  it('w pokazanym ruchu żaden pręt się nie wydłuża, a podpory stoją', () => {
    for (const { u, m } of lista) {
      const wezel = new Map(u.wezly.map((v) => [v.id, v]));
      for (const q of m.ruch.prety) {
        const d = u.prety.find((v) => v.id === q.id)!;
        const [a, b] = [wezel.get(d.od)!, wezel.get(d.do)!];
        const os = [b.x - a.x, b.y - a.y, b.z - a.z];
        expect(Math.abs(os.reduce((s, v, k) => s + v * (q.do[k]! - q.od[k]!), 0)), `${u.nazwa}, pręt ${q.id}`).toBeLessThan(1e-6);
      }
      for (const q of m.ruch.wezly) {
        const podpora = wezel.get(q.id)!.podpora;
        if (podpora && !podpora.obrot) (['x', 'y', 'z'] as const).forEach((k, i) => { if (podpora.wiezy[k] !== 'wolny') expect(Math.abs(q.przesuniecie[i]!)).toBeLessThan(1e-7); });
      }
    }
  });
  it('każda poprawka sama wystarcza, a prawie każdy układ jakąś dostaje', () => {
    for (const { u, m } of lista) for (const z of m.poprawki) expect(policzUklad(zmienUklad(u, z)).ok || wolneRuchy(zmienUklad(u, z)) === 0, `${u.nazwa}: ${JSON.stringify(z)}`).toBe(true);
    expect(lista.filter(({ m }) => m.poprawki.length > 0).length / lista.length).toBeGreaterThan(0.95);
  });
});
