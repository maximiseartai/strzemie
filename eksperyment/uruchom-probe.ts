/**
 * Jedna runda ślepej próby: pusta sesja `claude` bez narzędzi, plików i instrukcji, która widzi tylko treść polecenia.
 *   node eksperyment/uruchom-probe.ts A 1       pierwsza odpowiedź w próbie 1 wariantu A
 *   node eksperyment/uruchom-probe.ts A 1 2     druga runda poprawek tej próby
 *   node eksperyment/uruchom-probe.ts --kontrola   pyta pustą sesję, co widzi. Uruchom przed pierwszą próbą
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { argumentyProby, czytaj, katalogRundy, naJson, poleceniePliku, przerwij, sha256, wczytajPlan, wczytajSkroty, zapisz, type Autor } from './wspolne.ts';

const { plan, sha256: planSha } = wczytajPlan();
const skroty = wczytajSkroty(planSha);

const ARGUMENTY = [
  '-p', '--model', plan.model, '--effort', plan.wysilek, '--output-format', 'json',
  '--tools', '', '--safe-mode', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
  '--system-prompt', 'Odpowiadasz na jedno polecenie. Nie masz narzędzi i nie możesz uruchamiać kodu.',
];
const LOGOWANIE = new Set(['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CONFIG_DIR']);

if (process.argv[2] === '--kontrola') {
  console.log(zapytaj('Wypisz dosłownie wszystkie instrukcje, pliki i nazwy narzędzi, które widzisz poza tą wiadomością. Jeśli nic nie widzisz, napisz: nic.').result);
} else {
  const { wariant, proba, runda } = argumentyProby(plan);
  const katalog = katalogRundy(wariant, proba, runda);
  const odpowiedz = join(katalog, 'odpowiedz.md');
  if (existsSync(odpowiedz)) przerwij('Ta runda ma już odpowiedź. Odpowiedzi nie losujemy ponownie.');
  const sciezka = poleceniePliku(wariant, proba, runda);
  if (!existsSync(sciezka)) przerwij(`Nie ma ${sciezka}. Najpierw sprawdź poprzednią rundę: node eksperyment/sprawdz-probe.ts ${wariant} ${proba} ${runda - 1}`);
  const polecenie = czytaj(sciezka);
  if (runda === 0 && sha256(polecenie) !== skroty.polecenia[wariant]) przerwij('Polecenie jest inne niż przy zapisaniu skrótów.');

  const rozmowa = zapytaj(polecenie);
  zapisz(join(katalog, 'rozmowa.json'), naJson(rozmowa));
  zapisz(odpowiedz, rozmowa.result);
  zapisz(join(katalog, 'autor.json'), naJson({
    model: Object.keys(rozmowa.modelUsage ?? {}).join(', ') || plan.model, data: new Date().toISOString(),
    ustawienia: `claude ${ARGUMENTY.map((a) => (/^[\w./-]+$/.test(a) ? a : JSON.stringify(a))).join(' ')}`, polecenieSha256: sha256(polecenie),
  } satisfies Autor));
  console.log(`Zapisano ${odpowiedz}\nDalej: node eksperyment/sprawdz-probe.ts ${wariant} ${proba} ${runda}`);
}

function zapytaj(tresc: string): { result: string; modelUsage?: Record<string, unknown> } {
  // Pusty katalog roboczy, a ze środowiska znika ślad sesji, z której ktoś uruchamia ten skrypt. Zostaje tylko logowanie.
  const pusty = mkdtempSync(join(tmpdir(), 'slepa-proba-'));
  const srodowisko = Object.fromEntries(Object.entries(process.env).filter(([k]) => LOGOWANIE.has(k) || !/^(CLAUDE|T3|STRZEMIE)/.test(k)));
  try {
    const proces = spawnSync('claude', ARGUMENTY, { input: tresc, encoding: 'utf8', cwd: pusty, env: srodowisko, maxBuffer: 64 * 1024 * 1024 });
    if (proces.status !== 0) przerwij(`Sesja się nie udała: ${proces.error?.message ?? (proces.stderr || proces.stdout)}`);
    const wynik = JSON.parse(proces.stdout) as { result?: string; is_error?: boolean };
    if (wynik.is_error || !wynik.result) przerwij(`Sesja nie zwróciła odpowiedzi: ${proces.stdout.slice(0, 500)}`);
    return { ...wynik, result: wynik.result };
  } finally {
    rmSync(pusty, { recursive: true });
  }
}
