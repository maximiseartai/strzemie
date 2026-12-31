import { describe, expect, test } from 'vitest';
import { policzUklad, ramaPortalowa, ramaWielopietrowa, zUklad, type Uklad } from '@strzemie/uklady';
import { halaZRamy, naRame, policzKlimat, type DaneHali, type Schemat } from '../src/index.ts';
import { hala, policzone } from './pomoc.ts';

const portal = (kalenica: number) => ramaPortalowa({ rozpietosc: 18, wysokosc: 6, kalenica, podstawa: 'utwierdzona', snieg: 1, wiatr: 1 });
/** Zamienia obciążenia ramy na schematy klimatyczne i pilnuje, że dokument dalej jest ważny. */
function obciazona(u: Uklad, dane: DaneHali): { uklad: Uklad; schematy: Schemat[] } {
  const { snieg, wiatr } = policzKlimat(dane);
  const schematy = [...policzone(snieg).schematy, ...(wiatr.ok ? wiatr.schematy : [])];
  const r = naRame(schematy, dane.hala, u);
  if (!r.ok) throw new Error(r.powod);
  return { uklad: zUklad.parse({ ...u, przypadki: r.przypadki, obciazenia: r.obciazenia }), schematy };
}
/** Suma reakcji w poziomie i w pionie dla każdego przypadku. */
function reakcje(u: Uklad): Record<string, [number, number]> {
  const wynik = policzUklad(u);
  if (!wynik.ok) throw new Error(wynik.uwagi.map((q) => q.tresc).join(' '));
  expect(wynik.uwagi).toEqual([]);
  return Object.fromEntries(wynik.stany.map((s, i) => [u.przypadki[i]!.id, [0, 1].map((k) => s.reakcje.reduce((r, v, j) => (j % 6 === k ? r + v : r), 0)) as [number, number]]));
}
/** To samo z samych pasm: ciśnienie razy długość, rzutowane na poziom i pion. Wiatr na połaci działa prostopadle do niej, więc w pionie liczy się jej rzut. */
function wypadkowa(s: Schemat, d: number, tg: number): [number, number] {
  let [H, V] = [0, 0];
  for (const p of s.pasma) {
    const Q = ((p.q1 + p.q2) / 2) * (p.do - p.od);
    if (p.powierzchnia === 'scianaLewa') H += Q;
    else if (p.powierzchnia === 'scianaPrawa') H -= Q;
    else {
      V += Q;
      // Wiatr na lewej połaci pcha w prawo, a na prawej w lewo. Pasmo może leżeć na obu.
      if (s.grupa === 'wiatr') H += p.q1 * tg * (Math.min(p.do, d / 2) - Math.min(p.od, d / 2) - Math.max(p.do, d / 2) + Math.max(p.od, d / 2));
    }
  }
  return [H, V];
}

describe('wymiary hali z ramy', () => {
  test('rama portalowa: płaska i dwuspadowa', () => {
    expect(halaZRamy(portal(0))).toMatchObject({ ok: true, hala: { rozpietosc: 18, okap: 6, dach: { rodzaj: 'plaski' } } });
    expect(halaZRamy(portal(2))).toMatchObject({ ok: true, hala: { okap: 6, dach: { rodzaj: 'dwuspadowy', spadek: expect.closeTo((Math.atan(2 / 9) * 180) / Math.PI, 9) } } });
  });

  test('jednospadowa, z niższym okapem po właściwej stronie', () => {
    const u = portal(0);
    const wyzszy = { ...u, wezly: u.wezly.map((w) => (w.id === 'B1' ? { ...w, y: 7 } : w)) };
    expect(halaZRamy(wyzszy)).toMatchObject({ ok: true, hala: { okap: 6, dach: { rodzaj: 'jednospadowy', wyzej: 'prawa' } } });
  });

  test('rama z piętrami i słupami w środku: ściany to skrajne słupy, a dach najwyższe rygle', () => {
    const r = halaZRamy(ramaWielopietrowa({ przesla: 3, rozpietosc: 6, pietra: 2, wysokosc: 4, ramy: 1, rozstaw: 6, uzytkowe: 1, wiatr: 1 }));
    if (!r.ok) throw new Error(r.powod);
    expect(r.hala).toMatchObject({ rozpietosc: 18, okap: 8, dach: { rodzaj: 'plaski' } });
    expect(r.prety.scianaPrawa.map((p) => p.id)).toEqual(['Słup D1', 'Słup D2']);
    expect(r.prety.dach.map((p) => p.id)).toEqual(['Rygiel AB2', 'Rygiel BC2', 'Rygiel CD2']);
  });

  test('czego nie rozpoznaje, to nazywa', () => {
    const u = portal(2);
    const krzywa = { ...u, wezly: u.wezly.map((w) => (w.id === 'K' ? { ...w, x: 6 } : w)) };
    expect(halaZRamy(krzywa)).toMatchObject({ ok: false, powod: expect.stringContaining('kalenicą w środku') });
    expect(halaZRamy({ ...u, prety: u.prety.filter((p) => p.id !== 'Rygiel prawy') })).toMatchObject({ ok: false, powod: expect.stringContaining('ciągłego dachu') });
    expect(halaZRamy({ ...u, prety: u.prety.filter((p) => p.id !== 'Słup B') })).toMatchObject({ ok: false, powod: expect.stringContaining('słup') });
    expect(halaZRamy(ramaWielopietrowa({ przesla: 1, rozpietosc: 6, pietra: 1, wysokosc: 4, ramy: 2, rozstaw: 6, uzytkowe: 1, wiatr: 1 }))).toMatchObject({ ok: false, powod: expect.stringContaining('przestrzenna') });
  });
});

describe('schematy na prętach', () => {
  const kalenica = 9 * Math.tan((15 * Math.PI) / 180);

  test('reakcje ramy równoważą ciśnienie razy pole, w każdym schemacie', () => {
    for (const [dane, u, tg] of [
      [hala(), portal(kalenica), kalenica / 9],
      [hala({ hala: { dach: { rodzaj: 'plaski' }, attyka: 0.8, odSzczytu: 0 } }), portal(0), 0],
    ] as const) {
      const { uklad, schematy } = obciazona(u, dane);
      const R = reakcje(uklad);
      for (const s of schematy) {
        const [H, V] = wypadkowa(s, 18, tg);
        expect(R[s.id]![0], s.nazwa).toBeCloseTo(-H, 5);
        expect(R[s.id]![1], s.nazwa).toBeCloseTo(V, 5);
      }
    }
  });

  test('kierunek narysowania prętów nic nie zmienia', () => {
    const u = portal(kalenica);
    const odwrocona = { ...u, prety: u.prety.map((p) => ({ ...p, od: p.do, do: p.od })) };
    const [a, b] = [u, odwrocona].map((q) => reakcje(obciazona(q, hala()).uklad));
    for (const [id, r] of Object.entries(a!)) r.forEach((v, k) => expect(b![id]![k]).toBeCloseTo(v, 6));
  });

  test('pasma dzielą się na pręty piętrowej ramy bez strat', () => {
    const u = ramaWielopietrowa({ przesla: 3, rozpietosc: 6, pietra: 2, wysokosc: 3, ramy: 1, rozstaw: 6, uzytkowe: 1, wiatr: 1 });
    const { uklad, schematy } = obciazona(u, hala({ hala: { dach: { rodzaj: 'plaski' } } }));
    const R = reakcje(uklad);
    for (const s of schematy) expect(R[s.id]![0]).toBeCloseTo(-wypadkowa(s, 18, 0)[0], 5);
  });

  test('każdy układ mówi, z której grupy działa jeden naraz, i sam przechodzi przez schemat danych', () => {
    const { uklad } = obciazona(portal(kalenica), hala());
    expect(uklad.przypadki.map((p) => [p.dzialanie, p.grupa])).toEqual(uklad.przypadki.map((p) => [p.dzialanie, p.dzialanie]));
    const wGorach = obciazona(portal(kalenica), hala({ wysokoscNpm: 1200, snieg: { strefa: 5 } })).uklad;
    expect(new Set(wGorach.przypadki.filter((p) => p.dzialanie !== 'wiatr').map((p) => `${p.dzialanie} ${p.grupa}`))).toEqual(new Set(['sniegGory snieg']));
  });

  test('rama o innych wymiarach niż hala dostaje odpowiedź, a nie obciążenia', () => {
    expect(naRame([], hala().hala, portal(2))).toMatchObject({ ok: false, powod: expect.stringContaining('spadek dachu') });
    expect(naRame([], hala({ hala: { rozpietosc: 20 } }).hala, portal(kalenica))).toMatchObject({ ok: false, powod: expect.stringContaining('rozpiętość 18 m, a w danych hali jest 20 m') });
  });
});
