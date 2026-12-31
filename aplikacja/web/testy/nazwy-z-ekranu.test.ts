import { zObwiednia } from '@strzemie/edycja/schematy';
import { pret } from '@strzemie/edycja/uklad';
import { otwieraSieJakZelbet } from '@strzemie/edycja/ocena-pretow';
import { ID_ZACZATKOW, zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { oknoWPamieci } from '@strzemie/narzedzia';
import type { Uklad } from '@strzemie/uklady';
import { createElement, Fragment, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assert, describe, expect, it } from 'vitest';
import { rozmowa } from '../../../pakiety/narzedzia/testy/pomoc.ts';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import type { DokumentOpisu } from '../src/opis/Dokument.tsx';
import { dokumentRamy } from '../src/opis/rama/index.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { otworzUklad } from '../src/stan/uklad.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { Rysowanie } from '../src/uklad/Narzedzia.tsx';
import { ObliczeniaRamy } from '../src/uklad/Obliczenia.tsx';
import { Odpowiedz } from '../src/uklad/Odpowiedz.tsx';
import { ustaw } from '../src/uklad/stan.ts';

const NA_PRECIE = /(?<![\p{L}\d])(?:[Rr]ygiel|ryglu|[Ss]łup|słupie|[Pp]ręt|pręcie) (?:[A-Z]\d*){2,}(?![\p{L}\d])/gu;

const W_WEZLE = /(?<![\p{L}\d])(?:[Ww]ęzeł|[Pp]od słupem) [A-Z]\d*(?![\p{L}\d])/gu;

const STOPA = /(?<![\p{L}\d])[Ss]topa [A-Z]\d*(?![\p{L}\d])/gu;

const tekst = (tresc: ReactNode): string => renderToStaticMarkup(createElement(Fragment, null, tresc)).replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');

const znajdz = (skad: string, wzor: RegExp): string[] => [...new Set(skad.match(wzor) ?? [])];

const trescOpisu = ({ zalozenia, czesci }: DokumentOpisu): string => tekst([zalozenia, ...czesci.flatMap((c) => c.sekcje({ pelne: true, zapisLiter: 'mi', wybrane: new Set([c.id]) }).map((s) => s.tresc))].map((tresc, key) => createElement(Fragment, { key }, tresc)));

function zEkranu(u: Uklad): string {
  otworzUklad(u, null);

  const zaznaczone = u.prety.map(({ id }) => {
    ustaw({ zaznaczone: { co: 'prety', ids: [id] }, otwarte: null });

    return tekst(createElement(Rysowanie));
  });

  const listy = (['prety', 'obciazenia'] as const).map((otwarte) => {
    ustaw({ zaznaczone: null, otwarte });

    return tekst(createElement(Rysowanie));
  });

  return [...zaznaczone, ...listy, tekst(createElement(Odpowiedz)), tekst(createElement(ObliczeniaRamy)), trescOpisu(dokumentRamy(opisRamy(u)))].join(' ');
}

const naRamie = (u: Uklad) => rozmowa(undefined, oknoWPamieci(u, 'okno', false));

const RAMY = ID_ZACZATKOW.map((id) => [id, id === 'projekt' ? zeStopaRamy(zbudujZaczatek(id), 'B') : zbudujZaczatek(id)] as const);

const oznaczenie = (nazwa: string): string => nazwa.replace(/^\S+ /, '');

describe.each(RAMY)('%s', (_, u) => {
  const ekran = `${zEkranu(u)} ${zEkranu(zObwiednia(u))}`;
  const agent = naRamie(u);
  const naPrecie = Map.groupBy(znajdz(ekran, NA_PRECIE), oznaczenie);

  it('ekran nazywa każdy pręt', () => expect([...naPrecie.keys()]).toEqual(expect.arrayContaining(u.prety.map((p) => p.id))));

  it.each([...naPrecie])('agent zna %s pod każdą nazwą z ekranu', async (znak, nazwy) => {
    const { tabela } = await agent.wolaj('policz', { pytanie: { o: 'tabela', jaka: 'sily', id: znak } });
    const [pierwszy, ...dalsze] = [...new Set((tabela?.wiersze ?? []).map((w) => w.id))].map((id) => pret(u, id));
    assert(pierwszy);

    expect(`${pierwszy.od}${(dalsze.at(-1) ?? pierwszy).do}`).toBe(znak);

    if (!otwieraSieJakZelbet(u, pierwszy)) {
      for (const nazwa of nazwy) expect((await agent.wolaj('policz', { pytanie: { o: 'tabela', jaka: 'sily', id: nazwa } })).tabela, nazwa).toEqual(tabela);

      return;
    }

    const { rodzaj, dane } = await agent.wolaj('stan', { element: znak });
    expect(rodzaj).toMatch(/^(?:rygiel ramy|słup) w dokumencie/);

    for (const nazwa of nazwy) {
      expect((await agent.wolaj('stan', { element: nazwa })).dane, nazwa).toEqual(dane);
      otworzUklad(u, null);
      expect(await otworzNaEkranie(nazwa), nazwa).toBe(true);
    }
  });

  it('agent zna każdy węzeł i każdą stopę pod nazwą z ekranu', async () => {
    for (const nazwa of znajdz(ekran, W_WEZLE)) {
      const { tabela } = await agent.wolaj('policz', { pytanie: { o: 'tabela', jaka: 'przemieszczenia', id: nazwa } });
      expect(tabela?.wiersze.map((w) => w.id), nazwa).toEqual([nazwa.split(' ').at(-1)]);
    }

    for (const nazwa of znajdz(ekran, STOPA)) expect((await agent.wolaj('stan', { element: nazwa })).rodzaj, nazwa).toContain('stopa');
  });
});
