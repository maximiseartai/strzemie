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

function zatrzymajPrzewijanie(cel: Cel): void {
  for (let e = cel?.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight) {
      e.scrollTo({ top: e.scrollTop, behavior: 'instant' });
    }
  }
}

export async function przewinPoRozwinieciu(znajdz: () => Cel, { block, plynnie = false }: { block: ScrollLogicalPosition; plynnie?: boolean }): Promise<void> {
  const ekran = { dotkniety: false };
  const nasluch = new AbortController();

  addEventListener(
    'pointerdown',
    () => {
      ekran.dotkniety = true;
      zatrzymajPrzewijanie(znajdz());
    },
    { capture: true, once: true, signal: nasluch.signal },
  );

  let stoi = false;

  while (!stoi) {
    await nastepnaKlatka();

    const trwa = document.getAnimations().filter(przesuwaTresc);

    await Promise.allSettled(trwa.map(({ finished }) => finished));
    stoi = trwa.length === 0 && !czekaNaRozwiniecie(znajdz());
  }

  if (!ekran.dotkniety) {
    znajdz()?.scrollIntoView({ block, behavior: plynnie && !mniejRuchu() ? 'smooth' : 'auto' });
  }

  if (!plynnie) nasluch.abort();
}
