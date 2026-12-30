/** Miejsca, w których silnik odbiegał od tekstu PN-EN 1992-1-1 na niebezpieczną stronę. Oczekiwane liczby są policzone tutaj, z normy. */
import { describe, expect, it } from 'vitest';
import { analizuj, krokiSlupa, ocenSlup, policzSlup, przypadkiPodstawowe, sladObliczen, stalGatunku, zbudujModel, zlozStan, zProjekt, type Projekt, type ZbrojeniePolek } from '../src/index.ts';
import { stanScinania } from '../src/sgu/kratownica.ts';
import { rozkladKrzywizny } from '../src/slup/momenty.ts';
import { krokiStopy, policzStope } from '../src/stopa/index.ts';
import { belkaNaPodporach, liniowe, sila, swobodna } from './pomoc.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';
import { obliczeniowe, sily, stopa } from './stopa-pomoc.ts';

describe('ścinanie stopy, 6.2.2(1)', () => {
  const FYD = 500 / 1.15;
  /** (6.2.a) i (6.2.b) na metr szerokości i milimetr wysokości, MPa. Beton C25/30. */
  const vRdc = (d: number, ro: number) => {
    const k = 1 + Math.sqrt(200 / d);
    return Math.max((0.18 / 1.4) * k * Math.cbrt(100 * ro * 25), 0.035 * k ** 1.5 * Math.sqrt(25));
  };
  /** 8.4.2 do 8.4.4 przy dobrych warunkach i pełnym wykorzystaniu pręta. */
  const lbd = (fi: number, cd: number, zagiety = false) => {
    const fbd = (2.25 * 0.7 * 0.3 * 25 ** (2 / 3)) / 1.4;
    const prog = zagiety ? 3 * fi : fi;
    return (zagiety && cd > prog ? 0.7 : 1) * Math.min(1, Math.max(0.7, 1 - (0.15 * (cd - prog)) / fi)) * (fi / 4) * (FYD / fbd);
  };
  const krotka = (zagiecie?: number) => stopa({
    L: 2, B: 2, h: 0.4, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, zestawy: [obliczeniowe(sily(1200))],
    zbrojenie: { otulina: 50, L: { liczba: 14, srednica: 20 }, B: { liczba: 14, srednica: 20 }, ...(zagiecie !== undefined && { zagiecie }) },
  });
  // W kwadratowej stopie decyduje kierunek z mniejszą wysokością użyteczną, czyli pręty leżące na poprzecznych.
  const d = 400 - 50 - 20 - 10;
  /** Od przekroju w odległości d od lica do końca prostego pręta. */
  const zostaje = 1000 - 200 - d - 50;

  it('do stopnia zbrojenia liczą się tylko pręty, które sięgają l_bd + d poza przekrój', () => {
    const w = policzStope(krotka()).scinanie!;
    expect(zostaje).toBeLessThan(d + 10 * 20);
    expect(w.d).toBe(d);
    expect(w.Asl).toBe(0);
    expect(w.VRdc).toBeCloseTo((vRdc(d, 0) * 2000 * d) / 1e3, 1);
  });

  it('zagięcie w górę wydłuża pręt, więc długie wystarcza, a krótkie nie', () => {
    const potrzeba = lbd(20, (1900 - 20) / 13 / 2 - 10, true) + d;
    const As = 14 * Math.PI * 100;
    const [zaKrotkie, dosc] = [potrzeba - zostaje - 5, potrzeba - zostaje + 400];
    expect(policzStope(krotka(zaKrotkie)).scinanie!.Asl).toBe(0);
    const w = policzStope(krotka(dosc)).scinanie!;
    expect(w.Asl).toBeCloseTo(As, 6);
    expect(w.VRdc).toBeCloseTo((vRdc(d, As / (2000 * d)) * 2000 * d) / 1e3, 1);
  });

  it('sprawdza też przekrój, za którym pręty przestają się liczyć', () => {
    const dane = stopa({
      L: 3.3, B: 3.3, h: 0.5, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, zestawy: [obliczeniowe(sily(2000))],
      zbrojenie: { otulina: 50, L: { liczba: 30, srednica: 16 }, B: { liczba: 30, srednica: 16 } },
    });
    const w = policzStope(dane);
    const s = w.scinanie!;
    const h = 500 - 50 - 16 - 8;
    // Pręt liczy się w odległości d od lica, a dalej, gdy zostaje go mniej niż l_bd + d, już nie.
    const x1 = 1650 - 50 - lbd(16, (3200 - 16) / 29 / 2 - 8) - h;
    const q = 2000 / 3.3 ** 2;
    const [przySlupie, dalej] = [[200 + h, (30 * Math.PI * 64) / (3300 * h)], [x1, 0]].map(([x, ro]) => (q * 3.3 * (1650 - x!)) / 1e3 / ((vRdc(h, ro!) * 3300 * h) / 1e3));
    expect(x1).toBeGreaterThan(200 + h);
    expect(dalej).toBeGreaterThan(1.05 * przySlupie!);
    expect(Math.abs(s.x)).toBeCloseTo(x1 / 1e3, 3);
    expect(s.wytezenie).toBeCloseTo(dalej!, 2);
    const kroki = krokiStopy(dane, w).find((r) => r.id === 'scinanie')!.czesci[0]!.kroki;
    expect(kroki.map((k) => k.symbol)).toContain('x_1');
  });
});

it('gładkie pręty w stopie trzymają się betonu słabiej niż żebrowane, ENV 1992-1-1, 5.2.2.2', () => {
  const w = policzStope(stopa({ L: 2.4, B: 2.4, h: 0.5, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, zestawy: [obliczeniowe(sily(1000))], inne: { stal: stalGatunku('St3SX-b') } })).zakotwienie.L!;
  expect(w.fbd).toBeCloseTo((0.36 * Math.sqrt(25)) / 1.4, 6);
  expect(w.lbrqd).toBeCloseTo((16 / 4) * (w.sigma / w.fbd), 6);
});

describe('drugi rząd słupa, współczynnik c, 5.8.8.2(4)', () => {
  const dane = (momenty: readonly [number, number], N = 900, l = 6) => slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(3, 20), 30), l, l0: l, zestawy: [zestaw(N, momenty)] });
  const c = (momenty: readonly [number, number], N = 900) => {
    const { krzywizna, smuklosc } = ocenSlup(dane(momenty, N)).zestawy[0]!.kierunki.pion;
    return (krzywizna.krzywizna * smuklosc.l0 ** 2) / krzywizna.e2;
  };

  it('10 zwykle, mniej przy momencie, który jest na całej wysokości, i nigdy mniej niż 8', () => {
    // Siła na osi: moment daje tylko imperfekcja, a ona jest łukiem. Przegub na końcu i zmiana strony: moment spada do zera.
    for (const momenty of [[0, 0], [40, 0], [40, -40]] as const) expect(c(momenty)).toBeCloseTo(10, 9);
    expect(c([40, 40])).toBeLessThan(8.2);
    expect(c([-40, -40])).toBeCloseTo(c([40, 40]), 9);
    expect(c([200, 200])).toBeCloseTo(8, 9);
    expect(c([40, 20])).toBeGreaterThan(c([40, 40]));
    expect(c([40, 20])).toBeLessThan(10);
  });

  it('krok obliczeń mówi, skąd jest c i że wartości pomiędzy są naszym przyjęciem', () => {
    const d = dane([40, 40]);
    const krok = krokiSlupa(d, policzSlup(d)).flatMap((r) => r.czesci.flatMap((v) => v.kroki)).find((k) => k.symbol === 'c')!;
    expect(krok.punkt).toBe('5.8.8.2(4)');
    expect(krok.opis).toContain('przyjęliśmy sami');
  });

  it('w słupie sprężystym daje co najmniej 99% dokładnego momentu, a samo 10 tylko 94%', () => {
    // Słup przegubowy: moment z obciążeń po prostej, imperfekcja jako łuk. u = l·√(N/EI), a krzywizna w najgorszym miejscu to M/EI.
    const najgorzej = (wspolczynnik: (staly: number) => number) => {
      let naj = Infinity;
      for (const r of [0.6, 0.8, 1]) for (const imperfekcja of [0.1, 0.3, 1]) for (let u = 0.1; u < 3.1; u += 0.1) {
        let dokladny = 0;
        for (let x = 0; x <= 1.0001; x += 0.01) dokladny = Math.max(dokladny, (Math.sin(u * x) + r * Math.sin(u * (1 - x))) / Math.sin(u) + (imperfekcja * Math.sin(Math.PI * x)) / (1 - (u / Math.PI) ** 2));
        const [M02, M01] = [1 + imperfekcja, r + imperfekcja];
        const M2 = (u * u * dokladny) / wspolczynnik(r / M02);
        naj = Math.min(naj, Math.max(M02, 0.6 * M02 + 0.4 * M01 + M2, M01 + 0.5 * M2) / dokladny);
      }
      return naj;
    };
    expect(najgorzej(rozkladKrzywizny)).toBeGreaterThan(0.99);
    expect(najgorzej(() => 10)).toBeLessThan(0.945);
  });
});

describe('smukłość graniczna słupa, 5.8.3.1(1)', () => {
  /** Efekty pierwszego rzędu zawierają imperfekcje (5.8.1), więc r_m też liczy się z momentów z imperfekcją, tych samych, które wchodzą do (5.32). */
  const N = 900;
  it.each([[40, 0], [-40, 0], [40, -25], [40, 30], [25, -40]])('momenty %i i %i kNm: r_m bierze się z obu razem z imperfekcją', (poczatek, koniec) => {
    const d = slup({
      przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(2, 16), 30), l: 5, l0: 5, zestawy: [zestaw(N, [poczatek, koniec])],
      opcje: { przyblizoneAB: true },
    });
    const { smuklosc: s, mimosrody: e } = ocenSlup(d).zestawy[0]!.kierunki.pion;
    const Mi = (N * e.ei) / 1e3;
    const [M02, M01] = Math.abs(poczatek) > Math.abs(koniec) ? [poczatek, koniec] : [koniec, poczatek];
    const rm = (M01 * Math.sign(M02) + Mi) / (Math.abs(M02) + Mi);
    expect(s.rm).toBeCloseTo(rm, 9);
    expect(s.granica).toBeCloseTo((20 * 0.7 * 1.1 * (1.7 - rm)) / Math.sqrt((N * 1e3) / (300 * 300 * (30 / 1.4))), 3);
  });
});

describe('siła blisko podpory w belce bez strzemion, 6.2.2(6)', () => {
  // Nad podporą pośrednią góra ma tylko 2 pręty fi 12, więc (6.2.b) daje więcej niż (6.2.a). Siła stoi 0,75 m od osi podpory.
  const belka = (zmien: (p: Projekt) => void = () => {}) => {
    const a = analizuj(belkaNaPodporach([0, 4, 8], 8, [sila('P', 'G', 4.75, 61)], (q) => {
      q.zbrojenie.strzemiona = [];
      q.zbrojenie.prety = [
        { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 8 }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 12, odX: 0, doX: 8 },
      ];
      zmien(q);
    }));
    if (!a.ok) throw new Error('belka się nie policzyła');
    return { a, s: a.analiza.sprawdzenia.find((q) => q.id === 'scinanie')! };
  };
  const d = 500 - 25 - 6;
  const k = 1 + Math.sqrt(200 / d);
  const zA = ((0.18 / 1.4) * k * Math.cbrt(100 * ((2 * Math.PI * 36) / (300 * d)) * 30) * 300 * d) / 1e3;
  const zB = (0.035 * k ** 1.5 * Math.sqrt(30) * 300 * d) / 1e3;

  it('zmniejszoną siłę porównuje się z (6.2.a), a nie z minimum (6.2.b)', () => {
    const { a, s } = belka();
    expect(zA).toBeLessThan(0.9 * zB);
    expect(s.x).toBe(4);
    // Siła po zmniejszeniu leży między oboma wzorami, więc od wyboru wzoru zależy odpowiedź.
    expect(s.wartosc).toBeGreaterThan(zA);
    expect(s.wartosc).toBeLessThan(zB);
    expect(s.granica).toBeCloseTo(zA, 3);
    expect(s.status).toBe('przekroczone');
    const krok = sladObliczen(a, 'scinanie').find((q) => q.punkt.startsWith('6.2.2(6), 6.2.2(1)'))!;
    expect(krok.wynik).toBeCloseTo(zA, 3);
    expect(krok.opis).toContain('Niektóre podręczniki');
  });

  it('tak samo w belce, która zgina się też w bok', () => {
    const { a, s } = belka((q) => { q.obciazenia.push({ id: 'W', nazwa: '', dzialanie: 'G', rodzaj: 'sila', x: 2, P: 0.01, mimosrod: 0, kat: 90 }); });
    expect(a.model.przestrzen).not.toBeNull();
    expect(s.status).toBe('przekroczone');
    expect(s.wytezenie).toBeCloseTo(belka().s.wytezenie, 2);
  });
});

describe('rysa ukośna od siły blisko podpory w stanach do oglądania, 6.2.2(6)', () => {
  // Siła stoi 0,5 m od lica podpory, a dołem są tylko 2 pręty fi 12, więc (6.2.b) daje więcej niż (6.2.a).
  const [b, h, P, a] = [300, 550, 120, 0.5];
  const rysa = (P0: number, x: number, zmien: (p: Projekt) => void = () => {}) => {
    const model = zbudujModel(swobodna(6, [sila('P', 'G', 0.125 + a, P0)], (p) => {
      p.przekroj = { ksztalt: 'prostokat', b, h };
      p.materialy.beton = 'C25/30';
      p.zbrojenie.prety.forEach((g) => { Object.assign(g, { liczba: 2, srednica: 12 }); });
      zmien(p);
    }));
    const statyka = przypadkiPodstawowe(model);
    if (!statyka.ok) throw new Error('statyka');
    const { sily: wBelce } = zlozStan(statyka.wartosc, statyka.wartosc.map(() => 1));
    return stanScinania(model, wBelce, () => Infinity).zarysowanie[model.x.findIndex((v) => v >= x)]!;
  };
  const d = h - 25 - 8 - 6;
  const k = 1 + Math.sqrt(200 / d);
  const zA = ((0.18 / 1.4) * k * Math.cbrt(100 * ((2 * Math.PI * 36) / (b * d)) * 25) * b * d) / 1e3;
  const zB = (0.035 * k ** 1.5 * Math.sqrt(25) * b * d) / 1e3;
  const V = (P * (6 - 0.125 - a)) / 6;
  const poBeta = V * ((a * 1000) / (2 * d));

  it('siła po β porównuje się z (6.2.a), więc belka, którą minimum uznawało za całą, jest zarysowana', () => {
    expect(poBeta).toBeLessThan(zB);
    expect(poBeta).toBeGreaterThan(zA);
    expect(rysa(P, 0.4)).toBeCloseTo(poBeta / zA, 6);
  });

  it('bez β zostaje większa z obu nośności, a zmniejszenia nie trzeba stosować, gdy nic nie daje', () => {
    // Za siłą, w stronę dalekiej podpory, β nie działa.
    expect(rysa(P, 3)).toBeCloseTo((P - V) / zB, 6);
    // Siła prawie 2d od lica: β = 0,98 z (6.2.a) byłoby surowsze niż pełna siła z (6.2.b).
    const dalej = (p: Projekt) => { const q = p.obciazenia[0]!; if (q.rodzaj === 'sila') q.x = 0.125 + (1.96 * d) / 1000; };
    const V2 = (P * (6 - 0.125 - (1.96 * d) / 1000)) / 6;
    expect(rysa(P, 0.4, dalej)).toBeCloseTo(V2 / zB, 4);
  });

  it('w belce zginanej też w bok zasada jest ta sama', () => {
    expect(rysa(P, 0.4, (p) => { p.obciazenia.push({ id: 'W', nazwa: '', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 0.01, mimosrod: 0, kat: 90 }); })).toBeCloseTo(poBeta / zA, 3);
  });
});

describe('pręty poprzeczne półki razem ze zginaniem płyty, 6.2.4(5)', () => {
  const belka = (polki: Partial<ZbrojeniePolek> | null, q = 1) => {
    const p = belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 24 * q, 0, 12), liniowe('q', 'A', 27 * q, 0, 12)], (r) => {
      r.przekroj = { ksztalt: 'teowy', bw: 300, h: 500, bf: 1860, hf: 120, polka: 'gora' };
      r.zbrojenie.polki = polki && { srednica: 8, rozstaw: 120, zamkniete: false, ...polki };
    });
    const w = analizuj(p);
    if (!w.ok) throw new Error('nie policzono');
    return { p, w, s: w.analiza.sprawdzenia.find((s) => s.id === 'polkaISrodnik')! };
  };
  const JEST = (Math.PI * 16) / 120 * 10;
  /** Potrzeba na samo ścinanie, cm²/m, z kroku (6.21). */
  const naScinanie = (w: ReturnType<typeof belka>['w']) => sladObliczen(w, 'polkaISrodnik').find((k) => k.symbol === 'A_{sf}/s_f')!.wynik * 10;

  it('bez zginania płyty wynik mówi wprost, że go nie doliczono, także bez podanych prętów i przy przekroczeniu', () => {
    const { p, s } = belka({});
    expect(s.status).toBe('spelnione');
    for (const v of [s, belka(null).s, belka({ rozstaw: 900 }).s, belka({}, 0.2).s]) expect(v.opis).toContain('nie jest tu doliczone, 6.2.4(5)');
    expect(belka({ rozstaw: 900 }).s.status).toBe('przekroczone');
    // Stary dokument nie ma tego pola i czyta się bez zmian.
    expect(zProjekt.parse(JSON.parse(JSON.stringify(p))).zbrojenie.polki).toEqual({ srednica: 8, rozstaw: 120, zamkniete: false });
  });

  it('z podanym zginaniem potrzeba to większa z: samego ścinania oraz zginania i połowy ścinania', () => {
    const potrzeba = naScinanie(belka({}).w);
    for (const zginaniePlyty of [0, 0.3 * potrzeba, 0.5 * potrzeba, potrzeba, 3]) {
      const { s, w } = belka({ zginaniePlyty });
      const zNormy = Math.max(potrzeba, zginaniePlyty + potrzeba / 2);
      expect(naScinanie(w)).toBeCloseTo(potrzeba, 9);
      expect(s.opis).not.toContain('nie jest tu doliczone');
      if (zNormy / JEST > s.wytezenie + 1e-9) throw new Error('niebezpiecznie');
      if (s.jednostka === 'cm²/m') expect(s.wartosc).toBeCloseTo(zNormy, 6);
    }
    expect(belka({ zginaniePlyty: 3 }).s).toMatchObject({ punkt: '6.2.4(5) (6.21)', granica: expect.closeTo(JEST, 6) });
    expect(belka({ zginaniePlyty: 4 }).s.status).toBe('przekroczone');
  });

  it('z zamkniętym strzemieniem zginanie bierze tylko jedną warstwę', () => {
    const potrzeba = naScinanie(belka({}).w);
    const { s } = belka({ zamkniete: true, zginaniePlyty: 3 });
    expect(s.wartosc).toBeCloseTo(3 + potrzeba / 2, 6);
    expect(s.granica).toBeCloseTo(JEST, 6);
  });
});

describe('styk półki ze środnikiem nad podporą pośrednią, 6.2.4(3)', () => {
  it.each([[4, 600, 100], [4, 500, 80], [6, 500, 51], [8, 500, 30]])('belka 2 × %i m, h = %i: naprężenie nie mniejsze niż średnie na najdłuższym dozwolonym Δx', (L, h, q) => {
    const w = analizuj(belkaNaPodporach([0, L, 2 * L], 2 * L, [liniowe('g', 'G', q, 0, 2 * L)], (r) => {
      Object.assign(r.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1 });
      r.przekroj = { ksztalt: 'teowy', bw: 300, h, bf: 1000, hf: 120, polka: 'gora' };
      r.zbrojenie.prety = [
        { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 25, odX: 0, doX: 2 * L },
        { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 10, srednica: 16, odX: 0, doX: 2 * L, zasieg: 'polka' },
      ];
      r.zbrojenie.strzemiona[0]!.rozstaw = 100;
      for (const s of r.belka.podpory) { s.szerokosc = 300; s.zespolona = true; }
    }));
    if (!w.ok) throw new Error('nie policzono');
    const v = sladObliczen(w, 'polkaISrodnik').find((k) => k.symbol === 'v_{Ed}')!.wynik;
    const M = (x: number) => (-q * L * L) / 8 + 0.625 * q * L * x - (q * x * x) / 2;
    const lico = 0.15;
    // Najwyżej połowa drogi od największego momentu, tu w licu, do zera w jednej czwartej przęsła.
    const dx = (0.25 * L - lico) / 2;
    const z = 0.9 * (h - 25 - 8 - 8);
    // W półce, poza środnikiem, leżą z jednej strony 4 z 10 prętów.
    const zNormy = (0.4 * (M(lico + dx) - M(lico)) * 1e6) / (z * 120 * dx * 1e3);
    expect(v).toBeGreaterThan(zNormy);
    expect(v).toBeLessThan(1.15 * zNormy);
  });
});
