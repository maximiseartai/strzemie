import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface Komputer {
  readonly system: NodeJS.Platform;
  readonly katalogZamka: string;
}

interface KtoTrzyma {
  readonly proces: number;
  readonly katalog: string;
  readonly od: string;
}

const TEN_KOMPUTER: Komputer = { system: process.platform, katalogZamka: join(homedir(), 'Library/Caches/strzemie') };

const ZAMKNIETA_PRZEZ_INNY_PROCES = 5;

const trzymaneDoKoncaProcesu = new Set<DatabaseSync>();

function opisTrzymajacego(plik: string): string {
  try {
    const { proces, katalog, od }: KtoTrzyma = JSON.parse(readFileSync(plik, 'utf8'));

    return ` od ${od} przez ${katalog} (proces ${proces})`;
  } catch {
    return '';
  }
}

export function zajmijPrzegladarki({ system, katalogZamka }: Komputer = TEN_KOMPUTER): () => void {
  if (system !== 'darwin') {
    return () => {};
  }

  mkdirSync(katalogZamka, { recursive: true });

  const plikOpisu = join(katalogZamka, 'przegladarki.json');

  const zamek = new DatabaseSync(join(katalogZamka, 'przegladarki.db'));

  try {
    zamek.exec('BEGIN EXCLUSIVE');
  } catch (blad) {
    zamek.close();

    if (!(blad instanceof Error && 'errcode' in blad && blad.errcode === ZAMKNIETA_PRZEZ_INNY_PROCES)) {
      throw blad;
    }

    throw new Error(
      `Przeglądarki na tym Macu są zajęte${opisTrzymajacego(plikOpisu)}. Poczekaj, aż skończą, albo puść test na GitHubie: npm run proba -- <plik testu>.`,
      { cause: blad },
    );
  }

  const opis: KtoTrzyma = { proces: process.pid, katalog: process.cwd(), od: new Date().toLocaleTimeString('pl-PL') };

  trzymaneDoKoncaProcesu.add(zamek);
  writeFileSync(plikOpisu, JSON.stringify(opis));

  return () => {
    trzymaneDoKoncaProcesu.delete(zamek);
    zamek.close();
  };
}
