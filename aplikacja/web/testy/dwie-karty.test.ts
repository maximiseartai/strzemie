import type vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { Pochodzenie } from './symulacja/pochodzenie.ts';
import { Swiat, zbudujStrone, type Okno, type Siec } from './symulacja/swiat.ts';

const DOBRA_SIEC: Siec = { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 };

const WOLNA_SIEC: Siec = { ...DOBRA_SIEC, najwolniej: 4000 };

const GUBI_ODPOWIEDZI: Siec = { ...DOBRA_SIEC, zgubioneOdpowiedzi: 0.4 };

const DO_KONCA_MS = 60_000;

const KIEDY_DRUGA_MS = Array.from({ length: 13 }, (_, i) => 200 * i);

let skrypt: vm.Script;

beforeAll(async () => { skrypt = await zbudujStrone(); });

const nazwij = ({ strona }: Okno, nazwa: string): void => {
  strona.zmienProjekt((p) => ({ ...p, nazwa }));
  strona.zakonczGest();
};

const naLiscie = (s: Swiat): string[] => s.projekty().map((p) => p.nazwa).toSorted();

const pytania = (s: Swiat): number => s.okna.filter((o) => o.strona.useZapis.getState().konflikt !== null).length;

async function pierwszaKarta(siec: Siec, ziarno = 1): Promise<{ s: Swiat; pierwsza: Okno }> {
  const s = new Swiat(skrypt, ziarno, siec);
  const pierwsza = s.otworz();
  await s.biegnij(3000);
  nazwij(pierwsza, 'Garaż');

  return { s, pierwsza };
}

describe.each([['dobra sieć', DOBRA_SIEC], ['wolna sieć', WOLNA_SIEC]] as const)('druga karta otwarta tuż po zmianie nowej belki, %s', (_, siec) => {
  it.each(KIEDY_DRUGA_MS)('po %i ms zaczyna nową belkę: na liście są dwie, a pierwsza ma ostatnią nazwę', async (kiedy) => {
    const { s, pierwsza } = await pierwszaKarta(siec);
    await s.biegnij(kiedy);
    const druga = s.otworz();
    await s.biegnij(100);
    void druga.strona.nowaBelka().then(() => nazwij(druga, 'Druga'));
    await s.biegnij(150);
    nazwij(pierwsza, 'Garaż na dwa auta');
    await s.biegnij(DO_KONCA_MS);
    expect([naLiscie(s), pytania(s)]).toEqual([['Druga', 'Garaż na dwa auta'], 0]);
  });
  it.each(KIEDY_DRUGA_MS)('po %i ms tylko leży obok, a w pierwszej ktoś dalej pisze: na liście jest jedna i nikt o nic nie pyta', async (kiedy) => {
    const { s, pierwsza } = await pierwszaKarta(siec);
    await s.biegnij(kiedy);
    s.otworz();

    for (const nazwa of ['Garaż 1', 'Garaż 12', 'Garaż 12 m', 'Garaż 12 metrów']) {
      await s.biegnij(700);
      nazwij(pierwsza, nazwa);
    }

    await s.biegnij(DO_KONCA_MS);
    expect([naLiscie(s), pierwsza.strona.useZapis.getState().konflikt]).toEqual([['Garaż 12 metrów'], null]);
  });
});

it.each([1, 2, 3, 4, 5, 6, 7, 8])('odświeżona karta, której odpowiedź zginęła, nie dodaje belki drugi raz, ziarno %i', async (ziarno) => {
  const { s, pierwsza } = await pierwszaKarta(GUBI_ODPOWIEDZI, ziarno);
  await s.biegnij(1300);
  const po = s.odswiez(pierwsza);
  nazwij(po, 'Garaż po odświeżeniu');

  for (let powrot = 0; powrot < 6; powrot++) {
    await s.biegnij(DO_KONCA_MS);

    for (const f of po.sluchacze.get('focus') ?? []) f();
  }

  expect([naLiscie(s), pytania(s)]).toEqual([['Garaż po odświeżeniu'], 0]);
});

it('karta zamknięta przed zapisem i druga z jej kopią zostawiają jeden wpis', async () => {
  const { s, pierwsza } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(500);
  s.otworz();
  await s.biegnij(100);
  nazwij(pierwsza, 'Garaż zamknięty');
  s.zamknij(pierwsza);
  await s.biegnij(DO_KONCA_MS);
  expect(naLiscie(s)).toEqual(['Garaż zamknięty']);
});

it('ta sama nowa belka zmieniona w obu kartach to pytanie, a nie cicha strata ani dwa wpisy', async () => {
  const { s, pierwsza } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(500);
  const druga = s.otworz();
  await s.biegnij(50);
  nazwij(pierwsza, 'Garaż w pierwszej');
  nazwij(druga, 'Garaż w drugiej');
  await s.biegnij(DO_KONCA_MS);
  const [zapisana] = naLiscie(s);
  const pyta = s.okna.find((o) => o.strona.useZapis.getState().konflikt !== null);
  expect([naLiscie(s).length, pytania(s)]).toEqual([1, 1]);
  expect(new Set([zapisana, pyta?.strona.dokument().tresc.nazwa])).toEqual(new Set(['Garaż w drugiej', 'Garaż w pierwszej']));
});

it('dwie karty otwarte na belce, której nikt nie ruszył, to dwie osobne prace', async () => {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const [pierwsza, druga] = [s.otworz(), s.otworz()];
  await s.biegnij(3000);
  nazwij(pierwsza, 'Garaż');
  nazwij(druga, 'Taras');
  await s.biegnij(DO_KONCA_MS);
  expect([naLiscie(s), pytania(s)]).toEqual([['Garaż', 'Taras'], 0]);
});

const naWysokosc = ({ strona }: Okno, h: number): void => {
  strona.zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h } }));
  strona.zakonczGest();
};

async function dwieKartyPo600(): Promise<{ s: Swiat; pierwsza: Okno; druga: Okno }> {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const pierwsza = s.otworz();

  for (const h of [550, 600]) {
    await s.biegnij(3000);
    naWysokosc(pierwsza, h);
  }

  await s.biegnij(3000);
  const druga = s.otworz();
  await s.biegnij(3000);

  return { s, pierwsza, druga };
}

describe('wartość, która już kiedyś była', () => {
  it('druga karta wraca do niej, a pierwsza zmienia coś innego: jest pytanie, a w bazie dalej to, co zapisała druga', async () => {
    const { s, pierwsza, druga } = await dwieKartyPo600();
    naWysokosc(druga, 550);
    await s.biegnij(3000);
    nazwij(pierwsza, 'Nazwa z pierwszej');
    await s.biegnij(DO_KONCA_MS);
    expect(pierwsza.strona.useZapis.getState().konflikt?.projekt).toMatchObject({ przekroj: { h: 550 } });
    expect(s.projekty()).toMatchObject([{ przekroj: { h: 550 } }]);
  });
  it('zmiana zrobiona zaraz po wyborze „moja wersja” też trafia do bazy', async () => {
    const { s, pierwsza, druga } = await dwieKartyPo600();
    naWysokosc(druga, 550);
    await s.biegnij(3000);
    nazwij(pierwsza, 'Nazwa z pierwszej');
    await s.biegnij(3000);
    void pierwsza.strona.rozwiazKonflikt('moja');
    naWysokosc(pierwsza, 650);
    await s.biegnij(DO_KONCA_MS);
    expect(s.projekty()).toMatchObject([{ nazwa: 'Nazwa z pierwszej', przekroj: { h: 650 } }]);
    expect(pytania(s)).toBe(0);
  });
  it('pierwsza karta cofa zmianę, którą druga wzięła z kopii i zapisała: w bazie jest wersja po cofnięciu', async () => {
    const { s, pierwsza } = await dwieKartyPo600();
    naWysokosc(pierwsza, 650);
    await s.biegnij(1000);
    s.otworz();
    await s.biegnij(150);
    pierwsza.strona.cofnijNaEkranie();
    await s.biegnij(DO_KONCA_MS);
    expect([s.projekty().map((p) => (p.przekroj as { h: number }).h), pytania(s)]).toEqual([[600], 0]);
  });
});

describe('serwer nie odmawia karcie, która kłóciłaby się tylko ze sobą', () => {
  it.each([['nowa belka', 0], ['zmieniona belka', 1]] as const)('%s: odświeżenie, zanim wróciła odpowiedź na zapis', async (_, wczesniejsze) => {
    const s = new Swiat(skrypt, 1, DOBRA_SIEC);
    const sledzone = new Pochodzenie(s);
    const karta = sledzone.otworz();
    await s.biegnij(3000);

    for (let i = 0; i < wczesniejsze; i++) {
      naWysokosc(karta, 550);
      await s.biegnij(3000);
    }

    naWysokosc(karta, 600);
    let zapisana = 0;

    for (; s.projekty().every((p) => p.przekroj.ksztalt !== 'prostokat' || p.przekroj.h !== 600) && zapisana < 3000; zapisana++) await s.biegnij(1);
    sledzone.zamknij(karta);
    const po = sledzone.otworz(karta.sesja);
    await s.biegnij(5000);
    naWysokosc(po, 500);
    await s.biegnij(DO_KONCA_MS);
    sledzone.podsumuj();
    expect([sledzone.problemy, sledzone.odmowy, s.projekty().length]).toEqual([[], 0, 1]);
  });
  it.each([0, 200, 500, 900, 1210, 1230, 1260])('karta zamknięta %i ms po zmianie, a obok leży druga', async (kiedy) => {
    const s = new Swiat(skrypt, 1, DOBRA_SIEC);
    const sledzone = new Pochodzenie(s);
    const karta = sledzone.otworz();
    await s.biegnij(3000);
    naWysokosc(karta, 550);
    await s.biegnij(3000);
    sledzone.otworz();
    naWysokosc(karta, 600);
    await s.biegnij(kiedy);
    sledzone.zamknij(karta);
    await s.biegnij(DO_KONCA_MS);
    sledzone.podsumuj();
    expect([sledzone.problemy, sledzone.odmowy, s.projekty().map((p) => (p.przekroj as { h: number }).h)]).toEqual([[], 0, [600]]);
  });
});

it('po wyrwaniu wtyczki wraca ostatnia zapisana zmiana, choć pamięć okna jej nie zdążyła zapamiętać', async () => {
  const { s } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(3000);
  const zanimPamiecTrafilaNaDysk = s.pamiecNaDysku();
  const [okno] = s.okna;

  if (okno === undefined) throw new Error('Nie ma okna.');
  nazwij(okno, 'Garaż z ostatniej chwili');
  await s.biegnij(3000);
  expect(naLiscie(s)).toEqual(['Garaż z ostatniej chwili']);

  s.wyrwijWtyczke(zanimPamiecTrafilaNaDysk);
  const nowe = s.otworz();
  await s.biegnij(DO_KONCA_MS);
  expect(nowe.strona.dokument().tresc.nazwa).toBe('Garaż z ostatniej chwili');
  nazwij(nowe, 'Garaż po powrocie');
  await s.biegnij(DO_KONCA_MS);
  expect([naLiscie(s), pytania(s)]).toEqual([['Garaż po powrocie'], 0]);
});

it('gdy na liście jest wersja niewiadomego pochodzenia, program po starcie pyta, zamiast podmienić belkę po cichu', async () => {
  const { s, pierwsza } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(3000);
  s.zamknij(pierwsza);
  await s.biegnij(3000);

  const [wpis] = s.magazyn.lista();
  const [projekt] = s.projekty();

  if (wpis === undefined || projekt === undefined) throw new Error('Belki nie ma na liście.');
  s.magazyn.zapisz(wpis.id, wpis.rewizja, { ...projekt, nazwa: 'Garaż z innego komputera' });

  const nowe = s.otworz();
  await s.biegnij(DO_KONCA_MS);
  expect(nowe.strona.dokument().tresc.nazwa).toBe('Garaż');
  expect(nowe.strona.useZapis.getState().konflikt?.projekt.nazwa).toBe('Garaż z innego komputera');
});

it('uszkodzona kopia okna nie dokłada na listę belki, której nikt nie zrobił', async () => {
  const { s } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(3000);
  const [wpis] = s.magazyn.lista();

  if (wpis === undefined) throw new Error('Belki nie ma na liście.');
  s.wyrwijWtyczke(new Map([['strzemie.roboczy', JSON.stringify({ projekt: { zepsuty: true }, zrodlo: { id: wpis.id, rewizja: 0 }, zapisany: true, zLinku: false, praca: null })]]));
  s.otworz();
  await s.biegnij(DO_KONCA_MS);
  expect(naLiscie(s)).toEqual(['Garaż']);
});

it('gdy pamięć okna zniknęła, program otwiera ostatnią belkę z listy, zamiast pytać, co policzyć', async () => {
  const { s } = await pierwszaKarta(DOBRA_SIEC);
  await s.biegnij(3000);
  s.wyrwijWtyczke(new Map());
  const nowe = s.otworz();
  await s.biegnij(DO_KONCA_MS);
  expect(nowe.strona.dokument().tresc.nazwa).toBe('Garaż');
  expect(naLiscie(s)).toEqual(['Garaż']);
});
