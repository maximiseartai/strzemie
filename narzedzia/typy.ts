import { execFile, execFileSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';

const TSC = join(import.meta.dirname, '../node_modules/.bin/tsc');

const projekty = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*tsconfig.json'], { encoding: 'utf8' })
  .trim()
  .split('\n')
  .map((plik) => dirname(plik));

const bledy: string[] = [];

const kolejka = [...projekty];

async function sprawdzajPoKolei(): Promise<void> {
  for (let projekt = kolejka.shift(); projekt !== undefined; projekt = kolejka.shift()) {
    const sciezka = projekt;

    await new Promise<void>((gotowe) => {
      execFile(TSC, ['-p', sciezka], { maxBuffer: 2 ** 28 }, (blad, stdout, stderr) => {
        if (blad !== null) {
          bledy.push(`${sciezka}\n${stdout}${stderr}`);
        }

        gotowe();
      });
    });
  }
}

await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, sprawdzajPoKolei));

if (bledy.length > 0) {
  console.error(bledy.join('\n'));
  process.exit(1);
}

console.log(`Typy: ${projekty.length} projektów.`);
