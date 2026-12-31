import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { KOMUNIKATY } from '@strzemie/narzedzia/okno';
import { zadajPytania } from '@strzemie/obrona';
import { nowyProjekt } from '@strzemie/silnik';
import { odciskBelki, zapiszZadanie, type Wariant } from '@strzemie/zadania';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Tresc as TrescObrony } from '../src/obrona/index.tsx';
import { NIEZACZETA, zadane } from '../src/obrona/rozmowa.ts';
import { useObrona, usePytania } from '../src/obrona/stan.ts';
import { Rozwiazywanie } from '../src/zadania/Rozwiazywanie.tsx';
import { KLOPOT_STUDENTA } from '../src/zadania/KlopotZPamiecia.tsx';
import { Rozdane } from '../src/zadania/Ukladanie.tsx';
import { najwazniejszyKlopot } from '../src/zadania/pamiec.ts';
import type { Rozwiazywane } from '../src/zadania/stan.ts';
import * as warianty from '../src/zadania/useWarianty.ts';
import { belkaNumeru, chwila, coWidziAgent, klopot, NA_CISZE_MS, naKartce, noweOkno, nowaKarta, piszLiczbe, pustaPrzegladarka, TYTUL, WERSJE, wersjaDlaAgenta, wpiszLiczbe, zapisane, type Okno } from './symulacja/okno-zadania.ts';
import { noweRamyNaObrone } from './symulacja/ramy-na-obrone.ts';
import { PamiecPrzegladarki } from './symulacja/pamiec-przegladarki.ts';
import { naEkraniePoObietnicach, zamontuj } from './zamontowany-hak.ts';

interface Dotrzymana {
  readonly jest: unknown;
  readonly powinno: unknown;
}

const obietnica = (nazwa: string, droga: string, przejdz: () => Promise<Dotrzymana>): void => it(`${nazwa}: ${droga}`, async () => {
  const { jest, powinno } = await przejdz();
  expect(jest).toEqual(powinno);
});

let pamiec: PamiecPrzegladarki;

beforeEach(() => {
  pamiec = new PamiecPrzegladarki();
  pustaPrzegladarka(pamiec);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('indexedDB', pamiec.indexedDB);
  vi.stubGlobal('IDBKeyRange', pamiec.IDBKeyRange);
  vi.stubGlobal('fetch', async () => Response.json([]));
});

afterEach(async () => {
  await chwila();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const otworzLink = (okno: Okno, wersja: 1 | 2 = 1): Promise<void> => okno.otworzZadanie(okno.dlaStudenta(WERSJE[wersja]));

async function studentLiczy(okno: Okno): Promise<void> {
  await otworzLink(okno);
  okno.zmienNumer(7);
  wpiszLiczbe(okno, 'M');
  await chwila();
}

function liczby(okno: Okno): readonly string[] | null {
  const kartka = naKartce(okno);

  return kartka && kartka.liczby.filter((l) => l.split(' ')[1] === String(kartka.numer));
}

async function prowadzacyUklada(): Promise<Okno> {
  const okno = await noweOkno();
  await okno.otworzWczytane(WERSJE[1]);
  vi.advanceTimersByTime(NA_CISZE_MS);
  await chwila();

  return okno;
}

function ostrzega(okno: Okno): boolean {
  const { ukladane } = okno.useZadania.getState();

  return ukladane !== null && okno.rozdaneInaczej(ukladane) !== null;
}

function ekranStudenta(postep: warianty.Liczone['postep'], r: Partial<Rozwiazywane> = {}): string {
  vi.spyOn(warianty, 'useWarianty').mockImplementation((zlecenie) => zlecenie && { zlecenie, postep });

  return renderToStaticMarkup(createElement(Rozwiazywanie, { r: { klucz: 'z linku', zadanie: WERSJE[1], numer: 7, odpowiedzi: [], podglad: false, ...r } }));
}

const policzone = (wariant: Wariant): warianty.Liczone['postep'] => ({ probka: [], roznych: { ile: 1, dokladnie: true }, sprawdzonych: 1, odrzucone: { dane: 0, uklad: 0, mechanizm: 0, zbrojenie: 0, warunek: 0 }, bledy: null, klucz: [wariant] });

it('ten sam numer w obu wersjach zadania to dwie różne belki', () => {
  expect(belkaNumeru(1, 7).parametry).not.toEqual(belkaNumeru(2, 7).parametry);
});

const ostrzezenie = (okno: Okno): string | null => {
  const { ukladane } = okno.useZadania.getState();

  return ukladane && (/<\/svg>([^<]+)<\/p>/u.exec(renderToStaticMarkup(createElement(Rozdane, { u: ukladane })))?.[1] ?? null);
};

obietnica('DrugieRozdanieOstrzega', 'prowadzący rozdaje link, zmienia dane i rozdaje drugi raz, a potem mówi, że wszyscy mają nowe', async () => {
  const okno = await prowadzacyUklada();
  okno.rozdano();
  const poPierwszym = ostrzezenie(okno);
  okno.zmienZadanie(() => WERSJE[2]);
  const poZmianie = ostrzezenie(okno);
  okno.rozdano();
  const poDrugim = ostrzezenie(okno);
  okno.wszyscyMajaTeDane();

  return {
    jest: { poPierwszym, poZmianie, poDrugim, naKoniec: ostrzezenie(okno) },
    powinno: { poPierwszym: null, poZmianie: 'Rozdane numery mają teraz inne dane.', poDrugim: 'Część osób może mieć pod tymi numerami inne dane.', naKoniec: null },
  };
});

obietnica('PlikPamietaRozdanie', 'prowadzący rozdaje link, zapisuje zadanie do pliku, otwiera plik i zmienia dane', async () => {
  const okno = await prowadzacyUklada();
  okno.rozdano();
  const { ukladane } = okno.useZadania.getState();
  await okno.otworzPlikZadania(new File([zapiszZadanie(WERSJE[1], ukladane?.rozdane)], 'zadanie.json'));
  const poOtwarciu = ostrzega(okno);
  okno.zmienZadanie(() => WERSJE[2]);

  return { jest: { poOtwarciu, poZmianie: ostrzega(okno) }, powinno: { poOtwarciu: false, poZmianie: true } };
});

obietnica('DrugieOknoPamietaRozdanie', 'w drugim oknie stoi lista sprzed rozdania, prowadzący otwiera z niej zadanie i zmienia dane', async () => {
  const pierwsze = await prowadzacyUklada();
  const drugie = await noweOkno();
  await drugie.wejdz();
  pierwsze.rozdano();
  await pierwsze.zniknij();
  const [zListy] = drugie.useZadania.getState().zapisane ?? [];

  if (zListy) await drugie.otworzZapisane(zListy);
  drugie.zmienZadanie(() => WERSJE[2]);

  return { jest: ostrzega(drugie), powinno: true };
});

const bezZnacznikow = (html = ''): string => html.replaceAll(/<[^>]+>/gu, '');

obietnica('StudentWieOInnychDanych', 'student ma dobrą liczbę, prowadzący poprawia dane, student otwiera nowy link i liczy od nowa', async () => {
  const okno = await noweOkno();
  await otworzLink(okno);
  okno.zmienNumer(7);
  const wpisz = (wersja: 1 | 2): void => okno.odpowiedz({ wielkosc: 'M_Ed', wartosc: belkaNumeru(wersja, 7).wyniki['M_Ed'] ?? null, belka: odciskBelki(belkaNumeru(wersja, 7).dane) });

  const ekran = (wersja: 1 | 2) => {
    const html = ekranStudenta(policzone(belkaNumeru(wersja, 7)), { zadanie: WERSJE[wersja], odpowiedzi: okno.useZadania.getState().rozwiazywane?.odpowiedzi ?? [] });

    return { zdanie: bezZnacznikow(/<h1[^>]*>(.*?)<\/h1>/u.exec(html)?.[1]), przyLiczbie: bezZnacznikow(/id="ocena-M_Ed"[^>]*>(.*?)<\/p>/u.exec(html)?.[1]) };
  };

  wpisz(1);
  const przed = ekran(1);
  await otworzLink(okno, 2);
  const po = ekran(2);
  wpisz(2);

  return {
    jest: { przed, po, policzone: ekran(2) },
    powinno: {
      przed: { zdanie: 'Na razie dobrze: 1 z 3', przyLiczbie: 'Zgadza się.' },
      po: { zdanie: 'Twoja belka ma teraz inne dane', przyLiczbie: 'Ta liczba jest do poprzednich danych.' },
      policzone: { zdanie: 'Na razie dobrze: 1 z 3', przyLiczbie: 'Zgadza się.' },
    },
  };
});

const wracaNaDrugiDzien = async (): Promise<readonly string[] | null> => {
  const okno = await noweOkno();
  await okno.wejdz();
  const [zaczete] = okno.useZadania.getState().zaczete ?? [];

  if (zaczete) await okno.wrocDoZaczetego({ ...zaczete, numer: 7 });

  return liczby(okno);
};

const WYJSCIA_Z_POLA = {
  'zamyka okno': (okno) => okno.zniknij(),
  'wychodzi na belkę': (okno) => okno.useWidok.setState({ strona: 'belka' }),
  'klika link z innym numerem': (okno) => okno.otworzZadanie(okno.dlaStudenta(WERSJE[1], 8)),
  'otwiera inne zadanie': (okno) => okno.otworzZadanie(okno.dlaStudenta({ ...WERSJE[1], tytul: 'Inne zadanie' }, 8)),
  'otwiera plik prowadzącego': (okno) => okno.otworzWczytane(WERSJE[2]),
  'otwiera belkę w programie': (okno) => okno.otworzPrzyklad(nowyProjekt()),
} satisfies Record<string, (okno: Okno) => Promise<void> | void>;

for (const [wyjscie, wyjdz] of Object.entries(WYJSCIA_Z_POLA)) {
  obietnica('LiczbaZPolaWraca', `student wpisuje liczbę bez Entera i ${wyjscie}`, async () => {
    const okno = await noweOkno();
    await otworzLink(okno);
    okno.zmienNumer(7);
    piszLiczbe(okno, 'M');
    await wyjdz(okno);
    await chwila();

    return { jest: await wracaNaDrugiDzien(), powinno: ['M 7 1'] };
  });
}

const wpiszKsi = (okno: Okno, wartosc: number): void => okno.odpowiedz({ wielkosc: 'ksi', wartosc, belka: null });

it('zapis zaczęty przy zamykaniu okna nie zastępuje nowszej liczby z drugiego okna', async () => {
  const [zamykane, drugie] = [await noweOkno(), await noweOkno()];
  await studentLiczy(zamykane);
  await otworzLink(drugie);
  wpiszKsi(zamykane, 71);
  await zamykane.zniknij();
  vi.advanceTimersByTime(1);
  wpiszKsi(drugie, 72);
  await chwila();
  expect(await wracaNaDrugiDzien()).toEqual(['A 7 2', 'M 7 1']);
});

it('zapis, który doszedł mimo zamykania okna, nie wraca drugi raz', async () => {
  const okno = await noweOkno();
  await otworzLink(okno);
  okno.zmienNumer(7);
  piszLiczbe(okno, 'M');
  await okno.zniknijIWroc();
  expect([await wracaNaDrugiDzien(), localStorage.length]).toEqual([['M 7 1'], 0]);
});

async function wDwochOknach(): Promise<readonly [Okno, Okno]> {
  const pierwsze = await prowadzacyUklada();
  const drugie = await noweOkno();
  await otworzZListy(drugie);

  return [pierwsze, drugie];
}

async function otworzZListy(okno: Okno): Promise<void> {
  await okno.wejdz();
  const [zListy] = okno.useZadania.getState().zapisane ?? [];

  if (zListy) await okno.otworzZapisane(zListy);
}

async function mijaCisza(): Promise<void> {
  vi.advanceTimersByTime(NA_CISZE_MS);
  await chwila();
}

const zTytulem = (okno: Okno, tytul: string): Promise<void> => {
  okno.zmienZadanie((z) => ({ ...z, tytul }));

  return mijaCisza();
};

const tytuly = async (): Promise<string[]> => {
  const okno = await noweOkno();
  await okno.wejdz();

  return (okno.useZadania.getState().zapisane ?? []).map((u) => u.zadanie.tytul).toSorted();
};

const pytaO = ({ useZadania }: Okno): string | null => useZadania.getState().zInnegoOkna?.zadanie.tytul ?? null;

obietnica('ZmianaZDrugiegoOknaNieGinie', 'prowadzący zmienia to samo zadanie w dwóch oknach i zostawia obie wersje', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  await zTytulem(pierwsze, 'Grupa 1');
  await zTytulem(drugie, 'Grupa 2');
  const pytania = { pierwsze: pytaO(pierwsze), drugie: pytaO(drugie) };
  await drugie.wybierzWersje('obie');

  return { jest: { pytania, naLiscie: await tytuly() }, powinno: { pytania: { pierwsze: null, drugie: 'Grupa 1' }, naLiscie: ['Grupa 1', 'Grupa 2 (kopia)'] } };
});

obietnica('ZmianaZDrugiegoOknaNieGinie', 'drugie okno pyta, a w pierwszym prowadzący dalej zmienia: „Zostaw moją” pyta jeszcze raz', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  await zTytulem(pierwsze, 'Grupa 1');
  await zTytulem(drugie, 'Grupa 2');
  await zTytulem(pierwsze, 'Grupa 1, poprawiona');
  await drugie.wybierzWersje('moja');
  await chwila();

  return { jest: pytaO(drugie), powinno: 'Grupa 1, poprawiona' };
});

it('„Weź drugą” bierze to, co w nim jest teraz, a nie to, co stało w pytaniu', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  await zTytulem(pierwsze, 'Grupa 1');
  await zTytulem(drugie, 'Grupa 2');
  await zTytulem(pierwsze, 'Grupa 1, poprawiona');
  await drugie.wybierzWersje('z innego okna');
  await chwila();
  expect([pytaO(drugie), await tytuly()]).toEqual([null, ['Grupa 1, poprawiona']]);
});

obietnica('RozdanieZDrugiegoOknaZostaje', 'pierwsze okno rozdaje poprawione dane, a prowadzący w drugim zostawia swoją wersję', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  pierwsze.zmienZadanie(() => WERSJE[2]);
  pierwsze.rozdano();
  await mijaCisza();
  await zTytulem(drugie, 'Grupa 2');
  await drugie.wybierzWersje('moja');

  return { jest: ostrzezenie(drugie), powinno: 'Rozdane numery mają teraz inne dane.' };
});

it('„Wróć do mojej” nie zapomina tego, co rozdano po wyborze wersji z drugiego okna', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  pierwsze.zmienZadanie(() => WERSJE[2]);
  await mijaCisza();
  await zTytulem(drugie, 'Grupa 2');
  await drugie.wybierzWersje('z innego okna');
  drugie.rozdano();
  drugie.powiedziano.mock.lastCall?.[0].onPrzycisk?.();
  expect([drugie.useZadania.getState().ukladane?.zadanie.tytul, ostrzezenie(drugie)]).toEqual(['Grupa 2', 'Rozdane numery mają teraz inne dane.']);
});

it('oba okna mają tę samą treść, a różne rozdania: program łączy je bez pytania', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  pierwsze.zmienZadanie(() => WERSJE[2]);
  pierwsze.rozdano();
  pierwsze.zmienZadanie(() => WERSJE[1]);
  await mijaCisza();
  drugie.rozdano();
  await mijaCisza();
  await mijaCisza();
  expect([pytaO(drugie), ostrzezenie(drugie)]).toEqual([null, 'Część osób może mieć pod tymi numerami inne dane.']);
  const jutro = await noweOkno();
  await otworzZListy(jutro);
  expect([pytaO(jutro), ostrzezenie(jutro)]).toEqual([null, 'Część osób może mieć pod tymi numerami inne dane.']);
});

it('dawna wersja programu w drugiej karcie zapisuje po swojemu: program pyta, zamiast ją nadpisać', async () => {
  const dawny = { klucz: 'a', zadanie: WERSJE[1], od: 1, ile: 30, rozdane: [], zmieniono: '2026-12-30T10:00:00.000Z' };
  pamiec.wloz(['zadania', 'a'], dawny);
  const okno = await noweOkno();
  await otworzZListy(okno);
  pamiec.wloz(['zadania', 'a'], { ...dawny, zadanie: { ...WERSJE[1], tytul: 'Z dawnej karty' }, zmieniono: '2026-12-31T10:00:00.000Z' });
  await zTytulem(okno, 'Z nowej karty');
  expect(pytaO(okno)).toBe('Z dawnej karty');
});

it('kopia, na którą nie ma miejsca, nie zabiera wersji z listy', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  await zTytulem(pierwsze, 'Grupa 1');
  await zTytulem(drugie, 'Grupa 2');
  pamiec.pelna = true;
  await drugie.wybierzWersje('obie');
  pamiec.pelna = false;
  expect(klopot(drugie).zapis).toBe(true);
  const jutro = await noweOkno();
  await otworzZListy(jutro);
  expect([jutro.useZadania.getState().ukladane?.zadanie.tytul, pytaO(jutro)]).toEqual(['Grupa 2', 'Grupa 1']);
});

it('usunięcie zadania z dwiema wersjami usuwa obie, a „Cofnij” obie oddaje', async () => {
  const [pierwsze, drugie] = await wDwochOknach();
  await zTytulem(pierwsze, 'Grupa 1');
  await zTytulem(drugie, 'Grupa 2');
  const lista = await noweOkno();
  await lista.wejdz();
  const [zListy] = lista.useZadania.getState().zapisane ?? [];

  if (zListy) await lista.usunZapisane(zListy);
  expect(pamiec.wSzufladzie('zadania')).toEqual([]);
  lista.powiedziano.mock.lastCall?.[0].onPrzycisk?.();
  await chwila();
  await otworzZListy(lista);
  expect(pytaO(lista)).toBe('Grupa 1');
});

it('zadanie zapisane, gdy pamiętało tylko jedno rozdanie, dalej ostrzega', async () => {
  const okno = await noweOkno();
  pamiec.wloz(['zadania', 'a'], { klucz: 'a', zadanie: WERSJE[2], od: 1, ile: 30, rozdane: WERSJE[1], zmieniono: '2026-12-30T10:00:00.000Z' });
  await okno.otworzZapisane({ klucz: 'a' });
  expect(ostrzezenie(okno)).toBe('Rozdane numery mają teraz inne dane.');
});

it('„Cofnij” po usunięciu z dawnej listy przywraca zadanie razem z rozdaniem', async () => {
  const pierwsze = await prowadzacyUklada();
  const drugie = await noweOkno();
  await drugie.wejdz();
  pierwsze.rozdano();
  await pierwsze.zniknij();
  const [zListy] = drugie.useZadania.getState().zapisane ?? [];

  if (zListy) await drugie.usunZapisane(zListy);
  expect(pamiec.wSzufladzie('zadania')).toEqual([]);
  drugie.powiedziano.mock.lastCall?.[0].onPrzycisk?.();
  await chwila();
  expect(drugie.useZadania.getState().zapisane?.map((u) => u.rozdane.length)).toEqual([1]);
});

it('usunięte zadanie robi miejsce liczbom, które na nie czekały', async () => {
  const okno = await prowadzacyUklada();
  pamiec.pelna = true;
  await studentLiczy(okno);
  okno.pokazStart();
  await chwila();
  pamiec.pelna = false;
  const [zListy] = okno.useZadania.getState().zapisane ?? [];

  if (zListy) await okno.usunZapisane(zListy);
  await chwila();
  expect([klopot(okno).zapis, zapisane(pamiec)]).toEqual([false, { naglowek: { wersja: 1, numer: 7 }, pamiec: ['M 7 1'] }]);
});

it('zadanie usunięte w innym oknie nie otwiera się z dawnej listy', async () => {
  const okno = await noweOkno();
  await okno.otworzZapisane({ klucz: 'nie ma go' });
  expect([okno.useZadania.getState().tryb, okno.powiedziano.mock.lastCall?.[0].tytul]).toEqual(['start', 'Tego zadania już nie ma']);
});

obietnica('LiczbyPrzySwoimNumerze', 'student ma liczby dla numerów 7 i 8, a ekran pokazuje tylko te dla numeru, który na nim stoi', async () => {
  const okno = await noweOkno();
  await studentLiczy(okno);
  okno.zmienNumer(8);
  wpiszLiczbe(okno, 'A');
  const odpowiedzi = okno.useZadania.getState().rozwiazywane?.odpowiedzi ?? [];
  const wPolach = (numer: number): string[] => [...ekranStudenta(policzone(belkaNumeru(1, numer)), { numer, odpowiedzi }).matchAll(/aria-describedby="ocena-[^"]+"[^>]*? value="([^"]*)"/gu)].flatMap(([, wartosc]) => wartosc ?? []);

  return { jest: { 7: wPolach(7), 8: wPolach(8) }, powinno: { 7: ['71', '', ''], 8: ['', '81', ''] } };
});

obietnica('LiczbyPrzezyjaZmianeNumeru', 'student wpisuje liczbę przy numerze 7, myli numer i wraca do 7', async () => {
  const okno = await noweOkno();
  await studentLiczy(okno);
  okno.zmienNumer(8);
  const przyInnym = liczby(okno);
  okno.zmienNumer(null);
  okno.zmienNumer(7);

  return { jest: { przyInnym, przySwoim: liczby(okno) }, powinno: { przyInnym: [], przySwoim: ['M 7 1'] } };
});

obietnica('LiczbyPrzezyjaPonowneOtwarcie', 'student klika ten sam link jeszcze raz i wpisuje liczbę, zanim zadanie się otworzy', async () => {
  const okno = await noweOkno();
  await otworzLink(okno);
  okno.zmienNumer(7);
  const oddajOdczyt = await pamiec.zatrzymajOdczyt(() => void otworzLink(okno), chwila);
  wpiszLiczbe(okno, 'M');
  oddajOdczyt();
  await chwila();

  return { jest: { naEkranie: liczby(okno), ...zapisane(pamiec) }, powinno: { naEkranie: ['M 7 1'], naglowek: { wersja: 1, numer: 7 }, pamiec: ['M 7 1'] } };
});

obietnica('LiczbyPrzezyjaDrugieOkno', 'student ma zadanie w dwóch oknach, wpisuje po jednej liczbie w każdym, zamyka oba i wraca', async () => {
  const [pierwsze, drugie] = [await noweOkno(), await noweOkno()];
  await otworzLink(pierwsze);
  pierwsze.zmienNumer(7);
  await chwila();
  await otworzLink(drugie);
  wpiszLiczbe(pierwsze, 'M');
  wpiszLiczbe(drugie, 'A');
  await Promise.all([pierwsze.zniknij(), drugie.zniknij()]);
  const nazajutrz = await noweOkno();
  await otworzLink(nazajutrz);

  return { jest: liczby(nazajutrz), powinno: ['A 7 1', 'M 7 1'] };
});

obietnica('LiczbyPrzezyjaZlyOdczyt', 'przeglądarka raz nie odda liczb: ekran to mówi, a następnego dnia są na miejscu', async () => {
  await studentLiczy(await noweOkno());
  const zlyDzien = await noweOkno();
  pamiec.nieczytelna = true;
  await otworzLink(zlyDzien);
  pamiec.nieczytelna = false;
  zlyDzien.zmienNumer(7);
  await chwila();
  const nazajutrz = await noweOkno();
  await otworzLink(nazajutrz);

  return { jest: { zlyDzien: klopot(zlyDzien), nazajutrz: liczby(nazajutrz) }, powinno: { zlyDzien: { zapis: false, odczyt: true }, nazajutrz: ['M 7 1'] } };
});

obietnica('LiczbyPrzezyjaZlyOdczyt', 'przeglądarka odda numer, ale nie liczby: puste pola nie udają, że nic nie było wpisane', async () => {
  await studentLiczy(await noweOkno());
  const okno = await noweOkno();
  pamiec.nieczytelnaSzuflada = 'odpowiedzi';
  await otworzLink(okno);

  return { jest: { liczby: liczby(okno), klopot: klopot(okno), ...zapisane(pamiec) }, powinno: { liczby: [], klopot: { zapis: false, odczyt: true }, naglowek: { wersja: 1, numer: 7 }, pamiec: ['M 7 1'] } };
});

obietnica('EkranMowiZeNieZapisal', 'w pełnej pamięci student widzi, że liczby nie są zapisane, a po zwolnieniu miejsca zapisują się wszystkie', async () => {
  const okno = await noweOkno();
  pamiec.pelna = true;
  await studentLiczy(okno);
  const wPelnej = klopot(okno).zapis;
  pamiec.pelna = false;
  wpiszLiczbe(okno, 'A');
  await chwila();

  return { jest: { wPelnej, potem: klopot(okno).zapis, ...zapisane(pamiec) }, powinno: { wPelnej: true, potem: false, naglowek: { wersja: 1, numer: 7 }, pamiec: ['A 7 1', 'M 7 1'] } };
});

obietnica('EkranMowiZeNieZapisal', 'w pełnej pamięci prowadzący widzi, że zadanie nie jest zapisane', async () => {
  pamiec.pelna = true;
  const okno = await prowadzacyUklada();

  return { jest: klopot(okno).zapis, powinno: true };
});

obietnica('ZadanieWracaBezLinku', 'student wpisuje liczbę, odświeża okno i otwiera „Zadanie dla studentów” z menu', async () => {
  const karta = nowaKarta();
  const przed = await noweOkno(karta);
  await studentLiczy(przed);
  await przed.zniknij();
  const po = await noweOkno(karta);
  await po.wejdz();
  const { tryb, zaczete } = po.useZadania.getState();
  const [moje] = zaczete ?? [];

  if (moje) await po.wrocDoZaczetego(moje);

  return { jest: { tryb, ile: zaczete?.length, numer: moje?.numer, liczby: liczby(po) }, powinno: { tryb: 'start', ile: 1, numer: 7, liczby: ['M 7 1'] } };
});

it('zapis sprzed osobnych odpowiedzi otwiera się z liczbami i od razu przechodzi na nowy', async () => {
  const okno = await noweOkno();
  const klucz = `${WERSJE[1].ziarno}:${WERSJE[1].tytul}`;
  pamiec.wloz(['rozwiazania', klucz], { klucz, zadanie: WERSJE[1], numer: 7, odpowiedzi: { M_Ed: 71, ksi: 71 } });
  await otworzLink(okno);
  await chwila();
  expect(liczby(okno)).toEqual(['A 7 1', 'M 7 1']);
  expect(zapisane(pamiec)).toEqual({ naglowek: { wersja: 1, numer: 7 }, pamiec: ['A 7 1', 'M 7 1'] });
});

it('usunięte zaczęte zadanie wraca z liczbami po „Cofnij”', async () => {
  const okno = await noweOkno();
  await studentLiczy(okno);
  okno.pokazStart();
  await okno.wejdz();
  const [moje] = okno.useZadania.getState().zaczete ?? [];

  if (moje) await okno.usunZaczete(moje);
  expect(zapisane(pamiec)).toEqual({ naglowek: null, pamiec: [] });
  okno.powiedziano.mock.lastCall?.[0].onPrzycisk?.();
  await chwila();
  expect(zapisane(pamiec)).toEqual({ naglowek: { wersja: 1, numer: 7 }, pamiec: ['M 7 1'] });
});

it('podgląd „tak jak student” niczego nie zapisuje i nie trafia na listę zaczętych', async () => {
  const okno = await prowadzacyUklada();
  okno.zobaczJakStudent(WERSJE[1], 7);
  wpiszLiczbe(okno, 'M');
  okno.zmienNumer(8);
  await chwila();
  expect(naKartce(okno)?.liczby).toEqual(['M 7 1']);
  expect(zapisane(pamiec)).toEqual({ naglowek: null, pamiec: [] });
});

function slowaKlopotu(stan: Parameters<typeof najwazniejszyKlopot>[0]): string | null {
  const ktory = najwazniejszyKlopot(stan);

  return ktory && KLOPOT_STUDENTA[ktory];
}

it('przy każdym kłopocie z pamięcią ekran mówi, co zrobić, a brak zapisu jest ważniejszy niż zły odczyt', () => {
  expect(slowaKlopotu({ nieZapisano: 'miejsce', nieOdczytano: true })).toBe('W przeglądarce skończyło się miejsce. Zanim zamkniesz okno, przepisz swoje liczby.');
  expect(slowaKlopotu({ nieZapisano: null, nieOdczytano: true })).toBe('Nie udało się odczytać Twoich liczb. Odśwież okno i otwórz zadanie jeszcze raz.');
  expect(slowaKlopotu({ nieZapisano: null, nieOdczytano: false })).toBeNull();
});

const przyciski = (html: string): string[] => [...html.matchAll(/data-wariant="\w+" class="[^"]+">(?:<svg.*?<\/svg>)?([^<]+)</gu)].flatMap(([, napis]) => napis ?? []);

obietnica('ZadanieDaSieZamknac', 'student kończy zadanie, zamyka je i pyta agenta o swoją belkę', async () => {
  const okno = await noweOkno();
  await studentLiczy(okno);
  const wTrakcie = (await coWidziAgent(okno)).stan;
  okno.pokazStart();
  await chwila();

  return {
    jest: { przyciski: przyciski(ekranStudenta(policzone(belkaNumeru(1, 7)))), wTrakcie, poZamknieciu: (await coWidziAgent(okno)).stan, naLiscie: okno.useZadania.getState().zaczete?.length },
    powinno: { przyciski: ['Drukuj kartkę', 'Pokaż w programie, z wynikami', 'Zamknij zadanie'], wTrakcie: 'odmowa', poZamknieciu: 'migawka', naLiscie: 1 },
  };
});

it('podgląd prowadzącego wraca do układania, a nie do listy', () => {
  expect(przyciski(ekranStudenta(policzone(belkaNumeru(1, 7)), { podglad: true }))).toEqual(['Drukuj kartkę', 'Pokaż w programie, z wynikami', 'Wróć do układania']);
});

obietnica('AgentNieZaslaniaZadania', 'agent otwiera belkę, a w tym czasie student klika link do zadania', async () => {
  const okno = await noweOkno();
  const siec = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', () => siec.promise);
  const agent = okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'otworz', wersja: await wersjaDlaAgenta(okno), tresc: { ...nowyProjekt(), nazwa: 'Belka agenta' }, opis: 'nowa belka' } });
  await otworzLink(okno);
  siec.resolve(Response.json([]));

  return { jest: { agent: await agent, strona: okno.useWidok.getState().strona }, powinno: { agent: { stan: 'odmowa', powod: KOMUNIKATY.zadanieStudenta }, strona: 'zadania' } };
});

obietnica('AgentNieZaslaniaZadania', 'agent zmienia widok i robi zrzut, a student klika link: agent nie dostaje zrzutu i słyszy, że ekran mógł się już zmienić', async () => {
  const okno = await noweOkno();
  vi.stubGlobal('document', { visibilityState: 'visible', querySelector: () => null, querySelectorAll: () => [] });
  const agent = okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'ekran', wersja: await wersjaDlaAgenta(okno), zmiana: { widok: 'wykresy' }, zrzut: true } });
  await chwila();
  await otworzLink(okno);
  vi.advanceTimersByTime(1000);

  return { jest: { agent: await agent, strona: okno.useWidok.getState().strona }, powinno: { agent: { stan: 'nieWiadomo', powod: KOMUNIKATY.zadanieWTrakcie }, strona: 'zadania' } };
});

obietnica('AgentNieZaslaniaZadania', 'agent układa zadanie i czeka na koniec przeciągania, a student klika link', async () => {
  const okno = await noweOkno();
  const { zmienProjekt, zakonczGest } = await import('../src/stan/projekt.ts');
  zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h: 700 } }), 'h');
  const agent = okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'uloz', wersja: await wersjaDlaAgenta(okno), zadanie: WERSJE[2] } });
  await studentLiczy(okno);
  zakonczGest();

  return { jest: { agent: (await agent).stan, naEkranie: liczby(okno) }, powinno: { agent: 'odmowa', naEkranie: ['M 7 1'] } };
});

obietnica('AgentNieZnaBelkiZZadania', 'student otwiera belkę z zadania w programie, zamyka zadanie, odświeża okno i pyta agenta', async () => {
  const karta = nowaKarta();
  const przed = await noweOkno(karta);
  przed.uruchomZapis();
  await studentLiczy(przed);
  await przed.otworzPrzyklad({ ...belkaNumeru(1, 7).dane, nazwa: `${TYTUL}, numer 7`, zadanieOdProwadzacego: true });
  przed.pokazStart();
  const bezOdswiezenia = await coWidziAgent(przed);
  await przed.zniknij();
  const po = await noweOkno(karta);
  po.uruchomZapis();
  const naEkranie = po.dokument().tresc.nazwa;
  const poOdswiezeniu = await coWidziAgent(po);
  await po.nowaBelka();

  return { jest: { bezOdswiezenia, naEkranie, poOdswiezeniu, przySwojej: (await coWidziAgent(po)).stan }, powinno: { bezOdswiezenia: { stan: 'odmowa', nazwa: null }, naEkranie: `${TYTUL}, numer 7`, poOdswiezeniu: { stan: 'odmowa', nazwa: null }, przySwojej: 'migawka' } };
});

it('zadanie ułożone z belki od prowadzącego nie przenosi zakazu na belki innych osób', () => {
  expect(noweZadanie({ ...nowyProjekt(), zadanieOdProwadzacego: true }, 1).wzor).not.toHaveProperty('zadanieOdProwadzacego');
});

obietnica('PorazkeLiczeniaWidac', 'wątek liczący pada, a ekran to mówi i daje spróbować jeszcze raz', async () => {
  const html = ekranStudenta(null);

  return { jest: { zdanie: /role="status"><p>([^<]+)<\/p>/u.exec(html)?.[1], przyciski: przyciski(html) }, powinno: { zdanie: 'Nie udało się policzyć tej belki.', przyciski: ['Zamknij zadanie', 'Spróbuj jeszcze raz'] } };
});

const uloz = (): Promise<void> => naEkraniePoObietnicach(() => void vi.advanceTimersByTime(1000));

obietnica('ObronaZadajePytania', 'student wchodzi na obronę z ramą, która nie stoi, naprawia ją i wraca', async () => {
  const ramy = noweRamyNaObrone();
  useObrona.setState({ sesja: 1, wybrane: {}, rozmowa: NIEZACZETA });
  const hak = zamontuj((rama: Uklad) => usePytania(rama, 1));
  await hak.zmienPoObietnicach(ramy['nie stoi']);
  await uloz();
  const przedNaprawa = useObrona.getState().rozmowa.rozmowy.length;
  await hak.zmienPoObietnicach(ramy.stoi);
  await uloz();
  const zadano = zadane(useObrona.getState().rozmowa, hak.widac()?.pytania ?? []).length;
  hak.odmontuj();

  return { jest: { przedNaprawa, zadano }, powinno: { przedNaprawa: 0, zadano: 9 } };
});

obietnica('ChwaliDopieroPoPytaniach', 'pytania są gotowe, ale żadnego jeszcze nie zadano: ekran nie chwali', async () => {
  const { stoi } = noweRamyNaObrone();
  useObrona.setState({ rozmowa: NIEZACZETA });
  const html = renderToStaticMarkup(createElement(TrescObrony, { u: stoi, pytania: zadajPytania(stoi) }));

  return { jest: /<p>([^<]+)<\/p>/u.exec(html)?.[1], powinno: 'Układam pytania o Twoją ramę.' };
});

obietnica('ObronaZadajePytania', 'z ramy znika wszystko, o co program pytał: zaczyna się nowa rozmowa, a nie pochwała', async () => {
  const { stoi } = noweRamyNaObrone();
  useObrona.setState({ sesja: 1, wybrane: {}, rozmowa: { ...NIEZACZETA, rozmowy: [['pytanie o słup, którego już nie ma']], nr: 1 } });
  const hak = zamontuj((rama: Uklad) => usePytania(rama, 1));
  await hak.zmienPoObietnicach(stoi);
  await uloz();
  const { rozmowa } = useObrona.getState();
  const zadano = zadane(rozmowa, hak.widac()?.pytania ?? []).length;
  hak.odmontuj();

  return { jest: { nr: rozmowa.nr, zadano }, powinno: { nr: 0, zadano: 9 } };
});
