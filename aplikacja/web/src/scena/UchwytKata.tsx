/** Uchwyt, którym obraca się zaznaczone obciążenie wokół belki. Kółko jest na ogonie strzałki i jeździ po łuku. */
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { Vector2, Vector3 } from 'three';
import { zapis } from '../format.ts';
import { gest } from '../ui/gest.ts';
import type { Most } from './most.ts';
import type { Obracane } from './obciazenia.ts';
import css from './scena.module.css';
import { naBelce, naEkran, type Cel } from './wskazanie.ts';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

/** Miejsca, do których kąt sam wskakuje: w dół, w bok, w górę i dokładnie pomiędzy. */
const MAGNES = 45;
const ZASIEG_MAGNESU = 4;
const SIATKA = 5;

/** Kąt w dół, w bok i ku górze ma być dokładny, a reszta co 5°. Z Altem co 1°, bez wskakiwania. */
export function przyciagnijKat(kat: number, dokladnie: boolean): number {
  if (dokladnie) return zawin(Math.round(kat));
  const magnes = Math.round(kat / MAGNES) * MAGNES;
  return zawin(Math.abs(kat - magnes) <= ZASIEG_MAGNESU ? magnes : Math.round(kat / SIATKA) * SIATKA);
}
export const zawin = (kat: number): number => {
  const v = ((((kat + 180) % 360) + 360) % 360) - 180;
  return v === -180 ? 180 : v === 0 ? 0 : v;
};
const odleglosc = (a: number, b: number): number => Math.abs(zawin(a - b));

/**
 * Kąt, przy którym uchwyt jest najbliżej wskaźnika na ekranie. Działa z każdej strony, także gdy łuk jest widziany prawie z boku:
 * z dwóch pasujących miejsc wygrywa bliższe obecnemu, więc kółko nie przeskakuje na drugą stronę belki.
 */
export function katPodWskaznikiem(naEkranie: (kat: number) => { x: number; y: number }, cel: { x: number; y: number }, teraz: number): number {
  const koszt = (kat: number) => {
    const p = naEkranie(kat);
    return Math.hypot(p.x - cel.x, p.y - cel.y) + 0.15 * odleglosc(kat, teraz);
  };
  let naj = teraz;
  let min = koszt(teraz);
  for (let k = -180; k < 180; k += 3) {
    const c = koszt(k);
    if (c < min) [naj, min] = [k, c];
  }
  for (let krok = 1; krok >= 0.25; krok /= 2) {
    for (const k of [naj - krok, naj + krok]) {
      const c = koszt(k);
      if (c < min) [naj, min] = [k, c];
    }
  }
  return naj;
}

interface Props {
  most: Most;
  cel: Cel;
  obracane: Obracane;
  kat: number;
  /** Obrót przekroju. Kąt obciążenia liczy się od pionu, a belka jest przechylona. */
  obrot: number;
  nazwa: string;
  onKat: (kat: number) => void;
  /** Dostaje kąt spod ręki. Belka narysowana na ekranie może być jeszcze o klatkę starsza. */
  onKoniec: (kat: number) => void;
  onOdwolaj: () => void;
}

export function UchwytKata({ most, cel, obracane, kat, obrot, nazwa, onKat, onKoniec, onOdwolaj }: Props) {
  const kolko = useRef<HTMLDivElement>(null);
  const luk = useRef<SVGPathElement>(null);
  const kreski = useRef<SVGPathElement>(null);
  const lacznik = useRef<SVGPathElement>(null);
  const ciagniety = useRef<{ wskaznik: number; dx: number; dy: number; kat: number; klatka: number; zdarzenie: { x: number; y: number; alt: boolean } | null } | null>(null);

  const punkt = (k: number, r = obracane.promien): Vector3 => {
    const a = ((k - obrot) * Math.PI) / 180;
    const { srodek } = obracane;
    return naBelce(cel, { kx: srodek.x, zaznaczenie: { rodzaj: 'obciazenie', id: obracane.id } }, new Vector3(srodek.x, srodek.y + r * Math.cos(a), srodek.z - r * Math.sin(a)));
  };
  const naEkranie = (k: number, r?: number): Vector2 => {
    const obraz = wymagane(kolko.current?.offsetParent ?? null, 'obraz belki');

    return naEkran(punkt(k, r), wymagane(most.kamera, 'kamera'), obraz.clientWidth, obraz.clientHeight);
  };
  const biezace = useRef({ naEkranie, kat, onKat, onKoniec, onOdwolaj });
  useLayoutEffect(() => {
    biezace.current = { naEkranie, kat, onKat, onKoniec, onOdwolaj };
  });

  useLayoutEffect(() => {
    const ustaw = () => {
      const el = kolko.current;
      if (!el?.offsetParent || !most.kamera) return;
      const { naEkranie: na, kat: k } = biezace.current;
      const p = na(k);
      el.style.transform = `translate(${zKropka(p.x)}px, ${zKropka(p.y)}px)`;
      el.style.visibility = 'visible';
      // Łuk po tej stronie, po której jest obciążenie: od pionu do poziomu i trochę dalej, żeby było widać, że się nie kończy.
      const strona = k < 0 ? -1 : 1;
      const [od, doo] = [-12, Math.max(102, Math.abs(k) + 12)];
      const kroki = Math.ceil((doo - od) / 4);
      const napisz = (q: Vector2) => `${zKropka(q.x)} ${zKropka(q.y)}`;
      luk.current?.setAttribute('d', `M${Array.from({ length: kroki + 1 }, (_, i) => napisz(na(strona * (od + ((doo - od) * i) / kroki)))).join('L')}`);
      kreski.current?.setAttribute('d', [0, 45, 90].map((m) => `M${napisz(na(strona * m, 0.95 * obracane.promien))}L${napisz(na(strona * m, 1.05 * obracane.promien))}`).join(''));
      lacznik.current?.setAttribute('d', obracane.odSrodka < 0.99 * obracane.promien ? `M${napisz(na(k, obracane.odSrodka))}L${napisz(p)}` : '');
    };
    ustaw();
    most.nakladki.add(ustaw);
    return () => void most.nakladki.delete(ustaw);
  }, [most, obracane]);

  const przetworz = () => {
    const c = ciagniety.current;
    if (!c?.zdarzenie) return;
    const { x, y, alt } = c.zdarzenie;
    c.zdarzenie = null;
    const { naEkranie: na, onKat: zmien } = biezace.current;
    const nowy = przyciagnijKat(katPodWskaznikiem(na, { x: x + c.dx, y: y + c.dy }, c.kat), alt);
    if (nowy === c.kat) return;
    c.kat = nowy;
    zmien(nowy);
  };
  const pusc = (odwolaj: boolean) => {
    const c = ciagniety.current;
    if (!c) return;
    cancelAnimationFrame(c.klatka);
    if (!odwolaj) przetworz();
    ciagniety.current = null;
    if (odwolaj) biezace.current.onOdwolaj();
    else biezace.current.onKoniec(c.kat);
  };
  // Esc w trakcie wraca do kąta sprzed ruchu. Musi zadziałać przed skrótem, który zamyka panel.
  useEffect(() => {
    const naKlawisz = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !ciagniety.current) return;
      e.preventDefault();
      e.stopPropagation();
      pusc(true);
    };
    window.addEventListener('keydown', naKlawisz, true);
    return () => {
      window.removeEventListener('keydown', naKlawisz, true);
      // Obciążenie mogło zniknąć w połowie ruchu. Krok cofania nie może wtedy zostać otwarty.
      if (ciagniety.current) pusc(false);
    };
  }, []);

  const naWcisniecie = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || ciagniety.current || most.sterowanie?.jedzie()) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    e.preventDefault();
    // Kółko zostaje pod palcem tam, gdzie je złapano, a nie przeskakuje na jego środek.
    const p = biezace.current.naEkranie(kat);
    ciagniety.current = { wskaznik: e.pointerId, dx: p.x - e.clientX, dy: p.y - e.clientY, kat, klatka: 0, zdarzenie: null };
  };
  const naRuch = (e: PointerEvent) => {
    const c = ciagniety.current;
    if (c?.wskaznik !== e.pointerId) return;
    const czeka = c.zdarzenie !== null;
    c.zdarzenie = { x: e.clientX, y: e.clientY, alt: e.altKey };
    // Kilka ruchów w jednej klatce to jedno przeliczenie belki.
    if (!czeka) c.klatka = requestAnimationFrame(przetworz);
  };
  const naKlawisz = (e: KeyboardEvent) => {
    const krok = e.altKey ? 1 : e.shiftKey ? MAGNES : SIATKA;
    const nowe: Record<string, number> = { ArrowUp: kat + krok, ArrowRight: kat + krok, ArrowDown: kat - krok, ArrowLeft: kat - krok, Home: 0, End: 90 };
    const v = nowe[e.key];
    if (v === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    onKat(zawin(v));
  };
  return (
    <>
      <svg className={css.luk} aria-hidden><path ref={luk} data-luk="" /><path ref={kreski} /><path ref={lacznik} /></svg>
      <div ref={kolko} className={css.przypiete}>
        <div
          ref={gest} className={css.kolko} role="slider" tabIndex={0} aria-label={`${nazwa}, kąt od pionu`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={kat} aria-valuetext={`${zapis(kat, 0)} stopni`}
          onPointerDown={naWcisniecie} onPointerMove={naRuch} onPointerUp={() => pusc(false)} onPointerCancel={() => pusc(true)} onLostPointerCapture={() => pusc(false)}
          onKeyDown={naKlawisz} onKeyUp={(e) => { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') onKoniec(kat); }}
        />
      </div>
    </>
  );
}
