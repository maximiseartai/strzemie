import { describe, expect, it } from 'vitest';
import { miejscaStrzemion, nowyProjekt, POMYLKI, projektStartowy, PRZYKLADY, zbudujModel, type IdPomylki, type Projekt } from '@strzemie/silnik';
import { policzPomylki, type MozliwaPomylka } from '../src/pomylka/licz.ts';
import { opisObciazenia, opisPekniecia, zdanieWyboru } from '../src/pomylka/slowa.ts';
import { czekaNaOdpowiedz, czynnaPomylka, odpowiedz, pominPytania, usePomylka, wspolnyPowod } from '../src/pomylka/stan.ts';
import { dokadKazdy, falaOdLewej, przesuniete, wypadanie, zmianaZbrojenia } from '../src/scena/zmiana-zbrojenia.ts';

const przyklad = (id: string): Projekt => PRZYKLADY.find((p) => p.id === id)!.projekt;

const PODCIAG = przyklad('B1');

const WSPORNIK = przyklad('B4');

function pomylka(projekt: Projekt, id: IdPomylki): MozliwaPomylka {
  const p = policzPomylki(projekt).find((q) => q.id === id)!;

  if (!p.ok) throw new Error(p.powod);

  return p;
}

const zmiana = (projekt: Projekt, id: IdPomylki) => zmianaZbrojenia(zbudujModel(projekt), zbudujModel(pomylka(projekt, id).projekt));

describe('zmiana zbrojenia na oczach', () => {
  it('co drugie strzemię wypada, a reszta staje dokładnie tam, gdzie policzył ją silnik', () => {
    const { prety, typy: [typ] } = zmiana(PODCIAG, 'coDrugieStrzemie');
    const zostaja = typ!.strzemiona.flatMap((s) => s.dokad ?? []);
    const zSilnika = miejscaStrzemion(zbudujModel(pomylka(PODCIAG, 'coDrugieStrzemie').projekt)).flatMap((m) => m.x);

    expect(zostaja).toEqual(zSilnika);
    expect(typ!.strzemiona).toHaveLength(miejscaStrzemion(zbudujModel(PODCIAG)).flatMap((m) => m.x).length);
    expect(typ!.strzemiona.length / zostaja.length).toBeGreaterThan(1.7);
    expect(prety.every((q) => q.dokad?.y === q.y && q.dokad.z === q.z)).toBe(true);
  });

  it('w jednej strefie żadne dwa sąsiednie strzemiona nie wypadają razem', () => {
    for (const projekt of [PODCIAG, WSPORNIK, projektStartowy()]) {
      const { typy: [typ] } = zmiana(projekt, 'coDrugieStrzemie');
      const obok = typ!.strzemiona.filter((s, i) => s.dokad === null && typ!.strzemiona[i + 1]?.dokad === null && typ!.strzemiona[i + 1]!.strefa === s.strefa);

      expect(obok).toEqual([]);
    }
  });

  it('zostają te, które stoją najbliżej nowych miejsc', () => {
    expect(dokadKazdy([1, 3, 5, 7, 9, 11], [2, 6, 10])).toEqual([0, null, 1, null, 2, null]);
    expect(dokadKazdy([-2, -1, 0, 1, 2], [-2, -0.7, 0.7, 2])).toEqual([0, 1, null, 2, 3]);
    expect(dokadKazdy([1, 2], [])).toEqual([null, null]);
  });

  it('zgubiony pręt jest jeden i leży w środku, a skrajne zostają w narożach', () => {
    const { prety } = zmiana(PODCIAG, 'zgubionyPret');
    const wypada = prety.filter((q) => q.dokad === null);
    const dolne = prety.filter((q) => q.grupa === 0).map((q) => q.z);

    expect(wypada).toHaveLength(1);
    expect(wypada[0]!.z).toBeGreaterThan(Math.min(...dolne));
    expect(wypada[0]!.z).toBeLessThan(Math.max(...dolne));
  });

  it('pręty górne zjeżdżają na dół, a strzemiona stoją', () => {
    const { prety, typy } = zmiana(WSPORNIK, 'gorneNaDole');
    const h = WSPORNIK.przekroj.h / 1000;
    const gorne = prety.filter((q) => q.y > h / 2);

    expect(gorne.length).toBeGreaterThan(0);
    expect(gorne.every((q) => q.dokad!.y < h / 2)).toBe(true);
    expect(typy.flatMap((t) => t.strzemiona).every((s) => s.dokad === s.x)).toBe(true);
  });

  it('zaczyna się od belki z projektu, a kończy na belce z pomyłką', () => {
    expect(wypadanie(0)).toEqual({ wDol: 0, rozmiar: 1 });
    expect(wypadanie(1)).toEqual({ wDol: 1, rozmiar: 0 });
    expect([przesuniete(2, 5, 0), przesuniete(2, 5, 1)]).toEqual([2, 5]);
    expect([falaOdLewej(0, 0), falaOdLewej(0.5, 0), falaOdLewej(0.5, 1), falaOdLewej(1, 1)]).toEqual([0, 1, 0, 1]);
  });
});

describe('lista pomyłek', () => {
  it('każda pomyłka ma belkę i zdania albo powód, dlaczego nie da się jej popełnić', () => {
    for (const projekt of [PODCIAG, WSPORNIK, projektStartowy()]) {
      const lista = policzPomylki(projekt);

      expect(lista.map((p) => p.id)).toEqual(POMYLKI);

      for (const p of lista) expect(p.ok ? [p.zmiana, p.skutek, p.liczba] : [p.powod]).not.toContain('');
    }
  });

  it('zaczyna od strzemion, a gdy belka ich nie ma, od następnej możliwej', () => {
    const bezStrzemion = { ...WSPORNIK, zbrojenie: { ...WSPORNIK.zbrojenie, strzemiona: [] } };

    expect(czynnaPomylka(policzPomylki(PODCIAG), null)?.id).toBe('coDrugieStrzemie');
    expect(czynnaPomylka(policzPomylki(PODCIAG), 'slabszyBeton')?.id).toBe('slabszyBeton');
    expect(czynnaPomylka(policzPomylki(bezStrzemion), 'coDrugieStrzemie')?.id).toBe('gorneNaDole');
  });

  it('belka, która już bez pomyłki nie niesie swojego obciążenia, dostaje jeden powód zamiast pięciu', () => {
    const slaba: Projekt = { ...nowyProjekt(), obciazenia: [{ id: 'q', nazwa: 'q', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 400, q2: 400, mimosrod: 0 }] };
    const lista = policzPomylki(slaba);

    expect(czynnaPomylka(lista, null)).toBeNull();
    expect(wspolnyPowod(lista)).toContain('już bez pomyłki');
    expect(wspolnyPowod(policzPomylki(PODCIAG))).toBeNull();
  });
});

const czeka = (p: MozliwaPomylka | null): boolean => czekaNaOdpowiedz(usePomylka.getState(), p);

describe('zgadywanie', () => {
  it('pyta raz o każdą pomyłkę, a kto pominął pytanie, więcej go nie widzi', () => {
    const [pierwsza, druga] = policzPomylki(PODCIAG).filter((p) => p.ok);

    expect([czeka(pierwsza!), czeka(druga!), czeka(null)]).toEqual([true, true, false]);
    odpowiedz(pierwsza!, 'nagle');
    expect([czeka(pierwsza!), czeka(druga!)]).toEqual([false, true]);
    pominPytania();
    expect(czeka(druga!)).toBe(false);
  });

  it('nie ocenia, tylko mówi, ile takich belek tak kończy', () => {
    expect(zdanieWyboru('nagle', 0.59)).toBe('Twój wybór: pęknie nagle. Tak kończy 6 takich belek na 10.');
    expect(zdanieWyboru('ostrzeze', 0.59)).toBe('Twój wybór: ostrzeże. Tak kończą 4 takie belki na 10.');
    expect(zdanieWyboru('nagle', 0.02)).toBe('Twój wybór: pęknie nagle. Tak nie kończy prawie żadna taka belka.');
    expect(zdanieWyboru('ostrzeze', 0.93)).toBe('Twój wybór: ostrzeże. Tak kończy 1 taka belka na 10.');
    expect(zdanieWyboru('nagle', 1)).toBe('Twój wybór: pęknie nagle. Tak kończą prawie wszystkie takie belki.');
  });
});

describe('podpisy', () => {
  it('przy zerze mówi o ciężarze własnym, jeśli belka go ma', () => {
    expect([opisObciazenia(0, true), opisObciazenia(0, false), opisObciazenia(208, true)]).toEqual(['Tylko ciężar własny', 'Bez obciążenia', '208% obciążenia z projektu']);
  });

  it('przy pękniętej belce stoi, przy ilu pękła', () => {
    expect([opisPekniecia(0.381), opisPekniecia(2.29), opisPekniecia(0)]).toEqual(['Pękła przy 38%', 'Pękła przy 229%', 'Pękła pod własnym ciężarem']);
  });
});
