import { nazwaElementu, nazwaSztuki, stropHali } from '@strzemie/strop';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { rozmowa } from '../../../pakiety/narzedzia/testy/pomoc.ts';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import { otworzTeczke } from '../src/stan/teczka.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { Elementy } from '../src/teczka/Kolumna.tsx';
import { Obliczenia } from '../src/teczka/Obliczenia.tsx';
import { otworzElement } from '../src/teczka/otworz.ts';

const CZESC_STROPU = /^(?:Płyta stropu|Żebro|Podciąg|Słup|Stopa)(?: \d+)?(?=$|, podpora)/u;

const napisy = (tresc: ReactNode): string[] => renderToStaticMarkup(tresc).split(/<[^>]+>/).map((napis) => napis.trim());

describe('strop', () => {
  const t = stropHali();

  it('każdą część i każdą sztukę z ekranu agent znajduje i otwiera po tej samej nazwie', async () => {
    otworzTeczke(t);
    const nazwy = [...new Set([...napisy(createElement(Elementy, { t })), ...napisy(createElement(Obliczenia))].flatMap((napis) => CZESC_STROPU.exec(napis) ?? []))];
    expect(nazwy).toEqual(expect.arrayContaining(['Płyta stropu', 'Żebro', 'Żebro 1', 'Podciąg 1', 'Słup 1', 'Stopa 1']));
    const agent = rozmowa(t);

    for (const nazwa of nazwy) {
      const { dane } = await agent.wolaj('stan', { element: nazwa });
      const element = t.elementy.find((e) => [nazwaSztuki(e), nazwaSztuki(e).replace(/ 1$/, '')].includes(nazwa));
      expect(dane, nazwa).toMatchObject({ element: element?.id });
      otworzTeczke(t);
      expect(await otworzNaEkranie(nazwa), nazwa).toBe(true);
    }
  });

  it('trzecie żebro otwiera się jako trzecie', async () => {
    otworzTeczke(t);
    await otworzNaEkranie('żebro 3');
    expect(useUklad.getState().pret).toMatchObject({ nazwa: 'Żebro 3', element: { nr: 2 } });
  });

  it('żebro bez numeru otwiera się tak jak z listy na ekranie: to, które dostaje najwięcej', async () => {
    const zebro = t.elementy.find((e) => nazwaElementu(e) === 'Żebro');
    otworzTeczke(t);
    otworzElement(zebro?.id ?? '');
    const zListy = useUklad.getState().pret?.element;
    otworzTeczke(t);
    await otworzNaEkranie('Żebro');
    expect(useUklad.getState().pret?.element).toEqual(zListy);
  });
});
