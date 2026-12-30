/**
 * Rysy i naprężenia nad podporą zespoloną liczą się z tego samego momentu co nośność: w licu, 5.3.2.2(3). Dane są okrągłe, a wzorcem jest
 * wzór na moment w odległości a od podpory środkowej dwóch równych przęseł: q·L²/8 - 5/8·q·L·a + q·a²/2.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, analizujPlyte, nowaPlyta, przekrojW, sladObliczen, sladPlyty, type Podpora, type Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, przegubowe } from './pomoc.ts';

const [L, a, q] = [6, 0.2, 40];
const M_OSI = (q * L * L) / 8;
const M_LICA = M_OSI - (5 / 8) * q * L * a + (q * a * a) / 2;

/** Dwa przęsła po 6 m. Samo obciążenie stałe, więc moment charakterystyczny i prawie stały są równe. */
const dwa = (podpora: Partial<Podpora>, obciazenie = q, zmien: (p: Projekt) => void = () => {}) =>
  belkaNaPodporach([0, L, 2 * L], 2 * L, [liniowe('g', 'G', obciazenie, 0, 2 * L)], (p) => {
    p.belka.podpory[1] = { ...p.belka.podpory[1]!, szerokosc: 2000 * a, ...podpora };
    zmien(p);
  });
const zespolona = dwa({ zespolona: true });

describe('podpora zespolona: użytkowalność w licu', () => {
  it('rysa i naprężenie w stali są takie jak w belce, która ma ten moment w osi', () => {
    const [wLicu, wzorcowa, wOsi] = [zespolona, dwa({ szerokosc: 0 }, (q * M_LICA) / M_OSI), dwa({ szerokosc: 0 })].map(policz);
    for (const id of ['sgu-rysa', 'sgu-stal', 'sgu-beton-quasi-stala']) {
      expect(wLicu!.jedno(id).wartosc, id).toBeCloseTo(wzorcowa!.jedno(id).wartosc, 6);
      expect(wLicu!.jedno(id).wartosc, id).toBeLessThan(0.95 * wOsi!.jedno(id).wartosc);
    }
  });

  it('miejsce jest to samo co w nośności, a ślad nazywa moment tymi samymi słowami', () => {
    const w = analizuj(zespolona);
    if (!w.ok) throw new Error('statyka');
    const s = (id: string) => w.analiza.sprawdzenia.find((v) => v.id === id)!;
    for (const id of ['sgu-rysa', 'sgu-stal', 'sgu-as-min-gora']) expect(s(id).x, id).toBeCloseTo(L - a, 6);
    expect(s('zginanie').x).toBeCloseTo(L - a, 6);
    const kroki = sladObliczen(w, 'sgu-rysa');
    const nazwy = [String.raw`M_{\text{oś}}`, String.raw`M_{\text{lico}}`, String.raw`M_{\text{podp}}`];
    expect(kroki.slice(0, 4).map((k) => k.symbol)).toEqual([...nazwy, 'M']);
    expect(sladObliczen(w, 'zginanie').slice(0, 3).map((k) => k.symbol)).toEqual(nazwy);
    [M_OSI, M_LICA, M_LICA, -M_LICA].forEach((M, i) => expect(kroki[i]!.wynik).toBeCloseTo(M, 6));
    expect(kroki.at(-1)!.wynik).toBe(s('sgu-rysa').wartosc);
  });

  it('stan do oglądania pokazuje moment w licu i obok niego szczyt z osi, a ugięcie zostaje bez zmian', () => {
    const [w, bez] = [analizuj(zespolona), policz(dwa({}))];
    if (!w.ok) throw new Error('statyka');
    const { stany, sprawdzenia } = w.analiza;
    for (const stan of ['charakterystyczna', 'quasiStala'] as const) {
      const [podpora] = stany[stan].nadPodporami!.podpory;
      expect(podpora).toMatchObject({ idPodpory: 'B', zasada: 'lico' });
      expect(podpora!.wOsi).toBeCloseTo(M_OSI, 6);
      expect(podpora!.przyjety).toBeCloseTo(M_LICA, 6);
      expect(Math.min(...stany[stan].sily.M)).toBeCloseTo(-M_LICA, 6);
      expect(Math.min(...stany[stan].nadPodporami!.MminWOsi)).toBeCloseTo(-M_OSI, 6);
      expect(przekrojW(w, stan, L).M).toBeCloseTo(-M_LICA, 6);
      expect(bez.analiza.stany[stan].nadPodporami).toBeUndefined();
    }
    // Mapa rys na belce i warunek to ta sama liczba.
    expect(Math.max(...stany.quasiStala.rysa)).toBeCloseTo(sprawdzenia.find((v) => v.id === 'sgu-rysa')!.wartosc, 9);
    expect([...stany.quasiStala.ugiecie]).toEqual([...bez.analiza.stany.quasiStala.ugiecie]);
    // Stan bez współczynników to sama statyka.
    expect(Math.min(...stany.teraz.sily.M)).toBeCloseTo(-M_OSI, 6);
  });

  it('gdy lico daje za mało, także tu zostaje 65% pełnego utwierdzenia i ślad kończy się tą liczbą', () => {
    const w = analizuj(dwa({ zespolona: true, wiezy: { pion: { sztywnosc: 5000 }, wzdluz: 'wolny', obrot: 'wolny' } }, q, (p) => {
      p.zbrojenie.prety[0]!.liczba = 8;
      Object.assign(p.zbrojenie.prety[1]!, { liczba: 3, srednica: 12 });
    }));
    if (!w.ok) throw new Error('statyka');
    // Przęsło w świetle od lica do lica podpory skrajnej, z jednej strony utwierdzone.
    const M = (0.65 * q * (L - a - 0.125) ** 2) / 8;
    expect(w.analiza.stany.quasiStala.nadPodporami!.podpory[0]!.lico!).toBeLessThan(M);
    const kroki = sladObliczen(w, 'sgu-stal');
    const podp = kroki.findIndex((k) => k.symbol === String.raw`M_{\text{podp}}`);
    expect(kroki[podp]!.wynik).toBeCloseTo(M, 6);
    expect(kroki.slice(podp).filter((k) => k.symbol === 'M').at(-1)!.wynik).toBeCloseTo(-M, 6);
  });

  it('belka, która na podporze tylko leży, zostaje przy momencie z osi', () => {
    const [lezy, ostrze] = [policz(dwa({})), policz(dwa({ szerokosc: 0 }))];
    for (const id of ['sgu-rysa', 'sgu-stal']) expect(lezy.jedno(id).wartosc, id).toBeCloseTo(ostrze.jedno(id).wartosc, 9);
  });

  it('płyta na żebrach liczy rysę w tym samym miejscu co nośność', () => {
    const n = nowaPlyta();
    const plyta = {
      ...n, ciezarWlasny: false, belka: { dlugosc: 5, podpory: przegubowe([0, 2.5, 5], { zespolona: true }) },
      zbrojenie: { ...n.zbrojenie, prety: n.zbrojenie.prety.map((g) => ({ ...g, doX: 5 })) }, obciazenia: [liniowe('g', 'G', 15, 0, 5)] as typeof n.obciazenia,
    };
    const w = analizujPlyte(plyta);
    if (!w.ok) throw new Error('statyka');
    const s = (id: string) => w.analiza.sprawdzenia.find((v) => v.id === id)!;
    expect(s('sgu-rysa').x).toBeCloseTo(s('zginanie').x!, 6);
    const M = (15 * 2.5 ** 2) / 8 - (5 / 8) * 15 * 2.5 * 0.125 + (15 * 0.125 ** 2) / 2;
    expect(sladPlyty(w, 'sgu-stal').find((k) => k.symbol === String.raw`M_{\text{podp}}`)!.wynik).toBeCloseTo(M, 6);
  });
});

it('100 losowych belek zespolonych: moment w użytkowalności to moment z nośności policzony z jej kombinacją', () => {
  const r = losowe(5322);
  let sprawdzonych = 0;
  for (let k = 0; k < 100; k++) {
    const osie = [0];
    for (let i = r.z([2, 3]); i > 0; i--) osie.push(osie.at(-1)! + r.miedzy(3, 8));
    const dlugosc = osie.at(-1)!;
    // Jedno obciążenie stałe: kombinacja obliczeniowa różni się od charakterystycznej tylko mnożnikiem 1,35.
    const p = belkaNaPodporach(osie, dlugosc, [liniowe('g', 'G', r.miedzy(15, 40), 0, dlugosc)], (b) => {
      b.parametry.kombinacja = '6.10';
      b.belka.podpory = b.belka.podpory.map((s) => ({ ...s, szerokosc: r.z([200, 400, 800]), zespolona: true }));
    });
    const { analiza } = policz(p);
    const nosnosc = analiza.sgn.nadPodporami!.podpory;
    analiza.stany.charakterystyczna.nadPodporami!.podpory.forEach((s, i) => {
      expect(1.35 * s.przyjety, `belka ${k}, podpora ${s.idPodpory}`).toBeCloseTo(nosnosc[i]!.przyjety, 6);
      expect(1.35 * s.lico!).toBeCloseTo(nosnosc[i]!.lico!, 6);
      sprawdzonych++;
    });
  }
  expect(sprawdzonych).toBeGreaterThan(120);
});
