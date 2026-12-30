/** Pusta sesja `claude` bez narzędzi, plików i instrukcji, która widzi tylko treść polecenia. Każda rozmowa w eksperymencie idzie tędy. */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { czytaj, plik, przerwij, sha256, type Autor, type Plan } from './wspolne.ts';

const LOGOWANIE = new Set(['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CONFIG_DIR']);

const argumenty = (plan: Plan): string[] => [
  '-p', '--model', plan.model, '--effort', plan.wysilek, '--output-format', 'json',
  '--tools', '', '--safe-mode', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
  '--system-prompt', 'Odpowiadasz na jedno polecenie. Nie masz narzędzi i nie możesz uruchamiać kodu.',
];

/** Argumenty zapisane jednym wierszem, tak jak stoją w `autor.json`. */
export const ustawienia = (plan: Plan): string => `claude ${argumenty(plan).map((a) => (/^[\w./-]+$/.test(a) ? a : JSON.stringify(a))).join(' ')}`;

export interface Rozmowa {
  result: string;
  modelUsage?: Record<string, unknown>;
}

/** Kody wyjścia dla skryptu, który prowadzi próby: poczekaj na odnowienie limitu użycia albo skończ, bo zapytań już nie ma. */
export const ODMOWA = 75;
export const BRAK_ZAPYTAN = 76;

/** Odpowiedzi serwera, po których model nie zaczął pracy: limit użycia, brak wolnego konta i przeciążenie. */
const ODRZUCONE: readonly unknown[] = [429, 503, 529];

type Zdarzenie = 'start' | 'odpowiedź' | 'odmowa' | 'błąd';

/** Dziennik zapytań. Liczy się każde rozpoczęte, także przerwane, a nie liczy się tylko odrzucone przez serwer, zanim model zaczął pisać. */
function zanotuj(plan: Plan, cel: string, zdarzenie: Zdarzenie): void {
  if (plan.zapytan === undefined) return;
  const dziennik = plik('zapytania.tsv');
  appendFileSync(dziennik, `${new Date().toISOString()}\t${cel}\t${zdarzenie}\n`);
  if (zdarzenie !== 'start') return;
  // Najpierw wpis, potem liczenie, więc sesje uruchomione równocześnie nie przekroczą razem limitu.
  const zdarzenia = czytaj(dziennik).trim().split('\n').map((w) => w.split('\t')[2]);
  const zuzyte = zdarzenia.filter((z) => z === 'start').length - zdarzenia.filter((z) => z === 'odmowa').length;
  if (zuzyte > plan.zapytan) {
    zanotuj(plan, cel, 'odmowa');
    przerwij(`Plan pozwala na ${plan.zapytan} zapytań i tyle już było.`, BRAK_ZAPYTAN);
  }
}

/** @param cel czego dotyczy zapytanie, np. `A60-1/0`. Trafia do dziennika */
export function zapytaj(plan: Plan, tresc: string, cel: string): Rozmowa {
  zanotuj(plan, cel, 'start');
  // Pusty katalog roboczy, a ze środowiska znika ślad sesji, z której ktoś uruchamia ten skrypt. Zostaje tylko logowanie.
  const pusty = mkdtempSync(join(tmpdir(), 'slepa-proba-'));
  const srodowisko = Object.fromEntries(Object.entries(process.env).filter(([k]) => LOGOWANIE.has(k) || !/^(CLAUDE|T3|STRZEMIE)/.test(k)));
  try {
    const proces = spawnSync('claude', argumenty(plan), { input: tresc, encoding: 'utf8', cwd: pusty, env: srodowisko, maxBuffer: 64 * 1024 * 1024 });
    const wynik = odczytaj(proces.stdout);
    if (proces.status === 0 && wynik?.result && !wynik.is_error) {
      zanotuj(plan, cel, 'odpowiedź');
      return { ...wynik, result: wynik.result };
    }
    const odmowa = wynik?.is_error === true && ODRZUCONE.includes(wynik.api_error_status) && Object.keys(wynik.modelUsage ?? {}).length === 0;
    zanotuj(plan, cel, odmowa ? 'odmowa' : 'błąd');
    przerwij(`Sesja nie zwróciła odpowiedzi: ${proces.error?.message ?? (proces.stderr || proces.stdout).slice(0, 2000)}`, odmowa ? ODMOWA : 1);
  } finally {
    rmSync(pusty, { recursive: true });
  }
}

function odczytaj(stdout: string): (Partial<Rozmowa> & { is_error?: boolean; api_error_status?: number | null }) | null {
  try {
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

export const autorRozmowy = (plan: Plan, rozmowa: Rozmowa, polecenie: string): Autor => ({
  model: Object.keys(rozmowa.modelUsage ?? {}).join(', ') || plan.model, data: new Date().toISOString(),
  ustawienia: ustawienia(plan), polecenieSha256: sha256(polecenie),
});
