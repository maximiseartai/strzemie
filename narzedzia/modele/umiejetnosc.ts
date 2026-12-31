import type { Opis } from './opis.ts';

export interface Umiejetnosc {
  readonly tresc: string;
  readonly wszystkiePliki: string;
  readonly opis: Pick<Opis, 'obietnice' | 'kod'>;
}

const ROZDZIALY = [
  { wzor: /^## Obietnice/mu, czego: 'rozdziału „Obietnice”: co program obiecuje i jaka jest szkoda, gdy to złamie' },
  { wzor: /^## Uruchomienie/mu, czego: 'rozdziału „Uruchomienie” z jednym poleceniem' },
  { wzor: /^## Czy Twoja zmiana tego dotyczy/mu, czego: 'rozdziału „Czy Twoja zmiana tego dotyczy” z tabelą kodu' },
  { wzor: /^## Gdy (?:coś|obietnica) pada/mu, czego: 'rozdziału o tym, jak odróżnić błąd programu od błędu modelu' },
  { wzor: /^## Czego model nie obejmuje/mu, czego: 'rozdziału „Czego model nie obejmuje”' },
];

const POLECENIE = /`npm run modele -- [a-z-]+`/u;

const KOPIA_CUDZYCH_POLECEN = /plugins\/cache|scripts\/statechart|statechart\S* .*--(?:view|out|config)\b/u;

const nazwaPliku = (sciezka: string): string => sciezka.split('/').at(-1) ?? sciezka;

export function brakiUmiejetnosci({ tresc, wszystkiePliki, opis }: Umiejetnosc): string[] {
  return [
    ...ROZDZIALY.flatMap(({ wzor, czego }) => (wzor.test(tresc) ? [] : [`Nie ma ${czego}.`])),
    ...Object.keys(opis.obietnice).flatMap((obietnica) => (tresc.includes(`\`${obietnica}\``) ? [] : [`Tabela obietnic nie wymienia ${obietnica}.`])),
    ...Object.keys(opis.kod).flatMap((plik) => (tresc.includes(nazwaPliku(plik)) ? [] : [`Tabela kodu nie wymienia ${nazwaPliku(plik)}, a model na nim stoi.`])),
    ...(POLECENIE.test(tresc) ? [] : ['Nie ma polecenia `npm run modele -- <obszar>`.']),
    ...(tresc.includes('/statechart') ? [] : ['Nie mówi, że wynik czyta się umiejętnością /statechart.']),
    ...(tresc.includes('/maintain-formal-verification-skill') ? [] : ['Nie odsyła do /maintain-formal-verification-skill, gdy kod zmienił się bez modelu.']),
    ...(KOPIA_CUDZYCH_POLECEN.test(wszystkiePliki) ? ['Kopiuje polecenia albo ścieżki /statechart. Zmieniają się między wydaniami, więc zostaje sama nazwa.'] : []),
  ];
}
