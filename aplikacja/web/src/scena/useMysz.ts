/** Mysz i dotyk na obrazie: wskazywanie, klikanie i przeciąganie. Obrót i przybliżanie należą do kamery. */
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { Ray, Vector2, Vector3 } from 'three';
import type { Zaznaczenie } from '../stan/widok.ts';
import type { Most, PoleEtykiety } from './most.ts';
import { polozenieElementu } from './przesuwanie.ts';
import { naBelce, trafBelke, trafElement, wzdluzBelki, type Cel, type Wskazanie } from './wskazanie.ts';

export interface Kursor {
  x: number;
  y: number;
}

export interface Obsluga {
  most: Most;
  cel: Cel;
  onWskaz: (w: Wskazanie | null, kursor: Kursor, ciagniety: boolean) => void;
  onKlik: (w: Wskazanie | null) => void;
  /** Dwa kliknięcia obok belki. */
  onDwuklikObok: () => void;
  /** Przeciąganie obciążenia lub podpory. `koniec` zamyka krok cofania. */
  onPrzesun: ((z: Zaznaczenie, x: number, koniec: boolean) => void) | null;
  /** Wskazywanie miejsca na belce zamiast klikania: przycisk albo palec prowadzi obwódkę, a puszczenie zatwierdza. */
  onWybor: ((x: number, koniec: boolean) => void) | null;
}

const PROG_KLIKU = 4;
/** Drugie kliknięcie w tym czasie i w tej odległości to dwuklik, ms i px. */
const DWUKLIK = { czas: 350, odleglosc: 24 } as const;
const SIATKA = 0.05;

/** Promień od kamery przez punkt obrazu i rozmiar piksela w odległości 1 m. */
export function promienPrzez({ kamera }: Most, el: HTMLElement, clientX: number, clientY: number): { promien: Ray; punkt: Vector2; naPiksel: number } | null {
  if (!kamera) return null;
  const r = el.getBoundingClientRect();
  const punkt = new Vector2(clientX - r.left, clientY - r.top);
  const kierunek = new Vector3((punkt.x / r.width) * 2 - 1, 1 - (punkt.y / r.height) * 2, 0.5).unproject(kamera).sub(kamera.position).normalize();
  return {
    promien: new Ray(kamera.position.clone(), kierunek), punkt,
    naPiksel: (2 * Math.tan((kamera.fov * Math.PI) / 360)) / r.height,
  };
}

/** Położenie na belce pod kursorem podczas przeciągania. Patrząc wzdłuż belki, przeliczamy ruch w poziomie na jej długość. */
export function sledzOs(most: Most, el: HTMLElement, y: number, z: number, poczatek: { x: number; clientX: number; clientY: number }, L: number) {
  const pod = (clientX: number, clientY: number) => {
    const p = promienPrzez(most, el, clientX, clientY);
    return p ? wzdluzBelki(p.promien, y, z) : null;
  };
  const start = pod(poczatek.clientX, poczatek.clientY);
  return (clientX: number, clientY: number): number => {
    const teraz = start === null ? null : pod(clientX, clientY);
    const dx = start === null || teraz === null ? ((clientX - poczatek.clientX) / el.clientWidth) * L : teraz - start;
    return Math.min(Math.max(poczatek.x + dx, 0), L);
  };
}

export function useMysz(ref: RefObject<HTMLDivElement | null>, obsluga: Obsluga): void {
  const biezaca = useRef(obsluga);
  useLayoutEffect(() => {
    biezaca.current = obsluga;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let wcisniety: { x: number; y: number; ruszony: boolean } | null = null;
    let wybierany: { x: number; polozenie: (x: number, y: number) => number } | null = null;
    let poprzedniKlik: { x: number; y: number; t: number } | null = null;
    let ciagniety: { z: Zaznaczenie; polozenie: (x: number, y: number) => number; poczatek: number; ostatnie: number } | null = null;

    const traf = (e: PointerEvent): Wskazanie | null => {
      const { most, cel } = biezaca.current;
      const p = promienPrzez(most, el, e.clientX, e.clientY);
      const { kamera } = most;

      if (!p || !kamera) return null;
      const wskaz = (i: number): Wskazanie | null => {
        const q = cel.elementy[i];
        return q ? { rodzaj: 'element', zaznaczenie: q.zaznaczenie, x: q.kx } : null;
      };
      const element = (pelne: boolean, tolerancja: number) =>
        wskaz(trafElement(cel, p.punkt, kamera, el.clientWidth, el.clientHeight, pelne, tolerancja));
      const { x, y } = p.punkt;
      // Podpis ma 22 px wysokości. Palec dostaje drugie tyle, a z dwóch sąsiednich wygrywa ten, do którego jest bliżej.
      const luz = e.pointerType === 'touch' ? 11 : 0;
      const odleglosc = (q: PoleEtykiety) => Math.abs(y - q.gora - q.wysokosc / 2);
      const [etykieta] = most.etykiety
        .filter((q) => x >= q.lewa - luz && x <= q.lewa + q.szerokosc + luz && odleglosc(q) <= q.wysokosc / 2 + luz)
        .sort((a, b) => odleglosc(a) - odleglosc(b));
      // Gdy pytamy o miejsce na belce, nic przed nią nie może przechwycić odpowiedzi.
      const wBelke = () => trafBelke(cel, p.promien, p.naPiksel);
      const odpowiedz = biezaca.current.onWybor ? wBelke() : null;
      if (odpowiedz) return odpowiedz;
      // Cienka strzałka stoi przed belką, a szerokie pole obciążenia ustępuje temu, co widać w środku belki.
      return wskaz(etykieta?.element ?? -1) ?? element(false, e.pointerType === 'touch' ? 22 : 10) ?? wBelke() ?? element(true, 0);
    };
    const kursor = (e: PointerEvent): Kursor => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const pokaz = (w: Wskazanie | null, e: PointerEvent) => {
      const { onPrzesun, onWskaz } = biezaca.current;
      el.dataset.kursor = !w || w.rodzaj === 'beton' ? '' : w.rodzaj === 'element' && onPrzesun ? 'chwyt' : 'wybor';
      onWskaz(w, kursor(e), false);
    };

    /** Drugi palec to gest kamery. Obciążenie, na które trafił pierwszy, wraca na miejsce, a kamera dostaje oba palce. */
    const oddajKamerze = (e: PointerEvent) => {
      const { most, onPrzesun, onWskaz } = biezaca.current;
      if (ciagniety && wcisniety?.ruszony) onPrzesun?.(ciagniety.z, ciagniety.poczatek, true);
      if (ciagniety) onWskaz(null, kursor(e), false);
      ciagniety = null;
      wybierany = null;
      if (most.sterowanie) most.sterowanie.wlaczone = true;
      wcisniety = { x: e.clientX, y: e.clientY, ruszony: true };
    };
    const naWcisniecie = (e: PointerEvent) => {
      if (wcisniety && e.pointerType === 'touch' && !e.isPrimary) {
        oddajKamerze(e);
        return;
      }
      wcisniety = { x: e.clientX, y: e.clientY, ruszony: false };
      const { most, cel, onPrzesun, onWybor } = biezaca.current;
      if (e.button !== 0 || !most.sterowanie) return;
      const w = traf(e);
      if (onWybor && w && w.rodzaj !== 'element') {
        most.sterowanie.wlaczone = false;
        el.setPointerCapture(e.pointerId);
        const { projekt: { belka }, geometria: { yc, szerokoscCalkowita } } = cel.model;
        const start = { x: w.x, clientX: e.clientX, clientY: e.clientY };
        wybierany = { x: w.x, polozenie: sledzOs(most, el, yc / 1000, szerokoscCalkowita.do / 1000, start, belka.dlugosc) };
        onWybor(w.x, false);
        return;
      }
      if (!onPrzesun || w?.rodzaj !== 'element' || most.sterowanie.jedzie()) return;
      const q = cel.elementy.find((k) => k.zaznaczenie === w.zaznaczenie);
      const punkt = q?.punkty[0];
      if (!q || !punkt) return;
      const { projekt } = cel.model;
      const x = polozenieElementu(projekt, w.zaznaczenie) ?? punkt.x;
      const { y, z } = naBelce(cel, q, punkt);
      // Kamera nasłuchuje na tym samym obrazie, więc trzeba ją uprzedzić, zanim dostanie to zdarzenie.
      most.sterowanie.wlaczone = false;
      el.setPointerCapture(e.pointerId);
      el.dataset.kursor = 'ciagniecie';
      ciagniety = {
        z: w.zaznaczenie, poczatek: x, ostatnie: x,
        polozenie: sledzOs(most, el, y, z, { x, clientX: e.clientX, clientY: e.clientY }, projekt.belka.dlugosc),
      };
    };
    const naRuch = (e: PointerEvent) => {
      if (wcisniety && Math.hypot(e.clientX - wcisniety.x, e.clientY - wcisniety.y) > PROG_KLIKU) wcisniety.ruszony = true;
      if (wybierany) {
        wybierany.x = wybierany.polozenie(e.clientX, e.clientY);
        biezaca.current.onWybor?.(wybierany.x, false);
        return;
      }
      if (ciagniety) {
        if (!wcisniety?.ruszony) return;
        const surowe = ciagniety.polozenie(e.clientX, e.clientY);
        ciagniety.ostatnie = e.altKey ? surowe : Math.round(surowe / SIATKA) * SIATKA;
        biezaca.current.onPrzesun?.(ciagniety.z, ciagniety.ostatnie, false);
        biezaca.current.onWskaz({ rodzaj: 'element', zaznaczenie: ciagniety.z, x: ciagniety.ostatnie }, kursor(e), true);
        return;
      }
      if (e.pointerType === 'touch') return;
      if (e.buttons === 0) pokaz(traf(e), e);
      else if (wcisniety?.ruszony) biezaca.current.onWskaz(null, kursor(e), false);
    };
    const naPuszczenie = (e: PointerEvent) => {
      const { most, onKlik, onDwuklikObok, onPrzesun, onWybor } = biezaca.current;
      if (wybierany) {
        if (most.sterowanie) most.sterowanie.wlaczone = true;
        const { x } = wybierany;
        wybierany = null;
        wcisniety = null;
        if (e.type === 'pointerup') onWybor?.(x, true);
        return;
      }
      const klik = wcisniety && !wcisniety.ruszony && e.type === 'pointerup' && e.button === 0;
      if (ciagniety) {
        if (wcisniety?.ruszony) onPrzesun?.(ciagniety.z, ciagniety.ostatnie, true);
        if (most.sterowanie) most.sterowanie.wlaczone = true;
        ciagniety = null;
      }
      wcisniety = null;
      if (e.type !== 'pointerup') return;
      const w = traf(e);
      if (klik) {
        onKlik(w);
        // `dblclick` przychodzi też wtedy, gdy pierwsze kliknięcie trafiło w belkę, a na dotyku nie wszędzie.
        const p = poprzedniKlik;
        const drugi = !w && p !== null && e.timeStamp - p.t < DWUKLIK.czas && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DWUKLIK.odleglosc;
        if (drugi) onDwuklikObok();
        poprzedniKlik = w || drugi ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp };
      }
      if (klik || e.pointerType !== 'touch') pokaz(w, e);
    };
    const naWyjscie = (e: PointerEvent) => {
      if (!ciagniety && e.pointerType !== 'touch') biezaca.current.onWskaz(null, kursor(e), false);
    };

    const przechwyt = { capture: true };
    el.addEventListener('pointerdown', naWcisniecie, przechwyt);
    el.addEventListener('pointermove', naRuch);
    el.addEventListener('pointerup', naPuszczenie);
    el.addEventListener('pointercancel', naPuszczenie);
    el.addEventListener('pointerleave', naWyjscie);
    return () => {
      el.removeEventListener('pointerdown', naWcisniecie, przechwyt);
      el.removeEventListener('pointermove', naRuch);
      el.removeEventListener('pointerup', naPuszczenie);
      el.removeEventListener('pointercancel', naPuszczenie);
      el.removeEventListener('pointerleave', naWyjscie);
    };
  }, [ref]);
}
