/** Ile jeszcze uniesie belka. Wartości odniesienia: wzory zamknięte, prawdziwa ekspertyza i wstawienie wyniku z powrotem do `analizuj`. */
import { describe, expect, it } from 'vitest';
import {
  ileUniesie, ileUniesieIstniejaca, type OdpowiedzObciazenia, type Pochodzenie, type Pytanie, type Uniesie,
} from '../src/dopuszczalne.ts';
import { nowyProjekt, POZAR_PO_WLACZENIU, projektStartowy, PRZEKROJE_DOMYSLNE, type BetonZBadan, type Projekt } from '../src/index.ts';
import { wytezenie, zObciazeniem } from './dopuszczalne-pomoc.ts';
import { belkaNaPodporach, liniowe, policz, swobodna } from './pomoc.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

const FCD = 30 / 1.4;
const FYD = 500 / 1.15;

const naBelce = (warunki: Pytanie['warunki'] = 'nosnosc', pochodzenie: Pochodzenie = { rodzaj: 'uzytkowe' }): Pytanie =>
  ({ obciazenie: { rodzaj: 'liniowe' }, pochodzenie, warunki });

function uniesie(o: OdpowiedzObciazenia): Uniesie {
  if (o.rodzaj !== 'uniesie') throw new Error(`${o.rodzaj}: ${o.zdanie}`);
  return o;
}

describe('ścianki', () => {
  const belka = (przyrostGraniczny?: number) => swobodna(8, [liniowe('g', 'G', 10, 0, 8)], (p) => {
    p.zbrojenie.strzemiona[0]!.rozstaw = 100;
    if (przyrostGraniczny !== undefined) p.belka.przyrostGraniczny = przyrostGraniczny;
  });
  const pytanie = naBelce('nosnoscIUzytkowalnosc');

  it('podane ograniczają obciążenie, a przyjęte są tylko zastrzeżeniem', () => {
    const podane = uniesie(ileUniesie(belka(500), pytanie));
    expect(podane.decyduje.sprawdzenie.id).toBe('sgu-przyrost-1');
    const przyjete = uniesie(ileUniesie(belka(), pytanie));
    expect(przyjete.wartosc).toBeGreaterThan(podane.wartosc);
    expect(przyjete.decyduje.sprawdzenie.id).not.toBe('sgu-przyrost-1');
    expect(przyjete.zastrzezenia.find((s) => s.id === 'sgu-przyrost-1')?.opis).toMatch(/^Jeśli staną/);
    expect(policz(zObciazeniem(belka(), przyjete.obciazenie)).analiza.sprawdzenia.filter((s) => s.grupa !== 'konstrukcja' && s.status === 'przekroczone')).toEqual([]);
  });
});

describe('belka swobodnie podparta, wzór zamknięty', () => {
  // Same pręty dolne 4 fi 20 w 300 × 500: d = 500 − 25 − 8 − 10 = 457 mm, wykres paraboliczno-prostokątny.
  const As = 400 * Math.PI;
  const x = (As * FYD) / ((17 / 21) * 300 * FCD);
  const MRd = (As * FYD * (457 - (99 / 238) * x)) / 1e6;
  const belka = () => swobodna(6, [liniowe('g', 'G', 15, 0, 6)], (p) => {
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.zbrojenie.strzemiona[0]!.rozstaw = 100;
    p.parametry.kombinacja = '6.10';
  });

  it('obciążenie użytkowe z q·L²/8, z podaniem prętów, które decydują', () => {
    const q = ((8 * MRd) / 36 - 1.35 * 15) / 1.5;
    const o = uniesie(ileUniesie(belka(), naBelce()));
    expect(o.wartosc / q).toBeCloseTo(1, 3);
    expect(o).toMatchObject({ jednostka: 'kN/m', skok: false, decyduje: { sprawdzenie: { id: 'zginanie', x: 3 }, element: { rodzaj: 'prety', strona: 'dol', id: ['d'] } } });
    expect(o.kilogramy).toBeCloseTo((o.wartosc * 1000) / 9.81, 6);
    expect(o.zdanie).toContain('pręty dolne 4 fi 20');
    expect(o.zastrzezenia.map((s) => s.id)).toContain('pretyNadPodpora');
  });

  it('obciążenie stałe ma γ = 1,35, a sprzęt na stałe 1,5', () => {
    const wolne = (8 * MRd) / 36 - 1.35 * 15;
    const ile = (pochodzenie: Pochodzenie) => uniesie(ileUniesie(belka(), naBelce('nosnosc', pochodzenie))).wartosc;
    expect(ile({ rodzaj: 'stale' }) / (wolne / 1.35)).toBeCloseTo(1, 3);
    expect(ile({ rodzaj: 'sprzet' }) / (wolne / 1.5)).toBeCloseTo(1, 3);
  });

  it('siła skupiona z P·a·b/L', () => {
    // Moment od g w x = 2 m to 1,35·15·2·4/2, a od siły 1,5·P·2·4/6. W tym miejscu suma jest największa: siła poprzeczna zmienia tam znak.
    const P = (MRd - (1.35 * 15 * 2 * 4) / 2) / ((1.5 * 2 * 4) / 6);
    const o = uniesie(ileUniesie(belka(), { ...naBelce(), obciazenie: { rodzaj: 'sila', x: 2 } }));
    expect(o).toMatchObject({ jednostka: 'kN', decyduje: { sprawdzenie: { id: 'zginanie' } } });
    // Przesunięcie wykresu o a_l nie podnosi jego wierzchołka.
    expect(o.wartosc / P).toBeCloseTo(1, 3);
  });

  it('kN/m² ze stropu to kN/m podzielone przez szerokość zbierania', () => {
    const o = uniesie(ileUniesie(belka(), { ...naBelce(), obciazenie: { rodzaj: 'powierzchniowe', szerokosc: 4 } }));
    expect(o.jednostka).toBe('kN/m²');
    expect(o.wartosc * 4).toBeCloseTo(uniesie(ileUniesie(belka(), naBelce())).wartosc, 6);
    expect(o.zdanie).toContain('kg/m²');
  });

  it('po naprawieniu pierwszego warunku ogranicza drugi, i to przy podanej wartości', () => {
    const o = uniesie(ileUniesie(belka(), naBelce()));
    const { wartosc, przyczyna } = o.nastepne!;
    expect(wartosc).toBeGreaterThan(o.wartosc);
    const s = policz(zObciazeniem(belka(), o.obciazenie, wartosc / o.wartosc)).jedno(przyczyna.sprawdzenie.id);
    expect(s.wytezenie).toBeGreaterThan(0.99);
    expect(s.wytezenie).toBeLessThanOrEqual(1);
  });
});

describe('co odpowiada, gdy liczby nie ma', () => {
  it('belka przeciążona już dziś: mówi, ile nośności brakuje', () => {
    const p = swobodna(6, [liniowe('g', 'G', 60, 0, 6)]);
    const o = ileUniesie(p, naBelce());
    const s = policz(p).jedno('zginanie');
    expect(o).toMatchObject({ rodzaj: 'nieUniesieObecnego', decyduje: { sprawdzenie: { id: 'zginanie' } }, brakuje: { jednostka: 'kNm' } });
    expect(o.rodzaj === 'nieUniesieObecnego' && o.brakuje.wartosc).toBeCloseTo(s.wartosc - s.granica, 6);
    expect(s.wartosc).toBeCloseTo((1.35 * 60 * 36) / 8, 3);
    expect(o.zdanie).toContain('nie uniesie nawet tego');
  });

  it('siła nad podporą o nieznanej szerokości niczego nie zmienia', () => {
    const p = swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (q) => { for (const s of q.belka.podpory) s.szerokosc = 0; });
    expect(ileUniesie(p, { ...naBelce(), obciazenie: { rodzaj: 'sila', x: 0 } }).rodzaj).toBe('bezGranicy');
    expect(ileUniesie(p, { ...naBelce(), obciazenie: { rodzaj: 'sila', x: 1 } }).rodzaj).toBe('uniesie');
  });

  it('mechanizm i tarcza dostają powód, a nie liczbę', () => {
    const mechanizm = swobodna(6, [], (p) => { p.belka.podpory.pop(); });
    expect(ileUniesie(mechanizm, naBelce())).toMatchObject({ rodzaj: 'nieDaSiePoliczyc', sprawdzenie: null });
    const tarcza = swobodna(1.4, []);
    expect(ileUniesie(tarcza, naBelce())).toMatchObject({ rodzaj: 'nieDaSiePoliczyc', sprawdzenie: { id: 'granicaBelki' } });
  });

  it('zbyt duże ugięcie to nie to samo co zawalenie', () => {
    const p = swobodna(8, [liniowe('g', 'G', 20, 0, 8)]);
    expect(ileUniesie(p, naBelce()).rodzaj).toBe('uniesie');
    const o = ileUniesie(p, naBelce('nosnoscIUzytkowalnosc'));
    expect(o).toMatchObject({ rodzaj: 'nieUniesieObecnego', decyduje: { sprawdzenie: { grupa: 'uzytkowalnosc' } } });
    expect(o.zdanie).toContain('się nie zniszczy');
  });
});

describe('ekspertyza stołówki UMCS, podciąg 30/50, rozpiętość 5,40 m', () => {
  // https://phavi.umcs.pl/at/attachments/2018/0419/102657-zalacznik-nr-5-obliczenia-dopuszczalnych-obciazen-elementow-stolowka.pdf, s. 5-8.
  // Specbud, PN-B-03264:2002: B25, f_cd = 13,33 MPa, 34GS, f_yd = 350 MPa, 10 fi 18, otulina 20 mm, strzemiona czterocięte fi 6 ze St0S.
  // Obciążenia stałe charakterystyczne 39,68 kN/m, obliczeniowe 43,69 kN/m. Użytkowe γ = 1,2 z pasa 6,0 m.
  const belka = (): Projekt => swobodna(5.4, [liniowe('g', 'G', 39.68, 0, 5.4)], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 300, h: 500 };
    p.materialy = { beton: 'C20/25', stalPodluzna: '34GS', stalStrzemion: 'St0S-b', kruszywo: 8, ciezar: 25 };
    p.zbrojenie = {
      otulina: 20, odchylkaOtuliny: 5,
      // Siedem prętów mieści się w warstwie, trzy leżą nad nimi. Daje to d = 453,6 mm, tyle samo co M_Rd z ekspertyzy.
      // Montażowych 2 fi 10 u góry ekspertyza nie liczy w ściskaniu, więc tu ich nie ma.
      prety: [
        { id: 'd1', polozenie: 'dol', warstwa: 1, liczba: 7, srednica: 18, odX: 0, doX: 5.4 },
        { id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 3, srednica: 18, odX: 0, doX: 5.4 },
      ],
      strzemiona: [{ id: 's', odX: 0, doX: 5.4, srednica: 6, ramiona: 4, rozstaw: 170 }],
      polki: null,
    };
    Object.assign(p.parametry, { gammaC: 1.5, gammaS: 410 / 350, kombinacja: '6.10', gammaGsup: 43.69 / 39.68, gammaQ: 1.2 });
  });
  const strop: Pytanie = { obciazenie: { rodzaj: 'powierzchniowe', szerokosc: 6 }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki: 'nosnosc' };
  /** Ekspertyza liczy też 3 pręty odgięte. Program ich nie zna, więc zastępują je gęstsze strzemiona o co najmniej tej samej nośności, 267 kN. */
  const zOdgietymi = () => {
    const p = belka();
    p.zbrojenie.strzemiona[0]!.rozstaw = 60;
    return p;
  };

  it('ze zginania wychodzi 5,55 kN/m², a decyduje dolne 10 fi 18, tak jak we wniosku ekspertyzy', () => {
    // M_Rd = 304,84 kNm z ekspertyzy: (8·304,84/5,4² − 43,69)/1,2/6 = 5,55. Autorzy zaokrąglili w dół do 5,3 przy wytężeniu 98,2%.
    const zEkspertyzy = ((8 * 304.84) / 5.4 ** 2 - 43.69) / 1.2 / 6;
    const o = uniesie(ileUniesie(zOdgietymi(), strop));
    expect(o.decyduje).toMatchObject({ sprawdzenie: { id: 'zginanie' }, element: { rodzaj: 'prety', strona: 'dol', id: ['d1', 'd2'] } });
    expect(Math.abs(o.wartosc - zEkspertyzy)).toBeLessThan(0.15);
  });

  it('przy ich obciążeniu 32,00 kN/m daje to samo wytężenie zginania, 98,2%', () => {
    const s = policz({ ...zOdgietymi(), obciazenia: [...belka().obciazenia, liniowe('q', 'A', 32, 0, 5.4)] }).jedno('zginanie');
    expect(s.wartosc).toBeCloseTo(299.21, 0);
    // Różnica 0,9% to wykres paraboliczno-prostokątny zamiast prostokątnego bloku naprężeń.
    expect(Math.abs(s.wytezenie - 0.982)).toBeLessThan(0.012);
    expect(Math.abs(s.granica - 304.84) / 304.84).toBeLessThan(0.012);
  });

  it('bez prętów odgiętych decydują strzemiona i belka niesie mniej', () => {
    const o = uniesie(ileUniesie(belka(), strop));
    expect(o.decyduje).toMatchObject({ sprawdzenie: { id: 'scinanie' }, element: { rodzaj: 'strzemiona', id: ['s'] } });
    expect(o.wartosc).toBeLessThan(5.3);
  });
});

describe('istniejąca belka', () => {
  const stara = () => swobodna(5, [liniowe('g', 'G', 8, 0, 5)], (p) => {
    p.materialy = { ...p.materialy, beton: 'C16/20', stalPodluzna: '34GS', stalStrzemion: 'St0S-b' };
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: 5 }];
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 5, srednica: 6, ramiona: 2, rozstaw: 300 }];
  });

  it('brak prętów górnych i rzadkie strzemiona nie blokują odpowiedzi, ale trafiają do zastrzeżeń', () => {
    const o = uniesie(ileUniesie(stara(), naBelce()));
    expect(o.wartosc).toBeGreaterThan(0);
    expect(o.zastrzezenia.map((s) => s.id)).toEqual(expect.arrayContaining(['stopienStrzemion', 'pretyNadPodpora', 'pretyWNarozach']));
  });

  it('beton z badań o wytrzymałości klasy daje to samo co klasa', () => {
    const zBadan = (betonZBadan: BetonZBadan) => ({ ...stara(), materialy: { ...stara().materialy, betonZBadan } });
    const zKlasy = uniesie(ileUniesie(stara(), naBelce())).wartosc;
    expect(uniesie(ileUniesie(zBadan({ charakterystyczna: 16 }), naBelce())).wartosc).toBeCloseTo(zKlasy, 6);
    expect(uniesie(ileUniesie(zBadan({ srednia: 24 }), naBelce())).wartosc).toBeCloseTo(zKlasy, 6);
    expect(uniesie(ileUniesie(zBadan({ charakterystyczna: 6 }), naBelce())).wartosc).toBeLessThan(zKlasy);
  });

  it('wariant ostrożny jest gorszy i mówi, co przyjął', () => {
    const o = ileUniesieIstniejaca(stara(), naBelce(), ['beton', 'strzemiona']);
    const [p, q] = [uniesie(o.prawdopodobnie), uniesie(o.ostroznie)];
    expect(q.wartosc).toBeLessThan(p.wartosc);
    expect(q.decyduje.element).toMatchObject({ rodzaj: 'strzemiona', id: [], opis: 'brak strzemion' });
    expect(o.zalozenia).toHaveLength(2);
    expect(o.zdanie).toContain('na pewno tylko');
    // Bez strzemion f_ck = 8 MPa: V_Rd,c = v·b·d, d = 500 − 25 − 8 = 467 mm bez strzemienia, k = 1 + √(200/467).
    const k = 1 + Math.sqrt(200 / 467);
    const VRdc = (Math.max((0.18 / 1.4) * k * Math.cbrt((100 * 4 * Math.PI * 64 * 8) / (300 * 467)), 0.035 * k ** 1.5 * Math.sqrt(8)) * 300 * 467) / 1e3;
    // Miarodajna jest siła w odległości d od lica: 2,5 − 0,125 − 0,467 = 1,908 m od środka.
    const V = policz(zObciazeniem({ ...stara(), zbrojenie: { ...stara().zbrojenie, strzemiona: [] } }, q.obciazenie)).jedno('scinanie').wartosc;
    expect(V / VRdc).toBeCloseTo(1, 2);
  });

  it('nieznane pręty górne odbierają nośność belce ciągłej, a swobodnie podpartej nie', () => {
    const niewiadome = ['pretyGorne'] as const;
    const ciagla = belkaNaPodporach([0, 5, 10], 10, [liniowe('g', 'G', 15, 0, 10)]);
    expect(ileUniesieIstniejaca(ciagla, naBelce(), niewiadome)).toMatchObject({ prawdopodobnie: { rodzaj: 'uniesie' }, ostroznie: { rodzaj: 'nieUniesieObecnego' } });
    expect(ileUniesieIstniejaca(swobodna(5, []), naBelce(), niewiadome).ostroznie.rodzaj).toBe('uniesie');
  });

  it('bez niewiadomych obie odpowiedzi są te same', () => {
    const o = ileUniesieIstniejaca(stara(), naBelce(), []);
    expect(o.ostroznie).toEqual(o.prawdopodobnie);
  });
});

describe('pożar włączony w projekcie', () => {
  const belka = (wymagana: 60 | 120 | null, przekroj: Projekt['przekroj'] = { ksztalt: 'prostokat', b: 300, h: 500 }): Projekt =>
    ({ ...nowyProjekt(), przekroj, pozar: { ...POZAR_PO_WLACZENIU, wymagana } });

  it('wymagana klasa R ogranicza obciążenie, a sam czas bez wymagania nie', () => {
    const bez = uniesie(ileUniesie(nowyProjekt(), naBelce()));
    expect(uniesie(ileUniesie(belka(null), naBelce())).wartosc).toBeCloseTo(bez.wartosc, 9);
    const o = uniesie(ileUniesie(belka(120), naBelce()));
    expect(o.wartosc).toBeLessThan(bez.wartosc);
    expect(o.decyduje.sprawdzenie.id).toMatch(/^pozar-/);
    // Tuż za wynikiem belka przestaje mieć klasę R 120 obiema drogami, tuż przed nim ma ją jeszcze.
    const spelnia = (razy: number) => policz(zObciazeniem(belka(120), o.obciazenie, razy)).analiza.pozar!.spelnia;
    expect([spelnia(1), spelnia(1.01)]).toEqual([true, false]);
  });

  it.each([['dwuteowy'], ['skrzynkowy']] as const)('%s: w pożarze niesie najwyżej tyle, co na zimno', (ksztalt) => {
    const przekroj = PRZEKROJE_DOMYSLNE[ksztalt];
    const zimna = uniesie(ileUniesie({ ...nowyProjekt(), przekroj }, naBelce()));
    const p = belka(120, przekroj);
    const o = uniesie(ileUniesie(p, naBelce()));
    expect(o.wartosc).toBeLessThanOrEqual(zimna.wartosc);
    expect(wytezenie(zObciazeniem(p, o.obciazenie), 'nosnosc')).toBeLessThanOrEqual(1);
    expect(wytezenie(zObciazeniem(p, o.obciazenie, 1.01), 'nosnosc')).toBeGreaterThan(1);
  });
});

describe('zakotwienie, którego program nie widzi', () => {
  // Pręt prosty przestaje się mieścić nad podporą 200 mm, więc sprawdzenie zakłada, że jest zagięty. W istniejącej belce trzeba to potwierdzić.
  const belka = (zakotwienie?: number) => swobodna(3, [liniowe('g', 'G', 15, 0, 3)], (p) => {
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 20, odX: 0, doX: 3 }, p.zbrojenie.prety[1]!];
    p.zbrojenie.strzemiona[0]!.rozstaw = 75;
    for (const s of p.belka.podpory) Object.assign(s, { szerokosc: 200, zakotwienie });
  });

  it('gdy wynik wymaga zagiętych prętów, mówi o tym w zastrzeżeniach', () => {
    const o = uniesie(ileUniesie(belka(), naBelce()));
    expect(o.zastrzezenia.find((s) => s.id === 'zakotwienieNaPodporze')?.opis).toContain('Zagnij');
  });

  it('gdy wiadomo, że pręty są proste, ogranicza je zakotwienie', () => {
    const o = uniesie(ileUniesie(belka(215), naBelce()));
    expect(o.decyduje).toMatchObject({ sprawdzenie: { id: 'zakotwienieNaPodporze' }, element: { rodzaj: 'prety', strona: 'dol', id: ['d'] } });
    expect(o.wartosc).toBeLessThan(uniesie(ileUniesie(belka(), naBelce())).wartosc);
  });
});

describe('skok wytężenia', () => {
  it('siła przy podporze: gdy pręty przestają być zakotwione, redukcja znika i wytężenie skacze', () => {
    const p = swobodna(6, [liniowe('g', 'G', 5, 0, 6)], (q) => {
      q.zbrojenie.strzemiona[0]!.rozstaw = 250;
    });
    const o = uniesie(ileUniesie(p, { ...naBelce(), obciazenie: { rodzaj: 'sila', x: 0.4 } }));
    expect(o.skok).toBe(true);
    expect(o.zdanie).toContain('tuż za tą wartością nagle przekroczy się ścinanie');
    expect(wytezenie(zObciazeniem(p, o.obciazenie), 'nosnosc')).toBeLessThan(0.999);
    expect(wytezenie(zObciazeniem(p, o.obciazenie, 1.001), 'nosnosc')).toBeGreaterThan(1);
  });
});

describe('szybkość', () => {
  mierz.each([['nosnosc'], ['nosnoscIUzytkowalnosc']] as const)('%s: do 60 ms dla belki startowej', { retry: 2 }, (warunki) => {
    for (const p of [nowyProjekt(), projektStartowy()]) {
      for (let i = 0; i < 5; i++) ileUniesie(p, naBelce(warunki));
      const czasy = Array.from({ length: 7 }, () => {
        const t = performance.now();
        ileUniesie(p, naBelce(warunki));
        return performance.now() - t;
      });
      expect(Math.min(...czasy)).toBeLessThan(limitCzasu(60));
    }
  });
});
