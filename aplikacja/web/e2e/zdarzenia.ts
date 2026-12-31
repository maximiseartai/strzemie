import type { BrowserContext, TestInfo } from '@playwright/test';

interface Zdarzenie {
  readonly kiedyMs: number;
  readonly co: string;
  readonly opis: string;
}

declare global {
  interface Window {
    zapiszZdarzenia: (zdarzenia: readonly Zdarzenie[]) => Promise<void>;
  }
}

const NAJWYZEJ_WIERSZY = 160;

const PRZED_OSTATNIM_GESTEM_MS = 5000;

const TO_SAMO_W_KOLKO = ['pointermove', 'touchmove', 'scroll', 'wheel'];

export const NAZWA_ZALACZNIKA = 'zdarzenia';

function sluchajWPrzegladarce(): void {
  const CO_ILE_ODDAWAC_MS = 100;

  const strona = {
    teraz(): number {
      return performance.timeOrigin + performance.now();
    },
    nazwa(cel: EventTarget | null): string {
      if (cel instanceof Text) {
        return this.nazwa(cel.parentElement);
      }

      if (!(cel instanceof Element)) {
        return cel === document ? 'dokument' : '?';
      }

      const podpis = (cel.getAttribute('aria-label') ?? cel.textContent).trim().replaceAll(/\s+/gu, ' ').slice(0, 40);

      return `${cel.nodeName.toLowerCase()}${cel.id === '' ? '' : `#${cel.id}`}${podpis === '' ? '' : ` „${podpis}”`}`;
    },
    miejsce(zdarzenie: Event): string {
      if (zdarzenie instanceof MouseEvent) {
        return `(${Math.round(zdarzenie.clientX)}, ${Math.round(zdarzenie.clientY)}) `;
      }

      if ('TouchEvent' in window && zdarzenie instanceof TouchEvent) {
        const palce = Array.from(zdarzenie.changedTouches, ({ clientX, clientY }) => `(${Math.round(clientX)}, ${Math.round(clientY)})`);

        return `${palce.join(' ')} palców ${zdarzenie.touches.length} `;
      }

      return zdarzenie instanceof KeyboardEvent ? `${zdarzenie.key} ` : '';
    },
  };

  const czekajace: (() => Zdarzenie)[] = [];

  let zaplanowane = false;

  const oddaj = (): void => {
    zaplanowane = false;
    void window.zapiszZdarzenia(czekajace.splice(0).map((zdarzenie) => zdarzenie()));
  };

  const dopisz = (zdarzenie: () => Zdarzenie): void => {
    czekajace.push(zdarzenie);

    if (!zaplanowane) {
      zaplanowane = true;
      setTimeout(oddaj, CO_ILE_ODDAWAC_MS);
    }
  };

  const RODZAJE = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown', 'scroll'];

  for (const rodzaj of RODZAJE) {
    addEventListener(
      rodzaj,
      (zdarzenie) => {
        const kiedyMs = strona.teraz();

        const opis = `${strona.miejsce(zdarzenie)}${strona.nazwa(zdarzenie.target)}`;

        dopisz(() => ({ kiedyMs, co: rodzaj, opis: `${opis}${zdarzenie.defaultPrevented ? ', preventDefault' : ''}` }));
      },
      { capture: true, passive: true },
    );
  }

  addEventListener('pagehide', oddaj);

  if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
    new PerformanceObserver((lista) => {
      for (const wpis of lista.getEntries()) {
        const { value = 0, sources = [] }: PerformanceEntry & { readonly value?: number; readonly sources?: readonly { readonly node: Node | null; readonly previousRect: DOMRectReadOnly; readonly currentRect: DOMRectReadOnly }[] } = wpis;

        const przesuniete = sources
          .map(({ node, previousRect: przed, currentRect: po }) => `${strona.nazwa(node)} (${Math.round(przed.x)}, ${Math.round(przed.y)}) → (${Math.round(po.x)}, ${Math.round(po.y)})`)
          .join('; ');

        dopisz(() => ({ kiedyMs: performance.timeOrigin + wpis.startTime, co: 'przesunięcie układu', opis: `${value.toFixed(3)} ${przesuniete}` }));
      }
    }).observe({ type: 'layout-shift', buffered: true });
  }
}

export function opiszZdarzenia(zdarzenia: readonly Zdarzenie[], koniecMs: number): string {
  const poKolei = zdarzenia.toSorted((a, b) => a.kiedyMs - b.kiedyMs);

  const ostatniGest = poKolei.findLast(({ co }) => co !== 'przesunięcie układu' && co !== 'scroll')?.kiedyMs ?? koniecMs;

  const wiersze: string[] = [];

  let powtorzen = 0;

  let poprzednie: Zdarzenie | undefined;

  for (const zdarzenie of poKolei.filter(({ kiedyMs }) => kiedyMs >= ostatniGest - PRZED_OSTATNIM_GESTEM_MS)) {
    const tenSamRuch = TO_SAMO_W_KOLKO.includes(zdarzenie.co) && poprzednie?.co === zdarzenie.co;

    powtorzen = tenSamRuch ? powtorzen + 1 : 1;

    const wiersz = `${((zdarzenie.kiedyMs - koniecMs) / 1000).toFixed(3).replace('-', '−').replace('.', ',')} s  ${zdarzenie.co}${powtorzen > 1 ? ` × ${powtorzen}` : ''}  ${zdarzenie.opis}`;

    if (tenSamRuch) {
      wiersze.pop();
    }

    wiersze.push(wiersz);
    poprzednie = zdarzenie;
  }

  return wiersze.slice(-NAJWYZEJ_WIERSZY).join('\n');
}

export async function sluchajZdarzen(okno: BrowserContext): Promise<(info: TestInfo) => Promise<void>> {
  const zdarzenia: Zdarzenie[] = [];

  await okno.exposeBinding('zapiszZdarzenia', (_, paczka: readonly Zdarzenie[]) => {
    zdarzenia.push(...paczka);
  });
  await okno.addInitScript(sluchajWPrzegladarce);

  return (info) => info.attach(NAZWA_ZALACZNIKA, { body: opiszZdarzenia(zdarzenia, Date.now()), contentType: 'text/plain' });
}
