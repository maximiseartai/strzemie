import { setTimeout } from 'node:timers/promises';

import { zmierzCzas } from '../ci/czas-ci.ts';
import type { GitHub, Przebieg, Zadanie } from '../ci/github.ts';
import { historiaZGitHuba } from '../ci/historia-e2e.ts';
import type { WynikSprawdzenia } from './bramka.ts';
import { zadaniaNaGitHubie, type Sprawdzenie } from './sprawdzenia.ts';

const CO_ILE_PYTAC_MS = 10_000;

const CZEKAJ_NA_POCZATEK_MS = 90_000;

const CZEKAJ_NA_KONIEC_MS = 30 * 60_000;

export interface WynikZdalny {
  readonly sprawdzenia: readonly WynikSprawdzenia[];
  readonly powody: readonly string[];
  readonly ostrzezenia: readonly string[];
}

interface Zegar {
  readonly teraz: () => number;
  readonly czekaj: (ms: number) => Promise<void>;
}

const PRAWDZIWY_ZEGAR: Zegar = { teraz: () => performance.now(), czekaj: (ms) => setTimeout(ms) };

async function zakonczonyPrzebieg(github: GitHub, sha: string, { teraz, czekaj }: Zegar): Promise<Przebieg | string> {
  const start = teraz();

  let blad = '';

  for (;;) {
    const przebiegi = await github.przebiegi(`head_sha=${sha}`).catch((e: Error) => {
      blad = ` Ostatni błąd: ${e.message}`;

      return [];
    });

    const pasujace = przebiegi.filter(({ event, head_sha: commit }) => event === 'push' && commit === sha);

    const najnowszy = pasujace.find(({ head_branch: galaz }) => galaz !== 'main') ?? pasujace[0];

    if (najnowszy?.status === 'completed') {
      return najnowszy;
    }

    if (teraz() - start > (najnowszy === undefined ? CZEKAJ_NA_POCZATEK_MS : CZEKAJ_NA_KONIEC_MS)) {
      return `GitHub nie ma zakończonego przebiegu dla tego commita. Wypchnij go na gałąź kandydata.${blad}`;
    }

    await czekaj(CO_ILE_PYTAC_MS);
  }
}

function wynikSprawdzenia(sprawdzenie: Sprawdzenie, zadania: readonly Zadanie[], { html_url: dziennik }: Przebieg): WynikSprawdzenia {
  const potrzebne = zadaniaNaGitHubie(sprawdzenie);

  const zle = potrzebne.flatMap((nazwa) => {
    const pasujace = zadania.filter(({ name }) => name === nazwa);

    return pasujace.length === 1 && pasujace[0]?.conclusion === 'success' ? [] : [`${nazwa}: ${pasujace[0]?.conclusion ?? 'nie ma'}`];
  });

  const czasy = zadania.flatMap(({ name, started_at: od, completed_at: do_ }) =>
    potrzebne.includes(name) && od !== null && do_ !== null ? [(Date.parse(do_) - Date.parse(od)) / 1000] : [],
  );

  return {
    id: sprawdzenie.id,
    gdzie: 'GitHub',
    polecenie: sprawdzenie.polecenie,
    wynik: potrzebne.length > 0 && zle.length === 0 ? 'PASS' : 'FAIL',
    dowod: zle.length === 0 ? `${potrzebne.length} zadań na GitHubie` : zle.join(', '),
    ostrzezenia: [],
    czasS: Math.round(Math.max(0, ...czasy)),
    obciazenie: 0,
    dziennik,
  };
}

export async function sprawdzNaGitHubie(github: GitHub, sha: string, sprawdzenia: readonly Sprawdzenie[], zegar = PRAWDZIWY_ZEGAR): Promise<WynikZdalny> {
  const przebieg = await zakonczonyPrzebieg(github, sha, zegar);

  if (!(przebieg instanceof Object)) {
    return { sprawdzenia: [], powody: [przebieg], ostrzezenia: [] };
  }

  const zadania = await github.zadania(przebieg.id);

  const { opis, ostrzezenia, blokuje } = await zmierzCzas(github, przebieg);

  const wyniki = sprawdzenia.map((sprawdzenie) => wynikSprawdzenia(sprawdzenie, zadania, przebieg));

  const padlyTestyZHistoria = sprawdzenia.some(({ id, maHistorie = false }) => maHistorie && wyniki.some((wynik) => wynik.id === id && wynik.wynik === 'FAIL'));

  return {
    sprawdzenia: wyniki,
    powody: [...(blokuje === undefined ? [] : [blokuje]), ...(padlyTestyZHistoria ? await historiaZGitHuba(github, przebieg) : [])],
    ostrzezenia: [opis, ...ostrzezenia],
  };
}
