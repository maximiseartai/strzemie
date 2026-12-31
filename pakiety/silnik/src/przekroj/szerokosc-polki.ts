import { kolejnePary } from '../krotki.ts';
import type { Projekt } from '../schemat.ts';
import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Krok } from '../wyniki.ts';
import { rozpietosciZastepcze, zCalejPlyty } from './wspolpraca.ts';

export interface PolowyPlyty {
  readonly lewa: number;
  readonly prawa: number;
}

export interface SzerokoscWMiejscu {
  readonly nazwa: string;
  readonly l0: number;
  readonly bEff: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

const NAD_PODPORA = 0.15;

const PUNKT = '5.3.2.1(3) (5.7), (5.7a)';

interface Miejsce {
  readonly nazwa: string;
  readonly l0: number;
  readonly wzor: string;
  readonly podstawienie: string;
}

const RESZTA = 1e-6;

function miejsca(projekt: Pick<Projekt, 'belka' | 'przekroj'>): Miejsce[] {
  const podpory = projekt.belka.podpory.toSorted((a, b) => a.x - b.x);
  const podporaW = (x: number) => podpory.find((p) => Math.abs(p.x - x) < RESZTA);
  const czesci = rozpietosciZastepcze(projekt);

  const przesla = czesci.map((r, i): Miejsce => {
    const l = r.doX - r.odX;
    const [lewa, prawa] = [podporaW(r.odX), podporaW(r.doX)];
    const ulamek = r.przeslo / l;

    return { nazwa: lewa && prawa ? `Przęsło ${lewa.id}${prawa.id}` : `Wspornik${czesci.length > 1 ? ` ${i === 0 ? 'z lewej' : 'z prawej'}` : ''}`, l0: r.przeslo, wzor: String.raw`${t(ulamek, 2)} \cdot l`, podstawienie: String.raw`${t(ulamek, 2)} \cdot ${tex(l, 2)}` };
  });

  const nadPodporami = kolejnePary(kolejnePary(podpory)).map(([[lewa, p], [, prawa]]): Miejsce => {
    const [l1, l2] = [p.x - lewa.x, prawa.x - p.x];

    return { nazwa: `Podpora ${p.id}`, l0: NAD_PODPORA * (l1 + l2), wzor: String.raw`0{,}15 \cdot (l_1 + l_2)`, podstawienie: String.raw`0{,}15 \cdot (${tex(l1, 2)} + ${tex(l2, 2)})` };
  });

  return [...przesla, ...nadPodporami];
}

export function szerokosciWspolpracujace(projekt: Pick<Projekt, 'belka' | 'przekroj'>, { lewa, prawa }: PolowyPlyty): SzerokoscWMiejscu[] {
  const { przekroj } = projekt;

  if (przekroj.ksztalt !== 'teowy' || przekroj.polka !== 'gora' || projekt.belka.przeguby?.length) return [];
  const { bw } = przekroj;
  const strony = lewa === prawa ? [{ b: lewa, ile: 2 }] : [{ b: lewa, ile: 1 }, { b: prawa, ile: 1 }].filter(({ b }) => b > 0);

  return miejsca(projekt).map(({ nazwa, l0, wzor, podstawienie }) => {
    const wysiegi = strony.map(({ b, ile }) => ({ b, ile, bEff: zCalejPlyty(b, l0) }));
    const bEff = bw + wysiegi.reduce((s, w) => s + w.ile * w.bEff, 0);
    const symbol = (i: number): string => (strony.length > 1 ? `b_{eff,${i + 1}}` : 'b_{eff,i}');

    return {
      nazwa, l0, bEff,
      kroki: wgNormy<Krok>('EC2-1-1:2008', [
        { symbol: 'l_0', opis: 'Odległość miejsc, w których moment jest zerem.', punkt: '5.3.2.1(2), rys. 5.2', jednostka: 'm', wynik: l0, wzor: `l_0 = ${wzor}`, podstawienie },
        ...wysiegi.map(({ b, bEff: wysieg }, i): Krok => ({
          symbol: symbol(i), opis: 'Część płyty z jednej strony środnika, która pracuje razem z belką. b_i to połowa światła do następnej belki.', punkt: PUNKT, jednostka: 'mm', wynik: wysieg,
          wzor: String.raw`${symbol(i)} = \min(0{,}2 \cdot b_i + 0{,}1 \cdot l_0; 0{,}2 \cdot l_0; b_i)`, podstawienie: String.raw`\min(0{,}2 \cdot ${tex(b, 0)} + 0{,}1 \cdot ${tex(l0 * 1000, 0)}; 0{,}2 \cdot ${tex(l0 * 1000, 0)}; ${tex(b, 0)})`,
        })),
        { symbol: 'b_{eff}', opis: 'Szerokość współpracująca: środnik i płyta z obu stron.', punkt: PUNKT, jednostka: 'mm', wynik: bEff, wzor: strony.length > 1 ? 'b_{eff} = b_w + b_{eff,1} + b_{eff,2}' : `b_{eff} = b_w${strony.map(({ ile }) => String.raw` + ${ile === 2 ? String.raw`2 \cdot ` : ''}b_{eff,i}`).join('')}`, podstawienie: [tex(bw, 0), ...wysiegi.map((w) => `${w.ile === 2 ? String.raw`2 \cdot ` : ''}${tex(w.bEff, 0)}`)].join(' + ') },
      ]),
    };
  });
}
