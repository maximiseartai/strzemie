/** Wykaz stali i rysunek DXF. Długości i masy policzone ręcznie albo z objętości prętów w modelu. */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, zbudujModel, type Projekt } from '../src/index.ts';
import { dlugoscPreta, potracenie90, punktyKsztaltu, strzemieZamkniete } from '../src/wykaz/ksztalt.ts';
import { wykazStali, type Wykaz } from '../src/wykaz/pozycje.ts';
import type { Pozycja } from '../src/wykaz/spis.ts';
import { rysunekDxf } from '../src/wykaz/rysunek.ts';
import { belkaNaPodporach, liniowe, policz, swobodna, wspornik } from './pomoc.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

const kgNaMetr = (fi: number) => (Math.PI * fi * fi * 7850) / 4e6;
const pozycja = (w: Wykaz, rodzaj: Pozycja['rodzaj'], srednica: number): Pozycja => {
  const znalezione = w.pozycje.filter((p) => p.rodzaj === rodzaj && p.srednica === srednica);
  expect(znalezione).toHaveLength(1);
  return znalezione[0]!;
};
const zKsztaltem = (ksztalt: keyof typeof PRZEKROJE_DOMYSLNE, polki: Projekt['zbrojenie']['polki'] = null): Projekt =>
  ({ ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE[ksztalt], zbrojenie: { ...nowyProjekt().zbrojenie, polki } });

describe('długość giętego pręta', () => {
  it('potrącenie na zagięcie 90° zgadza się z tabelą w research/13, 9.2', () => {
    for (const [fi, potracenie] of [[8, 17], [12, 25], [16, 33], [20, 54], [25, 68], [32, 87]] as const) expect(Math.round(potracenie90(fi)), `fi ${fi}`).toBe(potracenie);
  });

  it('strzemię fi 8 w belce 300 × 500 z otuliną 25 mm', () => {
    // Zewnętrzne 250 × 450. Oś: odcinki proste między łukami o promieniu osi 20 mm, trzy łuki 90°, dwa łuki 135° i haki po 50 mm.
    const oczekiwana = 2 * (250 - 48) + 2 * (450 - 48) + 3 * (Math.PI / 2) * 20 + 2 * ((3 * Math.PI) / 4) * 20 + 2 * 50;
    const k = strzemieZamkniete([{ y: 471, z: -121 }, { y: 29, z: -121 }, { y: 29, z: 121 }, { y: 471, z: 121 }], 8);
    expect(k).toMatchObject({ odcinki: [450, 250, 450, 250], katy: [90, 90, 90], srednicaGiecia: 32 });
    expect(dlugoscPreta(k, 8)).toBeCloseTo(oczekiwana, 6);
  });

  it('narysowane strzemię się zamyka, a haki wchodzą do środka', () => {
    const p = punktyKsztaltu({ odcinki: [450, 250, 450, 250], katy: [90, 90, 90], haki: { poczatek: { kat: 135, prosty: 50 }, koniec: { kat: 135, prosty: 50 } }, srednicaGiecia: 32 }, -90);
    expect(Math.hypot(p[1]!.x - p[5]!.x, p[1]!.y - p[5]!.y)).toBeLessThan(1e-9);
    for (const hak of [p[0]!, p[6]!]) {
      expect(hak.x).toBeGreaterThan(0);
      expect(hak.x).toBeLessThan(250);
      expect(hak.y).toBeLessThan(0);
      expect(hak.y).toBeGreaterThan(-450);
    }
  });
});

describe('wykaz stali', () => {
  it('belka startowa: pręty sięgają drugiej krawędzi podpory bez otuliny', () => {
    // Podpora 250 mm, więc z każdej strony osi pręt ma jeszcze 125 − 25 = 100 mm.
    const w = wykazStali(nowyProjekt());
    expect(pozycja(w, 'pret', 20)).toMatchObject({ nr: 1, liczba: 4, dlugosc: 6200, gatunek: 'B500SP', ksztalt: { odcinki: [6200], katy: [] } });
    expect(pozycja(w, 'pret', 12)).toMatchObject({ liczba: 2, dlugosc: 6200 });
    // Trzy strefy: 1500/150, 3000/300 i 1500/150.
    expect(pozycja(w, 'strzemie', 8)).toMatchObject({ liczba: 30, dlugosc: 1500 });
    expect(w.masa).toBeCloseTo(4 * 6.2 * kgNaMetr(20) + 2 * 6.2 * kgNaMetr(12) + 30 * 1.5 * kgNaMetr(8), 6);
    expect(w.sumy.map((s) => s.srednica)).toEqual([8, 12, 20]);
    expect(w.sumy.reduce((s, q) => s + q.masa, 0)).toBeCloseTo(w.masa, 9);
    expect(w.uwagi).toEqual([]);
  });

  it('długości w belce dają tę samą objętość co pręty w modelu', () => {
    for (const { id, projekt } of PRZYKLADY) {
      const { sekcje } = zbudujModel(projekt);
      const wModelu = sekcje.reduce((s, q) => s + q.prety.reduce((a, p) => a + p.As, 0) * (q.doX - q.odX), 0);
      const w = wykazStali(projekt);
      const L = projekt.belka.dlugosc;
      // Część pręta w podporze i zakłady nie należą do modelu, więc każdy pręt przycinamy do belki, a zakład liczymy raz.
      const suma = new Map<string, number>();
      for (const p of w.prety) {
        const klucz = `${p.indeksGrupy}/${p.y}/${p.z}`;
        const fi = projekt.zbrojenie.prety[p.indeksGrupy]!.srednica;
        suma.set(klucz, Math.max(suma.get(klucz) ?? 0, ((Math.PI * fi * fi) / 4) * (Math.min(p.doX, L) - Math.max(p.odX, 0))));
      }
      if (w.prety.length > projekt.zbrojenie.prety.reduce((n, g) => n + g.liczba, 0)) continue;
      const wBelce = [...suma.values()].reduce((a, b) => a + b, 0);
      // Swobodny koniec wspornika ma otulinę, której model nie odejmuje.
      const otulina = projekt.belka.podpory.length === 1 ? sekcje.at(-1)!.prety.reduce((a, p) => a + p.As, 0) * (projekt.zbrojenie.otulina / 1000) : 0;
      expect(wBelce / (wModelu - otulina), id).toBeCloseTo(1, 6);
      expect(w.masa, id).toBeCloseTo(w.pozycje.reduce((s, p) => s + (p.liczba * p.dlugosc * kgNaMetr(p.srednica)) / 1000, 0), 6);
    }
  });

  it('liczba sztuk w pozycji to liczba prętów i strzemion ułożonych w belce', () => {
    for (const { id, projekt } of PRZYKLADY) {
      const w = wykazStali(projekt);
      for (const p of w.pozycje) {
        const ulozone = w.prety.filter((q) => q.nr === p.nr).length + w.strzemiona.filter((q) => q.nr === p.nr).reduce((s, q) => s + q.x.length, 0);
        expect(ulozone, `${id}, pozycja ${p.nr}`).toBe(p.liczba);
      }
    }
  });

  it('pręt, który nie mieści się na prosto w ścianie, dostaje ramię o długości ze sprawdzenia zakotwienia', () => {
    const p = wspornik(2.5, [liniowe('g', 'G', 40, 0, 2.5)], (q) => {
      q.belka.podpory[0]!.szerokosc = 400;
      q.zbrojenie.prety = [q.zbrojenie.prety[1]!];
    });
    const potrzeba = policz(p).jedno('zakotwienieWUtwierdzeniu').wartosc;
    const w = wykazStali(p);
    const g = pozycja(w, 'pret', 20);
    // Od lica 400 − 25 = 375 mm w ścianę, a wolny koniec kończy się 25 mm przed czołem.
    expect(g.ksztalt.odcinki[1]).toBe(375 + 2500 - 25);
    const zaLicem = 375 + g.ksztalt.odcinki[0]! - potracenie90(20);
    expect(zaLicem).toBeGreaterThanOrEqual(Math.max(potrzeba, 375 + 200) - 1e-6);
    expect(zaLicem).toBeLessThan(Math.max(potrzeba, 375 + 200) + 11);
    expect(w.prety[0]).toMatchObject({ ramieDo: 0 });
    // Pręt górny zagina się w dół.
    expect(w.prety[0]!.ramieOd).toBe(-g.ksztalt.odcinki[0]!);
  });

  it('długość podana przy podporze, większa od niej, oznacza zagięcie', () => {
    const w = wykazStali(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => { p.belka.podpory[0]!.zakotwienie = 425; }));
    const dolne = w.pozycje.find((p) => w.prety.some((q) => q.nr === p.nr && q.indeksGrupy === 0))!;
    // 225 mm na prosto, więc 200 mm w osi idzie w ramię: 200 + 54 zaokrąglone w górę do 10.
    expect(dolne.ksztalt).toMatchObject({ odcinki: [260, 6200], katy: [90] });
  });

  it('pręt dłuższy niż 12 m składa się z kawałków z zakładem', () => {
    const p = belkaNaPodporach([0, 10, 20], 20, [liniowe('g', 'G', 15, 0, 20)]);
    const w = wykazStali(p);
    const kawalki = w.prety.filter((q) => q.indeksGrupy === 0 && q.z === w.prety[0]!.z).sort((a, b) => a.odX - b.odX);
    expect(kawalki.length).toBeGreaterThan(1);
    // Przy pełnym naprężeniu l_0 = 1,5·α_2·(20/4)·434,78/3,041 = 1072·α_2 mm. Zakład leży tam, gdzie dół jest prawie nierozciągany, więc
    // zostaje najmniejsza długość, 15φ = 300 mm.
    kawalki.slice(1).forEach((k, i) => expect((kawalki[i]!.doX - k.odX) * 1000).toBeCloseTo(300, 6));
    for (const k of kawalki) expect(k.doX - k.odX).toBeLessThanOrEqual(12 + 1e-9);
    expect([kawalki[0]!.odX, kawalki.at(-1)!.doX]).toEqual([-0.1, 20.1]);
    // Zakład leży tam, gdzie każe go położyć uwaga z obliczeń.
    const uwaga = policz(p).analiza.uwagi.find((u) => u.pole === 'zbrojenie.prety.0' && u.tresc.includes('zakład'))!.tresc;
    const srodek = (kawalki[0]!.doX + kawalki[1]!.odX) / 2;
    expect(uwaga).toContain(`x = ${srodek.toFixed(2).replace('.', ',')}`);
  });

  it('zakład w miejscu, gdzie pręt pracuje, jest dłuższy: tyle razy, ile wynosi jego naprężenie', () => {
    // Belka swobodna 14 m: każdy zakład wypada tam, gdzie moment jest duży.
    const p = swobodna(14, [liniowe('g', 'G', 6, 0, 14)]);
    const { analiza } = policz(p);
    const [a, b] = wykazStali(p).prety.filter((q, _, t) => q.indeksGrupy === 0 && q.z === t[0]!.z).sort((q, r) => q.odX - r.odX);
    const zaklad = (a!.doX - b!.odX) * 1000;
    const w = Math.max(...analiza.x.map((x, i) => (Math.abs(x - (a!.doX + b!.odX) / 2) <= 0.536 ? analiza.sgnPrzesunieta.Mmax[i]! / analiza.nosnosci.MRdDol[i]! : 0)));
    expect(w).toBeGreaterThan(0.3);
    expect(w).toBeLessThan(0.95);
    // α_2 ≤ 1, więc zakład nie jest dłuższy niż 1072 mm razy naprężenie, w górę do centymetra, i nie krótszy niż 0,7 tego.
    expect(zaklad).toBeLessThanOrEqual(1072 * w + 10);
    expect(zaklad).toBeGreaterThanOrEqual(Math.max(300, 0.7 * 1072 * w));
  });

  it('cztery ramiona to dwie pętle, a trzy to pętla i spinka', () => {
    const z = (ramiona: number) => wykazStali(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => { p.zbrojenie.strzemiona[0]!.ramiona = ramiona; }));
    const cztery = z(4).pozycje.filter((p) => p.rodzaj !== 'pret');
    // Ramiona stoją co (300 − 50 − 8)/3 = 80,7 mm, więc wewnętrzna pętla ma na zewnątrz 88,7 mm, w dół do 85.
    expect(cztery.map((p) => [p.rodzaj, p.liczba, p.ksztalt.odcinki[1]])).toEqual([['strzemie', 40, 250], ['strzemie', 40, 85]]);
    const trzy = z(3).pozycje.filter((p) => p.rodzaj !== 'pret');
    expect(trzy.map((p) => [p.rodzaj, p.liczba, p.ksztalt.odcinki])).toEqual([['strzemie', 40, [450, 250, 450, 250]], ['spinka', 40, [450]]]);
  });

  it('skrzynka ma strzemiona w obu ściankach i pręty w obu płytach', () => {
    const w = wykazStali(zKsztaltem('skrzynkowy', { srednica: 10, rozstaw: 200, zamkniete: false }));
    // Ścianka 150 mm i wysokość 800 mm minus dwie otuliny. 30 miejsc razy dwie ścianki.
    expect(pozycja(w, 'strzemie', 8)).toMatchObject({ liczba: 60, ksztalt: { odcinki: [750, 100, 750, 100] } });
    expect(pozycja(w, 'pretPolki', 10)).toMatchObject({ liczba: 60, dlugosc: 550 });
  });

  it('dwuteownik ma jedno strzemię w środniku i zamknięte strzemię w każdej półce', () => {
    const w = wykazStali(zKsztaltem('dwuteowy', { srednica: 10, rozstaw: 200, zamkniete: true }));
    expect(pozycja(w, 'strzemie', 8)).toMatchObject({ liczba: 30, ksztalt: { odcinki: [850, 130, 850, 130] } });
    expect(w.pozycje.filter((p) => p.rodzaj === 'pretPolki').map((p) => [p.liczba, p.ksztalt.odcinki])).toEqual([[30, [130, 450, 130, 450]], [30, [100, 450, 100, 450]]]);
    expect(wykazStali(zKsztaltem('dwuteowy')).pozycje.some((p) => p.rodzaj === 'pretPolki')).toBe(false);
  });

  it('podpora bez szerokości zostawia uwagę, a mechanizm daje powód zamiast wykazu', () => {
    expect(wykazStali(swobodna(6, [], (p) => { p.belka.podpory[0]!.szerokosc = 0; })).uwagi.join()).toContain('Podpora A nie ma szerokości');
    const w = wykazStali(swobodna(6, [], (p) => { p.belka.podpory.pop(); }));
    expect(w).toMatchObject({ pozycje: [], masa: 0 });
    expect(w.uwagi).toHaveLength(1);
  });
});

// --- DXF ---

interface Element { typ: string; warstwa: string; dane: Map<number, string>; wierzcholki: [number, number][] }

/** Czytnik DXF napisany do testu, niezależny od zapisu: pary kod i wartość, sekcje, elementy. */
function czytajDxf(tekst: string): { naglowek: string[]; warstwy: string[]; elementy: Element[] } {
  const wiersze = tekst.split('\r\n');
  const pary = Array.from({ length: Math.floor(wiersze.length / 2) }, (_, i) => [Number(wiersze[2 * i]), wiersze[2 * i + 1]!] as const);
  const warstwy: string[] = [];
  const elementy: Element[] = [];
  let sekcja = '';
  pary.forEach(([kod, w], i) => {
    if (kod === 0 && w === 'SECTION') sekcja = pary[i + 1]![1];
    else if (kod === 0 && w === 'ENDSEC') sekcja = '';
    else if (sekcja === 'TABLES' && kod === 0 && w === 'LAYER') warstwy.push(pary[i + 1]![1]);
    else if (sekcja === 'ENTITIES' && kod === 0) {
      const dane = new Map<number, string>();
      for (let k = i + 1; pary[k]![0] !== 0; k++) dane.set(pary[k]![0], pary[k]![1]);
      if (w === 'VERTEX') elementy.at(-1)!.wierzcholki.push([Number(dane.get(10)), Number(dane.get(20))]);
      else if (w !== 'SEQEND') elementy.push({ typ: w, warstwa: dane.get(8)!, dane, wierzcholki: [] });
    }
  });
  return { naglowek: pary.slice(0, 5).map(([, w]) => w), warstwy, elementy };
}

const BELKI: [string, Projekt][] = [
  ...PRZYKLADY.map((p): [string, Projekt] => [p.id, p.projekt]),
  ['dwuteowy', zKsztaltem('dwuteowy', { srednica: 10, rozstaw: 200, zamkniete: true })],
  ['skrzynkowy', zKsztaltem('skrzynkowy', { srednica: 10, rozstaw: 200, zamkniete: false })],
  ['trapezowy', zKsztaltem('trapezowy')],
];

describe('rysunek DXF', () => {
  it.each(BELKI)('%s: podpisy prętów, strzemiona i przekrój mają tyle sztuk co wykaz', (_, projekt) => {
    const w = wykazStali(projekt);
    const { naglowek, warstwy, elementy } = czytajDxf(rysunekDxf(projekt));
    expect(naglowek).toEqual(['SECTION', 'HEADER', '$ACADVER', 'AC1009', '$EXTMIN']);
    for (const e of elementy) expect(warstwy).toContain(e.warstwa);

    const sztuk = new Map<number, number>();
    for (const e of elementy) {
      const m = /^(\d+) {2}(\d+)%%c(\d+) {2}L=(\d+)$/.exec(e.dane.get(1) ?? '');
      if (!m) continue;
      const p = w.pozycje[Number(m[1]) - 1]!;
      expect([Number(m[3]), Number(m[4])]).toEqual([p.srednica, p.dlugosc]);
      sztuk.set(p.nr, (sztuk.get(p.nr) ?? 0) + Number(m[2]));
    }
    expect([...sztuk].sort(([a], [b]) => a - b)).toEqual(w.pozycje.map((p) => [p.nr, p.liczba]));

    const miejsca = new Set(w.strzemiona.filter((s) => s.indeksStrefy !== null).flatMap((s) => s.x));
    expect(elementy.filter((e) => e.typ === 'LINE' && e.warstwa === 'STRZEMIONA')).toHaveLength(miejsca.size);
  });

  it('w przekroju widać każdy pręt w jego miejscu', () => {
    const { elementy } = czytajDxf(rysunekDxf(nowyProjekt()));
    const okregi = elementy.filter((e) => e.typ === 'CIRCLE');
    expect(okregi.map((e) => e.warstwa).sort()).toEqual([...Array<string>(4).fill('PRETY_DOLNE'), ...Array<string>(2).fill('PRETY_GORNE')]);
    // Dolne fi 20: 25 + 8 + 10 = 43 mm od spodu.
    expect(new Set(okregi.filter((e) => e.warstwa === 'PRETY_DOLNE').map((e) => e.dane.get(20)))).toEqual(new Set(['43']));
  });

  it('belka kątowa nie jest odbita: strona dodatniego z leży po lewej, tak jak w panelu przekroju', () => {
    const przekroj = (strona: 'lewa' | 'prawa') => {
      const { elementy } = czytajDxf(rysunekDxf(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => {
        p.przekroj = { ksztalt: 'katowy', bw: 300, h: 800, bf: 600, hf: 200, polka: 'dol', strona, usztywniony: true };
      })));
      // Widok z boku zaczyna się przed podporą, a przekrój leży na prawo od belki.
      const obrys = elementy.filter((e) => e.typ === 'POLYLINE' && e.warstwa === 'BETON').map((e) => e.wierzcholki).find((w) => Math.min(...w.map(([x]) => x)) > 6000)!;
      const brzeg = Math.min(...obrys.map(([x]) => x));
      const zakres = (pasuje: (y: number) => boolean) => { const x = obrys.filter(([, y]) => pasuje(y)).map(([v]) => v - brzeg); return [Math.min(...x), Math.max(...x)]; };
      const prety = elementy.filter((e) => e.typ === 'CIRCLE').map((e) => Number(e.dane.get(10)) - brzeg);
      return { spod: zakres((y) => y === 0), gora: zakres((y) => y === 800), prety: [Math.min(...prety), Math.max(...prety)] };
    };
    // Półka po prawej belki to dodatnie z. Na rysunku wystaje w lewo, więc środnik z prętami zajmuje prawą połowę.
    expect(przekroj('prawa')).toMatchObject({ spod: [0, 600], gora: [300, 600] });
    expect(przekroj('prawa').prety[0]).toBeGreaterThan(300);
    expect(przekroj('lewa')).toMatchObject({ spod: [0, 600], gora: [0, 300] });
    expect(przekroj('lewa').prety[1]).toBeLessThan(300);
  });

  it('suma długości prętów wyciągniętych zgadza się z wykazem', () => {
    const w = wykazStali(nowyProjekt());
    const { elementy } = czytajDxf(rysunekDxf(nowyProjekt()));
    const wyciagniete = elementy.filter((e) => e.typ === 'POLYLINE' && e.warstwa.startsWith('PRETY_') && e.wierzcholki.every(([, y]) => y < 0));
    const narysowane = wyciagniete.reduce((s, e) => s + e.wierzcholki.slice(1).reduce((d, [x, y], i) => d + Math.hypot(x - e.wierzcholki[i]![0], y - e.wierzcholki[i]![1]), 0), 0);
    expect(narysowane).toBeCloseTo(w.pozycje.filter((p) => p.rodzaj === 'pret').reduce((s, p) => s + p.dlugosc, 0), 3);
  });

  it('plik ma same znaki ASCII, a polskie litery w zapisie, który rozumie AutoCAD', () => {
    const tekst = rysunekDxf({ ...nowyProjekt(), nazwa: 'Żółta belka ø' });
    expect(/^[\x20-\x7e\r\n]*$/.test(tekst)).toBe(true);
    expect(tekst).toContain('\\U+017B\\U+00F3\\U+0142ta belka %%c');
  });
});

describe('szybkość', () => {
  mierz('wykaz i rysunek belki startowej: do 10 ms', { retry: 2 }, () => {
    for (const f of [wykazStali, rysunekDxf]) {
      const czasy = Array.from({ length: 15 }, () => {
        const t = performance.now();
        f(nowyProjekt());
        return performance.now() - t;
      });
      expect(Math.min(...czasy)).toBeLessThan(limitCzasu(10));
    }
  });
});
