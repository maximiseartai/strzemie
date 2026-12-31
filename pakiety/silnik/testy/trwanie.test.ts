import { expect, it } from 'vitest';
import { TABELA_ODDZIALYWAN } from '../src/dane/oddzialywania.ts';
import { JEDNAKOWA, najgorszyUkladStanu, PARAMETRY_PL, wyszukiwarka, type IdOddzialywania, type Parametry, type Przypadek, type WagaKombinacji } from '../src/index.ts';
import { losowe } from './pomoc.ts';

const KLASY = { stale: 0.6, dlugotrwale: 0.7, sredniotrwale: 0.8, krotkotrwale: 0.9 } as const;

const TRWANIE = [
  ['G', 'stale'], ['E', 'dlugotrwale'], ['A', 'sredniotrwale'], ['snieg', 'sredniotrwale'], ['wiatr', 'krotkotrwale'], ['temperatura', 'krotkotrwale'],
] as const satisfies readonly (readonly [IdOddzialywania, keyof typeof KLASY])[];

type Dzialanie = (typeof TRWANIE)[number][0];

const kMod = new Map<IdOddzialywania, number>(TRWANIE.map(([d, klasa]) => [d, KLASY[klasa]]));

const grupa = (k: number) => ({ dzialania: new Set(TRWANIE.flatMap(([d]) => (kMod.get(d)! <= k ? [d] : []))), waga: 1 / k });

const DREWNO: WagaKombinacji = [grupa(KLASY.stale), grupa(KLASY.dlugotrwale), grupa(KLASY.sredniotrwale), grupa(KLASY.krotkotrwale)];

const PUSTA = new Float64Array(0);

const przypadek = (dzialanie: IdOddzialywania, nr: number): Przypadek =>
  ({ idObciazenia: `o${nr}`, dzialanie, przeslo: null, polozenie: null, sily: { M: PUSTA, V: PUSTA, T: PUSTA }, ugiecie: PUSTA, reakcje: [] });

interface Obciazenie { dzialanie: Dzialanie; skutek: number }

const szukaj = (lista: readonly Obciazenie[], parametry: Parametry, waga?: WagaKombinacji) =>
  najgorszyUkladStanu({ projekt: { parametry }, ...(waga && { waga }) }, lista.map((o, i) => przypadek(o.dzialanie, i)), 'sgn', lista.map((o) => o.skutek));

function przegladWszystkich(lista: readonly Obciazenie[], { kombinacja, gammaGsup, gammaGinf, gammaQ, ksi }: Parametry): number {
  const psi0 = ({ dzialanie }: Obciazenie) => TABELA_ODDZIALYWAN[dzialanie].psi?.psi0 ?? 1;
  const pary = kombinacja === '6.10' ? [{ gG: gammaGsup, zPsi: false }] : [{ gG: gammaGsup, zPsi: true }, { gG: ksi * gammaGsup, zPsi: false }];
  const wiodace = [...new Set(lista.map((o) => TABELA_ODDZIALYWAN[o.dzialanie].grupa))];
  let najwiekszy = -Infinity;

  for (let maska = 0; maska < 2 ** lista.length; maska++) {
    const dziala = lista.map((_, i) => Math.floor(maska / 2 ** i) % 2 === 1);
    const obecne = lista.filter((o, i) => o.dzialanie === 'G' || dziala[i]);
    const k = Math.max(KLASY.stale, ...obecne.map((o) => kMod.get(o.dzialanie)!));

    for (const { gG, zPsi } of pary) {
      for (const wiodaca of wiodace) {
        const suma = lista.reduce((s, o, i) => {
          if (o.dzialanie === 'G') return s + (dziala[i] ? gG : gammaGinf) * o.skutek;

          if (!dziala[i]) return s;

          return s + gammaQ * (zPsi || TABELA_ODDZIALYWAN[o.dzialanie].grupa !== wiodaca ? psi0(o) : 1) * o.skutek;
        }, 0);

        najwiekszy = Math.max(najwiekszy, suma / k);
      }
    }
  }

  return najwiekszy;
}

it('najgorszy układ drewna to ten sam, który znajduje przegląd wszystkich układów, każdy z k_mod najkrótszego obciążenia', () => {
  const { los: r } = losowe(1995);
  let inneNizNajwiekszaSila = 0;

  for (let proba = 0; proba < 400; proba++) {
    const lista = Array.from({ length: 2 + Math.floor(r() * 6) }, (_, i): Obciazenie => ({
      dzialanie: i === 0 ? 'G' : TRWANIE[Math.floor(r() * TRWANIE.length)]![0], skutek: (r() < 0.75 ? 1 : -1) * r() * 20,
    }));

    const parametry: Parametry = { ...PARAMETRY_PL, kombinacja: r() < 0.5 ? '6.10' : PARAMETRY_PL.kombinacja, szachownica: r() < 0.5 };
    const { skutek, mnozniki, trwanie } = szukaj(lista, parametry, DREWNO);
    const sila = lista.reduce((s, o, i) => s + mnozniki[i]! * o.skutek, 0);
    const najwiekszaSila = szukaj(lista, parametry);

    expect(Math.max(0, skutek)).toBeCloseTo(Math.max(0, przegladWszystkich(lista, parametry)), 9);
    expect(skutek).toBeCloseTo(trwanie.waga * sila, 9);

    if (sila > 0 && najwiekszaSila.skutek > sila + 1e-6) inneNizNajwiekszaSila++;
  }

  expect(inneNizNajwiekszaSila).toBeGreaterThan(50);
});

it('decyduje śnieg bez wiatru, choć z wiatrem siła jest większa', () => {
  const lista: Obciazenie[] = [{ dzialanie: 'G', skutek: 10 }, { dzialanie: 'snieg', skutek: 5 }, { dzialanie: 'wiatr', skutek: 1 }];
  const parametry: Parametry = { ...PARAMETRY_PL, kombinacja: '6.10' };
  const { skutek, mnozniki, trwanie } = szukaj(lista, parametry, DREWNO);

  expect(szukaj(lista, parametry).skutek).toBeCloseTo(1.35 * 10 + 1.5 * 5 + 1.5 * 0.6 * 1, 12);
  expect([...mnozniki]).toEqual([1.35, 1.5, 0]);
  expect(skutek).toBeCloseTo(21 / 0.8, 12);
  expect(trwanie).toBe(DREWNO[2]);
});

it('zakres w wielu miejscach naraz daje to samo, co układ szukany w każdym z osobna, a waga nie wchodzi do użytkowalności', () => {
  const { los: r } = losowe(7);
  const przypadki = TRWANIE.map(([d], i) => przypadek(d, i));
  const skutki = TRWANIE.map(() => Float64Array.from({ length: 40 }, () => r() * 20 - 8));
  const warunki = { projekt: { parametry: PARAMETRY_PL }, waga: DREWNO };
  const { max, min } = wyszukiwarka(warunki, przypadki, 'sgn').zakres(skutki);

  max.forEach((v, i) => {
    const wMiejscu = (znak: 1 | -1) => najgorszyUkladStanu(warunki, przypadki, 'sgn', skutki.map((s) => znak * s[i]!)).skutek;

    expect(v).toBeCloseTo(wMiejscu(1), 9);
    expect(min[i]).toBeCloseTo(-wMiejscu(-1), 9);
  });
  expect(wyszukiwarka(warunki, przypadki, 'charakterystyczna').zakres(skutki)).toEqual(wyszukiwarka({ projekt: warunki.projekt }, przypadki, 'charakterystyczna').zakres(skutki));
});

it('z wagą jednakową każda liczba jest tą samą liczbą co bez wagi', () => {
  const { los: r } = losowe(3);

  for (let proba = 0; proba < 200; proba++) {
    const lista = TRWANIE.map(([dzialanie]): Obciazenie => ({ dzialanie, skutek: r() * 30 - 10 }));

    expect(szukaj(lista, PARAMETRY_PL, JEDNAKOWA)).toEqual(szukaj(lista, PARAMETRY_PL));
  }
});
