/** Raz przed całym zestawem. Testy chodzą po zbudowanej wersji, tej samej, którą podaje `npm start`. */
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

export default function zbuduj(): void {
  execSync('npm run build', { cwd: resolve(import.meta.dirname, '../../..'), stdio: ['ignore', 'ignore', 'inherit'] });
}
