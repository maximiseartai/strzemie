/** Propozycje zbrojenia. Każdą sprawdzamy od nowa przez `analizuj`, czyli drogą, którą pójdzie projekt po przyjęciu. */
import { describe, expect, it } from 'vitest';
import { dobierzZbrojenie } from '../src/dobor/index.ts';
import { nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, type Projekt } from '../src/index.ts';
import { przekroczone, sprawdzObietnice } from './obietnice-doboru.ts';
import { belkaNaPodporach, liniowe, sila, swobodna } from './pomoc.ts';

const przyklad = (id: string): Projekt => PRZYKLADY.find((p) => p.id === id)!.projekt;
/** Z zapowiedzianymi ściankami, bo o niepodanych program tylko pyta. */
const zeSciankami = (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, przyrostGraniczny: 500 } });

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
    const d = dobierzZbrojenie(belkaNaPodporach([0, 2], 6, [liniowe('g', 'G', 30, 2, 6)]));
    expect(d.przekroczone.map((s) => s.id)).toContain('odrywanie');
    expect(d.propozycje.every((q) => q.pozostale.some((s) => s.id === 'odrywanie'))).toBe(true);
  });

  it('nie dobiera prętów, dopóki podpory na siebie nachodzą, bo najpierw trzeba je rozsunąć', () => {
    const d = dobierzZbrojenie(belkaNaPodporach([0, 0.1, 0.8], 0.8, [liniowe('g', 'G', 400, 0, 0.8)]));
    expect(d.przekroczone.length).toBeGreaterThan(0);
    expect(d.propozycje).toEqual([]);
  });

  it('belce krótkiej jak tarcza dokłada siatkę z 9.7, pręty boczne i strzemiona', () => {
    const p = swobodna(1.4, [liniowe('g', 'G', 10, 0, 1.4)], (q) => {
      q.zbrojenie.strzemiona = q.zbrojenie.strzemiona.map((s) => ({ ...s, srednica: 6, rozstaw: 200 }));
    });

    const d = dobierzZbrojenie(p);
    sprawdzObietnice(p, d);
    expect(d.przekroczone.map((s) => s.id)).toEqual(['siatkaPionowa', 'siatkaPozioma']);
    expect(d.propozycje[0]?.pozostale).toEqual([]);
    expect(d.propozycje[0]?.projekt.zbrojenie.prety.some((g) => g.polozenie === 'bok')).toBe(true);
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
});
