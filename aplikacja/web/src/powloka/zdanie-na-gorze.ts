import { useEffect, useState, type RefObject } from 'react';

import { krotko } from './werdykt.ts';

export interface ZdanieNaGorze {
  readonly tekst: string;
  readonly zle: boolean;
}

function odczytaj(pasek: HTMLElement): ZdanieNaGorze | null {
  if (pasek.scrollTop === 0) return null;
  const zdanie = pasek.querySelector('h1');

  if (!zdanie) return null;
  const { top, height } = zdanie.getBoundingClientRect();

  return top + height / 2 > pasek.getBoundingClientRect().top ? null : { tekst: krotko(zdanie.textContent), zle: zdanie.hasAttribute('data-zle') };
}

export function useZdaniePozaWidokiem(pasek: RefObject<HTMLElement | null>): ZdanieNaGorze | null {
  const [zdanie, ustaw] = useState<ZdanieNaGorze | null>(null);

  useEffect(() => {
    const el = pasek.current;

    if (!el) return undefined;

    const sprawdz = () => {
      const teraz = odczytaj(el);
      ustaw((byla) => (byla?.tekst === teraz?.tekst && byla?.zle === teraz?.zle ? byla : teraz));
    };

    const zmiany = new MutationObserver(sprawdz);
    zmiany.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-zle'] });
    el.addEventListener('scroll', sprawdz, { passive: true });

    return () => {
      zmiany.disconnect();
      el.removeEventListener('scroll', sprawdz);
    };
  }, [pasek]);

  return zdanie;
}
