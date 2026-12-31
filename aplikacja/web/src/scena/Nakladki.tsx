/** Elementy HTML przypięte do punktów sceny: uchwyt przekroju i dymek. */
import { type KeyboardEvent, type PointerEvent as ZdarzenieWskaznika, type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { Vector3 } from 'three';
import { zJednostka } from '../format.ts';
import { NAKLADKA } from '../ui/index.tsx';
import { gest } from '../ui/gest.ts';
import type { Most } from './most.ts';
import type { Opis } from './opis.ts';
import css from './scena.module.css';
import { sledzOs, type Kursor } from './useMysz.ts';
import { naEkran, odksztalc, type Cel } from './wskazanie.ts';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

/** Przesuwa element nad punkt sceny w tej samej klatce, w której rysuje się obraz. */
function usePrzypiecie(most: Most, punkt: () => Vector3): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const biezacy = useRef(punkt);
  useLayoutEffect(() => {
    biezacy.current = punkt;
  });
  useLayoutEffect(() => {
    const przesun = () => {
      const el = ref.current;
      const obraz = el?.offsetParent;
      if (!el || !obraz || !most.kamera) return;
      const p = naEkran(biezacy.current(), most.kamera, obraz.clientWidth, obraz.clientHeight);
      el.style.transform = `translate(${zKropka(p.x)}px, ${zKropka(p.y)}px)`;
      el.style.visibility = 'visible';
    };
    most.nakladki.add(przesun);
    return () => void most.nakladki.delete(przesun);
  }, [most]);
  return ref;
}

interface PropsUchwytu {
  most: Most;
  cel: Cel;
  x: number;
  onX: (x: number) => void;
  /** Miejsce zatwierdza puszczenie uchwytu albo Enter. Bez tego propsa liczy się każdy ruch. */
  onWybor?: ((x: number) => void) | undefined;
  nazwa: string;
  /** Krok strzałki, m. */
  krok: number;
}

/** Uchwyt wisi pod tym narożem ramki, które jest najniżej na ekranie, więc nie zasłania belki także w widoku z góry. */
export function miejsceUchwytu(most: Most, cel: Cel, x: number): Vector3 {
  const h = cel.model.geometria.h / 1000;
  const b = Math.max(...cel.model.geometria.pasma.map((p) => p.b)) / 2000;
  const naroza = [-0.08 * h, 1.08 * h].flatMap((y) => [-1, 1].map((s) => odksztalc(cel, new Vector3(x, y, s * (b + 0.08 * h)))));
  const { kamera } = most;
  if (!kamera) return wymagane(naroza[0], 'naroże');
  const wysokosc = (p: Vector3) => p.clone().project(kamera).y;
  return naroza.reduce((a, q) => (wysokosc(q) < wysokosc(a) ? q : a));
}

/** Uchwyt płaszczyzny w poprzek belki. Przeciągnięcie przesuwa ją, a samo kliknięcie wybiera miejsce, w którym stoi. */
export function UchwytPrzekroju({ most, cel, x, onX, onWybor, nazwa, krok: krokStrzalki }: PropsUchwytu) {
  const L = cel.model.projekt.belka.dlugosc;
  const b = Math.max(...cel.model.geometria.pasma.map((p) => p.b)) / 2000;
  const ref = usePrzypiecie(most, () => miejsceUchwytu(most, cel, x));
  const ruch = useRef<((x: number, y: number) => number) | null>(null);
  const ustaw = (v: number) => onX(Math.min(Math.max(Math.round(v * 100) / 100, 0), L));

  const naWcisniecie = (e: ZdarzenieWskaznika<HTMLDivElement>) => {
    const obraz = ref.current?.offsetParent;
    if (e.button !== 0 || !(obraz instanceof HTMLElement) || most.sterowanie?.jedzie()) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ruch.current = sledzOs(most, obraz, 0, b, { x, clientX: e.clientX, clientY: e.clientY }, L);
    // Samo kliknięcie też otwiera przekrój w tym miejscu.
    onX(x);
  };
  const naKlawisz = (e: KeyboardEvent) => {
    if (e.key === 'Enter') (onWybor ?? onX)(x);
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : krokStrzalki;
    const nowe: Record<string, number> = {
      ArrowLeft: x - krok, ArrowDown: x - krok, ArrowRight: x + krok, ArrowUp: x + krok, Home: 0, End: L,
    };
    const v = nowe[e.key];
    if (v === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    ustaw(v);
  };
  return (
    <div ref={ref} className={css.przypiete}>
      <div
        ref={gest} className={css.uchwyt} role="slider" tabIndex={0} aria-label={nazwa}
        aria-valuemin={0} aria-valuemax={L} aria-valuenow={x} aria-valuetext={zJednostka(x, 'polozenie')}
        onPointerDown={naWcisniecie}
        onPointerMove={(e) => ruch.current && ustaw(ruch.current(e.clientX, e.clientY))}
        onPointerUp={() => {
          if (ruch.current) onWybor?.(x);
          ruch.current = null;
        }}
        onPointerCancel={() => { ruch.current = null; }}
        onKeyDown={naKlawisz}
      >
        <MoveHorizontal size={16} aria-hidden />
        {onWybor ? null : <span className={css.coOtwiera}>Przekrój</span>}
        <span className="liczby">{zJednostka(x, 'polozenie')}</span>
      </div>
    </div>
  );
}

const ODSTEP = 18;

/** Dymek stoi obok kursora, nad wskazanym elementem, a przy krawędzi przechodzi na drugą stronę. */
export function DymekSceny({ opis, kursor }: { opis: Opis; kursor: Kursor }): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const obraz = el?.offsetParent;
    if (!el || !obraz) return;
    const x = kursor.x + ODSTEP + el.offsetWidth > obraz.clientWidth ? kursor.x - ODSTEP - el.offsetWidth : kursor.x + ODSTEP;
    const y = kursor.y - ODSTEP - el.offsetHeight < 0 ? kursor.y + ODSTEP : kursor.y - ODSTEP - el.offsetHeight;
    el.style.transform = `translate(${Math.max(x, 4)}px, ${Math.min(y, obraz.clientHeight - el.offsetHeight - 4)}px)`;
  });
  return (
    <div ref={ref} className={`${NAKLADKA.dymek} ${css.dymekSceny}`} role="status">
      <strong>{opis.tytul}</strong>
      <p>{opis.zdanie}</p>
    </div>
  );
}
