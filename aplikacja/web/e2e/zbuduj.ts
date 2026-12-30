/** Raz przed całym zestawem. Testy chodzą po zbudowanych wersjach: tej z `npm start` i tej na zwykły hosting plików. */
import { exec } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

export default async function zbuduj(): Promise<void> {
  const cwd = resolve(import.meta.dirname, '../../..');
  await Promise.all(['build', 'build:strona'].map((polecenie) => promisify(exec)(`npm run ${polecenie}`, { cwd })));
}
