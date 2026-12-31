import { describe, expect, it } from 'vitest';

import { dobierzSlup, krokiSlupa, policzSlup, type DaneSlupa, type PretySlupa, type Sprawdzenie, type WynikSlupa } from '../src/index.ts';

import { losowe } from './pomoc.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const [H, OTULINA, STRZEMIE, SREDNICA, E_S] = [400, 30, 8, 20, 200_000];

const [F_CTM, F_CM, E_CM] = [0.3 * Math.cbrt(30 ** 2), 38, 22_000 * (38 / 10) ** 0.3];

const A_PRETA = OTULINA + STRZEMIE + SREDNICA / 2;

const pole = (liczba: number, srednica = SREDNICA): number => (liczba * Math.PI * srednica ** 2) / 4;

const PELZANIE = 2;

interface Obciazony {
  readonly N: number;
  readonly M?: number;
  readonly prety?: PretySlupa;
}

const dane = ({ N, M = 0, prety = boki(3, SREDNICA) }: Obciazony): DaneSlupa => slup({
  przekroj: { ksztalt: 'prostokat', b: H, h: H }, prety: zbrojenie(prety, OTULINA, STRZEMIE), zestawy: [{ ...zestaw(N, [M, M]), prawieStale: { N, T: 0, pion: { poczatek: M, koniec: M, miedzy: null }, bok: { poczatek: 0, koniec: 0, miedzy: null } } }],
  l: 3, l0: 0.001, opcje: { pelzanie: PELZANIE, imperfekcja: 'uklad' },
});

const warunek = (w: WynikSlupa, id: string): Sprawdzenie => {
  const s = w.sprawdzenia.find((q) => q.id === id);

  if (!s) throw new Error(`Brakuje warunku ${id}.`);

  return s;
};

const rysa = (w: WynikSlupa) => {
  const r = w.zestawy[0]?.rysa;

  if (!r) throw new Error('Brakuje rysy.');

  return r;
};

function rownowaga({ N, M, phi }: { readonly N: number; readonly M: number; readonly phi: number }) {
  const [n, As] = [(E_S * (1 + phi)) / E_CM, pole(3)];

  const wWysokosci = (x: number) => {
    const [gora, dol] = [((n - 1) * As * (x - A_PRETA)) / x, (n * As * (H - A_PRETA - x)) / x];

    const sciskanaStal = x > A_PRETA ? gora : (n * As * (x - A_PRETA)) / x;

    return { sila: (H * x) / 2 + sciskanaStal - dol, moment: ((H * x) / 2) * (H / 2 - x / 3) + (sciskanaStal + dol) * (H / 2 - A_PRETA) };
  };

  let [plytko, gleboko] = [1, H - A_PRETA];

  for (let i = 0; i < 80; i++) {
    const x = (plytko + gleboko) / 2;

    const { sila, moment } = wWysokosci(x);

    if (sila / moment < (N * 1e3) / (M * 1e6)) plytko = x;
    else gleboko = x;
  }

  const sigmaBetonu = (M * 1e6) / wWysokosci(gleboko).moment;

  return { x: gleboko, sigma: (n * sigmaBetonu * (H - A_PRETA - gleboko)) / gleboko };
}

function szerokosc(x: number, sigma: number): number {
  const ro = pole(3) / (H * Math.min(2.5 * A_PRETA, (H - x) / 3, H / 2));

  const rozstaw = 3.4 * (A_PRETA - SREDNICA / 2) + (0.8 * 0.5 * 0.425 * SREDNICA) / ro;

  return (rozstaw * Math.max(sigma - 0.4 * (F_CTM / ro) * (1 + (E_S / E_CM) * ro), 0.6 * sigma)) / E_S;
}

const staly = (M: number) => ({ poczatek: M, koniec: M, miedzy: null });

function zMomentami(pion: number, bok: number) {
  const z = dane({ N: 300, prety: boki(3, SREDNICA, 1) });

  return rysa(policzSlup({ ...z, zestawy: z.zestawy.map((q) => ({ ...q, pion: staly(pion), bok: staly(bok), prawieStale: { N: 300, T: 0, pion: staly(pion), bok: staly(bok) } })) }));
}

function rozciagany(pelzanie: number) {
  const z = dane({ N: -100, M: 20 });

  return rysa(policzSlup({ ...z, opcje: { ...z.opcje, pelzanie } }));
}

describe('rysy w słupie, 7.3.4', () => {
  it.each([[300, 80], [600, 120], [100, 60]])('N = %s kN i M = %s kNm: naprężenie 7.3.4(2) z równowagi trójkąta ściskanego betonu i dwóch rzędów prętów, szerokość (7.8)', (N, M) => {
    const w = policzSlup(dane({ N, M }));

    const { x, sigma } = rownowaga({ N, M, phi: rysa(w).phi });

    expect(rysa(w).sciana).toBe('dol');
    expect(rysa(w).sigmaS).toBeCloseTo(sigma, 4);
    expect(rysa(w).x).toBeCloseTo(x, 4);
    expect(warunek(w, 'rysySlupa').wartosc).toBeCloseTo(szerokosc(x, sigma), 7);
    expect(warunek(w, 'rysySlupa').granica).toBe(0.3);
  });

  it('bierze gorszą z dwóch chwil: zaraz po obciążeniu i po latach pełzania', () => {
    const w = policzSlup(dane({ N: 300, M: 80 }));

    const obie = [0, PELZANIE].map((phi) => {
      const { x, sigma } = rownowaga({ N: 300, M: 80, phi });

      return szerokosc(x, sigma);
    });

    expect(warunek(w, 'rysySlupa').wartosc).toBeCloseTo(Math.max(...obie), 7);
  });

  it('w słupie rozciąganym i zginanym rysa jest najszersza od razu, bo później miękki beton oddaje część naprężenia prętom u góry', () => {
    expect(rozciagany(PELZANIE).phi).toBe(0);
    expect(rozciagany(PELZANIE).w).toBeCloseTo(rozciagany(0).w, 12);
  });

  it('przeciwny moment rysuje drugą stronę tak samo', () => {
    const [plus, minus] = [80, -80].map((M) => rysa(policzSlup(dane({ N: 300, M }))));

    expect(minus?.sciana).toBe('gora');
    expect(minus?.w).toBeCloseTo(plus?.w ?? 0, 9);
  });

  it('gdy siła stoi blisko środka, pręty są ściskane i rys nie ma', () => {
    const w = policzSlup(dane({ N: 1500, M: 30 }));

    expect(rysa(w).sigmaS).toBeLessThan(0);
    expect(warunek(w, 'rysySlupa').wartosc).toBe(0);
  });

  it('czyste rozciąganie: całą siłę niosą pręty, a k₂ = 1, (7.13)', () => {
    const w = policzSlup(dane({ N: -250, prety: boki(3, SREDNICA, 1) }));

    const sigma = 250e3 / pole(8);

    const ro = pole(3) / (H * Math.min(2.5 * A_PRETA, H / 3));

    const rozstaw = 3.4 * (A_PRETA - SREDNICA / 2) + (0.8 * 0.425 * SREDNICA) / ro;

    expect(rysa(w).sigmaS).toBeCloseTo(sigma, 6);
    expect(rysa(w).srMax).toBeCloseTo(rozstaw, 6);
  });

  it('ściana z prętami tylko w narożach rysuje się rzadziej: co 1,3(h − x), 7.3.4(3) (7.14)', () => {
    const naroza = H - 2 * A_PRETA;

    expect(naroza).toBeGreaterThan(5 * (A_PRETA - SREDNICA / 2 + SREDNICA / 2));
    expect(rysa(policzSlup(dane({ N: -250 }))).srMax).toBeCloseTo(1.3 * H, 9);
  });

  it('udział obciążeń długotrwałych skaluje siłę i moment, gdy nie ma kombinacji prawie stałej', () => {
    const z = dane({ N: 600, M: 120 });

    const w = policzSlup({ ...z, zestawy: [zestaw(600, [120, 120])], opcje: { ...z.opcje, udzialDlugotrwaly: 0.6 } });

    expect(rysa(w).sily.N).toBeCloseTo(360, 9);
    expect(rysa(w).sily.bok).toBeCloseTo(0, 9);
    expect(rysa(w).sily.pion).toBeCloseTo(0.6 * 120, 0);
  });

  it('siły w zestawie są obliczeniowe, więc na co dzień działa z nich najwyżej 1/γ_G, EN 1990, 6.4.3.2 i 6.5.3', () => {
    const z = dane({ N: 600, M: 120 });

    expect(rysa(policzSlup({ ...z, zestawy: [zestaw(600, [120, 120])], opcje: { ...z.opcje, udzialDlugotrwaly: 1 } })).sily.N).toBeCloseTo(600 / 1.35, 9);
  });

  it('imperfekcja i drugi rząd dokładają moment także na co dzień, 5.8.8', () => {
    const smukly = policzSlup(slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(3, 20), 30), zestawy: [zestaw(500, [40, 40])], l: 6, l0: 6 }));

    expect(rysa(smukly).sily.pion).toBeGreaterThan(40 + (500 * (6 / 400)) / 2);
  });

  it('przy zginaniu w dwóch kierunkach słaba ściana ma rysę węższą od mocnej, a zamiana osi niczego nie zmienia, 7.3.4(1)', () => {
    const [prosto, obrocony] = [zMomentami(90, 40), zMomentami(40, 90)];

    expect(prosto.sciana).toBe('dol');
    expect(prosto.waga).toBe(1);
    expect(obrocony.sciana).toBe('przod');
    expect(obrocony.w).toBeCloseTo(prosto.w, 9);
    expect(prosto.w).toBeGreaterThan(zMomentami(90, 0).w);
  });

  it('przy samych obciążeniach wyjątkowych nie ma czego sprawdzać', () => {
    const z = dane({ N: 300, M: 80 });

    expect(warunek(policzSlup({ ...z, zestawy: z.zestawy.map((q) => ({ ...q, sytuacja: 'wyjatkowa' })) }), 'rysySlupa').status).toBe('nieDotyczy');
  });
});

describe('skrócenie słupa', () => {
  it('siła dzieli się między beton z pełzaniem i pręty, a skurcz hamują pręty, 7.4.3(5) i 3.1.4(6)', () => {
    const w = policzSlup(dane({ N: 1200 }));

    const [Ec, Ac, As] = [E_CM / (1 + PELZANIE), H ** 2 - pole(6), pole(6)];

    const odWysychania = 0.85 * (220 + 110 * 4) * Math.exp((-0.12 * F_CM) / 10) * 1e-6 * 1.55 * (1 - 0.5 ** 3);

    const h0 = H / 2;

    const skurcz = (h0 === 200 ? 0.85 : 0) * odWysychania + 2.5 * (30 - 10) * 1e-6;

    const reczne = (3000 * (1200e3 + skurcz * Ec * Ac)) / (Ec * Ac + E_S * As);

    expect(warunek(w, 'skrocenieSlupa').wartosc).toBeCloseTo(reczne, 6);
  });

  it('powyżej 0,45 f_ck beton pełza szybciej, (3.7)', () => {
    const [malo, duzo] = [0.44, 0.6].map((k) => policzSlup(dane({ N: (k * 30 * H ** 2) / 1e3 })).skrocenie.phi);

    expect(malo).toBeCloseTo(PELZANIE, 9);
    expect(duzo).toBeCloseTo(PELZANIE * Math.exp(1.5 * 0.15), 6);
  });

  it('granica to 1/500 wysokości, jak obrót dopuszczalny przy nierównym osiadaniu, PN-EN 1997-1, zał. H(2)', () => {
    expect(warunek(policzSlup(dane({ N: 1200 })), 'skrocenieSlupa').granica).toBe(6);
  });

  it('słup rozciągany skraca się tylko od skurczu', () => {
    expect(policzSlup(dane({ N: -100 })).skrocenie).toMatchObject({ N: 0, odSily: 0 });
  });
});

describe('każdy słup, który program przyjmuje', () => {
  it('ma szerokość rys i skrócenie, a kroki kończą się tymi samymi liczbami', () => {
    const r = losowe(912);

    for (let nr = 0; nr < 150; nr++) {
      const kolo = r.los() < 0.3;

      const [h, b, srednica] = [r.miedzy(250, 700), r.miedzy(250, 700), r.z([12, 16, 20, 25])];

      const d = slup({
        przekroj: kolo ? { ksztalt: 'kolo', srednica: h } : { ksztalt: 'prostokat', h, b }, prety: zbrojenie(kolo ? { uklad: 'okrag', liczba: 6 + Math.floor(6 * r.los()), srednica } : boki(2 + Math.floor(3 * r.los()), srednica, Math.floor(3 * r.los())), 30),
        zestawy: [zestaw(r.miedzy(-200, 3000), [r.miedzy(-150, 150), r.miedzy(-150, 150)], [r.miedzy(-60, 60), r.miedzy(-60, 60)])], l: r.miedzy(2.5, 6), l0: r.miedzy(2, 6),
      });

      const w = policzSlup(d);

      const [rysy, skrocenie] = [warunek(w, 'rysySlupa'), warunek(w, 'skrocenieSlupa')];

      const czesci = krokiSlupa(d, w).find((q) => q.id === 'rysy')?.czesci ?? [];

      expect(Number.isFinite(rysy.wytezenie), `słup ${nr}`).toBe(true);
      expect(skrocenie.wytezenie, `słup ${nr}`).toBeGreaterThan(0);
      expect(czesci[1]?.kroki.at(-2)?.wynik).toBeCloseTo(skrocenie.wartosc, 9);

      if (rysy.wartosc > 0) expect(czesci[0]?.kroki.at(-1)?.wynik, `słup ${nr}`).toBeCloseTo(rysy.wartosc, 9);

      for (const k of czesci.flatMap((c) => c.kroki)) expect(`${k.nazwa}${k.podstawienie}${k.opis}`).not.toMatch(/NaN|undefined|Infinity|null/);
    }
  });

  it('dobrane zbrojenie trzyma rysy w granicy', () => {
    const r = losowe(913);

    for (let nr = 0; nr < 12; nr++) {
      const d = slup({ przekroj: { ksztalt: 'prostokat', b: 400, h: 400 }, prety: zbrojenie(boki(2, 20), 30), zestawy: [zestaw(r.miedzy(100, 900), [r.miedzy(60, 200), 0])], l0: 3 });

      const [propozycja] = dobierzSlup(d).propozycje;

      if (propozycja) expect(warunek(policzSlup({ ...d, zbrojenie: propozycja.zbrojenie }), 'rysySlupa').wytezenie, `słup ${nr}`).toBeLessThanOrEqual(1);
    }
  });
});
