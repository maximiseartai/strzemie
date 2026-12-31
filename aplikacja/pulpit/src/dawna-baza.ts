import { existsSync, renameSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function skopiujBazeZDawnegoMiejsca(dawna: string, nowa: string): void {
  if (dawna === nowa || existsSync(nowa) || !existsSync(dawna)) {
    return;
  }

  const niedokonczona = `${nowa}.przenoszona`;

  rmSync(niedokonczona, { force: true });

  const baza = new DatabaseSync(dawna);

  try {
    baza.prepare('vacuum into ?').run(niedokonczona);
  } finally {
    baza.close();
  }

  renameSync(niedokonczona, nowa);
}
