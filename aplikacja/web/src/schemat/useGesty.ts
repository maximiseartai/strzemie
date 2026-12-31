/** Przeciąganie na schemacie. Wskaźnik przechwytuje cały rysunek, więc gest trwa także po wyjściu poza niego. */
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { OsX } from '../os-x.ts';
import { rzutBelki, wRzucie, type Rzut } from '@strzemie/edycja/kierunki';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { wskazX } from '../stan/widok.ts';
import { PROG_RUCHU } from '../ui/kursor.tsx';
import {
  magnesy, polozenie, przyciagnij, przyciaganieDla, punktyZaczepienia, ustawPolozenie, ustawWartosc, wartosc, wartoscZRuchu,
  type Cel, type KtoraWartosc, type Magnes,
} from './gest.ts';

export interface AdresWartosci {
  id: string;
  ktora: KtoraWartosc;
}

/** Co można zrobić z chwyconym miejscem. Etykieta ma oba kierunki: w poziomie przesuwa, w pionie zmienia wartość. */
export interface Chwyt {
  cel: Cel | null;
  wartosc: AdresWartosci | null;
  klik?: () => void;
}

export type Ruch =
  | { rodzaj: 'polozenie'; cel: Cel; magnes: Magnes | null }
  | { rodzaj: 'wartosc'; adres: AdresWartosci };

interface Trwajacy {
  wskaznik: number;
  chwyt: Chwyt;
  x0: number;
  y0: number;
  prog: number;
  tryb: Ruch['rodzaj'] | null;
  migawka: Migawka;
  zdarzenie: { x: number; y: number; shift: boolean; alt: boolean; dotyk: boolean } | null;
  klatka: number;
}

export type Migawka = ReturnType<typeof migawka>;

/** Stan, do którego wraca Esc, razem z historią cofania i ponawiania. */
export const migawka = () => {
  const { projekt, przeszlosc, przyszlosc } = useProjekt.getState();
  return { projekt, przeszlosc, przyszlosc, gest: null };
};

/** Magnes silniejszy od siatki, m. Na arkuszu prętów siatka ma 5 cm, a miejsca, które coś znaczą, są trzy. */
export interface WlasneMagnesy {
  magnesy: (p: Projekt, cel: Cel) => Magnes[];
  zasiegPx: number;
}

export function useGesty(os: Pick<OsX, 'doPx'>, svg: RefObject<SVGSVGElement | null>, rzut: Rzut, wlasne?: WlasneMagnesy) {
  const [ruch, ustawRuch] = useState<Ruch | null>(null);
  const trwajacy = useRef<Trwajacy | null>(null);

  const przetworz = (t: Trwajacy) => {
    const z = t.zdarzenie;
    if (!z) return;
    t.zdarzenie = null;
    const [dx, dy] = [z.x - t.x0, z.y - t.y0];
    const { cel, wartosc: adres } = t.chwyt;
    if (!t.tryb) {
      if (Math.hypot(dx, dy) < t.prog) return;
      t.tryb = cel && (!adres || Math.abs(dx) > Math.abs(dy)) ? 'polozenie' : 'wartosc';
      wskazX(null);
    }
    const start = t.migawka.projekt;
    if (t.tryb === 'polozenie' && cel) {
      const pxNaMetr = os.doPx(1) - os.doPx(0);
      const x0 = polozenie(start, cel);
      if (x0 === null) return;
      const przyciaganie = przyciaganieDla(pxNaMetr, z.dotyk, z.alt);
      if (wlasne && !z.alt) przyciaganie.zasieg = wlasne.zasiegPx / pxNaMetr;
      const { x, magnes } = przyciagnij(x0 + dx / pxNaMetr, punktyZaczepienia(start, cel), (wlasne?.magnesy ?? magnesy)(start, cel), przyciaganie);
      const nowy = ustawPolozenie(start, cel, x);
      if (polozenie(nowy, cel) !== polozenie(useProjekt.getState().projekt, cel)) zmienProjekt(() => nowy, 'przeciaganie');
      ustawRuch((r) => (r?.rodzaj === 'polozenie' && r.magnes?.opis === magnes?.opis ? r : { rodzaj: 'polozenie', cel, magnes }));
    } else if (adres) {
      const o = rzutBelki(start, rzut).obciazenia.find((v) => v.id === adres.id);
      const cale = start.obciazenia.find((v) => v.id === adres.id);
      if (!o || !cale) return;
      // Na rysunku widać składową, a zmienia się cała siła, w tej samej proporcji.
      const { czesc } = wRzucie(cale, start, rzut);
      zmienProjekt((p) => {
        const nowy = ustawWartosc(start, adres.id, adres.ktora, wartoscZRuchu(wartosc(o, adres.ktora), dy, z.shift, z.alt) / czesc);
        const teraz = p.obciazenia.find((v) => v.id === adres.id);
        const potem = nowy.obciazenia.find((v) => v.id === adres.id);
        return teraz && potem && wartosc(teraz, adres.ktora) === wartosc(potem, adres.ktora) ? p : nowy;
      }, 'przeciaganie');
      ustawRuch((r) => (r?.rodzaj === 'wartosc' ? r : { rodzaj: 'wartosc', adres }));
    }
  };

  const zakoncz = (przywroc: boolean) => {
    const t = trwajacy.current;
    if (!t) return;
    trwajacy.current = null;
    cancelAnimationFrame(t.klatka);
    if (svg.current?.hasPointerCapture(t.wskaznik)) svg.current.releasePointerCapture(t.wskaznik);
    ustawRuch(null);
    // Powrót dokładnie w miejsce startu nie zostawia pustego kroku cofania.
    if (przywroc || useProjekt.getState().projekt === t.migawka.projekt) useProjekt.setState(t.migawka);
    else zakonczGest();
  };

  useEffect(() => {
    const klawisz = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !trwajacy.current?.tryb) return;
      e.preventDefault();
      e.stopPropagation();
      zakoncz(true);
    };
    window.addEventListener('keydown', klawisz, true);
    return () => window.removeEventListener('keydown', klawisz, true);
  });
  // Chromium nie stosuje `touch-action` wewnątrz SVG, więc pionowy ruch palca przewijałby stronę, zamiast zmieniać wartość.
  useEffect(() => {
    const el = svg.current;
    const ruszony = (e: TouchEvent) => { if (trwajacy.current) e.preventDefault(); };
    el?.addEventListener('touchmove', ruszony, { passive: false });
    return () => el?.removeEventListener('touchmove', ruszony);
  }, [svg]);
  // Zmiana widoku w połowie gestu nie może zostawić otwartego kroku cofania.
  useEffect(() => () => zakoncz(false), []);

  const chwyc = (e: PointerEvent, chwyt: Chwyt) => {
    if (e.button !== 0 || trwajacy.current) return;
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    trwajacy.current = {
      wskaznik: e.pointerId, chwyt, x0: e.clientX, y0: e.clientY, prog: e.pointerType === 'touch' ? 6 : PROG_RUCHU,
      tryb: null, migawka: migawka(), zdarzenie: null, klatka: 0,
    };
  };

  return {
    ruch,
    chwyc,
    trwa: () => trwajacy.current !== null,
    naSvg: {
      onPointerMove(e: PointerEvent) {
        const t = trwajacy.current;
        if (t?.wskaznik !== e.pointerId) return;
        const czeka = t.zdarzenie !== null;
        t.zdarzenie = { x: e.clientX, y: e.clientY, shift: e.shiftKey, alt: e.altKey, dotyk: e.pointerType === 'touch' };
        // Kilka ruchów w jednej klatce to jedno przeliczenie belki.
        if (!czeka) t.klatka = requestAnimationFrame(() => przetworz(t));
      },
      onPointerUp(e: PointerEvent) {
        const t = trwajacy.current;
        if (t?.wskaznik !== e.pointerId) return;
        przetworz(t);
        const klik = t.tryb ? undefined : t.chwyt.klik;
        zakoncz(false);
        klik?.();
      },
      onPointerCancel(e: PointerEvent) {
        if (trwajacy.current?.wskaznik === e.pointerId) zakoncz(true);
      },
    },
  };
}
