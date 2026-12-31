import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { policzKonstrukcje, poprawStaryUklad, zUklad, type ObciazenieUkladu, type Uklad } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { losowe, p, PRZEGUB, uklad, w, WALEK } from './pomoc.ts';

const METRY = '\u202Fm';

const stary = (obciazenie: ObciazenieUkladu, przekroj: { readonly h?: number } = {}): Uklad => ({
  ...uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')], typy: [przekroj] }), obciazenia: [obciazenie],
});

const naPrecie = { id: 'o', przypadek: 'P', nazwa: 'Regał', prety: ['AB'] };

const otworz = (u: Uklad) => wymagane(poprawStaryUklad(u), 'układ po otwarciu');

describe('zapis sprzed zakazu obciążeń, które na nic nie działały', () => {
  it.each<readonly [string, Uklad, readonly Partial<ObciazenieUkladu>[], string]>([
    ['ciągłe wystaje za koniec', stary({ ...naPrecie, rodzaj: 'liniowe', x1: 2, x2: 8, q1: 0, q2: 30, kat: 0 }), [{ x1: 2, x2: 6, q1: 0, q2: 20 }], `Obciążenie Regał wystawało poza pręt. Kończy się teraz razem z nim, na 6,00${METRY}.`],
    ['skręcające wystaje za koniec', stary({ ...naPrecie, rodzaj: 'skrecajace_liniowe', x1: 4, x2: 8, t1: 0, t2: 8 }), [{ x1: 4, x2: 6, t1: 0, t2: 4 }], 'wystawało poza pręt'],
    ['ciągłe w całości za prętem', stary({ ...naPrecie, rodzaj: 'liniowe', x1: 7, x2: 9, q1: 5, q2: 5, kat: 0 }), [], `Usunięto obciążenie Regał: leżało 7,00${METRY} od początku pręta, który ma 6,00${METRY}, więc na nic nie działało.`],
    ['siła za prętem', stary({ ...naPrecie, rodzaj: 'sila', x: 7, P: 5, kat: 0 }), [], 'Usunięto obciążenie Regał'],
    ['pojazd w całości za prętem', stary({ ...naPrecie, rodzaj: 'pojazd', x: 7, przejazd: false, osie: [{ dx: 0, P: 5 }, { dx: 2, P: 5 }] }), [], 'Usunięto obciążenie Regał'],
    ['nierówne ogrzanie bez wysokości przekroju', stary({ ...naPrecie, rodzaj: 'temperatura', roznica: 20, rownomierna: 10 }), [{ roznica: 0, rownomierna: 10 }], 'Nierówne ogrzanie Regał zniknęło z pręta AB'],
    ['nierówne ogrzanie bez wysokości i bez niczego więcej', stary({ ...naPrecie, rodzaj: 'temperatura', roznica: 20 }), [], 'Nierówne ogrzanie Regał zniknęło z pręta AB'],
  ])('%s: otwiera się i mówi, co się zmieniło', (_, u, zostaje, zdanie) => {
    const { uklad: poprawiony, zmiany } = otworz(u);

    expect(zUklad.safeParse(u).success).toBe(false);
    expect(zUklad.parse(poprawiony).obciazenia).toMatchObject(zostaje);
    expect(poprawiony.obciazenia).toHaveLength(zostaje.length);
    expect(zmiany).toEqual([expect.stringContaining(zdanie)]);
  });

  it('ogrzanie kilku prętów zostaje bez zmian tam, gdzie wysokość jest znana', () => {
    const dwa = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK), w('C', 12, 0, WALEK)], prety: [p('AB', 'A', 'B', { przekroj: '1' }), p('BC', 'B', 'C', { przekroj: '2' })], typy: [{ h: 500 }, {}] });
    const { uklad: poprawiony } = otworz({ ...dwa, obciazenia: [{ ...naPrecie, rodzaj: 'temperatura', prety: ['AB', 'BC'], roznica: 20, rownomierna: 10 }] });

    expect(zUklad.parse(poprawiony).obciazenia).toMatchObject([{ prety: ['AB'], roznica: 20 }, { prety: ['BC'], roznica: 0, rownomierna: 10 }]);
  });
});

it('drugi pojazd w schemacie, który działa na zmianę z innymi, zostaje tam, gdzie go postawiono', () => {
  const wozek = { ...naPrecie, rodzaj: 'pojazd' as const, x: 1, przejazd: true, osie: [{ dx: 0, P: 5 }] };
  const u = stary({ ...wozek, przypadek: 'ruch' });
  const dwa: Uklad = { ...u, obciazenia: [...u.obciazenia, { ...wozek, id: 'drugi', nazwa: 'Drugi', przypadek: 'ruch' }], przypadki: [...u.przypadki, { id: 'ruch', nazwa: 'Ruch', dzialanie: 'F', grupa: 'ruch' }] };
  const { uklad: poprawiony, zmiany } = otworz(dwa);

  expect(zUklad.safeParse(dwa).success).toBe(false);
  expect(zUklad.parse(poprawiony).obciazenia).toMatchObject([{ przejazd: true }, { przejazd: false }]);
  expect(zmiany).toEqual([expect.stringContaining('Pojazd Drugi stoi tam, gdzie go postawiono')]);
});

it('dokument, w którym wszystko działa na pręty, wraca taki sam i o niczym nie mówi', () => {
  for (let ziarno = 1; ziarno <= 20; ziarno++) expect(otworz(losowaRama(ziarno))).toEqual({ uklad: losowaRama(ziarno), zmiany: [] });
});

it('każda losowo przesunięta rama otwiera się, liczy w całości i mówi o każdej poprawce', () => {
  const r = losowe(12);
  let poprawionych = 0;

  for (let ziarno = 1; ziarno <= 40; ziarno++) {
    const u = losowaRama(ziarno);
    const przesuniety = { ...u, obciazenia: u.obciazenia.map((o) => ('x' in o ? { ...o, x: o.x + r.miedzy(0, 4) } : 'x2' in o ? { ...o, x1: o.x1 + r.miedzy(0, 1), x2: o.x2 + r.miedzy(1, 4) } : o)) };
    const { uklad: poprawiony, zmiany } = otworz(przesuniety);
    const wynik = policzKonstrukcje(zUklad.parse(poprawiony));

    expect(wynik.ok && wynik.obciazenia.pominiete).toEqual([]);
    expect(zmiany.length > 0).toBe(!zUklad.safeParse(przesuniety).success);
    poprawionych += zmiany.length;
  }

  expect(poprawionych).toBeGreaterThan(50);
});
