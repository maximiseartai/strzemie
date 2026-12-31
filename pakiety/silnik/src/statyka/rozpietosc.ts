/**
 * Rozpiętość efektywna przęsła ze światła i szerokości podpór, 5.3.2.2(1). Belka w programie ma podpory w osiach teoretycznych, więc ta sama
 * zależność działa w obie strony: ze światła wychodzi rozstaw osi, a z rozstawu osi światło.
 */
import { niosace } from '../podpory.ts';
import { geometriaPrzekroju } from '../przekroj/geometria.ts';
import type { Podpora, Projekt } from '../schemat.ts';
import { pl, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

/** Od lica podpory do osi teoretycznej, m: połowa mniejszego z wymiarów, wysokości belki i szerokości podpory. */
export const doOsi = (h: number, szerokosc: number): number => Math.min(h, szerokosc) / 2000;

export interface RozpietoscPrzesla {
  /** Podpory z lewej i z prawej. */
  lewa: Podpora;
  prawa: Podpora;
  /** Światło, m. Ujemne = podpory są szersze niż odstęp między nimi. */
  ln: number;
  a1: number;
  a2: number;
  leff: number;
  krok: Krok;
}

export function rozpietosciPrzesel({ belka, przekroj }: Pick<Projekt, 'belka' | 'przekroj'>): RozpietoscPrzesla[] {
  const { h } = geometriaPrzekroju(przekroj);
  const podpory = [...niosace(belka.podpory)].sort((a, b) => a.x - b.x);
  return podpory.slice(1).map((prawa, i) => {
    const lewa = podpory[i]!;
    const leff = prawa.x - lewa.x;
    const [a1, a2] = [doOsi(h, lewa.szerokosc), doOsi(h, prawa.szerokosc)];
    const ln = leff - a1 - a2;
    const jedno = podpory.length === 2;
    return {
      lewa, prawa, ln, a1, a2, leff,
      krok: {
        symbol: jedno ? 'l_{eff}' : `l_{eff,${i + 1}}`, nazwa: jedno ? 'Rozpiętość efektywna' : `Rozpiętość efektywna przęsła ${i + 1}`, punkt: '5.3.2.2(1) (5.8)', jednostka: 'm', wynik: leff,
        opis: `Od osi do osi podpór teoretycznych. l_n to światło, czyli odległość między licami. Od lica do osi jest a, połowa mniejszej z dwóch liczb: wysokości belki, ${pl(h)} mm, i szerokości podpory, ${pl(lewa.szerokosc)} i ${pl(prawa.szerokosc)} mm.`,
        wzor: String.raw`${jedno ? 'l_{eff}' : `l_{eff,${i + 1}}`} = l_n + a_1 + a_2,\quad a = \min(\frac{h}{2}; \frac{t}{2})`, podstawienie: `${t(ln, 4)} + ${t(a1, 4)} + ${t(a2, 4)}`,
      },
    };
  });
}
