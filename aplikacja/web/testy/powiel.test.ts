import { ciagPreta, reakcjaWezla, ruchWezla, stanTeraz, wczytajDokument, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { przeksztalc, type Przeksztalcenie } from '@strzemie/edycja/przeksztalcenie';
import { powiel, pretyZaznaczonego, wytnij, type Powielenie } from '@strzemie/edycja/powiel';
import { dodajPret, dodajRozlozone, dodajSile, naPrecie, konce, pustyUklad, uporzadkuj, ustawKsztalt, type Punkt } from '@strzemie/edycja/uklad';
import { belkaStalowaNaStart, elementStalowy, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import { elementPreta } from '@strzemie/edycja/rygiel';
import { startowaStopa } from '@strzemie/edycja/stopa';
import { odczytajJson, pewne } from '@strzemie/silnik/granica';
import { describe, expect, it } from 'vitest';
import { unknown } from 'zod';
import { SCHEMATY, ukladZe } from '../e2e/schematy.ts';
import { policzony, roznica } from './uklad-pomoc.ts';

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });

type Wektor = readonly [number, number, number];

function obroc([x, y, z]: Wektor, t: Przeksztalcenie): Wektor {
  if (t.rodzaj === 'przesuniecie') return [x, y, z];

  if (t.rodzaj === 'lustro') return [t.os === 'x' ? -x : x, t.os === 'y' ? -y : y, t.os === 'z' ? -z : z];
  const [s, c] = [Math.sin((t.stopnie * Math.PI) / 180), Math.cos((t.stopnie * Math.PI) / 180)];

  return t.wokol === 'x' ? [x, c * y - s * z, s * y + c * z] : t.wokol === 'y' ? [c * x + s * z, y, -s * x + c * z] : [c * x - s * y, s * x + c * y, z];
}

const skretnie = (v: Wektor, t: Przeksztalcenie): Wektor => {
  const [x, y, z] = obroc(v, t);

  return t.rodzaj === 'lustro' ? [-x, -y, -z] : [x, y, z];
};

const blisko = (jest: readonly number[], mialo: readonly number[], skala: number, co: string) => jest.forEach((v, k) => expect(Math.abs(v - (mialo[k] ?? Number.NaN)), `${co}, ${k}: ${v} zamiast ${mialo[k]}`).toBeLessThan(1e-6 * Math.max(1, skala)));

function porownaj(wzor: Uklad, t: Przeksztalcenie): void {
  const { ruchy: _, ...bez } = przeksztalc(wzor, t);
  const po = uporzadkuj({ ...bez, prety: bez.prety });
  const [a, b] = [policzony(wzor), policzony(po)];
  const [sa, sb] = [stanTeraz(a), stanTeraz(b)];
  const najRuch = Math.max(...wzor.wezly.flatMap((__, i) => ruchWezla(sa, i).przesuniecie.map(Math.abs)), 1e-6);

  wzor.wezly.forEach((w, i) => {
    const [ra, rb] = [reakcjaWezla(sa, i), reakcjaWezla(sb, i)];
    const skala = Math.max(...ra.sila.map(Math.abs), ...ra.moment.map(Math.abs), 1);
    blisko(ruchWezla(sb, i).przesuniecie, obroc(ruchWezla(sa, i).przesuniecie, t), najRuch, `przesunięcie ${w.id}`);
    blisko(rb.sila, obroc(ra.sila, t), skala, `reakcja ${w.id}`);
    blisko(rb.moment, skretnie(ra.moment, t), skala, `moment podporowy ${w.id}`);
  });
}

const W_PLASZCZYZNIE: readonly Przeksztalcenie[] = [
  { rodzaj: 'przesuniecie', o: p(6, 3, 0) },
  { rodzaj: 'lustro', os: 'x', miejsce: 6 },
  { rodzaj: 'lustro', os: 'y', miejsce: -1 },
  { rodzaj: 'obrot', wokol: 'z', srodek: p(1, 2), stopnie: 90 },
  { rodzaj: 'obrot', wokol: 'z', srodek: p(1, 2), stopnie: 30 },
  { rodzaj: 'obrot', wokol: 'y', srodek: p(1, 2), stopnie: 180 },
];

const W_PRZESTRZENI: readonly Przeksztalcenie[] = [
  ...W_PLASZCZYZNIE,
  { rodzaj: 'przesuniecie', o: p(0, 0, -6) },
  { rodzaj: 'lustro', os: 'z', miejsce: -3 },
  { rodzaj: 'obrot', wokol: 'y', srodek: p(0, 0), stopnie: 90 },
  { rodzaj: 'obrot', wokol: 'y', srodek: p(2, 0, 1), stopnie: 37 },
  { rodzaj: 'obrot', wokol: 'x', srodek: p(0, 1), stopnie: -90 },
];

const nazwa = (t: Przeksztalcenie): string => (t.rodzaj === 'przesuniecie' ? 'przesunięty' : t.rodzaj === 'lustro' ? `odbity wzdłuż ${t.os}` : `obrócony o ${t.stopnie}° wokół ${t.wokol}`);

const jestPlaski = (u: Uklad): boolean => u.wezly.every((w) => w.z === 0);

describe.each(SCHEMATY)('schemat $nr: $nazwa', (s) => {
  const u = ukladZe(s);

  const mozliwe = (jestPlaski(u) ? W_PLASZCZYZNIE : W_PRZESTRZENI).filter((t) => !(u.laczniki && t.rodzaj === 'obrot' && t.stopnie % 90 !== 0 && t.wokol !== 'y'));

  it.each(mozliwe.map((t) => ({ t, jak: nazwa(t) })))('$jak ma te same siły i ugięcia, przekształcone tak samo', ({ t }) => porownaj(u, t));
});

const lezyNaPrecie = (id: string, prety: string[]) => ({ id, przypadek: 'A', prety });

const wWezle = (id: string, wezel: string | undefined) => ({ id, przypadek: 'A', wezel: wezel ?? '' });

const PRZESTRZENNA = (() => {
  let u = pustyUklad();

  for (const [a, b] of [[p(0, 0), p(0, 4)], [p(0, 4), p(6, 5)], [p(6, 5), p(6, 0)], [p(0, 4), p(0, 4, -5)], [p(0, 4, -5), p(0, 0, -5)], [p(0, 4, -5), p(6, 5)]] as const) ({ u } = dodajPret(u, a, b));

  const wezel = (q: Punkt): string => u.wezly.find((w) => Math.hypot(w.x - q.x, w.y - q.y, w.z - q.z) < 1e-6)?.id ?? '';
  const [A, B, C, D, E, F] = [p(0, 0), p(0, 4), p(6, 5), p(6, 0), p(0, 4, -5), p(0, 0, -5)].map(wezel);
  u = ustawPodpore(u, new Set([A ?? '', F ?? '']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
  u = ustawPodpore(u, new Set([D ?? '']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
  const skosna = u.wezly.map((w) => (w.id === D && w.podpora ? { ...w, podpora: { wiezy: { ...w.podpora.wiezy, x: 'wolny' as const, wokolZ: { sztywnosc: 900 }, wokolX: 'wolny' as const }, obrot: { z: 20, y: 15 } } } : w));
  const pretMiedzy = (q: string | undefined, r: string | undefined): string => u.prety.find((s) => (s.od === q && s.do === r) || (s.od === r && s.do === q))?.id ?? '';
  const [slup, rygiel, wGlab, ukos] = [pretMiedzy(A, B), pretMiedzy(B, C), pretMiedzy(B, E), pretMiedzy(E, C)];

  const obciazenia: ObciazenieUkladu[] = [
    { ...lezyNaPrecie('1', [rygiel]), rodzaj: 'liniowe', x1: 1, x2: 4, q1: 5, q2: 20, mimosrod: 120 },
    { ...lezyNaPrecie('2', [rygiel]), rodzaj: 'liniowe', x1: 0, x2: 6, q1: 8, q2: 8, naRzut: true, kat: 25 },
    { ...lezyNaPrecie('3', [slup]), rodzaj: 'sila', x: 1.5, P: 12, pochylenie: 90, mimosrod: -80 },
    { ...lezyNaPrecie('4', [ukos]), rodzaj: 'sila', x: 2, P: 9, wzgledem: 'preta', kat: 40, pochylenie: 10 },
    { ...lezyNaPrecie('5', [rygiel]), rodzaj: 'moment', x: 2.5, M: 15 },
    { ...lezyNaPrecie('6', [wGlab]), rodzaj: 'moment', x: 1, M: 7, kat: 90 },
    { ...lezyNaPrecie('7', [ukos]), rodzaj: 'moment', x: 3, M: -6, wzgledem: 'preta', kat: 30 },
    { ...lezyNaPrecie('8', [wGlab]), rodzaj: 'skrecajacy', x: 2, T: 4 },
    { ...lezyNaPrecie('9', [rygiel]), rodzaj: 'skrecajace_liniowe', x1: 1, x2: 5, t1: 1, t2: 3 },
    { ...lezyNaPrecie('10', [rygiel]), rodzaj: 'temperatura', roznica: 25, roznicaBok: -10, rownomierna: 15 },
    { ...lezyNaPrecie('11', [slup]), rodzaj: 'temperatura', roznica: -20, roznicaBok: 12 },
    { ...wWezle('12', C), rodzaj: 'silaWezla', P: 11, kat: 30, pochylenie: 50 },
    { ...wWezle('13', E), rodzaj: 'momentWezla', M: 9, kat: 20, pochylenie: 35 },
    { ...wWezle('14', A), rodzaj: 'osiadanie', ruch: { x: 3, y: -8, wokolX: 2, wokolZ: -1 } },
    { ...wWezle('15', D), rodzaj: 'osiadanie', ruch: { y: -5, z: 4, wokolY: 3 } },
  ];

  const prety = u.prety.map((q) => (q.id === rygiel ? { ...q, obrot: 10, koniecDo: { obrot: 'wolny' as const } } : q.id === ukos ? { ...q, koniecOd: { obrot: { sztywnosc: 500 }, bok: { sztywnosc: 4000 } } } : q));

  return uporzadkuj({ ...u, wezly: skosna, prety, obciazenia });
})();

describe('rama przestrzenna z każdym rodzajem obciążenia, skośną podporą i sprężynami', () => {
  it('ma w sobie wszystkie rodzaje obciążeń poza pojazdem', () => expect(new Set(PRZESTRZENNA.obciazenia.map((o) => o.rodzaj)).size).toBe(9));
  it.each(W_PRZESTRZENI.map((t) => ({ t, jak: nazwa(t) })))('$jak ma te same siły i ugięcia, przekształcone tak samo', ({ t }) => porownaj(PRZESTRZENNA, t));
});

const rysuj = (...prety: readonly (readonly [Punkt, Punkt])[]): Uklad => prety.reduce((u, [a, b]) => dodajPret(u, a, b).u, pustyUklad());

const w = (u: Uklad, q: Punkt): string => u.wezly.find((s) => Math.hypot(s.x - q.x, s.y - q.y, s.z - q.z) < 2e-3)?.id ?? 'brak';

const pretW = (u: Uklad, q: Punkt): string => u.prety.find((s) => naPrecie(...konce(u, s), q) !== null)?.id ?? 'brak';

const utwierdz = (u: Uklad, ...gdzie: readonly Punkt[]): Uklad => ustawPodpore(u, new Set(gdzie.map((q) => w(u, q))), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });

const PORTAL = (() => {
  const u = utwierdz(rysuj([p(0, 0), p(0, 4)], [p(0, 4), p(6, 4)], [p(6, 4), p(6, 0)]), p(0, 0), p(6, 0));

  return dodajSile(dodajRozlozone(u, 'BC', 20, 'dol').u, { wezel: 'B' }, 10, 'prawo').u;
})();

const calosc = (u: Uklad, reszta: Omit<Powielenie, 'kawalek'>): Uklad => {
  const kawalek = wytnij(u, pretyZaznaczonego(u, null));

  if (!kawalek) throw new Error('Nie ma czego powielić.');
  const { u: po } = powiel(u, { kawalek, ...reszta });
  const zapisany = wczytajDokument(pewne(odczytajJson(unknown(), JSON.stringify(po))));

  if (zapisany.rodzaj !== 'uklad') throw new Error('To nie jest konstrukcja z prętów.');
  expect(new Set(po.wezly.map((q) => q.id)).size).toBe(po.wezly.length);
  expect(new Set(po.obciazenia.map((q) => q.id)).size).toBe(po.obciazenia.length);

  return zapisany.uklad;
};

const o = (x: number, y: number, z = 0): Przeksztalcenie => ({ rodzaj: 'przesuniecie', o: p(x, y, z) });

const ile = (u: Uklad) => ({ prety: u.prety.length, wezly: u.wezly.length, podpory: u.wezly.filter((q) => q.podpora).length, obciazenia: u.obciazenia.length });

describe('powielanie', () => {
  it('hala: sześć ram co 6 m, z podporami, obciążeniem i łączącymi ryglami, a każda pracuje jak pierwsza', () => {
    const hala = calosc(PORTAL, { jak: [1, 2, 3, 4, 5].map((i) => o(0, 0, -6 * i)), polacz: true });
    expect(ile(hala)).toEqual({ prety: 6 * 3 + 5 * 2, wezly: 24, podpory: 12, obciazenia: 12 });
    const [jedna, wszystkie] = [policzony(PORTAL), policzony(hala)];

    for (const x of [0, 6]) {
      const mialo = reakcjaWezla(stanTeraz(jedna), PORTAL.wezly.findIndex((q) => q.id === w(PORTAL, p(x, 0)))).sila;

      for (const nr of [0, 1, 2, 3, 4, 5]) reakcjaWezla(stanTeraz(wszystkie), hala.wezly.findIndex((q) => q.id === w(hala, p(x, 0, -6 * nr)))).sila.forEach((v, k) => expect(v).toBeCloseTo(mialo[k] ?? Number.NaN, 5));
    }
  });

  it('trzy nawy obok siebie mają wspólne słupy, tak jak narysowane ręcznie', () => {
    const nawy = calosc({ ...PORTAL, obciazenia: PORTAL.obciazenia.filter((q) => q.rodzaj === 'liniowe') }, { jak: [o(6, 0), o(12, 0)], polacz: false });
    expect(ile(nawy)).toEqual({ prety: 7, wezly: 8, podpory: 4, obciazenia: 3 });
    let reczne = utwierdz(rysuj([p(0, 0), p(0, 4)], [p(0, 4), p(18, 4)], [p(18, 4), p(18, 0)], [p(6, 4), p(6, 0)], [p(12, 4), p(12, 0)]), p(0, 0), p(6, 0), p(12, 0), p(18, 0));

    for (const x of [3, 9, 15]) ({ u: reczne } = dodajRozlozone(reczne, pretW(reczne, p(x, 4)), 20, 'dol'));
    expect(roznica(reczne, nawy)).toBeNull();
  });

  it('trzy piętra: słupy stają na ryglach, a podpory zostają tylko na dole', () => {
    const pietra = calosc(PORTAL, { jak: [o(0, 4), o(0, 8)], polacz: false });
    expect(ile(pietra)).toMatchObject({ prety: 9, wezly: 8, podpory: 2 });
    expect(pietra.wezly.filter((q) => q.podpora).map((q) => q.y)).toEqual([0, 0]);
  });

  it('połowa symetrycznej ramy odbita w osi daje całą, a rygiel jest jedną belką', () => {
    const polowa = dodajRozlozone(utwierdz(rysuj([p(0, 0), p(0, 4)], [p(0, 4), p(3, 4)]), p(0, 0)), 'BC', 20, 'dol').u;
    const cala = calosc(polowa, { jak: [{ rodzaj: 'lustro', os: 'x', miejsce: 3 }], polacz: false });
    expect(roznica({ ...PORTAL, obciazenia: PORTAL.obciazenia.filter((q) => q.rodzaj === 'liniowe') }, cala)).toBeNull();
    expect(ciagPreta(cala, pretW(cala, p(4.5, 4)))).toHaveLength(2);
  });

  it('kopia położona dokładnie na wzorze niczego nie dokłada', () => expect(ile(calosc(PORTAL, { jak: [o(0, 0)], polacz: false }))).toEqual(ile(PORTAL)));

  it('kopia, której węzeł trafia w środek stojącego pręta, dzieli go i się z nim łączy', () => {
    const slup = wytnij(PORTAL, ['AB']);

    if (!slup) throw new Error('Nie ma słupa.');
    const { u, prety } = powiel(PORTAL, { kawalek: slup, jak: [o(3, 0)], polacz: false });
    expect(ile(u)).toMatchObject({ prety: 5, podpory: 3 });
    expect(prety).toHaveLength(1);
    expect(roznica(u, u)).toBeNull();
  });

  it('stojący węzeł, na który wypada środek kopiowanego pręta, dzieli kopię', () => {
    const u = dodajPret(rysuj([p(0, 0), p(6, 0)]), p(3, 2), p(3, 5)).u;
    const belka = wytnij(u, [pretW(u, p(1, 0))]);

    if (!belka) throw new Error('Nie ma belki.');
    const po = powiel(u, { kawalek: belka, jak: [o(0, 2)], polacz: false });
    expect(ile(po.u)).toMatchObject({ prety: 4, wezly: 6 });
    expect(po.prety).toHaveLength(2);
  });

  it('zaznaczone węzły powielają tylko pręty, które mają w nich oba końce', () => {
    expect(pretyZaznaczonego(PORTAL, { co: 'wezly', ids: ['A', 'B', 'D'] })).toEqual(['AB']);
    expect(pretyZaznaczonego(PORTAL, { co: 'prety', ids: ['BC'] })).toEqual(['BC']);
  });

  it('kawałek wklejony do innej konstrukcji przynosi swój materiał, przekrój i schemat', () => {
    const kawalek = wytnij(PORTAL, ['BC']);

    if (!kawalek) throw new Error('Nie ma rygla.');
    const { u } = powiel(pustyUklad(), { kawalek, jak: [o(0, 0)], polacz: false });
    expect([u.materialy.map((m) => m.id), u.przekroje.length, u.obciazenia.length, u.przypadki.map((q) => q.dzialanie)]).toEqual([['beton'], 1, 2, ['A']]);
  });
});

describe('to, co leży na pręcie po jednej stronie, po odbiciu leży po drugiej', () => {
  const wLustrze: Przeksztalcenie = { rodzaj: 'lustro', os: 'x', miejsce: 0 };
  const katowy = { ksztalt: 'katowy', bw: 300, h: 600, bf: 600, hf: 150, polka: 'dol', strona: 'prawa', usztywniony: false } as const;
  const zKatowym = ustawKsztalt(PRZESTRZENNA, new Set(PRZESTRZENNA.prety.map((q) => q.id)), katowy);

  it.each(W_PRZESTRZENI.map((t) => ({ t, jak: nazwa(t) })))('rama z przekrojem kątowym: $jak ma te same siły', ({ t }) => porownaj(zKatowym, t));

  it('belki, które trzymają stalowy pas w 1 m i 2,5 m od lewej, trzymają go tyle samo od prawej', () => {
    const u = belkaStalowaNaStart();
    const zBelkami = zmienElementStalowy(u, { gornyPas: { trzyma: 'belki', czescDlugosci: [0.2, 0.5] } });
    expect(elementStalowy(przeksztalc(zBelkami, wLustrze)).gornyPas).toEqual({ trzyma: 'belki', czescDlugosci: [0.5, 0.8] });
  });

  it('pręty i strzemiona belki, które kończyły się 1,5 m od lewej, kończą się 1,5 m od prawej', () => {
    const goly = rysuj([p(0, 0), p(6, 0)]);
    const id = pretW(goly, p(1, 0));
    const e = elementPreta(goly, id);
    const [pierwsze] = e.zbrojenie.prety;

    if (!pierwsze) throw new Error('Belka nie ma prętów.');
    const u: Uklad = { ...goly, elementy: [{ ...e, zbrojenie: { ...e.zbrojenie, prety: [{ ...pierwsze, odX: 0, doX: 1.5 }] } }] };
    const odbita = przeksztalc(u, wLustrze).elementy?.[0];
    expect(odbita?.rodzaj === 'belka' ? odbita.zbrojenie.prety.map(({ odX, doX }) => [odX, doX]) : null).toEqual([[4.5, 6]]);
    expect(przeksztalc(przeksztalc(u, wLustrze), wLustrze)).toEqual(u);
  });

  it('moment, który siła pozioma daje na wysokości 2 m nad stopą, zostaje jej momentem po każdym odbiciu i obrocie', () => {
    const start = startowaStopa();
    const [V, L, B] = [500, 30, -12];
    const razem = { V, H: { L, B }, M: { L: 2 * L, B: 2 * B } };
    const u: Uklad = { ...start, elementy: start.elementy?.map((e) => (e.rodzaj === 'stopa' ? { ...e, stopa: { ...e.stopa, przesuniecie: { L: 0.2, B: 0.1 } }, sily: [{ id: 'z', nazwa: 'Z', sytuacja: 'trwala' as const, sily: { rodzaj: 'obliczeniowe' as const, razem } }] } : e)) };

    for (const t of [wLustrze, { rodzaj: 'lustro', os: 'z', miejsce: 0 }, ...[90, 180, 270].map((stopnie) => ({ rodzaj: 'obrot', wokol: 'y', srodek: p(0, 0), stopnie }) as const)] satisfies Przeksztalcenie[]) {
      const e = przeksztalc(u, t).elementy?.find((q) => q.rodzaj === 'stopa');
      const s = e?.sily?.[0]?.sily;

      if (!e || s?.rodzaj !== 'obliczeniowe') throw new Error('Nie ma sił na stopę.');
      const [x, , z] = obroc([L, 0, B], t);
      const [dx, , dz] = obroc([0.2, 0, 0.1], t);
      expect([s.razem.H.L, s.razem.H.B, s.razem.M.L, s.razem.M.B].map((v) => Number(v.toFixed(9)) + 0), nazwa(t)).toEqual([x, z, 2 * x, 2 * z].map((v) => Number(v.toFixed(9)) + 0));
      expect([e.stopa.przesuniecie.L, e.stopa.przesuniecie.B].map((v) => Number(v.toFixed(9)) + 0)).toEqual([dx, dz].map((v) => Number(v.toFixed(9)) + 0));
    }
  });

  it('kopie, które zachodzą na siebie, mają obciążenia o różnych numerach i każdy metr obciążony raz', () => {
    const goly = rysuj([p(0, 0), p(6, 0)]);
    const u = dodajRozlozone(goly, pretW(goly, p(1, 0)), 20, 'dol').u;
    const po = calosc(u, { jak: [o(5, 0), o(10, 0)], polacz: false });
    expect(new Set(po.obciazenia.map((q) => q.id)).size).toBe(po.obciazenia.length);
    expect(po.obciazenia.reduce((s, q) => s + (q.rodzaj === 'liniowe' ? q.q1 * (q.x2 - q.x1) : 0), 0)).toBeCloseTo(20 * 16, 6);
  });
});

describe.each(SCHEMATY)('kopia schematu $nr postawiona obok', (s) => {
  const u = ukladZe(s);
  const obok = calosc(u, { jak: [o(1000, 0, jestPlaski(u) ? 0 : 1000)], polacz: false });

  it('nie zmienia wzoru i sama ma jego siły', () => {
    const [a, b] = [policzony(u), policzony(obok)];
    const [sa, sb] = [stanTeraz(a), stanTeraz(b)];

    u.wezly.forEach((q, i) => {
      const dx = jestPlaski(u) ? 0 : 1000;
      const mialo = reakcjaWezla(sa, i).sila;
      const skala = Math.max(1, ...mialo.map(Math.abs));

      for (const gdzie of [q, { x: q.x + 1000, y: q.y, z: q.z + dx }]) {
        const tam = obok.wezly.flatMap((v, j) => (Math.hypot(v.x - gdzie.x, v.y - gdzie.y, v.z - gdzie.z) < 2e-3 ? [reakcjaWezla(sb, j).sila] : []));
        expect(tam.some((r) => r.every((v, k) => Math.abs(v - (mialo[k] ?? Number.NaN)) < 1e-3 * skala)), `węzeł ${q.id}`).toBe(true);
      }
    });
  });
});
