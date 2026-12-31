import { useEffect, useLayoutEffect } from 'react';
import type { Okno } from '../kamera/prawo.ts';
import type { Kamera } from '../kamera/rzut.ts';
import type { Punkt } from '../uklad/model.ts';
import { poleNachodzi, type PoleTekstu } from '../ui/etykiety.ts';
import { wPolu } from '../ui/w-polu.ts';
import { linieSiatki, plaszczyznaTla, type Plaszczyzna, type Zakres } from './linie.ts';
import { przelaczSiatke, ustawDomyslna, ustawKrokNaEkranie, useSiatka, widacSiatke } from './stan.ts';
import css from './siatka.module.css';

interface Props {
  k: Kamera;
  okno: Okno;
  zakres: Zakres;
  podloga: number;
  telefon: boolean;
  rysowana?: Plaszczyzna | null;
  domyslnie?: boolean;
  poczatek?: Punkt;
  zajete?: readonly PoleTekstu[];
}

const ZERO: Punkt = { x: 0, y: 0, z: 0 };

const NIC: readonly PoleTekstu[] = [];

const OBOK_LICZBY_PX = 10;

export const KLAWISZ_SIATKI = 'A';

function naKlawisz(e: KeyboardEvent): void {
  if (e.key.toUpperCase() !== KLAWISZ_SIATKI || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || wPolu(e.target)) return;

  e.preventDefault();
  przelaczSiatke();
}

export function Siatka({ k, okno, zakres, podloga, telefon, rysowana = null, domyslnie = false, poczatek = ZERO, zajete = NIC }: Props) {
  const widac = useSiatka(widacSiatke);
  const podany = useSiatka((s) => s.rozstaw);

  useLayoutEffect(() => ustawDomyslna(domyslnie), [domyslnie]);
  useEffect(() => {
    window.addEventListener('keydown', naKlawisz);

    return () => window.removeEventListener('keydown', naKlawisz);
  }, []);

  const pole = { x0: okno.lewo, x1: okno.szer - okno.prawo, y0: 0, y1: okno.wys - okno.dol };
  const linie = widac && okno.szer > 0 ? linieSiatki({ k, plaszczyzna: rysowana ?? plaszczyznaTla(k, podloga), zakres, poczatek, pole, rozstaw: { podany, dotyk: telefon } }) : null;
  const krok = linie?.krok;

  useLayoutEffect(() => { if (krok !== undefined) ustawKrokNaEkranie(krok); }, [krok]);

  if (!linie) return null;

  const { drobne, grube, podklad } = linie;
  const liczby = linie.liczby.filter(({ x, y }) => x - OBOK_LICZBY_PX >= pole.x0 && x + OBOK_LICZBY_PX <= pole.x1 && !zajete.some((p) => poleNachodzi(p, { x0: x - OBOK_LICZBY_PX, x1: x + OBOK_LICZBY_PX, y0: y - OBOK_LICZBY_PX, y1: y })));

  return (
    <svg className={css.siatka} width={okno.szer} height={okno.wys} aria-hidden data-siatka="" data-rysowana={rysowana ? '' : undefined}>
      {podklad ? <path className={css.podklad} d={podklad} /> : null}
      <path className={css.drobna} d={drobne} />
      <path className={css.gruba} d={grube} />
      {liczby.map((l) => <text key={l.klucz} className={css.liczba} x={l.x} y={l.y} textAnchor={l.kotwica}>{l.tekst}</text>)}
      {podklad ? null : <text className={css.liczba} x={pole.x0 + 8} y={16}>m</text>}
    </svg>
  );
}
