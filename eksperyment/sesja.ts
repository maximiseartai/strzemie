/** Pusta sesja `claude` bez narzędzi, plików i instrukcji, która widzi tylko treść polecenia. Każda rozmowa w eksperymencie idzie tędy. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { przerwij, sha256, type Autor, type Plan } from './wspolne.ts';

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

export function zapytaj(plan: Plan, tresc: string): Rozmowa {
  // Pusty katalog roboczy, a ze środowiska znika ślad sesji, z której ktoś uruchamia ten skrypt. Zostaje tylko logowanie.
  const pusty = mkdtempSync(join(tmpdir(), 'slepa-proba-'));
  const srodowisko = Object.fromEntries(Object.entries(process.env).filter(([k]) => LOGOWANIE.has(k) || !/^(CLAUDE|T3|STRZEMIE)/.test(k)));
  try {
    const proces = spawnSync('claude', argumenty(plan), { input: tresc, encoding: 'utf8', cwd: pusty, env: srodowisko, maxBuffer: 64 * 1024 * 1024 });
    if (proces.status !== 0) przerwij(`Sesja się nie udała: ${proces.error?.message ?? (proces.stderr || proces.stdout)}`);
    const wynik = JSON.parse(proces.stdout) as { result?: string; is_error?: boolean };
    if (wynik.is_error || !wynik.result) przerwij(`Sesja nie zwróciła odpowiedzi: ${proces.stdout.slice(0, 500)}`);
    return { ...wynik, result: wynik.result };
  } finally {
    rmSync(pusty, { recursive: true });
  }
}

export const autorRozmowy = (plan: Plan, rozmowa: Rozmowa, polecenie: string): Autor => ({
  model: Object.keys(rozmowa.modelUsage ?? {}).join(', ') || plan.model, data: new Date().toISOString(),
  ustawienia: ustawienia(plan), polecenieSha256: sha256(polecenie),
});
