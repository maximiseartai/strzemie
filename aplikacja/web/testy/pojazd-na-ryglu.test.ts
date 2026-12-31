import { opisKombinacji } from '@strzemie/edycja/schematy';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { przesunWezel } from '@strzemie/edycja/uklad';
import type { Obciazenie } from '@strzemie/silnik';
import { ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, zUklad } from '@strzemie/uklady';
import { expect, it } from 'vitest';
import { ramaZelbetowa } from './ramy-zelbetowe.ts';

const RYGIEL = 'R1.1';

const wozek = (id: string): Obciazenie => ({ id, nazwa: 'Wózek', dzialanie: 'F', rodzaj: 'pojazd', x: 1, przejazd: true, osie: [{ dx: 0, P: 200 }] });

it('kombinacja mówi, gdzie stoi pojazd, który daje największy moment', () => {
  const rygiel = rygielRamy(ramaZelbetowa({ naw: 1, kondygnacji: 1 }), RYGIEL);
  const u = rygiel.doUkladu({ ...rygiel.poczatek, obciazenia: [...rygiel.poczatek.obciazenia, wozek('wozek')] });
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error('Rama stoi.');
  const nr = u.prety.findIndex((p) => u.obciazenia.some((o) => o.rodzaj === 'pojazd' && o.prety.includes(p.id)));
  const { kombinacja } = skrajnaNaPrecie(r, 'sgn', 'M', nr, 1);

  expect(opisKombinacji(u, skladKombinacji(r, kombinacja))).toMatch(/1,5·EKSP\d \(pierwsza oś 3,00\u202Fm od początku\)/u);
});

it('drugi pojazd dodany do schematu, który działa na zmianę z innymi, dostaje własny schemat', () => {
  const rama = ramaZelbetowa({ naw: 1, kondygnacji: 1 });
  const naZmiane = { ...rama, przypadki: [...rama.przypadki, { id: 'F', nazwa: 'Ruch', dzialanie: 'F' as const, grupa: 'ruch' }] };
  const rygiel = rygielRamy(naZmiane, RYGIEL);
  const u = zUklad.parse(rygiel.doUkladu({ ...rygiel.poczatek, obciazenia: [...rygiel.poczatek.obciazenia, wozek('pierwszy'), wozek('drugi')] }));
  const schematy = u.obciazenia.flatMap((o) => (o.rodzaj === 'pojazd' ? [o.przypadek] : []));

  expect(new Set(schematy).size).toBe(2);
});

it('po usunięciu osi albo skróceniu rygla stojący pojazd zostaje na nim choć jedną osią, więc da się go zapisać', () => {
  const stojacy: Obciazenie = { ...wozek('stoi'), rodzaj: 'pojazd', przejazd: false, x: -2, osie: [{ dx: 0, P: 20 }, { dx: 3, P: 20 }] };
  const rygiel = rygielRamy(ramaZelbetowa({ naw: 1, kondygnacji: 1 }), RYGIEL);
  const zPojazdem = (o: Obciazenie) => rygiel.doUkladu({ ...rygiel.poczatek, obciazenia: [...rygiel.poczatek.obciazenia, o] });
  const bezDrugiejOsi = zPojazdem({ ...stojacy, osie: [{ dx: 0, P: 20 }] });
  const przyKoncu = zPojazdem({ ...stojacy, x: 5.5 });
  const [lewy, prawy] = przyKoncu.wezly.flatMap((w) => (w.podpora ? [] : [w]));
  const skrocona = przesunWezel(zPojazdem(stojacy), prawy?.id ?? '', { x: (lewy?.x ?? 0) + 0.5, y: 3.5, z: 0 });

  expect([bezDrugiejOsi, przyKoncu, skrocona].map((u) => zUklad.parse(u).obciazenia.find((o) => o.id === 'stoi'))).toMatchObject([{ x: 0 }, { x: 5.5 }, { x: 0 }]);
});
