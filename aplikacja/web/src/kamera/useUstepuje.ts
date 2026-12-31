import { useLayoutEffect, useState, type RefObject } from 'react';
import { poleNachodzi, type PoleTekstu } from '../ui/etykiety.ts';
import { zegarSpoczynku } from './spoczynek.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NAPISY = 'svg:not([data-siatka], [data-osie]) text:not([data-nazwa], [data-dymek] *)';

const NAD_I_POD_CYFRA = 0.2;

const poleElementu = (el: Element): PoleTekstu => {
  const { left, right, top, bottom } = el.getBoundingClientRect();

  return { x0: left, x1: right, y0: top, y1: bottom };
};

const poleCyfr = (napis: Element): PoleTekstu => {
  const pole = poleElementu(napis);
  const luz = NAD_I_POD_CYFRA * (pole.y1 - pole.y0);

  return { ...pole, y0: pole.y0 + luz, y1: pole.y1 - luz };
};

function cosPod(miejsce: Element, rysunek: Element): boolean {
  const znacznik = [...miejsce.children, ...miejsce.querySelectorAll('button')].map(poleElementu);

  return [...rysunek.querySelectorAll(NAPISY)].some((napis) => {
    const pole = poleCyfr(napis);

    return pole.x1 > pole.x0 && znacznik.some((czesc) => poleNachodzi(pole, czesc));
  });
}

export function useUstepuje(znacznik: RefObject<HTMLElement | null>): boolean {
  const [ustepuje, ustaw] = useState(false);

  useLayoutEffect(() => {
    const el = wymagane(znacznik.current, 'znacznik');
    const rysunek = wymagane(el.parentElement, 'rysunek pod znacznikiem');
    const rysunekStoi = zegarSpoczynku();
    const zmiany = new MutationObserver(rysunekStoi.ruszyl);
    rysunekStoi.gdyStanie(() => ustaw(cosPod(el, rysunek)));
    zmiany.observe(rysunek, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['x', 'y', 'data-kamera'] });
    rysunekStoi.ruszyl();

    return () => {
      zmiany.disconnect();
      rysunekStoi.zwolnij();
    };
  }, [znacznik]);

  return ustepuje;
}
