import { plytaKwadratowa } from '@strzemie/edycja/powierzchnia-wzory';
import { licz as liczPowierzchnie, type Wynik } from '@strzemie/edycja/powierzchnia-wynik';
import { wezDobrane } from '@strzemie/edycja/polaczenia';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { CENY_PRZYKLADOWE, punkty } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import { mnoznikiTeraz, zaleznoscOdSiatki, type Plyta } from '@strzemie/powierzchnie';
import { analizuj, nowyProjekt, projektStartowy } from '@strzemie/silnik';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Porcja, WariantBelki, Zadanie as Szukanie } from '@strzemie/uproszczony';
import type { Zadanie } from '@strzemie/zadania';
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Oddane, Praca } from '../src/powierzchnia/pracownik.ts';
import { SIATKI, useLiczenie, useSzczyt, useWynik } from '../src/powierzchnia/wynik.ts';
import type { Badanie } from '../src/stan/liczydlo.ts';
import { otworzPowierzchnie, zamknijPowierzchnie, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { otworzTeczke, useTeczka, zakonczGestTeczki, zamknijTeczke, zmienTeczke } from '../src/stan/teczka.ts';
import type { Wiadomosc, Zlecenie as Proba } from '../src/stan/zniszczenie.worker.ts';
import { dobierz, useSprawdzajStrop, useSprawdzanie, type OdpowiedzPracownika, type ZlecenieStropu } from '../src/teczka/sprawdzanie.ts';
import { widziany, wynikRamy } from '../src/uklad/wynik.ts';
import { usePrzeglad, useUstalone, type DoUstalenia } from '../src/znajdz/praca.ts';
import type { Postep, Zlecenie as ZlecenieZadania } from '../src/zadania/licz.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, naEkraniePoObietnicach, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

function dzisZlamana(obietnica: string, trzyma: () => Promise<boolean> | boolean): void {
  it(`dziś złamana: ${obietnica}`, async () => {
    expect(await trzyma(), 'Obietnica już trzyma. Usuń ją ze „znane” w opis.json, popraw model i zamień ten test na zwykły.').toBe(false);
  });
}

const noweLiczydlo = async () => {
  vi.resetModules();
  const { zbadaj } = await import('../src/stan/liczydlo.ts');
  const watki = reczneWatki<Proba, Wiadomosc>();
  const badania: Badanie[] = [];

  return { watki, badania, zbadaj: (projekt = nowyProjekt()) => zbadaj('belka', projekt, 'srednie', 'zawsze', (b) => void badania.push(b)) };
};

const useZnajdzBelke = (zlecenie: Zlecenie) => {
  const przeglad = usePrzeglad(zlecenie);
  const doUstalenia = useMemo((): DoUstalenia | null => (przeglad ? { przeglad, widoczne: punkty(przeglad.przekroje, 'koszt'), kryterium: 'koszt', wskazany: null } : null), [przeglad]);

  return { przeglad, ustalone: useUstalone(doUstalenia) };
};

const policzona = (powierzchnia: Plyta): Wynik => liczPowierzchnie({ powierzchnia, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });

const zGruboscia = (t: Teczka, grubosc: number): Teczka => ({ ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc } } : e)) });

const grubosc = (t: Teczka | null): number | undefined => t?.elementy.flatMap((e) => (e.rodzaj === 'plyta' ? [e.plyta.grubosc] : []))[0];

const wezNowe = (przed: Teczka, po: Teczka): void => zmienTeczke((t) => wezDobrane(t, przed, po));

describe('próba do zniszczenia', () => {
  dzisZlamana('gdy kod próby się nie pobrał, następna belka i tak dostaje działający wątek', async () => {
    const { watki, zbadaj } = await noweLiczydlo();
    zbadaj();
    watki.ostatni().niePobierzKodu();
    zbadaj();

    return watki.czekaja().length === 1;
  });

  dzisZlamana('po awarii powrót do tej samej belki liczy ją jeszcze raz', async () => {
    const { watki, zbadaj } = await noweLiczydlo();
    const belka = nowyProjekt();
    zbadaj(belka);
    watki.ostatni().wywrocSie();
    zbadaj(belka);

    return watki.czekaja().length === 1;
  });
});

dzisZlamana('obwiednia, która się nie policzyła, nie ustępuje po cichu wszystkim obciążeniom naraz', () => {
  const rama = zbudujZaczatek('projekt');
  const calosc = wynikRamy(rama);

  return widziany(rama, calosc, 'obwiednia', null) !== calosc;
});

describe('znajdź belkę', () => {
  const projekt = projektStartowy();
  const z = zBelki(projekt, analizuj(projekt));

  const naJednaPorcje = (L: number): Zlecenie => {
    const zlecenie = zloz({ ...szukane({ L, g: null, q: null, kategoria: null, otulina: null }, z), L }, z, projekt, CENY_PRZYKLADOWE);

    return { ...zlecenie, zadanie: { ...zlecenie.zadanie, betony: [30], szerokosci: [400], wysokosci: [700] } };
  };

  const watki = reczneWatki<{ zadanie: Szukanie; porcja: Porcja } | { warianty: readonly WariantBelki[] }, Przekroj[] | Ocena[]>();
  const przegladaj = (): void => watki.liczacy().oddaj((praca) => ('zadanie' in praca ? przejrzyj(praca.zadanie, praca.porcja) : expect.fail('to nie jest przegląd')));
  const potwierdz = (): void => watki.liczacy().oddaj((praca) => ('warianty' in praca ? praca.warianty.map(() => ({ przekroczone: [], najblizej: { nazwa: 'Zginanie', wytezenie: 0.9 }, stal: 100, koszt: 1000 })) : expect.fail('to nie jest sprawdzenie')));

  beforeEach(watki.podstaw);

  const poZnalezieniuNaCzteryMetry = async () => {
    const ekran = zamontuj(useZnajdzBelke);
    ekran.zmien(naJednaPorcje(4));
    naEkranie(przegladaj);
    await naEkraniePoObietnicach(potwierdz);

    expect(ekran.widac()?.ustalone?.przeglad.zlecenie.zadanie.L).toBe(4000);
    ekran.zmien(naJednaPorcje(5));

    return ekran;
  };

  dzisZlamana('gdy przegląd dla nowej rozpiętości się wywróci, znika belka znaleziona dla starej', async () => {
    const ekran = await poZnalezieniuNaCzteryMetry();
    await naEkraniePoObietnicach(() => watki.liczacy().wywrocSie());
    const { przeglad, ustalone } = ekran.widac() ?? expect.fail('strona zniknęła');
    ekran.odmontuj();

    expect(przeglad).toBeNull();

    return ustalone?.przeglad.zlecenie.zadanie.L !== 4000;
  });

  dzisZlamana('gdy silnik nie sprawdzi belki dla nowej rozpiętości, znika belka znaleziona dla starej', async () => {
    const ekran = await poZnalezieniuNaCzteryMetry();
    await naEkraniePoObietnicach(przegladaj);
    await naEkraniePoObietnicach(() => watki.liczacy().wywrocSie());
    const { ustalone } = ekran.widac() ?? expect.fail('strona zniknęła');
    ekran.odmontuj();

    return ustalone?.przeglad.zlecenie.zadanie.L !== 4000;
  });
});

describe('ściana i płyta', () => {
  const [stara, nowa] = [plytaKwadratowa(), { ...plytaKwadratowa(), grubosc: 180 }];
  const watki = reczneWatki<Praca, Oddane>();

  beforeEach(watki.podstaw);

  const strona = () => {
    zamknijPowierzchnie();
    const ekran = zamontuj(useLiczenie);
    ekran.zmien(undefined);
    naEkranie(() => otworzPowierzchnie(stara));

    return ekran;
  };

  dzisZlamana('gdy liczenie nowej grubości się wywróci, nie zostaje wynik starej', async () => {
    const wynikStarej = policzona(stara);
    const ekran = strona();
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: wynikStarej, ms: 0 })));
    naEkranie(() => zmienPowierzchnie(() => nowa));
    naEkranie(() => watki.liczacy().wywrocSie());
    const { wynik } = useWynik.getState();
    ekran.odmontuj();

    return wynik !== wynikStarej;
  });

  dzisZlamana('po otwarciu innej płyty nie pojawia się wynik poprzedniej', async () => {
    const ekran = strona();
    naEkranie(() => otworzPowierzchnie(nowa));
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: policzona(stara), ms: 0 })));
    const { wynik } = useWynik.getState();
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: policzona(nowa), ms: 0 })));
    ekran.odmontuj();

    return wynik === null;
  });
});

describe('szczyt pod siłą', () => {
  const miejsce = { x: 3, y: 3 };
  const naSiatkach = (p: Plyta) => (praca: Praca): Oddane => (praca.co === 'szczyt' ? { co: 'szczyt', wynik: zaleznoscOdSiatki(p, mnoznikiTeraz(p), miejsce, [praca.gestosc]) } : expect.fail('to nie jest szczyt'));

  dzisZlamana('na płycie bez podpór ekran nie zostaje przy „liczę”', async () => {
    const watki = reczneWatki<Praca, Oddane>();
    const bezPodpor: Plyta = { ...plytaKwadratowa(), podpory: [] };
    const ekran = zamontuj((p: Plyta) => useSzczyt(p, miejsce));
    ekran.zmien(bezPodpor);

    for (const _ of SIATKI) naEkranie(() => watki.liczacy().oddaj(naSiatkach(bezPodpor)));

    expect(ekran.widac()).toHaveLength(SIATKI.length);

    return ekran.widac()?.every((v) => v !== null) ?? false;
  });

  dzisZlamana('gdy rzadka siatka się wywróci, liczba ze zwykłej nie staje pod nazwą „Rzadka”', async () => {
    const watki = reczneWatki<Praca, Oddane>();
    const plyta = plytaKwadratowa();
    const ekran = zamontuj((p: Plyta) => useSzczyt(p, miejsce));
    ekran.zmien(plyta);
    naEkranie(() => watki.liczacy().wywrocSie());
    naEkranie(() => watki.liczacy().oddaj(naSiatkach(plyta)));
    const zwykla = zaleznoscOdSiatki(plyta, mnoznikiTeraz(plyta), miejsce, [SIATKI[1]])?.[0];

    return ekran.widac()?.[0]?.trojkatow !== zwykla?.trojkatow;
  });
});

const stronaStropu = () => {
  zamknijTeczke();
  useSprawdzanie.setState({ oceny: new Map(), dobiera: false });
  const ekran = zamontuj(useSprawdzajStrop);
  ekran.zmien(undefined);
  naEkranie(() => otworzTeczke(stropHali()));

  return ekran;
};

describe('strop', () => {
  const watki = reczneWatki<ZlecenieStropu, OdpowiedzPracownika>();

  beforeEach(watki.podstaw);

  dzisZlamana('gdy sprawdzenie jednego elementu się wywróci, program sprawdza pozostałe', async () => {
    const ekran = stronaStropu();
    naEkranie(() => watki.liczacy().wywrocSie());
    const czekaja = watki.czekaja().length;
    ekran.odmontuj();

    return czekaja === 1;
  });

  dzisZlamana('dobór zlecony przed zmianą grubości nie cofa tej zmiany', async () => {
    const ekran = stronaStropu();
    naEkranie(() => zmienTeczke((t) => zGruboscia(t, 160)));
    naEkranie(zakonczGestTeczki);
    naEkranie(() => dobierz('prety', wezNowe));
    naEkranie(() => zmienTeczke((t) => zGruboscia(t, 240)));
    naEkranie(() => watki.liczacy().wywrocSie());
    naEkranie(() => dobierz('prety', wezNowe));
    naEkranie(() => watki.liczacy().oddaj((z) => (z.rodzaj === 'dobor' ? { rodzaj: 'dobor', nr: z.nr, teczka: z.teczka } : expect.fail('to nie jest dobór'))));
    const zostalo = grubosc(useTeczka.getState().teczka);
    ekran.odmontuj();

    return zostalo === 240;
  });
});

interface PracownikZadan {
  onmessage: ((zdarzenie: { data: { nr: number; zlecenie: Omit<ZlecenieZadania, 'zadanie'> & { zadanie: Omit<Zadanie, 'wzor'> } } }) => Promise<void>) | null;
  postMessage: (w: { nr: number; postep: Postep }) => void;
}

dzisZlamana('zadanie, którego nie da się policzyć, zgłasza to stronie', async () => {
  const wyslane: Postep[] = [];
  const pracownik: PracownikZadan = { onmessage: null, postMessage: ({ postep }) => void wyslane.push(postep) };
  vi.stubGlobal('self', pracownik);
  await import('../src/zadania/pracownik.ts');
  const { wzor: _, ...bezWzoru } = noweZadanie(nowyProjekt(), 1);
  const przebieg = expect(async () => pracownik.onmessage?.({ data: { nr: 1, zlecenie: { zadanie: bezWzoru, od: 1, ile: 1, podglad: false } } }));

  await przebieg.rejects.toThrow();

  return wyslane.length > 0;
});
