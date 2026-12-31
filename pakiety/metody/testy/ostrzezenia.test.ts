import { describe, expect, it } from 'vitest';
import type { ObciazenieUkladu, Uklad, ZUwagami } from '@strzemie/uklady';
import { ostrzezenia, policzUklad } from '@strzemie/uklady';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { drgania, metodaMacierzowa, metodaPrzemieszczen, metodaSil, przygotujNosnosc, przygotujPrzemieszczenie, stalaNosnosc, ukladyPodstawowe } from '../src/index.ts';

type Wynik = { ok: false; powod: string } | { ok: false; uwagi: ZUwagami['uwagi'] } | (ZUwagami & { ok?: true });

function wynikMetodySil(u: Uklad): Wynik {
  const wprost = policzUklad(u);
  const zdjete = wprost.ok ? ukladyPodstawowe(wprost, 1)[0] : undefined;

  return (zdjete && metodaSil(u, zdjete)) ?? { ok: false, powod: 'brak układu podstawowego' };
}

const METODY = {
  'metoda sił': wynikMetodySil,
  'przemieszczenie punktu': (u: Uklad) => przygotujPrzemieszczenie(u, { wezel: 'C' }),
  'metoda przemieszczeń': (u: Uklad) => {
    const wynik = metodaPrzemieszczen(u);

    return wynik.ok ? wynik.metoda : wynik;
  },
  'metoda przemieszczeń, macierzowo': (u: Uklad) => {
    const wynik = metodaMacierzowa(u);

    return wynik.ok ? wynik.metoda : wynik;
  },
  'nośność graniczna': (u: Uklad) => {
    const wynik = przygotujNosnosc(u, u.prety.map(() => stalaNosnosc(60)));

    return wynik.ok ? wynik.zadanie : wynik;
  },
} satisfies Record<string, (u: Uklad) => Wynik>;

const rama = (obciazenie: Partial<ObciazenieUkladu>): Uklad => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 3), w('C', 5, 3), w('D', 5, 0, PRZEGUB)],
  prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 5, q1: 8, q2: 8, ...obciazenie } as never],
});

const zObciazeniemPozaPretem = (u: Uklad): Uklad => ({ ...u, obciazenia: u.obciazenia.map((o) => ('x2' in o ? { ...o, x2: 7 } : o)) });

describe('ostrzeżenie z rachunku dochodzi do wyniku każdej metody', () => {
  it.each(Object.entries(METODY))('%s: część obciążenia leży poza prętem', (_, metoda) => {
    const wynik = metoda(zObciazeniemPozaPretem(rama({ x1: 2 })));

    expect('uwagi' in wynik && wynik.uwagi.map((u) => u.tresc).join(' ')).toContain('leży poza prętem i nie jest liczona');
  });

  it.each(Object.entries(METODY))('%s: zwykłe zadanie nie ma żadnego ostrzeżenia', (_, metoda) => {
    const wynik = metoda(rama({}));

    expect('uwagi' in wynik && wynik.uwagi).toEqual([]);
  });
});

function lukWspornikowy(ilePretow: number): Uklad {
  const promien = 4;

  const wezly = Array.from({ length: ilePretow + 1 }, (_, i) => {
    const kat = (Math.PI / 2) * (i / ilePretow);

    return w(`n${i}`, promien * Math.sin(kat), promien * Math.cos(kat), i === 0 ? UTWIERDZENIE : undefined);
  });

  return uklad({ typy: [{ EI: 20_000, EA: 5e6 }], wezly, prety: wezly.slice(1).map((_, i) => p(`p${i}`, `n${i}`, `n${i + 1}`)) });
}

describe('drgania łuku z wielu krótkich prętów', () => {
  it.each([12, 24, 48, 96, 150])('%i prętów: podatność końca zgadza się z całką πR³/4EI do 0,5%% albo wynik ma ostrzeżenie', (ilePretow) => {
    const wynik = drgania(lukWspornikowy(ilePretow), [{ punkt: { wezel: `n${ilePretow}` }, m: 500 }]);

    if (!wynik.ok) throw new Error(wynik.powod);

    const { delta, uwagi } = wynik.drgania;
    const najwieksza = Math.max(...delta.map((wiersz, i) => wiersz[i]!.razem));
    const blad = Math.abs(najwieksza / ((Math.PI / 4) * 4 ** 3 / 20_000) - 1);

    expect(blad < 0.005 || uwagi.length > 0, `błąd ${blad}`).toBe(true);
  });

  it('belka z dwiema masami drga bez ostrzeżeń', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, WALEK)], prety: [p('AB', 'A', 'B')] });
    const wynik = drgania(belka, [{ punkt: { pret: 'AB', x: 2 }, m: 200 }, { punkt: { pret: 'AB', x: 4 }, m: 200 }]);

    expect(wynik.ok && wynik.drgania.uwagi).toEqual([]);
  });
});

it('ta sama uwaga z dwóch rachunków stoi raz, a informacja nie jest ostrzeżeniem', () => {
  const uwaga = { poziom: 'ostrzezenie', pole: 'prety', tresc: 'a' } as const;

  expect(ostrzezenia({ uwagi: [uwaga] }, { uwagi: [{ ...uwaga, pole: 'wezly' }, { poziom: 'informacja', pole: '', tresc: 'b' }] })).toEqual([uwaga]);
});
