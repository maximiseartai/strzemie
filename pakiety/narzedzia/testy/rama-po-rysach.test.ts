import { readFileSync } from 'node:fs';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { ugiecieRygla } from '@strzemie/edycja/ugiecie-rygla';
import { analizuj, sladObliczen, ugieciaPoLatach, type Przypadek } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { ramaPodStalym } from './ramy-stale.ts';

const odczytany = odczytajJson(z.array(z.object({ ziarno: z.number(), ugiecieMm: z.record(z.string(), z.number()) })), readFileSync(new URL('./dane/rama-po-rysach.json', import.meta.url), 'utf8'));

if (!odczytany.ok) throw new Error('Wzorzec z Pythona ma inny kształt.');

const LICZY_SIE_OD_CZESCI_GRANICY = 0.25;

const bezRys = (p: Przypadek): Przypadek => {
  const kopia = { ...p };

  delete kopia.poRysach;

  return kopia;
};

const porownane = odczytany.dane.flatMap(({ ziarno, ugiecieMm }) => {
  const u = ramaPodStalym(ziarno);

  return Object.entries(ugiecieMm).map(([id, wzorzecMm]) => {
    const { mm, granicaMm } = wymagane(ugiecieRygla(u, id), `ugięcie: ${id}`);
    const rygiel = rygielRamy(u, id);
    const sprezyste = wymagane(rygiel.sily(rygiel.poczatek), 'siły').map(bezRys);

    return { opis: `rama ${ziarno}, ${id}`, wzorzecMm, mm, granicaMm, zMomentowBezRysMm: wymagane(ugieciaPoLatach(rygiel.poczatek, sprezyste)?.[0], 'ugięcie').mm };
  });
});

const duze = porownane.filter((q) => q.wzorzecMm > LICZY_SIE_OD_CZESCI_GRANICY * q.granicaMm);

const stosunki = (co: 'mm' | 'zMomentowBezRysMm'): number[] => duze.map((q) => q[co] / q.wzorzecMm);

describe('rama po zarysowaniu, 5.4(3), wobec niezależnego rachunku w Pythonie (weryfikacja/od-zera/rama_po_rysach.py)', () => {
  it('ugięcia, które mogą zdecydować, różnią się najwyżej o 8%', () => {
    expect(duze.length).toBeGreaterThan(20);
    expect(duze.filter((q) => Math.abs(q.mm / q.wzorzecMm - 1) > 0.08)).toEqual([]);
  });

  it('małe ugięcia różnią się najwyżej o milimetr', () => {
    expect(porownane.filter((q) => !duze.includes(q) && Math.abs(q.mm - q.wzorzecMm) > 1)).toEqual([]);
  });

  it('same momenty sprężyste, bez zgodności węzłów po zarysowaniu, myliłyby się o ponad jedną czwartą', () => {
    expect(Math.min(...stosunki('zMomentowBezRysMm'))).toBeLessThan(0.75);
    expect(Math.min(...stosunki('mm'))).toBeGreaterThan(0.92);
  });
});

describe('krok obliczeń', () => {
  it('przed krzywizną stoi moment po zarysowaniu, a krzywizna jest liczona z niego', () => {
    const { poczatek, sily } = rygielRamy(ramaPodStalym(4), 'Rygiel A1');
    const w = analizuj(poczatek, undefined, wymagane(sily(poczatek), 'siły'));

    if (!w.ok) throw new Error('Rygiel się nie policzył.');

    const slad = sladObliczen(w, 'sgu-ugiecie-1');
    const [sprezysty, poRysach] = ['M', 'M_{rys}'].map((symbol) => wymagane(slad.find((k) => k.symbol === symbol), symbol));

    expect(poRysach?.punkt).toBe('5.4(3)');
    expect(Math.abs((poRysach?.wynik ?? 0) - (sprezysty?.wynik ?? 0))).toBeGreaterThan(0.5);
    expect(slad.indexOf(wymagane(poRysach, 'krok'))).toBe(slad.findIndex((k) => k.symbol === 'N') + 1);
  });
});

describe('smukłość rygla, 7.4.2, tablica 7.4N', () => {
  it.each([
    ['jednonawowa: na żadnym końcu nie ma dalszego rygla', 4, 'Rygiel A1', '1,0'],
    ['dwunawowa: rygiel idzie dalej za jednym słupem', 1, 'Rygiel A1', '1,3'],
  ])('%s', (_, ziarno, id, K) => {
    const { poczatek, sily } = rygielRamy(ramaPodStalym(ziarno), id);
    const w = analizuj(poczatek, undefined, wymagane(sily(poczatek), 'siły'));

    if (!w.ok) throw new Error('Rygiel się nie policzył.');

    expect(wymagane(sladObliczen(w, 'sgu-smuklosc-1').find((k) => k.symbol === '(l/d)_0'), 'krok').opis).toContain(`K = ${K} zależy`);
  });
});

describe('losowe ramy ze śniegiem, wiatrem i obciążeniem użytkowym', () => {
  it.each([9, 10, 11, 12, 13, 14])('rama %i: każdy rygiel ma skończone ugięcie z momentów po zarysowaniu', (ziarno) => {
    const u = losowaRama(ziarno);

    for (const { id } of u.prety.filter((p) => p.id.startsWith('Rygiel'))) {
      const w = wymagane(ugiecieRygla(u, id), id);

      expect(Number.isFinite(w.mm)).toBe(true);
      expect(w.momentyPoRysach).toBe(true);
    }
  });
});
