/**
 * Dla `ref` uchwytu na rysunku SVG: palec przesuwa uchwyt, a nie stronę.
 * `touch-action` nie działa na częściach SVG, więc po kilkunastu pikselach przeglądarka zaczynałaby przewijać. React słucha dotyku biernie.
 */
export function bezPrzewijania(el: Element | null): (() => void) | undefined {
  if (!el) return undefined;
  const zatrzymaj = (e: Event) => e.preventDefault();
  el.addEventListener('touchstart', zatrzymaj, { passive: false });
  return () => el.removeEventListener('touchstart', zatrzymaj);
}
