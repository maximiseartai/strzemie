import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { Ray, Vector2, Vector3 } from 'three';
import type { Zaznaczenie } from '../stan/widok.ts';
import { obrazWReku } from '../gest/obraz.ts';
import { sluchajNajechania } from '../gest/najechanie.ts';
import { chwyc, type Rzecz } from '../gest/w-reku.ts';
import { W_REKU_BELKA, type KoniecRuchu, type Most, type PoleEtykiety, type Sterowanie } from './most.ts';
import { polozenieElementu } from './przesuwanie.ts';
import { naBelce, trafBelke, trafElement, wzdluzBelki, type Cel, type Wskazanie } from './wskazanie.ts';

type RekaObrazu = Sterowanie['reka'];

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
  onPrzesun: ((z: Zaznaczenie, x: number, koniec: KoniecRuchu) => void) | null;
  /** Wskazywanie miejsca na belce zamiast klikania: przycisk albo palec prowadzi obwódkę, a puszczenie zatwierdza. */
  onWybor: ((x: number, koniec: boolean) => void) | null;
}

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
    let poprzedniKlik: { x: number; y: number; t: number } | null = null;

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

    const klik = (e: PointerEvent): void => {
      const { onKlik, onDwuklikObok } = biezaca.current;
      const w = traf(e);
      onKlik(w);
      // `dblclick` przychodzi też wtedy, gdy pierwsze kliknięcie trafiło w belkę, a na dotyku nie wszędzie.
      const p = poprzedniKlik;
      const drugi = !w && p !== null && e.timeStamp - p.t < DWUKLIK.czas && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DWUKLIK.odleglosc;

      if (drugi) onDwuklikObok();
      poprzedniKlik = w || drugi ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp };
      pokaz(w, e);
    };

    const wybierane = (e: PointerEvent, w: Exclude<Wskazanie, { rodzaj: 'element' }>): Rzecz => {
      const { most, cel, onWybor } = biezaca.current;
      const { projekt: { belka }, geometria: { yc, szerokoscCalkowita } } = cel.model;
      const polozenie = sledzOs(most, el, yc / 1000, szerokoscCalkowita.do / 1000, { x: w.x, clientX: e.clientX, clientY: e.clientY }, belka.dlugosc);
      let { x } = w;
      onWybor?.(x, false);

      return {
        rusz: (r) => {
          x = polozenie(r.clientX, r.clientY);
          biezaca.current.onWybor?.(x, false);
        },
        pusc: () => biezaca.current.onWybor?.(x, true),
        odwolaj: () => biezaca.current.onWybor?.(w.x, false),
      };
    };

    const ciagniete = (e: PointerEvent, z: Zaznaczenie): Rzecz | null => {
      const { most, cel } = biezaca.current;
      const q = cel.elementy.find((k) => k.zaznaczenie === z);
      const punkt = q?.punkty[0];
      if (!q || !punkt) return null;
      const { projekt } = cel.model;
      const poczatek = polozenieElementu(projekt, z) ?? punkt.x;
      const { y, z: glebokosc } = naBelce(cel, q, punkt);
      const polozenie = sledzOs(most, el, y, glebokosc, { x: poczatek, clientX: e.clientX, clientY: e.clientY }, projekt.belka.dlugosc);
      let x = poczatek;
      el.dataset.kursor = 'ciagniecie';

      return {
        rusz: (r) => {
          const surowe = polozenie(r.clientX, r.clientY);
          x = r.altKey ? surowe : Math.round(surowe / SIATKA) * SIATKA;
          biezaca.current.onPrzesun?.(z, x, 'nie');
          biezaca.current.onWskaz({ rodzaj: 'element', zaznaczenie: z, x }, kursor(r), true);
        },
        pusc: (r, ruszyl) => {
          if (!ruszyl) return klik(r);
          biezaca.current.onPrzesun?.(z, x, 'tak');
          pokaz(traf(r), r);
        },
        odwolaj: () => {
          biezaca.current.onPrzesun?.(z, poczatek, 'odwolaj');
          biezaca.current.onWskaz(null, kursor(e), false);
        },
      };
    };

    const cosPodRamieniem = (e: PointerEvent, jedzie: boolean): Rzecz | null => {
      const { onPrzesun, onWybor } = biezaca.current;
      if (e.button !== 0) return null;
      const w = traf(e);

      if (onWybor && w && w.rodzaj !== 'element') return wybierane(e, w);

      return onPrzesun && w?.rodzaj === 'element' && !jedzie ? ciagniete(e, w.zaznaczenie) : null;
    };

    const zKamera = (reka: RekaObrazu, rzecz: Rzecz): Rzecz => ({
      ...rzecz,
      pusc: (e, ruszyl) => {
        reka.pusc(e);
        rzecz.pusc(e, ruszyl);
      },
      odwolaj: () => {
        if (!reka.oburacz) reka.odloz();
        rzecz.odwolaj();
      },
    });

    const naWcisniecie = (e: PointerEvent) => {
      const { sterowanie } = biezaca.current.most;
      if (!sterowanie?.reka.przyjmie(e)) return;
      const { reka } = sterowanie;
      const rzecz = reka.maPalec ? null : cosPodRamieniem(e, sterowanie.jedzie());
      const lewyAlboPalec = e.pointerType === 'touch' || e.button === 0;
      reka.poloz(e, rzecz ? 'rzecz' : lewyAlboPalec ? 'obrot' : 'przesuniecie');

      chwyc(e, el, rzecz ? W_REKU_BELKA : 'obraz', () => (rzecz ? zKamera(reka, rzecz) : obrazWReku(reka, {
        klik: (r) => { if (r.button === 0) klik(r); },
        wRuchu: (tak) => { if (tak) biezaca.current.onWskaz(null, kursor(e), false); },
      })));
    };

    const przestan = sluchajNajechania(el, (e) => pokaz(traf(e), e), (e) => biezaca.current.onWskaz(null, kursor(e), false));
    el.addEventListener('pointerdown', naWcisniecie, { capture: true });

    return () => {
      el.removeEventListener('pointerdown', naWcisniecie, { capture: true });
      przestan();
    };
  }, [ref]);
}
