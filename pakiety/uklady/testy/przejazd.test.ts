import { analizuj, mnoznikiOdniesienia, projektStartowy, type Obciazenie, type SprawdzenieRachunku } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import {
  miejscePreta, obwiedniaRamy, policzBelkeUkladu, policzKonstrukcje, ramaWKombinacjach, RUCHY, skladKombinacji, skrajnaNaPrecie, skrajnaWMiejscu, stanTeraz, ukladZBelki, wykresPreta, zUklad, type ObciazenieUkladu, type SilaPreta, type Uklad,
} from '../src/index.ts';
import { losowe, p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from './pomoc.ts';

type Pojazd = Extract<ObciazenieUkladu, { rodzaj: 'pojazd' }>;

const L = 6;

const P = 100;

const wozek = (reszta: Partial<Pojazd> = {}): Pojazd => ({ id: 'wozek', przypadek: 'wozek', rodzaj: 'pojazd', prety: ['AB'], x: 1, przejazd: true, osie: [{ dx: 0, P }], ...reszta });

const zPojazdami = (u: Uklad, pojazdy: readonly Pojazd[], grupa?: string): Uklad => zUklad.parse({
  ...u, obciazenia: [...u.obciazenia, ...pojazdy],
  przypadki: [...u.przypadki, { id: 'wozek', nazwa: 'Wózek', dzialanie: 'F', ...(grupa !== undefined && { grupa }) }],
});

const BELKA = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')] });

const PORTAL = uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 5, 4), w('D', 12, 4), w('E', 12, 0, UTWIERDZENIE)],
  prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D'), p('DE', 'D', 'E')],
});

const NA_RYGLU = { prety: ['BC', 'CD'], osie: [{ dx: 0, P: 60 }, { dx: 2.7, P: 90 }] };

function policzona(u: Uklad) {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error(r.uwagi.map((q) => q.tresc).join(' '));

  return r;
}

const skrajne = (u: Uklad, sila: SilaPreta, nr = 0) => ([1, -1] as const).map((znak) => skrajnaNaPrecie(policzona(u), 'charakterystyczna', sila, nr, znak).wartosc);

describe('przejazd pojazdu po belce swobodnie podpartej, ze wzorów', () => {
  it('jedna oś daje PL/4 w środku i P przy podporze', () => {
    const u = zPojazdami(BELKA, [wozek()]);

    expect(skrajne(u, 'M')[0]).toBeCloseTo((P * L) / 4, 6);
    expect(skrajne(u, 'V')[0]).toBeCloseTo(P, 1);
    expect(skrajne(u, 'V')[1]).toBeCloseTo(-P, 1);
  });

  it.each([0.5, 1, 1.5, 2.4, 4.77])('moment %s m od podpory to Px(L - x)/L, a między położeniami pojazdu najwyżej 1,3%% mniej', (x) => {
    const r = policzona(zPojazdami(BELKA, [wozek()]));
    const zeWzoru = (P * x * (L - x)) / L;
    const { wartosc } = skrajnaWMiejscu(r, 'charakterystyczna', 'M', miejscePreta(r, 0, x), 1);

    expect(wartosc / zeWzoru).toBeGreaterThan(0.987);
    expect(wartosc).toBeLessThanOrEqual(zeWzoru + 1e-6);
  });

  it.each([0.8, 1.5, 2.6])('dwie równe osie co %s m dają P(2L - c)²/8L', (c) => {
    const [najwiekszy = 0] = skrajne(zPojazdami(BELKA, [wozek({ osie: [{ dx: 0, P }, { dx: c, P }] })]), 'M');
    const zeWzoru = (P * (2 * L - c) ** 2) / (8 * L);

    expect(najwiekszy / zeWzoru).toBeGreaterThan(0.998);
    expect(najwiekszy).toBeLessThanOrEqual(zeWzoru + 1e-6);
  });
});

const nosnosc = (lista: readonly Pick<SprawdzenieRachunku, 'id' | 'grupa' | 'wytezenie'>[]) => new Map(lista.flatMap((s) => (s.grupa === 'nosnosc' && s.wytezenie > 0.05 ? [[s.id, s.wytezenie] as const] : [])));

it('belka z przejazdem ma w ramie te same warunki nośności co policzona sama', () => {
  const start = projektStartowy();
  const pojazd: Obciazenie = { id: 'v', nazwa: 'Wózek', dzialanie: 'F', rodzaj: 'pojazd', x: 0, przejazd: true, osie: [{ dx: 0, P: 40 }, { dx: 1.7, P: 60 }] };
  const belka = { ...start, obciazenia: [...start.obciazenia, pojazd] };
  const u = ukladZBelki(belka);
  const zRamy = policzBelkeUkladu(u, wymagane(u.elementy?.[0], 'belka').id);
  const sama = analizuj(belka);

  if (!zRamy.ok || !sama.ok) throw new Error('Belka stoi.');

  const [ramy, belki] = [nosnosc(zRamy.sprawdzenia), nosnosc(sama.analiza.sprawdzenia)];

  expect(belki.size).toBeGreaterThan(2);
  expect([...ramy.keys()]).toEqual([...belki.keys()]);

  for (const [id, wytezenie] of belki) expect(Math.abs(wymagane(ramy.get(id), id) / wytezenie - 1), id).toBeLessThan(0.013);
});

it('żadne z losowych położeń pojazdu na ryglu nie wychodzi poza obwiednię, a skrajne ją wypełniają', () => {
  const r = losowe(21);
  const obwiednia = obwiedniaRamy(policzona(zPojazdami(PORTAL, [wozek(NA_RYGLU)])), 'charakterystyczna', ['M']);
  const wypelnienie = new Map<number, number>();

  for (let i = 0; i < 300; i++) {
    const wynik = policzKonstrukcje(zPojazdami(PORTAL, [wozek({ ...NA_RYGLU, przejazd: false, x: r.miedzy(-2.6, 11.9) })]));

    if (!wynik.ok) throw new Error('Rama stoi.');

    for (const { nr, sily } of obwiednia.prety) {
      const { min, max } = wymagane(sily.M, 'obwiednia momentów');
      const [najmniejszy, najwiekszy] = [Math.min(...min), Math.max(...max)];
      const wykres = wykresPreta(wynik, stanTeraz(wynik), nr).sily.M;
      const zapas = 0.01 * Math.max(-najmniejszy, najwiekszy);

      expect(Math.max(...wykres)).toBeLessThan(najwiekszy + zapas);
      expect(Math.min(...wykres)).toBeGreaterThan(najmniejszy - zapas);
      wypelnienie.set(nr, Math.max(wypelnienie.get(nr) ?? 0, Math.max(...wykres) / najwiekszy));
    }
  }

  for (const udzial of wypelnienie.values()) expect(udzial).toBeGreaterThan(0.97);
});

describe('kombinacje z przejazdem', () => {
  it('działa najwyżej jedno położenie, a opis mówi, które', () => {
    const r = policzona(zPojazdami(BELKA, [wozek()]));
    const { kombinacja } = skrajnaNaPrecie(r, 'sgn', 'M', 0, 1);

    const wozka = kombinacja.mnozniki.filter((c, k) => c !== 0 && r.opis[k]?.zrodlo.id === 'wozek');

    expect(wozka).toEqual([1.5]);
    expect(skladKombinacji(r, kombinacja).filter((s) => s.przypadek === 'wozek')).toEqual([{ przypadek: 'wozek', nazwa: 'Wózek', mnoznik: 1.5, prety: null, pojazdyM: [L / 2] }]);
  });

  it('dwa pojazdy jednego schematu jeżdżą niezależnie, więc mogą spotkać się w środku', () => {
    const dwa = zPojazdami(BELKA, [wozek(), wozek({ id: 'drugi' })]);

    expect(skrajne(dwa, 'M')[0]).toBeCloseTo((2 * P * L) / 4, 6);
    expect(skrajne(dwa, 'M')[1]).toBeCloseTo(0, 9);
  });

  it('drugi przejazd w schemacie, który działa na zmianę z innymi, nie da się wpisać', () => {
    expect(() => zPojazdami(BELKA, [wozek(), wozek({ id: 'drugi' })], 'ruch')).toThrow('Przenieś drugi pojazd do osobnego schematu');
    expect(() => zPojazdami(BELKA, [wozek(), wozek({ id: 'drugi', przejazd: false })], 'ruch')).not.toThrow();
  });

  it('siły w bok działają w obie strony także wtedy, gdy pojazd stoi', () => {
    const przestrzenna = { ...PORTAL, ruchy: [...RUCHY] };
    const u = zPojazdami(przestrzenna, [wozek({ ...NA_RYGLU, przejazd: false, x: 2, poziome: { H: 10, ramie: 0 } })]);
    const [wPrzod = 0, wTyl = 0] = skrajne(u, 'Mbok', 0);

    expect(wPrzod).toBeGreaterThan(1);
    expect(wPrzod).toBeCloseTo(-wTyl, 6);
  });

  it('ugięcie po latach bierze pojazd tylko tam, gdzie stoi, a nie we wszystkich położeniach naraz', () => {
    const { przypadki } = policzona(zPojazdami(BELKA, [wozek()]));
    const mnozniki = mnoznikiOdniesienia(przypadki, 'poLatach');

    expect([...mnozniki].filter((c, k) => c !== 0 && przypadki[k]?.dzialanie === 'F')).toEqual([0.6]);
  });
});

const stoi = (x: number): Uklad => zPojazdami(BELKA, [wozek({ przejazd: false, x, osie: [{ dx: 0, P }, { dx: 3, P }] })]);

describe('pojazd, który stoi', () => {
  it('oś za końcem pręta go nie obciąża i rachunek niczego nie pomija', () => {
    const wynik = policzKonstrukcje(stoi(L / 2 + 0.5));

    expect(wynik.ok && wynik.obciazenia.pominiete).toEqual([]);
    expect(skrajne(stoi(L / 2 + 0.5), 'M')[0]).toBeCloseTo((P * (L / 2 + 0.5) * (L / 2 - 0.5)) / L, 6);
  });

  it('w całości poza prętem nie da się wpisać', () => {
    expect(() => stoi(L + 1)).toThrow('stoi w całości poza prętem');
  });
});
