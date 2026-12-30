/** Co program mówi o belkach z półkami i o skrzynkach: schemat, sprawdzenia, uwagi, porównanie i próba. Liczby policzone ręcznie z wzorów normy. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, geometriaPrzekroju, idKsztaltu, KSZTALTY, nowyProjekt, porownajPrzekroje, proba, PRZEKROJE_DOMYSLNE, sladObliczen, tenSamBeton, zPrzekroj, zPrzekrojem, zProjekt,
  type Analiza, type IdKsztaltu, type Projekt, type Przekroj, type Sprawdzenie,
} from '../src/index.ts';
import { nosnoscScinania, nosnoscSkrecania, polaczeniePolki, stykiPolek } from '../src/sgn/index.ts';
import { przekrojTestowy } from './przekroj-testowy.ts';

const { dwuteowy, skrzynkowy, katowy, teowyOdwrocony, trapezowy } = PRZEKROJE_DOMYSLNE;

function projekt(przekroj: Przekroj, zmien: (p: Projekt) => void = () => {}): Projekt {
  const p = zPrzekrojem(nowyProjekt(), przekroj);
  zmien(p);
  return p;
}
function policz(p: Projekt): { analiza: Analiza; s: (id: string) => Sprawdzenie | undefined; tresci: string } {
  const w = analizuj(p);
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join());
  return { analiza: w.analiza, s: (id) => w.analiza.sprawdzenia.find((q) => q.id === id), tresci: w.analiza.uwagi.map((u) => u.tresc).join('\n') };
}
/** Skręcanie samym momentem w połowie belki. Podpory blokują obrót, więc każda połowa niesie `T`. */
const skrecaj = (T: number) => (p: Projekt) => {
  p.obciazenia = [{ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: 3, T: (2 * T) / 1.5 }];
};

describe('schemat', () => {
  const bledy = (p: object) => zPrzekroj.safeParse(p).error?.issues.map((i) => [i.path.join('.'), i.message]);

  it('stary projekt wczytuje się bez zmian, a zbrojenie półek jest puste', () => {
    const { polki: _, ...zbrojenie } = nowyProjekt().zbrojenie;
    expect(zProjekt.parse({ ...nowyProjekt(), zbrojenie })).toEqual(nowyProjekt());
  });

  it('wymiary domyślne każdego kształtu są poprawne', () => {
    for (const id of KSZTALTY) {
      expect(bledy(PRZEKROJE_DOMYSLNE[id]), id).toBeUndefined();
      expect(idKsztaltu(PRZEKROJE_DOMYSLNE[id])).toBe(id);
    }
  });

  it.each<[string, object, string, RegExp]>([
    ['półki wyższe od belki', { ...dwuteowy, skosG: 300, skosD: 300 }, 'h', /nie mieszczą się w wysokości/],
    ['środnik szerszy od półki', { ...dwuteowy, bg: 150 }, 'bw', /szerszy od półek/],
    ['ścianki stykają się', { ...skrzynkowy, tw: 300 }, 'tw', /nie ma otworu/],
    ['płyty wyższe od belki', { ...skrzynkowy, tg: 400, td: 400 }, 'h', /płyty nie mieszczą się/],
    ['kątownik bez półki', { ...katowy, bf: 300 }, 'bf', /szersza od środnika/],
    ['półka na całą wysokość', { ...katowy, hf: 800 }, 'hf', /niższa od belki/],
  ])('%s: błąd wskazuje pole i mówi po polsku, co poprawić', (_, p, pole, tresc) => {
    const [blad] = bledy(p)!;
    expect(blad![0]).toBe(pole);
    expect(blad![1]).toMatch(tresc);
  });
});

describe('styk półki ze środnikiem, 6.2.4', () => {
  // Dwuteownik 900 mm, środnik 180, półki 500×150 i 500×180. Dwa pręty w środniku i po dwa z każdej strony.
  const prety = [-200, -150, -50, 50, 150, 200].map((z) => ({ As: 300, y: 60, z }));

  it('w półce ściskanej liczy się szerokość, a w rozciąganej pręty poza środnikiem', () => {
    const { model, sekcja } = przekrojTestowy(dwuteowy, { dol: prety });
    const [rozciagana, sciskana] = stykiPolek(model, sekcja, 'dol');
    expect(rozciagana).toMatchObject({ strona: 'dol', rodzaj: 'rozciagana', hf: 180, zaStykiem: 600, calosc: 1800 });
    expect(sciskana).toMatchObject({ strona: 'gora', rodzaj: 'sciskana', hf: 150, zaStykiem: 160, calosc: 500 });
    // v = 600/1800 · 300 000/(756 · 180) = 0,7349 MPa oraz 160/500 · 300 000/(756 · 150) = 0,8466 MPa.
    const sily = { VEd: 300, z: 756 };
    const r = polaczeniePolki(model, { ...sily, styk: rozciagana! })!;
    const s = polaczeniePolki(model, { ...sily, styk: sciskana! })!;
    expect(r.vEd).toBeCloseTo(0.7349, 4);
    expect(s.vEd).toBeCloseTo(0.8466, 4);
    // Oba powyżej 0,4·f_ctd = 0,579. cot θ_f najwyżej 1,25 w rozciąganej i 2 w ściskanej: A_sf/s = v·h_f/(434,78·cot θ_f).
    expect(r.AsfNaS).toBeCloseTo((0.7349 * 180) / (434.783 * 1.25), 3);
    expect(s.AsfNaS).toBeCloseTo((0.8466 * 150) / (434.783 * 2), 3);
  });

  it('pręty w samym środniku nie obciążają styku, a pręt w połowie płyty skrzynki dzieli się na obie ścianki', () => {
    const wSrodniku = przekrojTestowy(dwuteowy, { dol: [{ As: 1000, y: 60, z: -40 }, { As: 1000, y: 60, z: 40 }] });
    expect(stykiPolek(wSrodniku.model, wSrodniku.sekcja, 'dol').map((s) => s.rodzaj)).toEqual(['sciskana']);
    const skrzynka = przekrojTestowy(skrzynkowy, { dol: [{ As: 1000, y: 60, z: 0 }, { As: 500, y: 60, z: -225 }, { As: 500, y: 60, z: 225 }] });
    expect(stykiPolek(skrzynka.model, skrzynka.sekcja, 'dol')[0]).toMatchObject({ rodzaj: 'rozciagana', zaStykiem: 500, calosc: 2000 });
  });

  it('bez podanego zbrojenia półek mówi, ile go potrzeba, a z podanym sprawdza, czy wystarcza', () => {
    const mocne = (p: Projekt) => { p.obciazenia = p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: 60, q2: 60 } : o)); };
    const bez = policz(projekt(dwuteowy, mocne));
    expect(bez.tresci).toMatch(/Półka potrzebuje prętów poprzecznych: [\d,]+ cm²/);
    const z = (rozstaw: number) => policz(projekt(dwuteowy, (p) => { mocne(p); p.zbrojenie.polki = { srednica: 8, rozstaw, zamkniete: false }; }));
    expect(z(100).s('polkaISrodnik')!.status).not.toBe('przekroczone');
    expect(z(100).tresci).not.toMatch(/Półka potrzebuje/);
    expect(z(600).s('polkaISrodnik')).toMatchObject({ status: 'przekroczone', jednostka: 'cm²/m' });
  });
});

describe('skręcanie', () => {
  const strzemiona = { Asw: 201, Asw1: 100.5, rozstaw: 100 };
  const duzoPretow = { dol: [{ As: 1e5, y: 45 }], gora: [{ As: 1e5, y: 855 }] };

  it('półki pomagają tylko z własnymi zamkniętymi strzemionami, a ślad mówi, że podział to założenie', () => {
    const TRd = (zamkniete: boolean | null) => {
      const { model, sekcja } = przekrojTestowy(dwuteowy, { ...duzoPretow, strzemiona, ...(zamkniete === null ? {} : { polki: { srednica: 12, rozstaw: 80, zamkniete } }) });
      return nosnoscSkrecania(model, sekcja, 1).TRd;
    };
    expect(TRd(false)).toBe(TRd(null));
    expect(TRd(true)).toBeGreaterThan(1.2 * TRd(null));
    const p = projekt(dwuteowy, (q) => { skrecaj(20)(q); q.zbrojenie.polki = { srednica: 12, rozstaw: 80, zamkniete: true }; });
    const w = analizuj(p);
    if (!w.ok) throw new Error();
    expect(sladObliczen(w, 'skrecanie').map((k) => k.opis).join()).toMatch(/Przyjęte założenie/);
  });

  it('część bardziej wytężona od innych ogranicza cały podział', () => {
    const { model, sekcja } = przekrojTestowy(dwuteowy, { ...duzoPretow, strzemiona, polki: { srednica: 12, rozstaw: 80, zamkniete: true } });
    const n = nosnoscSkrecania(model, sekcja, 1);
    expect(n.rury.length).toBeGreaterThan(1);
    expect(n.udzialy.reduce((s, u) => s + u, 0)).toBeCloseTo(1, 12);
    // Żadna rura nie dostaje więcej, niż sama przeniesie: T_i ≤ ν·f_cd·A_k,i·t_ef,i przy 45°.
    const nuFcd = (0.528 * 30) / 1.4;
    n.rury.forEach((r, i) => expect(n.TRdmax * n.udzialy[i]!).toBeLessThanOrEqual((nuFcd * r.Ak * r.tef) / 1e6 + 1e-9));
  });

  it('skrzynka bez strzemion nie przeniesie skręcania, bo (6.31) dotyczy tylko przekrojów litych', () => {
    const bezStrzemion = (przekroj: Przekroj) => policz(projekt(przekroj, (p) => { skrecaj(3)(p); p.zbrojenie.strzemiona = []; })).s('skrecanie')!;
    expect(bezStrzemion(skrzynkowy).status).toBe('przekroczone');
    expect(bezStrzemion({ ksztalt: 'prostokat', b: 400, h: 800 }).wytezenie).toBeLessThan(1);
  });

  it('gdy wystarcza sam beton, ale brakuje zbrojenia minimalnego, wynik mówi to wprost i nie jest „spełniony”', () => {
    const maly = (rozstaw: number) => policz(projekt({ ksztalt: 'prostokat', b: 400, h: 600 }, (p) => {
      skrecaj(3)(p);
      p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw }];
    }));
    for (const id of ['skrecanie', 'scinanieISkrecanie']) {
      expect(maly(120).s(id)).toMatchObject({ status: 'spelnione' });
      expect(maly(400).s(id)!.status).toBe('blisko');
      expect(maly(400).s(id)!.opis).toMatch(/tylko przy zbrojeniu minimalnym\. Tu strzemion jest 0,063% przy najmniejszych dozwolonych 0,088%/);
    }
  });

  it('w ściance skrzynki ścinanie i skręcanie się dodają: V/2 + T·z/(2·A_k)', () => {
    const p = projekt(skrzynkowy, (q) => {
      q.ciezarWlasny = false;
      q.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: 3, P: 400 / 1.5, mimosrod: 400 }];
    });
    const w = analizuj(p);
    if (!w.ok) throw new Error();
    const krok = sladObliczen(w, 'scinanieISkrecanie').find((k) => k.symbol === 'V_{i}')!;
    // V = 200 kN, T = 80 kNm, A_k = 450·680 = 306 000 mm², z = 680 mm: 100 + 80 000·680/612 000 = 188,9 kN.
    expect(krok.wynik).toBeCloseTo(188.89, 1);
  });

  it('bez skręcania T_Rd jest największą nośnością po wszystkich dozwolonych kątach, a V_Rd zostaje przy swoim', () => {
    for (const id of KSZTALTY) {
      const p = projekt(PRZEKROJE_DOMYSLNE[id]);
      const w = analizuj(p);
      if (!w.ok) throw new Error();
      const { nosnosci } = w.analiza;
      const sekcja = w.model.sekcje[0]!;
      const katy = Array.from({ length: 401 }, (_, i) => nosnoscSkrecania(w.model, sekcja, 1 + i / 400).TRd);
      expect(nosnosci.TRd[0]! / Math.max(...katy), id).toBeGreaterThan(0.9999);
      expect(nosnosci.VRd[0], id).toBe(nosnoscScinania(w.model, sekcja, { VEd: 1, MEd: 1, TEd: 0 }).VRd);
    }
  });
});

describe('konstrukcja i uwagi', () => {
  it('za cienka ścianka nie mieści zbrojenia: 2·25 + 2·8 + 21 = 87 mm', () => {
    const s = (tw: number) => policz(projekt({ ...skrzynkowy, tw })).s('gruboscScianek')!;
    expect(s(80)).toMatchObject({ status: 'przekroczone', wartosc: 80, granica: 87 });
    expect(s(100).status).toBe('spelnione');
    expect(policz(nowyProjekt()).s('gruboscScianek')).toBeUndefined();
  });

  it('zbrojenie minimalne dwuteownika liczy się z rozciąganej półki, a teownika z samego środnika', () => {
    const wzor = (przekroj: Przekroj) => policz(projekt(przekroj)).s('zbrojenieMinimalne')!.granica;
    // Ta sama wysokość i środnik, więc różnica to średnia szerokość strefy rozciąganej do środnika.
    const bezPolki: Przekroj = { ksztalt: 'teowy', bw: 180, h: 900, bf: 500, hf: 150, polka: 'gora' };
    const { yc } = geometriaPrzekroju(dwuteowy);
    expect(wzor(dwuteowy) / wzor(bezPolki)).toBeCloseTo((180 + (320 * 180) / yc) / 180, 6);
  });

  it('kątownik bez usztywnienia nie dostaje nośności na zginanie, a z usztywnieniem ma ją jak teowy odwrócony', () => {
    const luzem = policz(projekt({ ...katowy, usztywniony: false }));
    expect(luzem.s('zginanie')).toMatchObject({ status: 'przekroczone', granica: 0 });
    expect(luzem.s('zginanie')!.opis).toMatch(/wygina się też w bok/);
    expect(luzem.tresci).toMatch(/zgina się ukośnie/);
    const trzymany = policz(projekt(katowy));
    const odwrocony = policz(projekt({ ksztalt: 'teowy', bw: 300, h: 800, bf: 600, hf: 200, polka: 'dol' }));
    expect(trzymany.s('zginanie')!.granica).toBeCloseTo(odwrocony.s('zginanie')!.granica, 9);
    expect(trzymany.tresci).not.toMatch(/zgina się ukośnie/);
  });

  it.each<[string, Przekroj, RegExp, boolean]>([
    ['dwuteowy: zwykle sprężony', dwuteowy, /zwykle się spręża/, true],
    ['skrzynkowy: zwykle sprężony', skrzynkowy, /zwykle się spręża/, true],
    ['trapezowy: bez tej uwagi', trapezowy, /zwykle się spręża/, false],
    ['dolna półka: podwieszenie 10/434,8 = 0,23 cm² na metr', teowyOdwrocony, /podwiesić.*0,23 cm²/s, true],
    ['górna półka: bez podwieszenia', { ...teowyOdwrocony, polka: 'gora' }, /podwiesić/, false],
    ['cienki środnik', { ...dwuteowy, bw: 110 }, /Środnik ma 110 mm/, true],
    ['cienka ścianka', { ...skrzynkowy, tw: 130 }, /Ścianka ma 130 mm/, true],
    ['ścianka 150 mm wystarcza', skrzynkowy, /Ścianka ma/, false],
    ['wysoka i wąska', { ksztalt: 'trapezowy', bg: 200, bd: 200, h: 700 }, /wysoka i wąska/, true],
  ])('%s', (_, przekroj, tresc, jest) => {
    expect(tresc.test(policz(projekt(przekroj)).tresci)).toBe(jest);
  });
});

describe('porównanie kształtów', () => {
  const zrodla: Przekroj[] = [{ ksztalt: 'prostokat', b: 300, h: 500 }, { ksztalt: 'prostokat', b: 375, h: 800 }, { ksztalt: 'prostokat', b: 500, h: 1200 }, dwuteowy, skrzynkowy, teowyOdwrocony];

  it('ten sam beton: pole i wysokość zostają, a przekrój jest poprawny i nie ma środnika cieńszego niż 120 mm', () => {
    for (const p of zrodla) {
      const { A, h } = geometriaPrzekroju(p);
      for (const id of KSZTALTY) {
        const w = tenSamBeton(p, id);
        const opis = `${JSON.stringify(p)} -> ${id}: ${JSON.stringify(w)}`;
        expect(zPrzekroj.safeParse(w.przekroj).success, opis).toBe(true);
        expect(idKsztaltu(w.przekroj), opis).toBe(id);
        expect(Math.abs(geometriaPrzekroju(w.przekroj).A / A - 1), opis).toBeLessThan(2e-4);
        expect(w.przekroj.h).toBe(h);
        expect(Math.min(...geometriaPrzekroju(w.przekroj).srodniki.map((s) => s.b)), opis).toBeGreaterThanOrEqual(120);
      }
    }
  });

  it('mówi, gdy środnik zatrzymał się na 120 mm i gdy betonu jest za mało', () => {
    expect(tenSamBeton({ ksztalt: 'prostokat', b: 300, h: 500 }, 'skrzynkowy').komunikat).toMatch(/120 mm/);
    const zaMalo = tenSamBeton({ ksztalt: 'prostokat', b: 120, h: 300 }, 'dwuteowy');
    expect(zaMalo.komunikat).toMatch(/nie wystarcza/);
    expect(zPrzekroj.safeParse(zaMalo.przekroj).success).toBe(true);
  });

  it('pod tym samym obciążeniem M i V są takie same, a ugięcie, τ i nośności nie', () => {
    const prostokat: Przekroj = { ksztalt: 'prostokat', b: 375, h: 800 };
    // Cztery fi 20 u góry. Przy dwóch fi 12 prostokąt nosiłby skręcanie samym betonem, na co norma w skrzynce nie pozwala.
    const belka = projekt(prostokat, (q) => { Object.assign(q.zbrojenie.prety[1]!, { liczba: 4, srednica: 20 }); });
    const wyniki = porownajPrzekroje(belka, [prostokat, ...(['dwuteowy', 'skrzynkowy'] as const).map((id) => tenSamBeton(prostokat, id).przekroj)]);
    const sily = wyniki.map((w) => (w.wynik.ok ? w.wynik.analiza.sgn : null)!);
    for (const s of sily) {
      s.Mmax.forEach((v, i) => expect(v).toBeCloseTo(sily[0]!.Mmax[i]!, 1));
      s.Vmax.forEach((v, i) => expect(v).toBeCloseTo(sily[0]!.Vmax[i]!, 1));
    }
    const [p, i, s] = wyniki;
    expect(p!.roznica).toBeNull();
    // Kierunki z rozdz. 4: dwuteownik sztywniejszy i z większym τ, skrzynka mocniejsza przy skręcaniu.
    expect(i!.roznica!.I).toBeGreaterThan(30);
    expect(i!.roznica!.tau).toBeGreaterThan(40);
    expect(i!.liczby!.TRd).toBeLessThan(p!.liczby!.TRd);
    expect(s!.liczby!.TRd).toBeGreaterThan(p!.liczby!.TRd);
    expect(Math.abs(i!.roznica!.MRd)).toBeLessThan(10);
    expect(i!.roznica!.MRd).toBeCloseTo((i!.liczby!.MRd / p!.liczby!.MRd - 1) * 100, 9);
  });

  it('przy zmianie kształtu pręty przechodzą do półek, a przy tym samym kształcie zostają na miejscu', () => {
    const zasiegi = (przekroj: Przekroj, z = nowyProjekt()) => zPrzekrojem(z, przekroj).zbrojenie.prety.map((g) => g.zasieg ?? 'srodnik');
    expect(zasiegi(dwuteowy)).toEqual(['polka', 'polka']);
    expect(zasiegi(teowyOdwrocony)).toEqual(['polka', 'srodnik']);
    expect(zasiegi(PRZEKROJE_DOMYSLNE.teowy)).toEqual(['srodnik', 'srodnik']);
    expect(zasiegi({ ...dwuteowy, h: 1000 }, { ...nowyProjekt(), przekroj: dwuteowy })).toEqual(['srodnik', 'srodnik']);
  });
});

describe('wirtualna próba', () => {
  it.each(KSZTALTY)('%s: dochodzi do zniszczenia, a wszystkie pola są skończone', (id: IdKsztaltu) => {
    const w = proba(projekt(PRZEKROJE_DOMYSLNE[id], (p) => { p.obciazenia[1] = { ...p.obciazenia[1]!, mimosrod: 60 } as Projekt['obciazenia'][number]; }), { materialy: 'srednie' });
    if (!w.ok) throw new Error(w.powod);
    expect(w.proba.mnoznikGraniczny).toBeGreaterThan(1);
    for (const { pola } of w.proba.kroki) for (const t of [pola.ugiecie, pola.krzywizna, pola.rysa, pola.katSkrecenia]) expect(t.every(Number.isFinite)).toBe(true);
  });

  it('z tego samego betonu skrzynka ukręca się przy większym momencie niż dwuteownik', () => {
    const prostokat: Przekroj = { ksztalt: 'prostokat', b: 375, h: 800 };
    const T = (id: IdKsztaltu) => {
      const w = proba(projekt(tenSamBeton(prostokat, id).przekroj, skrecaj(10)), { materialy: 'srednie' });
      if (!w.ok) throw new Error(w.powod);
      expect(w.proba.postac).toBe('skrecanie');
      return w.proba.mnoznikGraniczny;
    };
    expect(T('skrzynkowy')).toBeGreaterThan(1.5 * T('dwuteowy'));
  });
});
