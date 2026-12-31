import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Tablica } from '@strzemie/silnik';
import { element, wymagane } from '@strzemie/silnik/krotki';
import { stropHali } from '@strzemie/strop';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { CoWiadomo } from '../src/stan/pekanie.ts';
import type { KawalekProby, Zlecenie } from '../src/stan/zniszczenie.worker.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';

const watki = reczneWatki<Zlecenie, KawalekProby>();

const pracownik = pracownikWTescie<Zlecenie, KawalekProby>();

vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => {} });

await import('../src/stan/zniszczenie.worker.ts');

const { analizaProjektu } = await import('../src/stan/analiza.ts');

const { otworzTresc } = await import('../src/stan/dokument.ts');

const { useProjekt, zakonczGest, zmienProjekt } = await import('../src/stan/projekt.ts');

const { doProby } = await import('../src/stan/uklad.ts');

const { coWiadomoO, odpowiedzNaPytanie, zdanieKoncowe } = await import('../src/stan/zniszczenie.ts');

const { otworzElement } = await import('../src/teczka/otworz.ts');

const { otworzRygiel } = await import('../src/uklad/otwarty-pret.ts');

const { KOLUMNY, probka, utworzPola } = await import('../src/scena/pola.ts');

const { materialyRozpadu, utworzRozpad } = await import('../src/scena/rozpad.ts');

const { rysyZProby } = await import('../src/scena/rysy.ts');

const { utworzZasoby } = await import('../src/scena/shadery.ts');

interface Przypadek {
  readonly nazwa: string;
  readonly otworz: () => void;
  readonly przeciazenie: number;
}

const zeStropu = (id: string): Przypadek['otworz'] => () => {
  otworzTresc(stropHali(), null);
  otworzElement(id);
};

const ELEMENTY: readonly Przypadek[] = [
  { nazwa: 'płyta stropu', otworz: zeStropu('plyta'), przeciazenie: 60 },
  { nazwa: 'żebro stropu', otworz: zeStropu('zebro'), przeciazenie: 200 },
  { nazwa: 'podciąg stropu', otworz: zeStropu('podciag'), przeciazenie: 400 },
  {
    nazwa: 'rygiel ramy', przeciazenie: 400,
    otworz: () => {
      otworzTresc(zbudujZaczatek('rama'), null);
      otworzRygiel('CD');
    },
  },
];

const naEkranie = () => {
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);

  if (!wynik.ok) throw new Error('Tego elementu nie da się policzyć.');

  return { projekt, model: wynik.model, wiadomo: coWiadomoO(projekt) };
};

async function watekLiczyWszystko(): Promise<void> {
  for (let zlecenie = watki.czekaja()[0]; zlecenie; zlecenie = watki.czekaja()[0]) {
    const przed = pracownik.wyslane.length;
    pracownik.zlec({ co: 'policz', pytanie: zlecenie });
    await vi.waitFor(() => expect(pracownik.wyslane.slice(przed).at(-1)?.co).toBe('calosc'), { timeout: 20_000 });

    for (const w of pracownik.wyslane.slice(przed)) {
      if (w.co === 'calosc') watki.liczacy().oddaj(() => w.wynik);
      else if (w.co === 'kawalek') watki.liczacy().oddajKawalek(() => w.wynik);
    }
  }
}

function przeciaz(q: number): void {
  const L = useProjekt.getState().projekt.belka.dlugosc;
  zmienProjekt((p) => ({ ...p, obciazenia: [...p.obciazenia, { id: 'za-duzo', nazwa: 'Za dużo', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 }] }));
  zakonczGest();
}

function filmZ(wiadomo: CoWiadomo) {
  if (wiadomo.stan !== 'film') throw new Error(`Zamiast filmu jest „${wiadomo.stan}”.`);

  return wiadomo.pokaz;
}

function miedzyStacjami(x: Tablica, wartosci: Tablica, gdzie: number): number {
  const b = Math.max(x.findIndex((v) => v > gdzie), 1);
  const [lewy, prawy, od, dokad] = [element(x, b - 1), element(x, b), element(wartosci, b - 1), element(wartosci, b)];

  return od + ((dokad - od) * (gdzie - lewy)) / (prawy - lewy);
}

describe.each(ELEMENTY)('$nazwa otwarty jak belka i przeciążony', ({ otworz, przeciazenie }) => {
  it('pęka na obrazie tam i tak, jak policzyła próba', async () => {
    otworz();
    await watekLiczyWszystko();
    expect(naEkranie().wiadomo.stan).toBe('niesie');
    przeciaz(przeciazenie);
    await watekLiczyWszystko();
    expect(naEkranie().wiadomo.stan).toBe('pytanie');
    odpowiedzNaPytanie(null);
    const { model, wiadomo } = naEkranie();
    const pokaz = filmZ(wiadomo);
    const { proba, przebieg, siatki } = pokaz;
    const { pola, ugiecieMax } = wymagane(proba.kroki.at(-1), 'krok próby');
    const dane = utworzPola(model, pola, null);
    const L = model.projekt.belka.dlugosc;
    const kolumny = Array.from({ length: KOLUMNY - 2 }, (_, i) => ((i + 1) * L) / (KOLUMNY - 1));
    const najdalej = Math.max(...kolumny.map((x) => Math.abs(1000 * probka(dane, L, 0, 0, x) - miedzyStacjami(proba.x, pola.ugiecie, x))));
    expect(najdalej / ugiecieMax).toBeLessThan(1e-3);
    const zasoby = utworzZasoby();
    const rozpad = utworzRozpad(zasoby, materialyRozpadu(zasoby), model, przebieg, siatki, pola, rysyZProby(model, proba));
    const wPolowie = new Vector3(przebieg.x, model.geometria.yc / 1000, 0);

    for (let t = 0; t <= przebieg.czas; t += przebieg.czas / 20) {
      rozpad.ustaw(t);
      expect(rozpad.punkt(wPolowie).toArray().every(Number.isFinite)).toBe(true);
    }

    expect(zdanieKoncowe(model, pokaz, null)).toMatch(/^Pękła/);
  });

  it('daje próbie za każdym razem tę samą belkę, więc wynik zostaje w pamięci', () => {
    otworz();
    const { projekt } = naEkranie();
    expect(doProby(projekt)).toBe(doProby(projekt));
  });
});

it('stalowy rygiel nie otwiera się jak belka żelbetowa, więc nie ma próby', () => {
  const rama = zbudujZaczatek('rama');
  otworzTresc({ ...rama, materialy: rama.materialy.map(({ id }) => ({ id, rodzaj: 'wlasny', nazwa: 'Stal', E: 210_000, G: 81_000, alfaT: 1.2e-5, ciezar: 78.5 })) }, null);
  expect(otworzRygiel('CD')).toBe(false);
});
