import { belkaZPreta, rygielRamy } from '@strzemie/edycja/rygiel';
import { coZmienia, droga, Liczba, liczbyW, sladObliczen, type Projekt, type SkadDana, type ZrodloLiczby } from '@strzemie/silnik';
import { expect } from 'vitest';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import type { Uklad } from '../src/index.ts';

const wartoscPola = (dokument: Projekt, sciezka: readonly string[]): number => liczbyW(Liczba.dane(dokument)).find((l) => l.pochodzenie.rodzaj === 'dane' && l.pochodzenie.sciezka.join('.') === sciezka.join('.'))?.wartosc ?? Number.NaN;

function skadPoleRygla(u: Uklad, id: string, projekt: Projekt): SkadDana {
  const znane = new Map<string, readonly ZrodloLiczby[]>();

  return ({ dokument, sciezka }) => {
    if (dokument !== projekt || sciezka[0] === 'zbrojenie') return null;
    const klucz = sciezka.join('.');
    const jest = znane.get(klucz) ?? (Liczba.zMiejsca({ dokument, sciezka }) instanceof Liczba ? coZmienia(u, liczbyW(Liczba.dane(u)), (inny) => [wartoscPola(belkaZPreta(inny, id), sciezka)]).flat() : []);
    znane.set(klucz, jest);

    return jest.length > 0 ? jest : null;
  };
}

export function bezSymetrii(u: Uklad): Uklad {
  return {
    ...u, wezly: u.wezly.map((w, i) => ({ ...w, x: w.x * (1 + 0.01 * i), z: w.z * (1 + 0.013 * i) })),
    obciazenia: u.obciazenia.map((o, i) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * (1 + 0.05 * i), q2: o.q2 * (1 + 0.05 * i) } : o)),
  };
}

const nazwa = ({ pochodzenie }: Liczba): string => (pochodzenie.rodzaj === 'krok' ? pochodzenie.krok.symbol : 'nazwa' in pochodzenie ? pochodzenie.nazwa : pochodzenie.rodzaj === 'przyjeta' ? pochodzenie.powod : '');

const obrazRygla = (id: string) => (u: Uklad): Obraz | null => {
  const rygiel = rygielRamy(u, id);
  const wynik = rygiel.policz(rygiel.poczatek);

  if (!wynik.ok) return null;
  const kroki = sladObliczen(wynik, 'zginanie');
  const liczby = wszystkieZDrogi(kroki.map(Liczba.zKroku));
  const { belka: { dlugosc }, zbrojenie: { prety } } = rygiel.poczatek;
  const przekroje = [...liczby.values()].flatMap((l) => (nazwa(l).startsWith('Przekrój') ? [l.wartosc] : []));
  const gdzie = [wynik.analiza.sprawdzenia.find((s) => s.id === 'zginanie')?.x ?? 0, ...przekroje].map((x) => (x / dlugosc).toFixed(4));
  const skad = skadPoleRygla(u, id, rygiel.poczatek);

  return {
    liczby, droga: (l) => droga(l, skad),
    miejsce: JSON.stringify([gdzie, kroki.map((k) => `${k.symbol}${Math.sign(k.wynik)}${k.wzor}${k.opis.replaceAll(/\d+(?:,\d+)?/gu, '#')}`), [...liczby.values()].map(nazwa).toSorted(), prety.map((g) => `${g.polozenie}${g.liczba}x${g.srednica}`)]),
  };
};

export function swieciTylkoToCoZmieniaRygiel(u: Uklad, id: string): void {
  const { par, przerzutow, urwane, zapomniane, naDarmo } = sprawdzDroge(u, obrazRygla(id));

  expect({ zapomniane, naDarmo, urwane }).toEqual({ zapomniane: [], naDarmo: [], urwane: [] });
  expect(par).toBeGreaterThan(400);
  expect(przerzutow).toBeLessThan(10);
}
