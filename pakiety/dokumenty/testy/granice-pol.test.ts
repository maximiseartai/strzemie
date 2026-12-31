import { GRANICE, projektStartowy, zdanieGranicy, type RodzajGranicy } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { nowaStopa, zbudujGotowy } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { belkaSciana } from '../../powierzchnie/testy/pomoc.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { wczytajTresc } from '../src/index.ts';
import { DOKUMENTY, jakoJson, liczbyDokumentu, polaLiczbowe, zPodmieniona } from './pola-liczbowe.ts';

const NIEDORZECZNE = [-1e30, 1e30] as const;

const PRZYKLADY = {
  belka: projektStartowy(), rama: zbudujGotowy('ramaPortalowa'), strop: stropHali(), sciana: belkaSciana(),
  stopa: nowaStopa({
    slup: { ksztalt: 'prostokat', L: 500, B: 300 }, grunt: { rodzaj: 'parametry', ciezar: 18, fi: 30, c: 0, cu: 80 },
    stopa: { rodzaj: 'stopa', stopnie: [{ L: 2.2, B: 1.8, h: 0.5 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 18, zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 10, srednica: 16 }, B: { liczba: 10, srednica: 16 } } },
    sily: [{ id: 'a', nazwa: 'A', sytuacja: 'trwala', sily: { rodzaj: 'obliczeniowe', razem: { V: 800, H: { L: 20, B: 0 }, M: { L: 40, B: 0 } } } }],
  }),
} as const;

const STALE_DOKUMENTU = new Set(['wersja', 'okresUzytkowania', 'odpornosc', 'wymagana', 'strefa']);

describe('każda liczba w dokumencie ma granice', () => {
  it.each(Object.entries(DOKUMENTY))('%s: żadne pole nie przyjmuje dowolnie małej ani dowolnie dużej liczby', (_, schemat) => {
    const pola = polaLiczbowe(schemat);

    expect(pola.length).toBeGreaterThan(10);
    expect(pola.filter(({ od, dokad }) => od === null || dokad === null || dokad >= Number.MAX_SAFE_INTEGER).map((p) => p.sciezka)).toEqual([]);
  });

  it.each(Object.entries(PRZYKLADY))('%s: liczba spoza granic nie otwiera się z pliku ani z linku', (_, przyklad) => {
    const dokument = jakoJson(JSON.stringify(przyklad));
    const liczby = liczbyDokumentu(dokument).filter(({ sciezka }) => !STALE_DOKUMENTU.has(sciezka.at(-1) ?? ''));

    expect(() => wczytajTresc(dokument)).not.toThrow();
    expect(liczby.length).toBeGreaterThan(10);

    for (const { sciezka } of liczby) for (const zla of NIEDORZECZNE) expect(() => wczytajTresc(zPodmieniona(dokument, sciezka, zla)), `${sciezka.join('.')} = ${zla}`).toThrow();
  });
});

const BELKA = jakoJson(JSON.stringify(PRZYKLADY.belka));

const PARAMETRY_BELKI = { gammaC: 'gammaC', gammaS: 'gammaS', alfaCC: 'alfaCC', gammaQ: 'gammaQ', gammaGsup: 'gammaGsup', gammaGinf: 'gammaGinf', wMax: 'rysa', ugiecieGraniczne: 'ugiecie' } as const satisfies Record<string, RodzajGranicy>;

describe('współczynniki, które dawały „spełnione” bez obliczeń', () => {
  const r = losowe(20);

  it.each(Object.entries(PARAMETRY_BELKI))('%s: tuż za granicą i losowo dalej jest odrzucony ze zdaniem, co wpisać', (klucz, granica) => {
    const { zakres: [od, dokad] } = GRANICE[granica];
    const zla = [od * 0.99, dokad * 1.01, ...Array.from({ length: 20 }, () => (r.los() < 0.5 ? od * r.miedzy(-2, 0.98) : dokad * r.miedzy(1.02, 50)))];

    for (const v of zla) expect(() => wczytajTresc(zPodmieniona(BELKA, ['parametry', klucz], v)), `${klucz} = ${v}`).toThrow(zdanieGranicy(granica).slice(0, 12));

    for (const v of [od, dokad]) expect(() => wczytajTresc(zPodmieniona(BELKA, ['parametry', klucz], v))).not.toThrow();
  });
});
