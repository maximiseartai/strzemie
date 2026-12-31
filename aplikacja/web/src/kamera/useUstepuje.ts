import { useLayoutEffect, useState, type RefObject } from 'react';
import { poleNachodzi, type PoleTekstu } from '../ui/etykiety.ts';

const OBRAZ_STOI_MS = 100;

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
    const el = znacznik.current!;
    const rysunek = el.parentElement!;
    let czeka: ReturnType<typeof setTimeout> | undefined;

    const poRuchu = () => {
      clearTimeout(czeka);
      czeka = setTimeout(() => ustaw(cosPod(el, rysunek)), OBRAZ_STOI_MS);
    };

    const zmiany = new MutationObserver(poRuchu);
    zmiany.observe(rysunek, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['x', 'y', 'data-kamera'] });
    poRuchu();

    return () => {
      zmiany.disconnect();
      clearTimeout(czeka);
    };
  }, [znacznik]);

  return ustepuje;
}
