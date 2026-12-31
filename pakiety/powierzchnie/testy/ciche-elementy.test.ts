import { expect, it } from 'vitest';
import { cicheElementy, innaSztywnosc, listaElementow, mocniejszeObciazenie, type Badanie } from '../../silnik/testy/ciche-elementy.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { policz, stanPlyty, stanTarczy, type Plyta, type Powierzchnia, type Tarcza } from '../src/index.ts';
import { okno, plyta, prostokat, tarcza } from './pomoc.ts';

type Los = ReturnType<typeof losowe>;

const LISTY: Badanie<Powierzchnia>['listy'] = [
  listaElementow('podpory', (p): (Powierzchnia['podpory'][number])[] => p.podpory, innaSztywnosc),
  listaElementow('obciazenia', (p): (Powierzchnia['obciazenia'][number])[] => p.obciazenia, mocniejszeObciazenie),
];

const policzStan: Badanie<Powierzchnia>['policz'] = (p) => {
  const w = policz(p, { gestosc: 0.4 });

  if (!w.ok) return null;

  if (w.praca === 'plyta') {
    const { ruch, reakcje } = stanPlyty(w, [1]);

    return { liczby: [...ruch, ...reakcje.map(({ R }) => R)], uwagi: w.uwagi };
  }

  const { ruch, reakcje } = stanTarczy(w, [1]);

  return { liczby: [...ruch, ...reakcje.flatMap(({ x, y }) => [x, y])], uwagi: w.uwagi };
};

const [A, B] = [6, 4];

const wzdluzKrawedzi = (r: Los): [{ x: number; y: number }, { x: number; y: number }] => r.z([
  [{ x: 0, y: 0 }, { x: A, y: 0 }], [{ x: A, y: 0 }, { x: A, y: B }], [{ x: A, y: B }, { x: 0, y: B }], [{ x: 0, y: B }, { x: 0, y: 0 }],
  [{ x: 2, y: 1 }, { x: 3, y: 1 }], [{ x: 3, y: 2 }, { x: 2, y: 2 }], [{ x: A + 1, y: 0 }, { x: A + 1, y: B }], [{ x: -1, y: B }, { x: A + 1, y: B }], [{ x: 4, y: -1 }, { x: 4, y: B + 1 }], [{ x: 2.2, y: 1.2 }, { x: 2.8, y: 1.8 }],
]);

const punkt = (r: Los) => ({ x: r.z([0, A, A + 0.5, r.los() * A, 2.5]), y: r.z([0, B, B + 0.5, r.los() * B, 1.5]) });

it('płyta: każda podpora i każde obciążenie wchodzi do rachunku albo program o nim mówi', () => {
  const r = losowe(31);

  for (let k = 0; k < 40; k++) {
    const linie = Array.from({ length: 2 }, (_, i): Plyta['podpory'][number] => {
      const [a, b] = wzdluzKrawedzi(r);

      return { id: `L${i}`, rodzaj: 'linia', a, b, ugiecie: { sztywnosc: r.z([500, 4000]) } };
    });

    const [a, b] = wzdluzKrawedzi(r);

    const p = plyta({
      obrys: prostokat(A, B), otwory: [okno(2, 1, 1, 1)],
      podpory: [
        { id: 'K', rodzaj: 'krawedz', krawedz: 'lewa', ugiecie: { sztywnosc: 9000 }, obrot: 'zablokowany', ...r.z([{}, { od: 0.5, do: 3 }]) }, ...linie,
        { id: 'S', rodzaj: 'slup', ...punkt(r), a: 300, b: 300, ugiecie: 'zablokowany' },
      ],
      obciazenia: [
        { id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 5 }, { id: 'F', rodzaj: 'sila', przypadek: 'P', ...punkt(r), P: 30 },
        { id: 'l', rodzaj: 'liniowe', przypadek: 'P', a, b, q: 8 }, { id: 'o', rodzaj: 'powierzchniowe', przypadek: 'P', q: 4, obszar: [{ x: 5, y: 3 }, { x: 7 + 3 * r.los(), y: 3 }, { x: 7, y: 5 }] },
      ],
    });

    expect(cicheElementy({ dokument: p, listy: LISTY, policz: policzStan }), `płyta ${k}`).toEqual([]);
  }
});

it('ściana: tak samo', () => {
  const r = losowe(32);

  for (let k = 0; k < 20; k++) {
    const slup = (id: string, s: number): Tarcza['podpory'][number] => ({ id, rodzaj: 'slup', krawedz: 'dol', s, szerokosc: r.z([100, 400]), x: r.z(['zablokowany', 'wolny'] as const), y: 'zablokowany' });

    const p = tarcza({
      obrys: prostokat(A, B), otwory: [okno(2, 1, 1, 1)],
      podpory: [{ ...slup('L', r.z([0, 0.2])), x: 'zablokowany' }, slup('R', r.z([A, A - 0.3])), { id: 'K', rodzaj: 'krawedz', krawedz: r.z(['prawa', 'O2/1a']), x: { sztywnosc: 1e4 }, y: 'wolny' }],
      obciazenia: [
        { id: 'g', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q: 50, q2: r.z([0, 80]) }, { id: 'F', rodzaj: 'sila', przypadek: 'P', krawedz: r.z(['gora', 'O2/1c', 'lewa']), s: r.z([0, 0.5, 1]), P: 60, szerokosc: 200, pochylenie: r.z([0, 90]) },
      ],
    });

    expect(cicheElementy({ dokument: p, listy: LISTY, policz: policzStan }), `ściana ${k}`).toEqual([]);
  }
});
