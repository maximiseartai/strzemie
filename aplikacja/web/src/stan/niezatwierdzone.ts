import { useWidok } from './widok.ts';

let wyjdzZPola: () => void = () => undefined;

export const zatwierdzPole = (): void => wyjdzZPola();

export function pilnujNiezatwierdzonych(): void {
  wyjdzZPola = () => document.querySelector<HTMLInputElement>('input:focus')?.blur();
  window.addEventListener('pagehide', zatwierdzPole, { capture: true });
  useWidok.subscribe((s, przed) => { if (s.strona !== przed.strona) zatwierdzPole(); });
}
