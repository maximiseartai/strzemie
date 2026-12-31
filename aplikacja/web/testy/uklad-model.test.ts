import { describe, expect, it } from 'vitest';
import { reakcjaWezla, slupNaPodporach, stanTeraz, wczytajDokument, type Uklad } from '@strzemie/uklady';
import { jestCienki, miejsce, punkt, SCHEMATY, ukladZe, type Schemat } from '../e2e/schematy.ts';
import {
  czesciObciazenia, dodajMoment, dodajPret, dodajRozlozone, dodajSile, dlugosc, KIERUNKI, linie, naPrecie, nastepnyTyp, konce, osadzWezel, poloz, pret, przelaczPrzegub, przelaczPrzegubWezla, przesunWezel, pustyUklad, rozsun,
  skrzyzowania, usun, ustawDlugosc, ustawKratownice, wezel, zmienObciazenie, type IdKierunku, type Miejsce, type Punkt,
} from '@strzemie/edycja/uklad';
import { CZESCI_KONSTRUKCJI } from '../src/uklad/opisy.ts';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { policzony, roznica, zNastepnaRama } from './uklad-pomoc.ts';

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });
const rysuj = (...prety: [Punkt, Punkt][]): Uklad => prety.reduce((u, [a, b]) => dodajPret(u, a, b).u, pustyUklad());
const litera = (u: Uklad, q: Punkt): string => u.wezly.find((w) => Math.hypot(w.x - q.x, w.y - q.y, w.z - q.z) < 2e-3)!.id;
const pretW = (u: Uklad, q: Punkt) => u.prety.find((s) => naPrecie(...konce(u, s), q) !== null)!;
const poprawny = (u: Uklad): Uklad => { const d = wczytajDokument(JSON.parse(JSON.stringify(u))); return d.rodzaj === 'uklad' ? d.uklad : (() => { throw new Error('belka'); })(); };

/** Składa schemat tymi samymi funkcjami, których używają narzędzia na ekranie. */
function narysuj(s: Schemat): Uklad {
  let u = s.prety.filter((_, i) => !s.naSobie || i > 2).reduce((k, [a, b]) => dodajPret(k, punkt(s.wezly[a]!), punkt(s.wezly[b]!), s.kratownica ?? false).u, pustyUklad());
  if (s.naSobie) {
    // Belka rysowana jednym pociągnięciem nad dwiema, które już stoją.
    u = rysuj([punkt(s.wezly[4]!), punkt(s.wezly[5]!)], [punkt(s.wezly[6]!), punkt(s.wezly[7]!)], [punkt(s.wezly[0]!), punkt(s.wezly[3]!)]);
    for (let q = skrzyzowania(u)[0]; q; q = skrzyzowania(u)[0]) u = poloz(u, q);
  }
  for (const [i, [rodzaj, kat = 0, wBok = false]] of Object.entries(s.podpory)) u = ustawPodpore(u, new Set([litera(u, punkt(s.wezly[Number(i)]!))]), { rodzaj, kat, wBok });
  for (const w of s.przeguby ?? []) u = przelaczPrzegubWezla(u, litera(u, punkt(s.wezly[w]!)));
  for (const [i, w] of s.przegubyPreta ?? []) { const q = pretW(u, miejsce(s, { pret: i, t: 0.5 })); u = przelaczPrzegub(u, q.id, q.od === litera(u, punkt(s.wezly[w]!)) ? 'od' : 'do'); }
  const kierunek = (k: readonly number[]) => (Object.keys(KIERUNKI) as IdKierunku[]).find((id) => KIERUNKI[id].every((v, i) => v === k[i]))!;
  for (const [g, k, P] of s.sily ?? []) {
    const q = miejsce(s, g);
    const naPrecieT = (): Miejsce => { const r = pretW(u, q); return { pret: r.id, t: naPrecie(...konce(u, r), q)! }; };
    ({ u } = dodajSile(u, typeof g === 'number' ? { wezel: litera(u, q) } : naPrecieT(), P, kierunek(k)));
  }
  for (const [i, k, q] of s.rozlozone ?? []) ({ u } = dodajRozlozone(u, pretW(u, miejsce(s, { pret: i, t: 0.4 })).id, q, kierunek(k)));
  for (const [w, M] of s.momenty ?? []) ({ u } = dodajMoment(u, { wezel: litera(u, punkt(s.wezly[w]!)) }, M));
  if (!s.kratownica) s.prety.forEach((_, i) => { const q = pretW(u, miejsce(s, { pret: i, t: 0.33 })); const h = u.przekroje.find((t) => t.id === q.przekroj)!; if (h.rodzaj === 'ksztalt' && (h.ksztalt.h === 300) !== jestCienki(s, i)) u = nastepnyTyp(u, q.id); });
  return poprawny(u);
}

describe.each(SCHEMATY)('schemat $nr: $nazwa', (s) => {
  it('narysowany daje te same reakcje i przemieszczenia co złożony wprost', () => expect(roznica(ukladZe(s), narysuj(s))).toBeNull());
  it.runIf(s.reakcje)('reakcje zgadzają się ze źródłem', () => {
    const u = narysuj(s);
    const stan = stanTeraz(policzony(u));
    for (const [i, r] of Object.entries(s.reakcje!)) {
      const { sila } = reakcjaWezla(stan, u.wezly.findIndex((w) => w.id === litera(u, punkt(s.wezly[Number(i)]!))));
      if (r.x !== undefined) expect(Math.abs(sila[0] - r.x), `${i}, w prawo: ${sila[0]}`).toBeLessThan(s.tolerancja ?? 0.01);
      if (r.y !== undefined) expect(Math.abs(sila[1] - r.y), `${i}, w górę: ${sila[1]}`).toBeLessThan(s.tolerancja ?? 0.01);
    }
  });
});

const PORTAL = rysuj([p(0, 0), p(0, 4)], [p(0, 4), p(6, 4)], [p(6, 4), p(6, 0)]);

describe('rysowanie', () => {
  it('węzły nazywają się literami, a pręty literami węzłów', () => {
    expect(PORTAL.wezly.map((w) => w.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(PORTAL.prety.map((q) => q.id)).toEqual(['AB', 'BC', 'DC']);
  });
  it('koniec, który dotyka pręta, jest z nim połączony, a obciążenie zostaje jedno', () => {
    const zQ = dodajRozlozone(PORTAL, 'BC', 20, 'dol').u;
    const u = poprawny(dodajPret(zQ, p(3, 4), p(3, 0)).u);
    expect(u.prety).toHaveLength(5);
    expect(u.obciazenia).toMatchObject([{ prety: ['BE', 'EC'], x1: 0, x2: 6 }]);
    expect(skrzyzowania(u)).toEqual([]);
  });
  it('pręt przez istniejące węzły łączy się z każdym i nie powtarza tego, co już stoi', () => {
    const u = dodajPret(rysuj([p(0, 0), p(2, 0)], [p(2, 0), p(2, 3)]), p(0, 0), p(5, 0)).u;
    expect(u.prety.map((q) => q.id)).toEqual(['AB', 'BC', 'BD']);
  });
  it('dwa pręty, które się krzyżują, łączy dopiero węzeł albo położenie jednego na drugim', () => {
    const krzyz = rysuj([p(0, 0), p(4, 4)], [p(0, 4), p(4, 0)]);
    expect(skrzyzowania(krzyz)).toMatchObject([{ miejsce: p(2, 2) }]);
    const lezy = poprawny(poloz(krzyz, skrzyzowania(krzyz)[0]!));
    expect([lezy.prety.length, lezy.laczniki?.length, skrzyzowania(lezy).length]).toEqual([4, 1, 0]);
  });
  it('usunięty pręt zabiera swoją część obciążenia, a reszta zostaje na pozostałych', () => {
    const ciagly = dodajPret(dodajRozlozone(PORTAL, 'BC', 20, 'dol').u, p(2, 4), p(2, 0)).u;
    const u = poprawny(usun(ciagly, new Set(['BE'])));
    expect(u.obciazenia).toMatchObject([{ prety: ['EC'], x1: 0, x2: 4 }]);
    expect(usun(u, new Set(u.wezly.map((w) => w.id)))).toMatchObject({ prety: [], wezly: [], obciazenia: [] });
  });
});

describe('zmiana położenia', () => {
  it('nowy wymiar rozsuwa konstrukcję, więc słupy zostają pionowe, a obciążenie sięga do końca rygla', () => {
    const u = poprawny(rozsun(dodajRozlozone(PORTAL, 'BC', 20, 'dol').u, 'x', 0, 8));
    expect(linie(u, 'x')).toEqual([0, 8]);
    expect(u.obciazenia).toMatchObject([{ x1: 0, x2: 8 }]);
    expect(ustawDlugosc(u, 'AB', 5).wezly.map((w) => w.y)).toEqual([0, 5, 5, 0]);
  });
  it('siła zostaje w tej samej części pręta, gdy ciągnie się jego węzeł', () => {
    const u = przesunWezel(dodajSile(PORTAL, { pret: 'BC', t: 0.25 }, 10, 'dol').u, 'C', p(10, 4));
    expect(u.obciazenia).toMatchObject([{ x: 2.5 }]);
  });
  it('węzeł puszczony na innym zrasta się z nim, a puszczony na pręcie dzieli go', () => {
    const wolny = rysuj([p(0, 0), p(6, 0)], [p(1, 3), p(5, 3)]);
    const naKoncu = osadzWezel(przesunWezel(wolny, 'C', p(0, 0.0005)), 'C');
    expect(naKoncu.wezly).toHaveLength(3);
    const naPrecie_ = poprawny(osadzWezel(przesunWezel(wolny, 'C', p(2, 0)), 'C'));
    expect(naPrecie_.prety).toHaveLength(3);
    expect(dlugosc(naPrecie_, pret(naPrecie_, 'AC'))).toBeCloseTo(2, 9);
  });
  it('węzła nie da się wsunąć w sąsiedni, bo pręt straciłby kierunek', () => expect(przesunWezel(PORTAL, 'B', p(6, 4))).toBe(PORTAL));
});

it('następna rama w głębi jest taka sama, ma rygle do poprzedniej, podpory i obciążenia', () => {
  let u = ustawPodpore(PORTAL, new Set(['A', 'D']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
  u = dodajSile(dodajRozlozone(u, 'BC', 20, 'dol').u, { wezel: 'B' }, 10, 'prawo').u;
  const dwie = poprawny(zNastepnaRama(u, 4));
  expect([dwie.prety.length, dwie.wezly.filter((w) => w.podpora).length, dwie.obciazenia.length, dwie.ruchy]).toEqual([8, 4, 4, undefined]);
  expect(linie(dwie, 'z')).toEqual([-4, 0]);
  // Dwie jednakowe ramy obok siebie pracują tak samo jak jedna. Łączące rygle są nieobciążone.
  const [jedna, obie] = [policzony(u), policzony(dwie)];
  const R = (w: typeof jedna, i: number) => reakcjaWezla(stanTeraz(w), i).sila;
  expect(R(obie, 0)[1]).toBeCloseTo(R(jedna, 0)[1], 6);
  expect(zNastepnaRama(dwie, 5).prety).toHaveLength(13);
});

const narysowana = (prety: readonly (readonly [Punkt, Punkt])[]) => poprawny(prety.reduce((u, [a, b]) => dodajPret(u, a, b, true).u, pustyUklad()));

it('krzyżulec dorysowany do pasa nie robi z kratownicy ramy, niezależnie od tego, co było pierwsze', () => {
  const [pas, krzyzulce] = [[[p(0, 0), p(8, 0)]], [[p(0, 0), p(2, 2)], [p(2, 2), p(4, 0)], [p(4, 0), p(6, 2)], [p(6, 2), p(8, 0)]]] as const;
  const [najpierwPas, naKoncuPas] = [narysowana([...pas, ...krzyzulce]), narysowana([...krzyzulce, ...pas])];

  expect(najpierwPas.prety.map((q) => [q.praca, q.koniecOd, q.koniecDo])).toEqual(najpierwPas.prety.map(() => ['osiowa', undefined, undefined]));
  expect(najpierwPas.prety).toHaveLength(naKoncuPas.prety.length);
});

it('kratownica to przeguby w każdym węźle, a powrót oddaje sztywne', () => {
  const k = poprawny(ustawKratownice(PORTAL, true));
  expect(k.prety.every((q) => q.praca === 'osiowa')).toBe(true);
  expect(ustawKratownice(k, false).prety.map((q) => [q.praca, q.material])).toEqual([[undefined, 'beton'], [undefined, 'beton'], [undefined, 'beton']]);
});

it('siła w głąb robi z ramy płaskiej przestrzenną, a cofnięta oddaje jej trzy ruchy', () => {
  const { u, id } = dodajSile(PORTAL, { wezel: 'B' }, 5, 'glab');
  expect(u.ruchy).toBeUndefined();
  expect(zmienObciazenie(u, id, (o) => ({ id: o.id, przypadek: o.przypadek, rodzaj: 'silaWezla', wezel: 'B', P: 5 })).ruchy).toEqual(['x', 'y', 'wokolZ']);
});

it('obciążenie ciągu podzielone na pręty daje w sumie to samo', () => {
  const u = dodajPret(dodajRozlozone(PORTAL, 'BC', 20, 'dol').u, p(2, 4), p(2, 0)).u;
  const [o] = u.obciazenia;
  const osobno: Uklad = { ...u, obciazenia: 'prety' in o! ? czesciObciazenia(u, o) : [] };
  const zPodpora = (q: Uklad) => ustawPodpore(q, new Set(['A', 'D', 'F']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
  expect(roznica(zPodpora(u), poprawny(zPodpora(osobno)))).toBeNull();
  expect(wezel(u, 'E')).toMatchObject({ x: 2, y: 4 });
});

it('okrągły słup z zapisu, którego ekran jeszcze nie rysuje, przetrwa przesunięcie, podział i dorysowany rygiel', () => {
  const u0 = slupNaPodporach({ wysokosc: 4, przekroj: { ksztalt: 'kolo', srednica: 400 }, dol: 'utwierdzony', gora: 'wolny', sily: [{ nazwa: 'Dach', N: 200 }] });
  const slup = u0.elementy![0]!;
  const gora = u0.wezly.toSorted((a, b) => b.y - a.y)[0]!;
  const wyzszy = poprawny(przesunWezel(u0, gora.id, { ...gora, y: gora.y + 1 }));
  expect(wyzszy.elementy).toEqual([slup]);
  // Rygiel dochodzi w połowie wysokości, więc słup dzieli się na dwa pręty, ale zostaje jednym słupem.
  const zRyglem = poprawny(dodajPret(wyzszy, { x: gora.x, y: 2, z: gora.z }, { x: gora.x + 5, y: 2, z: gora.z }).u);
  expect(zRyglem.prety).toHaveLength(3);
  expect(zRyglem.elementy).toMatchObject([{ rodzaj: 'slup', zbrojenie: 'zbrojenie' in slup ? slup.zbrojenie : null, prety: [expect.any(String), expect.any(String)] }]);
  expect(CZESCI_KONSTRUKCJI.find((c) => c.nazwa === 'Zbrojenie')!.opis(zRyglem)).toBe('1 słup');
});
