import type { Page } from '@playwright/test';

export const cosSieRusza = (page: Page): Promise<string | null> => page.evaluate(async () => {
  const SPOKOJNYCH_KLATEK = 6;
  const NAJWYZEJ_KLATEK = 120;
  const ile = new Map<string, number>();
  let wKlatce = 0;

  const strona = {
    klatka: () => new Promise((gotowe) => {
      requestAnimationFrame(gotowe);
    }),
    nazwa(wezel: Node): string {
      const e = wezel instanceof Element ? wezel : wezel.parentElement;

      return e === null ? 'tekst' : `${e.tagName.toLowerCase()} ${(e.getAttribute('class') ?? '').replaceAll(/_([a-zA-Z]+)_\w+_\d+/g, '$1')}`.trim();
    },
  };

  const zmiany = new MutationObserver((lista) => {
    wKlatce += lista.length;

    for (const { target, attributeName, type } of lista) {
      const co = `${strona.nazwa(target)}: ${attributeName ?? type}`;
      ile.set(co, (ile.get(co) ?? 0) + 1);
    }
  });

  zmiany.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true });

  let spokojnych = 0;

  for (let i = 0; i < NAJWYZEJ_KLATEK && spokojnych < SPOKOJNYCH_KLATEK; i++) {
    wKlatce = 0;
    await strona.klatka();
    spokojnych = wKlatce === 0 ? spokojnych + 1 : 0;
  }

  zmiany.disconnect();

  return spokojnych >= SPOKOJNYCH_KLATEK ? null : [...ile].toSorted(([, a], [, b]) => b - a).slice(0, 3).map(([co, razy]) => `${co}, ${razy} razy`).join('; ');
});

interface Rozmiar {
  readonly width: number;
  readonly height: number;
}

const WYMAGANE = [{ width: 1440, height: 900 }, { width: 1366, height: 677 }, { width: 1280, height: 720 }, { width: 638, height: 614 }];

const POSREDNIE_WYSOKOSCI = [641, 698, 736, 745, 785, 824, 868, 912];

export const OKNA_POSREDNIE: readonly Rozmiar[] = [...WYMAGANE, ...POSREDNIE_WYSOKOSCI.map((height, i) => ({ width: [1440, 1366, 1280, 638][i % 4] ?? 1440, height }))];

const maRozmiar = (page: Page, okno: Rozmiar): Promise<boolean> => page.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, okno, { polling: 50, timeout: 2000 }).then(() => true, () => false);

type Ustaw = (okno: Rozmiar) => Promise<void>;

const RAZY_BO_POLECENIE_MOZE_ZGINAC = 10;

async function przyjelo(page: Page, okno: Rozmiar, ustaw: Ustaw): Promise<boolean> {
  for (let i = 0; i < RAZY_BO_POLECENIE_MOZE_ZGINAC; i++) {
    await ustaw(okno);

    if (await maRozmiar(page, okno)) return true;
  }

  return false;
}

export async function gdzieSieRusza(page: Page, ustaw: Ustaw): Promise<string[]> {
  const ruchy: string[] = [];

  for (const okno of OKNA_POSREDNIE) {
    if (!await przyjelo(page, okno, ustaw)) return [...ruchy, `${okno.width} × ${okno.height}: okno nie przyjęło tego rozmiaru, więc ani jego, ani następnych nie sprawdzono`];
    const co = await cosSieRusza(page);

    if (co !== null) ruchy.push(`${okno.width} × ${okno.height}: ${co}`);
  }

  return ruchy;
}
