import { describe, expect, it } from 'vitest';
import type { IdOddzialywania } from '@strzemie/silnik';
import { klimatRamy, polozKlimat } from '@strzemie/klimat';
import { jestZKlimatu, ramaWKombinacjach, skladKombinacji, zestawienieRygli, zUklad, type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { dodajPret, dodajRozlozone, dodajSile, konce, miedzy, osadzWezel, polacz, przesunWezel, rozsun, usun, ustawKsztalt, zmienObciazenie, type Punkt } from '@strzemie/edycja/uklad';
import { dodajSchemat, jestPoprawiony, powodNieaktualnegoKlimatu, powielSchemat, usunSchemat, ustawRelacje, wrocDoPoliczonego, zmienPochodzenie, zObwiednia } from '@strzemie/edycja/schematy';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const USTAWIENIA: UstawieniaKlimatu = { wysokoscNpm: 100, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 48, rozstaw: 6 } };

const zKlimatem = (u: Uklad, ustawienia = USTAWIENIA): Uklad => {
  const r = polozKlimat(zObwiednia(u), ustawienia);

  if (!r.ok) throw new Error(r.powod);

  return r.uklad;
};

const dwuspadowa = (): Uklad => zbudujZaczatek('rama', { rozpietosc: 12, wysokosc: 5, kalenica: 1.6, podstawa: 'utwierdzona', snieg: 20, wiatr: 3 });

const wartosc = (u: Uklad, przypadek: string): number[] => u.obciazenia.flatMap((o) => (o.przypadek === przypadek && o.rodzaj === 'liniowe' ? [o.q1] : []));

const p = (x: number, y: number): Punkt => ({ x, y, z: 0 });

const sn2 = (u: Uklad) => u.przypadki.find((q) => q.id === 'SN2')!;

const ileWWietrze1 = (u: Uklad) => u.obciazenia.filter((o) => o.przypadek === 'WIATR1').length;

const losowe = (ziarno: number) => {
  let a = ziarno * 2654435761;

  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('śnieg i wiatr idą za ramą', () => {
  const u = zKlimatem(dwuspadowa());
  const kalenica = u.wezly.reduce((a, b) => (b.y > a.y ? b : a));

  it('kalenica w ręku zmienia spadek, a z nim obciążenie, w tej samej zmianie', () => {
    const po = zUklad.parse(przesunWezel(u, kalenica.id, p(6, 9)));
    const wprost = klimatRamy(po, po.klimat!);

    if (!wprost.ok) throw new Error();
    expect(wprost.dane.hala.dach).toMatchObject({ rodzaj: 'dwuspadowy', spadek: expect.closeTo((Math.atan(4 / 6) * 180) / Math.PI, 6) });
    expect(new Map(po.obciazenia.map((o) => [o.id, o]))).toEqual(new Map(wprost.obciazenia.map((o) => [o.id, o])));
    expect(wartosc(po, 'WIATR1')).not.toEqual(wartosc(u, 'WIATR1'));
  });

  it('obciążenie poprawione ręką zostaje, jest oznaczone i da się do policzonego wrócić', () => {
    const poprawiane = u.obciazenia.find((o) => o.przypadek === 'SN2')!;
    const reka = zUklad.parse(zmienObciazenie(u, poprawiane.id, (o) => ({ ...o, q1: 9, q2: 9 }) as typeof o));
    expect(jestPoprawiony(reka, sn2(reka))).toBe(true);
    expect(jestPoprawiony(u, sn2(u))).toBe(false);
    const wyzsza = przesunWezel(reka, kalenica.id, p(6, 9));
    expect(wartosc(wyzsza, 'SN2')).toContain(9);
    expect(wartosc(wrocDoPoliczonego(reka, 'SN2'), 'SN2')).toEqual(wartosc(u, 'SN2'));
  });

  it('każda droga zmiany obciążenia odbiera schemat programowi, więc następna zmiana ramy jej nie cofnie', () => {
    const o = u.obciazenia.find((q) => q.przypadek === 'WIATR1')!;
    const rygiel = u.prety.find((q) => q.od === kalenica.id || q.do === kalenica.id)!.id;

    const drogi = {
      usunięcie: usun(u, new Set([o.id])), dołożenie: dodajRozlozone(u, rygiel, 2, 'dol', 'WIATR1').u, siła: dodajSile(u, { wezel: kalenica.id }, 5, 'dol', 'WIATR1').u,
      przeniesienie: zmienObciazenie(u, u.obciazenia.find((q) => q.przypadek === 'WIATR2')!.id, (q) => ({ ...q, przypadek: 'WIATR1' })),
      pochodzenie: zmienPochodzenie(u, 'WIATR1', 'snieg'),
      'zmiana w otwartym ryglu': (() => {
        const r = otwartyPret(u, rygiel);

        return r.doUkladu({ ...r.poczatek, obciazenia: r.poczatek.obciazenia.map((q) => (q.rodzaj === 'liniowe' && u.obciazenia.find((k) => k.id === q.id)?.przypadek === 'WIATR1' ? { ...q, q1: 7, q2: 7 } : q)) });
      })(),
    } satisfies Record<string, Uklad>;

    for (const [co, k] of Object.entries(drogi)) {
      expect(jestZKlimatu(k.przypadki.find((q) => q.id === 'WIATR1')!), co).toBe(false);
      expect(ileWWietrze1(przesunWezel(zUklad.parse(k), kalenica.id, p(6, 9))), co).toBe(ileWWietrze1(k));
    }
  });

  it('usunięty układ nie wraca, a dach spoza normy zostawia ostatnie obciążenia i mówi dlaczego', () => {
    const bez = usunSchemat(u, 'WIATR3');
    expect(przesunWezel(bez, kalenica.id, p(6, 9)).przypadki.some((q) => q.id === 'WIATR3')).toBe(false);
    const krzywa = przesunWezel(u, kalenica.id, p(4, 7));
    expect(powodNieaktualnegoKlimatu(u)).toBeNull();
    expect(powodNieaktualnegoKlimatu(krzywa)).toContain('kalenicą w środku');
    expect(wartosc(krzywa, 'WIATR1')).toEqual(wartosc(u, 'WIATR1'));
  });

  it('w zestawieniu jest jeden rygiel na połać i w każdej liczbie najwyżej jeden śnieg i jeden wiatr', () => {
    const podzielona = polacz(u, { miejsce: miedzy(...konce(u, u.prety.find((q) => q.do === kalenica.id && q.od !== kalenica.id)!), 0.4) });
    const r = ramaWKombinacjach(podzielona);

    if (!r.ok) throw new Error();
    const rygle = zestawienieRygli(r);
    expect(rygle).toHaveLength(2);

    for (const w of rygle) for (const k of [w.ML, w.MP, w.Mmax, w.VL, w.VP]) {
      const ids = skladKombinacji(r, k.kombinacja).map((s) => s.przypadek);
      expect(ids.filter((q) => q.startsWith('SN')).length).toBeLessThanOrEqual(1);
      expect(ids.filter((q) => q.startsWith('WIATR')).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('dowolna kolejność zmian zostawia dobry dokument', () => {
  const POCHODZENIA: readonly IdOddzialywania[] = ['G', 'B', 'snieg', 'sniegGory', 'wiatr', 'temperatura', 'wyjatkowe'];

  it.each(Array.from({ length: 60 }, (_, i) => i + 1))('ziarno %i', (ziarno) => {
    const los = losowe(ziarno);
    const z = <T>(t: readonly T[]): T => t[Math.floor(los() * t.length)]!;

    const zmiany = {
      'nowy schemat': (u) => dodajSchemat(u, z(POCHODZENIA)).u, powielenie: (u) => powielSchemat(u, z(u.przypadki).id).u,
      'usunięcie schematu': (u) => usunSchemat(u, z(u.przypadki).id), pochodzenie: (u) => zmienPochodzenie(u, z(u.przypadki.filter((q) => !q.ciezarWlasny)).id, z(POCHODZENIA)),
      relacja: (u) => {
        const d = z(u.przypadki).dzialanie;

        return d === 'G' ? u : ustawRelacje(u, d, los() < 0.5);
      },
      klimat: (u) => {
        const r = polozKlimat(u, { ...USTAWIENIA, wysokoscNpm: z([50, 400, 1200]), snieg: { strefa: z([1, 2, 3, 4, 5] as const), teren: 'normalny' }, hala: { dlugosc: 48, rozstaw: 6, ...(los() < 0.3 && { attyka: 0.6 }) } });

        return r.ok ? r.uklad : u;
      },
      obciążenie: (u) => dodajRozlozone(u, z(u.prety).id, 5, 'dol', z(u.przypadki.filter((q) => !q.ciezarWlasny))?.id).u,
      'zmiana obciążenia': (u) => (u.obciazenia.length ? zmienObciazenie(u, z(u.obciazenia).id, (o) => (o.rodzaj === 'liniowe' ? { ...o, q1: 3, q2: 3 } : o)) : u),
      'usunięcie obciążenia': (u) => (u.obciazenia.length ? usun(u, new Set([z(u.obciazenia).id])) : u),
      'węzeł na pręcie': (u) => polacz(u, { miejsce: miedzy(...konce(u, z(u.prety)), 0.2 + 0.6 * los()) }), wymiar: (u) => rozsun(u, z(['x', 'y'] as const), 0, 2 + 6 * los()),
      węzeł: (u) => {
        const w = z(u.wezly.filter((q) => !q.podpora));

        return osadzWezel(przesunWezel(u, w.id, p(w.x + los() - 0.5, w.y + los())), w.id);
      },
      przekrój: (u) => ustawKsztalt(u, new Set([z(u.prety).id]), { ksztalt: 'prostokat', b: 300, h: z([400, 500, 600]) }),
      pręt: (u) => {
        const [a, b] = [z(u.wezly), z(u.wezly)];

        return a === b ? u : dodajPret(u, a, b).u;
      },
      zbrojenie: (u) => {
        const q = u.prety.find((k) => { try { return otwartyPret(u, k.id) !== null; } catch { return false; } });

        if (!q) return u;
        const o = otwartyPret(u, q.id);

        return o.doUkladu({ ...o.poczatek, zbrojenie: { ...o.poczatek.zbrojenie, otulina: 40 } });
      },
    } satisfies Record<string, (u: Uklad) => Uklad>;

    let u = zKlimatem(dwuspadowa());
    const slad: string[] = [];

    for (let i = 0; i < 30; i++) {
      const [nazwa, zmien] = z(Object.entries(zmiany));
      slad.push(nazwa);
      u = zmien(u);
      const wynik = zUklad.safeParse(u);

      if (!wynik.success) throw new Error(`${slad.join(' → ')}: ${wynik.error.issues.map((q) => q.message).slice(0, 3).join(' ')}`);
    }
  });
});
