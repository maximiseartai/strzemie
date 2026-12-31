import { jestZKlimatu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const HALA = { dlugosc: 48, rozstaw: 6 };

const wKrakowie = { co: 'dodaj', rodzaj: 'klimat', dane: { miejscowosc: 'Kraków', hala: HALA } };

async function zKlimatem() {
  const k = rozmowa(nowyDokument('rama', {}, undefined));
  const w = await k.zmien(wKrakowie);
  const uklad = () => k.okno.tresc() as Uklad;
  const zKlimatu = () => uklad().obciazenia.filter((o) => uklad().przypadki.some((p) => p.id === o.przypadek && jestZKlimatu(p)));

  return { ...k, w, uklad, zKlimatu };
}

describe('śnieg i wiatr na ramie', () => {
  it('z samej miejscowości i hali powstają schematy, a drugi układ śniegu wyklucza się z pierwszym', async () => {
    const { w, uklad, zKlimatu, wolaj } = await zKlimatem();
    expect(w.zmiany).toEqual(['dodano śnieg i wiatr']);
    expect(uklad()).toMatchObject({ klimat: { miejscowosc: 'Kraków', snieg: { strefa: 3 }, hala: HALA }, obwiednia: expect.anything() });
    expect(zKlimatu().length).toBeGreaterThan(3);
    const schematy = (await wolaj('stan')).dane.schematy as string[];
    expect(schematy.filter((s) => /^SN\d.*policzony z klimatu/.test(s)).length).toBeGreaterThan(0);
    expect(schematy.filter((s) => /^WIATR\d.*naraz działa jeden/.test(s)).length).toBeGreaterThan(1);
    const { kroki } = await wolaj('policz', { pytanie: { o: 'kroki', zrodlo: 'snieg' } });
    expect(kroki!.some((q) => /1991-1-3|5\.\d/.test(q.punkt))).toBe(true);
  });
  it('stan ramy z klimatem mieści się w 8 KB, a wymienia każde obciążenie po id', async () => {
    const { wolaj, zKlimatu } = await zKlimatem();
    const stan = await wolaj('stan');
    expect(JSON.stringify(stan).length).toBeLessThanOrEqual(8 * 1024);
    const wymienione = stan.czesci.map((c) => c.co).join(' ');
    expect(zKlimatu().filter((o) => !wymienione.includes(o.id))).toEqual([]);
  });
  it('obciążenie policzone z klimatu, które zmieni agent, zostaje zmienione, a schemat przestaje się przeliczać', async () => {
    const { uklad, zKlimatu, zmien } = await zKlimatem();
    const o = zKlimatu().find((q) => 'q1' in q)!;
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: 'nazwa', wartosc: 'Hala' }, { co: 'ustaw', gdzie: `obciazenia.${o.id}.q1`, wartosc: 99 });
    expect(uklad().obciazenia.find((q) => q.id === o.id)).toMatchObject({ q1: 99 });
    expect(zmiany).toEqual(expect.arrayContaining([expect.stringMatching(/wartość na początku [\d,]+ → 99 kN\/m$/)]));
    expect(jestZKlimatu(uklad().przypadki.find((p) => p.id === o.przypadek)!)).toBe(false);
    await zmien({ co: 'ustaw', gdzie: 'klimat.hala.rozstaw', wartosc: 5 });
    expect(uklad().obciazenia.find((q) => q.id === o.id)).toMatchObject({ q1: 99 });
  });
  it('inny rozstaw przelicza schematy, a null zdejmuje klimat', async () => {
    const { uklad, zKlimatu, zmien } = await zKlimatem();
    const q = () => zKlimatu().flatMap((o) => ('q1' in o ? [o.q1] : []));
    const przed = q();
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: 'klimat.hala.rozstaw', wartosc: 3 });
    expect(zmiany).toEqual(['rozstaw ram hali 6 → 3 m']);
    expect(q()[0]!).toBeCloseTo(przed[0]! / 2, 2);
    await zmien({ co: 'ustaw', gdzie: 'klimat', wartosc: null });
    expect(uklad().klimat).toBeUndefined();
    expect(zKlimatu()).toEqual([]);
  });
  it('nieznana miejscowość i kratownica bez dachu hali kończą się zdaniem, co dalej', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ ...wKrakowie, dane: { miejscowosc: 'Bąblin' } }] })).toMatch(/nie zna klimatu miejscowości „Bąblin”\. Zna: „Biała Podlaska/);
    const luk = rozmowa(nowyDokument('ruszt', {}, undefined));
    expect(await luk.blad('zmien', { wersja: await luk.wersja(), dzialania: [wKrakowie] })).toMatch(/nie położono/);
  });
});
