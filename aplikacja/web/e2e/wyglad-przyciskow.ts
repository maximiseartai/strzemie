import type { Page } from '@playwright/test';

function porownajWygladZDzialaniem(): string[] {
  const DZIALA = 'button, a[href], summary, label, input, select, textarea, [role=button], [role=combobox], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=slider], [role=separator], [role=menuitem], [role=option], [tabindex="0"]';
  const KLIKANE = 'button, a[href], summary, [role=button], [role=tab]';
  const WYLACZONE = ':disabled, [aria-disabled=true], [data-disabled]';
  const STAN_ZAMIAST_CZYNNOSCI = /^(\d+ )?\p{L}+(one|ony|onych|ane|any)$|\p{L}(ują|ają|eją)(?!\p{L})/u;
  const [NAJNIZSZY_PRZYCISK, NAJWYZSZY_PRZYCISK] = [24, 56];

  const nakladki = [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')].filter((e) => e.checkVisibility({ visibilityProperty: true }));
  const korzen = nakladki.at(-1) ?? document.body;
  const tloStrony = getComputedStyle(document.body).backgroundColor;

  const wyglad = {
    obcina(el: Element): Element | null {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const { overflowX } = getComputedStyle(p);

        if (overflowX !== 'visible') return overflowX === 'hidden' || overflowX === 'clip' ? p : null;
      }

      return null;
    },
    widac(el: Element): boolean {
      const { width, height } = el.getBoundingClientRect();

      return width > 2 && height > 2 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !el.closest('.tylko-czytnik, .katex, [inert]');
    },
    przyciety(el: Element, x: number, y: number): boolean {
      for (let e = el.parentElement; e; e = e.parentElement) {
        if (getComputedStyle(e).overflow === 'visible') continue;
        const { left, right, top, bottom } = e.getBoundingClientRect();

        if (x < left || x > right || y < top || y > bottom) return true;
      }

      return false;
    },
    podkreslony: (el: Element): boolean => getComputedStyle(el).textDecorationLine.includes('underline'),
    maTekst: (el: Element): boolean => [...el.childNodes].some((w) => w.nodeType === Node.TEXT_NODE && (w.textContent ?? '').trim() !== ''),
    napis: (el: Element): string => (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40),
  };

  const maTlo = ({ backgroundColor: tlo }: CSSStyleDeclaration): boolean => tlo !== 'rgba(0, 0, 0, 0)' && tlo !== tloStrony && !tlo.endsWith('/ 0)');

  const maRamke = (el: Element): boolean => {
    const s = getComputedStyle(el);

    return maTlo(s) || s.boxShadow.includes('inset') || parseFloat(s.borderTopWidth) > 0 || (s.outlineStyle === 'solid' && el !== document.activeElement);
  };

  const gdzie = (el: Element): string => {
    const klasa = [...(el.closest('[class]')?.classList ?? [])].join('.').replaceAll(/_([A-Za-z0-9]+)_[\w-]{5,}/g, '$1');

    return `„${wyglad.napis(el)}” ${el.tagName.toLowerCase()}.${klasa}`;
  };

  const wGrupieZRamka = (el: Element): boolean => {
    const grupa = el.closest('[role=group], [role=tablist], [role=radiogroup], nav');

    return grupa !== null && maRamke(grupa);
  };

  const wygladaNaPrzycisk = (el: Element): boolean =>
    maRamke(el) || wGrupieZRamka(el) || wyglad.podkreslony(el) || [...el.querySelectorAll('*')].some((w) => (w.matches('svg, img') || wyglad.podkreslony(w)) && wyglad.widac(w));

  const bledy = new Set<string>();
  const klikane = [...korzen.querySelectorAll(KLIKANE)].filter((el) => el instanceof HTMLElement && !el.matches(WYLACZONE) && wyglad.widac(el));
  const tlaPrzyciskow = new Set<string>();

  for (const el of klikane) {
    if (!wygladaNaPrzycisk(el)) bledy.add(`wygląda jak tekst, a reaguje na klik: ${gdzie(el)}`);
    const styl = getComputedStyle(el);

    if (el.tagName !== 'BUTTON' || !maTlo(styl)) continue;
    tlaPrzyciskow.add(styl.backgroundColor);

    if (!el.hasAttribute('aria-pressed') && STAN_ZAMIAST_CZYNNOSCI.test(wyglad.napis(el))) bledy.add(`przycisk mówi, jak jest, a nie co zrobi: ${gdzie(el)}`);
  }

  for (const el of korzen.querySelectorAll('*')) {
    if (!(el instanceof HTMLElement) || el.closest(DZIALA) || !wyglad.widac(el)) continue;
    const s = getComputedStyle(el);
    const { height } = el.getBoundingClientRect();
    const jakPrzycisk = tlaPrzyciskow.has(s.backgroundColor) && parseFloat(s.borderTopLeftRadius) > 0 && height >= NAJNIZSZY_PRZYCISK && height <= NAJWYZSZY_PRZYCISK && el.querySelector(DZIALA) === null;

    if (jakPrzycisk) bledy.add(`wygląda jak przycisk, a nic nie robi: ${gdzie(el)}`);

    if (!wyglad.maTekst(el)) continue;
    const przyciskWWierszu = el.closest('tr')?.querySelector(KLIKANE);

    if (s.cursor === 'pointer' && !przyciskWWierszu) bledy.add(`ma kursor przycisku, a nic nie robi: ${gdzie(el)}`);

    if (wyglad.podkreslony(el)) bledy.add(`podkreślone jak odnośnik, a nic nie robi: ${gdzie(el)}`);
  }

  for (const pole of korzen.querySelectorAll<HTMLInputElement>('input[aria-roledescription="Number field"]')) {
    if (wyglad.widac(pole) && pole.scrollWidth > pole.clientWidth + 1) bledy.add(`liczba nie mieści się w polu: „${pole.value}”, ${pole.clientWidth} z ${pole.scrollWidth} px`);
  }

  for (const kawalek of korzen.querySelectorAll('.katex-html .base')) {
    const ramy = kawalek.checkVisibility({ visibilityProperty: true }) ? wyglad.obcina(kawalek) : null;

    if (ramy && kawalek.getBoundingClientRect().right > ramy.getBoundingClientRect().right + 1) bledy.add(`wzór jest ucięty: ${(kawalek.closest('.katex')?.querySelector('annotation')?.textContent ?? '').slice(0, 60)}`);
  }

  const [LUZ_WIERSZA, ODSUNIECIE_OD_BRZEGU] = [2, 5];

  for (const wzor of korzen.querySelectorAll('.katex-html')) {
    const wiersze = [...wzor.querySelectorAll('.base')].map((b) => b.getBoundingClientRect());

    if (wiersze.length === 0) continue;

    const [gora, dol] = [Math.min(...wiersze.map((r) => r.top)), Math.max(...wiersze.map((r) => r.bottom))];

    const wystaje = [...wzor.querySelectorAll('.base *')].find((el) => {
      const r = el.getBoundingClientRect();

      return r.width > 0 && r.height > 0 && (r.top < gora - LUZ_WIERSZA || r.bottom > dol + LUZ_WIERSZA) && getComputedStyle(el).pointerEvents !== 'none';
    });

    if (wystaje) bledy.add(`element wzoru wystaje poza wiersz i łapie klik: ${wzor.textContent.slice(0, 40)}`);
  }

  const WSPOLNE_PX = 2;

  for (const el of klikane) {
    const napisy = [...el.children].flatMap((e) => {
      if (!wyglad.widac(e) || wyglad.napis(e) === '') return [];
      const { left, top, width, height } = e.getBoundingClientRect();
      const { lineHeight, fontSize } = getComputedStyle(e);
      const swiatloWiersza = Math.max(0, (Number.parseFloat(lineHeight) || 0) - Number.parseFloat(fontSize));

      return [{ e, r: new DOMRect(left, top + swiatloWiersza / 2, width, Math.max(0, height - swiatloWiersza)) }];
    });


    for (const [i, a] of napisy.entries()) {
      const najechany = napisy.slice(i + 1).find((b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > WSPOLNE_PX && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > WSPOLNE_PX);

      if (najechany) bledy.add(`napisy w przycisku leżą na sobie: „${wyglad.napis(a.e)}” i „${wyglad.napis(najechany.e)}”`);
    }
  }

  const cosWidac = (el: Element, dokad: Element): boolean => {
    for (let e: Element | null = el; e && !e.contains(dokad); e = e.parentElement) if (maTlo(getComputedStyle(e)) || ['fixed', 'sticky'].includes(getComputedStyle(e).position)) return true;

    return false;
  };

  for (const el of klikane) {
    const { left, right, top, bottom } = el.getBoundingClientRect();

    for (const [x, y] of [[(left + right) / 2, (top + bottom) / 2], [(left + right) / 2, top + ODSUNIECIE_OD_BRZEGU], [(left + right) / 2, bottom - ODSUNIECIE_OD_BRZEGU]] as const) {
      const trafiony = document.elementFromPoint(x, y);

      if (trafiony && !el.contains(trafiony) && !trafiony.contains(el) && !wyglad.przyciety(el, x, y) && !cosWidac(trafiony, el)) bledy.add(`niewidoczna rzecz zasłania przycisk: ${gdzie(trafiony)} nad ${gdzie(el)}`);
    }
  }

  const zakladki = document.querySelector('nav[aria-label="Widok"]');
  const nazwyZakladek = new Set([...(zakladki?.querySelectorAll('button') ?? [])].map(wyglad.napis));

  for (const el of klikane) if (!zakladki?.contains(el) && nazwyZakladek.has(wyglad.napis(el))) bledy.add(`druga rzecz o nazwie zakładki: ${gdzie(el)}`);

  return [...bledy];
}

export const bledyWygladu = (page: Page): Promise<string[]> => page.evaluate(porownajWygladZDzialaniem);
