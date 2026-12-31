import { plytaKwadratowa, pusta } from '@strzemie/edycja/powierzchnia-wzory';
import { licz as liczPowierzchnie, type Wynik } from '@strzemie/edycja/powierzchnia-wynik';
import { wezDobrane } from '@strzemie/edycja/polaczenia';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { CENY_PRZYKLADOWE, punkty } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import { mnoznikiTeraz, wartoscNaSiatce, type Plyta } from '@strzemie/powierzchnie';
import { analizuj, nowyProjekt, projektStartowy, type StanKombinacji } from '@strzemie/silnik';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Porcja, WariantBelki, Zadanie as Szukanie } from '@strzemie/uproszczony';
import type { Zadanie } from '@strzemie/zadania';
import type { Uklad } from '@strzemie/uklady';
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Oddane, Praca } from '../src/powierzchnia/pracownik.ts';
import { Szczyt } from '../src/powierzchnia/Szczyt.tsx';
import { SIATKI, useLiczenie, useSzczyt, useWynik } from '../src/powierzchnia/wynik.ts';
import type { Badanie } from '../src/stan/liczydlo.ts';
import { otworzPowierzchnie, zamknijPowierzchnie, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { otworzTeczke, useTeczka, zakonczGestTeczki, zamknijTeczke, zmienTeczke } from '../src/stan/teczka.ts';
import { useUklad } from '../src/stan/uklad.ts';
import type { Wiadomosc, Zlecenie as Proba } from '../src/stan/zniszczenie.worker.ts';
import { dobierz, useSprawdzajStrop, useSprawdzanie, type OdpowiedzPracownika, type ZlecenieStropu } from '../src/teczka/sprawdzanie.ts';
import { policzObwiednie, type Obwiednie } from '../src/uklad/obwiednia.ts';
import { Odpowiedz as OdpowiedzRamy } from '../src/uklad/Odpowiedz.tsx';
import { usePrzeglad, useUstalone, type DoUstalenia } from '../src/znajdz/praca.ts';
import type { Postep, Zlecenie as ZlecenieZadania } from '../src/zadania/licz.ts';
import { reczneWatki } from './reczny-watek.ts';
import { strona } from './strona-w-pamieci.ts';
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

describe('obwiednia dużej ramy', () => {
  const mala = zbudujZaczatek('projekt');
  const duza: Uklad = { ...mala, obciazenia: Array.from({ length: 4 }, (_, i) => mala.obciazenia.map((o) => ({ ...o, id: `${o.id}-${i}` }))).flat() };
  const watki = reczneWatki<{ u: Uklad; stan: StanKombinacji }, Obwiednie | null>();

  const otworzRame = () => {
    useUklad.setState({ uklad: { ...duza } });
    const ekran = strona(OdpowiedzRamy);
    ekran.pokaz({});

    return ekran;
  };

  beforeEach(watki.podstaw);

  it('dopóki się liczy, na ekranie nie stoi mniejszy moment ze wszystkich obciążeń naraz', () => {
    const ekran = otworzRame();

    expect(ekran.tekst()).toContain('Liczę obwiednię');
    expect(ekran.tekst()).not.toContain('kNm');
    naEkranie(() => watki.liczacy().oddaj(({ u, stan }) => policzObwiednie(u, stan)));

    expect(ekran.tekst()).toContain('Moment do');
    ekran.zamknij();
  });

  it('gdy się nie policzyła, ekran mówi to zdaniem i nie podaje innej liczby', () => {
    const ekran = otworzRame();
    naEkranie(() => watki.liczacy().wywrocSie());

    expect(ekran.tekst()).toContain('Nie udało się policzyć obwiedni');
    expect(ekran.tekst()).not.toContain('kNm');
    ekran.zamknij();
  });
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

  const stronaPowierzchni = () => {
    zamknijPowierzchnie();
    const ekran = zamontuj(useLiczenie);
    ekran.zmien(undefined);
    naEkranie(() => otworzPowierzchnie(stara));

    return ekran;
  };

  dzisZlamana('gdy liczenie nowej grubości się wywróci, nie zostaje wynik starej', async () => {
    const wynikStarej = policzona(stara);
    const ekran = stronaPowierzchni();
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: wynikStarej, ms: 0 })));
    naEkranie(() => zmienPowierzchnie(() => nowa));
    naEkranie(() => watki.liczacy().wywrocSie());
    const { wynik } = useWynik.getState();
    ekran.odmontuj();

    return wynik !== wynikStarej;
  });

  it('po otwarciu innej płyty nie pojawia się wynik poprzedniej, a potem przychodzi jej własny', () => {
    const wynikNowej = policzona(nowa);
    const ekran = stronaPowierzchni();
    naEkranie(() => otworzPowierzchnie(nowa));
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: policzona(stara), ms: 0 })));

    expect(useWynik.getState()).toMatchObject({ wynik: null, dobry: null });
    naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: wynikNowej, ms: 0 })));

    expect(useWynik.getState().wynik).toBe(wynikNowej);
    ekran.odmontuj();
  });

  it('pusta kartka otwarta w trakcie liczenia nie dostaje wyniku płyty, która czekała', () => {
    const ekran = stronaPowierzchni();
    naEkranie(() => zmienPowierzchnie(() => nowa));
    naEkranie(() => otworzPowierzchnie(pusta('plyta')));

    while (watki.czekaja().length > 0) naEkranie(() => watki.liczacy().oddaj(() => ({ co: 'obraz', wynik: policzona(stara), ms: 0 })));

    expect(useWynik.getState().wynik).toBeNull();
    ekran.odmontuj();
  });
});

const naSiatce = (praca: Praca): Oddane => (praca.co === 'szczyt' ? { co: 'szczyt', wynik: wartoscNaSiatce(praca.powierzchnia, mnoznikiTeraz(praca.powierzchnia), praca.miejsce, praca.gestosc) } : expect.fail('to nie jest szczyt'));

describe('szczyt pod siłą', () => {
  const sila: Plyta['obciazenia'][number] = { id: 'P1', rodzaj: 'sila', przypadek: 'z1', x: 3, y: 3, P: 10 };
  const zSila: Plyta = { ...plytaKwadratowa(), obciazenia: [sila] };
  const otwor: Plyta['otwory'][number] = { id: 'O1', ksztalt: 'wielokat', naroza: [{ id: 'a', x: 2, y: 2 }, { id: 'b', x: 4, y: 2 }, { id: 'c', x: 4, y: 4 }, { id: 'd', x: 2, y: 4 }] };
  const watki = reczneWatki<Praca, Oddane>();

  beforeEach(watki.podstaw);

  it.each<[string, Plyta, string]>([
    ['na płycie bez podpór', { ...zSila, podpory: [] }, 'Policzy się, gdy płyta będzie się trzymać.'],
    ['nad otworem', { ...zSila, otwory: [otwor] }, 'Ta siła stoi poza płytą, więc jej nie zgina.'],
  ])('%s ekran mówi, dlaczego nie ma momentu, i nie zostaje przy „liczę”', (_, p, zdanie) => {
    const ekran = strona(Szczyt);
    ekran.pokaz({ p });

    expect(ekran.tekst()).toContain('liczę');

    while (watki.czekaja().length > 0) naEkranie(() => watki.liczacy().oddaj(naSiatce));

    expect(ekran.tekst()).toBe(`Moment pod siłą${zdanie}`);
    ekran.zamknij();
  });

  dzisZlamana('gdy rzadka siatka się wywróci, liczba ze zwykłej nie staje pod nazwą „Rzadka”', () => {
    const ekran = zamontuj((p: Plyta) => useSzczyt(p, sila));
    ekran.zmien(zSila);
    naEkranie(() => watki.liczacy().wywrocSie());
    naEkranie(() => watki.liczacy().oddaj(naSiatce));
    const zwykla = wartoscNaSiatce(zSila, mnoznikiTeraz(zSila), sila, SIATKI[1]);
    const pierwsza = ekran.widac()?.[0];
    ekran.odmontuj();

    return JSON.stringify(pierwsza) !== JSON.stringify(zwykla);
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
