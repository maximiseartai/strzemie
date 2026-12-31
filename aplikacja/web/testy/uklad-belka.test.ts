/** Pręt otwarty jak belka: siły z ramy bez różnicy, a każda zmiana w belce wraca do konstrukcji. */
import { describe, expect, it } from 'vitest';
import { analizuj, proba, zapasBelki, zProjekt, type Projekt, type SilyWewnetrzne, type WynikAnalizy } from '@strzemie/silnik';
import { ciagPreta, stanTeraz, wykresPreta, zUklad, type Uklad } from '@strzemie/uklady';
import { punkt, SCHEMATY, ukladZe } from '../e2e/schematy.ts';
import { belkaZPreta, daSieOtworzyc, maPrzykladoweZbrojenie } from '@strzemie/edycja/rygiel';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { dodajMoment, dodajPret, dodajRozlozone, dodajSile, dlugoscCiagu, polacz, powielWGlab, pret, przelaczPrzegub, pustyUklad, samRygiel, usun, uporzadkuj, zCiezarem, type Punkt } from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { jestZRamy } from '@strzemie/edycja/z-ramy';
import { policzony } from './uklad-pomoc.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

const policz = (w: WynikAnalizy): Policzona => {
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));

  return w;
};

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });

const UT = { rodzaj: 'utwierdzenie', kat: 0, wBok: false } as const;

const pierwszyRygiel = (u: Uklad) => u.prety.find((q) => daSieOtworzyc(u, q))!.id;

const belki = (u: Uklad) => u.elementy!.flatMap((q) => (q.rodzaj === 'belka' ? [q] : []));

const zbrojona = (k: Uklad): Uklad => {
  const o = otwartyPret(k, pierwszyRygiel(k));
  const b = o.poczatek;

  return zUklad.parse(o.doUkladu({ ...b, zbrojenie: { ...b.zbrojenie, prety: b.zbrojenie.prety.map((g) => ({ ...g, srednica: 28 })) } }));
};

/** Rama z zadania: 6 × 4 m, 20 kN/m na ryglu, 15 kN w bok. */
function portal(): Uklad {
  let u = [[p(0, 0), p(0, 4)], [p(0, 4), p(6, 4)], [p(6, 4), p(6, 0)]].reduce((k, [a, b]) => dodajPret(k, a!, b!).u, pustyUklad());
  u = ustawPodpore(u, new Set(['A', 'D']), UT);

  return dodajSile(dodajRozlozone(u, 'BC', 20, 'dol').u, { wezel: 'B' }, 15, 'prawo').u;
}

function dach(): Uklad {
  let u = ([[p(0, 0), p(0, 4)], [p(0, 4), p(4, 6)], [p(4, 6), p(8, 4)], [p(8, 4), p(8, 0)]] as const).reduce((k, [a, b]) => dodajPret(k, a, b).u, pustyUklad());
  u = ustawPodpore(u, new Set(['A', 'E']), UT);

  return zCiezarem(dodajSile(dodajRozlozone(u, 'BC', 12, 'dol').u, { pret: 'CD', t: 0.3 }, 25, 'dol').u, true);
}

const przestrzenna = (): Uklad => dodajSile(dodajSile(powielWGlab(portal(), 4), { wezel: 'C' }, 12, 'glab').u, { pret: 'BC', t: 0.5 }, 7, 'przod').u;

/** Schematy z uczelni po nazwaniu prętów literami, tak jak na ekranie. */
const zeStudiow = SCHEMATY.filter((s) => !s.kratownica && s.nr !== 17).map((s) => ({ nazwa: `schemat ${s.nr}`, u: uporzadkuj({ ...ukladZe(s), wezly: ukladZe(s).wezly }) }));

function podzielony(): Uklad {
  let u = polacz(polacz(portal(), { miejsce: p(2.1, 4) }), { miejsce: p(4.5, 4) });
  u = dodajPret(u, p(2.1, 4), p(2.1, 5.2)).u;
  const w = (x: number, y: number) => u.wezly.find((q) => q.x === x && q.y === y)!.id;
  u = dodajSile(u, { wezel: w(2.1, 5.2) }, 18, 'dol').u;
  u = dodajSile(u, { wezel: w(2.1, 5.2) }, 6, 'prawo').u;
  u = dodajMoment(dodajSile(u, { wezel: w(4.5, 4) }, 25, 'dol').u, { wezel: w(4.5, 4) }, 9).u;
  const [pierwszy, drugi] = [w(2.1, 4), w(4.5, 4)].map((k) => u.prety.find((q) => q.do === k && q.od !== w(2.1, 5.2))!.id) as [string, string];
  u = dodajRozlozone(u, drugi, 7, 'dol').u;

  return dodajSile(u, { pret: pierwszy, t: 0.4 }, 11, 'dol').u;
}

const KONSTRUKCJE = [{ nazwa: 'portal', u: portal() }, { nazwa: 'portal z podzielonym ryglem', u: podzielony() }, { nazwa: 'ten sam z ciężarem', u: zCiezarem(podzielony(), true) }, { nazwa: 'dach z ciężarem', u: dach() }, { nazwa: 'rama w 3D', u: przestrzenna() }, ...zeStudiow];

const naj = (...t: ArrayLike<number>[]) => Math.max(1e-6, ...t.flatMap((q) => Array.from(q, Math.abs)));

/** Wartość z lewej strony stacji i z prawej, bo w miejscu skoku są dwie. */
const naKoncach = (t: ArrayLike<number>) => [t[0]!, t[t.length - 1]!];

describe.each(KONSTRUKCJE)('$nazwa', ({ u }) => {
  const wynik = policzony(u);
  const rygle = new Set(u.prety.filter((q) => daSieOtworzyc(u, q)).map((q) => ciagPreta(u, q.id)));
  it.each([...rygle].map((ciag) => ({ ciag, id: ciag.at(-1)! })))('rygiel $ciag wycięty jako belka ma te same siły co w ramie', ({ ciag, id }) => {
    const belka = zProjekt.parse(belkaZPreta(u, id));
    const kawalki = ciag.map((q) => wykresPreta(wynik, stanTeraz(wynik), wynik.model.numerPreta.get(q)!, 40).sily);
    const razem = (co: (s: SilyWewnetrzne) => ArrayLike<number>) => Float64Array.from(kawalki.flatMap((k) => Array.from(co(k))));
    const rama = { sily: { M: razem((k) => k.M), V: razem((k) => k.V), N: razem((k) => k.N!), T: razem((k) => k.T), bok: { M: razem((k) => k.bok!.M), V: razem((k) => k.bok!.V) } } };
    const skalaV = naj(rama.sily.V, rama.sily.N, rama.sily.bok.V, naKoncach(rama.sily.M).map((v) => v / belka.belka.dlugosc));
    const skalaM = naj(rama.sily.M, rama.sily.bok.M, rama.sily.T, [skalaV * belka.belka.dlugosc * 0.01]);

    const zgodne = (s: SilyWewnetrzne, co: string, dokl: number) => {
      for (const [k, wzor, skala] of [['M', rama.sily.M, skalaM], ['V', rama.sily.V, skalaV], ['T', rama.sily.T, skalaM], ['N', rama.sily.N, skalaV]] as const) {
        const t = s[k];

        if (!t) { expect(naj(wzor) / skala, `${co}, ${k} pominięte`).toBeLessThan(1e-5); continue; }

        naKoncach(t).forEach((v, i) => expect(Math.abs(v - naKoncach(wzor)[i]!) / skala, `${co}, ${k} na końcu ${i}: ${v} zamiast ${naKoncach(wzor)[i]}`).toBeLessThan(dokl));
        expect(Math.abs(naj(t) - naj(wzor)) / skala, `${co}, ${k} największe`).toBeLessThan(2e-3);
      }

      if (s.bok) naKoncach(s.bok.M).forEach((v, i) => expect(Math.abs(v - naKoncach(rama.sily.bok.M)[i]!) / skalaM, `${co}, M w bok na końcu ${i}`).toBeLessThan(dokl));
      else expect(naj(rama.sily.bok.M) / skalaM).toBeLessThan(1e-5);
    };

    // Belka, która liczy się sama z sił na końcach, i belka z siłami podanymi z ramy.
    zgodne(policz(analizuj(belka)).analiza.stany.teraz.sily, 'belka', 1e-5);
    const zRamy = policz(analizuj(belka, undefined, otwartyPret(u, id).sily(belka)!));
    zgodne(zRamy.analiza.stany.teraz.sily, 'z ramy', 1e-5);

    // Podpory belki nie osiadają, więc ugięcie liczy się od nich.
    for (const q of belka.belka.podpory) expect(Math.abs(zRamy.analiza.stany.teraz.ugiecie[q.x === 0 ? 0 : zRamy.model.x.length - 1]!)).toBeLessThan(1e-6);
    expect(zapasBelki(zRamy).mnoznik).toBeGreaterThan(0);
  });
});

describe('rygiel ramy z zadania', () => {
  const u = portal();
  const o = otwartyPret(u, 'BC');
  const belka = o.zUkladu(u);

  it('nazywa się jak na rysunku, a na końcach ma momenty i siłę podłużną z ramy', () => {
    expect(belka.nazwa).toBe('Rygiel BC');
    expect(belka.obciazenia.map((q) => [q.id, q.rodzaj])).toEqual([['q1', 'liniowe'], ['z-ramy-Mp', 'moment'], ['z-ramy-Mk', 'moment'], ['z-ramy-N', 'sila']]);
  });
  it('kombinacje biorą moment i obciążenie razem, więc nie mnożą się na niby układy', () => {
    const [sama, zRamy] = [policz(analizuj(belka)), policz(analizuj(belka, undefined, o.sily(belka)!))];
    const M = zRamy.analiza.stany.teraz.sily.M;
    // Wszystko jest z jednego przypadku, a obciążenie z pręta i z węzła to jego dwie części.
    expect(Math.max(...zRamy.analiza.sgn.Mmax)).toBeLessThan(Math.max(...sama.analiza.sgn.Mmax));
    expect(Math.max(...zRamy.analiza.sgn.Mmax)).toBeGreaterThan(1.4 * Math.max(...M));
    expect(zRamy.analiza.uwagi.some((q) => q.tresc.includes('unosi się'))).toBe(false);
  });
  it('próba bierze ten sam pręt bez siły podłużnej, bo zgina tylko w pionie', () => {
    const w = proba(o.doProby(belka), { materialy: 'srednie' });
    expect(w.ok && w.proba.mnoznikGraniczny).toBeGreaterThan(1);
    expect(o.doProby(belka)).toBe(o.doProby(belka));
  });
  it('inny przekrój w belce zmienia rygiel, rozkład momentów w ramie i tylko ten jeden pręt', () => {
    const wyzsza: Projekt = { ...belka, przekroj: { ksztalt: 'prostokat', b: 300, h: 800 } };
    const nowy = zUklad.parse(o.doUkladu(wyzsza));

    const h = (id: string) => {
      const s = nowy.przekroje.find((q) => q.id === pret(nowy, id).przekroj)!;

      return s.rodzaj === 'ksztalt' && s.ksztalt.h;
    };

    expect([h('AB'), h('BC'), h('DC')]).toEqual([300, 800, 300]);
    const M = (b: Projekt) => (b.obciazenia.find((q) => q.id === 'z-ramy-Mk') as { M: number }).M;
    expect(M(o.zUkladu(nowy))).not.toBeCloseTo(M(belka), 1);
    // Przykład dopasowuje się do nowego kształtu i dalej jest przykładem.
    expect(maPrzykladoweZbrojenie(o.zUkladu(nowy))).toBe(true);
  });
  it('zbrojenie, beton i obciążenie z belki trafiają do dokumentu i wracają bez zmian', () => {
    const zmieniona: Projekt = {
      ...belka, materialy: { ...belka.materialy, beton: 'C40/50' }, zbrojenie: { ...belka.zbrojenie, prety: belka.zbrojenie.prety.map((g) => ({ ...g, srednica: 25 })) },
      obciazenia: [...belka.obciazenia.map((q) => (q.id === 'q1' ? { ...q, q1: 30, q2: 30 } : q)), { id: 'P9', nazwa: 'Ściana', dzialanie: 'G', rodzaj: 'sila', x: 2, P: 12, mimosrod: 0 }],
    };

    const nowy = zUklad.parse(o.doUkladu(zmieniona));
    const wraca = o.zUkladu(nowy);
    expect(wraca.zbrojenie).toEqual(zmieniona.zbrojenie);
    expect(wraca.materialy.beton).toBe('C40/50');
    expect(wraca.obciazenia.filter((q) => !jestZRamy(q)).map((q) => [q.id, q.dzialanie, 'q1' in q ? q.q1 : 'P' in q ? q.P : null])).toEqual([['q1', 'A', 30], ['P9', 'G', 12]]);
    expect(maPrzykladoweZbrojenie(wraca)).toBe(false);
    expect(nowy.materialy).toHaveLength(2);
  });
  it('belka bez zmian to ta sama konstrukcja', () => expect(o.doUkladu(belka)).toBe(u));
});

it('obciążenie pochyłego rygla zmienione w belce zostaje na pręcie w jego osiach', () => {
  const u = dach();
  const o = otwartyPret(u, 'BC');
  const belka = o.zUkladu(u);
  const q = belka.obciazenia.find((k) => k.id === 'q1')! as { q1: number; pochylenie?: number };
  // 12 kN na metr rzutu, a połać ma nachylenie 1:2.
  expect(q.q1).toBeCloseTo(12 * (2 / Math.sqrt(5)), 9);
  const podwojna: Projekt = { ...belka, obciazenia: belka.obciazenia.map((k) => (k.id === 'q1' && k.rodzaj === 'liniowe' ? { ...k, q1: 2 * k.q1, q2: 2 * k.q2 } : k)) };
  const wraca = o.zUkladu(zUklad.parse(o.doUkladu(podwojna))).obciazenia.find((k) => k.id === 'q1')! as { q1: number; pochylenie?: number };
  expect(wraca.q1).toBeCloseTo(2 * q.q1, 9);
  expect(wraca.pochylenie).toBeCloseTo(q.pochylenie!, 6);
});

it('słup i pręt kratownicy nie otwierają się jak belka', () => {
  const u = portal();
  expect(u.prety.map((q) => daSieOtworzyc(u, q))).toEqual([false, true, false]);
  expect(ukladZe(SCHEMATY[13]!).prety.some((q) => daSieOtworzyc(ukladZe(SCHEMATY[13]!), q))).toBe(false);
  expect(punkt([1, 2])).toEqual({ x: 1, y: 2, z: 0 });
});

describe('rygiel podzielony węzłami to jedna belka', () => {
  const cala = portal();
  const u = polacz(polacz(cala, { miejsce: p(2.1, 4) }), { miejsce: p(4.5, 4) });

  it('kamera podjeżdża do niego całego, od słupa do słupa, także po kliknięciu środkowego kawałka', () => {
    for (const id of ciagPreta(u, pierwszyRygiel(u))) {
      const { prety, wezly } = samRygiel(u, id);
      expect(prety).toHaveLength(3);
      expect([Math.min(...wezly.map((w) => w.x)), Math.max(...wezly.map((w) => w.x))]).toEqual([0, 6]);
    }
  });

  it('ma nazwę od końców, tę samą długość, zbrojenie i te same siły co przed podziałem', () => {
    const [a, b] = [cala, u].map((k) => {
      const o = otwartyPret(k, pierwszyRygiel(k));

      return { o, w: policz(analizuj(o.poczatek, undefined, o.sily(o.poczatek)!)) };
    }) as [{ o: ReturnType<typeof otwartyPret>; w: Policzona }, { o: ReturnType<typeof otwartyPret>; w: Policzona }];

    expect(b.o.nazwa).toBe('Rygiel BC');
    expect(b.o.poczatek.zbrojenie).toEqual(a.o.poczatek.zbrojenie);
    expect(b.o.poczatek.belka).toEqual(a.o.poczatek.belka);
    b.w.analiza.sgn.Mmax.forEach((v, i) => expect(v).toBeCloseTo(a.w.analiza.sgn.Mmax[i]!, 5));
  });

  it('każdy z jego prętów otwiera tę samą belkę, a zmiana z niej trafia do wszystkich', () => {
    const po = zbrojona(u);
    const [e] = po.elementy!.filter((q) => q.rodzaj === 'belka');
    expect(po.elementy).toHaveLength(1);
    expect(e!.prety).toHaveLength(3);

    for (const id of e!.prety) expect(otwartyPret(po, id).poczatek.zbrojenie.prety[0]!.srednica).toBe(28);
    const o = otwartyPret(po, e!.prety[1]!);
    const wyzszy = zUklad.parse(o.doUkladu({ ...o.poczatek, przekroj: { ksztalt: 'prostokat', b: 300, h: 800 } }));
    expect(new Set(e!.prety.map((id) => pret(wyzszy, id).przekroj)).size).toBe(1);
    const zObciazeniem = zUklad.parse(o.doUkladu({ ...o.poczatek, obciazenia: o.poczatek.obciazenia.map((q) => (q.id === 'q1' && q.rodzaj === 'liniowe' ? { ...q, q1: 33, q2: 33 } : q)) }));
    expect(zObciazeniem.obciazenia.filter((q) => q.rodzaj === 'liniowe')).toEqual([expect.objectContaining({ q1: 33, prety: [...e!.prety], x1: 0, x2: 6 })]);
  });

  it('węzeł wstawiony w uzbrojony rygiel zostawia jedno zbrojenie, a słup pod nim dzieli je na dwa', () => {
    const uzbrojony = zbrojona(cala);
    const zWezlem = zUklad.parse(polacz(uzbrojony, { miejsce: p(2.4, 4) }));
    expect(belki(zWezlem)).toHaveLength(1);
    expect(belki(zWezlem)[0]!.zbrojenie).toEqual(belki(uzbrojony)[0]!.zbrojenie);
    const zeSlupem = zUklad.parse(dodajPret(zWezlem, p(2.4, 0), p(2.4, 4)).u);
    expect(belki(zeSlupem).map((e) => Number(dlugoscCiagu(zeSlupem, e.prety).toFixed(3)))).toEqual([2.4, 3.6]);

    for (const e of belki(zeSlupem)) expect(Math.max(...e.zbrojenie.prety.map((g) => g.doX))).toBeCloseTo(dlugoscCiagu(zeSlupem, e.prety), 6);
    const slup = zeSlupem.prety.find((q) => q.do === belki(zeSlupem)[0]!.prety.map((id) => pret(zeSlupem, id).do)[0] && pret(zeSlupem, q.id).od !== pret(zeSlupem, belki(zeSlupem)[0]!.prety[0]!).od)!;
    const bezSlupa = zUklad.parse(usun(zeSlupem, new Set([slup.id])));
    expect(belki(bezSlupa)).toHaveLength(1);
    expect(dlugoscCiagu(bezSlupa, belki(bezSlupa)[0]!.prety)).toBeCloseTo(6, 6);
    const zPrzegubem = zUklad.parse(przelaczPrzegub(zWezlem, belki(zWezlem)[0]!.prety[1]!, 'od'));
    expect(belki(zPrzegubem)).toHaveLength(2);
  });

  it('usunięty kawałek rygla zostawia zbrojenie w reszcie', () => {
    const po = zbrojona(u);
    const [e] = po.elementy!.flatMap((q) => (q.rodzaj === 'belka' ? [q] : []));
    const reszta = zUklad.parse(usun(po, new Set([e!.prety[2]!])));
    const [zostaje] = reszta.elementy!.flatMap((q) => (q.rodzaj === 'belka' ? [q] : []));
    expect(dlugoscCiagu(reszta, zostaje!.prety)).toBeCloseTo(4.5, 6);
    expect(Math.max(...zostaje!.zbrojenie.prety.map((g) => g.doX))).toBeCloseTo(4.5, 6);
  });
});
