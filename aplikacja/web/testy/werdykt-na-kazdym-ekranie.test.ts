import { createElement, Fragment, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assert, describe, expect, it } from 'vitest';
import type { Projekt, Sprawdzenie } from '@strzemie/silnik';
import { nowaTeczka, policzSily, type Teczka } from '@strzemie/strop';
import { rozmowa } from '../../../pakiety/narzedzia/testy/pomoc.ts';
import { belkaCiagla, belkaPrzyGranicy } from '../../../pakiety/silnik/testy/belka-przy-granicy.ts';
import { wykorzystanie } from '../src/format.ts';
import { dokumentStropu } from '../src/opis/index.tsx';
import { opisStropu } from '../src/opis/tresc.ts';
import { otworzTeczke } from '../src/stan/teczka.ts';
import { Elementy, Odpowiedz } from '../src/teczka/Kolumna.tsx';
import { ocen } from '../src/teczka/ocena.ts';
import { useSprawdzanie } from '../src/teczka/sprawdzanie.ts';

const ID = 'b';

const jednaBelka = (projekt: Projekt): Teczka => ({ ...nowaTeczka(), elementy: [{ id: ID, rodzaj: 'belka', projekt }] });

const tekst = (html: string): string => html.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');

const wyrysuj = (Ekran: ComponentType<{ t: Teczka }>, t: Teczka): string => renderToStaticMarkup(createElement(Ekran, { t }));

async function wszedzie(projekt: Projekt) {
  const t = jednaBelka(projekt);
  const ocena = ocen({ teczka: t, sily: policzSily(t) }, ID);
  assert(ocena);
  otworzTeczke(t);
  useSprawdzanie.setState({ oceny: new Map([[ID, ocena]]) });
  const opis = opisStropu(t);
  const dokument = dokumentStropu(opis);
  const { werdykt } = await rozmowa(t).wolaj('stan');

  return {
    zdanie: wyrysuj(Odpowiedz, t), lista: wyrysuj(Elementy, t), sprawdzenia: opis.pozycje.flatMap((p) => p.sprawdzenia), werdykt,
    zalozenia: tekst(renderToStaticMarkup(createElement(Fragment, null, dokument.zalozenia))),
    pozycja: dokument.czesci.flatMap((c) => c.sekcje({ pelne: false, zapisLiter: 'mi', wybrane: new Set([c.id]) })).map((s) => renderToStaticMarkup(createElement(Fragment, null, s.tresc))).join(''),
  };
}

const wierszTabeli = (html: string, { nazwa }: Sprawdzenie): string => html.split('<tr').find((w) => w.includes(`<th scope="row">${nazwa} `)) ?? '';

describe('warunek, który nie rośnie z obciążeniem, a jest przekroczony, psuje werdykt wszędzie', () => {
  it.each([
    ['odrywanie', { przesla: [1.5, 4], b: 300, h: 500, srednica: 20, stale: 15, zmienne: 8, stezona: true }, 'oderwie się od podpory'],
    ['siatkaPozioma', { przesla: [0.9, 0.9], b: 300, h: 400, srednica: 20, stale: 10, zmienne: 5, stezona: true }, 'wytrzyma, ale nie spełnia normy'],
  ] as const)('%s', async (id, belka, slowa) => {
    const { zdanie, lista, zalozenia, pozycja, sprawdzenia, werdykt } = await wszedzie(belkaCiagla(belka));
    const zle = sprawdzenia.filter((s) => s.status === 'przekroczone');
    const [ten] = zle;
    assert(ten);

    expect(zle.map((s) => s.id)).toEqual([id]);
    expect(Math.max(...sprawdzenia.filter((s) => s !== ten && s.status !== 'nieDotyczy').map((s) => s.wytezenie))).toBeLessThanOrEqual(1);
    expect(zdanie).toContain('data-zle="true"');
    expect(tekst(zdanie)).toContain(slowa);
    expect(lista).toContain('data-stan="przekroczony"');
    expect(tekst(lista)).toContain(wykorzystanie(ten.wytezenie));
    expect(tekst(lista)).toContain(`nie spełnia: ${ten.nazwa.charAt(0).toLowerCase()}${ten.nazwa.slice(1)}`);
    expect(zalozenia).toContain(`${wykorzystanie(ten.wytezenie)} ${ten.nazwa}`);
    expect(pozycja).toContain('data-zle="true"');
    expect(tekst(pozycja)).toContain(slowa);
    expect(wierszTabeli(pozycja, ten)).toMatch(/data-status="przekroczone".*Przekroczone/su);
    expect(werdykt.spelnione).toBe(false);
    expect(werdykt.przekroczone.map((q) => q.zrodlo)).toEqual([expect.stringContaining(id)]);
    expect(werdykt.decyduje?.zrodlo).toContain(id);
  });
});

describe('smukłość ponad uproszczony warunek nie jest porażką, bo zastępuje ją dokładny rachunek', () => {
  it('gdy stateczność boczna wystarcza, belka przechodzi', async () => {
    const { sprawdzenia, werdykt } = await wszedzie(belkaCiagla({ przesla: [12], b: 130, h: 900, srednica: 20, stale: 5, zmienne: 0, stezona: false }));

    expect(sprawdzenia.find((s) => s.id === 'smukloscBoczna')).toMatchObject({ status: 'nieDotyczy' });
    expect(sprawdzenia.find((s) => s.id === 'statecznoscBoczna')?.wytezenie).toBeLessThan(1);
    expect(werdykt.spelnione).toBe(true);
  });

  it('gdy nie wystarcza, werdykt psuje i nazywa stateczność boczną', async () => {
    const { zdanie, zalozenia, werdykt } = await wszedzie(belkaCiagla({ przesla: [12], b: 115, h: 900, srednica: 12, stale: 1, zmienne: 0, stezona: false }));

    expect(zdanie).toContain('data-zle="true"');
    expect(zalozenia).toContain('Stateczność boczna');
    expect(werdykt.spelnione).toBe(false);
    expect(werdykt.decyduje?.zrodlo).toContain('statecznoscBoczna');
  });
});

it('na granicy: element przechodzi, a lista, opis i agent mówią, który warunek przewróci zmiana wymiaru', async () => {
  const { lista, zalozenia, pozycja, sprawdzenia, werdykt } = await wszedzie(belkaPrzyGranicy(13));
  const odrywanie = sprawdzenia.find((s) => s.id === 'odrywanie');
  assert(odrywanie);
  const slowa = `na granicy: odrywanie od podpory, ${wykorzystanie(odrywanie.wytezenie)}`;

  expect(odrywanie.status).toBe('blisko');
  expect(lista).toContain('data-stan="policzony"');
  expect(tekst(lista)).toContain(slowa);
  expect(zalozenia).toContain(slowa);
  expect(tekst(pozycja)).toContain('na granicy: odrywanie od podpory');
  expect(werdykt.spelnione).toBe(true);
  expect(werdykt.doWyjasnienia.join(' ')).toContain('Odrywanie od podpory');
});
