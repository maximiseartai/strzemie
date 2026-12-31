/** Rzut odczytany z teczki, przesuwanie jego linii, przykład z Wrocławia i wczytywanie trzech rodzajów dokumentów. */
import { describe, expect, it } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { zbudujGotowy, wartosciStartowe } from '@strzemie/uklady';
import {
  betonStropu, drogaDoGruntu, dwaWarianty, jednaLiczba, policzSily, policzWariant, przelicz, rzutTeczki, silySztuki, skrajneStyku, stanElementu, stropHali, teczkaZRzutu, wczytajDokument, zalozeniaDomyslne, zRzutem, type Teczka,
} from '../src/index.ts';
import { wroclaw, zGruboscia } from './pomoc.ts';

const z = { ...zalozeniaDomyslne(), warstwy: jednaLiczba(1.2), q: 4 };
const [wzdluz, wPoprzek] = dwaWarianty({ dlugosc: 27, szerokosc: 18, brzeg: 'sciany' });
const przezZapis = (t: Teczka): Teczka => { const d = wczytajDokument(JSON.parse(JSON.stringify(t))); if (d.rodzaj !== 'teczka') throw new Error(d.rodzaj); return d.teczka; };

describe('rzut odczytany z teczki', () => {
  for (const [nazwa, rzut] of [['wzdłuż hali', wzdluz], ['w poprzek hali', wPoprzek], ['ze słupami na brzegu', { ...wzdluz, brzeg: 'slupy' as const }]] as const) {
    it(`podciągi ${nazwa}: te same linie i te same założenia wracają także po zapisie`, () => {
      const r = rzutTeczki(przezZapis(teczkaZRzutu(rzut, z)))!;
      expect(r.rzut).toEqual(rzut);
      expect(r.zalozenia).toMatchObject({ warstwy: z.warstwy, q: 4, dzialanie: z.dzialanie, beton: z.beton });
      expect(r.wstepny).toBe(true);
    });
  }

  it('łańcuch złożony ręcznie i strop z przestawioną podporą nie mają rzutu', () => {
    expect(rzutTeczki(wroclaw())).toBeNull();
    const t = teczkaZRzutu(wzdluz, z);
    expect(rzutTeczki({ ...t, polaczenia: t.polaczenia.slice(1) })).toBeNull();
  });

  it('beton z teczki to ten sam beton, który podaje wariant', () => {
    for (const rzut of [wzdluz, wPoprzek]) {
      const t = teczkaZRzutu(rzut, z);
      const [b, w] = [betonStropu(t, policzSily(t))!, policzWariant(rzut, z).beton];
      expect(b.strop).toBeCloseTo(w.strop, 9);
      expect(b.razem).toBeCloseTo(w.razem, 9);
    }
  });
});

describe('przesunięte linie', () => {
  const szerzej = { ...wzdluz, osieSlupow: wzdluz.osieSlupow.map((x, i) => (i === 0 ? x + 0.5 : x)) };

  it('wymiary wstępne dobierają się od nowa, a wybrane zostają', () => {
    const wstepny = teczkaZRzutu(wzdluz, z);
    expect(zRzutem(wstepny, szerzej)).toEqual(teczkaZRzutu(szerzej, z));
    const wybrany = zGruboscia(wstepny, 170);
    const po = zRzutem(wybrany, szerzej).elementy[0]!;
    expect(po.rodzaj === 'plyta' && po.plyta.grubosc).toBe(170);
  });

  it('element dołożony ręcznie i jego połączenie przechodzą przez zmianę linii', () => {
    const t = teczkaZRzutu(wzdluz, z);
    const reczny: Teczka = {
      ...t, elementy: [...t.elementy, { id: 'belka-2', rodzaj: 'belka', projekt: { ...nowyProjekt(), nazwa: 'Belka pod schody' } }],
      polaczenia: [...t.polaczenia, { id: 'r-1', z: { element: 'belka-2', podpora: nowyProjekt().belka.podpory[0]!.id }, do: { element: 'podciag', x: 1 } }],
    };
    expect(rzutTeczki(reczny)?.rzut).toEqual(wzdluz);
    const po = zRzutem(reczny, szerzej);
    expect(po.elementy.at(-1)).toBe(reczny.elementy.at(-1));
    expect(po.polaczenia.at(-1)).toBe(reczny.polaczenia.at(-1));
    expect(rzutTeczki(po)?.rzut).toEqual(szerzej);
  });
});

describe('zapamiętany rzut', () => {
  it('po przesunięciu linii jest taki sam jak odczytany od nowa', () => {
    for (const t of [teczkaZRzutu(wzdluz, z), zGruboscia(teczkaZRzutu(wPoprzek, z), 170)]) {
      const { rzut } = rzutTeczki(t)!;
      const po = zRzutem(t, { ...rzut, osieZeber: rzut.osieZeber.map((x, i) => (i === 1 ? x + 0.2 : x)) });
      const odNowa = rzutTeczki(przezZapis(po))!;
      expect(rzutTeczki(po)).toMatchObject({ rzut: odNowa.rzut, wstepny: odNowa.wstepny });
      expect(rzutTeczki(po)!.zalozenia).toEqual(odNowa.zalozenia);
    }
  });
});

it('droga siły kończy się bez odpowiedzi na elemencie, którego nie da się policzyć', () => {
  const t = stropHali();
  const zepsuty: Teczka = { ...t, elementy: t.elementy.map((e) => (e.id === 'zebro' && e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, belka: { ...e.projekt.belka, podpory: e.projekt.belka.podpory.map((p) => ({ ...p, wiezy: { ...p.wiezy, pion: 'wolny' as const } })) } } } : e)) };
  const sily = policzSily(zepsuty);
  expect(sily.ok && sily.nieliczone.get('zebro')?.zrodlo).toBe(true);
  expect(drogaDoGruntu(zepsuty, sily, { x: 5, z: 9 })).toBeNull();
});

describe('strop hali z Wrocławia', () => {
  const t = stropHali();
  const oddaje = (u: Teczka, element: string, podpora: string) => skrajneStyku(silySztuki(policzSily(u), element, 0)!.oddaje.find((o) => o.podpora === podpora)!.sila.zajecia);

  it('jest gotowy od razu: wszystko, co program sprawdza, jest spełnione', () => {
    const p = przelicz(t);
    expect(t.elementy.map((e) => [e.id, stanElementu(t, p.sily, p.sprawdzone, e.id).stan])).toEqual(['plyta', 'zebro', 'podciag', 'slup', 'stopa'].map((id) => [id, 'policzony']));
    expect(rzutTeczki(t)).toMatchObject({ wstepny: false });
  });

  it('o żebrze decyduje to, które niesie najwięcej, a nie pierwsze z brzegu', () => {
    const { rzut, zalozenia } = rzutTeczki(t)!;
    const zBrzegiem = zRzutem(t, { ...rzut, brzeg: 'slupy' }, zalozenia);
    const w = przelicz(zBrzegiem).sprawdzone.get('zebro')!;
    const { nry, wytezenie, decyduje } = w.wersje[w.miarodajny]!;
    expect(nry).toEqual([1, 5]);
    expect(decyduje!.grupa).not.toBe('konstrukcja');
    expect(wytezenie).toBe(Math.max(...w.wersje.map((v) => v.wytezenie)));
  });

  it('z pasma oddaje żebru dokładnie tyle, ile w źródle: 7,51 i 13,50 kN/m', () => {
    const { stale, zmienne } = oddaje({ ...t, ustawienia: { ...t.ustawienia, droga: 'pasmo' } }, 'plyta', 'B');
    expect(stale).toBeCloseTo(7.515, 9);
    expect(zmienne[0]!.max).toBeCloseTo(13.5, 9);
  });
});

describe('trzy rodzaje dokumentów', () => {
  it('belka, układ i teczka wracają takie, jakie były', () => {
    const [belka, uklad, teczka] = [nowyProjekt(), zbudujGotowy('ramaPortalowa', wartosciStartowe('ramaPortalowa')), stropHali()].map((d) => JSON.parse(JSON.stringify(d)));
    expect(wczytajDokument(belka)).toEqual({ rodzaj: 'belka', projekt: belka });
    expect(wczytajDokument(uklad)).toEqual({ rodzaj: 'uklad', uklad });
    expect(wczytajDokument(teczka)).toEqual({ rodzaj: 'teczka', teczka });
  });

  it('teczka z nowszego programu mówi, co zrobić, a zepsuta nie przechodzi', () => {
    expect(() => wczytajDokument({ ...stropHali(), wersja: 2 })).toThrow(/nowszej wersji programu \(2\)/);
    expect(() => wczytajDokument({ ...stropHali(), elementy: [{ id: 'x' }] })).toThrow();
  });
});
