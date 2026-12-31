import { assert, describe, expect, it } from 'vitest';

import { analizuj, droga, Liczba, nosnoscProby, POZAR_PO_WLACZENIU, proba, sladObliczen, wymiarujZginanie, type Obciazenie, type Projekt, type Sprawdzenie } from '../src/index.ts';
import { zbudujModel } from '../src/model.ts';
import { ramieTarczy } from '../src/tarcza/ramie.ts';
import { tarczeBelki } from '../src/tarcza/tarcze.ts';

import { belkaNaPodporach, liniowe, losowe, sila, swobodna, utwierdzona, wspornik } from './pomoc.ts';

const [B, H, L, G, A_PODPORY] = [300, 1200, 2.4, 400, 300];

const [FYD, FCD, NI_PRIM] = [500 / 1.15, 30 / 1.4, 1 - 30 / 250];

const AS = 4 * Math.PI * 10 ** 2;

const wysoka = (p: Projekt): void => {
  p.przekroj = { ksztalt: 'prostokat', b: B, h: H };
  p.materialy.beton = 'C30/37';

  for (const podpora of p.belka.podpory) podpora.szerokosc = A_PODPORY;

  p.zbrojenie.prety = [
    { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: p.belka.dlugosc }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: p.belka.dlugosc },
    { id: 'b', polozenie: 'bok', warstwa: 1, liczba: 8, srednica: 10, odX: 0, doX: p.belka.dlugosc },
  ];
};

function policz(p: Projekt) {
  const w = analizuj(p);
  assert(w.ok, w.ok ? '' : w.uwagi[0]?.tresc);

  const jeden = (id: string): Sprawdzenie => {
    const s = w.analiza.sprawdzenia.find((q) => q.id === id);
    assert(s, `Nie ma warunku ${id}.`);

    return s;
  };

  return { w, jeden, krok: (id: string, symbol: string): number => sladObliczen(w, id).find((k) => k.symbol === symbol)?.wynik ?? Number.NaN };
}

const g = (q: number, dlugosc: number): Obciazenie[] => [liniowe('g', 'G', q, 0, dlugosc)];

const jestTarcza = (p: Projekt): boolean => tarczeBelki(zbudujModel(p)).length > 0;

const zWystajacym = (o: Obciazenie[]): Projekt => belkaNaPodporach([0, 6], 6.3, [...g(10, 6.3), ...o]);

describe('kiedy belka jest tarczą, 5.3.1(3)', () => {
  it('przęsło krótsze niż trzy wysokości, a przy wsporniku podwójny wysięg', () => {
    expect([1.49, 1.51].map((l) => jestTarcza(swobodna(l, g(10, l))))).toEqual([true, false]);
    expect([0.74, 0.76].map((l) => jestTarcza(wspornik(l, g(10, l))))).toEqual([true, false]);
  });

  it.each([['zwykły przegub blisko podpory nie robi krótkiej części, bo nie kończy przęsła', { obrot: true, pion: false }, false], ['łyżwa blisko podpory robi krótką część, bo kończy przęsło', { obrot: false, pion: true }, true]] as const)('%s', (_, zwalnia, jest) => {
    const p = belkaNaPodporach([0, 6, 12], 12, g(10, 12), (q) => {
      q.belka.podpory = q.belka.podpory.map((podpora, i) => (i === 0 ? utwierdzona(podpora) : podpora));
      q.belka.przeguby = [{ id: 'P', x: q.przekroj.h / 1000, zwalnia: { ...zwalnia, wzdluz: false } }];
    });

    expect(jestTarcza(p)).toBe(jest);
  });

  it('koniec, który tylko wystaje za podporę, nie jest krótkim wspornikiem, dopóki nic na nim nie stoi', () => {
    expect(jestTarcza(zWystajacym([]))).toBe(false);
    expect(jestTarcza(zWystajacym([sila('P', 'G', 6.3, 50)]))).toBe(true);
  });
});

describe('belka krótsza niż trzy wysokości, jedno przęsło pod obciążeniem równym', () => {
  const { jeden, krok } = policz(swobodna(L, g(G, L), wysoka));
  const [M, V] = [(1.35 * G * L ** 2) / 8, (1.35 * G * L) / 2];
  const z = 0.3 * H * (3 - H / (1000 * L));

  it('ściąg, 6.5.3(1): tylko pręty dolne, na ramieniu tarczy', () => {
    expect(jeden('zginanie').wartosc).toBeCloseTo(M, 6);
    expect(jeden('zginanie').granica).toBeCloseTo((AS * FYD * z) / 1e6, 6);
  });

  it('krzyżulec, 6.5.2(2) (6.56), nachylony do wypadkowej w L/4, rys. 6.23, a szeroki jak w rys. 6.27', () => {
    const cot = (1000 * L) / 4 / z;
    expect(krok('krzyzulecTarczy', String.raw`\cot\theta`)).toBeCloseTo(cot, 9);
    expect(jeden('krzyzulecTarczy').wartosc).toBeCloseTo((1000 * V * (1 + cot ** 2)) / (A_PODPORY * B), 6);
    expect(jeden('krzyzulecTarczy').granica).toBeCloseTo(0.6 * NI_PRIM * FCD, 9);
  });

  it('węzeł nad podporą, 6.5.4(4) (6.61), ma ten sam krzyżulec, ale większą wytrzymałość', () => {
    expect(jeden('docisk').wartosc).toBeCloseTo(jeden('krzyzulecTarczy').wartosc, 9);
    expect(jeden('docisk').granica).toBeCloseTo(0.85 * NI_PRIM * FCD, 9);
  });

  it('nad podporą kotwi się cały ściąg, 9.7(3), czyli tyle, ile wynika z równowagi węzła: V·cot θ', () => {
    expect(krok('zakotwienieNaPodporze', 'F_{Ed}')).toBeCloseTo((1000 * M) / z, 6);
    expect(krok('zakotwienieNaPodporze', 'F_{Ed}')).toBeCloseTo((V * 1000 * L) / 4 / z, 6);
  });

  it('siatka przy każdej powierzchni, 9.7(1) i 9.7(2): 0,1% przekroju, co najmniej 150 mm²/m i co najwyżej co 300 mm', () => {
    for (const id of ['siatkaPionowa', 'siatkaPozioma']) {
      expect(krok(id, 'A_{s,dbmin}')).toBeCloseTo(300, 9);
      expect(krok(id, 's_{max}')).toBe(300);
    }

    expect(policz(swobodna(1.4, g(10, 1.4), (p) => { p.przekroj = { ksztalt: 'prostokat', b: 120, h: 500 }; })).krok('siatkaPionowa', 'A_{s,dbmin}')).toBe(150);
  });

  it('naprężenie do rys, 7.3.4, jest ze ściągu, a nie z płaskiego przekroju', () => {
    const { krok: mocniej } = policz(swobodna(L, g(900, L), wysoka));
    expect(mocniej('sgu-rysa', String.raw`\sigma_s`)).toBeCloseTo((1e6 * 900 * L ** 2) / 8 / (z * AS), 0);
  });

  it('pod siłą w środku strzemiona podwieszają jej część, więc krzyżulec stoi bardziej stromo niż wprost od siły, 6.5.2(3) i 6.2.3(3) (6.8)', () => {
    const P = 450;
    const { krok: pod } = policz(swobodna(L, [sila('P', 'G', L / 2, P)], wysoka));
    const strzemion = ((2 * Math.PI * 8 ** 2) / 4 / 150) * FYD;
    expect(pod('krzyzulecTarczy', String.raw`\cot\theta_{pas}`)).toBeCloseTo((1000 * L) / 2 / z, 6);
    expect(pod('krzyzulecTarczy', String.raw`\cot\theta`)).toBeCloseTo((1000 * 1.35 * P) / 2 / (strzemion * z), 6);
    expect((1000 * 1.35 * P) / 2 / (strzemion * z)).toBeLessThan((1000 * L) / 2 / z);
    const { krok: slabo } = policz(swobodna(L, [sila('P', 'G', L / 2, 100)], wysoka));
    expect(slabo('krzyzulecTarczy', String.raw`\cot\theta`)).toBe(1);
  });

  it('nad podporą pośrednią węzeł ma wysokość ściskanego pasa, 6.5.4(4) i rys. 6.26', () => {
    const { w, krok: nad } = policz(belkaNaPodporach([0, 2, 4], 4, g(200, 4), wysoka));
    const nadPodpora = -Math.min(...w.analiza.sgn.Mmin);
    const zGora = 0.5 * H * (1.9 - H / 2000);
    expect(nad('krzyzulecTarczy', 'u')).toBeCloseTo((1e6 * nadPodpora) / zGora / (B * NI_PRIM * FCD), 6);
  });

  it('bez szerokości podpory mówi, ile ma mieć', () => {
    const { jeden: bezPodpor } = policz(swobodna(L, g(G, L), (p) => {
      wysoka(p);

      for (const podpora of p.belka.podpory) podpora.szerokosc = 0;
    }));

    expect(bezPodpor('krzyzulecTarczy').status).toBe('przekroczone');
    expect(bezPodpor('krzyzulecTarczy').opis).toMatch(/ma szerokość 0\. Wpisz co najmniej \d+ mm\./);
  });
});

const uwagi = (p: Projekt): string => policz(p).w.analiza.uwagi.map((u) => u.tresc).join(' ');

it('moment nad środkową podporą krótkich przęseł, 6.5.3(1), prowadzi do obciążeń, a opis nie myli prętów bocznych', () => {
  const { w } = policz(belkaNaPodporach([0, 2.4, 4.8], 4.8, g(G, 4.8), wysoka));
  const [MEd, ...reszta] = sladObliczen(w, 'zginanie');
  assert(MEd);
  const { urwana, dane } = droga(Liczba.zKroku(MEd));
  expect(urwana).toEqual([]);
  expect(dane.map((d) => d.sciezka[0])).toContain('obciazenia');
  expect(reszta.find((k) => k.symbol === 'A_{s1}')?.opis).toBe('Pręty ściągu, czyli górne. Bocznych się tu nie liczy, bo leżą bliżej środka wysokości i tworzą siatkę.');
});

describe('to samo ramię tarczy wszędzie, gdzie liczy się zginanie', () => {
  const z = 0.3 * H * (3 - H / (1000 * L));
  const M = (1.35 * G * L ** 2) / 8;

  it('tabela wymiarowania proponuje pręty na siłę ze ściągu, 6.5.3(1)', () => {
    const { w } = policz(swobodna(L, g(G, L), wysoka));
    expect(wymiarujZginanie(w.model, w.analiza, 'dol')?.As1).toBeCloseTo((1e6 * M) / (z * FYD), 6);
  });

  it('mała siła wzdłuż belki prawie niczego nie zmienia, choć przekrój sprawdza się wtedy inną drogą', () => {
    const wzdluz: Obciazenie = { id: 'N', nazwa: 'N', dzialanie: 'G', rodzaj: 'sila', x: L, P: 1, mimosrod: 0, kat: 90 };
    const zSila = policz(swobodna(L, [...g(G, L), wzdluz], wysoka));
    const bez = policz(swobodna(L, g(G, L), wysoka));
    expect(zSila.w.model.przestrzen).not.toBeNull();
    expect(zSila.krok('zginanie', 'k_t')).toBeGreaterThan(1);
    expect(Math.abs(zSila.jeden('zginanie').wytezenie / bez.jeden('zginanie').wytezenie - 1)).toBeLessThan(0.02);
  });

  it('w pożarze ściąg też ma krótsze ramię, więc nośność jest mniejsza tyle samo razy', () => {
    const { krok } = policz({ ...swobodna(L, g(G, L), wysoka), pozar: { ...POZAR_PO_WLACZENIU, wymagana: 120 } });
    expect(krok('pozar-zginanie', 'M_{Rd,fi}') / krok('pozar-zginanie', 'M_{Rd,fi,t}')).toBeCloseTo(krok('pozar-zginanie', 'k_t'), 9);
  });
});

describe('co mówią uwagi', () => {
  it('siła na krótkiej belce: na jakiej długości ma naciskać, 6.5.4(4) (6.60)', () => {
    const P = 800;
    const dlugosc = Math.ceil((1000 * 1.35 * P) / (B * NI_PRIM * FCD) / 10) * 10;
    expect(uwagi(swobodna(L, [sila('P', 'G', L / 2, P)], wysoka))).toContain(`na długości co najmniej ${dlugosc} mm`);
  });

  it('podpory z dawnego pliku, które na siebie nachodzą: które to i co z nimi zrobić', () => {
    const tresc = uwagi(belkaNaPodporach([0, 0.2, 5], 5, g(10, 5)));
    expect(tresc).toMatch(/Podpory \S+ i \S+ stoją co 0,20 m, a mają szerokość 250 i 250 mm, więc nachodzą na siebie\. Rozsuń je albo zostaw jedną szerszą\./u);
    expect(uwagi(belkaNaPodporach([0, 5], 5, g(10, 5)))).not.toContain('nachodzą');
  });
});

it('ściąg jak w przykładzie 6.8 z Eurocode 2 Worked Examples, z dokładnością do 10%: 526 kN przy L = 5 m, h = 3 m i 300 kN/m', () => {
  const przyklad = swobodna(5, g(300 / 1.35, 5), (p) => {
    wysoka(p);
    p.przekroj = { ksztalt: 'prostokat', b: 250, h: 3000 };
  });

  const zEcp = (1000 * 810 * 1.3) / 2000;
  const { krok } = policz(przyklad);
  const zNadwyzka = (810 * 1.3) / ((300 * 5 ** 2) / 8);
  expect(zEcp).toBeCloseTo(526.5, 1);
  expect(Math.abs((krok('zakotwienieNaPodporze', 'F_{Ed}') * zNadwyzka) / zEcp - 1)).toBeLessThan(0.1);
});

const losowa = (ziarno: number): Projekt => {
  const r = losowe(ziarno);
  const h = 50 * Math.round(r.miedzy(6, 40));
  const przesla = Array.from({ length: r.z([1, 2, 3]) }, (_, i) => (i === 0 ? (r.miedzy(0.6, 2.9) * h) / 1000 : r.miedzy(0.8, 6)));
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((s, l) => s + l, 0))];
  const dlugosc = osie.at(-1) ?? 0;

  return belkaNaPodporach(osie, dlugosc, [liniowe('g', 'G', r.miedzy(5, 300), 0, dlugosc), ...(r.z([true, false]) ? [sila('P', 'A', (r.miedzy(0.2, 0.8) * (przesla[0] ?? 1)), r.miedzy(10, 800))] : [])], (p) => {
    wysoka(p);
    p.przekroj = { ksztalt: 'prostokat', b: 50 * Math.round(r.miedzy(4, 10)), h };

    for (const podpora of p.belka.podpory) podpora.szerokosc = 150;
  });
};

describe('własności belek o dowolnie krótkich przęsłach', () => {
  it('każdy warunek ma liczbę i żaden nie odmawia', () => {
    for (let ziarno = 1; ziarno <= 120; ziarno++) {
      const { w, jeden } = policz(losowa(ziarno));

      for (const s of w.analiza.sprawdzenia) expect(s.id === 'odrywanie' ? !Number.isNaN(s.wytezenie) : Number.isFinite(s.wytezenie), `belka ${ziarno}, ${s.id}: ${s.wytezenie}`).toBe(true);

      for (const id of ['krzyzulecTarczy', 'siatkaPionowa', 'siatkaPozioma']) expect(jeden(id).wytezenie, `belka ${ziarno}, ${id}`).toBeGreaterThan(0);
    }
  });

  it('próba do zniszczenia kończy się liczbą, a prawdziwa belka unosi więcej niż pozwala norma', () => {
    for (let ziarno = 1; ziarno <= 25; ziarno++) {
      const p = losowa(ziarno);
      const w = proba(p, { materialy: 'srednie' });
      assert(w.ok, `belka ${ziarno}: ${w.ok ? '' : w.powod}`);
      const { w: norma } = policz(p);
      const decyduje = Math.max(...norma.analiza.sprawdzenia.filter((s) => ['zginanie', 'krzyzulecTarczy'].includes(s.id)).map((s) => s.wytezenie));
      expect(w.proba.mnoznikGraniczny * decyduje, `belka ${ziarno}`).toBeGreaterThan(1);
    }
  });
});

describe('ściana zbadana przez Leonhardta i Walthera (1966), 1440 × 1600 × 100 mm, obciążona górą', () => {
  const ZMIERZONE = 1172;

  const zbadana = zbudujModel(swobodna(1.44, [liniowe('g', 'G', ZMIERZONE / 1.28, 0.08, 1.36)], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 100, h: 1600 };
    p.materialy.beton = 'C25/30';
    p.zbrojenie.otulina = 15;
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 1.44, srednica: 6, ramiona: 2, rozstaw: 260 }];
    p.zbrojenie.prety = [
      { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 8, odX: 0, doX: 1.44 }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 6, odX: 0, doX: 1.44 },
      { id: 'b', polozenie: 'bok', warstwa: 1, liczba: 10, srednica: 6, odX: 0, doX: 1.44 },
    ];

    for (const podpora of p.belka.podpory) podpora.szerokosc = 160;
  }));

  it('model do projektowania daje 372 kN, tak jak w ACI SP-208, bo ma ramię 0,6·L', () => {
    expect((2 * 86.1 * ramieTarczy({ h: 1600, L: 1440, uklad: 'jedno' })) / 400).toBeCloseTo(372, 0);
  });

  it('próba do zniszczenia na zmierzonych wytrzymałościach jest po bezpiecznej stronie, najwyżej o 20%: beton nad podporą był w badaniu dodatkowo spięty', () => {
    const beton = { ...zbadana.beton, fck: 22.2, fcm: 30.2 };
    const POLE_5_DO_6 = (5 / 6) ** 2;

    const w = nosnoscProby({
      ...zbadana, beton, beton28: beton, stal: { ...zbadana.stal, fyk: 428 },
      sekcje: zbadana.sekcje.map((s) => ({ ...s, prety: s.prety.map((pret) => (pret.As < 30 ? { ...pret, As: pret.As * POLE_5_DO_6 } : pret)) })),
    }, { materialy: 'srednie' });

    assert(w.ok);
    expect(w.mnoznik).toBeGreaterThan(0.8);
    expect(w.mnoznik).toBeLessThan(1);
  });
});

it('w próbie krótkiej belki beton nad podporą nie uniesie więcej niż jego średnia wytrzymałość, a zdanie wskazuje tę podporę', () => {
  const p = belkaNaPodporach([0, 2, 4], 4, g(200, 4), wysoka);
  const w = proba(p, { materialy: 'srednie' });
  assert(w.ok);
  const ostatnie = w.proba.zdarzenia.at(-1);
  const reakcja = policz(p).w.analiza.reakcje.charakterystyczna[1];
  assert(ostatnie && reakcja);
  expect(ostatnie).toMatchObject({ rodzaj: 'zmiazdzenie', x: 2 });
  expect(ostatnie.opis).toContain('Beton nad podporą');
  expect((1000 * reakcja.R * w.proba.mnoznikGraniczny) / (A_PODPORY * B * 38)).toBeGreaterThan(0.9);
  expect((1000 * reakcja.R * w.proba.mnoznikGraniczny) / (A_PODPORY * B * 38)).toBeLessThan(1.1);
});

it('wyższa ściana przestaje pomagać, gdy przerosła swoją rozpiętość', () => {
  const [niska, wyzsza] = [1200, 3600].map((h) => {
    const w = proba(swobodna(1, g(200, 1), (p) => {
      wysoka(p);
      p.przekroj = { ksztalt: 'prostokat', b: B, h };
      p.zbrojenie.prety = p.zbrojenie.prety.filter((q) => q.polozenie !== 'bok');
    }), { materialy: 'srednie' });

    assert(w.ok);

    return w.proba.mnoznikGraniczny;
  });

  assert(niska && wyzsza);
  expect(wyzsza / niska).toBeLessThan(1.15);
});

it('ramię tarczy nigdzie nie jest dłuższe niż 0,8 wysokości, więc na granicy trzech wysokości przechodzi w ramię belki', () => {
  for (let i = 0; i <= 29; i++) expect(ramieTarczy({ h: 1000, L: 100 + 100 * i, uklad: 'jedno' })).toBeLessThanOrEqual(800);
});
