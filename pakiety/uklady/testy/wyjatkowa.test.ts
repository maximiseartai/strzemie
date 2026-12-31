import { describe, expect, it } from 'vitest';
import { PARAMETRY_PL, TABELA_ODDZIALYWAN } from '@strzemie/silnik';
import { miejscePreta, policzUklad, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, skrajnaWMiejscu, wykresPreta, zUklad, type Uklad } from '../src/index.ts';
import { losowaRama, wypisz } from './losowa-rama.ts';

const SILY = ['M', 'V', 'N'] as const;

const UDERZENIA = ['WYJ1', 'WYJ2'] as const;

function zUderzeniami(ziarno: number, sila: number): Uklad {
  const u = losowaRama(ziarno);

  return zUklad.parse({
    ...u, przypadki: [...u.przypadki, ...UDERZENIA.map((id) => ({ id, nazwa: 'Uderzenie', dzialanie: 'wyjatkowe' }))],
    obciazenia: [...u.obciazenia, ...UDERZENIA.map((id, i) => ({ id, przypadek: id, rodzaj: 'sila', prety: [i === 0 ? 'Słup A1' : 'Słup B1'], x: 1.2, P: sila, pochylenie: i === 0 ? 90 : -90 }))],
  });
}

function podzbiory<T>(t: readonly T[]): T[][] {
  const wynik: T[][] = [[]];

  for (const v of t) wynik.push(...wynik.map((q) => [...q, v]));

  return wynik;
}

function wyjatkowe611b(u: Uklad, czesci: readonly string[]): Record<string, number>[] {
  const psi = (id: string) => TABELA_ODDZIALYWAN[u.przypadki.find((p) => p.id === id)!.dzialanie].psi!;
  const grupy = { uzytkowe: psi('EKSP1'), snieg: psi('SN1'), wiatr: psi('WIATR1') };
  const wynik: Record<string, number>[] = [];

  for (const wiodaca of Object.keys(grupy)) for (const uderzenie of [null, ...UDERZENIA]) {
    const c = (g: keyof typeof grupy) => (g === wiodaca ? grupy[g].psi1 : grupy[g].psi2);

    for (const uzytkowe of podzbiory(czesci)) for (const snieg of [null, 'SN1', 'SN2', 'SN3']) for (const wiatr of [null, 'WIATR1', 'WIATR2']) {
      wynik.push({ STA1: 1, STA2: 1, ...Object.fromEntries(uzytkowe.map((q) => [q, c('uzytkowe')])), ...(snieg && { [snieg]: c('snieg') }), ...(wiatr && { [wiatr]: c('wiatr') }), ...(uderzenie && { [uderzenie]: 1 }) });
    }
  }

  return wynik;
}

describe('kombinacja wyjątkowa (6.11b) w obwiedni ramy', () => {
  it.each([1, 2, 3, 4, 5, 6])('losowa rama %i: tyle samo, co po wypisaniu wszystkich układów', (ziarno) => {
    const u = zUderzeniami(ziarno, 60 + 40 * ziarno);
    const r = ramaWKombinacjach(u);

    if (!r.ok) throw new Error();
    const czesci = u.obciazenia.filter((o) => o.przypadek === 'EKSP1').map((o) => o.id);

    const osobno = policzUklad({
      ...u, przypadki: [...u.przypadki.filter((p) => p.id !== 'EKSP1'), ...czesci.map((id) => ({ id, nazwa: id, dzialanie: 'B' as const }))],
      obciazenia: u.obciazenia.map((o) => (o.przypadek === 'EKSP1' ? { ...o, przypadek: o.id } : o)),
    });

    if (!osobno.ok) throw new Error();
    const { przypadki } = osobno.model.uklad;
    const kombinacje = [...wypisz(u, czesci, PARAMETRY_PL).map((k) => k.mnozniki), ...wyjatkowe611b(u, czesci)].map((m) => przypadki.map((p) => m[p.id] ?? 0));
    const nr = r.rama.model.numerPreta.get(ziarno % 2 ? 'Słup A1' : 'Rygiel A1')!;

    for (const sila of SILY) {
      const wykresy = osobno.stany.map((s) => wykresPreta(osobno, s, nr, 6));
      const { x } = wykresy[0]!;
      const wartosci = (i: number) => kombinacje.map((m) => m.reduce((s, c, k) => s + c * wykresy[k]!.sily[sila][i]!, 0));
      const wszystkie = Array.from(x.keys(), wartosci);
      const skala = Math.max(...wszystkie.flat().map(Math.abs), 1);
      x.forEach((v, i) => {
        const gdzie = miejscePreta(r, nr, v, x[i + 1] === v ? -1 : x[i - 1] === v ? 1 : i === 0 ? 1 : -1);

        for (const znak of [1, -1] as const) {
          const oczekiwana = wszystkie[i]!.reduce((a, b) => (znak * b > znak * a ? b : a));
          expect(Math.abs(skrajnaWMiejscu(r, 'sgn', sila, gdzie, znak).wartosc - oczekiwana), `${sila}, x = ${v}, znak ${znak}`).toBeLessThan(1e-7 * skala);
        }
      });
    }
  });

  it('duże uderzenie decyduje, działa jedno naraz i ze współczynnikiem 1, a w kombinacjach użytkowych go nie ma', () => {
    const r = ramaWKombinacjach(zUderzeniami(2, 900));

    if (!r.ok) throw new Error();
    const nr = r.rama.model.numerPreta.get('Słup A1')!;
    const skrajne = ([1, -1] as const).map((znak) => skladKombinacji(r, skrajnaNaPrecie(r, 'sgn', 'M', nr, znak).kombinacja));
    const uderzenia = skrajne.map((s) => s.filter((q) => q.przypadek.startsWith('WYJ')));
    expect(uderzenia.some((q) => q.length === 1)).toBe(true);

    for (const q of uderzenia) expect(q.length).toBeLessThanOrEqual(1);

    for (const q of uderzenia.flat()) expect(q.mnoznik).toBe(1);

    for (const stan of ['charakterystyczna', 'quasiStala'] as const) for (const znak of [1, -1] as const) {
      expect(skladKombinacji(r, skrajnaNaPrecie(r, stan, 'M', nr, znak).kombinacja).some((q) => q.przypadek.startsWith('WYJ'))).toBe(false);
    }
  });
});
