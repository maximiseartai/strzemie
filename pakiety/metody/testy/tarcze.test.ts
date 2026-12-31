import { describe, expect, it } from 'vitest';
import { rachunek, wolneRuchy, zbudujModel, type PodporaWezla, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { niezmiennosc, silyWPrzegubach } from '../src/index.ts';

const HAK = { obrot: 'wolny' } as const;

const OSIOWY = { praca: 'osiowa' } as const;

const badaj = (u: Uklad) => niezmiennosc(zbudujModel(u))!;

const trojprzegubowa = (srodek: number, podpora: PodporaWezla = PRZEGUB) => uklad({
  wezly: [w('A', 0, 0, PRZEGUB), w('S', 3, srodek), w('D', 6, 0, podpora)],
  prety: [p('AS', 'A', 'S', { koniecDo: HAK }), p('SD', 'S', 'D')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'S', P: 10 }],
});

const belka = (podpora: PodporaWezla) => uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, podpora)], prety: [p('AB', 'A', 'B')] });

describe('niezmienność geometryczna z tarcz', () => {
  it('belka przegubowa: utwierdzona tarcza I, a na niej tarcza II z przegubem i podporą przesuwną', () => {
    const { tarcze, kroki, dowiedziona } = badaj(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('G', 3, 0), w('C', 7, 0, WALEK), w('D', 9, 0)],
      prety: [p('AG', 'A', 'G', { koniecDo: HAK }), p('GC', 'G', 'C'), p('CD', 'C', 'D')],
    }));

    expect(tarcze).toEqual([{ nazwa: 'I', prety: ['AG'] }, { nazwa: 'II', prety: ['GC', 'CD'] }]);
    expect(dowiedziona).toBe(true);
    expect(kroki.map((k) => k.opis)).toEqual([
      'Podłoże i tarcza I: łączy je utwierdzenie w A. Utwierdzenie odbiera wszystkie trzy ruchy.',
      'To, co już stoi i tarcza II: łączą je przegub G i podpora przesuwna w C. Kierunek drugiej więzi nie przechodzi przez G.',
    ]);
  });

  it('trzy przeguby na jednej prostej nie trzymają, a odsunięte od niej trzymają', () => {
    expect(badaj(trojprzegubowa(2)).dowiedziona).toBe(true);
    expect(badaj(trojprzegubowa(2)).kroki[0]!.opis).toContain('nie leżą na jednej prostej');
    expect(badaj(trojprzegubowa(0)).dowiedziona).toBe(false);
  });

  it('kierunek podpory przesuwnej przechodzi przez przegub: więzi jest dość, a układ się rusza', () => {
    const poziomo: PodporaWezla = { ...WALEK, obrot: { z: 90 } };
    expect(badaj(belka(WALEK)).dowiedziona).toBe(true);
    expect(badaj(belka(poziomo)).dowiedziona).toBe(false);
  });

  it('kratownica rośnie od trójkąta: każdy nowy węzeł trzymają dwa pręty', () => {
    const { kroki, dowiedziona } = badaj(uklad({
      wezly: [w('1', 0, 0, PRZEGUB), w('2', 4, 0, WALEK), w('3', 0, 3), w('4', 4, 3)],
      prety: [p('12', '1', '2', OSIOWY), p('13', '1', '3', OSIOWY), p('23', '2', '3', OSIOWY), p('34', '3', '4', OSIOWY), p('24', '2', '4', OSIOWY)],
    }));

    expect(dowiedziona).toBe(true);
    expect(kroki).toHaveLength(3);
    expect(kroki[0]!.wezly.toSorted()).toEqual(['1', '2', '3']);
    expect(kroki[2]!.opis).toContain('podpora nieprzesuwna w 1 i podpora przesuwna w 2');
  });

  it('losowe układy: nigdy nie mówi „stoi” o mechanizmie, a układ, który stoi, zwykle umie dowieść', () => {
    let [mechanizmy, stojace, dowiedzione] = [0, 0, 0];

    for (let ziarno = 1; ziarno <= 500; ziarno++) {
      const u = losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 3 === 0 });
      const bez = ziarno % 2 === 0 ? u : { ...u, prety: u.prety.filter((_, i) => i !== ziarno % u.prety.length) };
      const uzyte = new Set(bez.prety.flatMap((q) => [q.od, q.do]));
      const wariant = { ...bez, wezly: bez.wezly.filter((q) => uzyte.has(q.id)), obciazenia: [] };
      const wynik = niezmiennosc(zbudujModel(wariant));

      if (!wynik) continue;

      const stoi = wolneRuchy(wariant) === 0;

      if (wynik.dowiedziona) expect(stoi, `ziarno ${ziarno}`).toBe(true);

      mechanizmy += Number(!stoi);
      stojace += Number(stoi);
      dowiedzione += Number(wynik.dowiedziona);
    }

    expect(mechanizmy).toBeGreaterThan(30);
    expect(dowiedzione / stojace).toBeGreaterThan(0.85);
  });
});

describe('siły w przegubach między tarczami', () => {
  it('łuk trójprzegubowy 6 × 2 m z siłą 10 kN w kluczu: rozpór P·l/(4f) = 7,5 kN i po 5 kN na tarczę', () => {
    const sily = silyWPrzegubach(rachunek(policz(trojprzegubowa(2)), [1]));

    expect(sily.map(({ wezel, tarcza }) => `${wezel} ${tarcza}`)).toEqual(['S I', 'S II']);
    expect(sily.map((s) => Math.abs(s.H))).toEqual([expect.closeTo(7.5, 5), expect.closeTo(7.5, 5)]);
    expect(sily.map((s) => s.V)).toEqual([expect.closeTo(-5, 5), expect.closeTo(-5, 5)]);
  });

  it('belka przegubowa: przegub oddaje tarczy II tyle, ile zabiera tarczy I', () => {
    const zPrzegubem = uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('G', 3, 0), w('C', 7, 0, WALEK)], prety: [p('AG', 'A', 'G', { koniecDo: HAK }), p('GC', 'G', 'C')],
      obciazenia: [{ rodzaj: 'sila', prety: ['GC'], x: 1, P: 12 }],
    });

    expect(silyWPrzegubach(rachunek(policz(zPrzegubem), [1])).map((s) => s.V)).toEqual([expect.closeTo(-9, 5), expect.closeTo(9, 5)]);
  });
});
