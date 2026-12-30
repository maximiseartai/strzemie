/** Skrypty Pythona w testach: atrapy cudzych programów. */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ATRAPY = fileURLToPath(new URL('./atrapy', import.meta.url));
export const maPythona = spawnSync('python3', ['--version']).status === 0;

export function python(argumenty: readonly string[], wejscie: string): Promise<string> {
  return new Promise((gotowe, blad) => {
    const p = spawn('python3', ['-B', ...argumenty], { env: { ...process.env, PYTHONPATH: ATRAPY } });
    let [wyjscie, bledy] = ['', ''];
    p.stdout.on('data', (d: Buffer) => { wyjscie += d.toString(); });
    p.stderr.on('data', (d: Buffer) => { bledy += d.toString(); });
    p.on('close', (kod) => { if (kod === 0) gotowe(wyjscie); else blad(new Error(bledy)); });
    p.stdin.end(wejscie);
  });
}
