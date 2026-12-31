import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type vm from 'node:vm';
import type { Projekt } from '@strzemie/silnik';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { otworzMagazyn } from '../../serwer/src/baza.ts';
import { jestBelka } from '../src/stan/dokument.ts';
import { Swiat, zbudujStrone, type Okno, type Siec } from './symulacja/swiat.ts';

const SIEC: Siec = { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 };

const GUBI_KAZDA_ODPOWIEDZ: Siec = { ...SIEC, zgubioneOdpowiedzi: 1 };

const NA_ZAPIS_MS = 5000;

let skrypt: vm.Script;

let katalog: string;

beforeAll(async () => {
  skrypt = await zbudujStrone();
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-baza-'));
});

afterAll(() => rmSync(katalog, { recursive: true, force: true }));

const plik = (nazwa: string): string => join(katalog, `${nazwa}.db`);

const zWysokoscia = (p: Projekt, h: number): Projekt => ({ ...p, przekroj: { ...p.przekroj, h } });

function wpiszWysokosc({ strona }: Okno, h: number): void {
  strona.zmienProjekt((p) => zWysokoscia(p, h));
  strona.zakonczGest();
}

const wrocDoOkna = (o: Okno): void => { for (const f of o.sluchacze.get('focus') ?? []) f(); };

const naLiscie = (s: Swiat): number[] => s.projekty().map((p) => p.przekroj.h);

const pyta = (o: Okno): boolean => o.strona.useZapis.getState().konflikt !== null;

async function zBelka(baza: string, siec = SIEC) {
  const s = new Swiat(skrypt, 1, { ...siec }, plik(baza));
  const okno = s.otworz();
  await s.biegnij(3000);
  wpiszWysokosc(okno, 550);
  await s.biegnij(NA_ZAPIS_MS);
  const [wpis] = s.magazyn.lista();

  if (!wpis) throw new Error('Belka się nie zapisała.');

  return { s, okno, id: wpis.id };
}

it('baza przyniesiona z innego komputera ma ten sam numer wersji, a inną belkę: program pyta, zamiast ją nadpisać', async () => {
  const { s, okno, id } = await zBelka('dom');
  await s.przyZamknietejBazie(plik('dom'), () => copyFileSync(plik('dom'), plik('uczelnia')));
  const uczelnia = otworzMagazyn(plik('uczelnia'));
  const w = uczelnia.odczytaj(id);

  if (!w || !jestBelka(w.projekt)) throw new Error('Nie ma skopiowanej belki.');
  uczelnia.zapisz(id, w.rewizja, zWysokoscia(w.projekt, 700), { odmiana: 'uczelnia-0001', przodkowie: [w.odmiana ?? 'bez-rodowodu'] });
  uczelnia.zamknij();
  wpiszWysokosc(okno, 560);
  await s.biegnij(NA_ZAPIS_MS);
  s.zamknij(okno);
  await s.przyZamknietejBazie(plik('dom'), () => copyFileSync(plik('uczelnia'), plik('dom')));
  const ponownie = s.otworz();
  await s.biegnij(NA_ZAPIS_MS);
  wpiszWysokosc(ponownie, 570);
  await s.biegnij(20_000);
  expect(pyta(ponownie)).toBe(true);
  expect(naLiscie(s)).toEqual([700]);
});

it('belka otwarta z listy w drugiej karcie i zmieniona zapisuje się bez pytania, a pierwsza karta, która ją potem zmieni, pyta', async () => {
  const { s, okno, id } = await zBelka('z-listy');
  const druga = s.otworz();
  await s.biegnij(1000);
  void druga.strona.nowaBelka().then(() => druga.strona.otworzZapisany(id));
  await s.biegnij(1000);
  wpiszWysokosc(druga, 600);
  await s.biegnij(NA_ZAPIS_MS);
  wpiszWysokosc(druga, 610);
  await s.biegnij(NA_ZAPIS_MS);
  expect([naLiscie(s), pyta(druga)]).toEqual([[610], false]);
  wpiszWysokosc(okno, 700);
  await s.biegnij(NA_ZAPIS_MS);
  expect([naLiscie(s), pyta(okno)]).toEqual([[610], true]);
});

it('kto wybrał nowszą albo swoją wersję, pracuje dalej bez kolejnych pytań', async () => {
  for (const wybor of ['moja', 'nowsza', 'obie'] as const) {
    const { s, okno, id } = await zBelka(`wybor-${wybor}`);
    const w = s.magazyn.odczytaj(id);

    if (!w || !jestBelka(w.projekt)) throw new Error('Nie ma belki.');
    s.magazyn.zapisz(id, w.rewizja, zWysokoscia(w.projekt, 700), { odmiana: 'drugie-okno', przodkowie: [w.odmiana ?? 'bez-rodowodu'] });
    wpiszWysokosc(okno, 600);
    await s.biegnij(NA_ZAPIS_MS);
    expect(pyta(okno), wybor).toBe(true);
    void okno.strona.rozwiazKonflikt(wybor);
    await s.biegnij(NA_ZAPIS_MS);

    for (const h of [610, 620]) {
      wpiszWysokosc(okno, h);
      await s.biegnij(NA_ZAPIS_MS);
    }

    expect([wybor, naLiscie(s).toSorted((a, b) => a - b), pyta(okno)]).toEqual([wybor, wybor === 'obie' ? [620, 700] : [620], false]);
  }
});

it('zapis zerwany między belką a jej rodowodem nie zostawia połowy, a okno nie kłóci się potem samo ze sobą', async () => {
  const cisza = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { s, okno } = await zBelka('zerwany');
  const obok = new DatabaseSync(plik('zerwany'));
  obok.exec(`create trigger zerwij before insert on pochodzenie begin select raise(abort, 'zerwane'); end;`);
  wpiszWysokosc(okno, 600);
  await s.biegnij(3000);
  expect(naLiscie(s)).toEqual([550]);
  obok.exec('drop trigger zerwij');
  obok.close();
  wpiszWysokosc(okno, 650);
  await s.biegnij(20_000);
  expect([naLiscie(s), pyta(okno)]).toEqual([[650], false]);
  cisza.mockRestore();
});

it.each([
  ['dłuższy, z przyszłej wersji', JSON.stringify({ odmiana: 'przyszla-1', przodkowie: Array.from({ length: 900 }, (_, i) => `przodek-${i}`) }), true],
  ['zapisany inaczej', '{"wersja":2,"drzewo":[]}', false], ['uszkodzony', '{"odmiana":"abc', false],
])('rodowód %s nie blokuje następnych zapisów', async (nazwa, dane, czytelny) => {
  const { s, okno } = await zBelka(`rodowod-${nazwa.length}`);
  const obok = new DatabaseSync(plik(`rodowod-${nazwa.length}`));
  obok.prepare('update pochodzenie set dane = ?').run(dane);
  obok.close();
  wpiszWysokosc(okno, 600);
  await s.biegnij(20_000);
  expect(okno.strona.useZapis.getState().odrzucony).toBe(false);
  expect(pyta(okno)).toBe(czytelny);
  expect(naLiscie(s)).toEqual([czytelny ? 550 : 600]);
});

it('zapis doszedł, odpowiedź zginęła, a potem było ponad 60 zmian: jedno okno nie pyta o samo siebie', async () => {
  const { s, okno } = await zBelka('dlugo');
  s.ustawSiec(GUBI_KAZDA_ODPOWIEDZ);
  wpiszWysokosc(okno, 600);
  await s.biegnij(1500);
  s.ustawSiec({ ...SIEC, zgubioneZapytania: 1 });

  for (let i = 0; i < 65; i++) {
    wpiszWysokosc(okno, 300 + i);
    await s.biegnij(1500);
  }

  s.ustawSiec(SIEC);
  await s.biegnij(20_000);
  wrocDoOkna(okno);
  await s.biegnij(20_000);
  expect([naLiscie(s), pyta(okno)]).toEqual([[364], false]);
});

it('projekt usunięty w innym oknie wraca na listę raz, choćby zginęły trzy odpowiedzi', async () => {
  const { s, okno, id } = await zBelka('usuniety');
  s.magazyn.usun(id);
  s.ustawSiec({ ...SIEC, gubiOdpowiedziNa: 'POST /api/projekty' });
  wpiszWysokosc(okno, 600);

  for (let i = 0; i < 3; i++) {
    await s.biegnij(20_000);
    wrocDoOkna(okno);
  }

  s.ustawSiec(SIEC);

  for (let i = 0; i < 3; i++) {
    wrocDoOkna(okno);
    await s.biegnij(20_000);
  }

  expect(naLiscie(s)).toEqual([600]);
  expect(okno.strona.jestZapisany(okno.strona.dokument())).toBe(true);
});
