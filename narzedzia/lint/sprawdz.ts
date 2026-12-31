import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

import { BLIZNIACZE_NAZWY, blizniaczeNazwy } from './blizniacze-nazwy.ts';
import { przekroczenia, wczytajDlug, zapiszDlug, zliczUwagi, type Dlug, type Przekroczenie } from './dlug.ts';
import { GRANICA_MATERIALOW, pozaGranica } from './granica-materialow.ts';
import { NAGLOWEK_UMIEJETNOSCI, sprawdzNaglowekUmiejetnosci } from './naglowek-umiejetnosci.ts';
import { sprawdzOdstepy } from './odstepy.ts';
import { BLAD_OXLINTA, sprawdzOxlintem } from './oxlint.ts';
import { plikiRepo, umiejetnosciPozaOxlintem } from './pliki.ts';
import { punktyBezTestu } from './punkty-norm.ts';
import { PLIK_DLUGU, podwyzszenia, wczytajPodstawe } from './podstawa.ts';
import { PRZEWIJANIE, sprawdzPrzewijanie } from './przewijanie.ts';
import { DYREKTYWA, GEST_POZA_WSPOLNYM, jestDlaOxlinta, NIECZYTELNY, NIEZNANY, sprawdzReszte, UKLAD_W_RUCHU, WIEDZA, type Uwaga } from './reszta.ts';
import { RZAD_PRZYCISKOW, sprawdzRzedyPrzyciskow } from './rzad-przyciskow.ts';
import { sprawdzTylkoKomputer, TYLKO_KOMPUTER } from './tylko-komputer.ts';
import { ustapEkranowi } from '../ustap-ekranowi.ts';
import { wiedzaWRepo } from './wiedza.ts';
import { DRUGI_RACHUNEK, pozaWlascicielem } from './wlasciciele.ts';
import { zZaleznymi } from './zalezne.ts';
import { OD_MAIN, zmienionePliki } from './zmienione.ts';

const ZAWSZE_ZERO = [
  'typescript/no-explicit-any', 'typescript/switch-exhaustiveness-check', 'typescript/no-unnecessary-condition', 'typescript/no-unnecessary-type-assertion', 'repo/straznik-sprawdza', 'no-console',
];

const NIGDY_W_DLUGU = [BLAD_OXLINTA, DYREKTYWA, GEST_POZA_WSPOLNYM, NIECZYTELNY, NIEZNANY, PRZEWIJANIE, RZAD_PRZYCISKOW, TYLKO_KOMPUTER, UKLAD_W_RUCHU, WIEDZA, DRUGI_RACHUNEK, GRANICA_MATERIALOW, BLIZNIACZE_NAZWY, NAGLOWEK_UMIEJETNOSCI, ...ZAWSZE_ZERO];

const NAJWYZEJ_WIERSZY = 8;

function sprawdz(pliki: readonly string[], doOxlinta: readonly string[]): Uwaga[] {
  return [...sprawdzOxlintem(doOxlinta), ...umiejetnosciPozaOxlintem().flatMap((plik) => sprawdzNaglowekUmiejetnosci(plik, readFileSync(plik, 'utf8'))), ...wiedzaWRepo(pliki), ...pozaGranica(pliki, (plik) => readFileSync(plik, 'utf8')), ...punktyBezTestu(pliki, (plik) => readFileSync(plik, 'utf8')), ...blizniaczeNazwy(pliki, (plik) => readFileSync(plik, 'utf8')), ...pliki.flatMap((plik) => {
    const wczytaj = (): string => readFileSync(plik, 'utf8');

    return [...sprawdzReszte(plik, wczytaj), ...pozaWlascicielem(plik, wczytaj), ...sprawdzOdstepy(plik, wczytaj), ...sprawdzPrzewijanie(plik, wczytaj), ...sprawdzTylkoKomputer(plik, wczytaj), ...sprawdzRzedyPrzyciskow(plik, wczytaj, (sciezka) => readFileSync(sciezka, 'utf8'))];
  })];
}

function wypisz(naglowek: string, wiersze: readonly string[]): void {
  console.error(`\n${naglowek}`);

  for (const wiersz of wiersze.slice(0, NAJWYZEJ_WIERSZY)) {
    console.error(`  ${wiersz}`);
  }

  if (wiersze.length > NAJWYZEJ_WIERSZY) {
    console.error(`  i jeszcze ${wiersze.length - NAJWYZEJ_WIERSZY}`);
  }
}

function wypiszPrzekroczenia(lista: readonly Przekroczenie[], uwagi: readonly Uwaga[]): void {
  for (const { plik, regula, jest, wolno } of lista) {
    wypisz(
      `${plik}: ${regula}, jest ${jest}, wolno ${wolno}`,
      uwagi.flatMap((uwaga) => (uwaga.plik === plik && uwaga.regula === regula ? [`${plik}:${uwaga.linia} ${uwaga.powod}`] : [])),
    );
  }
}

function suma(dlug: Dlug): number {
  return [...dlug.values()].flatMap((reguly) => [...reguly.values()]).reduce((razem, liczba) => razem + liczba, 0);
}

function zakoncz(bledy: number, pomyslnie: string): void {
  if (bledy > 0) {
    console.error(`\nLint: ${bledy} miejsc do poprawy. Gdzie wpisać powód zamiast komentarza: AGENTS.md.`);
    process.exitCode = 1;

    return;
  }

  console.log(pomyslnie);
}

ustapEkranowi();

const pliki = plikiRepo();

const ruszone = process.argv.includes('--zmienione') ? zmienionePliki('HEAD') : process.argv.includes('--zmienione-od-main') ? zmienionePliki(...OD_MAIN) : null;

const zmienione = ruszone && zZaleznymi(ruszone, pliki);

const doOxlinta = pliki.filter((plik) => jestDlaOxlinta(plik) && (zmienione === null || zmienione.has(plik)));

const uwagi = sprawdz(pliki, doOxlinta);

const stan = zliczUwagi(uwagi);

const bezwzgledne = zliczUwagi(uwagi.filter(({ regula }) => NIGDY_W_DLUGU.includes(regula)));

const podstawa = wczytajPodstawe();

function zapiszNowyDlug(): void {
  const nieDoZapisania = przekroczenia(bezwzgledne, new Map());

  const wieksze = podstawa === undefined ? [] : podwyzszenia(stan, podstawa).filter(({ regula }) => !NIGDY_W_DLUGU.includes(regula));

  wypiszPrzekroczenia([...nieDoZapisania, ...wieksze], uwagi);

  if (nieDoZapisania.length + wieksze.length === 0) {
    if (stan.size === 0) {
      rmSync(PLIK_DLUGU, { force: true });
    } else {
      writeFileSync(PLIK_DLUGU, zapiszDlug(stan));
    }
  }

  zakoncz(nieDoZapisania.length + wieksze.length, `Dług zapisany: ${uwagi.length} uwag w ${stan.size} plikach.`);
}

function porownajZDlugiem(): void {
  const zapisany: Dlug = existsSync(PLIK_DLUGU) ? wczytajDlug(readFileSync(PLIK_DLUGU, 'utf8')) : new Map();

  const dozwolony: Dlug = new Map(
    [...zapisany].map(([plik, reguly]) => [plik, new Map([...reguly].filter(([regula]) => !NIGDY_W_DLUGU.includes(regula)))]),
  );

  const nadDlug = przekroczenia(stan, dozwolony);

  wypiszPrzekroczenia(nadDlug, uwagi);

  const podniesione = podstawa === undefined ? [] : podwyzszenia(zapisany, podstawa);

  for (const { plik, regula, jest, wolno } of podniesione) {
    wypisz(`${PLIK_DLUGU}: dług może tylko maleć`, [`${plik}: ${regula}, zapisano ${jest}, a wcześniej było ${wolno}`]);
  }

  const obecne = new Set(pliki);

  const martwe = [...zapisany.keys()].filter((plik) => !obecne.has(plik));

  if (martwe.length > 0) {
    wypisz(`${PLIK_DLUGU}: tych plików już nie ma. Uruchom npm run lint:dlug.`, martwe);
  }

  if (zmienione === null && suma(stan) < suma(zapisany)) {
    console.log(`Dług zmalał o ${suma(zapisany) - suma(stan)}. Zapisz to: npm run lint:dlug.`);
  }

  zakoncz(
    nadDlug.length + podniesione.length + martwe.length,
    zmienione === null ? `Lint: ${pliki.length} plików, dług ${uwagi.length} uwag w ${stan.size} plikach.` : `Lint: zmienionych plików ${doOxlinta.length}. Pozostałe sprawdza bramka.`,
  );
}

if (process.argv.includes('--zapisz')) zapiszNowyDlug();
else porownajZDlugiem();
