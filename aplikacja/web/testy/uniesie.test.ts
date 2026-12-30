/** Pytanie „ile jeszcze uniesie” na drodze, którą idzie ekran: pytanie, wynik z workera, wstawienie do projektu i ocena przez `analizuj`. */
import { describe, expect, it } from 'vitest';
import { RODZAJE_PODPOR, type Wiezy, analizuj, nowyProjekt, PRZYKLADY, projektStartowy, type Projekt } from '@strzemie/silnik';
import { policzUniesie } from '../src/uniesie/licz.ts';
import { balkon, POCZATEK, polozenie, zlozPytanie, type StanPytania } from '../src/uniesie/pytanie.ts';
import { coDecyduje, doSprawdzenia, masa, wDol, zapisIlosci, zdanieUzytkowania } from '../src/uniesie/zdania.ts';
import { doProjektu } from '../src/uniesie/wstaw.ts';

const zPodporami = (L: number, podpory: { x: number; wiezy?: Wiezy }[]): Projekt => {
  const p = nowyProjekt();
  return {
    ...p, belka: { ...p.belka, dlugosc: L, podpory: podpory.map((q, i) => ({ ...p.belka.podpory[0]!, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, id: 'ABCD'[i]!, ...q })) },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, doX: L })), strzemiona: [{ ...p.zbrojenie.strzemiona[0]!, doX: L }] },
    obciazenia: [{ ...p.obciazenia[0]!, x2: L } as Projekt['obciazenia'][number]],
  };
};
const zapytaj = (p: Projekt, stan: Partial<StanPytania>) => {
  const s = { ...POCZATEK, ...stan };
  const pytanie = zlozPytanie(s, p)!;
  return { pytanie, wynik: policzUniesie({ projekt: p, pytanie, niewiadome: s.stoi ? s.niewiadome : [], zUgieciem: s.zUgieciem }) };
};

describe('pytanie z tego, co widać na belce', () => {
  it('balkon to koniec belki, którego nic nie podpiera', () => {
    expect(balkon(zPodporami(2, [{ x: 0, wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy }]))).toEqual({ od: 0, do: 2 });
    expect(balkon(zPodporami(6.5, [{ x: 0 }, { x: 5 }]))).toEqual({ od: 5, do: 6.5 });
    // 20 cm za podporą to oparcie, a nie balkon.
    expect(balkon(zPodporami(6.2, [{ x: 0 }, { x: 6 }]))).toBeNull();
  });

  it('na balkonie obciążenie leży tylko na balkonie, a siła stoi na jego końcu', () => {
    const p = zPodporami(6.5, [{ x: 0 }, { x: 5 }]);
    expect(zlozPytanie({ ...POCZATEK, miejsce: 'strop', szerokosc: 2 }, p)?.obciazenie).toMatchObject({ rodzaj: 'powierzchniowe', szerokosc: 2, odX: 5, doX: 6.5 });
    expect(polozenie(POCZATEK, p)).toBe(6.5);
    expect(polozenie(POCZATEK, zPodporami(6, [{ x: 2 }, { x: 6 }]))).toBe(0);
    expect(polozenie(POCZATEK, zPodporami(10, [{ x: 0 }, { x: 4 }, { x: 10 }]))).toBe(7);
  });

  it('bez szerokości pasa nie ma odpowiedzi w kN/m², chyba że belka jest pasem płyty', () => {
    const p = projektStartowy();
    expect(zlozPytanie({ ...POCZATEK, miejsce: 'strop' }, p)).toBeNull();
    const plyta: Projekt = { ...p, przekroj: { ksztalt: 'prostokat', b: 1000, h: 160 } };
    expect(zlozPytanie(POCZATEK, plyta)?.obciazenie).toMatchObject({ rodzaj: 'powierzchniowe', szerokosc: 1 });
  });
});

describe('wstawiony wynik daje na głównym ekranie około 100%', () => {
  const belki = [{ id: 'start', projekt: projektStartowy() }, ...PRZYKLADY];
  const pytania: Partial<StanPytania>[] = [
    { miejsce: 'belka' }, { miejsce: 'strop', szerokosc: 3, co: 'sprzet' }, { miejsce: 'punkt', co: 'stale' }, { miejsce: 'belka', zUgieciem: true },
  ];
  /** Warunki, które widać w odpowiedzi przy belce jako „nie wytrzyma” albo „wytrzyma, ale”. */
  const najwieksze = (p: Projekt, zUgieciem: boolean) => {
    const w = analizuj(p);
    if (!w.ok) throw new Error('nie policzono');
    return Math.max(...w.analiza.sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !/^(granicaBelki|smukloscBoczna)$/.test(s.id) && (s.grupa === 'nosnosc' || s.id === 'zakotwienieNaPodporze'
      || (zUgieciem && s.grupa === 'uzytkowalnosc' && !/^sgu-(as-min|boki|beton-quasi)/.test(s.id)))).map((s) => s.wytezenie));
  };

  it.each(belki)('$id', ({ projekt }) => {
    for (const stan of pytania) {
      const { pytanie, wynik: { glowna: o } } = zapytaj(projekt, stan);
      if (o.rodzaj !== 'uniesie') continue;
      const wytezenie = najwieksze({ ...projekt, obciazenia: [...projekt.obciazenia, doProjektu(o, pytanie)] }, stan.zUgieciem ?? false);
      expect(wytezenie, JSON.stringify(stan)).toBeLessThanOrEqual(1);
      if (!o.skok) expect(wytezenie, JSON.stringify(stan)).toBeGreaterThan(0.99);
    }
  });

  it('kN/m² na ekranie razy szerokość pasa to kN/m w projekcie', () => {
    const { pytanie, wynik: { glowna: o } } = zapytaj(projektStartowy(), { miejsce: 'strop', szerokosc: 3 });
    if (o.rodzaj !== 'uniesie') throw new Error(o.rodzaj);
    expect(zapisIlosci(o)).toBe('3,04\u202fkN/m²');
    expect(doProjektu(o, pytanie)).toMatchObject({ rodzaj: 'liniowe', x1: 0, x2: 6, dzialanie: 'A', nazwa: 'Ludzie' });
    expect((doProjektu(o, pytanie) as { q1: number }).q1).toBeCloseTo(3.04 * 3, 9);
  });
});

describe('istniejąca belka', () => {
  it('przy niewiadomych na ekranie stoi wynik ostrożny, a prawdopodobny obok', () => {
    const p = zPodporami(5, [{ x: 0 }, { x: 5 }]);
    const { glowna, prawdopodobnie, zalozenia } = zapytaj(p, { stoi: true, niewiadome: ['stal'] }).wynik;
    if (glowna.rodzaj !== 'uniesie' || prawdopodobnie?.rodzaj !== 'uniesie') throw new Error('brak liczby');
    expect(glowna.wartosc).toBeLessThan(prawdopodobnie.wartosc);
    expect(zalozenia).toHaveLength(1);
    // Odznaczone „Belka już stoi” wyłącza niewiadome.
    expect(zapytaj(p, { stoi: false, niewiadome: ['stal'] }).wynik.prawdopodobnie).toBeNull();
  });
});

describe('zdania', () => {
  it('zaokrągla w dół', () => {
    expect([9.19, 12.49, 0.09, 5.2].map((wartosc) => wDol({ wartosc, jednostka: 'kN/m' }))).toEqual([9.1, 12.4, 0, 5.2]);
    expect(wDol({ wartosc: 3.049, jednostka: 'kN/m²' })).toBe(3.04);
  });

  it('ludzi liczy tylko na metrze kwadratowym', () => {
    // 3,04 kN/m² to 3040/9,81 = 309,9 kg, czyli trzy osoby po 80 kg.
    const naMetr = (wartosc: number) => masa({ wartosc, jednostka: 'kN/m²' }, true);
    expect(naMetr(3.049)).toBe('309\u202fkg/m², 3 osoby na metrze');
    expect(naMetr(0.7)).toBe('71\u202fkg/m², mniej niż jedna osoba na metrze');
    expect(naMetr(6)).toBe('611\u202fkg/m², więcej niż ciasny tłum');
    expect(masa({ wartosc: 7.9, jednostka: 'kN' }, true)).toBe('805\u202fkg');
  });

  it('mówi, co decyduje i od jakiej wartości belka zacznie przeszkadzać', () => {
    // Ścianki ograniczają obciążenie dopiero wtedy, gdy ktoś powie, że będą.
    const p: Projekt = { ...projektStartowy(), belka: { ...projektStartowy().belka, przyrostGraniczny: 500 } };
    const { glowna, uzytkowanie } = zapytaj(p, { miejsce: 'punkt' }).wynik;
    if (glowna.rodzaj !== 'uniesie') throw new Error(glowna.rodzaj);
    expect(coDecyduje(glowna.decyduje, p)).toBe('zginanie w\u00a0x\u00a0=\u00a03,00\u202fm: pręty dolne 4⌀20');
    expect(zdanieUzytkowania(uzytkowanie, glowna)).toMatch(/^Już od \d+,\d+\u202fkN mogą popękać ścianki, jeśli na niej stoją\.$/);
  });

  it('wymienia, co trzeba sprawdzić, w stałej kolejności', () => {
    expect(doSprawdzenia(['strzemiona', 'beton'])).toBe('beton i\u00a0strzemiona');
    expect(doSprawdzenia(['zakotwienie', 'stal', 'beton'])).toBe('beton, stal i\u00a0zakotwienie');
  });
});
