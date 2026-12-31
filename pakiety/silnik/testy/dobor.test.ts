/** Propozycje zbrojenia. Każdą sprawdzamy od nowa przez `analizuj`, czyli drogą, którą pójdzie projekt po przyjęciu. */
import { describe, expect, it } from 'vitest';
import { dobierzZbrojenie, type Dobor } from '../src/dobor/index.ts';
import { nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, type Projekt } from '../src/index.ts';
import { wykazStali } from '../src/wykaz/pozycje.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, swobodna, wspornik } from './pomoc.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

const przekroczone = (p: Projekt): string[] => policz(p).analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id);
const przyklad = (id: string): Projekt => PRZYKLADY.find((p) => p.id === id)!.projekt;
/** Z zapowiedzianymi ściankami, bo o niepodanych program tylko pyta. */
const zeSciankami = (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, przyrostGraniczny: 500 } });

/** To, co obiecuje każda propozycja. */
function sprawdzObietnice(projekt: Projekt, d: Dobor, opis = ''): void {
  expect(d.propozycje.length, opis).toBeLessThanOrEqual(3);
  const zle = przekroczone(projekt);
  expect(d.przekroczone.map((s) => s.id), opis).toEqual(zle);
  for (const p of d.propozycje) {
    const zostalo = przekroczone(p.projekt);
    const gdzie = `${opis} ${p.zdanie}`;
    expect(p.pozostale.map((s) => s.id), gdzie).toEqual(zostalo);
    // Naprawia co najmniej jeden warunek i nie psuje żadnego innego.
    expect(zostalo.length, gdzie).toBeLessThan(zle.length);
    for (const id of zostalo) expect(zle, gdzie).toContain(id);
    expect(p.zmiany.length, gdzie).toBeGreaterThan(0);
    for (const z of p.zmiany) expect(z.naprawia.length, `${gdzie} ${z.opis}`).toBeGreaterThan(0);
    expect(p.stal.po, gdzie).toBeCloseTo(wykazStali(p.projekt).masa, 9);
    expect(p.stal.przed, gdzie).toBeCloseTo(wykazStali(projekt).masa, 9);
    for (const { id, przed, po } of p.skutki) {
      expect([policz(projekt).jedno(id).wytezenie, policz(p.projekt).jedno(id).wytezenie], `${gdzie} ${id}`).toEqual([przed, po]);
    }
  }
}

describe('dobór zbrojenia', () => {
  it('belka, która wszystko spełnia, nie dostaje propozycji', () => {
    expect(dobierzZbrojenie(nowyProjekt())).toEqual({ przekroczone: [], propozycje: [] });
  });

  it('nie wzmacnia belki dla ścianek, których nikt nie zapowiedział, a dla podanych tak', () => {
    const belka = (przyrostGraniczny?: number) => swobodna(8.5, [liniowe('g', 'G', 10, 0, 8.5), liniowe('q', 'A', 8, 0, 8.5)], (p) => {
      if (przyrostGraniczny !== undefined) p.belka.przyrostGraniczny = przyrostGraniczny;
    });
    expect(dobierzZbrojenie(belka()).przekroczone.map((q) => q.id)).not.toContain('sgu-przyrost-1');
    const d = dobierzZbrojenie(belka(500));
    expect(d.przekroczone.map((q) => q.id)).toContain('sgu-przyrost-1');
    expect(d.propozycje.length).toBeGreaterThan(0);
    for (const q of d.propozycje) expect(q.pozostale.map((r) => r.id)).not.toContain('sgu-przyrost-1');
  });

  it('nie zmienia podanego projektu', () => {
    const p = swobodna(6, [liniowe('g', 'G', 45, 0, 6)]);
    const kopia = structuredClone(p);
    expect(dobierzZbrojenie(p).propozycje.length).toBeGreaterThan(0);
    expect(p).toEqual(kopia);
  });

  it('za mało prętów dolnych: najmniejsze pole, które przenosi moment', () => {
    // M = 1,35·45·36/8 = 273 kNm przy d ≈ 457 mm. Potrzeba A_s ≥ M/(f_yd·d) = 1374 mm², więcej niż 4 fi 20.
    const p = swobodna(6, [liniowe('g', 'G', 45, 0, 6)], (q) => { q.belka.przyrostGraniczny = null; q.parametry.ugiecieGraniczne = 1; q.zbrojenie.strzemiona[0]!.rozstaw = 100; });
    expect(przekroczone(p)).toContain('zginanie');
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    const [najlepsza] = d.propozycje;
    expect(najlepsza!.pozostale).toEqual([]);
    expect(najlepsza!.zmiany.map((z) => z.rodzaj)).toEqual(['prety']);
    const dolne = najlepsza!.projekt.zbrojenie.prety.filter((g) => g.polozenie === 'dol').reduce((s, g) => s + (g.liczba * Math.PI * g.srednica ** 2) / 4, 0);
    expect(dolne).toBeGreaterThan((273.4e6 * 1.15) / (500 * 460));
    // Najbliższy handlowy zestaw jest najwyżej o jeden pręt za duży.
    expect(dolne).toBeLessThan(1.3 * ((273.4e6 * 1.15) / (500 * 460)));
  });

  it('brak prętów górnych nad podporą: dokłada je tylko tam', () => {
    const p = belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 20, 0, 12)], (q) => { q.zbrojenie.prety[1] = { ...q.zbrojenie.prety[1]!, liczba: 2, srednica: 12 }; });
    expect(przekroczone(p)).toContain('zginanie');
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    const nowe = d.propozycje[0]!.projekt.zbrojenie.prety.find((g) => g.id.startsWith('dobor-'))!;
    expect(nowe).toMatchObject({ polozenie: 'gora' });
    expect(nowe.odX).toBeGreaterThan(0);
    expect(nowe.odX).toBeLessThan(6);
    expect(nowe.doX).toBeGreaterThan(6);
    expect(nowe.doX).toBeLessThan(12);
  });

  it('za rzadkie strzemiona: zmienia tylko strefę, której brakuje', () => {
    const p = swobodna(6, [sila('P', 'G', 1.5, 220)], (q) => {
      q.zbrojenie.prety[0]!.srednica = 25;
      q.zbrojenie.strzemiona = [{ id: 'gesta', odX: 0, doX: 1.5, srednica: 8, ramiona: 2, rozstaw: 300 }, { id: 'rzadka', odX: 1.5, doX: 6, srednica: 8, ramiona: 2, rozstaw: 300 }];
      q.belka.przyrostGraniczny = null;
      q.zbrojenie.otulina = 30;
    });
    expect(przekroczone(p)).toEqual(['scinanie']);
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    expect(d.propozycje[0]!.zmiany).toMatchObject([{ rodzaj: 'strzemiona', id: 'gesta', naprawia: ['scinanie'] }]);
  });

  it('zbyt duże ugięcie: jedna z propozycji podnosi belkę i mówi, ile betonu dojdzie', () => {
    const p = zeSciankami(przyklad('B1'));
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    const wyzsza = d.propozycje.find((q) => q.zmiany.some((z) => z.rodzaj === 'wysokosc'))!;
    // 300 mm szerokości, 50 mm wysokości i 6 m długości.
    expect(wyzsza.beton.po - wyzsza.beton.przed).toBeCloseTo(0.3 * 0.05 * 6, 9);
    expect(wyzsza.zdanie).toContain('m³');
  });

  it('kilka warunków naraz: otulina, beton, strzemiona i ugięcie w starym projekcie', () => {
    const p = zeSciankami(przyklad('B8'));
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    expect(d.propozycje[0]!.pozostale).toEqual([]);
    expect(new Set(d.propozycje[0]!.zmiany.map((z) => z.rodzaj))).toEqual(new Set(['beton', 'otulina', 'prety', 'strzemiona']));
  });

  it('czego nie umie naprawić, zostawia na liście', () => {
    const p = swobodna(1.4, [liniowe('g', 'G', 10, 0, 1.4)]);
    const d = dobierzZbrojenie(p);
    expect(d.przekroczone.map((s) => s.id)).toContain('granicaBelki');
    expect(d.propozycje.every((q) => q.pozostale.some((s) => s.id === 'granicaBelki'))).toBe(true);
  });

  it.each([['dwuteowy'], ['skrzynkowy'], ['katowy']] as const)('%s: propozycja mieści się w przekroju', (ksztalt) => {
    const p = { ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE[ksztalt] };
    p.zbrojenie.prety[0] = { ...p.zbrojenie.prety[0]!, liczba: 2, srednica: 12 };
    p.obciazenia.push(liniowe('dodatkowe', 'G', 30, 0, 6));
    expect(przekroczone(p)).toContain('zginanie');
    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    expect(d.propozycje[0]!.pozostale).toEqual([]);
  });

  describe('losowe belki: każda propozycja robi to, co obiecuje, z prętów handlowych', () => {
    const { miedzy, z, los } = losowe(77);
    let propozycji = 0;
    let i = 0;

    it.each([8, 16, 24])('do belki %i', (doIlu) => {
      for (; i < doIlu; i++) {
        const L = miedzy(4, 7);
        const zmien = (q: Projekt) => {
          q.zbrojenie.prety[0]!.srednica = z([12, 16, 20]);
          q.zbrojenie.prety[1]! = { ...q.zbrojenie.prety[1]!, liczba: 2, srednica: z([10, 12, 16]) };
          q.zbrojenie.strzemiona[0]!.rozstaw = z([150, 250, 400]);
          q.zbrojenie.otulina = z([15, 25, 30]);
        };
        const obciazenia = (dlugosc: number) => [liniowe('g', 'G', miedzy(5, 25), 0, dlugosc), liniowe('q', 'A', miedzy(5, 20), 0, dlugosc)];
        const p = los() < 0.2 ? wspornik(L / 3, obciazenia(L / 3), zmien) : los() < 0.4 ? belkaNaPodporach([0, L, 2 * L], 2 * L, obciazenia(2 * L), zmien) : swobodna(L, obciazenia(L), zmien);
        const d = dobierzZbrojenie(p);
        sprawdzObietnice(p, d, `belka ${i}`);
        propozycji += d.propozycje.length;
        for (const { projekt } of d.propozycje) {
          const nowe = projekt.zbrojenie.prety.filter((g) => !p.zbrojenie.prety.some((q) => q.id === g.id && q.srednica === g.srednica));
          for (const g of nowe) expect([12, 14, 16, 20, 25, 28, 32]).toContain(g.srednica);
        }
      }
      expect(i).toBe(doIlu);
    });

    it('propozycji jest ponad 20', () => { expect(propozycji).toBeGreaterThan(20); });
  });

  mierz('do 300 ms dla belki startowej z za słabym zbrojeniem', { retry: 2 }, () => {
    const p = nowyProjekt();
    p.zbrojenie.prety[0] = { ...p.zbrojenie.prety[0]!, liczba: 2, srednica: 16 };
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 6, ramiona: 2, rozstaw: 400 }];
    const czasy = Array.from({ length: 4 }, () => {
      const t = performance.now();
      dobierzZbrojenie(p);
      return performance.now() - t;
    });
    expect(Math.min(...czasy)).toBeLessThan(limitCzasu(300));
  });
});
