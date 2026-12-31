/** Przepakowuje obraz dysku do LZMA, którego electron-builder nie zna. Plik do pobrania jest o jedną czwartą mniejszy, a otwiera go każdy Mac od 10.15. */
import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';

export default function zmniejsz({ artifactPaths }) {
  for (const dmg of artifactPaths.filter((p) => p.endsWith('.dmg'))) {
    const maly = dmg.replace(/\.dmg$/, '-lzma.dmg');
    execFileSync('hdiutil', ['convert', dmg, '-format', 'ULMO', '-o', maly, '-quiet']);
    renameSync(maly, dmg);
  }
  return [];
}
