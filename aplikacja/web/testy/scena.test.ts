import { PerspectiveCamera, Ray, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KSZTALTY, nowyProjekt, PRZEKROJE_DOMYSLNE, zbudujModel, type PolaStanu, type Projekt } from '@strzemie/silnik';
import { geometriaBetonu } from '../src/scena/geometrie.ts';
import { dopasujKadr, KAT_WIDZENIA, kadrWidoku, krzywa } from '../src/scena/kadr.ts';
import { dobierzSkaleUgiecia, naPasku, skalaBetonu } from '../src/scena/mapy.ts';
import { rozstawWyposazenie } from '../src/scena/obciazenia.ts';
import { stanPreta } from '../src/scena/opis.ts';
import { KOLUMNY, probka, utworzPola, wPunkcie } from '../src/scena/pola.ts';
import { przesunElement } from '../src/scena/przesuwanie.ts';
import { BEZ_CIECIA, naOklab } from '../src/scena/shadery.ts';
import { odksztalc, otoczka, trafBelke, type Cel } from '../src/scena/wskazanie.ts';
import { osieStrzemienia, typyStrzemion } from '../src/scena/zbrojenie.ts';

const zmieniony = (f: (p: Projekt) => Projekt) => zbudujModel(f(nowyProjekt()));

/** Belka 6 m z ugięciem parabolicznym 10 mm w środku i momentem 100 kNm, zarysowana między 1 a 5 m. */
function przyklad(model = zbudujModel(nowyProjekt())) {
  const pole = (f: (x: number) => number) => Float64Array.from(model.x, f);
  const u = (x: number) => (4 * x * (6 - x)) / 36;
  const pola: PolaStanu = {
    sily: { M: pole((x) => 100 * u(x)), V: pole((x) => (100 * 4 * (6 - 2 * x)) / 36), T: pole(() => 0) },
    krzywizna: pole(() => 0), ugiecie: pole((x) => 10 * u(x)), zarysowany: Uint8Array.from(model.x, (x) => (x > 1 && x < 5 ? 1 : 0)),
    sigmaBetonuGora: pole((x) => -10 * u(x)), sigmaBetonuDol: pole((x) => (x > 1 && x < 5 ? 0 : 2)),
    sigmaPretow: [pole((x) => 200 * u(x)), pole((x) => (x < 2 ? Number.NaN : -40))],
    sigmaStrzemion: pole(() => 50), rysa: pole(() => 0.15), rozstawRys: pole((x) => (x > 1 && x < 5 ? 200 : 0)),
  };
  return { model, pola, dane: utworzPola(model, pola, null) };
}

describe('kolory', () => {
  it('przelicza sRGB na OKLab zgodnie z wartościami autora przestrzeni', () => {
    const bialy = naOklab('#ffffff').toArray();
    const czerwony = naOklab('#ff0000').toArray();
    [1, 0, 0].forEach((v, i) => expect(bialy[i]).toBeCloseTo(v, 3));
    [0.628, 0.2249, 0.1258].forEach((v, i) => expect(czerwony[i]).toBeCloseTo(v, 3));
  });
  it('stawia zero naprężeń w połowie paska, choć beton ściskany niesie więcej niż rozciągany', () => {
    const s = skalaBetonu({ fc: 20, fct: 3, fy: 435, fyw: 435 });
    expect([-20, -10, 0, 1.5, 3].map((v) => naPasku(s, v))).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe('skala ugięcia', () => {
  const model = zbudujModel(nowyProjekt());
  it('bierze największy mnożnik z szeregu 1, 2, 5, przy którym belka nie przekracza 5% długości', () => {
    expect(dobierzSkaleUgiecia(model, 10, null)).toBe(20);
    expect(dobierzSkaleUgiecia(model, 300, null)).toBe(1);
    expect(dobierzSkaleUgiecia(model, 0, null)).toBe(1);
  });
  it('pomniejsza ugięcie przeciążonej belki, żeby nie wypadła z kadru', () => {
    // Granica to 5% z 6 m, czyli 300 mm.
    expect(dobierzSkaleUgiecia(model, 400, null)).toBe(0.5);
    expect(dobierzSkaleUgiecia(model, 25_000, 20)).toBe(0.01);
  });
  it('nie skacze przy małych zmianach, ale ustępuje, gdy belka wyszłaby z kadru', () => {
    expect(dobierzSkaleUgiecia(model, 5, 20)).toBe(20);
    expect(dobierzSkaleUgiecia(model, 16, 20)).toBe(10);
  });
});

describe('zbrojenie', () => {
  it('stawia strzemiona co podany rozstaw i nie dubluje ich na granicy stref', () => {
    const [typ, ...reszta] = typyStrzemion(zbudujModel(nowyProjekt()));
    expect(reszta).toEqual([]);
    expect(typ!.x).toHaveLength(30);
    expect(typ!.x[1]! - typ!.x[0]!).toBeCloseTo(0.15);
    expect(typ!.x[11]! - typ!.x[10]!).toBeCloseTo(0.3);
    typ!.x.slice(1).forEach((x, i) => expect(x - typ!.x[i]!).toBeGreaterThan(0.149));
  });
  it('nie przerywa rytmu strzemion tam, gdzie kończy się pręt', () => {
    const [typ] = typyStrzemion(zmieniony((p) => ({
      ...p, zbrojenie: {
        ...p.zbrojenie, prety: p.zbrojenie.prety.map((g, i) => (i === 0 ? { ...g, odX: 1.03, doX: 4.9 } : g)),
        strzemiona: [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw: 200 }],
      },
    })));
    expect(typ!.x).toHaveLength(30);
    typ!.x.slice(1).forEach((x, i) => expect(x - typ!.x[i]!).toBeCloseTo(0.2));
  });
  it.each([2, 3, 4, 5, 6])('rysuje %i ramion przecinających połowę wysokości', (ramiona) => {
    const model = zbudujModel(nowyProjekt());
    const przeciecia = osieStrzemienia(model, 8, ramiona).flatMap((os) =>
      os.slice(1).flatMap((b, i) => ((os[i]!.y - 0.25) * (b.y - 0.25) < 0 ? [b.z] : [])));
    expect(przeciecia).toHaveLength(ramiona);
    // Oś skrajnego ramienia: połowa szerokości minus otulina i pół średnicy.
    expect(Math.max(...przeciecia)).toBeCloseTo(0.15 - 0.025 - 0.004);
  });
});

describe('bryła betonu', () => {
  it.each(KSZTALTY)('%s: zamyka dokładnie tyle betonu, ile liczy silnik, także wokół otworu skrzynki', (id) => {
    const { geometria } = zmieniony((p) => ({ ...p, przekroj: PRZEKROJE_DOMYSLNE[id] }));
    const siatka = geometriaBetonu(geometria, 6);
    const p = siatka.getAttribute('position');
    const n = siatka.getAttribute('normal');
    const w = (i: number) => new Vector3().fromBufferAttribute(p, siatka.index!.getX(i));
    let objetosc = 0;
    for (let i = 0; i < siatka.index!.count; i += 3) {
      const [a, b, c] = [w(i), w(i + 1), w(i + 2)];
      objetosc += a.dot(new Vector3().crossVectors(b, c)) / 6;
      // Trójkąt i jego normalna patrzą w tę samą stronę, inaczej ściana byłaby ciemna.
      const kierunek = new Vector3().crossVectors(b.sub(a), c.sub(a));
      expect(kierunek.dot(new Vector3().fromBufferAttribute(n, siatka.index!.getX(i)))).toBeGreaterThan(0);
    }
    expect(objetosc / ((geometria.A / 1e6) * 6)).toBeCloseTo(1, 5);
  });
  it('w skrzynce każda ścianka ma własne strzemię', () => {
    const model = zmieniony((p) => ({ ...p, przekroj: PRZEKROJE_DOMYSLNE.skrzynkowy }));
    const z = osieStrzemienia(model, 8, 2).map((os) => os.map((q) => q.z));
    expect(z).toHaveLength(2);
    // Skrzynka 600, ścianki 150: ramiona między licami, z otuliną 25 mm i połową średnicy.
    expect([Math.min(...z[0]!), Math.max(...z[0]!)].map((v) => Math.round(v * 1000))).toEqual([-271, -179]);
    expect([Math.min(...z[1]!), Math.max(...z[1]!)].map((v) => Math.round(v * 1000))).toEqual([179, 271]);
  });
});

describe('pola', () => {
  it('na skoku bierze stronę zaczynającą się w tym miejscu, a brak wartości nie psuje sąsiada', () => {
    const x = Float64Array.from([0, 1, 1, 2]);
    expect(wPunkcie(x, Float64Array.from([0, 10, -10, 0]), 0.5)).toBe(5);
    expect(wPunkcie(x, Float64Array.from([0, 10, -10, 0]), 1)).toBe(-10);
    expect(wPunkcie(x, Float64Array.from([Number.NaN, 7, 7, 9]), 0.5)).toBe(7);
    expect(wPunkcie(x, Float64Array.from([1, 3, 3, 9]), 2)).toBe(9);
  });
  it('odtwarza ugięcie i jego pochylenie', () => {
    const { dane } = przyklad();
    expect(probka(dane, 6, 0, 0, 3)).toBeCloseTo(0.01, 5);
    expect(probka(dane, 6, 0, 0, 1.5)).toBeCloseTo(0.0075, 5);
    // w = 0,01 · 4x(6−x)/36, więc w'(1,5) = 0,01 · 4 · 3 / 36.
    expect(probka(dane, 6, 0, 1, 1.5)).toBeCloseTo(0.12 / 36, 4);
  });
  it('stawia rysę w miejscu największego momentu i liczy je co podany rozstaw', () => {
    const { dane } = przyklad();
    const faza = (x: number) => probka(dane, 6, 2, 1, x);
    expect(Math.abs((((faza(3) % 1) + 1) % 1) - 0.5)).toBeLessThan(0.07);
    expect(faza(4) - faza(2)).toBeCloseTo(2 / 0.2, 0);
    expect(faza(0.9)).toBeCloseTo(faza(0.2), 5);
  });
  it('nie przepuszcza NaN ani nieskończoności na kartę graficzną', () => {
    const { model, pola } = przyklad();
    const dane = utworzPola(model, pola, Float64Array.from(model.x, (x) => (x < 3 ? Number.POSITIVE_INFINITY : Number.NaN)));
    expect(dane.every(Number.isFinite)).toBe(true);
    expect(dane).toHaveLength(KOLUMNY * 10 * 4);
  });
});

describe('kadr', () => {
  const proporcje = 1.8;
  it.each([1, 6, 60])('mieści belkę %i m i dotyka krawędzi kadru', (L) => {
    const punkty = [0, L].flatMap((x) => [-0.4, 1].flatMap((y) => [-0.15, 0.15].map((z) => new Vector3(x, y, z))));
    const { pozycja, cel } = dopasujKadr(new Vector3(0.6, 0.3, 0.74).normalize(), proporcje, punkty, { lewy: 0.05, prawy: 0.15, gora: 0.1, dol: 0.05 });
    const kamera = new PerspectiveCamera(KAT_WIDZENIA, proporcje, 0.01, 1000);
    kamera.position.copy(pozycja);
    kamera.lookAt(cel);
    kamera.updateMatrixWorld();
    const ekran = punkty.map((p) => p.clone().project(kamera));
    const luzy = [
      Math.min(...ekran.map((p) => p.x)) + 0.9, 0.7 - Math.max(...ekran.map((p) => p.x)),
      Math.min(...ekran.map((p) => p.y)) + 0.9, 0.8 - Math.max(...ekran.map((p) => p.y)),
    ];
    luzy.forEach((l) => expect(l).toBeGreaterThan(-1e-6));
    expect(Math.min(luzy[0]! + luzy[1]!, luzy[2]! + luzy[3]!)).toBeCloseTo(0, 6);
  });
  it('liczy krzywą CSS tak jak przeglądarka', () => {
    // Znana wartość krzywej ease w połowie czasu.
    expect(krzywa('cubic-bezier(0.25, 0.1, 0.25, 1)')(0.5)).toBeCloseTo(0.8024, 3);
    expect(krzywa('cubic-bezier(0.77, 0, 0.175, 1)')(1)).toBeCloseTo(1, 5);
  });
});

describe('wskazywanie', () => {
  const { model, pola, dane } = przyklad();
  const strzemiona = typyStrzemion(model).map((t) => ({ ...t, odNumeru: 0, osie: osieStrzemienia(model, t.srednica, t.ramiona) }));
  const cel = (ciecie = BEZ_CIECIA): Cel => ({ model, dane, skala: 20, ciecie, strzemiona, elementy: rozstawWyposazenie(model).elementy });
  const kamera = kadrWidoku('start', model, 3, false, 820, 450).pozycja;
  const traf = (c: Cel, p: Vector3) => {
    const na = odksztalc(c, p);
    return trafBelke(c, new Ray(kamera.clone(), na.sub(kamera).normalize()), 0.001);
  };

  it.each([0.62, 2.13, 3.28, 4.31])('trafia w przedni pręt dolny w x = %f mimo ugięcia powiększonego 20 razy', (x) => {
    const przedni = model.prety[0]!.reduce((a, b) => (b.z > a.z ? b : a));
    const w = traf(cel(), new Vector3(x, przedni.y / 1000, przedni.z / 1000));
    expect(w).toMatchObject({ rodzaj: 'pret', grupa: 0, nr: przedni.nr });
    expect(Math.abs((w as { x: number }).x - x)).toBeLessThan(0.02);
  });
  it('między strzemionami i prętami wskazuje beton, a obok belki nic', () => {
    expect(traf(cel(), new Vector3(3.3, 0.33, 0.15))).toMatchObject({ rodzaj: 'beton', naCieciu: false });
    expect(traf(cel(), new Vector3(3, 1.4, 0.15))).toBeNull();
  });
  it('na powierzchni cięcia czyta koło pręta i beton, a nie to, co jest za nimi', () => {
    const pret = model.prety[0]![1]!;
    expect(traf(cel(3), new Vector3(3, pret.y / 1000, pret.z / 1000))).toEqual({ rodzaj: 'pret', grupa: 0, nr: pret.nr, x: 3 });
    const w = traf(cel(3), new Vector3(3, 0.4, 0.02));
    expect(w).toMatchObject({ rodzaj: 'beton', x: 3, naCieciu: true });
    expect((w as { y: number }).y).toBeCloseTo(400, -1);
    expect(pola.ugiecie).toHaveLength(model.x.length);
  });
  it('otoczka pomija punkty wewnątrz', () => {
    const p = [[0, 0], [4, 0], [4, 3], [0, 3], [2, 1], [1, 2]].map(([x, y]) => new Vector2(x, y));
    expect(otoczka(p)).toHaveLength(4);
  });
});

describe('przeciąganie', () => {
  const p = nowyProjekt();
  it('zachowuje długość obciążenia rozłożonego i zatrzymuje je na końcu belki', () => {
    const krotkie = { ...p, obciazenia: [{ ...p.obciazenia[0]!, x1: 1, x2: 3 } as Projekt['obciazenia'][number]] };
    expect(przesunElement(krotkie, { rodzaj: 'obciazenie', id: 'q-g' }, 5).obciazenia[0]).toMatchObject({ x1: 4, x2: 6 });
  });
  it('bez zmiany miejsca zwraca ten sam projekt', () => {
    expect(przesunElement(p, { rodzaj: 'podpora', id: 'A' }, p.belka.podpory[0]!.x)).toBe(p);
  });
  it('nie pozwala podporze przeskoczyć sąsiedniej', () => {
    expect(przesunElement(p, { rodzaj: 'podpora', id: 'A' }, 9).belka.podpory[0]!.x).toBe(5.9);
  });
});

it('opisuje pręt słowami w zależności od wykorzystania', () => {
  expect(stanPreta(435, 435)).toMatch(/^Płynie/);
  expect(stanPreta(420, 435)).toMatch(/tuż przed/);
  expect(stanPreta(-100, 435)).toMatch(/^Ściskany/);
  expect(stanPreta(3, 435)).toMatch(/^Prawie/);
  expect(stanPreta(Number.NaN, 435)).toMatch(/nie ma wyniku/);
});
