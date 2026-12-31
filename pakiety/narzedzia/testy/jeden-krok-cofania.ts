import { describe, expect, it } from 'vitest';

import { nowyDokument, type RodzajNowego } from '../src/nowy.ts';
import { OPISY, type RodzajOpisu } from '../src/rodzaje/schematy.ts';

import { bezSladu, rozmowa } from './pomoc.ts';

const NOWY: Record<RodzajOpisu, RodzajNowego> = { belka: 'belka', 'belka stalowa': 'belka_stalowa', konstrukcja: 'rama_pietrowa', słup: 'slup', stopa: 'stopa', strop: 'strop', ściana: 'sciana', płyta: 'plyta' };

export const jestPowierzchnia = (rodzaj: RodzajOpisu): boolean => rodzaj === 'ściana' || rodzaj === 'płyta';

export function przykladyToJedenKrokCofania(ktore: (rodzaj: RodzajOpisu) => boolean): void {
  describe.each((Object.entries(OPISY) as [RodzajOpisu, (typeof OPISY)[RodzajOpisu]][]).filter(([rodzaj]) => ktore(rodzaj)))('przykłady z opisu: %s', (rodzaj, { przyklady }) => {
    it.each(przyklady.map((p) => [JSON.stringify(p), p] as const))('%s to dokładnie jeden krok cofania', async (_, przyklad) => {
      const k = rozmowa(nowyDokument(NOWY[rodzaj], {}, undefined));
      const przed = bezSladu(k.okno.tresc());
      const { element: _e, ...bez } = przyklad;
      const dzialanie = rodzaj === 'konstrukcja' ? JSON.parse(JSON.stringify(przyklad).replaceAll('BC', 'DE')) : przyklad;
      const w = await k.zmien(dzialanie);
      expect(w.zmieniono, JSON.stringify(bez)).toBe(true);
      expect(k.okno.krokow()).toBe(1);
      expect(bezSladu(k.okno.tresc())).not.toEqual(przed);
      expect(k.okno.tresc().agent).toMatchObject([{ kto: 'Test' }]);
      const cofniete = await k.zmien({ co: 'cofnij' });
      expect(cofniete.po).toEqual(w.przed);
      expect(bezSladu(k.okno.tresc())).toEqual(przed);
      expect(k.okno.krokow()).toBe(0);
    });
  });
}
