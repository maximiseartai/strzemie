import type { Kamera, Px } from '../kamera/rzut.ts';
import type { Uklad } from '@strzemie/uklady';
import type { ObrazBelki } from './obraz.ts';
import { Stezenia } from './Stezenia.tsx';
import { wymiaryBelki } from './wymiary.ts';
import css from './rysunek.module.css';

const POLOWA_KRESKI_PX = 5;

const kreska = ([x, y]: Px) => ({ x1: x - POLOWA_KRESKI_PX, y1: y + POLOWA_KRESKI_PX, x2: x + POLOWA_KRESKI_PX, y2: y - POLOWA_KRESKI_PX });

export function Nakladka({ u, o, k, szer, wys }: { u: Uklad; o: ObrazBelki; k: Kamera; szer: number; wys: number }) {
  return (
    <svg className={css.nakladka} width={szer} height={wys}>
      {wymiaryBelki(o, k).map(({ klucz, od, dokad, podpis }) => (
        <g key={klucz}>
          <line className={css.linia} x1={od[0]} y1={od[1]} x2={dokad[0]} y2={dokad[1]} />
          <line className={css.kreska} {...kreska(od)} />
          <line className={css.kreska} {...kreska(dokad)} />
          <text className={css.wymiar} x={podpis.x} y={podpis.y} textAnchor={podpis.kotwica}>{podpis.tekst}</text>
        </g>
      ))}
      {o.stezenia === 'plyta' || o.stezenia.length === 0 ? null : <Stezenia u={u} k={k} ksztalt={o.ksztalt} gdzieM={o.stezenia} polowaRozstawu={o.polowaRozstawu ?? o.ksztalt.h} />}
    </svg>
  );
}
