import { describe, expect, it, vi } from 'vitest';
import { KIERUNKI_KAMERY, PIERWSZA, rzut, type Kamera } from '../src/kamera/rzut.ts';
import { OSIE_XYZ, WZDLUZ_OSI, WZDLUZ_OSI_OBROCONE } from '../src/kamera/osie.ts';
import { krokSiatki, linieSiatki, pikseliNaPlaszczyznie, type OpisSiatki } from '../src/siatka/linie.ts';
import { przelaczSiatke, ustawDomyslna, ustawRozstaw, useSiatka, widacSiatke, zapamietana } from '../src/siatka/stan.ts';
import { dodajPret, pustyUklad, type Os } from '@strzemie/edycja/uklad';
import { traf, type Warunki } from '../src/uklad/przyciaganie.ts';
import { naZwPionie } from '../../../pakiety/wymiana/src/osie.ts';

const POLE = { x0: 320, x1: 1440, y0: 0, y1: 844 };

const ZAKRES = { x: [-2, 8], y: [0, 4], z: [-6, 2] } as const;

const kamera = (strona: keyof typeof KIERUNKI_KAMERY, s: number): Kamera => ({ ...PIERWSZA, ...KIERUNKI_KAMERY[strona], s, srodek: { x: 0, y: 0, z: 0 }, cx: 700, cy: 500 });

const siatka = (k: Kamera, os: Os, podany: number | null = null, reszta: Partial<OpisSiatki> = {}) =>
  linieSiatki({ k, plaszczyzna: { os, wartosc: 0 }, zakres: ZAKRES, poczatek: { x: 0, y: 0, z: 0 }, pole: POLE, rozstaw: { podany, dotyk: false }, ...reszta });

const warunki: Warunki = { dotyk: false, od: null, blokada: null, plaszczyzna: null, poziom: { x: 0, y: 0, z: 0 } };

const odcinki = (d: string): [number, number, number, number][] => [...d.matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);

const odKreski = ([x, y]: readonly [number, number], [a, b, c, d]: readonly [number, number, number, number]): number => {
  const [dx, dy] = [c - a, d - b];

  return Math.abs((x - a) * dy - (y - b) * dx) / Math.hypot(dx, dy);
};

describe('gęstość', () => {
  it('przy każdym przybliżeniu kreski stoją co 18 do 60 px, więc siatka ani nie zlewa się, ani nie znika', () => {
    for (let s = 0.9; s < 1500; s *= 1.07) {
      const px = krokSiatki(s, { podany: null, dotyk: false }) * s;

      expect(px, `${s} px na metr`).toBeGreaterThanOrEqual(18);
      expect(px, `${s} px na metr`).toBeLessThan(18 * 5.01);
    }
  });
  it('wpisany rozstaw zostaje krokiem kursora, a z daleka widać co drugą albo co piątą kreskę', () => {
    expect(krokSiatki(60, { podany: 0.6, dotyk: false })).toBe(0.6);
    expect(siatka(kamera('bok', 60), 'z', 0.6).krok).toBe(0.6);
    expect(siatka(kamera('bok', 8), 'z', 0.6).krok).toBeCloseTo(1.2);
  });
});

describe('kreski i liczby mówią prawdę', () => {
  it.each([['bok', 'z', 'x'], ['przod', 'x', 'z'], ['gora', 'y', 'x']] as const)('%s: liczba stoi przy swojej kresce', (strona, os, pozioma) => {
    const k = kamera(strona, 47);
    const { grube, liczby } = siatka(k, os);
    const gorne = liczby.filter((l) => l.kotwica === 'middle');

    expect(gorne.length).toBeGreaterThan(3);

    for (const { x, tekst } of gorne) {
      const v = Number(tekst.replace(',', '.').replace('−', '-'));
      const [ex] = rzut(k)({ x: 0, y: 0, z: 0, [pozioma]: pozioma === 'z' ? -v : v });

      expect(ex).toBeCloseTo(x, 0);
      expect(odcinki(grube).some(([a, , c]) => Math.abs(a - ex) < 0.1 && a === c)).toBe(true);
    }
  });
  it('kursor na pustej kartce staje na przecięciu narysowanych kresek, z każdej strony i przy wpisanym rozstawie', () => {
    for (const podany of [null, 0.7]) {
      ustawRozstaw(podany);

      for (const strona of ['bok', 'przod', 'gora', 'start'] as const) for (const s of [33, 60, 110]) {
        const k = kamera(strona, s);

        for (const gdzie of [[611, 402], [845, 333], [702.5, 498]] as const) {
          const cel = traf(pustyUklad(), k, gdzie, warunki)!;
          const os: Os = strona === 'przod' ? 'x' : strona === 'bok' ? 'z' : 'y';
          const { drobne, grube } = siatka(k, os, podany, { zakres: { x: [-30, 30], y: [-30, 30], z: [-30, 30] } });
          const blisko = odcinki(drobne + grube).filter((q) => odKreski(rzut(k)(cel), q) < 0.2);

          expect(blisko.length, `${strona}, ${s}, ${podany}`).toBeGreaterThanOrEqual(2);
        }
      }
    }

    ustawRozstaw(null);
  });
  it('z ukosa kreski liczą się od skrótu osi, więc na podłodze nie zlewają się w szarą plamę', () => {
    const k = kamera('start', 60);

    expect(siatka(k, 'y').krok * pikseliNaPlaszczyznie(k, 'y')).toBeGreaterThanOrEqual(18);
  });
  it('płaszczyzna widziana z krawędzi nie ma siatki', () => {
    expect(siatka(kamera('bok', 60), 'y').grube).toBe('');
  });
});

it('węzeł i pręt wygrywają z siatką', () => {
  const { u } = dodajPret(pustyUklad(), { x: 0.13, y: 0, z: 0 }, { x: 0.13, y: 3.37, z: 0 }, false);
  const k = kamera('bok', 60);
  const [x, y] = rzut(k)({ x: 0.13, y: 3.37, z: 0 });

  expect(traf(u, k, [x + 9, y - 7], warunki)).toMatchObject({ x: 0.13, y: 3.37, wezel: u.wezly[1]!.id });
  expect(traf(u, k, [x + 6, y + 60], warunki)).toMatchObject({ x: 0.13, pret: u.prety[0]!.id });
});

const zapisano = (tekst: string | null) => {
  vi.stubGlobal('localStorage', { getItem: () => tekst });

  return zapamietana();
};

describe('pamięć', () => {
  it('czyta tylko to, co ma sens', () => {
    expect(zapisano(null)).toEqual({ widac: null, rozstaw: null });
    expect(zapisano('{"widac":true,"rozstaw":0.6}')).toEqual({ widac: true, rozstaw: 0.6 });
    expect(zapisano('{"widac":"tak","rozstaw":-2}')).toEqual({ widac: null, rozstaw: null });
    expect(zapisano('{')).toEqual({ widac: null, rozstaw: null });
    expect(zapisano('null')).toEqual({ widac: null, rozstaw: null });
    vi.unstubAllGlobals();
  });
  it('dopóki nikt nie wybrał, siatka stoi przy pustej kartce, a wybór wygrywa z tym na stałe', () => {
    useSiatka.setState({ widac: null });
    ustawDomyslna(true);
    expect(widacSiatke(useSiatka.getState())).toBe(true);
    przelaczSiatke();
    expect(widacSiatke(useSiatka.getState())).toBe(false);
    ustawDomyslna(false);
    przelaczSiatke();
    expect(widacSiatke(useSiatka.getState())).toBe(true);
    useSiatka.setState({ widac: null, domyslnie: false });
  });
});

describe('osie', () => {
  it('X, Y i Z znaczą to samo co w pliku dla Robota i SAF', () => {
    const jednostki = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

    for (const { litera, kierunek: { x, y, z } } of OSIE_XYZ) expect(naZwPionie([x, y, z]).map((v) => v + 0)).toEqual(jednostki[litera]);
  });
  it('klik w oś ustawia widok, w którym patrzy się wzdłuż niej', () => {
    for (const { os, kierunek } of OSIE_XYZ) {
      const wprost = kamera(WZDLUZ_OSI[os], 60);
      const obrocony = { ...kamera(WZDLUZ_OSI_OBROCONE[os], 60) };

      const dlugosc = (k: Kamera) => {
        const [a, b] = [rzut(k)({ x: 0, y: 0, z: 0 }), rzut(k)(kierunek)];

        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      };

      expect(dlugosc(wprost)).toBeCloseTo(0);
      expect(dlugosc({ ...obrocony, az: obrocony.az - Math.PI / 2 })).toBeCloseTo(0);
    }
  });
});
