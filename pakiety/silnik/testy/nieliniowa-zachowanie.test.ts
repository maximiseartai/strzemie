/**
 * Reguły zachowania prawdziwych belek z research/08-zachowanie-belek.md, rozdz. 7. Numer reguły jest w nazwie testu.
 * Liczby odniesienia pochodzą z filmów i badań, a nie z silnika.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, betonZeSredniej, nowyProjekt, probaModelu, zbudujModel, type Obciazenie, type Proba, type Projekt } from '../src/index.ts';
import { proba } from '../src/nieliniowa/proba.ts';
import { przegubowe, utwierdzona } from './pomoc.ts';

const zbadaj = (projekt: Projekt): Proba => {
  const w = proba(projekt, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return w.proba;
};
const sila = (id: string, x: number, P = 100): Obciazenie => ({ id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P, mimosrod: 0 });
const zdarzenie = (p: Proba, rodzaj: Proba['postac']) => p.zdarzenia.find((z) => z.rodzaj === rodzaj);

interface Wymiary { L: number; h?: number; strzemiona?: { srednica: number; rozstaw: number } | null; dol?: [liczba: number, srednica: number] }

/** Belka 300×h swobodnie podparta, bez ciężaru własnego, z siłami w podanych miejscach. */
function belka({ L, h = 500, strzemiona = { srednica: 10, rozstaw: 100 }, dol = [4, 20] }: Wymiary, sily: number[]): Projekt {
  const p = nowyProjekt();
  p.ciezarWlasny = false;
  p.belka.dlugosc = L;
  p.belka.podpory[1]!.x = L;
  p.belka.podpory.forEach((s) => { s.szerokosc = 0; });
  p.przekroj = { ksztalt: 'prostokat', b: 300, h };
  p.zbrojenie.prety[0] = { ...p.zbrojenie.prety[0]!, liczba: dol[0], srednica: dol[1] };
  p.zbrojenie.prety.forEach((g) => { g.doX = L; });
  p.zbrojenie.strzemiona = strzemiona ? [{ id: 's', odX: 0, doX: L, ramiona: 2, ...strzemiona }] : [];
  p.obciazenia = sily.map((x, i) => sila(`P${i}`, x));
  return p;
}

/** Całka krzywizny na odcinku, mrad. */
function obrot(p: Proba, krok: number, od: number, do_: number): number {
  const { krzywizna } = p.kroki[krok]!.pola;
  let suma = 0;
  for (let i = 1; i < p.x.length; i++) {
    const srodek = (p.x[i]! + p.x[i - 1]!) / 2;
    if (srodek >= od && srodek <= do_) suma += ((krzywizna[i]! + krzywizna[i - 1]!) / 2) * (p.x[i]! - p.x[i - 1]!);
  }
  return suma * 1000;
}

describe('zginanie', () => {
  const miedzySilami = belka({ L: 6 }, [2, 4]);

  it('W1: pierwsza rysa stoi w największym momencie, a między dwiema siłami w środku', () => {
    expect(zdarzenie(zbadaj(belka({ L: 6 }, [2])), 'zarysowanie')!.x).toBe(2);
    expect(zdarzenie(zbadaj(miedzySilami), 'zarysowanie')!.x).toBeCloseTo(3, 1);
  });

  it('W4: rysa pojawia się raz, w stałym miejscu, i zostaje do końca', () => {
    const p = zbadaj(miedzySilami);
    const prostopadle = p.rysy.filter((r) => r.pochylenie === 0);
    expect(prostopadle.length).toBeGreaterThan(10);
    for (const r of prostopadle) {
      const i = p.x.reduce((m, x, k) => (Math.abs(x - r.x) < Math.abs(p.x[m]! - r.x) ? k : m), 0);
      const pierwszy = p.kroki.findIndex((k) => k.pola.zarysowany[i] === 1);
      expect(p.kroki[pierwszy]!.mnoznik).toBeGreaterThanOrEqual(r.mnoznik * (1 - 1e-3));
      expect(p.kroki[pierwszy - 1]!.mnoznik).toBeLessThanOrEqual(r.mnoznik * (1 + 1e-3));
      expect(p.kroki.slice(pierwszy).every((k) => k.pola.zarysowany[i] === 1)).toBe(true);
    }
    // W3: nigdy dwie długie obok siebie.
    prostopadle.slice(1).forEach((r, i) => expect(r.rodzaj).not.toBe(prostopadle[i]!.rodzaj));
  });

  it('W5: sztywność spada przy rysie i drugi raz przy uplastycznieniu', () => {
    const p = zbadaj(miedzySilami);
    const krok = (rodzaj: Proba['postac']) => zdarzenie(p, rodzaj)!.krok;
    const nachylenie = (a: number, b: number) => (p.kroki[b]!.mnoznik - p.kroki[a]!.mnoznik) / (p.kroki[b]!.ugiecieMax - p.kroki[a]!.ugiecieMax);
    const [rysa, plyniecie, koniec] = [krok('zarysowanie'), krok('uplastycznienie'), p.kroki.length - 1];
    expect(nachylenie(rysa, plyniecie)).toBeLessThan(0.75 * nachylenie(0, rysa));
    expect(nachylenie(plyniecie, koniec)).toBeLessThan(0.1 * nachylenie(rysa, plyniecie));
  });

  it('W6 i W7: po uplastycznieniu ponad 90% obrotu przybywa na 2,5h, także między dwiema siłami, a belka ma jeden przegub', () => {
    for (const projekt of [miedzySilami, belka({ L: 6 }, [3])]) {
      const p = zbadaj(projekt);
      const od = zdarzenie(p, 'uplastycznienie')!.krok;
      const do_ = p.kroki.length - 1;
      const przyrost = (a: number, b: number) => obrot(p, do_, a, b) - obrot(p, od, a, b);
      expect(p.przeguby).toHaveLength(1);
      const [przegub] = p.przeguby;
      expect(przyrost(przegub!.x - 0.625, przegub!.x + 0.625) / przyrost(0, 6)).toBeGreaterThan(0.9);
      expect(przegub!.doX - przegub!.odX).toBeLessThan(1.1);
      expect(przyrost(0, 6)).toBeCloseTo(przegub!.obrot, -1);
      // Reszta belki zostaje prosta: jej dalszy ruch to sam obrót wokół podpór.
      const { ugiecie } = p.kroki[do_]!.pola;
      const przed = p.kroki[od]!.pola.ugiecie;
      const dw = (x: number) => { const i = p.x.findIndex((v) => v >= x); return (ugiecie[i]! - przed[i]!) / p.x[i]!; };
      expect(dw(1) / dw(2)).toBeCloseTo(1, 1);
    }
  });

  it('W8: zmiażdżony beton zajmuje od 0,5 do 1 h na długości, a w głąb do 0,3 h, w każdej klasie betonu', () => {
    for (const beton of ['C20/25', 'C30/37', 'C50/60', 'C90/105'] as const) {
      const projekt = belka({ L: 6 }, [3]);
      projekt.materialy.beton = beton;
      const { zniszczenie } = zbadaj(projekt);
      if (zniszczenie.rodzaj !== 'zmiazdzenie') throw new Error(`${beton}: ${zniszczenie.rodzaj}`);
      expect(zniszczenie.dlugosc / 500).toBeGreaterThan(0.5);
      expect(zniszczenie.dlugosc / 500).toBeLessThan(1);
      expect(zniszczenie.glebokosc / 500, beton).toBeGreaterThan(0.01);
      expect(zniszczenie.glebokosc / 500, beton).toBeLessThan(0.3);
    }
  });

  it('W9: belka przezbrojona kruszy się bez płynięcia i bez szerokich rys', () => {
    const p = zbadaj(belka({ L: 6, dol: [8, 32], strzemiona: { srednica: 12, rozstaw: 60 } }, [3]));
    expect(p.postac).toBe('zmiazdzenie');
    expect(p.przeguby).toEqual([]);
    expect(Math.max(...p.kroki.at(-1)!.pola.rysa)).toBeLessThan(0.4);
  });

  it('W10: za mało stali: jedna rysa i koniec', () => {
    const p = zbadaj(belka({ L: 6, dol: [2, 6] }, [3]));
    expect(['pekniecie', 'zerwaniePretow']).toContain(p.zniszczenie.rodzaj);
    expect(zdarzenie(p, 'zarysowanie')!.mnoznik).toBeCloseTo(p.mnoznikGraniczny, 6);
  });

  it('W23: po uplastycznieniu zostaje większość ugięcia, bez niego mniejsza część', () => {
    const ciagliwa = zbadaj(belka({ L: 6 }, [3]));
    const krucha = zbadaj(belka({ L: 6, strzemiona: null, dol: [6, 25] }, [3]));
    const zostaje = (p: Proba) => p.ugiecieTrwale / p.kroki.at(-1)!.ugiecieMax;
    expect(zdarzenie(krucha, 'uplastycznienie')).toBeUndefined();
    expect(zostaje(ciagliwa)).toBeGreaterThan(0.5);
    expect(zostaje(ciagliwa)).toBeLessThan(1);
    expect(zostaje(krucha)).toBeCloseTo(0.25, 6);
  });
});

describe('ścinanie', () => {
  const d = 0.465;

  it('W11 i W12: rysa ukośna przecina środek wysokości od 0,5 do 1,25 h od siły i wznosi się ku niej', () => {
    const p = zbadaj(belka({ L: 6, strzemiona: null }, [2]));
    const z = p.zniszczenie;
    if (z.rodzaj !== 'rysaUkosna') throw new Error(z.rodzaj);
    expect(Math.abs(2 - z.xSrodka) / 0.5).toBeGreaterThan(0.5);
    expect(Math.abs(2 - z.xSrodka) / 0.5).toBeLessThan(1.25);
    expect(z.stronaSily).toBe('lewa');
    expect(z.x1).toBeLessThan(z.xSrodka);
    expect(z.x2).toBeGreaterThan(z.xSrodka);
    expect(z.x2).toBeLessThanOrEqual(2);
    // Vecchio i Shim 2004: bez strzemion rysa idzie dalej wzdłuż prętów aż do podpory.
    expect(z.odspojenieDo).toBe(0);
    expect(p.rysy.filter((r) => r.rodzaj === 'ukosna').map((r) => r.pochylenie)).toContain(1);
  });

  it('W13: bez strzemion rysa ukośna i zniszczenie to ten sam mnożnik, gdy siła stoi co najmniej 2,5d od podpory', () => {
    for (const a of [2.5 * d, 3 * d, 4.8 * d]) {
      const p = zbadaj(belka({ L: 6, strzemiona: null }, [a, 6 - a]));
      expect(p.postac).toBe('scinanie');
      expect(zdarzenie(p, 'rysaUkosna')!.mnoznik / p.mnoznikGraniczny).toBeCloseTo(1, 5);
    }
  });

  it('W14: krótki odcinek ścinania niesie dalej po rysie ukośnej, tym dłużej, im bliżej podpory stoi siła', () => {
    // Belka o proporcjach SEL-114: h = 335 mm, zbrojenie 1,4%.
    const udzial = (stosunek: number) => {
      const p = zbadaj(belka({ L: 4, h: 335, strzemiona: null }, [stosunek * 0.3, 4 - stosunek * 0.3]));
      expect(p.postac).toBe('scinanie');
      return zdarzenie(p, 'rysaUkosna')!.mnoznik / p.mnoznikGraniczny;
    };
    // Zmierzono 0,38 i 0,47. Trzy belki z a/d = 1,86 zarysowały się dopiero przy 0,86 do 1, ale 36 innych z a/d od 1,5 do 2,5
    // uniosło średnio dwa razy więcej, niż daje wzór dla długich belek, więc krzyżulec zwykle tam działa.
    expect(udzial(1.14)).toBeGreaterThan(0.3);
    expect(udzial(1.14)).toBeLessThan(0.5);
    expect(udzial(1.86)).toBeGreaterThan(udzial(1.14) + 0.1);
  });

  it('W15: strzemiona rzadsze niż rzut rysy z·cotθ nie pomagają', () => {
    const nosnosc = (strzemiona: Wymiary['strzemiona']) => zbadaj(belka({ L: 6, dol: [6, 25], ...(strzemiona === undefined ? {} : { strzemiona }) }, [2])).mnoznikGraniczny;
    const bez = nosnosc(null);
    // Strzemię podnosi pręty o swoją średnicę, więc sama belka jest o ok. 1% słabsza.
    expect(Math.abs(nosnosc({ srednica: 8, rozstaw: 1600 }) / bez - 1)).toBeLessThan(0.015);
    expect(nosnosc({ srednica: 8, rozstaw: 200 }) / bez).toBeGreaterThan(1.5);
  });

  it('W15: ze strzemionami siła rośnie po pierwszej rysie ukośnej, a rys jest wiele', () => {
    const p = zbadaj(belka({ L: 6, dol: [6, 25], strzemiona: { srednica: 6, rozstaw: 200 } }, [2]));
    expect(p.postac).toBe('scinanie');
    // Belka TOR-2P: 1,58 raza. Bresler i Scordelis: rysa ukośna przy ok. 60% siły niszczącej.
    expect(p.mnoznikGraniczny / zdarzenie(p, 'rysaUkosna')!.mnoznik).toBeGreaterThan(1.2);
    expect(p.rysy.filter((r) => r.rodzaj === 'ukosna' && r.pochylenie === 1).length).toBeGreaterThan(3);
  });

  it('W24: bez rys odkształcenia postaciowe dodają 2,88·(h/L)² ugięcia od siły w środku', () => {
    for (const [L, udzial] of [[2.5, 0.115], [6, 0.02]] as const) {
      const projekt = belka({ L }, [L / 2]);
      const p = zbadaj(projekt);
      const krok = p.kroki.findLast((k) => k.pola.zarysowany.every((z) => z === 0) && k.mnoznik > 0)!;
      // Samo zginanie: PL³/48EI z momentem bezwładności razem z prętami, dlatego porównujemy z ugięciem ze stanu „teraz”.
      projekt.obciazenia = [sila('P', L / 2, 100 * krok.mnoznik)];
      const w = analizuj(projekt);
      if (!w.ok) throw new Error('analiza');
      const zginanie = Math.max(...w.analiza.stany.teraz.ugiecie);
      expect(Math.abs(krok.ugiecieMax / zginanie - 1 - udzial)).toBeLessThan(0.15 * udzial);
    }
  });
});

describe('podpory', () => {
  it('W20: wspornik ma przegub u nasady, a dalej zostaje prawie prosty', () => {
    const projekt = belka({ L: 2 }, [2]);
    projekt.belka.podpory = [utwierdzona(projekt.belka.podpory[0]!)];
    projekt.zbrojenie.prety[1] = { ...projekt.zbrojenie.prety[1]!, liczba: 3, srednica: 16 };
    const p = zbadaj(projekt);
    const [przegub] = p.przeguby;
    expect(przegub).toMatchObject({ x: 0, strona: 'gora', odX: 0 });
    expect(przegub!.doX).toBeLessThan(0.5);
    const { krzywizna } = p.kroki.at(-1)!.pola;
    const najwieksza = Math.max(...krzywizna.map(Math.abs));
    p.x.forEach((x, i) => { if (x > 0.6) expect(Math.abs(krzywizna[i]!)).toBeLessThan(0.1 * najwieksza); });
  });

  it('W22: siła na końcu wspornika podnosi dalszą podporę i program o tym mówi', () => {
    const projekt = belka({ L: 6 }, [6]);
    projekt.belka.podpory[1]!.x = 4;
    const analiza = analizuj(projekt);
    if (!analiza.ok) throw new Error('analiza');
    // Moment względem podpory B: 100·2 = R·4, więc podpora A ciągnie belkę w dół siłą 50 kN.
    expect(analiza.analiza.reakcje.teraz[0]!.R).toBeCloseTo(-50, 6);
    const oUnoszeniu = (uwagi: { pole: string; tresc: string }[]) => uwagi.filter((u) => u.tresc.includes('unosi'));
    expect(oUnoszeniu(analiza.analiza.uwagi).map((u) => u.pole)).toEqual(['belka.podpory.0']);
    expect(oUnoszeniu(zbadaj(projekt).uwagi).map((u) => u.pole)).toEqual(['belka.podpory.0']);
    projekt.obciazenia = [sila('P', 2)];
    expect(oUnoszeniu(zbadaj(projekt).uwagi)).toEqual([]);
  });

  /** Belki dwuprzęsłowe 2 × 2,35 m z PMC8509602, siły i kolejność przegubów wg research/dane/zachowanie-belek.json. */
  it.each([
    { id: 'BN1', fcm: 40, fctm: 4.14, nadPodpora: [2, 12] as const, max: 166.6, pierwszy: null },
    { id: 'BN2', fcm: 42.4, fctm: 3.9, nadPodpora: null, max: 153, pierwszy: 'uplastycznienieGora' as const },
    { id: 'BN3', fcm: 45, fctm: 3.4, nadPodpora: [2, 20] as const, max: 206, pierwszy: 'uplastycznienie' as const },
  ])('W21: $id niesie zmierzone $max kN z dokładnością 5%, a pręty płyną w tej samej kolejności', ({ fcm, fctm, nadPodpora, max, pierwszy }) => {
    const p = nowyProjekt();
    const L = 4.7;
    p.belka = {
      dlugosc: L,
      podpory: przegubowe([0, 2.35, L], { szerokosc: 0 }, (i) => `P${i}`),
    };
    p.przekroj = { ksztalt: 'prostokat', b: 250, h: 400 };
    p.zbrojenie.prety = [
      { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 16, odX: 0, doX: L },
      { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 16, odX: 0, doX: L },
      ...(nadPodpora ? [{ id: 'n', polozenie: 'gora' as const, warstwa: 1, liczba: nadPodpora[0], srednica: nadPodpora[1], odX: 1.35, doX: 3.35 }] : []),
    ];
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 80 }];
    p.obciazenia = [0.775, 1.575, 3.125, 3.925].map((x, i) => sila(`P${i}`, x, 1));
    const model = zbudujModel(p);
    const w = probaModelu({
      ...model, beton: { ...betonZeSredniej(fcm), fctm },
      stal: { ...model.stal, fyk: 624, k: 1.17, epsUk: 0.1 }, stalStrzemion: { ...model.stalStrzemion, fyk: 653 },
    }, { materialy: 'srednie' });
    if (!w.ok) throw new Error(w.powod);
    expect(Math.abs(w.proba.mnoznikGraniczny / max - 1)).toBeLessThan(0.05);
    const plyniecia = w.proba.zdarzenia.filter((z) => z.rodzaj === 'uplastycznienie' || z.rodzaj === 'uplastycznienieGora');
    expect(plyniecia).toHaveLength(2);
    if (pierwszy) expect(plyniecia[0]!.rodzaj).toBe(pierwszy);
    expect(w.proba.przeguby.length).toBeGreaterThanOrEqual(3);
  });
});
