import type { Page } from '@playwright/test';

function zmierzOdstepy(): string[] {
  const NAJMNIEJ = 4;
  const PALEC = 44;
  const ZAPAS = 0.6;
  const PRZYCISKI = 'button, a[href], input, select, textarea, summary, [role=button], [role=combobox], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=menuitem], [role=option]';

  interface Pole { x0: number; y0: number; x1: number; y1: number }

  interface Rzecz { el: Element; opis: string; pole: Pole; warstwa: Element | null; uciete?: boolean }

  const miara = {
    pole: (r: DOMRect): Pole => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }),
    widac: (el: Element): boolean => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !el.closest('.tylko-czytnik, .katex, sub, sup, .indeks, [inert]'),
    warstwa(el: Element): Element | null {
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(e).position)) return e;

      return null;
    },
    gdzie(el: Element): string {
      const klasa = [...(el.closest('[class]')?.classList ?? [])].join('.').replaceAll(/_([A-Za-z0-9]+)_[\w-]{5,}/g, '$1');

      return `${el.tagName.toLowerCase()}.${klasa}`;
    },
  };

  const wspolne = (a: Pole, b: Pole): Pole => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
  const puste = (p: Pole): boolean => p.x1 - p.x0 < 2 || p.y1 - p.y0 < 2;

  const nakladki = [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !puste(miara.pole(e.getBoundingClientRect())));
  const korzen = nakladki.at(-1) ?? document.body;
  const tloStrony = getComputedStyle(document.body).backgroundColor;

  const okna = new Map<Element, Pole>();

  function przyciecie(el: Element): Pole {
    const znane = okna.get(el);

    if (znane) return znane;
    const wyzej = el.parentElement ? przyciecie(el.parentElement) : { x0: 0, y0: 0, x1: innerWidth, y1: innerHeight };
    const { overflowX, overflowY, position } = getComputedStyle(el);
    const swoje = el instanceof HTMLElement && el !== document.body && el !== document.documentElement && (overflowX !== 'visible' || overflowY !== 'visible') ? wspolne(wyzej, miara.pole(el.getBoundingClientRect())) : wyzej;
    const wynik = position === 'fixed' ? { x0: 0, y0: 0, x1: innerWidth, y1: innerHeight } : swoje;
    okna.set(el, wynik);

    return wynik;
  }




  const maRamke = (el: Element): boolean => {
    const s = getComputedStyle(el);
    const przezroczyste = s.backgroundColor === 'rgba(0, 0, 0, 0)' || s.backgroundColor === tloStrony || s.backgroundColor.endsWith('/ 0)');

    return !przezroczyste || s.boxShadow.includes('inset') || (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderLeftWidth) > 0) || (s.outlineStyle === 'solid' && el !== document.activeElement);
  };

  const zRamka = (el: Element): Element | null => {
    if (maRamke(el)) return el;
    const wyzej = el.parentElement;

    return el.matches('input, select, textarea') && wyzej && maRamke(wyzej) ? wyzej : null;
  };

  const napisy: Rzecz[] = [];
  const spacer = document.createTreeWalker(korzen, NodeFilter.SHOW_TEXT);

  for (let w = spacer.nextNode(); w; w = spacer.nextNode()) {
    const el = w.parentElement;
    const tekst = (w.textContent ?? '').trim();

    if (!el || !tekst || el.matches('script, style, title, option') || !miara.widac(el)) continue;
    const zakres = document.createRange();
    zakres.selectNodeContents(w);

    for (const r of zakres.getClientRects()) {
      const h = r.height * 0.2;
      const pole = wspolne({ x0: r.left, x1: r.right, y0: r.top + h, y1: r.bottom - h }, przyciecie(el));

      if (!puste(pole)) napisy.push({ el, opis: `„${tekst.slice(0, 28)}” ${miara.gdzie(el)}`, pole, warstwa: miara.warstwa(el) });
    }
  }

  const bledy = new Set<string>();

  for (const [i, a] of napisy.entries()) {
    for (const b of napisy.slice(i + 1)) {
      if (a.el === b.el || a.warstwa !== b.warstwa) continue;
      const w = wspolne(a.pole, b.pole);

      if (w.x1 - w.x0 > 2 && w.y1 - w.y0 > 2) bledy.add(`napisy na sobie: ${a.opis} i ${b.opis}`);
    }
  }

  const wszystkie = [...korzen.querySelectorAll(PRZYCISKI)].filter(miara.widac);

  const ramki = [...new Set(wszystkie.map(zRamka))].flatMap((el): Rzecz[] => {
    if (!el) return [];
    const cale = miara.pole(el.getBoundingClientRect());
    const pole = wspolne(cale, przyciecie(el));

    return puste(pole) ? [] : [{ uciete: pole.x1 - pole.x0 < cale.x1 - cale.x0 - 1, el, opis: `[${(el.textContent || el.getAttribute('aria-label') || el.querySelector('input')?.getAttribute('aria-label') || '').trim().slice(0, 28)}] ${miara.gdzie(el)}`, pole, warstwa: miara.warstwa(el) }];
  });

  const odstep = (a: Pole, b: Pole): number => {
    const [x, y] = [Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1)];

    return x > -4 && y > -4 ? Infinity : Math.max(x, y);
  };

  for (const [i, a] of ramki.entries()) {
    for (const b of ramki.slice(i + 1)) {
      if (a.warstwa !== b.warstwa || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const d = odstep(a.pole, b.pole);
      const wspolnaGrupa = a.el.parentElement === b.el.parentElement && a.el.parentElement?.getAttribute('role') === 'group';

      if (d < NAJMNIEJ - ZAPAS && !(wspolnaGrupa && Math.abs(d) < 1.5)) bledy.add(`przyciski ${d.toFixed(1)} px od siebie: ${a.opis} i ${b.opis}`);
    }

    for (const n of napisy) {
      if (n.warstwa !== a.warstwa) continue;

      if (a.el.contains(n.el)) {
        const brzeg = Math.min(n.pole.x0 - a.pole.x0, a.pole.x1 - n.pole.x1);

        if (brzeg < NAJMNIEJ - ZAPAS && !a.uciete) bledy.add(`napis ${brzeg.toFixed(1)} px od brzegu swojego przycisku: ${n.opis} w ${a.opis}`);
      } else if (!n.el.contains(a.el)) {
        const d = odstep(a.pole, n.pole);

        if (d < NAJMNIEJ - ZAPAS) bledy.add(`napis ${d.toFixed(1)} px od przycisku: ${n.opis} i ${a.opis}`);
      }
    }
  }

  if (matchMedia('(pointer: coarse)').matches) {
    for (const el of wszystkie) {
      if (getComputedStyle(el).display === 'inline' || el.closest('p, td, li p, .katex')) continue;
      const cel = (el.matches('input') ? (el.closest('label') ?? zRamka(el)) : null) ?? el;
      const poza = getComputedStyle(cel, '::before');
      const [wiecejX, wiecejY] = poza.position === 'absolute' && poza.content !== 'none' ? [parseFloat(poza.width) || 0, parseFloat(poza.height) || 0] : [0, 0];
      const b = cel.getBoundingClientRect();
      const r = new DOMRect(b.x, b.y, Math.max(b.width, wiecejX), Math.max(b.height, wiecejY));

      if (puste(miara.pole(r)) || puste(wspolne(miara.pole(r), przyciecie(cel)))) continue;

      if (r.height < PALEC - ZAPAS || r.width < PALEC - ZAPAS) bledy.add(`cel dla palca ${Math.round(r.width)} × ${Math.round(r.height)} px: [${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 28)}] ${miara.gdzie(el)}`);
    }
  }

  return [...bledy];
}

export const bledyOdstepow = (page: Page): Promise<string[]> => page.evaluate(zmierzOdstepy);
