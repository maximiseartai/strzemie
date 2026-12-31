/** Jedna krzywa z podpisanymi zdarzeniami i kropką, która pokazuje, gdzie jest próba. */
import { useId, useLayoutEffect, useRef } from 'react';
import { PISMO } from '../ui/etykiety.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import css from './proba.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Punkt {
  x: number;
  y: number;
}

export interface Znak extends Punkt {
  nazwa: string;
}

interface Props {
  tytul: string;
  punkty: readonly Punkt[];
  znaki: readonly Znak[];
  /** Zapis wartości na osiach. Jednostkę ma tylko ostatnia. */
  naOsiX: (v: number, ostatnia: boolean) => string;
  naOsiY: (v: number) => string;
  szerokosc: number;
  wysokosc: number;
  /** Bieżące miejsce. Czytane w każdej klatce. */
  biezacy: () => Punkt;
  sluchaj: (f: () => void) => () => void;
}

const LEWY = 48;
const PRAWY = 32;
const GORA = 12;
const DOL = 24;
/** Podpisy zdarzeń nie mogą stać gęściej niż wiersze tekstu. */
const WIERSZ = 18;

export function Krzywa({ tytul, punkty, znaki, naOsiX, naOsiY, szerokosc, wysokosc, biezacy, sluchaj }: Props) {
  const idTytulu = useId();
  const kropka = useRef<SVGCircleElement>(null);
  const zakresX = ladnyZakres(0, Math.max(...punkty.map((p) => p.x)), szerokosc < 480 ? 3 : 5);
  const zakresY = ladnyZakres(0, Math.max(...punkty.map((p) => p.y)), 3);
  const [w, h] = [Math.max(szerokosc - LEWY - PRAWY, 10), Math.max(wysokosc - GORA - DOL, 10)];
  const px = (x: number) => LEWY + (x / zakresX.max) * w;
  const py = (y: number) => GORA + h - (y / zakresY.max) * h;
  useLayoutEffect(() => {
    const ustaw = () => {
      const p = biezacy();
      kropka.current?.setAttribute('transform', `translate(${zKropka(px(p.x))} ${zKropka(py(p.y))})`);
    };
    ustaw();
    return sluchaj(ustaw);
  });

  // Krzywa rośnie i kładzie się w prawo, więc wolne miejsce jest pod nią. Podpisy idą tam od góry, a przy końcu stają po lewej.
  let ostatni = -Infinity;
  const podpisy = znaki.map((z) => ({ z, x: px(z.x), y: py(z.y) })).sort((a, b) => a.y - b.y).map((p) => {
    const y = Math.min(Math.max(p.y + WIERSZ, ostatni + WIERSZ), GORA + h - 6);
    ostatni = y;
    return { ...p, yTekstu: y, naLewo: p.x > szerokosc - PRAWY - 120 };
  });
  const koniec = wymagane(punkty.at(-1), 'punkty krzywej');

  return (
    <figure className={css.krzywa}>
      <figcaption id={idTytulu}>{tytul}</figcaption>
      <svg width={szerokosc} height={wysokosc} role="img" aria-labelledby={idTytulu}>
        {podzialki(zakresY).map((v) => (
          <g key={v}>
            <line className={v === 0 ? css.zero : css.siatka} x1={LEWY} x2={LEWY + w} y1={py(v)} y2={py(v)} />
            <text x={LEWY - 8} y={py(v) + PISMO / 3} textAnchor="end">{naOsiY(v)}</text>
          </g>
        ))}
        {podzialki(zakresX).map((v, i, t) => <text key={v} x={px(v)} y={wysokosc - 6} textAnchor="middle">{naOsiX(v, i === t.length - 1)}</text>)}
        <polyline className={css.linia} points={punkty.map((p) => `${zKropka(px(p.x))},${zKropka(py(p.y))}`).join(' ')} />
        <line className={css.spadek} x1={px(koniec.x)} x2={px(koniec.x)} y1={py(koniec.y)} y2={py(0)} />
        {podpisy.map(({ z, x, y, yTekstu, naLewo }) => (
          <g key={z.nazwa} className={css.znak}>
            <circle cx={x} cy={y} r={4} />
            <text x={naLewo ? x - 8 : x + 8} y={yTekstu} textAnchor={naLewo ? 'end' : 'start'}>{z.nazwa}</text>
          </g>
        ))}
        <circle ref={kropka} className={css.kropka} r={7} />
      </svg>
    </figure>
  );
}
