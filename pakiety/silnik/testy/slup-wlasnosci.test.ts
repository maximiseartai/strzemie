/** Własności, które słup musi mieć bez względu na liczby: monotoniczność, symetria, ciągłość i równowaga. */
import { describe, expect, it } from 'vitest';
import { losowe } from './pomoc.ts';
import {
  dobierzSlup, geometriaSlupa, KLASY_BETONU, krokiSlupa, materialySlupa, najwiekszaSila, nosnoscPrzySile, ocenaZestawow, ocenSlup, policzSlup, PUNKTY_KRZYWEJ, skalujZestaw, wykorzystanieZestawu, wymiarujSlup, zapasSlupa,
  zZbrojenieSlupa, type DaneSlupa, type PrzekrojSlupa, type ZbrojenieSlupa, type ZestawSil,
} from '../src/index.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const SREDNICE = [12, 16, 20, 25, 32] as const;

function losowySlup(ziarno: number): DaneSlupa {
  const { los } = losowe(ziarno);
  const calkowita = (a: number, b: number) => a + Math.floor(los() * (b - a + 1));
  const srednica = SREDNICE[calkowita(0, 4)]!;
  const kolo = ziarno % 4 === 0;
  const przekroj: PrzekrojSlupa = kolo ? { ksztalt: 'kolo', srednica: 50 * calkowita(6, 14) } : { ksztalt: 'prostokat', b: 50 * calkowita(6, 12), h: 50 * calkowita(6, 14) };
  const l = 2.5 + 5 * los();
  const moment = () => 300 * (los() - 0.5);
  return slup({
    przekroj, prety: zbrojenie(kolo ? { uklad: 'okrag', liczba: calkowita(5, 12), srednica } : boki(calkowita(2, 4), srednica, calkowita(0, 2), ziarno % 3 === 0 ? 2 : undefined), 35),
    beton: KLASY_BETONU[calkowita(2, 11)]!, l, l0: [l * (0.5 + los()), l * (0.5 + los())], stezony: los() < 0.7,
    zestawy: [zestaw(100 + 2500 * los(), [moment(), moment()], [moment() / 2, moment() / 2]), zestaw(200 * los() - 100, [moment(), moment()])], opcje: { metoda: los() < 0.5 ? 'krzywizna' : 'sztywnosc' },
  });
}
const slupy = Array.from({ length: 60 }, (_, i) => losowySlup(i + 1));
const nosnosc = (d: DaneSlupa, N: number, M: number, B: number) => nosnoscPrzySile(geometriaSlupa(d), materialySlupa(d, 'trwala'), N, M, B).MRd;

describe('nośność', () => {
  it('rośnie z wytrzymałością betonu i z grubością prętów', () => {
    slupy.forEach((d, i) => {
      const N = 0.3 * najwiekszaSila(geometriaSlupa(d), materialySlupa(d, 'trwala'));
      const nr = KLASY_BETONU.indexOf(d.beton.klasa!);
      const mocniejszy = slup({ przekroj: d.przekroj, prety: d.zbrojenie, zestawy: [], beton: KLASY_BETONU[nr + 1]! });
      const { prety } = d.zbrojenie;
      const grubiej = <T extends { srednica: number }>(q: T): T => ({ ...q, srednica: q.srednica * 1.1 });
      const grubszy = { ...d, zbrojenie: { ...d.zbrojenie, otulina: d.zbrojenie.otulina, prety: prety.uklad === 'okrag' ? grubiej(prety) : { ...prety, dol: grubiej(prety.dol), gora: grubiej(prety.gora), przod: grubiej(prety.przod), tyl: grubiej(prety.tyl) } } };
      for (const [M, B] of [[1, 0], [0, 1], [-1, 0.6]] as const) {
        const teraz = nosnosc(d, N, M, B);
        // Powyżej C50/60 beton jest mocniejszy, ale bardziej kruchy, więc porównujemy ten sam wykres naprężeń.
        if (nr + 1 <= KLASY_BETONU.indexOf('C50/60')) expect(nosnosc(mocniejszy, N, M, B), `słup ${i}`).toBeGreaterThan(teraz);
        expect(nosnosc(grubszy, N, M, B), `słup ${i}`).toBeGreaterThan(teraz * 0.999);
      }
    });
  });
  it('symetryczny słup przenosi tyle samo w każdą stronę, a okrągły prawie tyle samo pod każdym kątem', () => {
    for (const d of slupy) {
      const { symetria } = geometriaSlupa(d);
      if (!symetria.pion || !symetria.bok) continue;
      const [a, b] = [nosnosc(d, 400, 1, 0.7), nosnosc(d, 400, -1, 0.7)];
      expect(Math.abs(a - b) / a).toBeLessThan(1e-6);
    }
    const kolo = slup({ przekroj: { ksztalt: 'kolo', srednica: 500 }, prety: zbrojenie({ uklad: 'okrag', liczba: 12, srednica: 20 }, 35), zestawy: [] });
    const w = Array.from({ length: 24 }, (_, i) => nosnosc(kolo, 800, Math.cos(i * 0.26), Math.sin(i * 0.26)));
    expect((Math.max(...w) - Math.min(...w)) / w[0]!).toBeLessThan(0.01);
  });
  it('obrócony o 90° słup ma zamienione kierunki', () => {
    const [a, b] = [slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 500 }, prety: zbrojenie(boki(3, 20, 1), 35), zestawy: [] }), slup({ przekroj: { ksztalt: 'prostokat', b: 500, h: 300 }, prety: zbrojenie(boki(3, 20, 1), 35), zestawy: [] })];
    expect(nosnosc(a, 600, 1, 0)).toBeCloseTo(nosnosc(b, 600, 0, 1), 6);
    expect(nosnosc(a, 600, 3, 2)).toBeCloseTo(nosnosc(b, 600, 2, 3), 6);
  });
});

describe('krzywa M-N', () => {
  it('jest zamknięta, ciągła i wypukła', () => {
    for (const d of slupy) {
      for (const k of Object.values(policzSlup(d).krzywe)) {
        const [N, M] = [Math.max(...k.punkty.map((p) => p.N)) - Math.min(...k.punkty.map((p) => p.N)), Math.max(...k.punkty.map((p) => Math.abs(p.M)))];
        const q = k.punkty.map((p) => ({ x: p.M / M, y: p.N / N }));
        q.forEach((a, i) => {
          const [b, c] = [q[(i + 1) % q.length]!, q[(i + 2) % q.length]!];
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.4);
          // Po kolei dookoła zawsze skręcamy w tę samą stronę. Najmniejsze załamania to zaokrąglenia i pręty, które ustępują betonowi miejsca.
          expect((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)).toBeGreaterThan(-2e-3);
        });
      }
    }
  });
  it('punkty charakterystyczne leżą na krzywej i są tym, czym się nazywają', () => {
    for (const d of slupy) {
      const g = geometriaSlupa(d);
      const m = materialySlupa(d, 'trwala');
      for (const k of Object.values(policzSlup(d).krzywe)) {
        const punkt = (id: keyof typeof PUNKTY_KRZYWEJ, strona: number) => k.charakterystyczne.find((p) => p.id === id && p.strona === strona)!;
        const prosta = k.kierunek === 'pion' ? g.symetria.bok : g.symetria.pion;
        if (prosta) expect(punkt('rozciaganie', 0).N).toBeCloseTo((-g.As * m.fyd) / 1e3, 6);
        for (const s of [1, -1]) {
          expect(punkt('zginanie', s).N).toBeCloseTo(0, 3);
          // Gdy pręty po bokach są różne, oś obojętna lekko się przechyla i skrajny pręt nie jest już jeden, a tak silnej siły sam moment może nie zrównoważyć.
          const tolerancja = prosta ? 1e-6 : 0.25;
          const bez = k.charakterystyczne.find((p) => p.id === 'pretyBezSily' && p.strona === s);
          expect(Math.abs(punkt('zrownowazone', s).epsStali - (m.fyd / m.Es) * 1e3)).toBeLessThan(tolerancja);
          if (prosta || bez) expect(Math.abs(bez!.epsStali)).toBeLessThan(tolerancja);
          for (const id of ['zginanie', 'zrownowazone', 'pretyBezSily'] as const) {
            const p = k.charakterystyczne.find((v) => v.id === id && v.strona === s);
            if (!p) continue;
            const n = nosnoscPrzySile(g, m, p.N, k.kierunek === 'pion' ? s : 0, k.kierunek === 'bok' ? s : 0);
            if (Math.sign(p.M) === s) expect(Math.abs(n.MRd - Math.abs(p.M)) / n.MRd).toBeLessThan(1e-3);
          }
        }
      }
    }
  });
});

describe('słup w całości', () => {
  it('większy moment, siła albo długość nigdy nie poprawia wyniku', () => {
    for (const d of slupy) {
      const z = d.zestawy[0]!;
      const { zestawy: [przed] } = ocenSlup({ ...d, zestawy: [z] });
      const wiekszy = (m: typeof z.pion) => ({ ...m, poczatek: 1.1 * m.poczatek, koniec: 1.1 * m.koniec });
      const po = ocenSlup({ ...d, zestawy: [{ ...z, pion: wiekszy(z.pion), bok: wiekszy(z.bok) }] }).zestawy[0]!;
      expect(po.kierunki.pion.wytezenie).toBeGreaterThanOrEqual(przed!.kierunki.pion.wytezenie * (1 - 1e-9));
      const { pion, bok } = d.kierunki;
      const dluzszy = ocenSlup({ ...d, zestawy: [z], kierunki: { pion: { ...pion, l0: 1.2 * pion.l0 }, bok: { ...bok, l0: 1.2 * bok.l0 } } }).zestawy[0]!;
      // Przy (5.36) mimośród e₂ rośnie z l₀², a poprawka K_φ maleje z λ, ale wolniej.
      expect(dluzszy.wytezenie).toBeGreaterThanOrEqual(przed!.wytezenie * (1 - 1e-9));
    }
  });
  it('lustrzane siły w symetrycznym słupie dają ten sam wynik', () => {
    for (const d of slupy) {
      const g = geometriaSlupa(d);
      if (!g.symetria.pion || !g.symetria.bok) continue;
      const lustro = d.zestawy.map((z) => ({ ...z, pion: { ...z.pion, poczatek: -z.pion.poczatek, koniec: -z.pion.koniec } }));
      const [a, b] = [ocenSlup(d), ocenSlup({ ...d, zestawy: lustro })];
      a.zestawy.forEach((z, i) => { if (Number.isFinite(z.wytezenie)) expect(b.zestawy[i]!.wytezenie / z.wytezenie).toBeCloseTo(1, 6); });
    }
  });
  it('przy sile większej niż nośność albo wyboczeniu nic nie jest spełnione', () => {
    const d = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(2, 16), 35), zestawy: [zestaw(4000)] });
    expect(policzSlup(d).sprawdzenia.find((s) => s.id === 'silaSlupa')!.status).toBe('przekroczone');
    const smukly = policzSlup({ ...d, zestawy: [zestaw(900, [10, 10])], l: 12, kierunki: { pion: { ...d.kierunki.pion, l0: 24 }, bok: { ...d.kierunki.bok, l0: 24 } }, opcje: { ...d.opcje, metoda: 'sztywnosc' } });
    expect(smukly.zestawy[0]!.wytezenie).toBe(Infinity);
    expect(smukly.sprawdzenia.find((s) => s.id === 'zginanieSlupa-pion')!.status).toBe('przekroczone');
  });
  it('różne pręty po obu stronach: sama siła wychodzi z krzywej przed jej wierzchołkiem', () => {
    const d = slup({ przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, prety: zbrojenie({ uklad: 'boki', dol: { liczba: 3, srednica: 32 }, gora: { liczba: 3, srednica: 16 }, przod: { liczba: 0, srednica: 12 }, tyl: { liczba: 0, srednica: 12 } }, 30), zestawy: [] });
    const [g, m] = [geometriaSlupa(d), materialySlupa(d, 'trwala')];
    const N = najwiekszaSila(g, m);
    expect(nosnoscPrzySile(g, m, 0.999 * N, 1, 0).MRd).toBeGreaterThan(0);
    expect(nosnoscPrzySile(g, m, 0.999 * N, -1, 0).MRd).toBeGreaterThan(0);
    expect(Math.min(nosnoscPrzySile(g, m, 1.001 * N, 1, 0).MRd, nosnoscPrzySile(g, m, 1.001 * N, -1, 0).MRd)).toBe(0);
  });
});

describe('zbrojenie od sił', () => {
  it('dwa rzędy prętów z równowagi: siły i momenty się zgadzają', () => {
    let sprawdzone = 0;
    for (const uklad of ['symetryczne', 'niesymetryczne'] as const) {
      for (let N = 100; N <= 3000; N += 145) {
        for (const M of [20, 90, 200, 420]) {
          const d = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 500 }, prety: zbrojenie(boki(2, 20), 35), zestawy: [] });
          const w = wymiarujSlup(d, 'trwala', 'pion', N, M, uklad);
          if (!w || w.As1 === 0 || w.As2 === 0 || w.xEff < 2 * w.a2) continue;
          const x = Math.min(w.xEff, w.h);
          const Fc = w.fcd * w.b * x;
          expect((Fc + w.As2 * w.sigma2 - w.As1 * w.sigma1) / 1e3).toBeCloseTo(N, 3);
          expect((Fc * (w.h / 2 - x / 2) + w.As2 * w.sigma2 * (w.h / 2 - w.a2) + w.As1 * w.sigma1 * (w.h / 2 - w.a1)) / 1e6).toBeCloseTo(M, 3);
          sprawdzone++;
        }
      }
    }
    expect(sprawdzone).toBeGreaterThan(40);
  });
  it('niesymetryczne nigdy nie wymaga więcej stali niż symetryczne', () => {
    const d = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 500 }, prety: zbrojenie(boki(2, 20), 35), zestawy: [] });
    for (const [N, M] of [[300, 250], [800, 300], [1200, 350]] as const) {
      const [s, n] = (['symetryczne', 'niesymetryczne'] as const).map((u) => wymiarujSlup(d, 'trwala', 'pion', N, M, u)!);
      expect(n!.As1 + n!.As2).toBeLessThanOrEqual((s!.As1 + s!.As2) * 1.001);
    }
  });
  it('dobrane pręty spełniają wszystko, a o stopień lżejsze by nie wystarczyły', () => {
    const d = slup({ przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, prety: zbrojenie(boki(2, 12), 30), l: 3.5, l0: 3, zestawy: [zestaw(1400, [90, -40]), zestaw(700, [120, 60])] });
    const { propozycje, uwaga } = dobierzSlup(d);
    expect(uwaga).toBeNull();
    for (const p of propozycje) {
      expect(zZbrojenieSlupa.parse(p.zbrojenie)).toEqual(p.zbrojenie);
      const w = policzSlup({ ...d, zbrojenie: p.zbrojenie });
      expect(w.sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
      expect(w.zestawy[w.miarodajny]!.wytezenie).toBeCloseTo(p.wytezenie, 10);
      expect(p.wytezenie).toBeGreaterThan(0.7);
    }
    expect(dobierzSlup({ ...d, zestawy: [zestaw(9000)] })).toMatchObject({ propozycje: [], uwaga: expect.any(String) });
  });
  it('okrągły słup dostaje pręty na okręgu', () => {
    const d = slup({ przekroj: { ksztalt: 'kolo', srednica: 400 }, prety: zbrojenie({ uklad: 'okrag', liczba: 6, srednica: 12 }, 30), zestawy: [zestaw(1200, [80, 20])] });
    expect(dobierzSlup(d).propozycje[0]!.zbrojenie.prety.uklad).toBe('okrag');
  });
});

describe('ślad obliczeń', () => {
  it('ma rozdziały w kolejności z zajęć, a każdy krok ma skończoną liczbę i zapis bez NaN', () => {
    for (const d of slupy) {
      const w = policzSlup(d);
      for (let nr = 0; nr < d.zestawy.length; nr++) {
        const rozdzialy = krokiSlupa(d, w, nr);
        expect(rozdzialy.map((r) => r.id)).toEqual(['dane', 'sily', 'smuklosc', 'imperfekcje', 'momenty', 'zbrojenie', 'nosnosc', 'ukosne', 'scinanie', 'rysy', 'konstrukcja']);
        for (const k of rozdzialy.flatMap((r) => r.czesci).flatMap((c) => c.kroki)) {
          expect(Number.isNaN(k.wynik), `${k.symbol}: ${k.podstawienie}`).toBe(false);
          expect(`${k.podstawienie} ${k.opis}`).not.toMatch(/NaN|undefined/);
        }
      }
    }
  });
  it('kroki mówią to samo co wynik', () => {
    const d = slupy[0]!;
    const w = policzSlup(d);
    const kroki = krokiSlupa(d, w).flatMap((r) => r.czesci).flatMap((c) => c.kroki);
    const z = w.zestawy[w.miarodajny]!;
    expect(kroki.find((k) => k.symbol === 'M_{Ed,y}')!.wynik).toBeCloseTo(Math.abs(z.kierunki.pion.MEd), 9);
    expect(kroki.find((k) => k.symbol === String.raw`\lambda_z`)!.wynik).toBeCloseTo(z.kierunki.bok.smuklosc.lambda, 9);
  });
});

describe('ścinanie', () => {
  const wymiary = { ksztalt: 'prostokat', b: 300, h: 400 } as const;
  const strzemiona = (z: ZbrojenieSlupa): ZbrojenieSlupa => ({ ...z, strzemiona: { ...z.strzemiona, rozstaw: 300 } });
  const jeden = (z: ZestawSil, przekroj: DaneSlupa['przekroj'] = wymiary, prety = boki(2, 20)) => policzSlup(slup({ przekroj, prety: strzemiona(zbrojenie(prety, 30)), zestawy: [z] })).zestawy[0]!.scinanie;

  it('zgadza się z rachunkiem policzonym osobno', () => {
    // Liczby z osobnego skryptu, który szuka najlepszego kąta przeglądem.
    const { pion, bok } = jeden(zestaw(300, [80, -80], [20, -20]));
    expect(pion.VEd).toBeCloseTo(40, 9);
    expect(bok.VEd).toBeCloseTo(10, 9);
    expect([pion.d, bok.d]).toEqual([352, 252]);
    expect(pion.VRdc).toBeCloseTo(101.829, 3);
    expect(Math.min(pion.VRds, pion.VRdmax)).toBeCloseTo(92.314, 2);
    expect(bok.VRdc).toBeCloseTo(102.845, 3);
    const kolo = jeden(zestaw(300, [80, -80]), { ksztalt: 'kolo', srednica: 400 }, { uklad: 'okrag', liczba: 6, srednica: 20 }).pion;
    expect(kolo.VRdc).toBeCloseTo(110.136, 3);
    expect(Math.min(kolo.VRds, kolo.VRdmax)).toBeCloseTo(62.067, 2);
  });
  it('ściskanie pomaga, rozciąganie szkodzi, a siła podana wprost wygrywa z momentami', () => {
    const V = (N: number) => jeden(zestaw(N)).pion.VRdc;
    expect(V(600)).toBeGreaterThan(V(300));
    expect(V(-100)).toBeLessThan(V(0));
    expect(jeden(zestaw(300, [80, -80], [0, 0], { V: { pion: 55, bok: 3 } })).pion.VEd).toBe(55);
  });
  it('za duża siła poprzeczna to przekroczony warunek nośności', () => {
    const w = policzSlup(slup({ przekroj: wymiary, prety: strzemiona(zbrojenie(boki(2, 20), 30)), zestawy: [zestaw(300, [0, 0], [0, 0], { V: { pion: 900, bok: 0 } })] }));
    expect(w.sprawdzenia.find((s) => s.id === 'scinanieSlupa-pion')).toMatchObject({ status: 'przekroczone', grupa: 'nosnosc', jednostka: 'kN' });
    expect(krokiSlupa(slup({ przekroj: wymiary, prety: zbrojenie(boki(2, 20), 30), zestawy: [zestaw(300, [40, 0])] }), w).find((r) => r.id === 'scinanie')!.czesci).toHaveLength(2);
  });
});

describe('zapas', () => {
  const dane = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, prety: zbrojenie(boki(3, 20), 30), l: 5, l0: 5, zestawy: [zestaw(900, [60, -20]), zestaw(400, [95, 0])] });
  it('przy mnożniku z zapasu nośność jest dokładnie wyczerpana', () => {
    const { mnoznik, zestaw: nr } = zapasSlupa(dane);
    const przy = (k: number) => Math.max(...dane.zestawy.map((z) => wykorzystanieZestawu(ocenaZestawow(dane)(skalujZestaw(z, k)))));
    expect(przy(mnoznik)).toBeLessThanOrEqual(1);
    expect(przy(mnoznik * 1.001)).toBeGreaterThan(1);
    expect(wykorzystanieZestawu(ocenaZestawow(dane)(skalujZestaw(dane.zestawy[nr]!, mnoznik * 1.001)))).toBeGreaterThan(1);
  });
  it('zapas większy od 1 jest wtedy i tylko wtedy, gdy słup wytrzymuje', () => {
    for (const k of [0.3, 0.8, 1.4, 2, 3]) {
      const d = { ...dane, zestawy: dane.zestawy.map((z) => skalujZestaw(z, k)) };
      expect(zapasSlupa(d).mnoznik >= 1).toBe(policzSlup(d).sprawdzenia.filter((s) => s.grupa === 'nosnosc').every((s) => s.status !== 'przekroczone'));
      expect(zapasSlupa(d).mnoznik).toBeCloseTo(zapasSlupa(dane).mnoznik / k, 2);
    }
  });
  it('bez sił zapasu nie ma granicy', () => expect(zapasSlupa({ ...dane, zestawy: [zestaw(0)] }).mnoznik).toBe(Infinity));
});
