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

  const zakladki = document.querySelector('nav[aria-label="Widok"]');
  const nazwyZakladek = new Set([...(zakladki?.querySelectorAll('button') ?? [])].map(wyglad.napis));

  for (const el of klikane) if (!zakladki?.contains(el) && nazwyZakladek.has(wyglad.napis(el))) bledy.add(`druga rzecz o nazwie zakładki: ${gdzie(el)}`);

  return [...bledy];
}

export const bledyWygladu = (page: Page): Promise<string[]> => page.evaluate(porownajWygladZDzialaniem);
