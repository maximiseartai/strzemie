import { belkaStalowaNaStart, ID_BELKI_STALOWEJ, rozpietoscBelki } from '@strzemie/edycja/belka-stalowa';
import { wymagane } from '@strzemie/silnik/wspolne';
import { policzBelkeStalowa, zUklad, type ObciazenieUkladu } from '@strzemie/uklady';
import { expect, it } from 'vitest';

const BELKA = belkaStalowaNaStart();

const NACISK_KN = 20;

const GAMMA_ZMIENNYCH = 1.5;

type Pojazd = Extract<ObciazenieUkladu, { rodzaj: 'pojazd' }>;

function zWozkiem({ przejazd }: Pick<Pojazd, 'przejazd'>) {
  const wozek: Pojazd = { id: 'wozek', przypadek: 'wozek', rodzaj: 'pojazd', prety: [wymagane(BELKA.prety[0], 'belka').id], x: rozpietoscBelki(BELKA) / 2, osie: [{ dx: 0, P: NACISK_KN }], przejazd };
  const w = policzBelkeStalowa(zUklad.parse({ ...BELKA, przypadki: [...BELKA.przypadki, { id: 'wozek', nazwa: 'Wózek', dzialanie: 'F' }], obciazenia: [...BELKA.obciazenia, wozek] }), ID_BELKI_STALOWEJ);

  if (!w.ok || w.rodzaj !== 'dowolna') throw new Error('Belka z wózkiem ma ogólny rachunek stali.');

  return { wytezenie: new Map(w.sprawdzenia.map((s) => [s.id, s.wytezenie])), reakcjaKN: Math.max(...w.pret.zestawy.flatMap((z) => (z.podpory ?? []).map((p) => p.reakcjaKN))) };
}

it('po belce stalowej wózek jeździ jeden: zginanie i ugięcie są jak od stojącego w środku, a podpora dostaje jego cały nacisk zamiast połowy', () => {
  const [stoi, jedzie] = [zWozkiem({ przejazd: false }), zWozkiem({ przejazd: true })];

  for (const id of ['stal-zginanie', 'stal-ugiecie'] as const) expect(jedzie.wytezenie.get(id), id).toBeCloseTo(wymagane(stoi.wytezenie.get(id), id), 9);

  expect(wymagane(jedzie.wytezenie.get('stal-scinanie'), 'ścinanie')).toBeGreaterThan(wymagane(stoi.wytezenie.get('stal-scinanie'), 'ścinanie'));
  expect(jedzie.reakcjaKN - stoi.reakcjaKN).toBeCloseTo((GAMMA_ZMIENNYCH * NACISK_KN) / 2, 1);
});
