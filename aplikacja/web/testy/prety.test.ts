/** Rysunek prętów na ekranie i kartce: prawdziwa skala, pełny wykaz i nic poza kartką. */
import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, rysunekDxf, wykazStali, type Projekt } from '@strzemie/silnik';
import { MM, ODSTEP, wnetrze, wysokoscRzedu, wysokoscWykazu, zlozArkusze, type Czesc, type Format } from '../src/prety/arkusz.ts';
import { magnesyPretow } from '../src/prety/magnesy.ts';
import { OPISY_PRZEKROJU, roznePrzekroje, ulozPrzekroj, ulozWidok } from '../src/prety/uklad.ts';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';
import { polozenie, ustawPolozenie, type Cel } from '../src/schemat/gest.ts';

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
const ZEBRO = PRZYKLADY_ZE_STUDIOW.find((p) => p.id === 'S5')!.projekt;
const belki = [...PRZYKLADY.map(({ id, projekt }) => ({ id, projekt })), { id: 'dluga', projekt: dluga() }, { id: 'zebro', projekt: ZEBRO }];

describe('kartki do druku', () => {
  it.each(belki)('$id: każda część mieści się na kartce, a wykaz jest cały', ({ projekt }) => {
    const { model, wykaz, przekroje } = policz(projekt);
    for (const format of ['A4', 'A3'] as Format[]) {
      const { szerokosc: W, wysokosc: H } = wnetrze(format);
      const a = zlozArkusze(model, wykaz, przekroje, format);
      const wysokosc = (c: Czesc): number => {
        if (c.rodzaj === 'widok') return a.widok.wysokosc;
        if (c.rodzaj === 'przekroje') return wysokoscRzedu(c.rzad);
        return Math.max(wysokoscRzedu(c.obok), wysokoscWykazu(c.do - c.od, c.zSumami));
      };
      for (const k of a.kartki) expect(k.reduce((s, c) => s + wysokosc(c), (k.length - 1) * ODSTEP), format).toBeLessThanOrEqual(H);
      expect(a.widok.szerokosc).toBeLessThanOrEqual(W + 1);
      const wiersze = a.kartki.flat().filter((c) => c.rodzaj === 'wykaz');
      expect(wiersze.flatMap((c) => wykaz.pozycje.slice(c.od, c.do))).toEqual(wykaz.pozycje);
      expect(wiersze.map((c) => c.zSumami)).toEqual(wiersze.map((_, i) => i === wiersze.length - 1));
      const narysowane = a.kartki.flat().flatMap((c) => (c.rodzaj === 'przekroje' ? c.rzad : c.rodzaj === 'wykaz' ? c.obok : []));
      expect(narysowane.map((r) => (r.rodzaj === 'przekroj' ? r.przekroj.nazwa : r.pozycja.nr))).toEqual([...przekroje.map((p) => p.nazwa), ...wykaz.pozycje.filter((p) => p.rodzaj !== 'pret').map((p) => p.nr)]);

      for (const c of a.kartki.flat()) if (c.rodzaj === 'przekroje') expect(c.rzad.reduce((s, r) => s + r.szerokosc, (c.rzad.length - 1) * ODSTEP), format).toBeLessThanOrEqual(W);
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

describe('arkusz z obwiednią', () => {
  it('pręty w jednym rzędzie nie zachodzą na siebie, a kawałki na zakład leżą tuż obok', () => {
    for (const { id, projekt } of belki) {
      const { model, wykaz } = policz(projekt);
      const u = ulozWidok(model, wykaz, { szerokosc: 1000, obwiednia: 200 });
      if (!u.obwiednia) throw new Error('brak obwiedni');
      const pozostale = u.wyciagniete.filter((p) => p.zaklad === 0);
      expect(Math.min(...u.wyciagniete.map((p) => p.py)), id).toBeGreaterThan(u.obwiednia.dol);
      pozostale.forEach((p, i) => pozostale.slice(i + 1).filter((q) => q.py === p.py).forEach((q) => expect(Math.max(p.odX, q.odX), id).toBeGreaterThan(Math.min(p.doX, q.doX))));
      for (const p of u.wyciagniete) if (p.zaklad > 0) expect(Math.abs(p.yZakladu - p.py), id).toBeLessThanOrEqual(8);
      expect(new Set(u.wyciagniete.map((p) => p.nr)), id).toEqual(new Set(wykaz.pozycje.filter((p) => p.rodzaj === 'pret').map((p) => p.nr)));
    }
  });

  it('wybrana skala zostaje, gdy się mieści, a na małej kartce obwiednia ustępuje prętom', () => {
    const { model, wykaz, przekroje } = policz(ZEBRO);
    const a2 = zlozArkusze(model, wykaz, przekroje, 'A2', { zObwiednia: true });
    expect(a2.skale[0]).toBe(50);
    expect(a2.widok.obwiednia).not.toBeNull();
    expect(zlozArkusze(model, wykaz, przekroje, 'A2', { skala: 100 }).skalaWidoku).toBe(100);
    expect(zlozArkusze(model, wykaz, przekroje, 'A2', { skala: 10 }).skalaWidoku).toBe(50);
    for (const format of ['A4', 'A3', 'A2', 'A1'] as const) {
      const a = zlozArkusze(model, wykaz, przekroje, format, { zObwiednia: true });
      expect(a.widok.wysokosc, format).toBeLessThanOrEqual(wnetrze(format).wysokosc);
    }
  });
});

describe('koniec pręta w ręku', () => {
  const i = ZEBRO.zbrojenie.prety.findIndex((g) => g.polozenie === 'gora' && g.liczba === 1);
  const cel: Cel = { co: 'pret', id: ZEBRO.zbrojenie.prety[i]!.id, koniec: 'doX' };

  it('przesuwa się między drugim końcem a końcem belki, a reszta prętów stoi', () => {
    const p = ustawPolozenie(ZEBRO, cel, 7.6);
    expect(polozenie(p, cel)).toBe(7.6);
    expect(p.zbrojenie.prety.filter((_, k) => k !== i)).toEqual(ZEBRO.zbrojenie.prety.filter((_, k) => k !== i));
    expect(polozenie(ustawPolozenie(ZEBRO, cel, 100), cel)).toBe(20.25);
    expect(polozenie(ustawPolozenie(ZEBRO, cel, 0), cel)).toBeCloseTo(ZEBRO.zbrojenie.prety[i]!.odX + 0.3, 9);
  });

  it('magnes „krócej się nie da” stawia pręt tam, gdzie zginanie jeszcze jest spełnione', () => {
    const najkrocej = magnesyPretow(ZEBRO, cel).find((m) => m.opis === 'krócej się nie da')!.x;
    const zginanie = (x: number) => { const w = analizuj(ustawPolozenie(ZEBRO, cel, x)); return w.ok ? w.analiza.sprawdzenia.find((s) => s.id === 'zginanie')!.wytezenie : NaN; };
    expect(zginanie(najkrocej)).toBeLessThanOrEqual(1);
    expect(zginanie(najkrocej - 0.3)).toBeGreaterThan(1);
    expect(magnesyPretow(ZEBRO, cel).map((m) => m.opis)).toContain('pełne zakotwienie za punktem');
  });
});
