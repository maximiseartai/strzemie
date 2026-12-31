import { describe, expect, it } from 'vitest';
import { polowyPlyty, stropHali, type Teczka } from '../src/index.ts';

const bezPolaczen = (t: Teczka): Teczka => ({ ...t, polaczenia: [] });

describe('połowa światła do następnej belki, z połączeń stropu', () => {
  it('żebra co 2,25 m i 250 mm szerokie: (2250 − 250) / 2 z obu stron', () => { expect(polowyPlyty(stropHali(), 'zebro')).toEqual({ lewa: 1000, prawa: 1000 }); });

  it('podciąg między żebrami o przęsłach 6,625 i 7,00 m: każda strona inna', () => { expect(polowyPlyty(stropHali(), 'podciag')).toEqual({ lewa: 3137.5, prawa: 3325 }); });

  it('drugi podciąg widzi te przęsła od drugiej strony', () => { expect(polowyPlyty(stropHali(), 'podciag', 1)).toEqual({ lewa: 3325, prawa: 3137.5 }); });

  it('bez płyty na belce nie wiadomo, a słup półki nie ma', () => {
    expect(polowyPlyty(bezPolaczen(stropHali()), 'zebro')).toBeNull();
    expect(polowyPlyty(stropHali(), 'slup')).toBeNull();
  });
});
