import { doMiejsc } from '@strzemie/silnik/zapis';
import {
  jestSlupem, mnoznikiTeraz, najgorszaKombinacja, przedzialyPreta, wartosc, type KombinacjaRamy, type ObciazenieUkladu, type Policzony, type RamaWKombinacjach, type Stan, type Uklad,
} from '@strzemie/uklady';
import { mechanizmZeStatyki, nosnoscStatyczna, przygotujNosnosc, type Mechanizm, type Miejsce, type NosnoscPreta, type Rozklad, type ZadanieGraniczne } from './nosnosc.ts';
import { jestPlaski } from './zadanie.ts';

export type RodzajMechanizmu = 'belkowy' | 'przechylowy' | 'zlozony' | 'wezlowy';

export interface NazwanyMechanizm {
  rodzaj: RodzajMechanizmu;
  prety: readonly string[];
}

export interface NosnoscRamy {
  mnoznik: number;
  zadanie: ZadanieGraniczne;
  mechanizm: Mechanizm;
  nazwa: NazwanyMechanizm;
  rozklad: Rozklad;
  kombinacja: KombinacjaRamy | null;
}

export type WynikNosnosciRamy = { ok: true; wynik: NosnoscRamy } | { ok: false; powod: string };

const NIERUCHOMY = 1e-6;

const NA_KONCU = 1e-6;

const dlugosc = ([x, y]: readonly [number, number]): number => Math.hypot(x, y);

export function nazwijMechanizm({ uklad, wynik: { model } }: ZadanieGraniczne, m: Mechanizm): NazwanyMechanizm {
  const naKoncach = m.kawalki.flatMap((k) => [...(k.od < NA_KONCU ? [dlugosc(k.uOd)] : []), ...(k.do > model.prety[k.pret]!.L - NA_KONCU ? [dlugosc(k.uDo)] : [])]);
  const najdalej = Math.max(...m.kawalki.flatMap((k) => [dlugosc(k.uOd), dlugosc(k.uDo)]));
  const wPrzesle = m.przeguby.filter(({ pret, x }) => x > NA_KONCU && x < model.prety[pret]!.L - NA_KONCU);
  const id = (nr: number): string => uklad.prety[nr]!.id;
  const bezPowtorzen = (numery: readonly number[]): string[] => [...new Set(numery)].map(id);

  if (Math.max(...naKoncach, 0) <= NIERUCHOMY * najdalej) return { rodzaj: 'belkowy', prety: bezPowtorzen(wPrzesle.map((q) => q.pret)) };

  if (najdalej === 0) return { rodzaj: 'wezlowy', prety: [] };
  const slupy = bezPowtorzen(m.kawalki.filter((k) => jestSlupem(model.prety[k.pret]!) && Math.abs(k.obrot) > NIERUCHOMY).map((k) => k.pret));

  return { rodzaj: wPrzesle.length > 0 ? 'zlozony' : 'przechylowy', prety: slupy };
}

export function momentWMiejscu(wynik: Policzony, stan: Stan, { pret, x }: Miejsce): number {
  const przedzialy = przedzialyPreta(wynik, stan, pret, 'M');
  const p = przedzialy.find((q) => x <= q.do + NA_KONCU) ?? przedzialy.at(-1)!;

  return wartosc(p.a, Math.min(Math.max(x - p.od, 0), p.do - p.od));
}

interface Zalamanie extends Miejsce {
  kat: number;
}

const pracaMomentow = (wynik: Policzony, zalamania: readonly Zalamanie[]) => (stan: Stan): number => zalamania.reduce((s, q) => s + q.kat * momentWMiejscu(wynik, stan, q), 0);

const pracaPrzegubow = (nosnosci: readonly NosnoscPreta[], zalamania: readonly Zalamanie[]): number => zalamania.reduce((s, { pret, x, kat }) => {
  const { dol, gora } = nosnosci[pret]!.w(x);

  return s + Math.abs(kat) * (kat > 0 ? dol : gora);
}, 0);

function razyMnoznik(o: ObciazenieUkladu, c: number): ObciazenieUkladu[] {
  if (c === 0) return [];

  switch (o.rodzaj) {
    case 'sila': case 'silaWezla': return [{ ...o, P: c * o.P }];
    case 'moment': case 'momentWezla': return [{ ...o, M: c * o.M }];
    case 'liniowe': return [{ ...o, q1: c * o.q1, q2: c * o.q2 }];
    case 'skrecajacy': return [{ ...o, T: c * o.T }];
    case 'skrecajace_liniowe': return [{ ...o, t1: c * o.t1, t2: c * o.t2 }];
    case 'pojazd': return [{ ...o, osie: o.osie.map((q) => ({ ...q, P: c * q.P })) }];
    case 'temperatura': case 'osiadanie': return [];
    default: return o satisfies never;
  }
}

const RAZEM = 'razem';

export function jednoObciazenie({ model: policzony, modelWPlaszczyznie: model = policzony }: Policzony, mnozniki: readonly number[]): Uklad {
  const { elementy: _, kombinacje: __, obwiednia: ___, klimat: ____, ...uklad } = model.uklad;
  const nr = new Map(uklad.przypadki.map((p, k) => [p.id, k]));
  const zMnoznikiem = (o: ObciazenieUkladu): ObciazenieUkladu[] => razyMnoznik(o, mnozniki[nr.get(o.przypadek)!]!);

  const ciezar = uklad.przypadki.flatMap((p, k) => (p.ciezarWlasny && mnozniki[k] !== 0 ? model.prety.filter((q) => q.cechy.ciezar > 0).map((q): ObciazenieUkladu => {
    const q1 = mnozniki[k]! * q.cechy.ciezar;

    return { id: `ciezar ${q.nr}`, przypadek: RAZEM, rodzaj: 'liniowe', prety: [q.dane.id], x1: 0, x2: q.L, q1, q2: q1 };
  }) : []));

  return {
    ...uklad, przypadki: [{ id: RAZEM, nazwa: '', dzialanie: 'G' }],
    obciazenia: [...ciezar, ...uklad.obciazenia.flatMap(zMnoznikiem).map((o) => ({ ...o, przypadek: RAZEM }))],
  };
}

type Proba = { ok: true; wynik: Omit<NosnoscRamy, 'kombinacja'> } | { ok: false; powod: string };

const NIC_NIE_ZLAMIE = 'To obciążenie nie złamie ramy, choćby rosło bez końca.';

function policz(rama: Policzony, mnozniki: readonly number[], nosnosci: readonly NosnoscPreta[]): Proba {
  const p = przygotujNosnosc(jednoObciazenie(rama, mnozniki), nosnosci);

  if (!p.ok) return p;
  const graniczna = nosnoscStatyczna(p.zadanie);
  const mechanizm = graniczna && mechanizmZeStatyki(p.zadanie, graniczna);

  if (!graniczna || !mechanizm) return { ok: false, powod: NIC_NIE_ZLAMIE };

  return { ok: true, wynik: { mnoznik: graniczna.mnoznik, zadanie: p.zadanie, mechanizm, nazwa: nazwijMechanizm(p.zadanie, mechanizm), rozklad: graniczna.rozklad } };
}

function podstawoweMechanizmy({ model: { prety, wezly } }: Policzony): Zalamanie[][] {
  const naKoncach = (nr: number, dol: number, gora: number): Zalamanie[] => [{ pret: nr, x: 0, kat: dol }, { pret: nr, x: prety[nr]!.L, kat: gora }];
  const belkowe = prety.map(({ nr, L }): Zalamanie[] => [...naKoncach(nr, -1, -1), { pret: nr, x: L / 2, kat: 2 }]);
  const pietra = [...Map.groupBy(prety.filter(jestSlupem), (p) => doMiejsc(Math.min(wezly[p.od]!.y, wezly[p.do]!.y), 2)).values()];
  const przechylowe = pietra.flatMap((slupy) => [1, -1].map((znak) => slupy.flatMap(({ nr }) => naKoncach(nr, znak, -znak))));

  return [...belkowe, ...belkowe.map((m) => m.map((q) => ({ ...q, kat: -q.kat }))), ...przechylowe];
}

const NAJLEPSZYCH_NA_START = 4;

const NAJWIECEJ_POPRAWEK = 6;

function najgorszaNosnosc(r: RamaWKombinacjach, nosnosci: readonly NosnoscPreta[]): WynikNosnosciRamy {
  const { rama } = r;
  const policzone = new Map<string, Proba & { kombinacja: KombinacjaRamy }>();
  const dla = (zalamania: readonly Zalamanie[]) => najgorszaKombinacja(r, 'sgn', pracaMomentow(rama, zalamania), ['prosta']);

  const licz = (kombinacja: KombinacjaRamy): Proba & { kombinacja: KombinacjaRamy } => {
    const klucz = kombinacja.mnozniki.join(' ');
    const jest = policzone.get(klucz) ?? { ...policz(rama, kombinacja.mnozniki, nosnosci), kombinacja };
    policzone.set(klucz, jest);

    return jest;
  };

  const starty = podstawoweMechanizmy(rama).map((zalamania) => {
    const kombinacja = dla(zalamania);

    return { kombinacja, zGory: kombinacja.skutek > 0 ? pracaPrzegubow(nosnosci, zalamania) / kombinacja.skutek : Infinity };
  }).toSorted((a, b) => a.zGory - b.zGory).slice(0, NAJLEPSZYCH_NA_START);

  for (const { kombinacja } of starty) {
    let teraz = licz(kombinacja);

    for (let i = 0; i < NAJWIECEJ_POPRAWEK && teraz.ok; i++) {
      const { mechanizm } = teraz.wynik;
      const nastepna = licz(dla(mechanizm.przeguby.map((q, k) => ({ ...q, kat: mechanizm.zalamania[k]! }))));

      if (nastepna === teraz) break;
      teraz = nastepna;
    }
  }

  const udane = [...policzone.values()].flatMap((p) => (p.ok ? [{ ...p.wynik, kombinacja: p.kombinacja }] : []));
  const [pierwsza] = policzone.values();

  if (udane.length === 0) return { ok: false, powod: pierwsza && !pierwsza.ok ? pierwsza.powod : NIC_NIE_ZLAMIE };

  return { ok: true, wynik: udane.reduce((a, b) => (b.mnoznik < a.mnoznik ? b : a)) };
}

export function nosnoscRamy(rama: RamaWKombinacjach | Policzony, nosnosci: readonly NosnoscPreta[]): WynikNosnosciRamy {
  const { uklad } = ('wersje' in rama ? rama.rama : rama).model;

  if (!jestPlaski(uklad)) return { ok: false, powod: 'Mechanizm zniszczenia liczy się dla ramy płaskiej, a ta jest przestrzenna.' };

  if ('wersje' in rama) return najgorszaNosnosc(rama, nosnosci);
  const p = policz(rama, mnoznikiTeraz(uklad.przypadki), nosnosci);

  return p.ok ? { ok: true, wynik: { ...p.wynik, kombinacja: null } } : p;
}
