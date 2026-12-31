/** Płyta jednokierunkowa: zadania z zajęć, pręty w rozstawie i każdy warunek z 9.3 z obu stron granicy. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, analizujPlyte, KLASY_EKSPOZYCJI, modelPlyty, nowaPlyta, nowyProjekt, PARAMETRY_PL, poleNaMetr, potrzebnePole, projektPlyty, sladPlyty, wymiarujPlyte, zapasBelki, zPlyta,
  type Plyta, type Sprawdzenie, type WynikPlyty,
} from '../src/index.ts';
import { liniowe, przegubowe, sila } from './pomoc.ts';

type Policzona = Extract<WynikPlyty, { ok: true }>;
const policz = (p: Plyta): Policzona & { jedno: (id: string) => Sprawdzenie } => {
  const w = analizujPlyte(p);
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  return { ...w, jedno: (id) => w.analiza.sprawdzenia.find((s) => s.id === id)! };
};
const prety = (polozenie: 'dol' | 'gora', srednica: number, rozstaw: number, odX: number, doX: number, id: string = polozenie) => ({ id, polozenie, srednica, rozstaw, odX, doX });

function plyta(przesla: number[], zmien: Partial<Plyta> = {}): Plyta {
  const osie = przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
  const L = osie.at(-1)!;
  const n = nowaPlyta();
  return {
    ...n, grubosc: 100, belka: { dlugosc: L, podpory: przegubowe(osie) }, zbrojenie: { ...n.zbrojenie, prety: [prety('dol', 8, 190, 0, L), prety('gora', 8, 190, 0, L)] },
    obciazenia: [liniowe('g', 'G', 1.5, 0, L), liniowe('q', 'B', 3, 0, L)] as Plyta['obciazenia'], ...zmien,
  };
}

/** Zadania 3 i 4 z research/22c, rozdział 9: strop hali z Wrocławia. Ciężar w podanym obciążeniu, 1,15·g + 1,5·q. */
const wroclaw = plyta([2.225, 2.1, 2.1, 2.1, 2.1, 1.955], {
  ciezarWlasny: false, materialy: { ...nowaPlyta().materialy, beton: 'C25/30' }, zbrojenie: { ...plyta([12.58]).zbrojenie, otulina: 24 },
  obciazenia: [liniowe('g', 'G', 3.34, 0, 12.58), liniowe('q', 'E', 6, 0, 12.58)] as Plyta['obciazenia'],
  parametry: { ...nowaPlyta().parametry, kombinacja: '6.10', gammaGsup: 1.15, gammaS: 500 / 420 },
});

describe('płyta z zajęć', () => {
  it('ma momenty z zadania 3', () => {
    const w = policz(wroclaw);
    const wiersze = wymiarujPlyte(w);
    const M = (nazwa: string) => wiersze.find((w) => w.nazwa === nazwa)!.MEd;
    for (const [i, zrodlo] of [5.87, 3.69, 4.13, 4.01, 3.75, 4.6].entries()) expect(Math.abs(M(`Przęsło ${i + 1}`) - zrodlo)).toBeLessThan(0.01);
    expect(w.analiza.sgn.nadPodporami!.podpory[0]!.wOsi).toBeCloseTo(7.04, 2);
  });

  it.each([[5.92, 0.066, 2.02], [7.07, 0.0793, 2.43]])('na moment %d kNm potrzebuje zbrojenia z zadania 4', (M, xi, As) => {
    const [fcd, d] = [17.9, 72];
    expect(1 - Math.sqrt(1 - (2 * M * 1e6) / (fcd * 1000 * d * d))).toBeCloseTo(xi, 4);
    expect(potrzebnePole(fcd, 420, d, M)! / 100).toBeCloseTo(As, 2);
  });

  it('spełnia wszystkie warunki z prętami ⌀8 co 190, tak jak w źródle', () => {
    const w = policz(wroclaw);
    expect(w.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id)).toEqual([]);
    expect(w.model.sekcje[0]!.prety[0]!.y).toBe(28);
  });
});

describe('pręty w rozstawie', () => {
  it('mają na metrze dokładnie 1000/s sztuk, prawdziwą średnicę i odstęp', () => {
    const { sekcje } = modelPlyty(plyta([4], { zbrojenie: { ...nowaPlyta().zbrojenie, prety: [prety('dol', 8, 190, 0, 4)] } }));
    const [pierwszy, drugi] = sekcje[0]!.prety;
    expect(sekcje[0]!.prety.reduce((s, p) => s + p.As, 0)).toBeCloseTo((Math.PI * 16 * 1000) / 190, 9);
    expect(drugi!.z - pierwszy!.z).toBeCloseTo(190, 9);
    expect(pierwszy!.srednica).toBe(8);
  });

  it('przy pięciu prętach w metrze dają te same nośności co belka z pięcioma prętami', () => {
    const p = plyta([4, 4], { zbrojenie: { ...nowaPlyta().zbrojenie, prety: [prety('dol', 10, 200, 0, 8), prety('gora', 10, 200, 0, 8)] } });
    const [a, b] = [policz(p), analizuj(projektPlyty(p))];
    if (!b.ok) throw new Error();
    for (const k of ['MRdDol', 'MRdGora', 'VRdc'] as const) expect(Math.max(...a.analiza.nosnosci[k])).toBeCloseTo(Math.max(...b.analiza.nosnosci[k]), 6);
  });

  it('dwóch grup na tym samym odcinku mijają się', () => {
    const p = plyta([4, 4]);
    p.zbrojenie.prety = [prety('dol', 8, 200, 0, 8), prety('gora', 8, 200, 0, 8), prety('gora', 8, 200, 3, 5, 'dodatkowe')];
    const w = policz(p);
    expect(w.jedno('odstepPretow').status).toBe('spelnione');
    const nadPodpora = w.model.sekcje.find((s) => s.odX <= 4 && s.doX > 4)!;
    expect(nadPodpora.prety.filter((q) => q.indeksGrupy > 0).reduce((s, q) => s + q.As, 0)).toBeCloseTo(2 * poleNaMetr({ srednica: 8, rozstaw: 200 }), 9);
  });

  it('nie gubią szczytu momentu w płycie przez kilkanaście żeber', () => {
    const w = policz(plyta(Array.from({ length: 17 }, () => 2.1)));
    const M = wymiarujPlyte(w).find((r) => r.nazwa === 'Przęsło 1')!.MEd;
    // Bardzo długa belka: moment nad drugą podporą to (3 − √3)/12·q·l² od pełnego obciążenia, a połowa tego od co drugiego przęsła.
    const k = (3 - Math.sqrt(3)) / 12;
    const [g, q] = [0.85 * 1.35 * (1.5 + 2.5), 1.5 * 3];
    const R = (0.5 - k) * g + (0.5 - k / 2) * q;
    expect(M / ((R ** 2 / (2 * (g + q))) * 2.1 ** 2)).toBeCloseTo(1, 3);
  });
});

describe('warunki z 9.3', () => {
  const L = 6;
  const zPretami = (dol: [number, number], gora: [number, number], rozdzielcze = { srednica: 8, rozstaw: 200 }, grubosc = 150) =>
    policz(plyta([3, 3], { grubosc, zbrojenie: { ...nowaPlyta().zbrojenie, prety: [prety('dol', ...dol, 0, L), prety('gora', ...gora, 0, L)], rozdzielcze } }));

  it('9.3.1.1(3): w miejscu największego momentu najwyżej 2h i 250 mm', () => {
    expect(zPretami([10, 250], [10, 250]).jedno('plyta-rozstawPretow').status).not.toBe('przekroczone');
    const w = zPretami([10, 260], [10, 250]).jedno('plyta-rozstawPretow');
    expect(w).toMatchObject({ status: 'przekroczone', granica: 250 });
    expect(w.opis).toContain('dolne');
    expect(zPretami([10, 200], [10, 200], undefined, 90).jedno('plyta-rozstawPretow')).toMatchObject({ status: 'przekroczone', granica: 180 });
  });

  it('9.3.1.1(2) i (3): rozdzielcze to 20% głównych, najwyżej co 3h i 400 mm', () => {
    const glowne = poleNaMetr({ srednica: 12, rozstaw: 150 });
    const w = zPretami([12, 150], [10, 200], { srednica: 6, rozstaw: 200 });
    expect(w.jedno('plyta-zbrojenieRozdzielcze').granica * 100).toBeCloseTo(0.2 * glowne, 9);
    expect(w.jedno('plyta-zbrojenieRozdzielcze').status).toBe('przekroczone');
    expect(zPretami([12, 150], [10, 200], { srednica: 8, rozstaw: 300 }).jedno('plyta-zbrojenieRozdzielcze').status).not.toBe('przekroczone');
    expect(zPretami([10, 200], [10, 200], { srednica: 8, rozstaw: 410 }).jedno('plyta-rozstawRozdzielczych')).toMatchObject({ status: 'przekroczone', granica: 400 });
  });

  it('9.3.1.1(1): zbrojenie minimalne jak w belce', () => {
    const w = zPretami([6, 250], [10, 200]).jedno('plyta-zbrojenieMinimalne');
    const d = 150 - 20 - 3;
    expect(w.granica * 100).toBeCloseTo(Math.max((0.26 * 0.3 * 30 ** (2 / 3)) / 500, 0.0013) * 1000 * d, 6);
    expect(w.status).toBe('przekroczone');
  });

  it('9.3.1.2(1): do podpory skrajnej dochodzi połowa prętów dolnych, do pośredniej jedna czwarta', () => {
    const p = plyta([3, 3]);
    p.zbrojenie.prety = [prety('dol', 8, 200, 0, 6), prety('dol', 8, 200, 0.4, 5.6, 'krotsze'), prety('gora', 8, 200, 0, 6)];
    expect(policz(p).jedno('plyta-doprowadzeniePretow').status).not.toBe('przekroczone');
    p.zbrojenie.prety = [prety('dol', 8, 400, 0, 6), prety('dol', 8, 200, 0.4, 5.6, 'krotsze'), prety('gora', 8, 200, 0, 6)];
    expect(policz(p).jedno('plyta-doprowadzeniePretow')).toMatchObject({ status: 'przekroczone', x: 0 });
  });

  it('9.3.1.2(2): przy krawędzi górą jedna czwarta momentu z przęsła, na 0,2 rozpiętości od lica', () => {
    const p = plyta([3, 3]);
    const zasieg = 0.125 + 0.2 * 3;
    const uKrawedzi = (doX: number) => [prety('dol', 8, 190, 0, 6), prety('gora', 8, 190, 0, doX, 'lewa'), prety('gora', 8, 190, 2, 6, 'srodek')];
    p.zbrojenie.prety = uKrawedzi(zasieg);
    expect(policz(p).jedno('plyta-pretyPrzyKrawedzi').status).not.toBe('przekroczone');
    p.zbrojenie.prety = uKrawedzi(zasieg - 0.05);
    expect(policz(p).jedno('plyta-pretyPrzyKrawedzi')).toMatchObject({ status: 'przekroczone', x: 0 });
    const M = Math.max(...policz(p).analiza.sgn.Mmax);
    expect(policz(p).jedno('plyta-pretyPrzyKrawedzi').granica).toBeCloseTo(0.25 * M, 9);
  });

  it('9.2.1.4(2) z a_l = d: na podporze skrajnej kotwi się V/0,9', () => {
    const p = plyta([3]);
    const w = policz(p);
    const V = w.analiza.sgn.Vmax[0]!;
    const slad = sladPlyty(w, 'plyta-zakotwienieNaPodporze');
    expect(slad.find((k) => k.symbol === 'F_{Ed}')!.wynik).toBeCloseTo(V / 0.9, 9);
    p.belka.podpory[0]!.szerokosc = 60;
    expect(policz(p).jedno('plyta-zakotwienieNaPodporze').status).toBe('przekroczone');
  });

  it('5.3.1(4): od trzech do pięciu grubości to szeroka belka, więc liczy się tak samo, ale rysy trzeba sprawdzić', () => {
    const krotka = policz(plyta([0.8], { grubosc: 180 }));

    expect(krotka.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
    expect(krotka.analiza.uwagi.map((u) => u.tresc).join(' ')).toContain('norma nazywa je belką, a nie płytą (5.3.1(4))');
    expect(krotka.jedno('sgu-rysa').status).not.toBe('nieDotyczy');
    expect(policz(plyta([3])).analiza.uwagi).toEqual([]);
  });

  it('otulina ma klasę o jeden niższą niż belka i tę samą tablicę 4.4N', () => {
    for (const ekspozycja of KLASY_EKSPOZYCJI) {
      for (const [beton, okresUzytkowania] of [['C20/25', 50], ['C20/25', 100], ['C50/60', 100]] as const) {
        const p = plyta([3], { srodowisko: { ...nowaPlyta().srodowisko, ekspozycja, okresUzytkowania }, materialy: { ...nowaPlyta().materialy, beton } });
        p.zbrojenie.prety = [prety('dol', 6, 150, 0, 3)];
        // Mocny beton też obniża klasę o jeden. Belka z nim ma więc tę klasę, którą płyta ma bez niego.
        const belka = { ...nowyProjekt(), srodowisko: { ...p.srodowisko, ...(beton === 'C50/60' && { okresUzytkowania: 50 as const }) }, materialy: { ...p.materialy, beton: beton === 'C50/60' ? 'C20/25' as const : 'C50/60' as const } };
        belka.zbrojenie = { ...belka.zbrojenie, strzemiona: [], prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 6, odX: 0, doX: 6 }] };
        const w = analizuj(belka);
        if (!w.ok) throw new Error();
        expect(policz(p).jedno('plyta-otulina').granica, `${ekspozycja} ${beton} ${okresUzytkowania}`).toBe(w.analiza.sprawdzenia.find((s) => s.id === 'otulina')!.granica);
      }
    }
  });

  it('płyta nie pyta o strzemiona ani naroża i nie mówi o sobie „belka”', () => {
    const w = policz(plyta([2, 3, 2], { grubosc: 90 }));
    expect(w.analiza.sprawdzenia.map((s) => s.id).filter((id) => /strzemion|ramion|naroz/i.test(id))).toEqual([]);
    expect([...w.analiza.sprawdzenia.map((s) => s.opis), ...w.analiza.uwagi.map((u) => u.tresc)].filter((t) => /bel(ka|ki|ce|kę|ką)(?!\p{L})/iu.test(t))).toEqual([]);
  });
});

describe('rysy płyty do 200 mm, 7.3.3(1)', () => {
  const L = 9;
  /** Magazyn: trzy przęsła po 3 m, ⌀8 co 150 mm, otulina 35 mm. Policzona rysa to 0,37 mm przy granicy 0,3 mm, a wszystkie wymagania 9.3 są spełnione. */
  const magazyn = (zmien: (p: Plyta) => void = () => {}): Plyta => {
    const n = nowaPlyta();
    const p: Plyta = {
      ...n, grubosc: 150, srodowisko: { ...n.srodowisko, ekspozycja: 'XC2' }, parametry: PARAMETRY_PL, belka: { dlugosc: L, podpory: przegubowe([0, 3, 6, L], { szerokosc: 200, zespolona: true }) },
      zbrojenie: { otulina: 35, prety: [prety('dol', 8, 150, 0, L), prety('gora', 8, 150, 0, L)], rozdzielcze: { srednica: 8, rozstaw: 250 } },
      obciazenia: [liniowe('g', 'G', 1.5, 0, L), liniowe('q', 'E', 10, 0, L)] as Plyta['obciazenia'],
    };
    zmien(p);
    return p;
  };

  it('która spełnia 9.3, nie wymaga sprawdzania: warunek mówi dlaczego, a policzona rysa zostaje', () => {
    const w = policz(magazyn());
    const s = w.jedno('sgu-rysa');
    expect(s.status).toBe('nieDotyczy');
    expect(s.opis).toMatch(/200 mm.*9\.3.*nie wymaga.*7\.3\.3\(1\).*Tylko informacja: policzona rysa ma 0,37 mm/);
    expect(s.wartosc).toBeCloseTo(0.369, 2);
    expect(s.granica).toBe(0.3);
    // Zbrojenie na rysy z 7.3.2 jest potrzebne tylko wtedy, gdy trzeba sprawdzać rysy. Najmniejsze zbrojenie z 9.3.1.1 i naprężenia zostają.
    for (const id of ['sgu-as-min-dol', 'sgu-as-min-gora']) expect(w.jedno(id).status, id).toBe('nieDotyczy');
    for (const id of ['plyta-zbrojenieMinimalne', 'sgu-stal']) expect(w.jedno(id).status, id).not.toBe('nieDotyczy');
    expect(w.analiza.sprawdzenia.filter((q) => q.status === 'przekroczone')).toEqual([]);
  });

  it('grubsza, z brakiem w 9.3 albo rozciągana siłą podłużną jest sprawdzana jak dotąd', () => {
    const [cienka, gruba] = [magazyn((p) => { p.grubosc = 200; }), magazyn((p) => { p.grubosc = 210; })].map(policz);
    expect(cienka!.jedno('sgu-rysa').status).toBe('nieDotyczy');
    expect(gruba!.jedno('sgu-rysa').status).not.toBe('nieDotyczy');
    const bezRozdzielczych = policz(magazyn((p) => { p.zbrojenie.rozdzielcze.rozstaw = 500; }));
    expect(bezRozdzielczych.jedno('plyta-rozstawRozdzielczych').status).toBe('przekroczone');
    expect(bezRozdzielczych.jedno('sgu-rysa').status).toBe('przekroczone');
    const rozciagana = policz(magazyn((p) => { p.obciazenia.push({ ...sila('N', 'G', L, 60), pochylenie: 90 } as Plyta['obciazenia'][number]); }));
    expect(Math.max(...rozciagana.analiza.sgn.N!.max)).toBeGreaterThan(50);
    expect(rozciagana.jedno('sgu-rysa').status).not.toBe('nieDotyczy');
  });
});

it('podpora skrajna o szerokości 0 znaczy w płycie to samo co w belce: szerokości nie podano, więc pręty do osi wystarczą', () => {
  const zWezszymi = (dol: number, szerokosc: number) => {
    const p = plyta([3, 3], { belka: { dlugosc: 6, podpory: przegubowe([0, 3, 6]).map((s, i) => (i === 1 ? s : { ...s, szerokosc })) } });
    p.zbrojenie.prety = [prety('dol', 8, 200, dol, 6), prety('gora', 8, 200, 0, 6)];
    return p;
  };
  const [w, b] = [policz(zWezszymi(0, 0)), analizuj(projektPlyty(zWezszymi(0, 0)))];
  if (!b.ok) throw new Error();
  const belki = (id: string) => b.analiza.sprawdzenia.find((s) => s.id === id)!.status;
  expect([w.jedno('plyta-doprowadzeniePretow').status, w.jedno('plyta-pretyPrzyKrawedzi').status]).toEqual(['spelnione', 'spelnione']);
  expect([belki('doprowadzeniePretow'), belki('pretyNadPodpora')]).toEqual(['spelnione', 'spelnione']);
  // Zakotwienia bez szerokości nie da się sprawdzić, więc oba programy o nią proszą.
  expect(w.jedno('plyta-zakotwienieNaPodporze')).toMatchObject({ status: 'nieDotyczy' });
  // Pręty, które do osi nie dochodzą, dalej są błędem.
  expect(policz(zWezszymi(0.5, 0)).jedno('plyta-doprowadzeniePretow')).toMatchObject({ status: 'przekroczone', x: 0 });
});

describe('dokument płyty', () => {
  it('przechodzi przez zapis bez zmian, a pojazdu nie przyjmuje', () => {
    expect(zPlyta.parse(JSON.parse(JSON.stringify(wroclaw)))).toEqual(wroclaw);
    const zPojazdem = { ...wroclaw, obciazenia: [{ id: 'p', nazwa: '', dzialanie: 'F', rodzaj: 'pojazd', x: 0, osie: [{ dx: 0, P: 10 }], przejazd: true }] };
    expect(zPlyta.safeParse(zPojazdem).success).toBe(false);
  });

  it('wynik przyjmują funkcje belki: zapas i ślad każdego sprawdzenia', () => {
    const w = policz(plyta([2.4, 2.4], { obciazenia: [liniowe('g', 'G', 1.5, 0, 4.8), liniowe('q', 'B', 3, 0, 4.8), sila('s', 'G', 1.2, 4)] as Plyta['obciazenia'] }));
    expect(zapasBelki(w).mnoznik).toBeGreaterThan(1);
    for (const s of w.analiza.sprawdzenia.filter((q) => q.status !== 'nieDotyczy')) {
      const kroki = sladPlyty(w, s.id);
      expect(kroki.length, s.id).toBeGreaterThan(0);
      expect(kroki.every((k) => Number.isFinite(k.wynik)), s.id).toBe(true);
    }
  });

  it('za cienka płyta mówi to wprost i nie proponuje prętów', () => {
    const w = policz(plyta([5], { grubosc: 80, obciazenia: [liniowe('q', 'E', 15, 0, 5)] as Plyta['obciazenia'] }));
    expect(wymiarujPlyte(w)[0]).toMatchObject({ zaCienka: true, propozycje: [] });
    expect(w.jedno('zginanie').opis).toMatch(/za cienka/);
  });
});
