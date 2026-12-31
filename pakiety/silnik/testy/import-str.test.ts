/**
 * Pliki `.str`. Pięć w `pliki-str/` ułożyliśmy sami na wzór publicznych przykładów (docs/ROZNICA.md), bo tamtych nie wolno tu wstawić.
 * Oczekiwane wartości przepisano z treści plików, a momenty policzono na kartce.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  belkaZRobota, ciagiPretow, czytajStr, dekoduj, dzialanieZNazwy, przekrojZNazwy, przypadkiBelki, zbudujModel, zlozStan,
  type IdOddzialywania, type ModelStr, type Projekt,
} from '../src/index.ts';
import { lista } from '../src/import/str.ts';

const plik = (nazwa: string): ModelStr => czytajStr(dekoduj(readFileSync(new URL(`./pliki-str/${nazwa}.str`, import.meta.url))))!;
const zNazw = (m: ModelStr) => new Map(m.przypadki.flatMap((c) => { const d = dzialanieZNazwy(c.nazwa); return d ? [[c.nr, d] as const] : []; }));
function belka(m: ModelStr, nr = 0, dzialania: ReadonlyMap<number, IdOddzialywania> = zNazw(m)): { projekt: Projekt; uwagi: string[] } {
  const w = belkaZRobota(m, ciagiPretow(m)[nr]!, dzialania, 'Próba');
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
  return { projekt: w.wartosc, uwagi: w.uwagi.map((u) => u.tresc) };
}
const miejsca = (p: Projekt) => p.belka.podpory.map((q) => q.x);

describe('polski plik z przegubem', () => {
  const m = plik('belka-z-przegubem');
  const { projekt, uwagi } = belka(m);

  it('każda linia jest zrozumiana', () => expect(m.niezrozumiane).toEqual([]));

  it('podpory mają ruchy, które plik im zostawia, a nie zabiera', () => {
    expect(miejsca(projekt)).toEqual([0, 5, 10, 15]);
    expect(projekt.belka.podpory[0]!.wiezy).toEqual({ pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'wolny' });
    expect(projekt.belka.podpory[2]!.wiezy).toEqual({ pion: 'zablokowany', wzdluz: 'wolny', obrot: 'wolny' });
  });

  it('zwolnienie na początku pręta 3 to przegub w x = 6,5 m', () =>
    expect(projekt.belka.przeguby).toEqual([{ id: '1', x: 6.5, zwalnia: { pion: false, wzdluz: false, obrot: true } }]));

  it('to samo obciążenie sąsiednich prętów łączy się w jedno, a siła na odwróconym pręcie liczy się od jego początku', () => {
    const { obciazenia } = projekt;
    expect(obciazenia.filter((o) => o.nazwa === 'STA2')).toMatchObject([{ rodzaj: 'liniowe', x1: 0, x2: 15, q1: 14, q2: 14, dzialanie: 'G' }]);
    expect(obciazenia.filter((o) => o.nazwa === 'EKSP1' && o.rodzaj === 'liniowe')).toMatchObject([{ x1: 0, x2: 5, q1: 9.5 }, { x1: 6.5, x2: 15 }]);
    // Pręt 4 biegnie od węzła 5 do 4, więc 0,4 jego długości od początku to x = 15 - 0,4·5 = 13.
    expect(obciazenia.filter((o) => o.rodzaj === 'sila')).toMatchObject([{ x: 13, P: 25 }, { x: 6.5, P: 8 }]);
    expect(projekt.ciezarWlasny).toBe(true);
  });

  it('przekrój w centymetrach i klasa betonu z nazwy, a kombinacja 1,35 i 1,5 jest rozpoznana', () => {
    expect(projekt.przekroj).toEqual({ ksztalt: 'prostokat', b: 300, h: 550 });
    expect(projekt.materialy.beton).toBe('C25/30');
    expect(uwagi.some((u) => u.includes('wzór 6.10'))).toBe(true);
  });
});

describe('angielski plik belki trójprzęsłowej', () => {
  const m = plik('continuous');
  const { projekt, uwagi } = belka(m);

  it('utwierdzenie nie ma żadnego wolnego ruchu, a podpora z KZ jest sprężysta', () => {
    expect(m.niezrozumiane).toEqual([]);
    expect(projekt.belka.podpory[0]!.wiezy.obrot).toBe('zablokowany');
    expect(projekt.belka.podpory[3]!.wiezy.pion).toEqual({ sztywnosc: 24000 });
  });

  it('obciążenie trapezowe i lista z krokiem', () => expect(projekt.obciazenia.filter((o) => o.nazwa === 'LL1')).toMatchObject([
    { x1: 0, x2: 6, q1: 15.9, q2: 15.9 }, { x1: 6, x2: 13, q1: 15.9, q2: 7.95 }, { x1: 13, x2: 19, q1: 15.9 },
  ]));

  it('mnożniki 1,15 i 1,5 to nie 6.10', () => expect(uwagi.some((u) => u.includes('6.10'))).toBe(false));
});

describe('francuski plik w Windows-1252', () => {
  it('moment nad środkową podporą belki 2 × 5,4 m to q·l²/8', () => {
    const m = plik('poutre');
    expect(m.niezrozumiane).toEqual([]);
    const { projekt } = belka(m);
    expect(projekt.przekroj).toEqual({ ksztalt: 'prostokat', b: 300, h: 600 });
    const model = zbudujModel(projekt);
    const przypadki = przypadkiBelki(model);
    const { sily } = zlozStan(przypadki, przypadki.map(() => 1));
    expect(Math.min(...sily.M)).toBeCloseTo(-((18.5 + 12 + 0.3 * 0.6 * 25) * 5.4 ** 2) / 8, 3);
  });
});

describe('rama w milimetrach i niutonach', () => {
  const m = plik('rama');
  const ciagi = ciagiPretow(m);

  it('wybiera się z niej poziome ciągi prętów, a słupy nie są belką', () => {
    expect(ciagi.map((c) => c.prety.map((p) => p.nr))).toEqual([[4, 5, 6], [7]]);
    expect(ciagi[0]!.dlugosc).toBeCloseTo(13.5, 9);
  });

  it('słupy stają się podporami i mówi o tym uwaga', () => {
    const { projekt, uwagi } = belka(m, 0, new Map([[1, 'G'], [2, 'wiatr'], [3, 'A']]));
    expect(miejsca(projekt)).toEqual([0, 6, 12]);
    expect(uwagi.filter((u) => u.startsWith('W węzłach 4, 5 i 6 dochodzą inne pręty'))).toHaveLength(1);
    // 18 N/mm to 18 kN/m, a 9000 N to 9 kN.
    expect(projekt.obciazenia).toMatchObject([
      { nazwa: 'G stale', x1: 0, x2: 13.5, q1: 18 }, { rodzaj: 'sila', x: 13.5, P: 9 }, { x1: 0, x2: 12, q1: 12 }, { x1: 12, x2: 13.5, q1: 5 },
    ]);
    expect(uwagi.some((u) => u.startsWith('Siły w bok i wzdłuż'))).toBe(true);
    // Zwolnienie na końcu pręta 4 wypada nad słupem, a na jego początku nic nie zmienia, bo podpora i tak się obraca.
    expect(projekt.belka.przeguby).toMatchObject([{ x: 6, zwalnia: { obrot: true } }]);
  });

  it('przypadek bez rodzaju obciążenia nie jest zgadywany', () => {
    const { projekt, uwagi } = belka(m, 0, new Map([[1, 'G']]));
    expect(projekt.obciazenia.every((o) => o.nazwa === 'G stale')).toBe(true);
    expect(uwagi).toContain('Przypadek 3 „Q1” nie ma wybranego rodzaju obciążenia, więc go pominąłem.');
  });
});

const zObciazeniem = (tresc: string) => czytajStr(`ROBOT97\nRAMa PŁAska\nJEDnostki\nDŁUgość=mm SIŁa=kN\nWĘZły\n 1 0 0\nOBCiążenie\nPRZypadek # 1 TEMP1\n${tresc}`)!;

describe('uszkodzony plik', () => {
  const m = plik('uszkodzony');

  it('mówi, której linii nie rozumie i dlaczego', () => {
    expect(m.niezrozumiane.map((n) => [n.linia, n.powod])).toEqual([
      [9, 'Węzeł to numer i dwie współrzędne.'], [13, 'To element powierzchniowy, a nie pręt.'],
      [16, 'Przy podporze nie znam „QQ=5”. Resztę linii przyjąłem.'], [20, '„-1O” to nie jest liczba.'], [21, 'Siła na pręcie nie ma położenia X.'],
      [22, 'Przy obciążeniu nie znam „HAK=”.'],
    ]);
  });

  it('temperaturę i ruch podpory poznaje po wartościach, także pod nagłówkiem, którego nie zna', () => {
    expect(zObciazeniem('TERmika\n 1do3 TX=20 TZ=-5').przypadki[0]!.obciazenia).toMatchObject([{ rodzaj: 'temperatura', prety: [1, 2, 3], stopnie: { TX: 20, TZ: -5 } }]);
    expect(zObciazeniem('TERmika\n 2 UZ=-10 RY=0.002').przypadki[0]!.obciazenia).toMatchObject([{ rodzaj: 'ruchPodpory', wezly: [2], ruch: { UZ: -0.01, RY: 0.002 } }]);
    expect(zObciazeniem('TERmika\n 1 QX=3').niezrozumiane.map((n) => n.powod)).toEqual(['Tego rodzaju obciążenia nie znam: „TERmika”.', 'Nie wiem, czy to obciążenie węzłów, czy prętów.']);
  });

  it('reszta pliku dalej działa', () => expect(belka(m).projekt.obciazenia).toMatchObject([{ x1: 0, x2: 6, q1: 10 }]));

  it('cudzy tekst to nie jest plik z Robota', () => expect(czytajStr('x;M\n0;0\n1;5')).toBeNull());
});

it('listy numerów z podręcznika', () => {
  const l = (t: string) => lista(t.split(' ')).numery;
  expect(l('6DO10')).toEqual([6, 7, 8, 9, 10]);
  expect(l('6do10k2')).toEqual([6, 8, 10]);
  expect(l('4P3K2')).toEqual([4, 6, 8, 10]);
  expect(l('8to29By3 31')).toEqual([8, 11, 14, 17, 20, 23, 26, 29, 31]);
  expect(l('1do6 BEZ 2 4do5')).toEqual([1, 3, 6]);
  expect(lista(['1to4', 'FZ=1'])).toEqual({ numery: [1, 2, 3, 4], reszta: ['FZ=1'] });
});

it('przekrój z nazwy tylko wtedy, gdy nazwa mówi, że to prostokąt z betonu', () => {
  expect(przekrojZNazwy('B 30x50', 'BETON')).toEqual({ ksztalt: 'prostokat', b: 300, h: 500 });
  expect(przekrojZNazwy('300x500', '')).toEqual({ ksztalt: 'prostokat', b: 300, h: 500 });
  expect(przekrojZNazwy('B=0.3 H=0.7', 'C30/37', 1)).toEqual({ ksztalt: 'prostokat', b: 300, h: 700 });
  expect(przekrojZNazwy('H=70 B=30', 'B37', 0.01)).toEqual({ ksztalt: 'prostokat', b: 300, h: 700 });
  for (const n of ['IN 240', 'CHS 660x25', 'HEB 300', 'RRHS 100x100x5']) expect(przekrojZNazwy(n, '')).toBeNull();
  expect(przekrojZNazwy('B 30x50', 'STAL')).toBeNull();
});
