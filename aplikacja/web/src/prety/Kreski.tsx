import { zasiegRysunku, type ElementRysunku, type NazwaWarstwy, type Punkt2 } from '@strzemie/silnik';
import { zKropka } from '@strzemie/silnik/zapis';
import css from './kreski.module.css';

const BRZEG_PX = 4;

const NAJCIENSZY_PRET_PX = 1.75;

const PRETY: ReadonlySet<string> = new Set<NazwaWarstwy>(['PRETY_DOLNE', 'PRETY_GORNE', 'PRETY_BOCZNE']);

export interface RozmiarKresek {
  readonly szerokosc: number;
  readonly wysokosc: number;
}

export function rozmiarKresek(elementy: readonly ElementRysunku[], skala: number): RozmiarKresek {
  const { min, max } = zasiegRysunku(elementy);

  return { szerokosc: Math.ceil((max[0] - min[0]) * skala + 2 * BRZEG_PX), wysokosc: Math.ceil((max[1] - min[1]) * skala + 2 * BRZEG_PX) };
}

const KOTWICA = { lewo: 'start', srodek: 'middle', prawo: 'end' } as const;

export function Kreski({ elementy, skala, opis }: { elementy: readonly ElementRysunku[]; skala: number; opis: string }) {
  const { min, max } = zasiegRysunku(elementy);
  const { szerokosc, wysokosc } = rozmiarKresek(elementy, skala);
  const x = (v: number): number => (v - min[0]) * skala + BRZEG_PX;
  const y = (v: number): number => (max[1] - v) * skala + BRZEG_PX;
  const p = ([a, b]: Punkt2): string => `${zKropka(x(a))} ${zKropka(y(b))}`;

  return (
    <svg className={css.kreski} width={szerokosc} height={wysokosc} viewBox={`0 0 ${szerokosc} ${wysokosc}`} role="img" aria-label={opis}>
      {elementy.map((e, i) => {
        const warstwa = e.warstwa.toLowerCase();

        switch (e.typ) {
          case 'linia': return <path key={i} data-warstwa={warstwa} d={`M${p(e.a)}L${p(e.b)}`} />;
          case 'lamana': return <path key={i} data-warstwa={warstwa} data-pret={PRETY.has(e.warstwa) || undefined} d={`M${e.punkty.map(p).join('L')}${e.zamknieta ? 'Z' : ''}`} />;
          case 'okrag': return <circle key={i} data-warstwa={warstwa} data-pret={PRETY.has(e.warstwa) || undefined} cx={x(e.srodek[0])} cy={y(e.srodek[1])} r={PRETY.has(e.warstwa) ? Math.max(e.r * skala, NAJCIENSZY_PRET_PX) : e.r * skala} />;
          case 'tekst': return <text key={i} data-warstwa={warstwa} fontSize={e.wysokosc * skala} textAnchor={KOTWICA[e.wyrownanie ?? 'lewo']} transform={`translate(${p(e.p)})${e.kat ? ` rotate(${zKropka(-e.kat)})` : ''}`}>{e.tresc}</text>;
          default: return e satisfies never;
        }
      })}
    </svg>
  );
}
