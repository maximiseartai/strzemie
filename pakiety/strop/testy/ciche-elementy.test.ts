import { expect, it } from 'vitest';
import type { Uwaga } from '@strzemie/silnik';
import { cicheElementy, listaElementow, mocniejszeObciazenie, type Badanie } from '../../silnik/testy/ciche-elementy.ts';
import { policzSily, przelicz, stropHali, type Element, type Teczka } from '../src/index.ts';
import { wroclaw } from './pomoc.ts';

const DOKUMENT: Record<Element['rodzaj'], string> = { plyta: 'plyta', belka: 'projekt', slup: 'slup', stopa: 'stopa' };

const obciazeniaPlyty = (e: Element) => (e.rodzaj === 'plyta' ? e.plyta.obciazenia : []);

const obciazeniaBelki = (e: Element) => (e.rodzaj === 'belka' ? e.projekt.obciazenia : []);

const uwagiElementow = (t: Teczka): Uwaga[] => {
  const { sprawdzone } = przelicz(t);

  return t.elementy.flatMap((e, i) => (sprawdzone.get(e.id)?.wersje ?? []).flatMap(({ wynik }) => {
    const uwagi = wynik && 'ok' in wynik && wynik.ok && 'analiza' in wynik ? wynik.analiza.uwagi : [];

    return uwagi.map((u) => ({ ...u, pole: `elementy.${i}.${DOKUMENT[e.rodzaj]}.${u.pole}` }));
  }));
};

const listaObciazen = (e: Element, nr: number): Badanie<Teczka>['listy'] => {
  const pole = `elementy.${nr}.${DOKUMENT[e.rodzaj]}.obciazenia`;

  switch (e.rodzaj) {
    case 'plyta': return [listaElementow(pole, (t) => obciazeniaPlyty(t.elementy[nr]!), mocniejszeObciazenie)];
    case 'belka': return [listaElementow(pole, (t) => obciazeniaBelki(t.elementy[nr]!), mocniejszeObciazenie)];
    case 'slup':
    case 'stopa': return [];
  }
};

const badanie = (dokument: Teczka): Badanie<Teczka> => {
  const zElementow = uwagiElementow(dokument);

  return {
    dokument,
    listy: [
      listaElementow('polaczenia', (t) => t.polaczenia, (p) => ({ ...p, z: { ...p.z, podpora: 'nie ma takiej' } })),
      ...dokument.elementy.flatMap(listaObciazen),
    ],
    policz(t) {
      const s = policzSily(t);

      if (!s.ok) {
        return null;
      }

      const oddane = [...s.sztuki.values()].flatMap(({ oddaje }) => oddaje.flatMap(({ sila: { uklad } }) => [uklad.stale, ...uklad.pola.values()]));

      return { liczby: oddane.flatMap(({ R, M, H }) => [R, M, H]), uwagi: [...s.uwagi, ...zElementow] };
    },
  };
};

const POZA = { id: 'poza', nazwa: 'Poza', dzialanie: 'A', rodzaj: 'sila', x: 500, P: 10, mimosrod: 0 } as const;

const ZERO = { id: 'zero', nazwa: 'Zero', dzialanie: 'A', rodzaj: 'liniowe', x1: 1, x2: 1, q1: 3, q2: 3, mimosrod: 0 } as const;

function zNiedzialajacymi(e: Element): Element {
  if (e.rodzaj === 'plyta') {
    return { ...e, plyta: { ...e.plyta, obciazenia: [...e.plyta.obciazenia, POZA, ZERO] } };
  }

  return e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, obciazenia: [...e.projekt.obciazenia, POZA, ZERO, { ...POZA, id: 'dobra', x: 1.2 }] } } : e;
}

const zDodatkami = (t: Teczka): Teczka => ({
  ...t,
  polaczenia: [...t.polaczenia, { id: 'poza-belka', z: { element: 'zebro', podpora: 'B' }, do: { element: 'podciag', x: 500 } }],
  elementy: t.elementy.map(zNiedzialajacymi),
});

it.each([
  ['Wrocław', wroclaw()], ['Wrocław z pasma', wroclaw({ droga: 'pasmo' })], ['Wrocław jako układ', wroclaw({ skladanie: 'uklad' })], ['hala', stropHali()],
])('strop, %s: każde połączenie i każde obciążenie elementu dochodzi do gruntu albo program o nim mówi', (_, teczka) => {
  expect(cicheElementy(badanie(zDodatkami(teczka)))).toEqual([]);
});
