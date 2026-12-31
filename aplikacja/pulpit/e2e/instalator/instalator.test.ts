import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { sciezkaPlikuAgenta, sciezkaTokenu } from '../../../serwer/src/agent/plik.ts';
import { nazwaBelki, otworzObciazenia, wpiszSile, zacznijOdBelki } from '../aplikacja.ts';
import { srodowiskoJakPoDwukliku, uruchomProgram, type Uruchomiony } from '../uruchom.ts';
import { katalogDanych, katalogPamieciOkna, odinstalujPoCichu, plikInstalatora, plikZainstalowanego, powershell, sladyInstalacji, zainstalowanaWersja, zainstalujPoCichu } from './windows.ts';

test.describe.configure({ mode: 'serial' });

test.skip(process.platform !== 'win32', 'Instalator jest dla Windowsa.');

let otwarty: Uruchomiony | null = null;

test.afterEach(async () => {
  await otwarty?.ubij().catch(() => {});
  otwarty = null;
});

async function zmierz<T>(co: string, zrob: () => Promise<T>): Promise<T> {
  const start = performance.now();

  const wynik = await zrob();

  console.log(`${co}: ${((performance.now() - start) / 1000).toFixed(1)} s`);

  return wynik;
}

async function otworzJakStudent(gotowe: (okno: Page) => Promise<void>, coMierzy: string): Promise<Uruchomiony> {
  return zmierz(coMierzy, async () => {
    otwarty = await uruchomProgram({ plik: plikZainstalowanego(), dane: katalogPamieciOkna(), env: srodowiskoJakPoDwukliku() });
    await gotowe(otwarty.okno);

    return otwarty;
  });
}

const widacPytanie = async (okno: Page): Promise<void> => {
  await expect(okno.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeVisible();
  await expect(okno).toHaveTitle('Strzemię');
};

const widacBelke = async (okno: Page): Promise<void> => {
  await expect(okno.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading', { level: 1 })).toContainText('Belka');
};

const zapisane = async (okno: Page): Promise<void> => {
  await expect(okno.getByText('Zapisano', { exact: true })).toBeAttached();
};

const plikiAgenta = () => ({ polaczenie: sciezkaPlikuAgenta(katalogDanych()), token: sciezkaTokenu(katalogDanych()) });

async function wlaczAgenta(okno: Page): Promise<void> {
  await nazwaBelki(okno).click();
  await okno.getByRole('menuitem', { name: 'Agent', exact: true }).click();
  await okno.getByRole('button', { name: 'Włącz agenta' }).click();
  await expect(okno.getByRole('heading', { level: 1 })).toHaveText('Agent jest włączony i czeka na połączenie');
}

function megabajty(sciezka: string): number {
  const wpis = statSync(sciezka);

  return wpis.isDirectory() ? readdirSync(sciezka).reduce((suma, nazwa) => suma + megabajty(join(sciezka, nazwa)), 0) : wpis.size / 1e6;
}

test('starsza wersja zakłada się bez praw administratora i bez pytań', async () => {
  expect(await powershell('([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)')).toBe('False');
  await zmierz('Instalacja starszej wersji', () => zainstalujPoCichu('starsze'));
  expect(await sladyInstalacji()).toEqual({ 'skrót na pulpicie': true, 'skrót w menu Start': true, 'pozycja w Aplikacjach': true, 'linki strzemie://': true, 'Otwórz za pomocą': true });
});

test('pierwsza belka zapisuje się i czeka po zamknięciu programu', async () => {
  const pierwszy = await otworzJakStudent(widacPytanie, 'Pierwsze uruchomienie, od kliknięcia do pytania');

  await pierwszy.okno.screenshot({ path: test.info().outputPath('pierwsze-okno.png') });
  await zacznijOdBelki(pierwszy.okno);
  await wpiszSile(pierwszy.okno, '41');
  await zapisane(pierwszy.okno);
  await pierwszy.zamknij();

  const drugi = await otworzJakStudent(widacBelke, 'Drugie uruchomienie, od kliknięcia do belki');

  await expect(await otworzObciazenia(drugi.okno)).toHaveValue(/^41/u);
  await drugi.zamknij();
});

test('nowsza wersja zakłada się na starszą przy otwartym programie, a belka i włączony agent zostają', async () => {
  const przed = await zainstalowanaWersja();

  const { okno } = await otworzJakStudent(widacBelke, 'Uruchomienie starszej wersji');

  await wpiszSile(okno, '42');
  await zapisane(okno);
  await wlaczAgenta(okno);

  const token = readFileSync(plikiAgenta().token, 'utf8');

  await zmierz('Aktualizacja przy otwartym programie', () => zainstalujPoCichu('obecne'));
  expect(await zainstalowanaWersja()).not.toBe(przed);

  const nowsza = await otworzJakStudent(widacBelke, 'Pierwsze uruchomienie po aktualizacji');

  await expect(await otworzObciazenia(nowsza.okno)).toHaveValue(/^42/u);
  await nowsza.zamknij();
  expect(readFileSync(plikiAgenta().token, 'utf8')).toBe(token);
  expect(existsSync(plikiAgenta().polaczenie)).toBe(true);
});

test('link strzemie:// otwiera zainstalowany program', async () => {
  const { okno } = await otworzJakStudent(widacBelke, 'Kolejne uruchomienie');

  await powershell("Start-Process 'strzemie://app/#belka=zly-link'");
  await expect(okno.getByText(/link/iu).first()).toBeVisible();
});

test('odinstalowanie zabiera program i jego ślady, a belki zostają i wracają po ponownej instalacji', async () => {
  console.log(`Instalator: ${megabajty(plikInstalatora('obecne')).toFixed(0)} MB, po instalacji: ${megabajty(dirname(plikZainstalowanego())).toFixed(0)} MB`);
  await zmierz('Odinstalowanie', odinstalujPoCichu);
  expect(Object.values(await sladyInstalacji())).not.toContain(true);
  expect(existsSync(join(katalogDanych(), 'strzemie.db'))).toBe(true);
  expect(Object.values(plikiAgenta()).filter((plik) => existsSync(plik))).toEqual([]);

  await zmierz('Instalacja od zera', () => zainstalujPoCichu('obecne'));

  const { okno, zamknij } = await otworzJakStudent(widacBelke, 'Pierwsze uruchomienie po ponownej instalacji');

  await expect(await otworzObciazenia(okno)).toHaveValue(/^42/u);
  await zamknij();
  await odinstalujPoCichu();
});
