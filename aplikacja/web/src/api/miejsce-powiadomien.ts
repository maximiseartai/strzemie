import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ilePrzykrywa, wolneMiejsce, type Miejsce, type Ramka, type Rozmiar } from './wolne-miejsce.ts';

const CO_SIE_NACISKA = 'a[href], button, input, select, textarea, summary, [role="slider"], [role="tab"], [role="option"], [role="menuitem"], [role="radio"], [role="switch"], [role="checkbox"]';

const CO_ILE_SPRAWDZA_MS = 250;

const POD_WSKAZNIKIEM = 12;

const wskaznik = { x: -POD_WSKAZNIKIEM, y: -POD_WSKAZNIKIEM };

const zapamietajWskaznik = ({ clientX, clientY }: PointerEvent): void => void Object.assign(wskaznik, { x: clientX, y: clientY });

function widacGo(element: Element, { left, top, right, bottom }: Ramka, obszar: Element): boolean {
  const pierwszy = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2).find((pod) => !obszar.contains(pod));

  return pierwszy !== undefined && (element.contains(pierwszy) || pierwszy.contains(element));
}

function zajete(obszar: Element): Ramka[] {
  const { x, y } = wskaznik;

  const naciskane = [...document.querySelectorAll(CO_SIE_NACISKA)].flatMap((element) => {
    if (obszar.contains(element)) return [];
    const ramka = element.getBoundingClientRect();

    return ramka.width > 0 && widacGo(element, ramka, obszar) ? [ramka] : [];
  });

  return [...naciskane, { left: x - POD_WSKAZNIKIEM, right: x + POD_WSKAZNIKIEM, top: y - POD_WSKAZNIKIEM, bottom: y + POD_WSKAZNIKIEM }];
}

function rozmiarStosu(obszar: Element): Rozmiar {
  const stos = [...obszar.querySelectorAll<HTMLElement>('[data-powiadomienie]:not([data-ending-style], [data-limited])')];
  const odstep = 8 * Math.max(stos.length - 1, 0);

  return { szer: Math.max(0, ...stos.map((e) => e.offsetWidth)), wys: stos.reduce((suma, e) => suma + e.offsetHeight, odstep) };
}

export function useWolneMiejsce(powiadomienia: readonly unknown[], obszar: RefObject<HTMLElement | null>): Miejsce | null {
  const obecne = useRef<Miejsce | null>(null);
  const [miejsce, ustaw] = useState<Miejsce | null>(null);

  useEffect(() => {
    globalThis.addEventListener('pointermove', zapamietajWskaznik, { passive: true, capture: true });
    globalThis.addEventListener('pointerdown', zapamietajWskaznik, { passive: true, capture: true });

    return () => {
      globalThis.removeEventListener('pointermove', zapamietajWskaznik, { capture: true });
      globalThis.removeEventListener('pointerdown', zapamietajWskaznik, { capture: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (powiadomienia.length === 0) {
      obecne.current = null;

      return;
    }

    const przestaw = (): void => {
      const el = obszar.current;

      if (!el || (obecne.current && el.matches(':hover, :focus-within'))) return;
      const [rozmiar, okno, przeszkody] = [rozmiarStosu(el), { szer: innerWidth, wys: innerHeight }, zajete(el)];

      if (obecne.current && ilePrzykrywa(obecne.current, rozmiar, okno, przeszkody) === 0) return;
      obecne.current = wolneMiejsce(rozmiar, okno, przeszkody);
      ustaw(obecne.current);
    };

    przestaw();
    const zegar = setInterval(przestaw, CO_ILE_SPRAWDZA_MS);

    return () => clearInterval(zegar);
  }, [powiadomienia, obszar]);

  return miejsce;
}
