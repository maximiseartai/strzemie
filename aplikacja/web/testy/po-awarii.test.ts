import { plytaKwadratowa, pusta, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { licz as liczPowierzchnie, podpowiedz, type Wynik } from '@strzemie/edycja/powierzchnia-wynik';
import { wezDobrane } from '@strzemie/edycja/polaczenia';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Ocena as OcenaBelki, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { CENY_PRZYKLADOWE, punkty } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import { mnoznikiTeraz, wartoscNaSiatce, type Plyta, type Powierzchnia } from '@strzemie/powierzchnie';
import { analizuj, nowyProjekt, projektStartowy } from '@strzemie/silnik';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { createElement, useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Oddane, Praca } from '../src/powierzchnia/pracownik.ts';
import { Odpowiedz as OdpowiedzPowierzchni } from '../src/powierzchnia/Kolumna.tsx';
import { Szczyt } from '../src/powierzchnia/Szczyt.tsx';
import { ustaw as ustawEkran } from '../src/powierzchnia/stan.ts';
import { SIATKI, useLiczenie, useWynik } from '../src/powierzchnia/wynik.ts';
import { otworzPowierzchnie, usePowierzchnia, zamknijPowierzchnie, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { otworzTeczke, useTeczka, zakonczGestTeczki, zamknijTeczke, zmienTeczke } from '../src/stan/teczka.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { Odpowiedz as OdpowiedzStropu } from '../src/teczka/Kolumna.tsx';
import { dobierz, useSprawdzajStrop, useSprawdzanie, type UmowaStropu } from '../src/teczka/sprawdzanie.ts';
import { policzObwiednie } from '../src/uklad/obwiednia.ts';
import { Odpowiedz as OdpowiedzRamy } from '../src/uklad/Odpowiedz.tsx';
import type { UmowaObwiedni } from '../src/uklad/useWidziany.ts';
import type { Postep, Zlecenie as ZlecenieZadania } from '../src/zadania/licz.ts';
import { NAJDLUZSZA_CISZA_MS } from '../src/stan/wykonawcy.ts';
import OdpowiedzZnajdz from '../src/znajdz/Odpowiedz.tsx';
import { usePrzeglad, useUstalone, type UmowaPrzegladu, type UmowaSprawdzenia } from '../src/znajdz/praca.ts';
import { pracownikWTescie, reczneWatki, type ReczneWatki } from './reczny-watek.ts';
import { naEkranie, strona } from './strona-w-pamieci.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function wywrocDwaRazy<P, K>(watki: ReczneWatki<P, K>): void {
  naEkranie(() => watki.liczacy().wywrocSie());
  naEkranie(() => watki.liczacy().wywrocSie());
}

const mierzCisze = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

function zamilczDwaRazy(): void {
  for (let i = 0; i < 2; i++) naEkranie(() => void vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS));
}

function zamilczPrzyKazdym(watki: Pick<ReczneWatki<unknown, unknown>, 'czekaja'>): void {
  for (let i = 0; watki.czekaja().length > 0; i++) {
    if (i > 50) expect.fail('program pyta w kółko o to samo');
    zamilczDwaRazy();
  }
}

const TRWALO = 'Liczenie trwało za długo, więc program je przerwał.';

describe('obwiednia dużej ramy', () => {
  const mala = zbudujZaczatek('projekt');
  const duza: Uklad = { ...mala, obciazenia: Array.from({ length: 4 }, (_, i) => mala.obciazenia.map((o) => ({ ...o, id: `${o.id}-${i}` }))).flat() };
  const watki = reczneWatki<UmowaObwiedni['pytanie'], UmowaObwiedni['odpowiedz']>();

  const otworzRame = () => {
    useUklad.setState((u) => ({ uklad: { ...duza }, sesja: u.sesja + 1 }));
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

  it('gdy dwa razy się nie policzyła, ekran mówi to zdaniem i nie podaje innej liczby', () => {
    const ekran = otworzRame();
    wywrocDwaRazy(watki);

    expect(ekran.tekst()).toContain('Nie udało się policzyć obwiedniKażda zmiana ramy liczy ją od nowa. Pojedyncze schematy widać dalej.');
    expect(ekran.tekst()).not.toContain('kNm');
    ekran.zamknij();
  });

  it('gdy wątek dwa razy zamilkł, ekran mówi, że trwało to za długo i co zmniejszyć', () => {
    mierzCisze();
    const ekran = otworzRame();
    zamilczDwaRazy();

    expect(ekran.tekst()).toContain(`Nie udało się policzyć obwiedni${TRWALO} Zmniejsz liczbę prętów albo obciążeń. Pojedyncze schematy widać dalej.`);
    expect(ekran.tekst()).not.toContain('kNm');
    ekran.zamknij();
  });
});

function Znajdz({ zlecenie }: { readonly zlecenie: Zlecenie }) {
  const { przeglad, porazka } = usePrzeglad(zlecenie);
  const { ustalone, porazka: nieSprawdzono } = useUstalone(useMemo(() => (przeglad ? { przeglad, widoczne: punkty(przeglad.przekroje, 'koszt'), kryterium: 'koszt', wskazany: null } : null), [przeglad]));

  return createElement(OdpowiedzZnajdz, { ustalone, nieudane: porazka ? { co: 'przeglad', powod: porazka } : nieSprawdzono ? { co: 'silnik', powod: nieSprawdzono } : null, aktualna: true, najnizsza: null });
}

describe('znajdź belkę', () => {
  const projekt = projektStartowy();
  const z = zBelki(projekt, analizuj(projekt));

  const naJednaPorcje = (L: number): Zlecenie => {
    const zlecenie = zloz(szukane({ L, g: null, q: null, kategoria: null, otulina: null }, z), z, projekt, CENY_PRZYKLADOWE);

    return { ...zlecenie, zadanie: { ...zlecenie.zadanie, betony: [30], szerokosci: [400], wysokosci: [L < 5 ? 700 : 800] } };
  };

  const watki = reczneWatki<UmowaPrzegladu['pytanie'] | UmowaSprawdzenia['pytanie'], Przekroj[] | [number, OcenaBelki][]>();
  const DOBRA: OcenaBelki = { przekroczone: [], najblizej: { nazwa: 'Zginanie', wytezenie: 0.9 }, stal: 100, koszt: 1000 };

  const oddaj = (): void => naEkranie(() => watki.liczacy().oddaj((p) => ('porcja' in p ? przejrzyj(p.zadanie, p.porcja) : p.widoczne.map((_, nr): [number, OcenaBelki] => [nr, DOBRA]))));

  beforeEach(watki.podstaw);

  const poZnalezieniuNaCzteryMetry = () => {
    const ekran = strona(Znajdz);
    ekran.pokaz({ zlecenie: naJednaPorcje(4) });
    oddaj();
    oddaj();

    expect(ekran.tekst()).toMatch(/Najtańsza belka 400\s×\s700/u);
    ekran.pokaz({ zlecenie: naJednaPorcje(5) });

    return ekran;
  };

  it.each<[string, () => void, string]>([
    ['przegląd', () => undefined, 'Przegląd belek się nie udał.'],
    ['silnik', oddaj, 'Silnik nie sprawdził tych belek.'],
  ])('gdy dla nowej rozpiętości wywróci się %s, znika belka znaleziona dla starej, a zostaje zdanie', (_, najpierw, zdanie) => {
    const ekran = poZnalezieniuNaCzteryMetry();
    najpierw();
    wywrocDwaRazy(watki);

    expect(ekran.tekst()).toContain(`Nie udało się znaleźć belki${zdanie}`);
    expect(ekran.tekst()).not.toContain('700');
    ekran.pokaz({ zlecenie: naJednaPorcje(5) });
    oddaj();
    oddaj();

    expect(ekran.tekst()).toMatch(/Najtańsza belka 400\s×\s800/u);
    ekran.zamknij();
  });

  it.each<[string, () => void, string]>([
    ['przegląd', () => undefined, 'Przegląd belek się nie udał.'],
    ['silnik', oddaj, 'Silnik nie sprawdził tych belek.'],
  ])('gdy dla nowej rozpiętości zamilknie %s, ekran mówi, że trwało to za długo', (_, najpierw, zdanie) => {
    mierzCisze();
    const ekran = poZnalezieniuNaCzteryMetry();
    najpierw();
    zamilczDwaRazy();

    expect(ekran.tekst()).toContain(`Nie udało się znaleźć belki${zdanie} ${TRWALO} Zmień którąś wartość, a program spróbuje jeszcze raz.`);
    ekran.zamknij();
  });
});

const policzona = (powierzchnia: Powierzchnia): Wynik => liczPowierzchnie({ powierzchnia, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });

function Ekran() {
  useLiczenie();
  const p = usePowierzchnia((s) => s.powierzchnia);

  return p && createElement(OdpowiedzPowierzchni, { p });
}

const otworzNaEkranie = (p: Powierzchnia) => {
  zamknijPowierzchnie();
  const ekran = strona(Ekran);
  ekran.pokaz({});
  naEkranie(() => otworzPowierzchnie(p));

  return ekran;
};

describe('ściana i płyta', () => {
  const stara: Plyta = plytaKwadratowa();
  const nowa: Plyta = { ...stara, grubosc: 180 };
  const watki = reczneWatki<Praca, Oddane>();
  const oddaj = (): void => naEkranie(() => watki.liczacy().oddaj((p) => (p.co === 'obraz' ? { co: 'obraz', wynik: policzona(p.zlecenie.powierzchnia), ms: 0 } : p.co === 'podpowiedz' ? { co: 'podpowiedz', wynik: podpowiedz(p.powierzchnia) } : expect.fail('to nie jest obraz'))));

  beforeEach(() => {
    watki.podstaw();
    ustawEkran({ pokaz: 'ugiecie' });
  });

  it('gdy liczenie nowej grubości dwa razy się wywróci, zamiast starego ugięcia stoi zdanie, a następna zmiana liczy dalej', () => {
    const ekran = otworzNaEkranie(stara);
    oddaj();

    expect(ekran.tekst()).toContain('Płyta ugina się o');
    naEkranie(() => zmienPowierzchnie(() => nowa));
    wywrocDwaRazy(watki);

    expect(ekran.tekst()).toContain('Nie udało się policzyć płyty');
    expect(ekran.tekst()).not.toContain('ugina się');
    naEkranie(() => zmienPowierzchnie(() => stara));

    expect(ekran.tekst()).toContain('Liczę');
    oddaj();

    expect(ekran.tekst()).toContain('Płyta ugina się o');
    ekran.zamknij();
  });

  it('gdy wątek dwa razy zamilkł, zamiast „Liczę” stoi, co zmniejszyć', () => {
    mierzCisze();
    const ekran = otworzNaEkranie(stara);
    zamilczDwaRazy();

    expect(ekran.tekst()).toContain(`Nie udało się policzyć płyty${TRWALO} Uprość kształt albo zmniejsz liczbę przypadków obciążenia.`);
    ekran.zamknij();
  });

  it('gdy dwa razy wywróci się szukanie kratownicy, ekran nie zostaje przy szukaniu', () => {
    const ekran = otworzNaEkranie(scianaZOknem());
    naEkranie(() => ustawEkran({ pokaz: 'kratownica' }));

    while (watki.czekaja().some((p) => p.co === 'obraz')) naEkranie(() => watki.wszystkie.find((w) => w.skrzynka[0]?.co === 'obraz')?.oddaj((p) => (p.co === 'obraz' ? { co: 'obraz', wynik: policzona(p.zlecenie.powierzchnia), ms: 0 } : expect.fail('to nie jest obraz'))));
    wywrocDwaRazy(watki);

    expect(ekran.tekst()).toContain('Nie udało się poszukać kratownicy');
    ekran.zamknij();
  });

  it('po otwarciu innej płyty nie pojawia się wynik poprzedniej, a potem przychodzi jej własny', () => {
    const ekran = otworzNaEkranie(stara);
    naEkranie(() => otworzPowierzchnie(nowa));
    oddaj();

    expect(ekran.tekst()).toContain('Liczę');
    oddaj();

    expect(ekran.tekst()).toContain('Płyta ugina się o');
    ekran.zamknij();
  });

  it('pusta kartka otwarta w trakcie liczenia nie dostaje wyniku płyty, która czekała', () => {
    const ekran = otworzNaEkranie(stara);
    naEkranie(() => zmienPowierzchnie(() => nowa));
    naEkranie(() => otworzPowierzchnie(pusta('plyta')));

    while (watki.czekaja().length > 0) oddaj();

    expect(useWynik.getState().wynik).toBeNull();
    ekran.zamknij();
  });
});

const pierwsze = (ile: number) => (p: Praca): Oddane => (p.co === 'szczyt' ? { co: 'szczyt', wartosci: p.gestosci.slice(0, ile).map((gestosc) => wartoscNaSiatce(p.powierzchnia, mnoznikiTeraz(p.powierzchnia), p.miejsce, gestosc)) } : expect.fail('to nie jest szczyt'));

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
    naEkranie(() => watki.liczacy().oddaj(pierwsze(SIATKI.length)));

    expect(ekran.tekst()).toBe(`Moment pod siłą${zdanie}`);
    ekran.zamknij();
  });

  it('gdy druga próba padnie po rzadkiej siatce, jej liczba zostaje pod swoją nazwą, a przy reszcie stoi, że się nie udało', () => {
    const ekran = strona(Szczyt);
    ekran.pokaz({ p: zSila });
    naEkranie(() => watki.liczacy().wywrocSie());
    naEkranie(() => watki.liczacy().oddajKawalek(pierwsze(1)));
    naEkranie(() => watki.liczacy().wywrocSie());

    expect(ekran.tekst()).toMatch(/Rzadka siatka[\d,]+\s?kNm\/mZwykła siatkanie udało się policzyćGęsta siatkanie udało się policzyć/u);
    ekran.zamknij();
  });
});

const zGruboscia = (t: Teczka, grubosc: number): Teczka => ({ ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc } } : e)) });

const grubosc = (t: Teczka | null): number | undefined => t?.elementy.flatMap((e) => (e.rodzaj === 'plyta' ? [e.plyta.grubosc] : []))[0];

function Strop() {
  useSprawdzajStrop();
  const t = useTeczka((s) => s.teczka);

  return t && createElement(OdpowiedzStropu, { t });
}

const otworzStropHali = () => {
  zamknijTeczke();
  useSprawdzanie.setState({ oceny: new Map(), nieudane: new Map(), dobiera: false, nieDobrano: null });
  const ekran = strona(Strop);
  ekran.pokaz({});
  naEkranie(() => otworzTeczke(stropHali()));

  return ekran;
};

describe('strop', () => {
  const watki = reczneWatki<UmowaStropu['pytanie'], UmowaStropu['odpowiedz']>();

  beforeEach(watki.podstaw);

  afterEach(() => {
    zamknijTeczke();

    while (watki.czekaja().length > 0) watki.liczacy().zglosBlad();
  });

  it('gdy sprawdzenie jednego elementu dwa razy się wywróci, program sprawdza pozostałe i mówi, którego nie sprawdził', () => {
    const ekran = otworzStropHali();
    const pytania = new Set<string>();

    while (watki.czekaja().length > 0) {
      const [p] = watki.czekaja();

      if (p?.rodzaj === 'element') pytania.add(p.id);
      wywrocDwaRazy(watki);
    }

    expect(pytania.size).toBeGreaterThan(1);
    expect(ekran.tekst()).toContain('Nie udało się sprawdzić: ');
    naEkranie(() => zmienTeczke((t) => zGruboscia(t, 240)));

    expect(ekran.tekst()).toContain('Sprawdzam strop');
    expect(ekran.tekst()).not.toContain('Nie udało się');
    ekran.zamknij();
  });

  it('gdy wątek milczy przy każdym elemencie, sprawdzanie i tak się kończy, a ekran mówi, co zmniejszyć', () => {
    mierzCisze();
    const ekran = otworzStropHali();

    zamilczPrzyKazdym(watki);

    expect(ekran.tekst()).toContain(`${TRWALO} Zmniejsz liczbę przęseł albo obciążeń tego elementu.`);
    ekran.zamknij();
  });

  it('gdy zamilknie dobór prętów, przestaje się kręcić i zostaje po nim powód', () => {
    mierzCisze();
    const ekran = otworzStropHali();
    naEkranie(() => dobierz('prety', () => expect.fail('dobór się nie udał')));

    zamilczPrzyKazdym(watki);
    const { dobiera, nieDobrano } = useSprawdzanie.getState();

    expect([dobiera, nieDobrano?.powod]).toEqual([false, 'zaDlugo']);
    ekran.zamknij();
  });

  it('awaria sprawdzania nie gubi doboru, a dobór zlecony przed zmianą grubości nie cofa tej zmiany', () => {
    const ekran = otworzStropHali();
    naEkranie(() => zmienTeczke((t) => zGruboscia(t, 160)));
    naEkranie(zakonczGestTeczki);
    const dobrane: number[] = [];

    naEkranie(() => dobierz('prety', (przed, po) => {
      dobrane.push(1);
      zmienTeczke((t) => wezDobrane(t, przed, po));
    }));
    naEkranie(() => zmienTeczke((t) => zGruboscia(t, 240)));

    if (watki.czekaja()[0]?.rodzaj === 'element') naEkranie(() => watki.liczacy().wywrocSie());

    expect(watki.czekaja()[0]?.rodzaj).toBe('dobor');
    naEkranie(() => watki.liczacy().oddaj((p) => (p.rodzaj === 'dobor' ? { rodzaj: 'dobor', teczka: p.teczka } : expect.fail('to nie jest dobór'))));

    expect([dobrane, grubosc(useTeczka.getState().teczka)]).toEqual([[1], 240]);
    ekran.zamknij();
  });

  it('dobór zlecony na jednym stropie nie trafia do stropu otwartego po nim', () => {
    const ekran = otworzStropHali();
    const dobrane: number[] = [];
    naEkranie(() => dobierz('prety', () => void dobrane.push(1)));
    naEkranie(() => otworzTeczke(stropHali()));

    expect(useSprawdzanie.getState().dobiera).toBe(false);

    while (watki.czekaja().length > 0) naEkranie(() => watki.liczacy().oddaj((p) => (p.rodzaj === 'dobor' ? { rodzaj: 'dobor', teczka: p.teczka } : { rodzaj: 'element', ocena: null })));

    expect(dobrane).toEqual([]);
    ekran.zamknij();
  });
});

it('zadanie, którego nie da się policzyć, zgłasza to stronie, choć liczy się na raty', async () => {
  const { zlec, wyslane } = pracownikWTescie<ZlecenieZadania, Postep>();
  await import('../src/zadania/pracownik.ts');

  const psujaceSie: ZlecenieZadania = {
    zadanie: noweZadanie(nowyProjekt(), 1), ile: 1, podglad: false,
    get od(): number {
      throw new Error('silnik się wywrócił');
    },
  };

  zlec({ co: 'policz', pytanie: psujaceSie });
  await vi.waitFor(() => expect(wyslane).toEqual([{ co: 'blad' }]));
});
