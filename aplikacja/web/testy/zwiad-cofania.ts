import { CISZA_MS } from './rysowanie/pola-na-atrapie.ts';
import { act, createElement } from 'react';
import { expect, vi } from 'vitest';

import { useKlocki } from '../src/klocki/stan.ts';
import { historia } from '../src/powloka/historia.ts';
import { usePrzemieszczenia } from '../src/przemieszczenia/stan.ts';
import { dokument, sesjaEkranu } from '../src/stan/dokument.ts';
import { useWidok } from '../src/stan/widok.ts';
import { useRysowanie } from '../src/uklad/stan.ts';
import type { EkranZKolumna } from './kolumny-ekranow.ts';
import { Element, ileZmianStrony, nadaj, Pole, znajdzWszystkie, type Wezel } from './rysowanie/atrapa-dom.ts';
import { zamontuj } from './rysowanie/sterownik.ts';

const NIE_WIDAC = /^(?:id|for|class|style|tabindex|aria-(?:labelledby|describedby|controls|activedescendant)|data-(?:dirty|touched|filled|focused|starting-style|ending-style|base-ui-[\w-]+))$/u;

function wyglad(w: Wezel): string {
  if (!(w instanceof Element)) return w.textContent;
  const atrybuty = w.getAttributeNames().filter((nazwa) => !NIE_WIDAC.test(nazwa)).toSorted().map((nazwa) => ` ${nazwa}="${w.getAttribute(nazwa)}"`);

  return `<${w.localName}${atrybuty.join('')}${w instanceof Pole ? ` wartość="${w.value}"` : ''}>\n${w.childNodes.map(wyglad).join('')}\n`;
}

let opisana: { readonly poZmianie: number; readonly wiersze: readonly string[] } | null = null;

function naEkranie(): readonly string[] {
  if (opisana?.poZmianie !== ileZmianStrony()) opisana = { poZmianie: ileZmianStrony(), wiersze: znajdzWszystkie('div').filter((e) => e.parentNode?.nodeName === 'BODY').map(wyglad).join('').split('\n') };

  return opisana.wiersze;
}

function zmieniane(): object | null {
  const { strona } = useWidok.getState();

  if (strona === 'klocki') return useKlocki.getState().przekroj;

  return strona === 'przemieszczenia' ? usePrzemieszczenia.getState().kopia : dokument().tresc;
}

const gdzie = (): string => `${useWidok.getState().strona} ${sesjaEkranu()}`;

const NAJDLUZEJ_OBROTOW = 100;

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

async function doKonca(co: () => void): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  await act(async () => {
    co();
    await new Promise(setImmediate);
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
}

async function zrob(co: () => void): Promise<void> {
  await doKonca(co);

  for (let [i, bylo] = [0, -1]; bylo !== ileZmianStrony(); i += 1) {
    if (i === NAJDLUZEJ_OBROTOW) throw new Error('Ekran nie przestaje się zmieniać.');
    bylo = ileZmianStrony();
    await doKonca(() => vi.advanceTimersByTime(CISZA_MS));
  }
}

const przyciski = (): readonly Element[] => znajdzWszystkie('button').filter((b) => !b.hasAttribute('disabled'));

const grupy = (): readonly Element[] => znajdzWszystkie('button[aria-expanded]:not([aria-haspopup])');

const pola = (): readonly Pole[] => znajdzWszystkie('input[aria-roledescription="Number field"]').filter((p) => p instanceof Pole);

const klik = (e: Element) => (): void => nadaj('click', e, { button: 0, detail: 1 });

const nazwa = (e: Element): string => [e.closest('section')?.getAttribute('aria-label'), e.getAttribute('aria-label') ?? (e.textContent || e.closest('div')?.textContent)].filter(Boolean).join(', ');

async function wpisz(p: Pole): Promise<void> {
  const liczba = Number(p.value.replaceAll(/\s/gu, '').replace(',', '.'));
  await zrob(() => p.focus());
  await zrob(() => p.wpisz(String(liczba + 1).replace('.', ',')));
  await zrob(() => p.blur());
}

const NAZWA_PRETA_ALBO_SCHEMATU = /(?<![\p{L}\d])\p{Lu}+\d*(?![\p{L}\d])/gu;

const rodzaj = (co: string): string => co.replaceAll(NAZWA_PRETA_ALBO_SCHEMATU, '');

interface Krok {
  readonly co: string;
  readonly wykonaj: () => Promise<void>;
}

const kroki = (grupa: string): readonly Krok[] => [
  ...pola().map((p, i) => ({ co: `${grupa}, pole ${i}, ${nazwa(p)}`, wykonaj: () => wpisz(p) })),
  ...przyciski().filter((b) => !b.hasAttribute('aria-expanded')).map((b) => ({ co: `przycisk ${nazwa(b)}`, wykonaj: () => zrob(klik(b)) })),
];

const pierwszaRoznica = (bylo: readonly string[], jest: readonly string[]): string => {
  const i = bylo.findIndex((wiersz, nr) => wiersz !== jest[nr]);

  return `było ${bylo.slice(i, i + 3).join(' ')}, jest ${jest.slice(i, i + 3).join(' ')}`;
};

class Zwiad {
  readonly zmiany: string[] = [];
  readonly roznice: string[] = [];
  private readonly znane = new Set<string>();
  private readonly ekran: EkranZKolumna;
  private zdejmij = (): void => undefined;

  constructor(ekran: EkranZKolumna) {
    this.ekran = ekran;
  }

  async otworz(): Promise<void> {
    this.zdejmij();
    await this.ekran.otworz();
    await zrob(() => { this.zdejmij = zamontuj(createElement(this.ekran.Kolumna)); });
  }

  zamknij(): void {
    this.zdejmij();
  }

  async rozwin(ktora: string): Promise<void> {
    const grupa = grupy().find((g) => nazwa(g) === ktora);

    if (grupa?.getAttribute('aria-expanded') === 'false') await zrob(klik(grupa));
  }

  async sprawdzWszystko(): Promise<void> {
    await this.otworz();
    const nazwyGrup = grupy().map(nazwa);

    for (const grupa of ['', ...nazwyGrup]) {
      await this.rozwin(grupa);

      for (let krok = this.nastepny(grupa); krok; krok = this.nastepny(grupa)) {
        if (await this.wyszedlPo(krok)) {
          await this.otworz();
          await this.rozwin(grupa);
        }
      }
    }
  }

  private nastepny(grupa: string): Krok | undefined {
    const krok = kroki(grupa).find(({ co }) => !this.znane.has(rodzaj(co)));

    if (krok) this.znane.add(rodzaj(krok.co));

    return krok;
  }

  private async wyszedlPo({ co, wykonaj }: Krok): Promise<boolean> {
    await zrob(() => useRysowanie.setState({ narzedzie: null }));
    const [tu, tresc, przed] = [gdzie(), zmieniane(), naEkranie()];
    await wykonaj();

    if (gdzie() !== tu) return true;

    if (zmieniane() === tresc) return false;
    this.zmiany.push(co);
    const po = naEkranie();
    await zrob(historia().cofnij);
    this.porownaj(`${co}, Cofnij`, przed);
    await zrob(historia().ponow);
    this.porownaj(`${co}, Ponów`, po);
    await zrob(historia().cofnij);

    return false;
  }

  private porownaj(co: string, oczekiwane: readonly string[]): void {
    const jest = naEkranie();

    if (jest.join('\n') !== oczekiwane.join('\n')) this.roznice.push(`${co}: ${pierwszaRoznica(oczekiwane, jest)}`);
  }
}

export async function sprawdzEkran(ekran: EkranZKolumna): Promise<void> {
  const zwiad = new Zwiad(ekran);

  try {
    await zwiad.sprawdzWszystko();
  } finally {
    zwiad.zamknij();
  }

  expect(zwiad.roznice).toEqual([]);
  expect(zwiad.zmiany.length, zwiad.zmiany.join('; ')).toBeGreaterThanOrEqual(ekran.najmniejZmian);
}
