import type { Page } from '@playwright/test';

export interface CoWidac {
  readonly bledy: string[];
  readonly odpowiedz: boolean;
  readonly grupyPozaOknem: string[];
  readonly rysunek: number;
  readonly tabeleWBok: string[];
}

function zmierz(): CoWidac {
  interface Pole { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

  const LUZ_PX = 2;
  const PISANE = 'h1, h2, h3, p, span, b, td, th, dt, dd, label, figcaption, text';
  const NACISKANE = 'button, a[href], input, [role=combobox], [role=tab], [role=menuitem], [role=slider]';
  const TRAFIANE = 'button, a[href], [role=combobox], [role=tab], [role=menuitem]';
  const okno: Pole = { x0: 0, y0: 0, x1: innerWidth, y1: innerHeight };

  const miara = {
    pole(e: Element): Pole {
      const r = e.getBoundingClientRect();

      return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
    },
    widac: (e: Element): boolean => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.tylko-czytnik, .katex, [inert]') && getComputedStyle(e).clipPath !== 'inset(50%)',
    nazwa: (e: Element): string => `„${(e.getAttribute('aria-label') ?? e.textContent).trim().replaceAll(/\s+/g, ' ').slice(0, 40)}”`,
    wystaje: (p: Pole, w: Pole, os: 'X' | 'Y'): boolean => (os === 'X' ? p.x0 < w.x0 - LUZ_PX || p.x1 > w.x1 + LUZ_PX : p.y0 < w.y0 - LUZ_PX || p.y1 > w.y1 + LUZ_PX),
    maTekst: (e: Element): boolean => [...e.childNodes].some((w) => w.nodeType === Node.TEXT_NODE && (w.textContent ?? '').trim() !== ''),
  };

  function nieDaSieDojechac(e: Element, os: 'X' | 'Y'): boolean {
    let p = miara.pole(e);

    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      const styl = getComputedStyle(a);
      const przycina = styl[`overflow${os}`];

      if (styl.display === 'contents' || przycina === 'visible') continue;
      const w = miara.pole(a);

      if (!miara.wystaje(p, w, os)) continue;

      if (przycina !== 'auto' && przycina !== 'scroll') return true;

      if (os === 'X' ? p.x0 < w.x0 - a.scrollLeft - LUZ_PX : p.y0 < w.y0 - a.scrollTop - LUZ_PX) return true;
      p = w;
    }

    return miara.wystaje(p, okno, os);
  }

  function urwany(e: Element): boolean {
    const { overflowX, textOverflow } = getComputedStyle(e);

    return overflowX === 'hidden' && textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + LUZ_PX;
  }

  const wielkosc = (e: Element): boolean => {
    const p = miara.pole(e);

    return p.x1 - p.x0 > 1 && p.y1 - p.y0 > 1;
  };

  const naStronie = (wzor: string): Element[] => [...document.querySelectorAll(wzor)].filter((e) => miara.widac(e) && wielkosc(e));
  const pozaZasiegiem = [...naStronie(NACISKANE), ...naStronie(PISANE).filter(miara.maTekst)].filter((e) => urwany(e) || nieDaSieDojechac(e, 'X') || nieDaSieDojechac(e, 'Y'));

  const zasloniete = naStronie(TRAFIANE).filter((e) => {
    const p = miara.pole(e);
    const naWierzchu = document.elementFromPoint((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2);
    const wPrzewinieciu = [...document.querySelectorAll('main *')].filter((a) => a !== e && a.contains(e) && getComputedStyle(a).overflowY !== 'visible').some((a) => miara.wystaje(p, miara.pole(a), 'Y'));

    return naWierzchu !== null && !wPrzewinieciu && !e.contains(naWierzchu) && !naWierzchu.contains(e);
  });

  const zlamanaObokNazwy = naStronie('[data-streszczenie]').filter((e) => {
    const nazwa = e.previousElementSibling;

    return nazwa !== null && miara.pole(e).y0 < miara.pole(nazwa).y1 - LUZ_PX && e.getBoundingClientRect().height > 1.5 * Number.parseFloat(getComputedStyle(e).lineHeight);
  });

  const calyWOknie = (e: Element | null): boolean => e !== null && miara.widac(e) && !miara.wystaje(miara.pole(e), okno, 'Y');
  const srodek = document.querySelector('[data-rysunek], [aria-label="Belka w trzech wymiarach"]') ?? document.querySelector('[data-slup]')?.closest('[data-dokument]') ?? null;
  const lewy = document.querySelector('#lewy-pasek');
  const s = srodek ? miara.pole(srodek) : null;
  const odLewej = lewy && s && miara.pole(lewy).y1 > s.y0 + LUZ_PX && miara.pole(lewy).x0 <= s.x0 ? Math.max(s.x0, miara.pole(lewy).x1) : (s?.x0 ?? 0);

  const tabeleWBok = naStronie('main :has(> table)').filter((e) => getComputedStyle(e).overflowX === 'auto' && e.scrollWidth > e.clientWidth + LUZ_PX).map(miara.nazwa);

  return {
    tabeleWBok,
    bledy: [...new Set([
      ...pozaZasiegiem.map((e) => `nie widać całego i nie da się do niego dojechać: ${miara.nazwa(e)}`),
      ...zasloniete.map((e) => `coś zasłania środek przycisku: ${miara.nazwa(e)}`),
      ...zlamanaObokNazwy.map((e) => `długa wartość łamie się obok nazwy zamiast zejść pod nią: ${miara.nazwa(e)}`),
    ])],
    odpowiedz: calyWOknie(document.querySelector('main h1')),
    grupyPozaOknem: naStronie('main [aria-keyshortcuts][aria-expanded]').filter((e) => !calyWOknie(e)).map(miara.nazwa),
    rysunek: s ? ((s.x1 - odLewej) * (s.y1 - s.y0)) / (innerWidth * innerHeight) : 0,
  };
}

export const coWidac = (page: Page): Promise<CoWidac> => page.evaluate(zmierz);
