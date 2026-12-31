import { describe, expect, it } from 'vitest';
import { policzUklad, wczytajDokument, zUklad, type Uklad } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { losowe, p, PRZEGUB, uklad, w, WALEK } from './pomoc.ts';

type Przekroj = NonNullable<Parameters<typeof uklad>[0]['typy']>[number];

const belka = (obciazenie: Readonly<Record<string, string | number | readonly string[] | Readonly<Record<string, number>>>>, przekroj: Przekroj = {}) => ({
  ...uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')], typy: [przekroj] }), obciazenia: [{ id: 'o', przypadek: 'P', nazwa: 'Regał', ...obciazenie }],
});

const powod = (d: ReturnType<typeof belka>): string => zUklad.safeParse(d).error?.issues.map((i) => i.message).join(' ') ?? '';

describe('czego nie da się wpisać, razem z tym, co wpisać zamiast', () => {
  it.each([
    ['siła za końcem pręta', { rodzaj: 'sila', prety: ['AB'], x: 7, P: 5 }, 'Obciążenie Regał sięga 7,00\u202Fm od początku pręta, a pręt ma 6,00\u202Fm. Wpisz od 0 do 6,00\u202Fm.'],
    ['obciążenie ciągłe za końcem pręta', { rodzaj: 'liniowe', prety: ['AB'], x1: 1, x2: 6.5, q1: 5, q2: 5 }, 'sięga 6,50\u202Fm'],
    ['obciążenie przed początkiem pręta', { rodzaj: 'skrecajacy', prety: ['AB'], x: -1, T: 5 }, 'Wpisz od 0 do 6,00\u202Fm.'],
    ['nierówne ogrzanie przekroju bez wysokości', { rodzaj: 'temperatura', prety: ['AB'], roznica: 20 }, 'Podaj wysokość h w mm albo wpisz ogrzanie równe z obu stron.'],
    ['osiadanie węzła, którego nic nie trzyma', { rodzaj: 'osiadanie', wezel: 'B', ruch: { x: 5 } }, 'Postaw w nim podporę, która go trzyma, albo usuń to osiadanie.'],
  ])('%s', (_, obciazenie, zdanie) => {
    expect(powod(belka(obciazenie))).toContain(zdanie);
  });

  it.each([
    ['siła na samym końcu, z zaokrągleniem do milimetra', { rodzaj: 'sila', prety: ['AB'], x: 6.001, P: 5 }, {}],
    ['równe ogrzanie przekroju bez wysokości', { rodzaj: 'temperatura', prety: ['AB'], roznica: 0, rownomierna: 20 }, {}],
    ['nierówne ogrzanie przekroju o podanej wysokości', { rodzaj: 'temperatura', prety: ['AB'], roznica: 20 }, { h: 500 }],
    ['osiadanie podpory', { rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -10 } }, {}],
  ])('%s przechodzi', (_, obciazenie, przekroj) => {
    const wynik = policzUklad(zUklad.parse(belka(obciazenie, przekroj)));

    expect(wynik.ok && wynik.obciazenia.pominiete).toEqual([]);
  });
});

it('zapisany wcześniej dokument z obciążeniem wystającym poza pręt otwiera się i liczy tak samo jak dotąd', () => {
  const zapisany = belka({ rodzaj: 'liniowe', prety: ['AB'], x1: 2, x2: 8, q1: 0, q2: 30 });
  const d = wczytajDokument(zapisany);

  if (d.rodzaj !== 'uklad') throw new Error('To jest układ.');
  expect(d.uklad.obciazenia[0]).toMatchObject({ x1: 2, x2: 6, q1: 0, q2: 20 });
});

it('każdy losowy układ, który przechodzi przez drzwi, jest policzony w całości', () => {
  const r = losowe(11);
  let przyjete = 0;

  for (let ziarno = 1; ziarno <= 60; ziarno++) {
    const u: Uklad = losowaRama(ziarno);
    const przesuniete = { ...u, obciazenia: u.obciazenia.map((o) => ('x' in o ? { ...o, x: o.x + r.miedzy(-1, 1), kat: r.z([0, 30, 90]) } : 'x2' in o && r.los() < 0.05 ? { ...o, x2: o.x2 + 2 } : o)) };
    const przyjety = zUklad.safeParse(przesuniete);

    if (!przyjety.success) continue;

    przyjete++;

    const wynik = policzUklad(przyjety.data);

    expect(wynik.ok && wynik.obciazenia.pominiete).toEqual([]);
  }

  expect(przyjete).toBeGreaterThan(5);
});
