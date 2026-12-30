/**
 * Rysunek, który odpowiada na pytanie „co ta podpora robi z belką”. Zabrany ruch zamienia się w siłę z literą, a ruch, który został,
 * ma przerywaną strzałkę i czasownik. Belka raz wykonuje ruchy, które jej zostały. To samo dla przegubu.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { grot, luk } from '../schemat/ksztalty.ts';
import css from './podpora.module.css';

export type Ruch = 'pion' | 'wzdluz' | 'obrot';
export const LITERA: Record<Ruch, string> = { pion: 'V', wzdluz: 'H', obrot: 'M' };
const CZASOWNIK: Record<Ruch, string> = { pion: 'jedzie w pionie', wzdluz: 'jedzie wzdłuż', obrot: 'obraca się' };

export const PLOTNO = { szer: 240, wys: 108 } as const;
export const BELKA = { yGora: 34, yDol: 58 } as const;
const OS = (BELKA.yGora + BELKA.yDol) / 2;

interface Miejsce {
  x: number;
  /** W którą stronę jest miejsce na siły: -1 = w lewo. Ruchy rysuje się po drugiej. */
  k: -1 | 1;
}

const Strzalka = ({ d, groty }: { d: string; groty: readonly string[] }) => <><path className={css.linia} d={d} />{groty.map((g) => <path key={g} className={css.grot} d={g} />)}</>;

/** Siły, które podpora oddaje za zabrane ruchy, narysowane jak na wykładzie. */
export function Sily({ x, k, sily, podBelka }: Miejsce & { sily: readonly Ruch[]; podBelka: boolean }) {
  const kotwica = k < 0 ? 'end' : 'start';
  const yH = podBelka ? BELKA.yDol + 20 : OS;
  return (
    <g className={css.sily}>
      {sily.includes('pion') ? (
        <>
          <Strzalka d={`M${x + k * 32} 104V${BELKA.yDol + 14}`} groty={[grot(x + k * 32, BELKA.yDol + 8, 0, -1, 9)]} />
          <text x={x + k * 40} y={103} textAnchor={kotwica}>V</text>
        </>
      ) : null}
      {sily.includes('wzdluz') ? (
        <>
          <Strzalka d={`M${x + k * 74} ${yH}H${x + k * 48}`} groty={[grot(x + k * 42, yH, -k, 0, 9)]} />
          <text x={x + k * 80} y={yH + 4} textAnchor={kotwica}>H</text>
        </>
      ) : null}
      {sily.includes('obrot') ? (() => {
        const l = luk(x, OS, 35, 35, k < 0 ? 282 : 258, k < 0 ? 212 : 328, 9);
        return <><Strzalka d={l.linia} groty={[l.grot]} /><text x={x + k * 32} y={12} textAnchor={kotwica}>M</text></>;
      })() : null}
    </g>
  );
}

/** Ruchy, których nic nie zabiera. `dopisek` mówi, co z tego wynika, na przykład „M = 0”. */
export function Wolne({ x, k, ruchy, dopisek }: Miejsce & { ruchy: readonly Ruch[]; dopisek?: Partial<Record<Ruch, string>> }) {
  const kotwica = k < 0 ? 'start' : 'end';
  const tekst = (r: Ruch) => (dopisek?.[r] ? `${CZASOWNIK[r]}, ${dopisek[r]}` : CZASOWNIK[r]);
  const obaPodBelka = ruchy.includes('pion') && ruchy.includes('wzdluz');
  const obrot = () => {
    const [od, doo] = k < 0 ? [276, 334] : [264, 206];
    const [l, z] = [luk(x, OS, 35, 35, od, doo, 7), luk(x, OS, 35, 35, doo, od, 7)];
    return <><Strzalka d={l.linia} groty={[l.grot, z.grot]} /><text x={x - k * 36} y={12} textAnchor={kotwica}>{tekst('obrot')}</text></>;
  };
  const [xp, xw] = [x - k * (obaPodBelka ? 126 : 36), x - k * 34];
  return (
    <g className={css.wolne}>
      {ruchy.includes('obrot') ? obrot() : null}
      {ruchy.includes('wzdluz') ? (
        <>
          <Strzalka d={`M${xw - k * 5} 76H${xw - k * 45}`} groty={[grot(xw, 76, k, 0, 7), grot(xw - k * 50, 76, -k, 0, 7)]} />
          <text x={xw} y={98} textAnchor={kotwica}>{tekst('wzdluz')}</text>
        </>
      ) : null}
      {ruchy.includes('pion') ? (
        <>
          <Strzalka d={`M${xp} 71V99`} groty={[grot(xp, 66, 0, -1, 7), grot(xp, 104, 0, 1, 7)]} />
          {obaPodBelka ? null : <text x={xp - k * 9} y={89} textAnchor={kotwica}>{tekst('pion')}</text>}
        </>
      ) : null}
    </g>
  );
}

const RUCH_MS = 750;

/** Rusza część belki tak, jak pozwalają podpora albo przegub: jeden ruch po drugim, raz, i wraca. Ponownie po najechaniu albo dotknięciu. */
export function Figura({ opis, x, k, ruchy, klucz, belka, od = 0, wys = PLOTNO.wys, children }: Miejsce & {
  opis: string; ruchy: readonly Ruch[];
  /** Zmiana klucza to inna podpora, więc ruch zaczyna się od nowa. */
  klucz: string;
  /** To, co się rusza. */
  belka: ReactNode;
  /** Góra i wysokość rysunku, gdy część płótna zostałaby pusta. */
  od?: number;
  wys?: number;
  children: ReactNode;
}) {
  const ref = useRef<SVGGElement>(null);
  const pokaz = () => {
    const el = ref.current;
    if (!el || mniejRuchu() || ruchy.length === 0 || el.getAnimations().length > 0) return;
    const obrot = (kat: number) => `translate(${x}px, ${BELKA.yDol}px) rotate(${kat}deg) translate(${-x}px, ${-BELKA.yDol}px)`;
    const pozy: Record<Ruch, [string, string]> = {
      pion: ['translate(0px, 0px)', 'translate(0px, 8px)'], wzdluz: ['translate(0px, 0px)', `translate(${-k * 11}px, 0px)`], obrot: [obrot(0), obrot(-k * 6)],
    };
    ruchy.forEach((r, i) => {
      el.animate(pozy[r].map((transform) => ({ transform })), {
        duration: RUCH_MS / 2, delay: 200 + i * (RUCH_MS + 120), iterations: 2, direction: 'alternate', easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
      });
    });
  };
  useEffect(pokaz, [klucz]);
  return (
    <svg className={css.figura} viewBox={`0 ${od} ${PLOTNO.szer} ${wys}`} role="img" aria-label={opis} data-rysunek="" onPointerEnter={pokaz} onPointerDown={pokaz}>
      <g ref={ref}>{belka}</g>
      {children}
    </svg>
  );
}
