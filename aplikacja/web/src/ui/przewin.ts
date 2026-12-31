import { mniejRuchu } from '../stan/zniszczenie.ts';

type Cel = Element | null | undefined;

const ZMIENIA_UKLAD = new Set(['height', 'grid-template-rows', 'width']);

const DOPIERO_SIE_ROZWINIE = '[data-starting-style]';

function przesuwaTresc(ruch: Animation): boolean {
  return ruch.playState === 'running' && ruch instanceof CSSTransition && ZMIENIA_UKLAD.has(ruch.transitionProperty);
}

function nastepnaKlatka(): Promise<void> {
  return new Promise((gotowe) => void requestAnimationFrame(() => gotowe()));
}

function czekaNaRozwiniecie(cel: Cel): boolean {
  return Boolean(cel?.closest(DOPIERO_SIE_ROZWINIE) ?? cel?.querySelector(DOPIERO_SIE_ROZWINIE));
}

export async function przewinPoRozwinieciu(znajdz: () => Cel, { block, plynnie = false }: { block: ScrollLogicalPosition; plynnie?: boolean }): Promise<void> {
  let stoi = false;

  while (!stoi) {
    await nastepnaKlatka();

    const trwa = document.getAnimations().filter(przesuwaTresc);

    await Promise.allSettled(trwa.map(({ finished }) => finished));
    stoi = trwa.length === 0 && !czekaNaRozwiniecie(znajdz());
  }

  znajdz()?.scrollIntoView({ block, behavior: plynnie && !mniejRuchu() ? 'smooth' : 'auto' });
}
