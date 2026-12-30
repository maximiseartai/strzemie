/** Rysunek prętów na ekranie i kartce: prawdziwa skala, pełny wykaz i nic poza kartką. */
import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, rysunekDxf, wykazStali, type Projekt } from '@strzemie/silnik';
import { MM, ODSTEP, wnetrze, WYS_POZYCJI, WYS_WIERSZA, zlozArkusze, type Czesc, type Format } from '../src/prety/arkusz.ts';
import { OPISY_PRZEKROJU, roznePrzekroje, ulozPrzekroj, ulozWidok } from '../src/prety/uklad.ts';

function policz(projekt: Projekt) {
  const wynik = analizuj(projekt);
  if (!wynik.ok) throw new Error('nie policzono');
  return { projekt, wynik, model: wynik.model, wykaz: wykazStali(projekt, wynik), przekroje: roznePrzekroje(wynik.model) };
}
const dluga = (): Projekt => {
  const p = nowyProjekt();
  return {
    ...p, belka: { ...p.belka, dlugosc: 20, podpory: [0, 10, 20].map((x, i) => ({ ...p.belka.podpory[0]!, id: 'ABC'[i]!, x })) }, obciazenia: [],
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, doX: 20 })), strzemiona: [{ ...p.zbrojenie.strzemiona[0]!, doX: 20 }] },
  };
};
const belki = [...PRZYKLADY.map(({ id, projekt }) => ({ id, projekt })), { id: 'dluga', projekt: dluga() }];

describe('kartki do druku', () => {
  it.each(belki)('$id: każda część mieści się na kartce, a wykaz jest cały', ({ projekt }) => {
    const { model, wykaz, przekroje } = policz(projekt);
    for (const format of ['A4', 'A3'] as Format[]) {
      const { szerokosc: W, wysokosc: H } = wnetrze(format);
      const a = zlozArkusze(model, wykaz, przekroje, format);
      const przekroj = ulozPrzekroj(model, MM / a.skalaPrzekrojow);
      const wysokosc = (c: Czesc): number => {
        if (c.rodzaj === 'widok') return a.widok.wysokosc;
        if (c.rodzaj === 'przekroje') return przekroj.wysokosc;
        return Math.max(c.obok.length > 0 ? przekroj.wysokosc : 0, WYS_WIERSZA + (c.do - c.od) * WYS_POZYCJI + (c.zSumami ? (wykaz.sumy.length + 1) * WYS_WIERSZA : 0));
      };
      for (const k of a.kartki) expect(k.reduce((s, c) => s + wysokosc(c), (k.length - 1) * ODSTEP), format).toBeLessThanOrEqual(H);
      expect(a.widok.szerokosc).toBeLessThanOrEqual(W + 1);
      const wiersze = a.kartki.flat().filter((c) => c.rodzaj === 'wykaz');
      expect(wiersze.flatMap((c) => wykaz.pozycje.slice(c.od, c.do))).toEqual(wykaz.pozycje);
      expect(wiersze.map((c) => c.zSumami)).toEqual(wiersze.map((_, i) => i === wiersze.length - 1));
      const narysowane = a.kartki.flat().flatMap((c) => (c.rodzaj === 'przekroje' ? c.przekroje : c.rodzaj === 'wykaz' ? c.obok : []));
      expect(narysowane.map((p) => p.nazwa)).toEqual(przekroje.map((p) => p.nazwa));
    }
  });

  it('w skali 1:25 pręt 6,20 m ma na papierze 248 mm, a belka 500 mm ma 20 mm', () => {
    const { model, wykaz, przekroje } = policz(nowyProjekt());
    const { widok: u, skalaWidoku } = zlozArkusze(model, wykaz, przekroje, 'A4');
    expect(skalaWidoku).toBe(25);
    const [pret] = u.wyciagniete;
    expect((u.x(pret!.doX) - u.x(pret!.odX)) / MM).toBeCloseTo(248, 6);
    expect((u.y(0) - u.y(500)) / MM).toBeCloseTo(20, 6);
  });
});

describe('rysunek', () => {
  it('ma te same przekroje i te same pozycje co plik DXF', () => {
    for (const { id, projekt } of belki) {
      const { wynik, wykaz, przekroje, model } = policz(projekt);
      const dxf = rysunekDxf(projekt, wynik);
      expect([...dxf.matchAll(/\r\n([A-Z])-\1\r\n/g)].map((m) => m[1]), id).toEqual(przekroje.map((p) => p.nazwa));
      const u = ulozWidok(model, wykaz, { szerokosc: 1000 });
      for (const p of u.wyciagniete) expect(dxf, id).toContain(`${p.nr}  ${p.sztuk}%%c${wykaz.pozycje[p.nr - 1]!.srednica}  L=${wykaz.pozycje[p.nr - 1]!.dlugosc}`);
      expect(new Set(u.wyciagniete.map((p) => p.nr))).toEqual(new Set(wykaz.pozycje.filter((p) => p.rodzaj === 'pret').map((p) => p.nr)));
    }
  });

  it('zakład ma długość, o którą zachodzą na siebie dwa kawałki', () => {
    const { model, wykaz } = policz(dluga());
    const zakladane = ulozWidok(model, wykaz, { szerokosc: 1000 }).wyciagniete.filter((p) => p.zaklad > 0);
    expect(zakladane.length).toBeGreaterThan(0);
    for (const p of zakladane) {
      const poprzedni = wykaz.prety.find((q) => q.indeksGrupy === p.indeksGrupy && q.odX < p.odX && q.doX > p.odX)!;
      expect(p.zaklad).toBeCloseTo(poprzedni.doX - p.odX, 9);
    }
  });
  it('opisy przekroju stoją obok betonu, a półka kątownika po tej samej stronie co w panelu', () => {
    for (const ksztalt of ['prostokat', 'katowy'] as const) {
      const { model } = policz({ ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE[ksztalt] });
      const { od, do: dokad } = model.geometria.szerokoscCalkowita;
      const u = ulozPrzekroj(model, 0.2);
      expect([u.x(dokad), u.x(od)]).toEqual([u.lewa, u.prawa]);
      expect(u.prawa).toBeGreaterThan(u.lewa);
      expect(u.prawa + OPISY_PRZEKROJU).toBeLessThanOrEqual(u.szerokosc);
    }
  });
});
