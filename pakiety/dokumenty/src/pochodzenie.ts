import { z } from 'zod';

export const NAJWIECEJ_PRZODKOW = 400;

const zOdmiana = z.string().regex(/^[\w-]{8,64}$/);

const zZapisanePochodzenie = z.object({ odmiana: zOdmiana, przodkowie: z.array(zOdmiana) });

export const zPochodzenie = zZapisanePochodzenie.extend({ przodkowie: zZapisanePochodzenie.shape.przodkowie.max(NAJWIECEJ_PRZODKOW) });

export type Pochodzenie = z.infer<typeof zPochodzenie>;

interface Wersja {
  readonly rewizja: number | null;
  readonly pochodzenie: Pochodzenie | null;
}

type Ocena = 'zapisz' | 'jestJuzZapisana' | 'jestWNowszej' | 'konflikt';

export function ocenZapis(naLiscie: Wersja, nowa: Wersja): Ocena {
  const [stara, moja] = [naLiscie.pochodzenie, nowa.pochodzenie];

  if (stara === null || moja === null) return naLiscie.rewizja === nowa.rewizja ? 'zapisz' : 'konflikt';

  if (stara.odmiana === moja.odmiana) return 'jestJuzZapisana';

  if (moja.przodkowie.includes(stara.odmiana)) return 'zapisz';

  return stara.przodkowie.includes(moja.odmiana) ? 'jestWNowszej' : 'konflikt';
}

export function pochodzenieAlboBrak(zapisane: z.input<typeof zZapisanePochodzenie> | undefined): Pochodzenie | null {
  const w = zZapisanePochodzenie.safeParse(zapisane);

  return w.success ? { odmiana: w.data.odmiana, przodkowie: w.data.przodkowie.slice(-NAJWIECEJ_PRZODKOW) } : null;
}

export function polaczPochodzenie(stare: Pochodzenie | null, nowe: Pochodzenie): Pochodzenie {
  const przodkowie = new Set([...(stare ? [...stare.przodkowie, stare.odmiana] : []), ...nowe.przodkowie]);

  return { odmiana: nowe.odmiana, przodkowie: [...przodkowie].slice(-NAJWIECEJ_PRZODKOW) };
}

export const dopiszRownowazna = (naLiscie: Pochodzenie, tresciaTaSama: Pochodzenie): Pochodzenie => polaczPochodzenie(tresciaTaSama, naLiscie);
