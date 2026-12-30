/** To, czego przeglądarka nie potrafi: uruchomienie programu na tym samym komputerze i rozmowa z nim. */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Lacze } from './soldis/mcp.ts';

/** Serwer MCP jako proces potomny. Wiadomości idą jego wejściem i wyjściem, więc nie otwiera żadnego portu. */
export function uruchomSerwer(polecenie: string, argumenty: readonly string[], srodowisko: Record<string, string> = {}): Lacze {
  const p = spawn(polecenie, argumenty, { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...srodowisko }, windowsHide: true });
  let bledy = '';
  p.stderr.on('data', (d: Buffer) => { bledy = (bledy + d.toString()).slice(-2000); });
  // Gdy program zginie, zapis do niego nie może wywrócić całego serwera. Powód podaje `koniec`.
  p.stdin.on('error', () => undefined);
  return {
    wyslij: (w) => { p.stdin.write(`${w}\n`); },
    sluchaj(wiersz, koniec) {
      createInterface({ input: p.stdout }).on('line', wiersz);
      p.on('error', (e) => koniec(`Nie da się uruchomić programu: ${e.message}`));
      p.on('close', () => koniec(`Program zakończył pracę.${bledy ? ` ${bledy.trim().split('\n').at(-1)}` : ''}`));
    },
    zamknij: () => { p.stdin.end(); p.kill(); },
  };
}
