/** Podpory jako zestawy więzi: nazwy, stary zapis, układy, które nie stoją, i własności, które muszą zachodzić dla każdego układu. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, nowyProjekt, probaModelu, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, rodzajPodpory, rodzajPrzegubu, sztywnoscPodciagu, sztywnoscSlupa, ukladStatyczny, zbudujModel, zmienUklad, zProjekt,
  type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Podpora, type Projekt, type PrzegubBelki, type Wiez,
} from '../src/index.ts';
import { przypadkiPodstawowe, rozwiazZeSztywnoscia } from '../src/statyka/belka.ts';
import { obejdzSilnik } from './caly-silnik.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { liniowe, losowe, podpora, policz, sila } from './pomoc.ts';

const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub'): PrzegubBelki => ({ id, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });

function belka(L: number, podpory: Podpora[], przeguby: PrzegubBelki[] = []): Projekt {
  const p = nowyProjekt();
  p.belka = { dlugosc: L, podpory, ...(przeguby.length > 0 && { przeguby }) };
  p.zbrojenie.prety = p.zbrojenie.prety.map((g) => ({ ...g, doX: L, liczba: 4, srednica: 20 }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.obciazenia = [liniowe('g', 'G', 8, 0, L), liniowe('q', 'A', 6, 0, L)];
  return p;
}

const blad = (p: Projekt): string => {
  const w = analizuj(p);
  return w.ok ? 'STOI' : w.uwagi[0]!.tresc;
};
const [A, B, C] = [
  (x: number, rodzaj: IdRodzajuPodpory = 'przegubowaNieprzesuwna') => podpora('A', x, rodzaj),
  (x: number, rodzaj: IdRodzajuPodpory = 'przegubowaPrzesuwna') => podpora('B', x, rodzaj),
  (x: number, rodzaj: IdRodzajuPodpory = 'przegubowaPrzesuwna') => podpora('C', x, rodzaj),
];

describe('nazwy', () => {
  it('każdy gotowy zestaw rozpoznaje sam siebie', () => {
    for (const k of Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[]) expect(rodzajPodpory({ wiezy: RODZAJE_PODPOR[k].wiezy })).toBe(k);
    for (const k of Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[]) expect(rodzajPrzegubu({ zwalnia: RODZAJE_PRZEGUBOW[k].zwalnia })).toBe(k);
  });

  it('podpora sprężysta nie zmienia nazwy od sztywności ani od tego, czy trzyma wzdłuż, a dziwny zestaw nazwy nie ma', () => {
    const pion: Wiez = { sztywnosc: 123 };
    expect(rodzajPodpory({ wiezy: { pion, wzdluz: 'zablokowany', obrot: 'wolny' } })).toBe('sprezysta');
    expect(rodzajPodpory({ wiezy: { pion: 'wolny', wzdluz: 'zablokowany', obrot: 'wolny' } })).toBeNull();
  });
});

describe('zapis sprzed zestawów więzi', () => {
  const stary = (podpory: object[]) => zProjekt.parse({
    ...nowyProjekt(), belka: { dlugosc: 6, podpory: podpory.map((p, i) => ({ id: 'AB'[i], blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0, ...p })) },
  }).belka.podpory;

  it('pierwsza od lewej trzyma wzdłuż, choćby na liście była druga', () => {
    const [b, a] = stary([{ x: 6, rodzaj: 'przegubowa' }, { x: 0, rodzaj: 'utwierdzenie' }]);
    expect([rodzajPodpory(b!), rodzajPodpory(a!)]).toEqual(['przegubowaPrzesuwna', 'utwierdzenie']);
  });

  it('drugie utwierdzenie było przesuwne wzdłuż, więc tak się teraz nazywa', () => {
    expect(stary([{ x: 0, rodzaj: 'utwierdzenie' }, { x: 6, rodzaj: 'utwierdzenie' }]).map(rodzajPodpory)).toEqual(['utwierdzenie', 'utwierdzeniePrzesuwneWzdluz']);
  });

  it('to, co ktoś podał jawnie, zostaje', () => {
    const [a, b] = stary([{ x: 0, rodzaj: 'przegubowa', wzdluz: false, wBok: 'wolna' }, { x: 6, rodzaj: 'przegubowa', wzdluz: true, wBok: 'utwierdzenie', kotwa: 5 }]);
    expect(a).toMatchObject({ wiezy: { wzdluz: 'wolny' }, wBok: { przesuw: 'wolny', obrot: 'wolny' } });
    expect(b).toMatchObject({ wiezy: { wzdluz: 'zablokowany' }, wBok: { przesuw: 'zablokowany', obrot: 'zablokowany' }, kotwa: 5 });
  });

  it('nowy zapis przechodzi bez zmian, a pomieszany nie przechodzi wcale', () => {
    const nowy = belka(6, [A(0), B(6, 'sprezysta')], [przegub('p', 2)]).belka;
    expect(zProjekt.safeParse({ ...nowyProjekt(), belka: { ...nowy, przeguby: undefined } }).data?.belka.podpory).toEqual(nowy.podpory);
    expect(zProjekt.safeParse({ ...nowyProjekt(), belka: { ...nowy, podpory: [nowy.podpory[0], { ...nowy.podpory[1], wiezy: undefined, rodzaj: 'przegubowa' }] } }).success).toBe(false);
  });
});

describe('układy, które nie stoją, dostają zdanie z radą', () => {
  it.each([
    ['jeden przegub za dużo', belka(8, [A(0), B(8)], [przegub('p', 3)]), ['Belka obróci się pod obciążeniem', 'usuń przegub w x = 3 m']],
    ['zawieszony koniec', belka(8, [A(0), B(5)], [przegub('p', 6)]), ['Część belki od 6 do 8 m obróci się', 'brakuje mu jednej więzi', 'dodaj podporę w tej części']],
    ['trzy przeguby na jednej prostej', belka(8, [A(0), B(8, 'przegubowaNieprzesuwna')], [przegub('p', 4)]), ['układ jest chwiejny', 'Więzi jest dość']],
    ['same łyżwy', belka(6, [A(0, 'utwierdzeniePrzesuwneWPoprzek')]), ['przesunie się w pionie', 'zablokuj przesuw w pionie na podporze A']],
    ['dwa przeguby w dwóch sąsiednich przęsłach', belka(12, [A(0), B(4), C(12)], [przegub('p', 2), przegub('r', 6), przegub('s', 9)]), ['brakuje mu', 'więzi']],
  ])('%s', (_, p, slowa) => {
    for (const s of slowa) expect(blad(p).toLowerCase()).toContain(s.toLowerCase());
  });

  it('rada naprawdę pomaga', () => {
    const p = belka(8, [A(0), B(5)], [przegub('p', 6)]);
    expect(blad({ ...p, belka: { ...p.belka, podpory: [...p.belka.podpory, C(8)] } })).toBe('STOI');
    expect(blad({ ...p, belka: { ...p.belka, przeguby: [] } })).toBe('STOI');
  });

  const mechanizm = (p: Projekt) => {
    const w = analizuj(p);
    return w.ok ? null : w.mechanizm;
  };
  /** Sama statyka, bez reszty obliczeń: tyle wystarcza, żeby wiedzieć, czy belka stoi. */
  const bladStatyki = (p: Projekt) => {
    const w = przypadkiPodstawowe(zbudujModel(p));
    return w.ok ? null : w.blad;
  };

  it('każda poprawka, którą program proponuje, wystarcza sama', () => {
    let sprawdzone = 0;
    for (const z of ziarna(1, 600)) {
      const p = losowyUklad(z);
      const zmienny = bladStatyki(p);
      if (zmienny?.rodzaj !== 'mechanizm') continue;
      for (const zmiany of zmienny.poprawki) {
        const potem = bladStatyki({ ...p, belka: zmienUklad(p.belka, zmiany) });
        sprawdzone++;
        // Po naprawie jednego kierunku może wyjść na jaw brak w drugim, ale nigdy ten sam.
        if (potem) {
          expect(potem.rodzaj, `ziarno ${z}: ${JSON.stringify(zmiany)} ${potem.opis}`).toBe('mechanizm');
          expect(potem).not.toMatchObject({ kierunek: zmienny.kierunek });
        }
      }
    }
    expect(sprawdzone).toBeGreaterThan(100);
  });

  it('kształt ruchu: zawieszony koniec obraca się w przegubie, a najdalszy punkt przesuwa się o 1 w dół', () => {
    const { ruch, poprawki, kierunek } = mechanizm(belka(8, [A(0), B(5)], [przegub('p', 6)]))!;
    expect(kierunek).toBe('pion');
    expect(ruch).toHaveLength(2);
    expect(ruch[0]).toMatchObject({ od: 0, do: 6, przesuniecie: 0, przyrost: 0 });
    expect(ruch[1]!.przesuniecie).toBeCloseTo(0, 12);
    expect(ruch[1]!.przyrost * 2).toBeCloseTo(1, 12);
    // Podpora staje na końcu, bo tam część rusza się najmocniej.
    expect(poprawki).toEqual([[{ co: 'dodajPodpore', x: 8 }], [{ co: 'usunPrzegub', idPrzegubu: 'p' }]]);
  });

  it('chwiejny układ załamuje się w przegubie, a brak dwóch więzi naprawiają dwie podpory naraz', () => {
    const { ruch } = mechanizm(belka(8, [A(0), B(8, 'przegubowaNieprzesuwna')], [przegub('p', 4)]))!;
    expect(ruch.map((t) => [t.przesuniecie, t.przyrost * 4])).toEqual([[0, 1], [1, -1]]);
    const dwa = mechanizm(belka(9, [A(0), B(9)], [przegub('p', 3), przegub('r', 6)]))!;
    expect(dwa.poprawki).toEqual([[{ co: 'dodajPodpore', x: expect.any(Number) }, { co: 'dodajPodpore', x: expect.any(Number) }]]);
  });

  it('popchnięta belka na samych przesuwnych jedzie wzdłuż i wystarczy zablokować jedną', () => {
    const p = belka(6, [A(0, 'przegubowaPrzesuwna'), B(6)]);
    p.obciazenia.push({ ...sila('H', 'G', 3, 10), pochylenie: 90 } as Projekt['obciazenia'][number]);
    expect(mechanizm(p)).toMatchObject({
      kierunek: 'wzdluz', ruch: [{ przesuniecie: 1, przyrost: 0 }], poprawki: [[{ co: 'zablokuj', idPodpory: 'A', ruch: 'wzdluz' }]],
    });
  });

  it('przegub na końcu, poza belką, podwójny i nad utwierdzeniem', () => {
    expect(blad(belka(6, [A(0), B(6)], [przegub('p', 6)]))).toContain('niczego nie łączy');
    expect(blad(belka(6, [A(0), B(6)], [przegub('p', 7)]))).toContain('poza belką');
    expect(blad(belka(6, [A(0, 'utwierdzenie'), B(6)], [przegub('p', 2), przegub('r', 2)]))).toContain('Usuń jeden z nich');
    expect(blad(belka(9, [A(0), B(4, 'utwierdzenie'), C(9)], [przegub('p', 4)]))).toContain('nad podporą B');
  });

  it('dwie podpory przesuwne: siły są dobre, ale program ostrzega, a popchnięta belka już się nie liczy', () => {
    const p = belka(6, [A(0, 'przegubowaPrzesuwna'), B(6)]);
    const w = policz(p);
    expect(w.analiza.uwagi.some((u) => u.poziom === 'ostrzezenie' && u.tresc.includes('nic nie trzyma wzdłuż'))).toBe(true);
    p.obciazenia.push({ ...sila('H', 'G', 3, 10), pochylenie: 90 } as Projekt['obciazenia'][number]);
    expect(blad(p)).toContain('przesunie się wzdłuż');
  });
});

describe('sztywność ze słupa i z podciągu, tabela z research/19', () => {
  const E = 32_800;
  const slup = { wzdluz: 300, wPoprzek: 300, wysokosc: 3, ile: 1 } as const;
  const podciag = { b: 300, h: 500, rozpietosc: 6 } as const;
  it.each([
    ['słup, przegub na dole', sztywnoscSlupa({ ...slup, drugiKoniec: 'przegubowy' }, E), 22_200],
    ['słup, dół utwierdzony', sztywnoscSlupa({ ...slup, drugiKoniec: 'utwierdzony' }, E), 29_600],
    ['podciąg, belka w środku', sztywnoscPodciagu({ ...podciag, miejsce: 3 }, E), 22_800],
  ])('%s', (_, { cala, zarysowana }, tabela) => {
    expect(Math.abs(cala / tabela - 1)).toBeLessThan(0.005);
    expect(zarysowana).toBeLessThan(0.51 * cala);
    expect(zarysowana).toBeGreaterThan(0.33 * cala);
  });

  it('ugięcie podciągu pod siłą zgadza się z całkowaniem, a słupy nad i pod belką się dodają', () => {
    // Belka swobodnie podparta, siła 1 w odległości a: w(a) = a²·b²/(3·E·I·L), tu policzone metodą Mohra na 2000 pasków.
    const [L, a, EI] = [6, 1.5, E * 1e3 * ((0.3 * 0.5 ** 3) / 12)];
    const n = 2000;
    let w = 0;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * L) / n;
      const M = x < a ? ((L - a) / L) * x : (a / L) * (L - x);
      w += ((M * M) / EI) * (L / n);
    }
    expect(sztywnoscPodciagu({ ...podciag, miejsce: a }, E).cala * w).toBeCloseTo(1, 4);
    const dol = { ...slup, drugiKoniec: 'utwierdzony' } as const;
    expect(sztywnoscSlupa({ ...dol, ile: 2 }, E).cala).toBeCloseTo(2 * sztywnoscSlupa(dol, E).cala, 6);
  });
});

describe('stopień statycznej niewyznaczalności', () => {
  it.each([
    ['swobodna', belka(6, [A(0), B(6)]), 0], ['wspornik', belka(3, [A(0, 'utwierdzenie')]), 0], ['obustronnie utwierdzona', belka(6, [A(0, 'utwierdzenie'), B(6, 'utwierdzenie')]), 3],
    ['Gerbera na czterech podporach', belka(18, [A(0), B(6), C(12), podpora('D', 18, 'przegubowaPrzesuwna')], [przegub('p', 7.5), przegub('r', 10.5)]), 0],
    ['ciągła na trzech', belka(12, [A(0), B(6), C(12)]), 1],
  ])('%s', (_, p, stopien) => expect(ukladStatyczny(p)).toMatchObject({ stopien, wolneRuchy: 0 }));
});

const ziarna = (od: number, ile: number) => Array.from({ length: ile }, (_, i) => od + i);

describe('losowe układy z każdym rodzajem podpory i przegubu', () => {
  it('siły i momenty są w równowadze, a w przegubach znikają', () => {
    let policzone = 0;
    for (const z of ziarna(1, 300)) {
      const p = losowyUklad(z);
      const model = zbudujModel(p);
      const w = przypadkiPodstawowe(model);
      if (!w.ok) continue;
      policzone++;
      // Obciążenie zmienne jest podzielone na przęsła, więc jego części najpierw składamy.
      for (const o of p.obciazenia) {
        if (o.rodzaj !== 'sila' && o.rodzaj !== 'liniowe' && o.rodzaj !== 'moment') continue;
        const czesci = w.wartosc.filter((c) => c.idObciazenia === o.id && c.zwrot !== -1);
        const zloz = (t: (c: (typeof czesci)[number]) => Float64Array) => czesci.map(t).reduce((q, r) => q.map((v, i) => v + r[i]!));
        const [M, V] = [zloz((c) => c.sily.M), zloz((c) => c.sily.V)];
        const [Q, S] = o.rodzaj === 'sila' ? [o.P, o.P * o.x] : o.rodzaj === 'moment' ? [0, o.M]
          : [((o.q1 + o.q2) / 2) * (o.x2 - o.x1), ((o.x2 - o.x1) / 6) * (o.q1 * (2 * o.x1 + o.x2) + o.q2 * (o.x1 + 2 * o.x2))];
        const suma = (f: (r: (typeof czesci)[number]['reakcje'][number]) => number) => czesci.reduce((s, c) => s + c.reakcje.reduce((t, r) => t + f(r), 0), 0);
        const najwieksze = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        const skala = 1 + Math.abs(Q) + najwieksze(M) + najwieksze(V);
        const zero = (v: number, co: string) => expect(Math.abs(v) / skala, `ziarno ${z}, ${o.id}: ${co}`).toBeLessThan(1e-8);
        const [wzdluz, wBok] = ['pochylenie' in o && o.pochylenie === 90, 'kat' in o && o.kat === 90];
        zero(suma((r) => r.R) - (wzdluz || wBok ? 0 : Q), 'siły w pionie');
        zero((suma((r) => r.R * r.x - r.M) - (wzdluz || wBok ? 0 : S)) / p.belka.dlugosc, 'momenty');
        if (wzdluz) zero(suma((r) => r.wzdluz ?? 0) - Q, 'siły wzdłuż');
        if (wBok) {
          zero(suma((r) => r.bok?.R ?? 0) - Q, 'siły w bok');
          zero((suma((r) => (r.bok ? r.bok.R * r.x - r.bok.M : 0)) - S) / p.belka.dlugosc, 'momenty w bok');
        }
        for (const g of p.belka.przeguby ?? []) {
          const i = model.x.indexOf(g.x);
          if (g.zwalnia.obrot) zero(M[i]!, 'moment w przegubie');
          if (g.zwalnia.pion) zero(V[i]!, 'siła w łyżwie');
        }
      }
    }
    expect(policzone).toBeGreaterThan(120);
  });

  it('bardzo sztywna sprężyna daje to samo co pełna blokada, choć liczy ją inny układ równań', () => {
    const r = losowe(5);
    for (let k = 0; k < 40; k++) {
      const L = r.miedzy(4, 14);
      const osie = [0, r.miedzy(0.3, 0.6) * L, L];
      const p = belka(L, osie.map((x, i) => podpora('ABC'[i]!, x, r.z(['przegubowaPrzesuwna', 'utwierdzenie'] as const), { osiadanie: r.z([0, 0, 6]) })));
      p.obciazenia.push(sila('P', 'G', r.los() * L, 50));
      const sprezyny = structuredClone(p);
      for (const s of sprezyny.belka.podpory) {
        s.wiezy.pion = { sztywnosc: 1e13 };
        if (s.wiezy.obrot === 'zablokowany') s.wiezy.obrot = { sztywnosc: 1e13 };
      }
      const [a, b] = [p, sprezyny].map((q) => {
        const m = zbudujModel(q);
        const w = rozwiazZeSztywnoscia(m, new Float64Array(20).fill(1), new Float64Array(m.x.length).fill(1e5));
        if (!w.ok) throw new Error(w.blad.opis);
        return w.wartosc;
      }) as [Extract<ReturnType<typeof rozwiazZeSztywnoscia>, { ok: true }>['wartosc'], Extract<ReturnType<typeof rozwiazZeSztywnoscia>, { ok: true }>['wartosc']];
      const naj = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(naj(a.sily.M.map((v, i) => v - b.sily.M[i]!)) / naj(a.sily.M)).toBeLessThan(1e-6);
      expect(naj(a.ugiecie.map((v, i) => v - b.ugiecie[i]!)) / naj(a.ugiecie)).toBeLessThan(1e-6);
    }
  });

  it.each([1001, 1011, 1021, 1031, 1041, 1051].map((od) => [od, 10] as const))('cały silnik od ziarna %i: żadnego wyjątku i żadnej pustej liczby', (od, ile) => {
    let policzone = 0;
    for (const z of ziarna(od, ile)) {
      const p = losowyUklad(z);
      expect(obejdzSilnik(p, { uniesie: z % 4 === 0, dobor: z % 10 === 0, pekniecie: true }), `ziarno ${z}`).toEqual([]);
      if (analizuj(p).ok) policzone++;
    }
    expect(policzone).toBeGreaterThan(ile / 4);
  });
});

describe('próba do zniszczenia', () => {
  it('belka z przegubem pęka tam, gdzie zgina się najmocniej', () => {
    const p = belka(8, [A(0, 'utwierdzenie'), B(8)], [przegub('p', 3)]);
    const model = zbudujModel(p);
    const w = probaModelu(model, { materialy: 'srednie' });
    if (!w.ok) throw new Error(w.powod);
    expect(w.proba.zniszczenie).toMatchObject({ x: 0 });
  });

  // Najwięcej nie musi nieść pełne utwierdzenie: próba kończy się na pierwszym wyczerpanym przekroju, a lekko podatna ściana dzieli momenty równiej.
  it('każde zahamowanie obrotu na podporach dodaje belce nośności', () => {
    const nosi = (obrot: Wiez) => {
      const p = belka(6, [A(0), B(6)]);
      for (const s of p.belka.podpory) s.wiezy = { ...s.wiezy, obrot };
      const w = probaModelu(zbudujModel(p), { materialy: 'srednie' });
      if (!w.ok) throw new Error(w.powod);
      return w.proba.mnoznikGraniczny;
    };
    const [wolna, slaba, mocna, prawiePelna, pelna] = [nosi('wolny'), nosi({ sztywnosc: 3000 }), nosi({ sztywnosc: 60_000 }), nosi({ sztywnosc: 1e9 }), nosi('zablokowany')];
    expect(slaba).toBeGreaterThan(wolna);
    expect(mocna).toBeGreaterThan(slaba);
    expect(prawiePelna / pelna).toBeCloseTo(1, 3);
  });
});

it('moment, który jest tylko resztą z zaokrągleń, nie odbiera belce nośności nad podporą', () => {
  // Nad podporą sprężystą tej belki wychodziło 1e-14 kNm zamiast zera, a z niego nośność prawie zerowa i wytężenie 1,5e12.
  const { analiza } = policz(zProjekt.parse(losowyUklad(24)));
  expect(analiza.sprawdzenia.find((s) => s.id === 'pretyNadPodpora')!.wytezenie).toBeLessThan(10);
});

it.each([1, 2, 3, 6])('pręty niedociągnięte do podpory są przekroczone przy każdym podziale strzemion, tu na %i strefy', (stref) => {
  // Przy jednej strefie sekcja szła przez obie podpory, jej środek leżał w sąsiednim przęśle i warunek wychodził spełniony.
  const p = nowyProjekt();
  const [dol, gora] = (['dol', 'gora'] as const).map((s) => p.zbrojenie.prety.find((g) => g.polozenie === s)!);
  const [a, b] = p.belka.podpory;
  p.belka = { ...p.belka, dlugosc: 12, podpory: [{ ...a!, x: 0 }, { ...b!, id: 'B', x: 4 }, { ...b!, id: 'C', x: 12 }] };
  p.obciazenia = [liniowe('q', 'A', 20, 0, 12)];
  p.zbrojenie.prety = [{ ...dol!, odX: 0.8, doX: 12 }, { ...gora!, odX: 0, doX: 12 }];
  p.zbrojenie.strzemiona = Array.from({ length: stref }, (_, i) => ({ ...p.zbrojenie.strzemiona[0]!, id: `s${i}`, odX: (12 * i) / stref, doX: (12 * (i + 1)) / stref }));
  expect(policz(p).jedno('doprowadzeniePretow')).toMatchObject({ status: 'przekroczone', x: 0 });
});

describe('uwagi', () => {
  it('miękkie utwierdzenie nie zwalnia z 65% momentu pełnego utwierdzenia, 5.3.2.2(3)', () => {
    const z = (sztywnosc: number) => {
      const p = belka(6, [podpora('A', 0, 'utwierdzenieSprezyste', { wiezy: { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: { sztywnosc } } }), B(6)]);
      p.ciezarWlasny = false;
      p.obciazenia = [liniowe('g', 'G', 20, 0, 6)];
      return policz(p).analiza.uwagi.map((u) => u.tresc).filter((t) => t.includes('5.3.2.2(3)'));
    };
    // Belka utwierdzona i podparta: 0,65·1,35·qL²/8 = 0,65·121,5 = 79,0 kNm. Kombinacja (6.10a), bo obciążenie jest tylko stałe.
    expect(z(3000)[0]).toContain('na 79,0 kNm');
    expect(z(1e6)).toEqual([]);
  });

  it('przy łyżwie pręty biegną dalej, więc nie wymagają zakotwienia', () => {
    expect(policz(belka(4, [A(0), B(4, 'utwierdzeniePrzesuwneWPoprzek')])).jedno('zakotwienieWUtwierdzeniu').status).toBe('nieDotyczy');
    expect(policz(belka(4, [A(0, 'utwierdzenie')])).jedno('zakotwienieWUtwierdzeniu').status).not.toBe('nieDotyczy');
  });
});
