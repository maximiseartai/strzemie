import { describe, expect, it } from 'vitest';
import { jestZKlimatu, ramaPortalowa, ramaWielopietrowa, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, wstawWezel, zRelacja, zUklad, type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';
import { klimatRamy, MIASTA, polozKlimat, usunKlimat, zKlimatem } from '../src/index.ts';

const USTAWIENIA: UstawieniaKlimatu = { wysokoscNpm: 100, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 60, rozstaw: 6 } };

const portal = (kalenica: number, wysokosc = 6): Uklad => ramaPortalowa({ rozpietosc: 18, wysokosc, kalenica, podstawa: 'utwierdzona', snieg: 6, wiatr: 3 });

const polozony = (u: Uklad, ustawienia = USTAWIENIA): Uklad => {
  const r = polozKlimat(u, ustawienia);

  if (!r.ok) throw new Error(r.powod);

  return zUklad.parse(r.uklad);
};

const ids = (u: Uklad, od: string) => u.przypadki.filter((p) => p.id.startsWith(od)).map((p) => p.id);

const obciazeniaPrzypadku = (u: Uklad, id: string) => u.obciazenia.filter((o) => o.przypadek === id);

const najwiekszy = (u: Uklad, id: string) => Math.max(...obciazeniaPrzypadku(u, id).map((o) => (o.rodzaj === 'liniowe' ? o.q1 : 0)));

const zWezlem = (u: Uklad, id: string, y: number): Uklad => ({ ...u, wezly: u.wezly.map((w) => (w.id === id ? { ...w, y } : w)) });

describe('położenie na ramie', () => {
  it('zastępuje śnieg i wiatr, które były, a resztę zostawia', () => {
    const u = polozony(portal(2));
    expect(u.przypadki.map((p) => p.id).slice(0, 4)).toEqual(['ciezar', 'SN1', 'SN2', 'SN3']);
    expect(ids(u, 'WIATR').length).toBeGreaterThan(8);
    expect(u.obciazenia.some((o) => o.przypadek === 'snieg' || o.przypadek === 'wiatr')).toBe(false);
    expect(u.przypadki.filter((p) => p.id !== 'ciezar').every(jestZKlimatu)).toBe(true);
    expect(usunKlimat(u).przypadki.map((p) => p.id)).toEqual(['ciezar']);
  });

  it('w żadnym miejscu ramy i w żadnej kombinacji nie działają dwa śniegi ani dwa wiatry', () => {
    for (const u of [polozony(portal(2)), polozony(portal(0)), polozony(ramaWielopietrowa({ przesla: 3, rozpietosc: 6, pietra: 2, wysokosc: 4, ramy: 1, rozstaw: 6, uzytkowe: 10, wiatr: 5 }))]) {
      const r = ramaWKombinacjach(u);

      if (!r.ok) throw new Error();
      const razem = new Set<string>();

      for (const { nr } of r.rama.model.prety) for (const sila of ['M', 'V', 'N'] as const) for (const znak of [1, -1] as const) {
        const dziala = skladKombinacji(r, skrajnaNaPrecie(r, 'sgn', sila, nr, znak).kombinacja).filter((s) => /^(SN|WIATR)/.test(s.przypadek));

        for (const od of ['SN', 'WIATR']) expect(dziala.filter((s) => s.przypadek.startsWith(od)).length).toBeLessThanOrEqual(1);

        for (const s of dziala) { expect(s.prety).toBeNull(); razem.add(s.przypadek); }
      }

      expect([...razem].filter((id) => id.startsWith('SN')).length).toBeGreaterThan(0);
      expect([...razem].filter((id) => id.startsWith('WIATR')).length).toBeGreaterThan(1);
    }
  });

  it('hala za wysoka na wiatr dostaje śnieg, a swój dotychczasowy wiatr zachowuje', () => {
    const u = polozony(portal(0, 16));
    expect(ids(u, 'SN')).toEqual(['SN1']);
    expect(ids(u, 'WIATR')).toEqual([]);
    expect(obciazeniaPrzypadku(u, 'wiatr')).toHaveLength(1);
  });

  it('czego nie da się policzyć, to mówi i ramy nie rusza', () => {
    expect(polozKlimat(portal(2), { ...USTAWIENIA, hala: { dlugosc: 5, rozstaw: 6 } })).toMatchObject({ ok: false, powod: expect.stringContaining('Ramy stoją dalej') });
    expect(polozKlimat(ramaWielopietrowa({ przesla: 1, rozpietosc: 6, pietra: 1, wysokosc: 4, ramy: 2, rozstaw: 6, uzytkowe: 1, wiatr: 1 }), USTAWIENIA)).toMatchObject({ ok: false, powod: expect.stringContaining('przestrzenna') });
  });
});

describe('rama się zmienia, a śnieg i wiatr za nią', () => {
  const u = polozony(portal(2));

  it('po każdej zmianie rama ma dokładnie to, co dałoby położenie od nowa', () => {
    const zmiany: Uklad[] = [zWezlem(u, 'K', 9), zWezlem(u, 'K', 7), wstawWezel(u, 'Rygiel lewy', 3, 'X'), { ...u, klimat: { ...USTAWIENIA, snieg: { strefa: 3, teren: 'osloniety' } } }, { ...u, klimat: { ...USTAWIENIA, wysokoscNpm: 1300, snieg: { strefa: 5, teren: 'normalny' } } }];

    for (const zmieniony of zmiany) {
      const po = zUklad.parse(zKlimatem(zmieniony));
      const odNowa = polozony(usunKlimat(zmieniony), zmieniony.klimat!);
      expect(po.przypadki).toEqual(odNowa.przypadki);
      expect(new Map(po.obciazenia.map((o) => [o.id, o]))).toEqual(new Map(odNowa.obciazenia.map((o) => [o.id, o])));
      expect(zKlimatem(po)).toEqual(po);
    }
  });

  it('układ poprawiony ręką i układ usunięty nie wracają same', () => {
    const wlasny: Uklad = {
      ...u, klimat: { ...u.klimat!, pominiete: ['WIATR2'] }, przypadki: u.przypadki.filter((p) => p.id !== 'WIATR2').map((p) => (p.id === 'SN2' ? zRelacja({ id: p.id, nazwa: p.nazwa }, 'snieg', { grupa: 'snieg' }) : p)),
      obciazenia: u.obciazenia.filter((o) => o.przypadek !== 'WIATR2').map((o) => (o.przypadek === 'SN2' && o.rodzaj === 'liniowe' ? { ...o, q1: 9, q2: 9 } : o)),
    };

    const po = zUklad.parse(zKlimatem(zWezlem(wlasny, 'K', 9)));
    expect(obciazeniaPrzypadku(po, 'SN2').every((o) => o.rodzaj === 'liniowe' && o.q1 === 9)).toBe(true);
    expect(ids(po, 'WIATR')).not.toContain('WIATR2');
    expect(obciazeniaPrzypadku(po, 'SN1')).not.toEqual([]);
  });

  it('relacja zmieniona przez użytkownika zostaje', () => {
    const dowolnie: Uklad = { ...u, przypadki: u.przypadki.map((p) => (p.dzialanie === 'wiatr' ? zRelacja(p, 'wiatr', { dowolnie: true }) : p)) };
    const po = zUklad.parse(zKlimatem(zWezlem(dowolnie, 'K', 9)));
    expect(po.przypadki.filter((p) => p.dzialanie === 'wiatr').every((p) => p.grupa === undefined)).toBe(true);
    expect(po.przypadki.filter((p) => p.dzialanie === 'snieg').every((p) => p.grupa === 'snieg')).toBe(true);
  });

  it('dach, którego program nie zna, zostawia ostatnie obciążenia i mówi dlaczego', () => {
    const krzywy: Uklad = { ...u, wezly: u.wezly.map((w) => (w.id === 'K' ? { ...w, x: 6 } : w)) };
    expect(zKlimatem(krzywy)).toBe(krzywy);
    expect(klimatRamy(krzywy, krzywy.klimat!)).toMatchObject({ ok: false, powod: expect.stringContaining('kalenicą w środku') });
  });
});

describe('wartości własne', () => {
  it('własny śnieg na gruncie i własne ciśnienie wchodzą do obciążeń proporcjonalnie i mówią o tym w krokach', () => {
    const [zNormy, wlasne] = [polozony(portal(2)), polozony(portal(2), { ...USTAWIENIA, snieg: { ...USTAWIENIA.snieg, wlasneSk: 1.8 }, wiatr: { ...USTAWIENIA.wiatr, wlasneQp: 1.2 } })];
    expect(najwiekszy(wlasne, 'SN1') / najwiekszy(zNormy, 'SN1')).toBeCloseTo(1.8 / 0.9, 9);
    const k = klimatRamy(wlasne, wlasne.klimat!);

    if (!k.ok || !k.snieg.ok || !k.wiatr.ok) throw new Error();
    const krok = (symbol: string) => [k.snieg, k.wiatr].flatMap((c) => (c.ok ? c.rozdzialy : [])).flatMap((r) => r.kroki).find((q) => q.symbol === symbol)!;
    expect([krok('s_k').wynik, krok('q_p(z_e)').wynik]).toEqual([1.8, 1.2]);
    expect(krok('s_k').opis + krok('q_p(z_e)').opis).toMatch(/własna.*własna/);
  });
});

describe('miasta', () => {
  it('każde ma strefy z obu map, własną nazwę i wysokość, przy której śnieg i wiatr da się policzyć', () => {
    expect(new Set(MIASTA.map((m) => m.nazwa)).size).toBe(MIASTA.length);

    for (const m of MIASTA) {
      const u = polozony(portal(2), { ...USTAWIENIA, miejscowosc: m.nazwa, wysokoscNpm: m.stacjaNpm, snieg: { strefa: m.snieg, teren: 'normalny' }, wiatr: { strefa: m.wiatr, teren: 'III' } });
      expect(ids(u, 'WIATR').length, m.nazwa).toBeGreaterThan(8);
    }
  });
  it('miast, które na mapie leżą za blisko granicy stref, na liście nie ma', () => {
    for (const nazwa of ['Szczecin', 'Opole', 'Rzeszów', 'Koszalin', 'Bydgoszcz', 'Radom', 'Elbląg']) expect(MIASTA.some((m) => m.nazwa === nazwa), nazwa).toBe(false);
  });
});
