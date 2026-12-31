const WSZYSTKO_OD_NICH_ZALEZY = ['pakiety/silnik/', 'pakiety/uklady/', 'narzedzia/vitest/'];

const W_GRAFIE_IMPORTOW = /^(?:pakiety|aplikacja|narzedzia)\/.*\.(?:ts|tsx|css|mjs)$/u;

const BEZ_WPLYWU_NA_TESTY = /\.md$|^\.gitignore$|^aplikacja\/(?:web|pulpit)\/e2e\/|^\.github\/|^narzedzia\/lint\/dlug\.json$/u;

export interface Wybor {
  readonly wszystkie: boolean;
  readonly dlaczego: string;
  readonly testy: readonly string[];
}

export function dlaczegoWszystkieBezGrafu(zmienione: readonly string[]): string | undefined {
  for (const plik of zmienione.filter((zmieniony) => !BEZ_WPLYWU_NA_TESTY.test(zmieniony))) {
    if (WSZYSTKO_OD_NICH_ZALEZY.some((katalog) => plik.startsWith(katalog))) return `${plik} liczy się dla wszystkich`;

    if (!W_GRAFIE_IMPORTOW.test(plik)) return `nie wiadomo, co zależy od ${plik}`;
  }

  return undefined;
}

export function wybierzTesty(zmienione: readonly string[], testyDla: ReadonlyMap<string, readonly string[]>): Wybor {
  const bezGrafu = dlaczegoWszystkieBezGrafu(zmienione);

  if (bezGrafu !== undefined) return { wszystkie: true, dlaczego: bezGrafu, testy: [] };

  for (const plik of zmienione.filter((zmieniony) => !BEZ_WPLYWU_NA_TESTY.test(zmieniony))) {
    if ((testyDla.get(plik) ?? []).length === 0) {
      return { wszystkie: true, dlaczego: `żaden test nie importuje ${plik}, więc może go używać wątek albo osobny program`, testy: [] };
    }
  }

  const testy = [...new Set(zmienione.flatMap((plik) => testyDla.get(plik) ?? []))].toSorted();

  return { wszystkie: false, dlaczego: `od zmiany zależy ${testy.length} plików z testami`, testy };
}
