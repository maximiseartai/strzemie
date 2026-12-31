import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  analizuj, analizujPlyte, dobierzZbrojenie, dwieDrogi, krokiSlupa, krokiStopy, miejscaWymiarowania, NORMY, nowaPlyta, policzSlup, policzStope, PRZYKLADY, sladObliczen, sladPlyty, wgNormy,
  wymiarujPlyte, wymiarujZginanie, zaprojektujStrzemiona, zProjekt, type Krok, type KrokRachunku, type Projekt, type Sprawdzenie, type SprawdzenieRachunku,
} from '../src/index.ts';
import { zrodloPunktu } from '../src/normy.ts';
import { boki, slup, zbrojenie, zestaw as zestawSlupa } from './slup-pomoc.ts';
import { sily, stopa, zestaw } from './stopa-pomoc.ts';

function niepewne<Wynik>(wynik: Wynik): string[] {
  const zle: string[] = [];

  JSON.stringify(wynik, (_, w: Partial<Krok> | null) => {
    if (w?.punkt !== undefined && w.wynik !== undefined && (w.norma === undefined || (w.norma === null && w.skad === 'nieznane'))) zle.push(w.punkt);

    return w;
  });

  return zle;
}

const zPozarem = (p: Projekt): Projekt => zProjekt.parse({ ...p, pozar: { wymagana: 60, strony: 'trzy', kruszywo: 'krzemionkowe', stalNaZimno: null, wilgotnosc: 1.5, oslona: 0 } });

describe('źródło punktu', () => {
  it('sam numer należy do normy tego modułu, a nazwa w tekście wygrywa', () => {
    expect(zrodloPunktu('6.3.2', 'EC2-1-1:2008')).toEqual({ norma: 'EC2-1-1:2008' });
    expect(zrodloPunktu('6.3.2', 'EC2-1-2:2008')).toEqual({ norma: 'EC2-1-2:2008' });
    expect(zrodloPunktu('EC7, 6.5.3', 'EC2-1-1:2008')).toEqual({ norma: 'EC7-1:2008' });
    expect(zrodloPunktu('EN 1990, 6.5.3 (6.16b)', 'EC2-1-1:2008')).toEqual({ norma: 'EC0:2004' });
    expect(zrodloPunktu('PN-81/B-03020, rys. 1', 'EC2-1-1:2008')).toEqual({ norma: 'PN-B-03020:1981' });
  });

  it('czego nie ma w normie, tego norma nie dostaje', () => {
    expect(zrodloPunktu('', 'EC2-1-1:2008')).toEqual({ norma: null, skad: 'mechanika' });
    expect(zrodloPunktu('zasada z zajęć', 'EC2-1-1:2008')).toEqual({ norma: null, skad: 'wlasne' });
    expect(zrodloPunktu('P. Mark (3.31)', 'EC2-1-1:2008')).toEqual({ norma: null, skad: 'literatura' });
    expect(zrodloPunktu('6.3.2', null)).toEqual({ norma: null, skad: 'nieznane' });
    expect(zrodloPunktu('Eurokod 9, 1.1', 'EC2-1-1:2008')).toEqual({ norma: null, skad: 'nieznane' });
  });

  it('bramka nie zmienia źródła, które krok już ma', () => {
    const [krok] = wgNormy('EC2-1-2:2008', [{ punkt: '5.6' }]);
    expect(wgNormy('EC2-1-1:2008', [krok!])).toEqual([{ punkt: '5.6', norma: 'EC2-1-2:2008' }]);
  });

  it('każda norma ma w nazwie wydanie, a znak je powtarza', () => {
    for (const [id, { znak }] of Object.entries(NORMY)) expect(znak.replace('PN-81/', '1981')).toContain(id.split(':')[1]!);
  });
});

describe('kompilator', () => {
  it('nie przyjmuje kroku ani sprawdzenia bez normy, ani normy bez wydania', () => {
    expectTypeOf<KrokRachunku>().not.toExtend<Krok>();
    expectTypeOf<SprawdzenieRachunku>().not.toExtend<Sprawdzenie>();
    expectTypeOf<KrokRachunku & { norma: 'EC2-1-1' }>().not.toExtend<Krok>();
    expectTypeOf<KrokRachunku & { norma: null }>().not.toExtend<Krok>();
    expectTypeOf<KrokRachunku & { norma: 'EC2-1-1:2008' }>().toExtend<Krok>();
  });
});

describe('każdy krok i każde sprawdzenie mówi, skąd jest', () => {
  it.each([...PRZYKLADY.map((p) => [p.id, p.projekt] as const), ...PRZYKLADY.slice(0, 2).map((p) => [`${p.id} z pożarem`, zPozarem(p.projekt)] as const)])('belka %s', (_, projekt) => {
    const wynik = analizuj(projekt);

    if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
    const { sprawdzenia } = wynik.analiza;
    expect(sprawdzenia.filter((s) => s.norma === null && s.skad === 'nieznane').map((s) => s.punkt)).toEqual([]);
    expect(sprawdzenia.filter((s) => s.id.startsWith('pozar-')).every((s) => s.norma === 'EC2-1-2:2008')).toBe(true);

    const kroki = [
      sprawdzenia.map((s) => sladObliczen(wynik, s.id)), dwieDrogi(wynik), zaprojektujStrzemiona(wynik),
      miejscaWymiarowania(wynik.model).map((m) => wymiarujZginanie(wynik.model, wynik.analiza, m.strona, m)),
    ];

    expect(niepewne(kroki)).toEqual([]);
  });

  it('dobór, płyta, słup i stopa', () => {
    const dobor = dobierzZbrojenie(PRZYKLADY[0]!.projekt);
    expect(dobor.przekroczone.every((s) => 'norma' in s)).toBe(true);

    const plyta = analizujPlyte(nowaPlyta());

    if (!plyta.ok) throw new Error(plyta.uwagi[0]!.tresc);
    expect(niepewne([plyta.analiza.sprawdzenia.map((s) => sladPlyty(plyta, s.id)), wymiarujPlyte(plyta)])).toEqual([]);

    const daneSlupa = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, prety: zbrojenie(boki(3, 20), 35), l: 3, l0: 3, zestawy: [zestawSlupa(800, [20, 10])], reszta: { odpornosc: 60 } });
    const wynikSlupa = policzSlup(daneSlupa);
    expect(wynikSlupa.sprawdzenia.every((s) => s.norma !== null)).toBe(true);
    expect(new Set(krokiSlupa(daneSlupa, wynikSlupa).filter((r) => r.id === 'pozar').flatMap((r) => r.czesci.flatMap((c) => c.kroki.map((k) => k.norma))))).toEqual(new Set(['EC2-1-2:2008']));
    expect(niepewne(krokiSlupa(daneSlupa, wynikSlupa))).toEqual([]);

    const daneStopy = stopa({ L: 2.4, B: 2, h: 0.6, slup: { ksztalt: 'prostokat', L: 400, B: 300 }, grunt: { rodzaj: 'parametry', ciezar: 18, fi: 28, c: 8, cu: 60 }, zestawy: [zestaw(sily(500, { ML: 40 }), sily(200))] });
    const wynikStopy = policzStope(daneStopy);
    expect(new Set(wynikStopy.sprawdzenia.map((s) => s.norma))).toEqual(new Set(['EC7-1:2008', 'EC2-1-1:2008', null]));
    expect(wynikStopy.sprawdzenia.filter((s) => s.norma === null).every((s) => s.skad === 'wlasne')).toBe(true);
    expect(niepewne(krokiStopy(daneStopy, wynikStopy))).toEqual([]);
  });
});
