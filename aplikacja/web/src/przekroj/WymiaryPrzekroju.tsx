/** Przekrój z wymiarami, które można chwycić. Litery są te same co przy polach obok, więc rysunek je objaśnia. */
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { geometriaPrzekroju, idKsztaltu, type Geometria, type Przekroj } from '@strzemie/silnik';
import { liczba } from '../format.ts';
import { gest as gestPalca } from '../ui/gest.ts';
import { wymiar, type KluczWymiaru } from './ksztalt.ts';
import { linieWymiarowe, type Bok, type LiniaWymiarowa } from './linie.ts';
import { useSzerokosc } from './szerokosc.ts';
import { obrysWSkali, utworzRzut, type Rzut } from './uklad.ts';
import css from './wymiary.module.css';

const WYSOKOSC = 200;
/** Miejsce na linie wymiarowe i ich podpisy, px. */
const MARGINES = { x: 44, gora: 26, dol: 34 } as const;
const ODSUNIECIE = 12;
/** W spoczynku rysunek nie wypełnia pola, żeby wymiar dało się powiększyć i krawędź nadal szła za palcem. */
const WYPELNIENIE = 0.85;
/** Przeciągnięcie zmienia wymiar co tyle mm, z klawiszem Alt co 1 mm. */
const KROK = 5;

interface Kadr {
  ksztalt: string;
  skala: number;
  x0: number;
  dol: number;
}

/**
 * Trzyma skalę i miejsce rysunku, dopóki przekrój się mieści, dzięki czemu chwycona krawędź zostaje pod palcem.
 * Za duży rysunek kurczy tylko o tyle, ile trzeba. Dopasowuje od nowa po zmianie kształtu i wtedy, gdy zrobił się za mały.
 */
export function dopasujKadr(poprzedni: Kadr | null, { h, szerokoscCalkowita: { od, do: dokad } }: Pick<Geometria, 'h' | 'szerokoscCalkowita'>, ksztalt: string, szerokosc: number, trwa: boolean): Kadr {
  const [naSzer, naWys] = [szerokosc - 2 * MARGINES.x, WYSOKOSC - MARGINES.gora - MARGINES.dol];
  const pelna = Math.min(naSzer / (dokad - od), naWys / h);
  if (poprzedni?.ksztalt === ksztalt) {
    const { x0, dol } = poprzedni;
    const zmiesci = Math.min(
      (dol - MARGINES.gora) / h, (x0 - MARGINES.x) / Math.max(dokad, 1e-9), (szerokosc - MARGINES.x - x0) / Math.max(-od, 1e-9),
    );
    const skala = Math.min(poprzedni.skala, zmiesci);
    if (trwa || skala > 0.6 * pelna) return skala === poprzedni.skala ? poprzedni : { ...poprzedni, skala };
  }
  const skala = WYPELNIENIE * pelna;
  // Szerokość rośnie na obie strony, a wysokość tylko w górę, więc nad przekrojem zostaje całe miejsce na jego wzrost.
  const dol = Math.max((WYSOKOSC - MARGINES.dol + MARGINES.gora + h * skala) / 2, MARGINES.gora + (h * skala) / WYPELNIENIE);
  return { ksztalt, skala, x0: szerokosc / 2 + ((od + dokad) / 2) * skala, dol };
}

const PRZESUNIECIE: Record<Exclude<Bok, null>, readonly [number, number]> = { lewo: [-1, 0], prawo: [1, 0], gora: [0, -1], dol: [0, 1] };

interface Gest {
  linia: LiniaWymiarowa;
  start: number;
  skala: number;
  wartosc: number;
}

export default function WymiaryPrzekroju({ przekroj, onZmiana, onKoniec }: {
  przekroj: Przekroj; onZmiana: (klucz: KluczWymiaru, wartosc: number, krok: number) => void; onKoniec: () => void;
}) {
  const [ramka, szerokosc] = useSzerokosc(312);
  const [gest, ustawGest] = useState<Gest | null>(null);
  const poprzedni = useRef<Kadr | null>(null);
  const geometria = useMemo(() => geometriaPrzekroju(przekroj), [przekroj]);
  const strona = 'strona' in przekroj ? przekroj.strona + przekroj.polka : '';
  const kadr = dopasujKadr(poprzedni.current, geometria, `${idKsztaltu(przekroj)}${strona}${szerokosc}`, szerokosc, gest !== null);
  useLayoutEffect(() => { poprzedni.current = kadr; });
  const rzut = utworzRzut({ skala: kadr.skala, x0: kadr.x0, dol: kadr.dol });

  const chwyc = (e: PointerEvent<SVGGElement>, linia: LiniaWymiarowa) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    ustawGest({ linia, start: pion(linia) ? e.clientY : e.clientX, skala: rzut.skala, wartosc: wymiar(przekroj, linia.klucz) });
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    if (!gest) return;
    // Dodatnie y idzie na ekranie w górę, a dodatnie z w lewo, więc oba mają przeciwny znak niż piksele.
    const mm = -((pion(gest.linia) ? e.clientY : e.clientX) - gest.start) / gest.skala;
    onZmiana(gest.linia.klucz, gest.wartosc + mm * gest.linia.mnoznik, e.altKey ? 1 : KROK);
  };
  const pusc = () => {
    if (!gest) return;
    ustawGest(null);
    onKoniec();
  };
  return (
    <div ref={ramka} className={css.rysunek}>
      <svg width={szerokosc} height={WYSOKOSC} aria-hidden>
        <path d={obrysWSkali(geometria, rzut)} className={css.beton} />
        {linieWymiarowe(przekroj).map((l) => (
          <g
            key={l.klucz} ref={gestPalca} className={css.wymiar} data-wymiar={l.klucz} data-pion={pion(l) || undefined} data-chwycony={gest?.linia.klucz === l.klucz || undefined}
            onPointerDown={(e) => chwyc(e, l)} onPointerMove={ciagnij} onPointerUp={pusc} onPointerCancel={pusc}
          >
            <Linia l={l} rzut={rzut} wartosc={gest?.linia.klucz === l.klucz ? wymiar(przekroj, l.klucz) : null} />
          </g>
        ))}
      </svg>
    </div>
  );
}

const pion = (l: LiniaWymiarowa): boolean => l.od.z === l.do.z;

function Linia({ l, rzut, wartosc }: { l: LiniaWymiarowa; rzut: Rzut; wartosc: number | null }) {
  const [px, py] = l.bok ? PRZESUNIECIE[l.bok] : [0, 0];
  const [dx, dy] = [px * ODSUNIECIE, py * ODSUNIECIE];
  const a = { x: rzut.z(l.od.z) + dx, y: rzut.y(l.od.y) + dy };
  const b = { x: rzut.z(l.do.z) + dx, y: rzut.y(l.do.y) + dy };
  const pionowa = pion(l);
  const srodek = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  // Podpis linii w betonie stoi za uchwytem, a linii obok betonu po jej zewnętrznej stronie.
  const podpis = !l.bok ? { x: b.x + (b.x >= a.x ? 12 : -12), y: b.y + 4, kotwica: b.x >= a.x ? 'start' : 'end' } as const
    : pionowa ? { x: srodek.x + px * 9, y: srodek.y + 4, kotwica: px < 0 ? 'end' : 'start' } as const
      : { x: srodek.x, y: srodek.y + (py < 0 ? -7 : 16), kotwica: 'middle' } as const;
  return (
    <>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={css.pole} />
      <circle cx={b.x} cy={b.y} r="16" className={css.poleUchwytu} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={css.linia} />
      <path d={pionowa ? `M${a.x - 4} ${a.y}h8` : `M${a.x} ${a.y - 4}v8`} className={css.linia} />
      <circle cx={b.x} cy={b.y} r="4.5" className={css.uchwyt} />
      <text x={podpis.x} y={podpis.y} textAnchor={podpis.kotwica} className={css.symbol}>
        {l.symbol[0]}{l.symbol[1] ? <tspan dy="2.5" className="indeks">{l.symbol[1]}</tspan> : null}
        {wartosc === null ? null : <tspan dy={l.symbol[1] ? -2.5 : 0} className={css.wartosc}> {liczba(wartosc, 'wymiar')}</tspan>}
      </text>
    </>
  );
}
