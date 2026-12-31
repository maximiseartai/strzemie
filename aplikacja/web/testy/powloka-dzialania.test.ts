import { describe, expect, it } from 'vitest';
import { RODZAJE_PODPOR, analizuj, nowyProjekt, PRZYKLADY, projektStartowy, zapasBelki, type Obciazenie, type Podpora, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import { dlugoscZaLicem as wedlugSilnika } from '../../../pakiety/silnik/src/sgn/zakotwienie-podpory.ts';
import { dlugoscZaLicem } from '../src/dane/opisy.ts';
import { coZmienic, maDzialanie, przyczyna } from '../src/powloka/dzialania.ts';
import { przyjete, przyjeteZdecydowalo } from '../src/powloka/przyjete.ts';
import { odpowiedz, opisZapasu, warunkiBelki } from '../src/powloka/werdykt.ts';

const wynik = (p: Projekt) => {
  const w = analizuj(p);

  if (!w.ok) throw new Error('Belka z testu ma się dać policzyć.');

  return w;
};

const policz = (p: Projekt) => wynik(p).analiza;

const podpora = (id: string, x: number, z: Partial<Podpora> = {}): Podpora => ({ id, x, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0, ...z });

const liniowe = (dzialanie: Obciazenie['dzialanie'], q: number, L: number): Obciazenie => ({ id: `q-${dzialanie}`, nazwa: `q ${dzialanie}`, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

function belka(L: number, podpory: Podpora[], obciazenia: Obciazenie[], z: Partial<Projekt> = {}): Projekt {
  const p = nowyProjekt();
  const pret = { warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L };

  return {
    ...p, belka: { dlugosc: L, podpory }, obciazenia,
    zbrojenie: { ...p.zbrojenie, prety: [{ id: 'dol', polozenie: 'dol', ...pret }, { id: 'gora', polozenie: 'gora', ...pret }], strzemiona: [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }] },
    ...z,
  };
}

const przyklad = (id: string) => PRZYKLADY.find((p) => p.id === id)!.projekt;

const unoszona = belka(9, [podpora('A', 0), podpora('B', 3), podpora('C', 9)], [liniowe('G', 5, 9), liniowe('A', 20, 9)]);

const tarcza = belka(1.5, [podpora('A', 0), podpora('B', 1.5)], [liniowe('G', 300, 1.5)], { przekroj: { ksztalt: 'prostokat', b: 300, h: 1200 } });

const miazdzona = belka(6, [podpora('A', 0), podpora('B', 6)], [liniowe('G', 400, 6)], { przekroj: { ksztalt: 'prostokat', b: 200, h: 400 } });

const zPozarem: Projekt = { ...projektStartowy(), pozar: { wymagana: 120, strony: 'trzy', kruszywo: 'krzemionkowe', stalNaZimno: null, wilgotnosc: 1.5, oslona: 0 } };

const dwuteowa: Projekt = belka(12, [podpora('A', 0), podpora('B', 12)], [{ ...liniowe('G', 30, 12), mimosrod: 200, poziom: 'dolna_polka' } as Obciazenie], {
  przekroj: { ksztalt: 'dwuteowy', h: 900, bw: 180, bg: 500, hg: 150, bd: 500, hd: 180, skosG: 0, skosD: 0 },
});

const skrecana: Projekt = {
  ...nowyProjekt(), przekroj: { ksztalt: 'teowy', bw: 250, h: 600, bf: 1000, hf: 120, polka: 'gora' },
  zbrojenie: { ...nowyProjekt().zbrojenie, polki: { srednica: 10, rozstaw: 200, zamkniete: true } },
  obciazenia: [{ id: 't', nazwa: 'Skręcanie', dzialanie: 'G', rodzaj: 'skrecajace_liniowe', x1: 0, x2: 6, t1: 10, t2: 10 }],
};

const WSZYSTKIE = [...PRZYKLADY.map((p) => p.projekt), projektStartowy(), unoszona, tarcza, miazdzona, zPozarem, dwuteowa, skrecana];

describe('działanie przy każdym sprawdzeniu', () => {
  it('ma je każde sprawdzenie, które silnik potrafi zwrócić', () => {
    const id = new Set(WSZYSTKIE.flatMap((p) => policz(p).sprawdzenia.map((s) => s.id)));

    // Gdyby lista belek przestała pokrywać silnik, test by niczego nie pilnował.
    for (const rzadkie of ['krzyzulecTarczy', 'siatkaPionowa', 'siatkaPozioma', 'podwieszenie', 'polkaISrodnik', 'rozstawPolek', 'gruboscScianek', 'klasaStali', 'pozar-tablica', 'sgu-boki']) expect(id).toContain(rzadkie);
    expect([...id].filter((i) => !maDzialanie(i))).toEqual([]);
  });

  it('każdy przekroczony warunek ma przyczynę, a przycisk nazwę i miejsce, do którego prowadzi', () => {
    for (const p of WSZYSTKIE) {
      const analiza = policz(p);

      for (const s of analiza.sprawdzenia.filter((q) => q.status === 'przekroczone')) {
        const zmiana = coZmienic(s, p, analiza);
        expect(przyczyna(s, p), s.id).toMatch(/^\p{Lu}.{12,}[^.]$/u);
        expect(przyczyna(s, p), s.id).not.toMatch(/NaN|Infinity|undefined|_|\bfi \d/);
        expect(zmiana.etykieta.length, s.id).toBeGreaterThan(8);
        expect(zmiana.element !== null || zmiana.pole !== null || zmiana.grupa === 'zbrojenie', s.id).toBe(true);
      }
    }
  });

  it('prowadzi tam, gdzie mówi rada silnika, a nie zawsze do prętów', () => {
    const zmiana = (p: Projekt, id: string) => {
      const analiza = policz(p);

      return coZmienic(analiza.sprawdzenia.find((s) => s.id === id)!, p, analiza);
    };

    expect(zmiana(unoszona, 'odrywanie')).toMatchObject({ etykieta: 'Zakotwij podporę A', element: { rodzaj: 'podpora', id: 'A' }, pole: 'podpora.kotwa' });
    expect(zmiana(tarcza, 'krzyzulecTarczy')).toMatchObject({ pole: 'podpora.szerokosc' });
    expect(zmiana(tarcza, 'siatkaPozioma')).toMatchObject({ grupa: 'zbrojenie' });
    expect(zmiana(przyklad('B8'), 'docisk')).toMatchObject({ etykieta: 'Poszerz podporę A', pole: 'podpora.szerokosc' });
    expect(zmiana(przyklad('B8'), 'klasaBetonu')).toMatchObject({ grupa: 'materialy', pole: 'materialy.beton' });
    expect(zmiana(przyklad('B3'), 'zakotwienieWUtwierdzeniu').pole).toBe('podpora.zakotwienie');
  });

  it('gdy zginanie psują za rzadkie strzemiona, przycisk i powód mówią o strzemionach', () => {
    const p = projektStartowy();
    p.przekroj = { ksztalt: 'prostokat', b: 200, h: 500 };
    p.materialy.beton = 'C20/25';
    p.belka.dlugosc = 6;
    p.belka.podpory = p.belka.podpory.slice(0, 2).map((s, i) => ({ ...s, x: 6 * i }));
    p.zbrojenie.prety = ([['dol', 1, 20], ['dol', 2, 20], ['gora', 1, 16]] as const).map(([polozenie, warstwa, srednica], i) => ({ id: `p${i}`, polozenie, warstwa, liczba: 3, srednica, odX: 0, doX: 6 }));
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 250 }];
    p.ciezarWlasny = false;
    p.obciazenia = [{ id: 'g', nazwa: 'g', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 40, q2: 40, mimosrod: 0 }];
    const analiza = policz(p);
    const s = analiza.sprawdzenia.find((q) => q.id === 'zginanie')!;
    expect(s.status).toBe('przekroczone');
    expect(coZmienic(s, p, analiza)).toMatchObject({ etykieta: 'Zmień strzemiona', element: { rodzaj: 'strzemiona', id: 's' } });
    expect(przyczyna(s, p)).toMatch(/strzemiona/);
  });

  it('gdy miażdży się beton, nie każe dokładać strzemion ani prętów', () => {
    const analiza = policz(miazdzona);
    const zle = analiza.sprawdzenia.filter((s) => ['zginanie', 'scinanie'].includes(s.id));
    expect(zle.map((s) => [s.id, s.status])).toEqual([['zginanie', 'przekroczone'], ['scinanie', 'przekroczone']]);
    expect(zle.map((s) => coZmienic(s, miazdzona, analiza).etykieta)).toEqual(['Zmień wymiary', 'Zmień wymiary']);
  });
});

describe('zdanie z odpowiedzią na prawdziwych belkach', () => {
  const zdanie = (p: Projekt) => {
    const w = wynik(p);

    return odpowiedz({ sprawdzenia: w.analiza.sprawdzenia, zapas: zapasBelki(w), pominiete: undefined }).zdanie;
  };

  it('odróżnia belkę, która pęknie, od takiej, która się oderwie, i takiej, która komuś przeszkadza, także gdy jest krótka jak tarcza', () => {
    expect([tarcza, unoszona, przyklad('B8'), przyklad('B1'), projektStartowy()].map(zdanie)).toEqual([
      'Belka wytrzyma, ale rysy będą za szerokie', 'Belka oderwie się od podpory', 'Belka nie wytrzyma', expect.stringMatching(/^Belka wytrzyma, zapas \d+%$/), 'Belka wytrzyma, zapas 37%',
    ]);
    // O ściankach czerwone zdanie jest dopiero wtedy, gdy ktoś powie, że będą.
    const b1 = przyklad('B1');
    expect(zdanie({ ...b1, belka: { ...b1.belka, przyrostGraniczny: 500 } })).toBe('Belka wytrzyma, ale ścianki mogą popękać');
  });
});

describe('wartości przyjęte przez program', () => {
  const s = (p: Projekt, id: string): Sprawdzenie => policz(p).sprawdzenia.find((q) => q.id === id)!;
  it('o ściankach pyta, dopóki nikt o nich nie powie, a pytanie zostaje na liście warunków', () => {
    const p = przyklad('B1');
    const pytanie = s(p, 'sgu-przyrost-1');
    expect(coZmienic(pytanie, p, policz(p))).toMatchObject({ etykieta: 'Podaj, czy będą ścianki', pole: 'belka.przyrostGraniczny' });
    expect(warunkiBelki(policz(p).sprawdzenia).map((q) => q.nazwa)).toContain('Ugięcie po wykonaniu ścianek');
    const podane: Projekt = { ...p, belka: { ...p.belka, przyrostGraniczny: 500 } };
    expect(przyjeteZdecydowalo(s(podane, 'sgu-przyrost-1'), podane)).toBeNull();
    expect(coZmienic(s(podane, 'sgu-przyrost-1'), podane, policz(podane)).etykieta).toBe('Zmień wymiary');
  });
  it('odchyłka otuliny decyduje tylko wtedy, gdy bez niej otulina by wystarczyła', () => {
    const otulina = (mm: number): Projekt => ({ ...projektStartowy(), zbrojenie: { ...projektStartowy().zbrojenie, otulina: mm } });
    // XC1, S4, pręty 20: potrzeba max(20 + 10 − 8, 15 + 10) = 25 mm, a bez odchyłki 15 mm.
    expect(przyjeteZdecydowalo(s(otulina(20), 'otulina'), otulina(20))?.pole).toBe('zbrojenie.odchylkaOtuliny');
    expect(przyjeteZdecydowalo(s(otulina(10), 'otulina'), otulina(10))).toBeNull();
  });
  it('długość prętów za licem podpory jest taka sama jak w silniku', () => {
    for (const q of [podpora('A', 0), podpora('A', 0, { zakotwienie: 700 }), podpora('A', 0, { szerokosc: 400 })]) expect(dlugoscZaLicem(q, 30)).toBe(wedlugSilnika(q, 30));
  });
  it('cement ma znaczenie tylko w młodym betonie', () => {
    const wWieku = (dni: number): Projekt => ({ ...projektStartowy(), srodowisko: { ...projektStartowy().srodowisko, wiekObciazenia: dni } });
    const pola = (p: Projekt) => przyjete(s(p, 'zginanie'), p).map((q) => q.pole);
    expect([pola(wWieku(3)), pola(wWieku(28))]).toEqual([['materialy.cement'], []]);
  });
});

describe('zapas', () => {
  it('mówi, które obciążenia rosną i gdzie belka się podda', () => {
    const p = projektStartowy();
    const { sprawdzenia } = policz(p);
    const z = { mnoznik: 1.37, przyczyna: 'zginanie', x: 2.5875 };
    expect(opisZapasu(z, p, sprawdzenia)).toBe('Wszystkie obciążenia razem z ciężarem belki mogą naraz wzrosnąć o 37%. Potem wyczerpie się zginanie w\u00a0x\u00a0=\u00a02,59\u202fm. Rys i ugięcia ten zapas nie obejmuje.');
    const ciagla = policz(unoszona);
    expect(opisZapasu({ mnoznik: 1.7, przyczyna: 'zginanie', x: 3 }, unoszona, ciagla.sprawdzenia)).toContain('a zmienne stać na najgorszych przęsłach. Potem wyczerpie się zginanie nad\u00a0podporą\u00a0B');
    expect(opisZapasu({ mnoznik: 0.9, przyczyna: 'zginanie', x: 3 }, p, sprawdzenia)).toBeNull();

    const sztywna = sprawdzenia.map((s) => ({ ...s, wytezenie: Math.min(s.wytezenie, 0.5) }));
    expect(opisZapasu(z, p, sztywna)).toMatch(/2,59\u202fm\.$/);
  });
});
