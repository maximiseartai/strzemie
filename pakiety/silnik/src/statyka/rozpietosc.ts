/**
 * Rozpiętość efektywna przęsła ze światła i szerokości podpór, 5.3.2.2(1). Belka w programie ma podpory w osiach teoretycznych, więc ta sama
 * zależność działa w obie strony: ze światła wychodzi rozstaw osi, a z rozstawu osi światło.
 */
import { oparcieWProjekcie, type Oparcie } from '../oparcie.ts';
import { niosace } from '../podpory.ts';
import { geometriaPrzekroju } from '../przekroj/geometria.ts';
import type { Podpora, Projekt } from '../schemat.ts';
import { pl, texKrotko as t } from '../sgn/wspolne.ts';
import type { KrokZeZrodlem as Krok } from '../normy.ts';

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
    const [z1, z2] = [lewa, prawa].map((p) => oparcieWProjekcie({ belka, przekroj }, p)) as [Oparcie, Oparcie];
    const [a1, a2] = [z1.doOsiTeoretycznej_m, z2.doOsiTeoretycznej_m];
    const szerokaPosrednia = [z1, z2].some((z) => z.belkaBiegnieTylkoW === null && z.podpora.szerokosc > h);
    const ln = leff - a1 - a2;
    const jedno = podpory.length === 2;
    return {
      lewa, prawa, ln, a1, a2, leff,
      krok: {
        symbol: jedno ? 'l_{eff}' : `l_{eff,${i + 1}}`, nazwa: jedno ? 'Rozpiętość efektywna' : `Rozpiętość efektywna przęsła ${i + 1}`, punkt: '5.3.2.2(1) (5.8)', norma: 'EC2-1-1:2008', jednostka: 'm', wynik: leff,
        opis: `Od osi do osi podpór teoretycznych. l_n to światło, czyli odległość między licami. Od lica do osi jest a, połowa mniejszej z dwóch liczb: wysokości belki, ${pl(h)} mm, i szerokości podpory, ${pl(lewa.szerokosc)} i ${pl(prawa.szerokosc)} mm.${szerokaPosrednia ? ' Podpora pośrednia jest szersza niż belka wysoka, a oś ma jedną, wspólną dla obu przęseł, więc leży ona w środku podpory.' : ''}`,
        wzor: String.raw`${jedno ? 'l_{eff}' : `l_{eff,${i + 1}}`} = l_n + a_1 + a_2,\quad a = \min(\frac{h}{2}; \frac{t}{2})`, podstawienie: `${t(ln, 4)} + ${t(a1, 4)} + ${t(a2, 4)}`,
      },
    };
  });
}
