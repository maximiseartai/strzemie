import { NORMY } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { nowyDokument, type RodzajNowego } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const ZNAKI: readonly string[] = Object.values(NORMY).map((n) => n.znak);

const ZELBET = 'PN-EN 1992-1-1:2008';

const STAL = 'PN-EN 1993-1-1:2006';

const GRUNT = 'PN-EN 1997-1:2008';

const SRODNIKI = 'PN-EN 1993-1-5:2008';

const Z_NORMA = [['belka', [ZELBET]], ['belka_stalowa', [STAL, SRODNIKI]], ['slup', [ZELBET]], ['stopa', [ZELBET, GRUNT]], ['strop', [ZELBET]]] as const satisfies readonly (readonly [RodzajNowego, readonly string[]])[];

describe.each(Z_NORMA)('%s: norma z wydaniem', (rodzaj, normy) => {
  it('stoi przy każdym warunku i kroku, a wycofana mówi, do kiedy wolno ją stosować', async () => {
    const k = rozmowa(nowyDokument(rodzaj, {}, undefined));
    const { warunki, normy: statusy } = await k.wolaj('policz', { pytanie: { o: 'warunki' } });
    expect(new Set(warunki!.filter((w) => ZNAKI.includes(w.norma)).map((w) => w.norma))).toEqual(new Set(normy));
    expect(warunki!.filter((w) => w.norma === 'źródło nieznane').map((w) => w.zrodlo)).toEqual([]);
    expect(statusy).toEqual([expect.stringMatching(/: wycofana .*dopuszczalna do/)]);
    expect(statusy![0]!.startsWith(normy[0])).toBe(true);

    for (const { zrodlo } of warunki!.slice(0, 3)) {
      const { kroki } = await k.wolaj('policz', { pytanie: { o: 'kroki', zrodlo } });
      expect(kroki!.filter((q) => q.norma === '' || q.norma === 'źródło nieznane').map((q) => `${zrodlo}: ${q.symbol} ${q.punkt}`)).toEqual([]);
    }
  });
});

it('śnieg i wiatr mają swoje normy, a statyka mówi, że to mechanika', async () => {
  const k = rozmowa(nowyDokument('rama', {}, undefined));
  await k.zmien({ co: 'dodaj', rodzaj: 'klimat', dane: { miejscowosc: 'Kraków', hala: { dlugosc: 48, rozstaw: 6 } } });
  const normy = async (zrodlo: string) => new Set((await k.wolaj('policz', { pytanie: { o: 'kroki', zrodlo } })).kroki!.map((q) => q.norma));
  expect(await normy('snieg')).toContain('PN-EN 1991-1-3:2005');
  expect(await normy('wiatr')).toContain('PN-EN 1991-1-4:2008');
  const { kroki } = await k.wolaj('policz', { pytanie: { o: 'mechanika' } });
  expect(kroki!.some((q) => q.norma === 'mechanika')).toBe(true);
});
