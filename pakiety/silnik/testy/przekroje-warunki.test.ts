/** Warunki spoza nośności i pożar dla belek innych niż prostokątna i teowa. Wymiary, od których zależy wynik, są policzone ręcznie. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, geometriaPrzekroju, nowyProjekt, POZAR_PO_WLACZENIU, PRZEKROJE_DOMYSLNE, sladObliczen, zbudujModel, zProjekt,
  type Obciazenie, type Projekt, type Przekroj, type UstawieniaPozaru,
} from '../src/index.ts';
import { przekrojeZredukowane, przekrojWOgniu } from '../src/pozar/przekroj.ts';
import { nosnoscScinaniaWOgniu, nosnoscSkrecaniaWOgniu, punktStrzemienia } from '../src/pozar/scinanie.ts';
import { nosnoscZginania as zginanieWOgniu } from '../src/pozar/zginanie.ts';
import { nosnoscScinania, nosnoscSkrecania, nosnoscZginania, polaczeniePolki } from '../src/sgn/index.ts';
import { belkaNaPodporach, liniowe, policz, swobodna } from './pomoc.ts';

const { dwuteowy, skrzynkowy, katowy, trapezowy } = PRZEKROJE_DOMYSLNE;
const NOWE: [string, Przekroj][] = [['dwuteowy', dwuteowy], ['skrzynkowy', skrzynkowy], ['katowy', katowy], ['trapezowy', trapezowy]];
const ustaw = (przekroj: Przekroj) => (p: Projekt) => { p.przekroj = przekroj; };
const g = (q: number, L: number) => [liniowe('g', 'G', q, 0, L)];
const skrecajacy = (T: number): Obciazenie => ({ id: 'T', nazwa: 'T', dzialanie: 'G', rodzaj: 'skrecajacy', x: 3, T });

describe('smukłość w poziomie: liczy się szerokość pasa ściskanego, 5.9(3)', () => {
  it.each<[string, Przekroj, number, number]>([
    // h/b = 900/500 z górnej półki, a nie 900/180 ze środnika.
    ['dwuteowy', dwuteowy, 900 / 500, 2.5],
    ['skrzynkowy', skrzynkowy, 800 / 600, 2.5],
    ['trapezowy', trapezowy, 14_000 / 360, 50 / Math.cbrt(500 / 360)],
    ['kątowy bez usztywnienia, półka na dole', { ...katowy, usztywniony: false }, 14_000 / 300, 50 / Math.cbrt(800 / 300)],
  ])('%s, 14 m', (_, przekroj, wartosc, granica) => {
    const s = policz(swobodna(14, g(6, 14), ustaw(przekroj))).jedno('smukloscBoczna');
    expect(s.wartosc).toBeCloseTo(wartosc, 9);
    expect(s.granica).toBeCloseTo(granica, 9);
  });

  it('na wsporniku ściskany jest dół, więc w trapezie liczy się węższa krawędź', () => {
    const s = policz(belkaNaPodporach([0], 5, g(6, 5), (p) => { p.belka.podpory[0]!.wiezy.obrot = 'zablokowany'; p.przekroj = trapezowy; })).jedno('smukloscBoczna');
    expect(s.wartosc).toBeCloseTo((2 * 5000) / 240, 9);
  });

  it('kątownik trzymany z boku: wystarczy jedno z dwóch miejsc, w których można to zaznaczyć', () => {
    const belka = (usztywniony: boolean, stezona: boolean) => policz(swobodna(6, g(6, 6), (p) => {
      p.przekroj = { ...katowy, usztywniony };
      p.belka.stezonaZBoku = stezona;
    }));
    for (const [a, b] of [[true, false], [false, true]] as const) {
      expect(belka(a, b).jedno('smukloscBoczna').status).toBe('nieDotyczy');
      expect(belka(a, b).jedno('zginanie').granica).toBeGreaterThan(100);
    }
    // Bez podparcia kątownik też ma nośność, bo oś obojętna może się pochylić, ale nie większą niż z podparciem.
    expect(belka(false, false).jedno('zginanie').granica).toBeGreaterThan(0);
    expect(belka(false, false).jedno('zginanie').granica).toBeLessThanOrEqual(belka(true, false).jedno('zginanie').granica);
  });
});

describe('docisk i naroża', () => {
  it.each<[string, Przekroj, number]>([
    ['dwuteowy: dolna półka', dwuteowy, 500],
    // Ze ścianek 150 mm siła rozchodzi się w płycie 120 mm: 2·(150 + 120) = 540 mm z 600.
    ['skrzynkowy: ścianki z rozejściem w płycie', skrzynkowy, 540],
    ['skrzynkowy z grubą płytą: cały spód', { ...skrzynkowy, td: 200 }, 600],
    ['katowy: dolna półka', katowy, 600],
    ['trapezowy: dolna krawędź', trapezowy, 240],
  ])('%s', (_, przekroj, b) => {
    // Podpora pośrednia dwóch równych przęseł: R = 1,25·1,35·q·L.
    const s = policz(belkaNaPodporach([0, 6, 12], 12, g(60, 12), (p) => {
      p.przekroj = przekroj;
      p.belka.podpory.forEach((q, i) => { q.szerokosc = i === 1 ? 100 : 400; });
      p.zbrojenie.strzemiona[0]!.rozstaw = 80;
    })).jedno('docisk');
    expect(s.x).toBe(6);
    expect(s.wartosc).toBeCloseTo((1.25 * 1.35 * 60 * 6 * 1e3) / (100 * b), 6);
  });

  it('w skrzynce każda ścianka ma własne strzemię, więc prętów trzeba czterech', () => {
    const s = (gorne: number, przekroj: Przekroj) => policz(swobodna(6, g(10, 6), (p) => { p.przekroj = przekroj; p.zbrojenie.prety[1]!.liczba = gorne; })).jedno('pretyWNarozach');
    expect(s(2, skrzynkowy)).toMatchObject({ status: 'przekroczone', wartosc: 2, granica: 4 });
    expect(s(2, skrzynkowy).opis).toContain('2 pręty');
    expect(s(4, skrzynkowy).status).toBe('spelnione');
    expect(s(2, dwuteowy).status).toBe('spelnione');
  });
});

describe('obciążenie od dołu', () => {
  it.each(NOWE)('%s: q_d/f_ywd liczy się z oznaczonego obciążenia', (_, przekroj) => {
    const wynik = (poziom: 'gora' | 'dolna_polka') => policz(swobodna(6, [{ ...liniowe('g', 'G', 1, 0, 6), poziom } as Obciazenie], ustaw(przekroj)));
    expect(wynik('gora').jedno('podwieszenie').status).toBe('nieDotyczy');
    // V jest mniejsze od V_Rd,c, więc na ścinanie strzemion nie trzeba i zostaje samo podwieszenie.
    expect(wynik('dolna_polka').jedno('podwieszenie').wartosc).toBeCloseTo((10 * 1.35) / (500 / 1.15), 6);
  });

  it('przypomnienie o dolnej półce znika, gdy obciążenie jest oznaczone', () => {
    const uwagi = (poziom: 'gora' | 'dolna_polka') => policz(swobodna(6, [{ ...liniowe('g', 'G', 5, 0, 6), poziom } as Obciazenie], ustaw(katowy)))
      .analiza.uwagi.filter((u) => /dolnej półce wisi/.test(u.tresc));
    expect(uwagi('gora')).toHaveLength(1);
    expect(uwagi('dolna_polka')).toHaveLength(0);
  });
});

describe('beton przed 28. dniem', () => {
  const beta = Math.exp(0.25 * (1 - Math.sqrt(28 / 3)));
  const modele = (przekroj: Przekroj) => [3, 28].map((wiek) => zbudujModel(swobodna(6, g(20, 6), (p) => { p.przekroj = przekroj; p.srodowisko.wiekObciazenia = wiek; })));

  it.each(NOWE)('%s: skręcanie bierze słabszy beton', (_, przekroj) => {
    const [mlody, dojrzaly] = modele(przekroj).map((m) => nosnoscSkrecania(m, m.sekcje[0]!, 1));
    const fck = 38 * beta - 8;
    expect(mlody!.TRdc / dojrzaly!.TRdc).toBeCloseTo(beta, 9);
    expect(mlody!.TRdmax / dojrzaly!.TRdmax).toBeCloseTo(((1 - fck / 250) * fck) / ((1 - 30 / 250) * 30), 9);
    expect(mlody!.TRdsStrzemiona).toBe(dojrzaly!.TRdsStrzemiona);
  });

  it('połączenie półki ze środnikiem też', () => {
    const [mlody, dojrzaly] = modele(dwuteowy).map((m) => polaczeniePolki(m, { VEd: 100, z: 700 })!);
    expect(mlody!.prog / dojrzaly!.prog).toBeCloseTo(beta, 9);
    expect(mlody!.vEd).toBe(dojrzaly!.vEd);
  });

  it.each(NOWE)('%s: zbrojenie minimalne zależy od klasy, a nie od wieku', (_, przekroj) => {
    const [mlody, dojrzaly] = [3, 28].map((wiek) => policz(swobodna(6, g(5, 6), (p) => { p.przekroj = przekroj; p.srodowisko.wiekObciazenia = wiek; })));
    for (const id of ['zbrojenieMinimalne', 'stopienStrzemion', 'sgu-as-min-dol']) expect(mlody!.jedno(id).granica, id).toBeCloseTo(dojrzaly!.jedno(id).granica, 9);
  });
});

describe('pożar', () => {
  const wOgniu = (przekroj: Przekroj, zmiany: Partial<UstawieniaPozaru> = {}, zmien: (p: Projekt) => void = () => {}) => {
    const model = zbudujModel(swobodna(6, g(20, 6), (p) => { p.przekroj = przekroj; zmien(p); }));
    const o = przekrojWOgniu(model, { ...POZAR_PO_WLACZENIU, ...zmiany });
    const sekcja = model.sekcje[0]!;
    const punkt = punktStrzemienia(o, sekcja, 'dol');
    const zredukowane = przekrojeZredukowane(o);
    return {
      model, o, sekcja, zredukowane, punkt,
      V: (k: number) => nosnoscScinaniaWOgniu(o, sekcja, 'dol', k, zredukowane[k]!, punkt, { cotTheta: 1.5, zakotwione: 1 }),
      T: (k: number) => nosnoscSkrecaniaWOgniu(o, sekcja, k, zredukowane[k]!, punkt, 1.5),
    };
  };

  it.each([...NOWE, ['trapezowy szerszy na dole', { ksztalt: 'trapezowy', bg: 200, bd: 420, h: 600 }]] as [string, Przekroj][])(
    '%s: w chwili 0 nośność jest taka jak bez pożaru przy γ = 1', (_, przekroj) => {
      const w = wOgniu(przekroj);
      const zwykly = { ...w.model, projekt: { ...w.model.projekt, parametry: { ...w.model.projekt.parametry, gammaC: 1, gammaS: 1, cotTheta: 1.5 } } };
      const v = nosnoscScinania(zwykly, w.sekcja, { VEd: 0, MEd: 1, TEd: 0 });
      const t = nosnoscSkrecania(zwykly, w.sekcja, 1.5);
      for (const n of ['VRdc', 'VRds', 'VRdmax', 'VRd'] as const) expect.soft(w.V(0)[n], n).toBeCloseTo(v[n], 6);
      for (const n of ['TRdc', 'TRdmax', 'TRdsStrzemiona', 'TRdsPodluzne'] as const) expect.soft(w.T(0)[n], n).toBeCloseTo(t[n], 6);
      const dolne = w.sekcja.prety.filter((p) => p.y < w.model.geometria.h / 2);
      const M = nosnoscZginania(zwykly, { ...w.sekcja, prety: dolne }, 'dol').MRd;
      expect(Math.abs(zginanieWOgniu(w.o, dolne, 'dol', 0).MRd / M - 1)).toBeLessThan(0.02);
    });

  it('trapez o równych krawędziach pali się tak samo jak prostokąt', () => {
    const [a, b] = [wOgniu({ ksztalt: 'trapezowy', bg: 300, bd: 300, h: 600 }), wOgniu({ ksztalt: 'prostokat', b: 300, h: 600 })];
    for (const k of [0, 6, 12, 24]) {
      expect(a.zredukowane[k]!.b).toBeCloseTo(b.zredukowane[k]!.b, 6);
      expect(a.V(k).VRd).toBeCloseTo(b.V(k).VRd, 6);
      expect(a.T(k).TRdmax).toBeCloseTo(b.T(k).TRdmax, 6);
    }
  });

  it('skrzynka: ścianki cienieją od zewnątrz, a pole rury liczy się z prawdziwym otworem', () => {
    const w = wOgniu(skrzynkowy);
    const k = 12;
    const r = w.zredukowane[k]!;
    const ubytek = (300 - r.b) / 2;
    // Po godzinie izoterma 500°C w ściance 150 mm grzanej z jednej strony leży 20 do 30 mm od powierzchni, zał. A.
    expect(ubytek).toBeGreaterThan(20);
    expect(ubytek).toBeLessThan(30);
    expect(r.dol).toBeGreaterThan(20);
    expect(r.dol).toBeLessThan(30);
    const Ak = (600 - 150 - ubytek) * (800 - (240 + r.dol) / 2);
    const Asw1 = 2 * Math.PI * 16 * (w.punkt.ramiona.reduce((s, q) => s + q.reszta[k]!, 0) / 4);
    expect(w.punkt.ramiona).toHaveLength(4);
    expect(w.T(k).TRdsStrzemiona).toBeCloseTo((2 * Ak * (Asw1 / 150) * 500 * 1.5) / 1e6, 6);
    // Przepływ T/(2·A_k) na wysokości ścianki.
    expect(w.T(k).sciance).toBeCloseTo((1e3 * (800 - (240 + r.dol) / 2)) / (2 * Ak), 9);
    // Ramię od strony otworu jest chłodniejsze od zewnętrznego.
    const [zewnetrzne, wewnetrzne] = w.punkt.ramiona;
    expect(wewnetrzne!.T[k]!).toBeLessThan(zewnetrzne!.T[k]! - 50);
  });

  it('skrzynka z wypaloną płytą nie przenosi skręcania, a ścianki dalej niosą ścinanie', () => {
    const w = wOgniu({ ksztalt: 'skrzynkowy', b: 900, h: 800, tw: 250, tg: 120, td: 60, wspornik: 0 }, { strony: 'cztery' });
    const k = w.zredukowane.findIndex((r) => r.dol >= 60);
    expect(k).toBeGreaterThan(12);
    expect(w.zredukowane[k]!.dol).toBe(60);
    expect(w.T(k - 1).TRdmax).toBeGreaterThan(0);
    expect(w.T(k)).toMatchObject({ TRdc: 0, TRdmax: 0, TRdsStrzemiona: 0, TRdsPodluzne: 0 });
    expect(w.V(k).VRdmax).toBeGreaterThan(100);
  });

  it('półka szersza od środnika nie zmienia szerokości b_fi, a w trapezie oba boki tracą tyle samo co w prostokącie', () => {
    const ubytek = (p: Przekroj, k: number) => { const w = wOgniu(p); return w.model.geometria.bw - w.zredukowane[k]!.b; };
    const prostokat = ubytek({ ksztalt: 'prostokat', b: 300, h: 500 }, 12);
    // Bok jest pochylony, a w siatce zamienia się na schodki co 10 mm. Stąd tolerancja 1,5 mm na stronę.
    expect(Math.abs(ubytek({ ksztalt: 'trapezowy', bg: 360, bd: 240, h: 500 }, 12) - prostokat)).toBeLessThan(3);
    expect(Math.abs(ubytek({ ksztalt: 'dwuteowy', h: 1100, bw: 300, bg: 600, hg: 150, bd: 600, hd: 150, skosG: 0, skosD: 0 }, 12) - prostokat)).toBeLessThan(3);
  });

  describe('w analizie belki', () => {
    const belka = (przekroj: Przekroj, pozar?: UstawieniaPozaru) => belkaNaPodporach([0, 6], 6, [...g(20, 6), skrecajacy(12)], (p) => {
      p.przekroj = przekroj;
      if (pozar) p.pozar = pozar;
    });

    it('bez ustawień pożaru nic się nie zmienia, a dokument wczytuje się jak dawniej', () => {
      expect(zProjekt.parse(nowyProjekt())).toEqual(nowyProjekt());
      const [bez, z] = [policz(belka(dwuteowy)), policz(belka(dwuteowy, { ...POZAR_PO_WLACZENIU, wymagana: 60 }))];
      expect(bez.analiza.pozar).toBeNull();
      expect(bez.analiza.sprawdzenia.some((s) => s.id.startsWith('pozar'))).toBe(false);
      expect(z.analiza.sprawdzenia.filter((s) => !s.id.startsWith('pozar'))).toEqual(bez.analiza.sprawdzenia);
      expect(z.analiza.zapas).toEqual(bez.analiza.zapas);
    });

    it.each([...NOWE, ['prostokat', PRZEKROJE_DOMYSLNE.prostokat], ['teowy', PRZEKROJE_DOMYSLNE.teowy], ['skrzynkowy o cienkich ściankach', { ...skrzynkowy, tw: 90, tg: 70, td: 70 }]] as [string, Przekroj][])(
      '%s: sprawdzenia, uwagi i ślad bez dziur, ogień z trzech i z czterech stron', (_, przekroj) => {
        for (const strony of ['trzy', 'cztery'] as const) {
          const w = analizuj(belka(przekroj, { ...POZAR_PO_WLACZENIU, wymagana: 60, strony }));
          if (!w.ok) throw new Error('belka się nie policzyła');
          const { pozar, sprawdzenia, uwagi } = w.analiza;
          expect(pozar!.czas).toBeGreaterThanOrEqual(0);
          expect(pozar!.zdanie).not.toMatch(/NaN|Infinity|undefined/);
          expect(uwagi).toEqual(expect.arrayContaining(pozar!.uwagi));
          const wPozarze = sprawdzenia.filter((s) => s.id.startsWith('pozar-'));
          expect(wPozarze.map((s) => s.id)).toEqual(expect.arrayContaining(['pozar-zginanie', 'pozar-scinanie', 'pozar-skrecanie']));
          for (const s of wPozarze) {
            expect(Number.isNaN(s.wytezenie), s.id).toBe(false);
            for (const k of sladObliczen(w, s.id)) {
              expect(Number.isNaN(k.wynik), `${s.id} ${k.symbol}`).toBe(false);
              expect(k.podstawienie, `${s.id} ${k.symbol}`).not.toMatch(/NaN|undefined/);
            }
          }
          for (const p of Object.values(pozar!.przebieg)) expect(p?.nosnosc.some(Number.isNaN) ?? false).toBe(false);
        }
      });

    it('skrzynka z małym skręcaniem nie korzysta z ulgi (6.31), która dotyczy przekrojów litych', () => {
      const p = belka(skrzynkowy, POZAR_PO_WLACZENIU);
      p.obciazenia = [skrecajacy(0.5)];
      p.zbrojenie.strzemiona = [];
      expect(policz(p).analiza.pozar!.przebieg.skrecanie!.czas).toBe(0);
      p.przekroj = { ksztalt: 'prostokat', b: 600, h: 800 };
      expect(policz(p).analiza.pozar!.przebieg.skrecanie!.czas).toBeGreaterThan(60);
    });

    it('tablice: skrzynki nie obejmują, a trapez szerszy na dole nie udaje dwuteownika', () => {
      const tablica = (przekroj: Przekroj) => policz(belka(przekroj, { ...POZAR_PO_WLACZENIU, wymagana: 60 })).analiza;
      expect(tablica(skrzynkowy).pozar!.tablica).toMatchObject({ stosuje: false, powod: expect.stringContaining('skrzynek') });
      const tresci = (p: Przekroj) => JSON.stringify(tablica(p).pozar!.tablica);
      expect(tresci({ ksztalt: 'trapezowy', bg: 200, bd: 400, h: 600 })).not.toContain('dolna półka');
      expect(tresci({ ksztalt: 'dwuteowy', h: 900, bw: 180, bg: 500, hg: 150, bd: 500, hd: 60, skosG: 0, skosD: 0 })).toContain('dolna półka');
    });
  });

  it('trapez i skrzynka mają w siatce to samo pole co w geometrii', () => {
    for (const [nazwa, przekroj] of NOWE) {
      const { o } = wOgniu(przekroj, { strony: 'cztery' });
      const { szerokosci, z, y } = o.pole;
      let A = 0;
      for (let j = 0; j < y.length - 1; j++) for (let i = 0; i < z.length - 1; i++) A += szerokosci[j * (z.length - 1) + i]! * (y[j + 1]! - y[j]!);
      expect.soft(Math.abs(A / geometriaPrzekroju(przekroj).A - 1), nazwa).toBeLessThan(0.005);
    }
  });
});
