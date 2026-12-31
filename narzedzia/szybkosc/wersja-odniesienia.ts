import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const KATALOG = '.bramka/szybkosc';

const PLIK_ZALEZNOSCI = 'package-lock.json';

function git(...argumenty: readonly string[]): string {
  return execFileSync('git', argumenty, { encoding: 'utf8', maxBuffer: 2 ** 28 }).trim();
}

export function commitOdniesienia(wobec: string | undefined): string {
  if (wobec !== undefined) {
    return git('rev-parse', `${wobec}^{commit}`);
  }

  const wspolny = git('merge-base', 'HEAD', 'origin/main');

  if (wspolny !== git('rev-parse', 'HEAD') || git('status', '--porcelain') !== '') {
    return wspolny;
  }

  const wczorajszy = git('rev-list', '-1', '--before=24 hours ago', 'HEAD');

  return wczorajszy === '' ? git('rev-parse', 'HEAD^') : wczorajszy;
}

function podlaczZaleznosci(katalog: string): void {
  const biblioteki = join(katalog, 'node_modules');

  const wlasne = join(biblioteki, '@strzemie');

  mkdirSync(wlasne, { recursive: true });

  for (const nazwa of readdirSync('node_modules')) {
    if (!nazwa.startsWith('.') && nazwa !== '@strzemie') {
      symlinkSync(realpathSync(join('node_modules', nazwa)), join(biblioteki, nazwa));
    }
  }

  for (const pakiet of globSync('pakiety/*/package.json', { cwd: katalog })) {
    const { name }: { readonly name: string } = JSON.parse(readFileSync(join(katalog, pakiet), 'utf8'));

    symlinkSync(realpathSync(join(katalog, dirname(pakiet))), join(biblioteki, name));
  }
}

function dopiszBrakujacePliki(katalog: string): void {
  for (const plik of globSync('pakiety/*/testy/**/*.{ts,json}')) {
    if (!existsSync(join(katalog, plik))) {
      cpSync(plik, join(katalog, plik), { recursive: true });
    }
  }
}

export function przygotujWersje(commit: string): string {
  const katalog = join(process.cwd(), KATALOG, commit.slice(0, 12));

  const gotowe = join(katalog, 'gotowe');

  if (existsSync(gotowe)) {
    return katalog;
  }

  rmSync(join(process.cwd(), KATALOG), { recursive: true, force: true });
  mkdirSync(katalog, { recursive: true });

  const archiwum = join(katalog, 'zrodla.tar');

  git('archive', '--output', archiwum, commit, 'pakiety', 'package.json', PLIK_ZALEZNOSCI);
  execFileSync('tar', ['-xf', archiwum, '-C', katalog]);

  if (readFileSync(join(katalog, PLIK_ZALEZNOSCI), 'utf8') === readFileSync(PLIK_ZALEZNOSCI, 'utf8')) {
    podlaczZaleznosci(katalog);
  } else {
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: katalog, stdio: 'ignore' });
  }

  dopiszBrakujacePliki(katalog);
  writeFileSync(gotowe, commit);

  return katalog;
}
