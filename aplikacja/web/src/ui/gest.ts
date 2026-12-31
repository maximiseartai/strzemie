import './gest-palca.css';

const UCHWYT = '[role="slider"], [data-chwyt]';

type ZGestem = HTMLElement | SVGElement;

type Przewijanie = 'zadne' | 'w-pionie';

function podlacz(el: ZGestem | null, przewijanie: Przewijanie): (() => void) | undefined {
  if (el === null) {
    return undefined;
  }

  let od = { x: 0, y: 0 };

  let trzymaUchwyt = false;

  const stronaPrzewijaSieSama = ({ touches }: TouchEvent): boolean => {
    const [palec, drugi] = touches;

    if (przewijanie === 'zadne' || trzymaUchwyt || palec === undefined) {
      return false;
    }

    return drugi !== undefined || Math.abs(palec.clientY - od.y) >= Math.abs(palec.clientX - od.x);
  };

  const ruszony = (e: Event): void => {
    if (e.cancelable && !(e.target instanceof HTMLInputElement) && !stronaPrzewijaSieSama(e as TouchEvent)) {
      e.preventDefault();
    }
  };

  const idzZaTymCoPodPalcem = (podPalcem: EventTarget): void => {
    const puszczony = new AbortController();

    podPalcem.addEventListener('touchmove', ruszony, { passive: false, signal: puszczony.signal });

    for (const koniec of ['touchend', 'touchcancel']) {
      podPalcem.addEventListener(koniec, () => puszczony.abort(), { signal: puszczony.signal });
    }
  };

  const polozony = (e: Event): void => {
    const [palec] = (e as TouchEvent).touches;

    od = { x: palec?.clientX ?? 0, y: palec?.clientY ?? 0 };
    trzymaUchwyt = e.target instanceof Element && e.target.closest(UCHWYT) !== null;

    if (e.target !== null) {
      idzZaTymCoPodPalcem(e.target);
    }
  };

  el.dataset['gest'] = przewijanie;
  el.addEventListener('touchstart', polozony, { passive: true });
  el.addEventListener('touchmove', ruszony, { passive: false });

  return () => {
    el.removeEventListener('touchstart', polozony);
    el.removeEventListener('touchmove', ruszony);
  };
}

export const gest = (el: ZGestem | null): (() => void) | undefined => podlacz(el, 'zadne');

export const gestWBok = (el: ZGestem | null): (() => void) | undefined => podlacz(el, 'w-pionie');
