import { describe, expect, it } from 'vitest';
import { PROFILE } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { przekrojStalowy, type PrzekrojStalowy } from '@strzemie/stal';
import { elementyStalowe, GOTOWE, OGRANICZENIA, policzBelkeStalowa, policzUklad, ramaWKombinacjach, STAL, zbudujGotowy, zUklad, type PretStalowyUkladu, type PrzekrojUkladu, type Uklad, type WiezyWezla } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { losowyUklad } from './losowy-uklad.ts';
import { losowe } from './pomoc.ts';

const E_MPA = 210_000;

const zTablic = (nazwa: string): PrzekrojStalowy => wymagane(przekrojStalowy(nazwa) ?? undefined, `profil ${nazwa}`);

function wDokumencie(p: PrzekrojStalowy, id = p.nazwa): PrzekrojUkladu {
  return { id, rodzaj: 'wlasny', nazwa: p.nazwa, A: p.A / 100, I: p.Iy / 1e4, Ibok: p.Iz / 1e4, J: p.It / 1e4, h: p.h, b: p.b };
}

const PROFILE_PRETOW = [...PROFILE.values()].flatMap(({ nazwa, seria }) => (seria === 'LR' || seria === 'LN' ? [] : [nazwa]));

const NIETYPOWE = [
  (id: string) => ({ id, rodzaj: 'kolo', srednica: 60 }), (id: string) => ({ id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 60, h: 120 } }),
  (id: string) => ({ id, rodzaj: 'wlasny', nazwa: 'Blachownica', A: 120, I: 60_000, Ibok: 4000, J: 60, h: 600, b: 250 }),
] as const satisfies readonly ((id: string) => PrzekrojUkladu)[];

function zeStali(u: Uklad, r: ReturnType<typeof losowe>): Uklad {
  const przekroje = u.przekroje.map(({ id }) => (r.los() < 0.15 ? r.z(NIETYPOWE)(id) : wDokumencie(zTablic(r.z(PROFILE_PRETOW)), id)));

  return zUklad.parse({ ...u, elementy: undefined, materialy: [STAL], przekroje, prety: u.prety.map((p) => ({ ...p, material: STAL.id })) });
}

function wyniki(u: Uklad): { id: string; wytezenia: readonly number[] | string }[] {
  return elementyStalowe(u).map(({ id }) => {
    const w = policzBelkeStalowa(u, id);

    return { id, wytezenia: w.ok ? w.sprawdzenia.map((s) => s.wytezenie) : w.uwagi.map((q) => q.tresc).join(' ') };
  });
}

const maLiczby = (w: ReturnType<typeof wyniki>[number]): boolean => Array.isArray(w.wytezenia) && w.wytezenia.length > 0 && w.wytezenia.every((v) => Number.isFinite(v) && v >= 0);

function policzony(u: Uklad, pret: string): PretStalowyUkladu {
  const element = wymagane(elementyStalowe(u).find((e) => e.prety.includes(pret)), `element pręta ${pret}`);
  const w = policzBelkeStalowa(u, element.id);

  if (!w.ok || w.rodzaj !== 'dowolna') throw new Error(`Pręt ${pret} nie ma wyniku.`);

  return w;
}

describe('każdy pręt stalowy w ramie i kratownicy ma liczbę wykorzystania', () => {
  const rodzaje = [
    ['rama płaska', 10, (i: number) => losowaRama(i)], ['rama płaska z obwiednią', 5, (i: number) => losowaRama(100 + i, {})],
    ['układ w przestrzeni', 25, (i: number) => losowyUklad(i, { przestrzen: true })], ['układ płaski', 25, (i: number) => losowyUklad(200 + i, { przestrzen: false })],
    ['kratownica płaska', 25, (i: number) => losowyUklad(400 + i, { przestrzen: false, kratownica: true })], ['kratownica w przestrzeni', 25, (i: number) => losowyUklad(600 + i, { przestrzen: true, kratownica: true })],
  ] as const;

  it.each(rodzaje)('%s: losowe profile ze wszystkich serii, przekroje pełne i własne', (_, ile, zbuduj) => {
    const r = losowe(77);
    let policzonych = 0;

    for (let i = 0; i < ile; i++) {
      const u = zeStali(zbuduj(i), r);
      const rama = ramaWKombinacjach(u);

      if (!policzUklad(u).ok || !rama.ok || rama.rama.obciazenia.pominiete.length > 0) continue;
      const w = wyniki(u);
      policzonych += w.length;
      expect(elementyStalowe(u).flatMap((e) => e.prety).toSorted()).toEqual(u.prety.map((p) => p.id).toSorted());
      expect(w.filter((q) => !maLiczby(q)), `${i}, ${u.nazwa}`).toEqual([]);
    }

    expect(policzonych).toBeGreaterThan(ile);
  });

  it.each(Object.keys(GOTOWE).flatMap((id) => (Object.hasOwn(GOTOWE, id) ? [id] : [])))('gotowy układ %s ze stali nie ma ani jednej odmowy', (id) => {
    const wzor = Object.entries(GOTOWE).find(([k]) => k === id)?.[0];
    const u = zeStali(zbudujGotowy(wymagane((['ramaPortalowa', 'ramaWielopietrowa', 'kratownica', 'ruszt'] as const).find((k) => k === wzor), id)), losowe(5));

    expect(wyniki(u).filter((q) => !maLiczby(q))).toEqual([]);
  });

  it('pręt bez wysokości przekroju mówi, co wpisać, a pręt z samą sztywnością nie udaje stalowego', () => {
    const u = zbudujGotowy('kratownica');
    const bezWysokosci = zUklad.parse({ ...u, przekroje: u.przekroje.map((p) => ({ id: p.id, rodzaj: 'wlasny', A: 20, I: 300 })) });
    const naLiterach = zUklad.parse({ ...u, przekroje: u.przekroje.map((p) => ({ id: p.id, rodzaj: 'sztywnosc', EA: 1e5 })) });

    expect(new Set(wyniki(bezWysokosci).map((w) => w.wytezenia))).toEqual(new Set(['Przekrój ma pole i momenty bezwładności, ale nie ma wysokości. Wpisz h, a program policzy, czy pręt wytrzyma.']));
    expect(elementyStalowe(naLiterach)).toEqual([]);
  });
});

const [TAK, NIE] = ['zablokowany', 'wolny'] as const;

const przegub = { x: TAK, y: TAK, z: TAK, wokolX: TAK, wokolY: TAK, wokolZ: NIE } as const satisfies WiezyWezla;

const portal = (h: number, stopy: WiezyWezla): Uklad => zUklad.parse({
  rodzaj: 'uklad', wersja: 2, nazwa: 'Portal', ruchy: [...OGRANICZENIA.plaski], materialy: [STAL],
  przekroje: [wDokumencie(zTablic('HEB 200')), { id: 'sztywny', rodzaj: 'wlasny', A: 1e4, I: 1e8, h: 2000, b: 500 }],
  wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: stopy } }, { id: 'B', x: 0, y: h, z: 0 }, { id: 'C', x: 5, y: h, z: 0 }, { id: 'D', x: 5, y: 0, z: 0, podpora: { wiezy: stopy } }],
  prety: [['AB', 'A', 'B', 'HEB 200'], ['BC', 'B', 'C', 'sztywny'], ['CD', 'C', 'D', 'HEB 200']].map(([id, od, dokad, przekroj]) => ({ id, od, do: dokad, przekroj, material: STAL.id })),
  przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G' }], obciazenia: ['B', 'C'].map((wezel) => ({ id: wezel, przypadek: 'P', rodzaj: 'silaWezla', wezel, P: 300 })),
});

describe('długość wyboczeniowa słupa bierze się ze stateczności całej ramy', () => {
  const { Iy } = zTablic('HEB 200');

  it.each([['przegubowe', przegub, 2], ['utwierdzone', { ...przegub, wokolZ: TAK }, 1]] as const)('stopy %s i sztywny rygiel: N_cr,y jak dla długości %s', (_, stopy, mu) => {
    const h = 4;
    const { statecznosc } = policzony(portal(h, stopy), 'AB').wynik;

    expect(statecznosc.wPionie.Ncr / ((Math.PI ** 2 * E_MPA * Iy) / (mu * h * 1000) ** 2)).toBeCloseTo(1, 2);
  });
});

it('pręt kratownicy: ściskany krzyżulec z równowagi węzła, wyboczenie na długości między węzłami', () => {
  const p = zTablic('RK 80x80x5');
  const [a, h, P] = [3, 4, 100];

  const u = zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa: 'Trójkąt', ruchy: [...OGRANICZENIA.plaski], materialy: [STAL], przekroje: [wDokumencie(p)],
    wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: przegub } }, { id: 'B', x: 2 * a, y: 0, z: 0, podpora: { wiezy: { ...przegub, x: NIE } } }, { id: 'C', x: a, y: h, z: 0 }],
    prety: [['AC', 'A', 'C'], ['BC', 'B', 'C'], ['AB', 'A', 'B']].map(([id, od, dokad]) => ({ id, od, do: dokad, przekroj: p.nazwa, material: STAL.id, praca: 'osiowa' })),
    przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G' }], obciazenia: [{ id: 'c', przypadek: 'P', rodzaj: 'silaWezla', wezel: 'C', P }],
  });

  const N = (1.35 * P * 5) / (2 * h);
  const lambda = Math.sqrt((p.A * 235) / ((Math.PI ** 2 * E_MPA * p.Iy) / 5000 ** 2));
  const fi = 0.5 * (1 + 0.21 * (lambda - 0.2) + lambda ** 2);
  const nosnosc = (p.A * 235) / (fi + Math.sqrt(fi ** 2 - lambda ** 2)) / 1000;
  const wyboczenie = policzony(u, 'AC').sprawdzenia.find((s) => s.id === 'stal-wyboczenie');

  expect(wyboczenie?.wartosc).toBeCloseTo(N, 6);
  expect(wyboczenie?.granica).toBeCloseTo(nosnosc, 1);
  expect(policzony(u, 'AB').sprawdzenia.map((s) => s.id)).not.toContain('stal-wyboczenie');
});
