import { describe, expect, it } from 'vitest';

import { dobierzStrop, stropHali, zTeczka, type Element, type Teczka } from '../src/index.ts';

import { wroclaw } from './pomoc.ts';
import { jaki, poZapisie, stany, zeSlupem, zMomentem } from './slup-i-stopa-pomoc.ts';

function wymiar(e: Element) {
  switch (e.rodzaj) {
    case 'plyta':
      return e.plyta.grubosc;
    case 'belka':
      return e.projekt.przekroj;
    case 'slup':
      return e.slup.przekroj;
    case 'stopa':
      return [e.stopa.B, e.stopa.L, e.stopa.wysokosc];
    default:
      return e satisfies never;
  }
}

const wymiary = (t: Teczka) => t.elementy.map(wymiar);

const WSZYSTKO = { plyta: 'policzony', zebro: 'policzony', podciag: 'policzony', slup: 'policzony', stopa: 'policzony' };

const zaCienkiSlup = (): Teczka => zeSlupem(stropHali(), { przekroj: { ksztalt: 'prostokat', b: 200, h: 200 } });

describe('dobór od płyty po stopę', () => {
  it('same pręty nie ruszają żadnego wymiaru, a stopa, której grunt nie uniesie, zostaje przekroczona', () => {
    const t = dobierzStrop(zMomentem, 'prety');

    expect(wymiary(t)).toEqual(wymiary(zMomentem));
    expect(stany(t)).toMatchObject({ slup: 'policzony', stopa: 'przekroczony' });
  });

  it('z wymiarami spełnione jest wszystko, a strop bez momentu dostaje kwadratową stopę', () => {
    const t = dobierzStrop(wroclaw(), 'wymiaryIPrety');

    expect(stany(t)).toEqual(WSZYSTKO);
    expect(wymiary(t).slice(0, 4), 'płytę, żebro, podciąg i słup ratują same pręty').toEqual(wymiary(wroclaw()).slice(0, 4));

    const { B, L } = jaki(t, 'stopa', 'stopa').stopa;

    expect(B).toBe(L);
    expect(zTeczka.parse(poZapisie(t))).toEqual(t);
  });

  it('za cienki słup rośnie, a stopa liczy się już z jego nowym przekrojem', () => {
    const t = dobierzStrop(zaCienkiSlup(), 'wymiaryIPrety');

    expect(jaki(t, 'slup', 'slup').slup.przekroj).toMatchObject({ ksztalt: 'prostokat', b: 250, h: 250 });
    expect(stany(t)).toEqual(WSZYSTKO);
    expect(stany(dobierzStrop(zaCienkiSlup(), 'prety')), 'prętami nie da się go uratować, więc nie wytrzyma, a nie „trzeba dobrać pręty”').toMatchObject({ slup: 'przekroczony' });
  });
});
