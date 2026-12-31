import { expect, it } from 'vitest';
import { stropHali, zPodloga } from '../src/index.ts';
import { obraz, PODCIAG, POSADZKA, swieciTylkoToCoZmienia } from './droga-stropu.ts';

it.each([1, 2])('podciąg w stropie %i: zmienia się dokładnie to, co świeci, aż do warstw podłogi', (ziarno) => swieciTylkoToCoZmienia(PODCIAG, ziarno));

it('wykorzystanie podciągu w stropie hali prowadzi do grubości jastrychu', () => {
  const { liczby, droga } = obraz(PODCIAG)(zPodloga(stropHali(), { warstwy: POSADZKA })!)!;
  const { dane, urwana } = droga!(liczby.get(String.raw`\frac{M_{Ed}}{M_{Rd}}`)!);

  expect(urwana).toEqual([]);
  expect(dane.map((d) => d.sciezka.join('.'))).toEqual(expect.arrayContaining(['elementy.0.plyta.obciazenia.0.zeStropu.strop.warstwy.1.grubosc', 'elementy.0.plyta.grubosc', 'elementy.1.projekt.przekroj.h', 'polaczenia.5.do.x']));
});
