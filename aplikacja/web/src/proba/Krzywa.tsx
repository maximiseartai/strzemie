/** Jedna krzywa z podpisanymi zdarzeniami i kropką, którą prowadzi się po niej próbę. */
import { type KeyboardEvent, type PointerEvent, useId, useLayoutEffect, useRef } from 'react';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import css from './proba.module.css';

export interface Punkt {
  x: number;
  y: number;
}

export interface Znak extends Punkt {
  nazwa: string;
  /** Przenosi próbę do tego zdarzenia. */
  onWybor?: () => void;
}

interface Props {
  tytul: string;
  punkty: readonly Punkt[];
  znaki: readonly Znak[];
  /** Zapis wartości na osiach. Jednostkę ma tylko ostatnia. */
  naOsiX: (v: number, ostatnia: boolean) => string;
  naOsiY: (v: number) => string;
  /** Pozioma linia odniesienia. */
  linia?: { y: number; nazwa: string } | undefined;
  szerokosc: number;
  wysokosc: number;
  /** Bieżące miejsce. Czytane w każdej klatce. */
  biezacy: () => Punkt;
  sluchaj: (f: () => void) => () => void;
  /** Prowadzenie po krzywej: numer punktu z ułamkiem. */
  onPrzesun?: (nr: number) => void;
}

const LEWY = 48;
const PRAWY = 32;
const GORA = 12;
const DOL = 24;
/** Podpisy zdarzeń nie mogą stać gęściej niż wiersze tekstu. */
const WIERSZ = 18;

export function Krzywa({ tytul, punkty, znaki, naOsiX, naOsiY, linia, szerokosc, wysokosc, biezacy, sluchaj, onPrzesun }: Props) {
  const idTytulu = useId();
  const kropka = useRef<SVGCircleElement>(null);
  const zakresX = ladnyZakres(0, Math.max(...punkty.map((p) => p.x)), szerokosc < 480 ? 3 : 5);
  const zakresY = ladnyZakres(0, Math.max(...punkty.map((p) => p.y), linia?.y ?? 0), 3);
  const [w, h] = [Math.max(szerokosc - LEWY - PRAWY, 10), Math.max(wysokosc - GORA - DOL, 10)];
  const px = (x: number) => LEWY + (x / zakresX.max) * w;
  const py = (y: number) => GORA + h - (y / zakresY.max) * h;
  useLayoutEffect(() => {
    const ustaw = () => {
      const p = biezacy();
      kropka.current?.setAttribute('transform', `translate(${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)})`);
    };
    ustaw();
    return sluchaj(ustaw);
  });

  /** Najbliższe miejsce na krzywej, liczone na ekranie, bo tam jest palec. */
  const prowadz = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [mx, my] = [e.clientX - r.left, e.clientY - r.top];
    let [naj, nr] = [Infinity, 0];
    for (let i = 1; i < punkty.length; i++) {
      const [ax, ay, bx, by] = [px(punkty[i - 1]!.x), py(punkty[i - 1]!.y), px(punkty[i]!.x), py(punkty[i]!.y)];
      const dl = (bx - ax) ** 2 + (by - ay) ** 2;
      const u = dl > 0 ? Math.min(Math.max(((mx - ax) * (bx - ax) + (my - ay) * (by - ay)) / dl, 0), 1) : 0;
      const d = Math.hypot(mx - ax - u * (bx - ax), my - ay - u * (by - ay));
      if (d < naj) [naj, nr] = [d, i - 1 + u];
    }
    onPrzesun?.(nr);
  };

  // Krzywa rośnie i kładzie się w prawo, więc wolne miejsce jest pod nią. Podpisy idą tam od góry, a przy końcu stają po lewej.
  let ostatni = -Infinity;
  const podpisy = znaki.map((z) => ({ z, x: px(z.x), y: py(z.y) })).sort((a, b) => a.y - b.y).map((p) => {
    const y = Math.min(Math.max(p.y + WIERSZ, ostatni + WIERSZ), GORA + h - 6);
    ostatni = y;
    return { ...p, yTekstu: y, naLewo: p.x > szerokosc - PRAWY - 120 };
  });
  const koniec = punkty.at(-1)!;
  // Podpis linii odniesienia nie może stanąć na linii, którą belka spada.
  const xLinii = LEWY + w - px(koniec.x) < 120 ? px(koniec.x) - 8 : LEWY + w;
  // Na telefonie nad linią może już stać podpis zdarzenia. Wtedy podpis linii schodzi pod nią.
  const zajete = (y: number) => podpisy.some((p) => {
    const dl = szerokoscTekstu(p.z.nazwa, PISMO) + 8;
    const [od, do_] = p.naLewo ? [p.x - 8 - dl, p.x] : [p.x, p.x + 8 + dl];
    return Math.abs(p.yTekstu - y) < WIERSZ - 2 && od < xLinii && do_ > xLinii - szerokoscTekstu(linia?.nazwa ?? '', PISMO);
  });
  const yLinii = linia ? [py(linia.y) - 6, py(linia.y) + PISMO + 3].find((y) => !zajete(y)) ?? py(linia.y) - 6 : 0;
  return (
    <figure className={css.krzywa}>
      <figcaption id={idTytulu}>{tytul}</figcaption>
      <svg
        width={szerokosc} height={wysokosc} role="group" aria-labelledby={idTytulu} data-prowadzi={onPrzesun ? '' : undefined}
        onPointerDown={onPrzesun ? (e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); prowadz(e); } } : undefined}
        onPointerMove={onPrzesun ? (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) prowadz(e); } : undefined}
      >
        {podzialki(zakresY).map((v) => (
          <g key={v}>
            <line className={v === 0 ? css.zero : css.siatka} x1={LEWY} x2={LEWY + w} y1={py(v)} y2={py(v)} />
            <text x={LEWY - 8} y={py(v) + PISMO / 3} textAnchor="end">{naOsiY(v)}</text>
          </g>
        ))}
        {podzialki(zakresX).map((v, i, t) => <text key={v} x={px(v)} y={wysokosc - 6} textAnchor="middle">{naOsiX(v, i === t.length - 1)}</text>)}
        {linia ? (
          <g>
            <line className={css.odniesienie} x1={LEWY} x2={LEWY + w} y1={py(linia.y)} y2={py(linia.y)} />
            <text x={xLinii} y={yLinii} textAnchor="end">{linia.nazwa}</text>
          </g>
        ) : null}
        <polyline className={css.linia} points={punkty.map((p) => `${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ')} />
        <line className={css.spadek} x1={px(koniec.x)} x2={px(koniec.x)} y1={py(koniec.y)} y2={py(0)} />
        {podpisy.map(({ z, x, y, yTekstu, naLewo }) => {
          const klawisz = (e: KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            z.onWybor?.();
          };
          return (
            <g
              key={z.nazwa} className={css.znak} {...(z.onWybor ? { role: 'button', tabIndex: 0, onKeyDown: klawisz, onClick: z.onWybor, onPointerDown: (e: PointerEvent) => e.stopPropagation() } : {})}
            >
              <circle cx={x} cy={y} r={4} />
              <rect x={naLewo ? x - 130 : x - 8} y={yTekstu - WIERSZ + 4} width={138} height={WIERSZ} />
              <text x={naLewo ? x - 8 : x + 8} y={yTekstu} textAnchor={naLewo ? 'end' : 'start'}>{z.nazwa}</text>
            </g>
          );
        })}
        <circle ref={kropka} className={css.kropka} r={7} />
      </svg>
    </figure>
  );
}
