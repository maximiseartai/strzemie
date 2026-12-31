export type Znak = '✓' | '✘' | '-';

export interface WierszTestu {
  readonly znak: Znak;
  readonly projekt: string;
  readonly nazwa: string;
  readonly czasS: number;
}

const WIERSZ_TESTU = /\s([✓✘-])\s+\d+ \[([\w-]+)\] › (?:aplikacja\/web\/e2e\/)?([^:]+):\d+:\d+ › (.+?)(?: \(([\d.]+)(ms|s|m)\))?$/u;

const SEKUND = new Map([
  ['ms', 0.001],
  ['s', 1],
  ['m', 60],
]);

function jakoZnak(tekst: string | undefined): Znak | undefined {
  return tekst === '✓' || tekst === '✘' || tekst === '-' ? tekst : undefined;
}

export function testyZDziennika(dziennik: string): WierszTestu[] {
  return dziennik.split('\n').flatMap((wiersz) => {
    const [, tekstZnaku, projekt = '', plik, tytul, liczba, jednostka] = WIERSZ_TESTU.exec(wiersz.trimEnd()) ?? [];

    const znak = jakoZnak(tekstZnaku);

    return znak === undefined ? [] : [{ znak, projekt, nazwa: `${plik} › ${tytul}`, czasS: liczba === undefined ? 0 : Number(liczba) * (SEKUND.get(jednostka ?? '') ?? Number.NaN) }];
  });
}

export function porazkiZDziennika(dziennik: string): string[] {
  return [...new Set(testyZDziennika(dziennik).flatMap(({ znak, projekt, nazwa }) => (znak === '✘' ? [`[${projekt}] › ${nazwa}`] : [])))];
}
