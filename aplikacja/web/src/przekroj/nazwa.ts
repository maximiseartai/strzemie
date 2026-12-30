/** Nazwa kształtu i wymiary zewnętrzne przekroju, wspólne dla paneli, notki i opisu sceny. */
import { geometriaPrzekroju, type Przekroj } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';

const NAZWA: Record<Przekroj['ksztalt'], string> = {
  prostokat: 'prostokątny', teowy: 'teowy', dwuteowy: 'dwuteowy', skrzynkowy: 'skrzynkowy', katowy: 'kątowy', trapezowy: 'trapezowy',
};

export const nazwaKsztaltu = (p: Przekroj): string => NAZWA[p.ksztalt];

/** Szerokość razem z półkami, mm. */
export function szerokoscCalkowita(p: Przekroj): number {
  const { od, do: dokad } = geometriaPrzekroju(p).szerokoscCalkowita;
  return dokad - od;
}

/** Na przykład „500 × 900 mm”. */
export const wymiaryZewnetrzne = (p: Przekroj): string => `${liczba(szerokoscCalkowita(p), 'wymiar')} × ${zJednostka(p.h, 'wymiar')}`;
