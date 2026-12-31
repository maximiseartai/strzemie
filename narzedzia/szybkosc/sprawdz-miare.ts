import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { ile: { type: 'string', default: '3' }, tylko: { type: 'string', default: '' } } });

const ile = Number(values.ile);

interface Porownanie {
  readonly przeszlo: boolean;
  readonly wydruk: string;
}

function porownajZSoba(sztuczneSpowolnienie: string): Porownanie {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'szybkosc.ts'), '--wobec', 'HEAD', '--sztuczne-spowolnienie', sztuczneSpowolnienie, '--tylko', values.tylko],
    { encoding: 'utf8', maxBuffer: 2 ** 26 },
  );

  return { przeszlo: status === 0, wydruk: `${stdout}${stderr}` };
}

const zepsute = porownajZSoba('0.2');

const pomiarow = Number(/^Szybkość: (\d+) pomiarów/mu.exec(zepsute.wydruk)?.[1] ?? 0);

const wykryte = zepsute.wydruk.match(/: wolniejszy o ponad/gu)?.length ?? 0;

console.log(`Spowolnienie o 20%: wykryte w ${wykryte} z ${pomiarow} pomiarów.`);

let przeszlo = 0;

for (let nr = 1; nr <= ile; nr++) {
  const taSama = porownajZSoba('0');

  przeszlo += taSama.przeszlo ? 1 : 0;

  if (!taSama.przeszlo) {
    console.error(taSama.wydruk);
  }
}

console.log(`Ta sama wersja: przeszła ${przeszlo} razy na ${ile}.`);

process.exitCode = pomiarow > 0 && wykryte === pomiarow && przeszlo === ile ? 0 : 1;
