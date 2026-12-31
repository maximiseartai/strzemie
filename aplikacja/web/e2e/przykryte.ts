import type { Page } from '@playwright/test';

const CO_SIE_NACISKA = 'a[href], button, input, select, textarea, summary, [role="slider"], [role="tab"], [role="option"], [role="menuitem"], [role="radio"], [role="switch"], [role="checkbox"]';

export const przykryte = (page: Page): Promise<string[]> => page.getByRole('region', { name: 'Powiadomienia' }).evaluate((obszar, naciskane) => {
  const powiadomienia = [...obszar.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].map((e) => e.getBoundingClientRect());

  if (powiadomienia.length === 0) return ['nie ma powiadomienia'];

  const naWierzchu = (e: Element, x: number, y: number): boolean => {
    const pierwszy = document.elementsFromPoint(x, y).find((pod) => !obszar.contains(pod));

    return pierwszy !== undefined && (e.contains(pierwszy) || pierwszy.contains(e));
  };

  return [...document.querySelectorAll(naciskane)].filter((e) => !obszar.contains(e)).flatMap((e) => {
    const r = e.getBoundingClientRect();
    const zachodzi = powiadomienia.some((p) => r.left < p.right - 1 && r.right > p.left + 1 && r.top < p.bottom - 1 && r.bottom > p.top + 1);

    return r.width > 0 && zachodzi && naWierzchu(e, (r.left + r.right) / 2, (r.top + r.bottom) / 2) ? [(e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).slice(0, 60)] : [];
  });
}, CO_SIE_NACISKA);
