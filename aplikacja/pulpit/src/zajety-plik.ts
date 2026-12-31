import { setTimeout } from 'node:timers/promises';

const TRZYMA_INNY_PROGRAM = new Set(['EBUSY', 'EPERM', 'EACCES']);

const NAJWYZEJ_PROB = 20;

const PRZERWA_MS = 100;

export async function gdyPlikSieZwolni(zrob: () => void, czekaj: (ms: number) => Promise<void> = setTimeout): Promise<'zrobione' | 'nadal zajęty'> {
  for (let proba = 1; ; proba += 1) {
    try {
      zrob();

      return 'zrobione';
    } catch (blad) {
      if (!(blad instanceof Error && 'code' in blad && TRZYMA_INNY_PROGRAM.has(String(blad.code)))) throw blad;

      if (proba === NAJWYZEJ_PROB) return 'nadal zajęty';
      await czekaj(PRZERWA_MS);
    }
  }
}
