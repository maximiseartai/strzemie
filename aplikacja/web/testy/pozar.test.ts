import { describe, expect, it } from 'vitest';
import {
  analizuj, PRZYKLADY, POZAR_PO_WLACZENIU, projektStartowy, przebiegTemperatury, sladObliczen, zapasBelki, zProjekt,
  type AnalizaPozarowa, type KlasaR, type Model, type Projekt, type UstawieniaPozaru,
} from '@strzemie/silnik';
import { miejsceUwagi } from '../src/dane/uwagi.ts';
import { zapiszPare } from '../src/obliczenia/zapis.ts';
import { izoterma, obrazTemperatury, pokoloruj, PUNKTY, tablicaKolorow, ZAKRES } from '../src/pozar/obraz.ts';
import { najgoretszy, rzedyPretow } from '../src/pozar/prety.ts';
import { CECHA_POZARU, okolo, poMinucie } from '../src/pozar/slowa.ts';
import { miejsceCiecia, nosnoscWChwili, poczatkowaMinuta, wChwili } from '../src/pozar/stan.ts';
import { coZmienic, przyczyna } from '../src/powloka/dzialania.ts';
import { odpowiedz, przekroczone, warunkiBelki } from '../src/powloka/werdykt.ts';

const zPozarem = (p: Projekt, zmiany: Partial<UstawieniaPozaru> = {}): Projekt => ({ ...p, pozar: { ...POZAR_PO_WLACZENIU, wymagana: 60, ...zmiany } });

function policz(p: Projekt) {
  const w = analizuj(p);
  if (!w.ok || !w.analiza.pozar) throw new Error(`${p.nazwa}: brak wyniku pożaru`);
  return { projekt: p, model: w.model, analiza: w.analiza, pozar: w.analiza.pozar, wynik: w };
}

const skrzynka: Projekt = { ...projektStartowy(), nazwa: 'skrzynka', przekroj: { ksztalt: 'skrzynkowy', b: 800, h: 900, tw: 160, tg: 150, td: 150, wspornik: 300 } };
const trapez: Projekt = { ...projektStartowy(), nazwa: 'trapez', przekroj: { ksztalt: 'trapezowy', bg: 400, bd: 250, h: 500 } };
const katowa: Projekt = { ...projektStartowy(), nazwa: 'kątowa', przekroj: { ksztalt: 'katowy', bw: 300, h: 500, bf: 700, hf: 150, polka: 'gora', strona: 'prawa', usztywniony: true } };

const BELKI = [
  ...PRZYKLADY.flatMap(({ projekt }) => ([60, 120] as const).map((wymagana) => zPozarem(projekt, { wymagana }))),
  zPozarem(projektStartowy(), { wymagana: 120, oslona: 20 }), zPozarem(projektStartowy(), { strony: 'cztery' }), zPozarem(projektStartowy(), { wymagana: null }),
  zPozarem(skrzynka), zPozarem(trapez), zPozarem(katowa),
].map((p) => [`${p.nazwa}, R ${p.pozar!.wymagana}, ${p.pozar!.strony}, osłona ${p.pozar!.oslona}`, policz(p)] as const);

const rosnaco = (liczby: readonly number[]): number[] => liczby.toSorted((a, b) => a - b);

describe('liczby na ekranie są te same co w silniku', () => {
  it.each(BELKI)('%s', (_, { projekt, model, pozar }) => {
    // Czas: te same słowa co w zdaniu silnika.
    expect(pozar.zdanie).toContain(okolo(pozar.czas));

    // Wykres: najsłabsza postać przecina obciążenie dokładnie w policzonej minucie.
    const postacie = Object.values(pozar.przebieg).filter((p) => p !== null);
    pozar.pole.czasy.forEach((t, k) => expect(nosnoscWChwili(pozar, t)).toBe(Math.min(...postacie.map((p) => p.mnoznik[k]!))));
    if (pozar.czas < 240) expect(nosnoscWChwili(pozar, pozar.czas)).toBeCloseTo(1, 6);
    else expect(nosnoscWChwili(pozar, 240)).toBeGreaterThanOrEqual(1);

    // Pręty: podpis to temperatura i wytrzymałość z silnika, a w rzędzie podpisany jest najgorętszy.
    const minuta = poczatkowaMinuta(projekt, pozar);
    const klatka = minuta / 5;
    const x = miejsceCiecia(model, pozar.x);
    const rzedy = rzedyPretow(model, pozar, x);
    const widoczne = projekt.zbrojenie.prety.flatMap((g, i) => (g.odX <= x && x <= g.doX ? pozar.prety[i]! : []));
    expect(rosnaco(rzedy.flat().map((p) => p.temperatura(minuta)))).toEqual(rosnaco(widoczne.map((p) => p.T[klatka]!)));
    expect(rosnaco(rzedy.flat().map((p) => p.reszta(minuta)))).toEqual(rosnaco(widoczne.map((p) => p.reszta[klatka]!)));
    for (const r of rzedy) expect(najgoretszy(r, minuta).temperatura(minuta)).toBeCloseTo(Math.max(...r.map((p) => p.temperatura(minuta))), 5);

    // Obraz: kolor w osi każdego pręta odpowiada temperaturze, którą podaje podpis.
    const obraz = zObrazu(model, pozar, minuta);
    for (const p of rzedy.flat()) expect(Math.abs(obraz(p.z, p.y) - p.temperatura(minuta))).toBeLessThan(3);
  });
});

function zObrazu(model: Model, pozar: AnalizaPozarowa, minuta: number): (z: number, y: number) => number {
  const o = obrazTemperatury(model.geometria, pozar.pole);
  const pole = new Float32Array(PUNKTY ** 2);
  o.wpisz(minuta, pole);
  const miejsce = ([a, b]: readonly [number, number], v: number) => { const s = ((v - a) / (b - a)) * (PUNKTY - 1); const nr = Math.min(Math.floor(s), PUNKTY - 2); return [nr, s - nr] as const; };
  // Tak samo łączy sąsiednie punkty shader.
  return (z, y) => {
    const [[i, u], [j, v]] = [miejsce(o.z, z), miejsce(o.y, y)];
    const w = (k: number) => pole[j * PUNKTY + i + k]!;
    return (1 - v) * ((1 - u) * w(0) + u * w(1)) + v * ((1 - u) * w(PUNKTY) + u * w(PUNKTY + 1));
  };
}

describe('obraz temperatury', () => {
  it('nie ma dziur, także przy pochyłym boku i na końcu szerokiej półki', () => {
    for (const p of [trapez, skrzynka, katowa, PRZYKLADY[6]!.projekt]) {
      const { model, pozar } = policz(zPozarem(p));
      const pole = new Float32Array(PUNKTY ** 2);
      obrazTemperatury(model.geometria, pozar.pole).wpisz(90, pole);
      expect(pole.every((T) => T >= 19.9 && T <= 1100)).toBe(true);
    }
  });
  it('w kątowym nie zamienia stron: chłodna półka jest po dodatnim z', () => {
    const { model, pozar } = policz(zPozarem(katowa));
    const T = zObrazu(model, pozar, 60);
    expect(T(-150, 250)).toBeGreaterThan(700);
    expect(T(450, 500)).toBeLessThan(300);
  });
  it('między zapisanymi minutami idzie po prostej', () => {
    const { pozar } = policz(zPozarem(projektStartowy()));
    const T = przebiegTemperatury(pozar.pole, 100, 50);
    expect(wChwili(T, 60)).toBe(T[12]);
    expect(wChwili(T, 62)).toBeCloseTo(T[12]! + 0.4 * (T[13]! - T[12]!), 9);
    expect(wChwili(T, 240)).toBe(T[48]);
  });
  it('linia 500°C leży tam, gdzie obraz ma 500°C', () => {
    // Temperatura rośnie w prawo o 10°C na punkt od 0, więc 500°C to punkt 50.
    const pole = Float32Array.from({ length: PUNKTY ** 2 }, (_, w) => 10 * (w % PUNKTY));
    const linia = izoterma(pole, 505);
    expect(linia).toHaveLength(4 * (PUNKTY - 1));
    expect(linia.filter((_, i) => i % 2 === 0).every((x) => Math.abs(x - 50.5) < 1e-6)).toBe(true);
  });
  it('kolory zaczynają się i kończą na tokenach, a góra belki jest u góry obrazu', () => {
    const kolory = tablicaKolorow(['#cfe3e2', '#4e9ea6', '#0c4453']);
    expect(Array.from(kolory.slice(0, 3))).toEqual([0xcf, 0xe3, 0xe2]);
    expect(Array.from(kolory.slice(-3))).toEqual([0x0c, 0x44, 0x53]);
    const pole = new Float32Array(PUNKTY ** 2).fill(ZAKRES.od);
    pole.fill(2000, 0, PUNKTY);
    const piksele = new Uint8ClampedArray(4 * PUNKTY ** 2);
    pokoloruj(pole, kolory, piksele);
    expect(Array.from(piksele.slice(0, 4))).toEqual([0xcf, 0xe3, 0xe2, 255]);
    expect(Array.from(piksele.slice(-4))).toEqual([0x0c, 0x44, 0x53, 255]);
  });
});

describe('odpowiedź', () => {
  const zdanie = (p: Projekt) => {
    const { analiza, wynik } = policz(p);
    return odpowiedz({ sprawdzenia: analiza.sprawdzenia, zapas: zapasBelki(wynik), pominiete: undefined });
  };
  it('bez pożaru i ze spełnionym pożarem jest taka sama', () => {
    expect(zdanie(zPozarem(projektStartowy())).zdanie).toBe('Belka wytrzyma, zapas 37%');
  });
  it('gdy decyduje pożar, mówi, na ile minut wystarczy nośność i gdzie', () => {
    const p = zPozarem(projektStartowy(), { wymagana: 120 });
    const { zdanie: z, przekroczony } = zdanie(p);
    expect(z).toBe('Belka nie wytrzyma 120 minut pożaru');
    expect(przyczyna(przekroczony!, p)).toBe('Nośność na ścinanie wystarczy na około 110 minut w\u00a0x\u00a0=\u00a01,50\u202fm');
    expect(coZmienic(przekroczony!, p, policz(p).analiza).etykieta).toBe('Zmień strzemiona');
  });
  it('zniszczenie bez ognia jest ważniejsze niż pożar, a pożar ważniejszy niż ugięcie', () => {
    const { analiza } = policz(zPozarem(projektStartowy(), { wymagana: 120 }));
    const pozarowy = przekroczone(analiza.sprawdzenia)[0]!;
    const inny = (id: string, grupa: 'nosnosc' | 'uzytkowalnosc') => ({ ...pozarowy, id, grupa, wytezenie: 1.01 });
    expect(przekroczone([pozarowy, inny('zginanie', 'nosnosc')])[0]!.id).toBe('zginanie');
    expect(przekroczone([inny('sgu-ugiecie-1', 'uzytkowalnosc'), pozarowy])[0]!.id).toBe(pozarowy.id);
  });
  it('na liście warunków pożar jest jednym wierszem, a tablica nie zastępuje minut', () => {
    for (const wymagana of [60, 240] as const) {
      const { analiza } = policz(zPozarem(projektStartowy(), { wymagana }));
      const pozarowe = warunkiBelki(analiza.sprawdzenia).filter((s) => s.id.startsWith('pozar-'));
      expect(pozarowe.map((s) => s.nazwa)).toEqual(['Pożar']);
      if (wymagana === 240) expect(pozarowe[0]!.id).not.toBe('pozar-tablica');
    }
  });
  it('przycisk prowadzi do tego, o czym mówi pierwsza rada silnika', () => {
    const zmiana = (p: Projekt) => {
      const { analiza } = policz(p);
      const s = przekroczone(analiza.sprawdzenia).find((q) => q.id.startsWith('pozar-'))!;
      return [s.opis, coZmienic(s, p, analiza).etykieta] as const;
    };
    const klasy: KlasaR[] = [60, 120, 180, 240];
    const pary = PRZYKLADY.flatMap(({ projekt }) => klasy.map((wymagana) => zPozarem(projekt, { wymagana })))
      .filter((p) => przekroczone(policz(p).analiza.sprawdzenia).some((s) => s.id.startsWith('pozar-'))).map(zmiana);
    expect(pary.length).toBeGreaterThan(8);
    const slowo: Record<string, RegExp> = {
      'Zmień otulinę': /otulin/i, 'Zmień strzemiona': /strzemion|Zagęść|bez ognia/i, 'Dodaj strzemiona': /strzemion/i, 'Zmień wymiary': /szerokoś|bez ognia/i,
      'Zmień pręty dolne': /pręt|bez ognia/i, 'Zmień pręty górne': /pręt|bez ognia/i,
    };
    for (const [opis, etykieta] of pary) expect(opis, etykieta).toMatch(slowo[etykieta] ?? /^$/);
  });
  it('czas w tabelach zaokrągla w dół do 5 minut', () => {
    expect(zapiszPare(112, 120, 'min')).toEqual({ wartosc: '110', granica: '120\u202fmin' });
  });
  it('zapas liczy się bez ognia, więc włączenie pożaru go nie zmienia', () => {
    for (const { projekt } of PRZYKLADY) {
      const bezOgnia = analizuj(projekt);
      if (!bezOgnia.ok) throw new Error(projekt.nazwa);
      expect(zapasBelki(policz(zPozarem(projekt, { wymagana: 240 })).wynik)).toEqual(zapasBelki(bezOgnia));
    }
  });
});

describe('dane pożaru', () => {
  it('uwagi o pożarze nie wychodzą poza jego wiersz', () => {
    const { analiza } = policz(zPozarem(projektStartowy(), { oslona: 20 }));
    const miejsca = new Set(analiza.uwagi.filter((u) => u.pole.startsWith('pozar')).map((u) => miejsceUwagi(u.pole)));
    expect([...miejsca].sort()).toEqual(['pozar', 'pozar.oslona']);
  });
  it('porównanie dwóch wersji widzi różnicę samego pożaru', () => {
    const [bez, z] = [projektStartowy(), zPozarem(projektStartowy(), { oslona: 20 })];
    expect(CECHA_POZARU.wartosc(bez)).not.toEqual(CECHA_POZARU.wartosc(z));
    expect([bez, z].map(CECHA_POZARU.opis)).toEqual(['nie sprawdzany', 'R\u00a060, dół i boki, osłona 20\u202fmm']);
  });
  it('projekt z pożarem przechodzi przez zapis i odczyt', () => {
    const p = zPozarem(projektStartowy(), { wymagana: 120, strony: 'cztery' });
    expect(zProjekt.parse(JSON.parse(JSON.stringify(p))).pozar).toEqual(p.pozar);
  });
  it('suwak zaczyna od wymagania, a bez niego od chwili, w której nośność się kończy', () => {
    const minuta = (wymagana: KlasaR | null) => { const { projekt, pozar } = policz(zPozarem(projektStartowy(), { wymagana })); return poczatkowaMinuta(projekt, pozar); };
    expect([minuta(120), minuta(null)]).toEqual([120, 110]);
    expect([0, 1, 60].map(poMinucie)).toEqual(['Przed pożarem', 'Po 1 minucie', 'Po 60 minutach']);
  });
  it('cięcie na bryle nie wypada na końcu belki', () => {
    const { model } = policz(zPozarem(projektStartowy()));
    expect([0, 1.5, 6].map((x) => miejsceCiecia(model, x))).toEqual([0.75, 1.5, 5.25]);
    const krotka = policz(zPozarem({ ...PRZYKLADY[2]!.projekt }));
    const L = krotka.projekt.belka.dlugosc;
    expect(miejsceCiecia(krotka.model, 0)).toBeLessThanOrEqual(L / 2);
  });
  it('ślad obliczeń jest dla każdego sprawdzenia pożaru, które dotyczy belki', () => {
    for (const [, { wynik, analiza }] of BELKI) {
      for (const s of analiza.sprawdzenia.filter((q) => q.id.startsWith('pozar-') && q.status !== 'nieDotyczy')) expect(sladObliczen(wynik, s.id).length, s.id).toBeGreaterThan(0);
    }
  });
});
