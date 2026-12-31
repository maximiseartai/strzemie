import { useEffect, useState, type PointerEvent, type RefObject } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { OsX } from '../os-x.ts';
import { rzutBelki, wRzucie, type Rzut } from '@strzemie/edycja/kierunki';
import { chwyc } from '../gest/w-reku.ts';
import { useProjekt, zmienProjekt } from '../stan/projekt.ts';
import { wskazX, zaznacz } from '../stan/widok.ts';
import { gestWBok } from '../ui/gest.ts';
import {
  magnesy, polozenie, przyciagnij, przyciaganieDla, punktyZaczepienia, ustawPolozenie, ustawWartosc, usunObciazenie, usunZBelki, wartosc, wartoscZRuchu,
  type Cel, type KtoraWartosc, type Magnes,
} from './gest.ts';
import { wymagane } from '@strzemie/silnik/krotki';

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

/** Magnes silniejszy od siatki, m. Na arkuszu prętów siatka ma 5 cm, a miejsca, które coś znaczą, są trzy. */
export interface WlasneMagnesy {
  magnesy: (p: Projekt, cel: Cel) => Magnes[];
  zasiegPx: number;
}

const USUWA = new Set(['Delete', 'Backspace']);

function usunChwycone(cel: Cel): (() => void) | null {
  if (cel.co === 'granica' || cel.co === 'pret') return null;

  return () => {
    zmienProjekt((p) => (cel.co === 'obciazenie' ? usunObciazenie(p, cel.id) : usunZBelki(p, cel)));
    zaznacz(null);
  };
}

export function useGesty(os: Pick<OsX, 'doPx'>, svg: RefObject<SVGSVGElement | null>, rzut: Rzut, wlasne?: WlasneMagnesy) {
  const [ruch, ustawRuch] = useState<Ruch | null>(null);

  useEffect(() => gestWBok(svg.current), [svg]);

  const przesun = (start: Projekt, cel: Cel, { dx, dotyk, alt, krok }: { dx: number; dotyk: boolean; alt: boolean; krok: string }): void => {
    const pxNaMetr = os.doPx(1) - os.doPx(0);
    const x0 = polozenie(start, cel);
    if (x0 === null) return;
    const przyciaganie = przyciaganieDla(pxNaMetr, dotyk, alt);
    if (wlasne && !alt) przyciaganie.zasieg = wlasne.zasiegPx / pxNaMetr;
    const { x, magnes } = przyciagnij(x0 + dx / pxNaMetr, punktyZaczepienia(start, cel), (wlasne?.magnesy ?? magnesy)(start, cel), przyciaganie);
    const nowy = ustawPolozenie(start, cel, x);
    if (polozenie(nowy, cel) !== polozenie(useProjekt.getState().projekt, cel)) zmienProjekt(() => nowy, krok);
    ustawRuch((r) => (r?.rodzaj === 'polozenie' && r.magnes?.opis === magnes?.opis ? r : { rodzaj: 'polozenie', cel, magnes }));
  };

  const zmienWartosc = (start: Projekt, adres: AdresWartosci, { dy, shift, alt, krok }: { dy: number; shift: boolean; alt: boolean; krok: string }): void => {
    const o = rzutBelki(start, rzut).obciazenia.find((v) => v.id === adres.id);
    const cale = start.obciazenia.find((v) => v.id === adres.id);
    if (!o || !cale) return;
    // Na rysunku widać składową, a zmienia się cała siła, w tej samej proporcji.
    const { czesc } = wRzucie(cale, start, rzut);
    const nowy = ustawWartosc(start, adres.id, adres.ktora, wartoscZRuchu(wartosc(o, adres.ktora), dy, shift, alt) / czesc);
    const wartoscW = ({ obciazenia }: Projekt): number | undefined => obciazenia.filter((v) => v.id === adres.id).map((v) => wartosc(v, adres.ktora))[0];
    if (wartoscW(nowy) !== wartoscW(useProjekt.getState().projekt)) zmienProjekt(() => nowy, krok);
    ustawRuch((r) => (r?.rodzaj === 'wartosc' ? r : { rodzaj: 'wartosc', adres }));
  };

  const wez = (e: PointerEvent, { cel, wartosc: adres, klik }: Chwyt): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const { clientX: x0, clientY: y0 } = e;

    chwyc(e.nativeEvent, wymagane(svg.current, 'element strony'), 'schemat', (krok) => {
      const start = useProjekt.getState().projekt;
      const usun = cel && usunChwycone(cel);
      let tryb: Ruch['rodzaj'] | null = null;

      return {
        rusz: (r) => {
          const [dx, dy] = [r.clientX - x0, r.clientY - y0];
          if (tryb === null) wskazX(null);
          tryb ??= cel && (!adres || Math.abs(dx) > Math.abs(dy)) ? 'polozenie' : 'wartosc';

          if (tryb === 'polozenie' && cel) przesun(start, cel, { dx, dotyk: r.pointerType === 'touch', alt: r.altKey, krok });
          else if (adres) zmienWartosc(start, adres, { dy, shift: r.shiftKey, alt: r.altKey, krok });
        },
        pusc: (_, ruszyl) => {
          ustawRuch(null);

          if (!ruszyl) klik?.();
        },
        odwolaj: () => ustawRuch(null),
        klawisz: (key) => (usun && USUWA.has(key) ? { co: 'zamiast', zrob: usun } : 'puszcza'),
      };
    });
  };

  return { ruch, chwyc: wez };
}
