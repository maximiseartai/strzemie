import { PerspectiveCamera, Ray, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { analizuj, KSZTALTY, nowyProjekt, PRZEKROJE_DOMYSLNE, PRZYKLADY, przekrojW, zbudujModel, type PolaStanu, type Projekt, projektStartowy } from '@strzemie/silnik';
import { geometriaBetonu } from '../src/scena/geometrie.ts';
import { dopasujKadr, KAT_WIDZENIA, kadrWidoku, krzywa } from '../src/scena/kadr.ts';
import { naPasku, skalaBetonu, skalaUgiecia } from '../src/scena/mapy.ts';
import { rozstawWyposazenie } from '../src/scena/obciazenia.ts';
import { napisPodpory, stanPreta } from '../src/scena/opis.ts';
import { KOLUMNY, probka, utworzPola, WIERSZE, wPunkcie } from '../src/scena/pola.ts';
import { przesunElement } from '../src/scena/przesuwanie.ts';
import { BEZ_CIECIA, naOklab } from '../src/scena/shadery.ts';
import { odksztalc, otoczka, trafBelke, type Cel } from '../src/scena/wskazanie.ts';
import { osieStrzemienia, typyStrzemion, zbrojeniePolek } from '../src/scena/zbrojenie.ts';
import { wytrzymalosciStanu } from '../src/stan/wytrzymalosci.ts';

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
    yOsi: pole((x) => (x > 1 && x < 5 ? 350 : Number.NaN)), katSkrecenia: pole((x) => 2 * x), rysaSkosna: pole((x) => (x < 1 ? 0.3 : 0)),
    rozstawRysSkosnych: pole((x) => (x < 1 ? 250 : 0)),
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
  it('jest stała, dopóki belka nie zbliża się do podłogi', () => {
    // Belka 6 m, h = 500 mm: miejsce na 300 mm, a L/250 to 24 mm, więc mieści się 10 razy. Swobodnie do 60% z 300 mm, czyli do 18 mm.
    expect([0, 0.2, 5, 18].map((w) => skalaUgiecia(model, w))).toEqual([10, 10, 10, 10]);
    expect(skalaUgiecia(model, 5, false)).toBe(1);
  });
  it('większe ugięcie zawsze wygląda na większe i nigdy nie dotyka podłogi', () => {
    const naEkranie = [1, 10, 18, 25, 60, 200].map((w) => w * skalaUgiecia(model, w));
    naEkranie.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(naEkranie[i]!));
    expect(naEkranie.at(-1)!).toBeLessThan(300);
    // Przeciążona belka ugina się o metry także bez powiększenia.
    expect(5000 * skalaUgiecia(model, 5000, false)).toBeLessThan(300.001);
  });
  it('smukłą belkę powiększa mniej, bo ma pod sobą tyle samo miejsca, a ugina się bardziej', () => {
    const smukla = zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 15, podpory: p.belka.podpory.map((q, i) => ({ ...q, x: 15 * i })) } }));
    // 0,8 · 500 = 400 mm miejsca, L/250 = 60 mm: mieści się 5 razy, a 10 już nie.
    expect(skalaUgiecia(smukla, 10)).toBe(5);
  });
});

describe('wytrzymałości', () => {
  it('w stanach użytkowych stal liczy się do f_yk, a w obliczeniowym do f_yd', () => {
    const model = zbudujModel(nowyProjekt());
    expect(['teraz', 'charakterystyczna', 'quasiStala'].map((s) => wytrzymalosciStanu(model, s as 'teraz').fy)).toEqual([500, 500, 500]);
    expect(wytrzymalosciStanu(model, 'sgn').fy).toBeCloseTo(500 / 1.15);
  });
  it('przy uderzeniu w belkę są takie, z jakimi silnik policzył naprężenia: γC = 1,2 i γS = 1,0', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.obciazenia = [{ id: 'u', nazwa: 'Uderzenie', dzialanie: 'wyjatkowe', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 200, q2: 200, mimosrod: 0 }];
    const wynik = analizuj(p);
    if (!wynik.ok) throw new Error('statyka');
    const f = wytrzymalosciStanu(wynik.model, 'sgn', wynik.analiza.sytuacjaSgn);
    expect([f.fc, f.fy, f.fyw]).toEqual([30 / 1.2, 500, 500]);
    // Belka jest przeciążona, więc silnik oddaje naprężenia równe samym wytrzymałościom.
    const { prety, beton } = przekrojW(wynik, 'sgn', 3);
    expect(prety[0]!.sigma).toBeCloseTo(f.fy, 6);
    expect(Math.min(...beton.map((b) => b.sigma))).toBeCloseTo(-f.fc, 6);
  });
  it('młody beton jest słabszy od swojej klasy, a ten z odwiertów ma wytrzymałość z badań', () => {
    const fck = (z: (p: Projekt) => Projekt) => wytrzymalosciStanu(zmieniony(z), 'teraz').fc;
    // 3.1.2(5): f_ck(3) = β(3)·(30 + 8) − 8, β = exp(0,25·(1 − √(28/3))) dla cementu N.
    expect(fck((p) => ({ ...p, srodowisko: { ...p.srodowisko, wiekObciazenia: 3 } }))).toBeCloseTo(Math.exp(0.25 * (1 - Math.sqrt(28 / 3))) * 38 - 8, 6);
    expect(fck((p) => ({ ...p, materialy: { ...p.materialy, betonZBadan: { charakterystyczna: 17 } } }))).toBe(17);
  });
});

describe('etykieta podpory', () => {
  const [A] = nowyProjekt().belka.podpory;
  const zakres = { idPodpory: 'A', x: 0, Rmin: 80, Rmax: 247.81, Mmin: 0, Mmax: 0, Tmin: 0, Tmax: 0 };
  it('podaje największą reakcję, a przy odrywaniu siłę, którą trzeba przytrzymać belkę', () => {
    const napis = (r: object) => napisPodpory('A', [{ podpora: A!, zakres, przytrzymaj: 0, odrywaSie: false, ...r }]).replaceAll('\u202f', ' ');
    expect(napis({})).toBe('Podpora A, do 247,8 kN');
    // Zaokrąglenie w dół dałoby za słabą kotwę.
    expect(napis({ przytrzymaj: 28.72, odrywaSie: true })).toBe('Podpora A, odrywa się, przytrzymaj 28,8 kN');
    expect(napisPodpory('B', [])).toBe('Podpora B');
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
  it('na granicy stref nie rysuje przerwy większej niż rzadszy rozstaw', () => {
    const [typ] = typyStrzemion(zmieniony((p) => ({
      ...p, zbrojenie: { ...p.zbrojenie, strzemiona: [{ id: 'a', odX: 0, doX: 1.49, srednica: 8, ramiona: 2, rozstaw: 250 }, { id: 'b', odX: 1.49, doX: 6, srednica: 8, ramiona: 2, rozstaw: 300 }] },
    })));
    expect(Math.max(...typ!.x.slice(1).map((x, i) => x - typ!.x[i]!))).toBeLessThanOrEqual(0.3);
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

describe('strzemiona w innych kształtach', () => {
  it('w trapezie ramiona idą równolegle do pochyłych boków', () => {
    // Boki uciekają o 60 mm na 500 mm wysokości, więc odstęp 29 mm mierzony w poziomie to 29 · √(1 + 0,12²) = 29,2 mm.
    const model = zmieniony((p) => ({ ...p, przekroj: PRZEKROJE_DOMYSLNE.trapezowy }));
    const punkty = osieStrzemienia(model, 8, 2).flat();
    const skrajne = (y: number) => Math.max(...punkty.filter((q) => Math.abs(q.y - y) < 0.013).map((q) => q.z)) * 1000;
    expect(skrajne(0.029 + 0.012)).toBeCloseTo(120 + 0.12 * 41 - 29.2, 0);
    expect(skrajne(0.471 - 0.012)).toBeCloseTo(120 + 0.12 * 459 - 29.2, 0);
  });
  it('zbrojenie półek obejmuje każdą półkę na całej długości, a proste pręty leżą przy zewnętrznej krawędzi', () => {
    const zPolkami = (zamkniete: boolean) => zbrojeniePolek(zmieniony((p) => ({
      ...p, przekroj: PRZEKROJE_DOMYSLNE.dwuteowy, zbrojenie: { ...p.zbrojenie, polki: { srednica: 8, rozstaw: 200, zamkniete } },
    })))!;
    const zamkniete = zPolkami(true);
    expect(zamkniete.x).toHaveLength(30);
    // Dolna półka 500 × 180, górna 500 × 150 pod wierzchem na 900 mm, otulina 25 i pół średnicy.
    const zakres = (os: { y: number }[]) => [Math.min(...os.map((q) => q.y)), Math.max(...os.map((q) => q.y))].map((v) => Math.round(v * 1000));
    expect(zamkniete.osie.map(zakres)).toEqual([[29, 151], [779, 871]]);
    expect(zPolkami(false).osie.map(zakres)).toEqual([[29, 29], [871, 871]]);
    expect(zbrojeniePolek(zbudujModel(nowyProjekt()))).toBeNull();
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
  it('rysa kończy się przed osią obojętną, a bez zarysowania jej nie ma', () => {
    const { dane } = przyklad();
    // Oś 350 mm od spodu, rysa sięga 0,9 tej wysokości. Reguła W2: przy strefie ściskanej 0,3 h wychodzi 0,63 h.
    expect(probka(dane, 6, 2, 1, 3)).toBeCloseTo(0.9 * 0.35, 5);
    expect(probka(dane, 6, 2, 1, 0.5)).toBe(0);
    expect(probka(dane, 6, 1, 2, 3)).toBeCloseTo(0.35, 5);
    expect(probka(dane, 6, 1, 2, 0.5)).toBe(-1);
  });
  it('podaje kierunek rysy ukośnej tylko tam, gdzie jest, i kąt skręcenia w radianach', () => {
    const { dane } = przyklad();
    expect(probka(dane, 6, 3, 1, 0.5)).toBe(1);
    expect(probka(dane, 6, 3, 1, 3)).toBe(0);
    // Bez momentu skręcającego nie ma spirali.
    expect(probka(dane, 6, 3, 2, 0.5)).toBe(0);
    expect(probka(dane, 6, 0, 3, 3)).toBeCloseTo(0.006, 5);
  });
  it('nie przepuszcza NaN ani nieskończoności na kartę graficzną', () => {
    const { model, pola } = przyklad();
    const dane = utworzPola(model, pola, Float64Array.from(model.x, (x) => (x < 3 ? Number.POSITIVE_INFINITY : Number.NaN)));
    expect(dane.every(Number.isFinite)).toBe(true);
    expect(dane).toHaveLength(KOLUMNY * WIERSZE * 4);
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
  it('mieści obciążenie obok belki, a ściana nie zasłania miejsca, w którym belka jest zamocowana', () => {
    const model = zbudujModel(PRZYKLADY.find((p) => p.id === 'B3')!.projekt);
    const { pozycja, cel } = kadrWidoku('start', model, 2, false, 1080, 850);
    const kamera = new PerspectiveCamera(KAT_WIDZENIA, 1080 / 850, 0.01, 1000);
    kamera.position.copy(pozycja);
    kamera.lookAt(cel);
    kamera.updateMatrixWorld();
    for (const { x1, x2, y, z, h1 } of rozstawWyposazenie(model).pasy) {
      for (const p of [x1, x2].flatMap((x) => [y, y + h1].map((q) => new Vector3(x, q, z).project(kamera)))) expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1);
    }
    // Ściana wystaje przed belkę o 0,2 wysokości, więc zasłania 0,2·h·tan(kąta patrzenia). Ma to być najwyżej ósma część wysokości.
    const wzdluz = (4.2 - pozycja.x) / (0.15 - pozycja.z);
    expect(0.2 * 0.5 * Math.abs(wzdluz)).toBeLessThan(0.5 / 8);
  });
  it('długi rząd obciążeń, z których każde zachodzi na następne, stoi w dwóch poziomach, a nie w schodach', () => {
    const p = projektStartowy();
    const obciazenia = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, nazwa: '', dzialanie: 'G', rodzaj: 'liniowe', x1: i * 5, x2: i * 5 + 8, q1: 10, q2: 10, mimosrod: 0 }) as const);
    const { pasy } = rozstawWyposazenie(zbudujModel({ ...p, belka: { ...p.belka, dlugosc: 60, podpory: p.belka.podpory.map((q, i) => ({ ...q, x: i * 60 })) }, obciazenia }));
    expect(new Set(pasy.map((q) => q.y.toFixed(6))).size).toBe(2);
    for (const a of pasy) for (const b of pasy) if (a !== b && a.x1 < b.x2 && b.x1 < a.x2) expect(a.y >= b.y + b.h1 || b.y >= a.y + a.h1).toBe(true);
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
  // Skręcona o 0,12 rad na prawym końcu, czyli tak, jak wygląda belka balkonowa po powiększeniu.
  const cel = (ciecie = BEZ_CIECIA): Cel => ({ model, obraz: { dane, skala: 20, skret: 10, rozpad: null }, ciecie, strzemiona, elementy: rozstawWyposazenie(model).elementy });
  const kamera = kadrWidoku('start', model, 3, false, 820, 450).pozycja;
  const traf = (c: Cel, p: Vector3) => {
    const na = odksztalc(c, p);
    return trafBelke(c, new Ray(kamera.clone(), na.sub(kamera).normalize()), 0.001);
  };

  it.each([0.62, 2.13, 3.28, 4.31])('trafia w przedni pręt dolny w x = %f mimo powiększonego ugięcia i skręcenia', (x) => {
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
