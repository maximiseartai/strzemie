import { assert, describe, expect, it } from 'vitest';

import { analizuj, przypadkiPodstawowe, type Projekt, type StanSprezysty } from '../src/index.ts';
import { zbudujModel } from '../src/model.ts';

import { belkaNaPodporach, liniowe } from './pomoc.ts';

const [B, H, Q] = [300, 1000, 100];

const niska = (p: Projekt): void => {
  p.przekroj = { ksztalt: 'prostokat', b: B, h: H };
};

interface Policzona {
  readonly EI: number;
  readonly GA: number;
  readonly stan: StanSprezysty;
  readonly x: Float64Array;
}

function policz(osie: number[], dlugosc: number, zmien: (p: Projekt) => void = () => {}): Policzona {
  const model = zbudujModel(belkaNaPodporach(osie, dlugosc, [liniowe('g', 'G', Q, 0, dlugosc)], (p) => {
    niska(p);
    zmien(p);
  }));

  const statyka = przypadkiPodstawowe(model);
  assert(statyka.ok);
  const stan = statyka.wartosc.find((q) => q.idObciazenia === 'g');
  assert(stan);
  const { Ecm } = model.beton;

  return { EI: (Ecm * B * H ** 3) / 12 / 1e9, GA: ((Ecm / 2.4) * (5 / 6) * B * H) / 1000, stan, x: model.x };
}

const wMiejscu = ({ x }: Policzona, tablica: Float64Array, gdzie: number): number => tablica[x.indexOf(gdzie)] ?? Number.NaN;

describe('odkształcenie od siły poprzecznej, gdy przęsło jest krótsze niż trzy wysokości', () => {
  it.each([1, 1.5, 2, 2.9])('dwa równe przęsła po %d m: moment nad podporą to qL²/8 podzielone przez 1 + 3EI/(GA·L²)', (L) => {
    const w = policz([0, L, 2 * L], 2 * L);
    const zeWzoru = -(Q * L * L) / 8 / (1 + (3 * w.EI) / (w.GA * L * L));
    expect(Math.abs(wMiejscu(w, w.stan.sily.M, L) / zeWzoru - 1)).toBeLessThan(1e-9);
  });

  it('od trzech wysokości norma uważa element za belkę, 5.3.1(3), więc moment jest taki jak w tablicach', () => {
    const w = policz([0, 3, 6], 6);
    expect(wMiejscu(w, w.stan.sily.M, 3)).toBeCloseTo(-(Q * 9) / 8, 6);
  });

  it('ugięcie środka przęsła to 5qL⁴/384EI + qL²/8GA', () => {
    const w = policz([0, 2], 2);
    expect(wMiejscu(w, w.stan.ugiecie, 1)).toBeCloseTo(1000 * ((5 * Q * 2 ** 4) / 384 / w.EI + (Q * 2 ** 2) / 8 / w.GA), 6);
  });

  it('ugięcie końca wspornika to qL⁴/8EI + qL²/2GA', () => {
    const w = policz([0], 1.2, (p) => {
      const [podpora] = p.belka.podpory;
      assert(podpora);
      podpora.wiezy = { ...podpora.wiezy, obrot: 'zablokowany' };
    });

    expect(wMiejscu(w, w.stan.ugiecie, 1.2)).toBeCloseTo(1000 * ((Q * 1.2 ** 4) / 8 / w.EI + (Q * 1.2 ** 2) / 2 / w.GA), 6);
  });

  it('krótka belka obrócona wokół osi i ogrzana z jednej strony ma ugięcie w obu kierunkach, a nie pustą liczbę', () => {
    const w = analizuj(belkaNaPodporach([0, 1.4], 1.4, [{ id: 't', nazwa: 't', dzialanie: 'temperatura', rodzaj: 'temperatura', roznica: 15 }], (p) => {
      niska(p);
      p.belka.obrot = -80;
      p.ciezarWlasny = true;
      p.zbrojenie.prety = [];
    }));

    assert(w.ok);
    expect(w.analiza.stany.teraz.ugiecie.every(Number.isFinite)).toBe(true);
    expect(Math.max(...w.analiza.stany.teraz.ugiecie.map(Math.abs))).toBeGreaterThan(0);
  });

  it('podpory bardzo sztywne, ale sprężyste, dają to samo inną drogą rachunku', () => {
    const [sztywne, sprezyste] = [undefined, 1e13].map((k) => policz([0, 2, 4], 4, (p) => {
      if (k !== undefined) for (const podpora of p.belka.podpory) podpora.wiezy = { ...podpora.wiezy, pion: { sztywnosc: k } };
    }));

    assert(sztywne && sprezyste);
    expect(wMiejscu(sprezyste, sprezyste.stan.sily.M, 2)).toBeCloseTo(wMiejscu(sztywne, sztywne.stan.sily.M, 2), 3);
  });
});
