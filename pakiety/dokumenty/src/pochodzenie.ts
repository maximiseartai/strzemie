import { z } from 'zod';

export const NAJWIECEJ_PRZODKOW = 60;

const zOdmiana = z.string().regex(/^[\w-]{8,64}$/);

export const zPochodzenie = z.object({ odmiana: zOdmiana, przodkowie: z.array(zOdmiana).max(NAJWIECEJ_PRZODKOW) });

export type Pochodzenie = z.infer<typeof zPochodzenie>;

interface Wersja {
  readonly rewizja: number | null;
  readonly pochodzenie: Pochodzenie | null;
}

type Ocena = 'zapisz' | 'jestJuzZapisana' | 'jestWNowszej' | 'konflikt';

export function ocenZapis(naLiscie: Wersja, nowa: Wersja): Ocena {
  const [stara, moja] = [naLiscie.pochodzenie, nowa.pochodzenie];

  if (stara && moja) {
    if (stara.odmiana === moja.odmiana) return 'jestJuzZapisana';

    if (moja.przodkowie.includes(stara.odmiana)) return 'zapisz';

    if (stara.przodkowie.includes(moja.odmiana)) return 'jestWNowszej';
  }

  return naLiscie.rewizja === nowa.rewizja ? 'zapisz' : 'konflikt';
}

export function polaczPochodzenie(stare: Pochodzenie | null, nowe: Pochodzenie): Pochodzenie {
  const przodkowie = new Set([...(stare ? [...stare.przodkowie, stare.odmiana] : []), ...nowe.przodkowie]);

  return { odmiana: nowe.odmiana, przodkowie: [...przodkowie].slice(-NAJWIECEJ_PRZODKOW) };
}

export const dopiszRownowazna = (naLiscie: Pochodzenie, tresciaTaSama: Pochodzenie): Pochodzenie => polaczPochodzenie(tresciaTaSama, naLiscie);
