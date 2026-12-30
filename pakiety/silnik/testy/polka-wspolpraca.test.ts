/** Szeroka półka: ile z niej współpracuje, 5.3.2.1, i co się dzieje w rozciąganej półce poza zasięgiem prętów, 7.3.4(3) i 9.2.1.2(2). */
import { describe, expect, it } from 'vitest';
import { analizuj, dobierzZbrojenie, sladObliczen, zbudujModel, type Projekt } from '../src/index.ts';
import { rozpietosciZastepcze, wysiegWspolpracujacy, zCalejPlyty } from '../src/przekroj/wspolpraca.ts';
import { belkaNaPodporach, liniowe, losowe, policz, swobodna, wspornik, zBledow } from './pomoc.ts';

type Wymiary = { bw?: number; h?: number; bf: number; hf?: number; polka?: 'gora' | 'dol' };
const teowy = ({ bw = 250, h = 500, bf, hf = 120, polka = 'gora' }: Wymiary) => ({ ksztalt: 'teowy', bw, h, bf, hf, polka }) as const;
const nosnosc = (p: Projekt, x: number, strona: 'MRdDol' | 'MRdGora') => {
  const { analiza } = policz(p);
  return analiza.nosnosci[strona][analiza.x.findIndex((v) => v >= x - 1e-9)]!;
};
const slad = (p: Projekt, id: string) => {
  const w = analizuj(p);
  if (!w.ok) throw new Error('statyka');
  return sladObliczen(w, id);
};

describe('szerokość współpracująca', () => {
  it('odległości miejsc zerowania momentów jak na rysunku 5.2', () => {
    const l0 = (p: Projekt) => rozpietosciZastepcze(p).map((r) => [r.przeslo, r.podpora].map((v) => v && Math.round(v * 1e6) / 1e6));
    expect(l0(swobodna(6, []))).toEqual([[6, null]]);
    // Przęsła 6, 4 i 5 m: skrajne 0,85·l, pośrednie 0,7·l, a nad podporą 0,15·(l1 + l2), mniejsze z obu końców.
    expect(l0(belkaNaPodporach([0, 6, 10, 15], 15, []))).toEqual([[5.1, 1.5], [2.8, 1.35], [4.25, 1.35]]);
    // Wspornik 1,5 m za przęsłem 5 m: 0,15·5 + 1,5.
    expect(l0(belkaNaPodporach([0, 5], 6.5, []))).toEqual([[4.25, 2.25], [2.25, 2.25]]);
    // Przy ścianie belka odbija się jak w lustrze.
    expect(l0(wspornik(2, []))).toEqual([[4, 4]]);
    expect(l0(swobodna(6, [], (p) => { p.belka.podpory[0]!.wiezy.obrot = 'zablokowany'; }))).toEqual([[5.1, 1.8]]);
  });

  it('nie zwęża drugi raz szerokości, która już jest współpracująca', () => {
    const r = losowe(3);
    for (let k = 0; k < 500; k++) {
      const [plyta, l0] = [r.miedzy(50, 4000), r.miedzy(0.5, 12)];
      const bEff = zCalejPlyty(plyta, l0);
      expect(wysiegWspolpracujacy(bEff, l0)).toBe(bEff);
      // Cała płyta, której nie da się pomylić z szerokością współpracującą, daje dokładnie (5.7a).
      if (plyta > 200 * l0) expect(wysiegWspolpracujacy(plyta, l0)).toBeCloseTo(Math.min(0.2 * plyta + 100 * l0, 200 * l0), 9);
    }
  });

  it('płyta 3 m na belce 4 m liczy się jak półka 1600 mm i program to mówi', () => {
    const p = zBledow('beff-za-szeroka');
    const wezsza = { ...p, przekroj: teowy({ bw: 250, h: 400, bf: 1600, hf: 80 }) };
    const { jedno, analiza } = policz(p);
    // Ciężar całej płyty zostaje, więc porównujemy nośność, a nie wytężenie.
    expect(jedno('zginanie').granica).toBeCloseTo(policz(wezsza).jedno('zginanie').granica, 9);
    // Niezależny rachunek: 426,8 kNm zamiast 440,0.
    expect(jedno('zginanie').granica).toBeCloseTo(426.8, 0);
    expect(analiza.uwagi.find((u) => u.pole === 'przekroj.bf')!.tresc).toContain('b_eff: 1600 mm');
    const krok = slad(p, 'zginanie').find((k) => k.symbol === 'b_{eff}')!;
    expect(krok).toMatchObject({ wynik: 1600, punkt: '5.3.2.1(3) (5.7), (5.7a), (5.7b)' });
    // Szerokość, która mogłaby być i płytą, i jej współpracującą częścią: program liczy podaną i pyta.
    const pytanie = policz({ ...p, przekroj: teowy({ bw: 250, h: 400, bf: 1650, hf: 80 }) }).analiza.uwagi.filter((u) => u.pole === 'przekroj.bf');
    expect(pytanie).toHaveLength(1);
    expect(pytanie[0]!.tresc).toMatch(/^Program przyjął, że podana szerokość półki to już szerokość współpracująca\. Jeśli to cała szerokość płyty, wpisz 1330 mm/);
  });

  it('każde przęsło ma własną szerokość, a dolna półka węższą nad podporą', () => {
    const gorna = belkaNaPodporach([0, 3, 11], 11, [liniowe('g', 'G', 20, 0, 11)], (p) => { p.przekroj = teowy({ bf: 1850 }); });
    // Wysięg 800 mm: w przęśle 3 m granica to 0,2·0,85·3000 = 510, więc 0,2·800 + 0,1·2550 = 415 mm. W przęśle 8 m granica to 1360, więc zostaje 800.
    const z = (bf: number) => ({ ...gorna, przekroj: teowy({ bf }) });
    expect(nosnosc(gorna, 1.2, 'MRdDol')).toBeCloseTo(nosnosc(z(250 + 2 * 415), 1.2, 'MRdDol'), 6);
    expect(nosnosc(gorna, 7, 'MRdDol')).toBeGreaterThan(nosnosc(z(1700), 7, 'MRdDol'));

    const dolna = belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 20, 0, 12)], (p) => { p.przekroj = teowy({ bf: 1250, polka: 'dol' }); });
    // Nad podporą l_0 = 0,15·12 = 1,8 m, więc z wysięgu 500 mm współpracuje 0,2·500 + 180 = 280.
    const dolnaZ = (bf: number) => ({ ...dolna, przekroj: teowy({ bf, polka: 'dol' }) });
    expect(nosnosc(dolna, 6, 'MRdGora')).toBeCloseTo(nosnosc(dolnaZ(250 + 2 * 280), 6, 'MRdGora'), 6);
    expect(policz(dolna).analiza.uwagi.find((u) => u.pole === 'przekroj.bf')!.tresc).toContain('b_eff: 810 mm');
  });

  it('100 losowych belek teowych: nośność nigdy nie rośnie, a bez przekroczenia 0,2·l_0 wynik jest ten sam co do bitu', () => {
    const r = losowe(41);
    let zwezonych = 0;
    for (let k = 0; k < 100; k++) {
      const osie = [0];
      for (let i = r.z([1, 2, 3]); i > 0; i--) osie.push(osie.at(-1)! + r.miedzy(2.5, 8));
      const L = osie.at(-1)!;
      const p = belkaNaPodporach(osie, L, [liniowe('g', 'G', r.miedzy(5, 30), 0, L)], (q) => {
        q.przekroj = teowy({ bw: r.z([200, 300]), h: r.z([400, 600]), bf: r.z([500, 1000, 1600, 3000]), polka: r.z(['gora', 'dol']) });
      });
      const [a, b] = [analizuj(p), analizuj(p, { calaPolka: true })];
      if (!a.ok || !b.ok) throw new Error('statyka');
      const zwezona = a.model.sekcje.some((s) => s.zwezone);
      zwezonych += Number(zwezona);
      if (!zwezona) {
        expect(a.analiza.sprawdzenia, `belka ${k}`).toEqual(b.analiza.sprawdzenia);
        continue;
      }
      for (const strona of ['MRdDol', 'MRdGora'] as const) {
        const cala = (x: number) => b.analiza.nosnosci[strona][b.analiza.x.findIndex((v) => v >= x - 1e-9)]!;
        a.analiza.nosnosci[strona].forEach((M, i) => expect(M, `belka ${k}, ${strona}`).toBeLessThanOrEqual(cala(a.analiza.x[i]!) * (1 + 1e-9)));
      }
      // Zbrojenie minimalne ma przejąć siłę z całego pękającego betonu, więc zwężenie ściskanej półki go nie zmniejsza.
      for (const id of ['zbrojenieMinimalne', 'sgu-as-min-dol', 'sgu-as-min-gora']) {
        const [x, y] = [a, b].map((w) => w.analiza.sprawdzenia.find((s) => s.id === id));
        if (x && y && id === 'zbrojenieMinimalne') expect(x.granica, `belka ${k}, ${id}`).toBeCloseTo(y.granica, 9);
      }
      // Kształt do rysowania i ciężar zostają takie, jak podano.
      expect(a.model.geometria.A).toBe(b.model.geometria.A);
    }
    expect(zwezonych).toBeGreaterThan(20);
    expect(zwezonych).toBeLessThan(80);
  });

  it('belka zginana też w bok liczy całą półkę, ale ostrzega i podaje właściwą szerokość', () => {
    const p = zBledow('beff-za-szeroka');
    p.obciazenia.push({ ...liniowe('w', 'wiatr', 2, 0, 4), kat: 90 } as Projekt['obciazenia'][number]);
    const uwaga = policz(p).analiza.uwagi.find((u) => u.pole === 'przekroj.bf')!;
    expect(uwaga.poziom).toBe('ostrzezenie');
    expect(uwaga.tresc).toContain('Wpisz szerokość współpracującą b_eff: 1600 mm');
  });
});

describe('rozciągana półka poza zasięgiem prętów', () => {
  it('rysa nad podporą ma 0,45 mm, a nie 0,24, i rada mówi o prętach w półce', () => {
    const p = zBledow('polka-rozciagana');
    const { jedno, analiza } = policz(p);
    const rysa = jedno('sgu-rysa');
    const kroki = slad(p, 'sgu-rysa');
    const x = kroki.find((k) => k.symbol === 'x_{II}')!.wynik;
    const eps = kroki.find((k) => k.symbol === String.raw`\sigma_s`)!.wynik / 200_000;
    // (7.14) z różnicą odkształceń, która według (7.9) leży między 0,6·σ_s/E_s a σ_s/E_s.
    expect(rysa.wartosc).toBeGreaterThanOrEqual(1.3 * (500 - x) * 0.6 * eps);
    expect(rysa.wartosc).toBeLessThanOrEqual(1.3 * (500 - x) * eps);
    expect(rysa.status).toBe('przekroczone');
    expect(rysa.opis).toMatch(/Pręty pilnują 379 mm z 820 mm .*9\.2\.1\.2\(2\)/);
    expect(kroki.at(-1)).toMatchObject({ symbol: 'w_k', wynik: rysa.wartosc });
    expect(kroki.at(-2)!.punkt).toBe('7.3.4(3) (7.14)');
    expect(analiza.uwagi.filter((u) => u.tresc.includes('9.2.1.2(2)'))).toHaveLength(1);
  });

  it('dobór dokłada pręty w półce, a nie w środniku, i to wystarcza', () => {
    const d = dobierzZbrojenie(zBledow('polka-rozciagana'));
    const nowe = d.propozycje[0]!.projekt.zbrojenie.prety.at(-1)!;
    expect(nowe).toMatchObject({ polozenie: 'gora', zasieg: 'polka' });
    expect(d.propozycje[0]!.pozostale).toEqual([]);
    expect(policz(d.propozycje[0]!.projekt).analiza.uwagi.some((u) => u.tresc.includes('9.2.1.2(2)'))).toBe(false);
  });

  it('losowe belki dwuprzęsłowe: szersza półka bez prętów nigdy nie daje węższej rysy, a pręty co najwyżej co 5(c + φ/2) wystarczają', () => {
    const r = losowe(12);
    let szerszych = 0;
    for (let k = 0; k < 40; k++) {
      const L = r.miedzy(4, 8);
      const [q, fi, liczba, otulina] = [r.miedzy(15, 35), r.z([16, 20]), r.z([3, 4]), r.z([25, 35])];
      const belka = (bf: number, wPolce = false) => belkaNaPodporach([0, L, 2 * L], 2 * L, [liniowe('g', 'G', q, 0, 2 * L)], (p) => {
        p.przekroj = teowy({ bf });
        p.zbrojenie.otulina = otulina;
        p.zbrojenie.prety[1] = { ...p.zbrojenie.prety[1]!, liczba, srednica: fi };
        if (wPolce) p.zbrojenie.prety.push({ id: 'p', polozenie: 'gora', warstwa: 1, liczba: 12, srednica: 12, odX: 0, doX: 2 * L, zasieg: 'polka' });
      });
      const w14 = (p: Projekt) => slad(p, 'sgu-rysa').some((s) => s.symbol === 'w_k' && s.punkt.includes('(3)'));
      // 250 mm środnika to mniej niż zasięg prętów, więc wąska półka niczego nie zmienia.
      expect(w14(belka(300)), `belka ${k}`).toBe(false);
      const [waska, szeroka] = [policz(belka(300)).jedno('sgu-rysa').wartosc, policz(belka(900)).jedno('sgu-rysa').wartosc];
      if (!w14(belka(900))) continue;
      szerszych++;
      expect(szeroka, `belka ${k}`).toBeGreaterThan(waska);
      expect(w14(belka(900, true)), `belka ${k} z prętami w półce`).toBe(false);
    }
    expect(szerszych).toBeGreaterThan(15);
  });

  it('półka ściskana i prostokąt nie mają nic do rozłożenia', () => {
    const przeslo = swobodna(6, [liniowe('g', 'G', 30, 0, 6)], (p) => { p.przekroj = teowy({ bf: 1300 }); });
    expect(zbudujModel(przeslo).sekcje.every((s) => !s.zwezone)).toBe(true);
    for (const p of [przeslo, swobodna(6, [liniowe('g', 'G', 30, 0, 6)])]) {
      expect(slad(p, 'sgu-rysa').filter((s) => s.symbol === 'w_k')).toHaveLength(1);
      expect(policz(p).analiza.uwagi.some((u) => u.tresc.includes('9.2.1.2(2)'))).toBe(false);
    }
  });
});
