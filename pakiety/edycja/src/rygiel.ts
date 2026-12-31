import {
  analizuj, geometriaPrzekroju, ID_CIEZARU_WLASNEGO, PARAMETRY_PL, poleKola, zaokraglijX, zapamietajRame, zbudujModel, zlozStan, type CiagleKonce, type Model, type Obciazenie, type Podpora, type Projekt, type Przekroj, type Przypadek, type Sprawdzenie, type Tablica, type WynikAnalizy,
} from '@strzemie/silnik';
import {
  ciagPreta, katyKierunku, kierunekSily, osiePreta, parametryWRamie, przypadkiElementu, stanTeraz, wiersz, wykresPreta, type ElementBelka, type ObciazenieUkladu, type Pret, type SilyBelkiUkladu, type Uklad, type Wektor,
} from '@strzemie/uklady';
import { zdaniePasma } from './pasmo-ugiecia.ts';
import { odRazu, poprawkiNaStacjach, type DostepnePoprawki, type PoprawkiPreta, type ZrodloPoprawek } from './rama-po-rysach.ts';
import { zrodlaRygla, type RygielZSilami } from './zrodla-rygla.ts';
import { SILY_RYGLA_Z_RAMY } from './zastrzezenia.ts';
import { teSame } from './slad.ts';
import { idZRamy, jestZRamy } from './z-ramy.ts';
import {
  czesciObciazenia, dlugoscCiagu, gabaryt, jakoWlasne, jestPionowy, jestZelbetowy, konce, nazwaRygla, nowyId, nowyPrzypadek, pret, rola, uporzadkuj, ustawMaterial, ustawKsztalt, wezel, wWezle, zCiezarem, zParametrami, zPrzypadkiem,
} from './uklad.ts';
import { policzonyRaz } from './policzony-raz.ts';

export const daSieOtworzyc = (u: Uklad, p: Pret): boolean => jestZelbetowy(u, p) && rola(u, p) === 'rygiel';

const SREDNICE = [16, 20, 25, 28, 32] as const;

const OTULINA = 25;

const mm = (v: number): number => Math.round(v * 1000) / 1000;

const strefaStrzemion = (id: string, odX: number, doX: number, rozstaw: number): Projekt['zbrojenie']['strzemiona'][number] => ({ id, odX, doX, srednica: 8, ramiona: 2, rozstaw });

export function przykladoweZbrojenie(przekroj: Przekroj, L: number): Projekt['zbrojenie'] {
  const { srodniki, h } = geometriaPrzekroju(przekroj);
  const b = Math.min(...srodniki.map((s) => s.b));
  const trzeba = 0.0058 * b * (h - 45);
  const zmiesci = Math.max(2, Math.floor((b - 70) / 50));
  const srednica = SREDNICE.find((d) => zmiesci * poleKola(d) >= trzeba) ?? 32;
  const liczba = Math.min(zmiesci, Math.max(2, Math.ceil(trzeba / poleKola(srednica))));
  const [cwierc, trzy] = [mm(L / 4), mm(L - L / 4)];

  return {
    otulina: OTULINA,
    prety: [{ id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba, srednica, odX: 0, doX: L }, { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba, srednica, odX: 0, doX: L }],
    strzemiona: [strefaStrzemion('s-1', 0, cwierc, 150), strefaStrzemion('s-2', cwierc, trzy, 250), strefaStrzemion('s-3', trzy, L, 150)],
    polki: null,
  };
}

const zaokraglone = (z: Projekt['zbrojenie']) => JSON.stringify(z, (k, v) => (k === 'odX' || k === 'doX' ? mm(v as number) : v as unknown));

export const maPrzykladoweZbrojenie = ({ zbrojenie, przekroj, belka }: Pick<Projekt, 'zbrojenie' | 'przekroj' | 'belka'>): boolean =>
  zaokraglone(zbrojenie) === zaokraglone(przykladoweZbrojenie(przekroj, belka.dlugosc));

export function elementPreta(u: Uklad, id: string): ElementBelka {
  const jest = u.elementy?.find((e) => 'prety' in e && e.prety.includes(id));

  if (jest?.rodzaj === 'belka') return jest;
  const p = pret(u, id);
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;

  if (s.rodzaj !== 'ksztalt') throw new Error(`Pręt ${id} nie jest żelbetowy.`);
  const ciag = ciagPreta(u, id);

  return {
    id: nowyId(u.elementy ?? [], 'e'), rodzaj: 'belka', prety: [...ciag], stalPodluzna: 'B500SP', stalStrzemion: 'B500SP',
    srodowisko: { ekspozycja: 'XC1', wilgotnosc: 50 }, zbrojenie: przykladoweZbrojenie(s.ksztalt, zaokraglijX(dlugoscCiagu(u, ciag))), parametry: PARAMETRY_PL,
  };
}

const trzymany = (u: Uklad, id: string): boolean => wezel(u, id).podpora !== undefined || wWezle(u, id).length > 1 || (u.laczniki ?? []).some((l) => l.a === id || l.b === id);

interface CiagRygla {
  prety: readonly Pret[];
  poczatki: readonly number[];
  od: string;
  do: string;
}

function rygielPreta(u: Uklad, id: string): CiagRygla {
  const prety = ciagPreta(u, id).map((q) => pret(u, q));
  const poczatki = prety.map((_, i) => dlugoscCiagu(u, prety.slice(0, i).map((q) => q.id)));

  return { prety, poczatki, od: prety[0]!.od, do: prety.at(-1)!.do };
}

function szerokoscOparcia(u: Uklad, id: string): number {
  const slupy = wWezle(u, id).filter((p) => jestPionowy(...konce(u, p)));
  const wysokosci = slupy.map((p) => u.przekroje.find((q) => q.id === p.przekroj)!).flatMap((s) => (s.rodzaj === 'ksztalt' || s.rodzaj === 'kolo' || s.h ? [gabaryt(s).h] : []));

  return Math.max(wezel(u, id).podpora?.szerokosc ?? 0, ...wysokosci) || 300;
}

interface SlupyWezla {
  readonly dol: boolean;
  readonly gora: boolean;
}

function slupyWezla(u: Uklad, id: string): SlupyWezla {
  const { y } = wezel(u, id);
  const drugie = wWezle(u, id).filter((q) => jestPionowy(...konce(u, q))).map((q) => wezel(u, q.od === id ? q.do : q.od).y);

  return { dol: drugie.some((v) => v < y), gora: drugie.some((v) => v > y) };
}

const NAZWY: Partial<Record<ObciazenieUkladu['rodzaj'], string>> = { sila: 'Siła', liniowe: 'Obciążenie', moment: 'Moment', temperatura: 'Temperatura', pojazd: 'Pojazd', skrecajacy: 'Skręcanie', skrecajace_liniowe: 'Skręcanie' };

interface KatySily {
  readonly kat?: number;
  readonly pochylenie?: number;
}

const bezSzumu = (v: number): number => Math.round(v * 1e9) / 1e9 + 0;

const katyLokalne = ([x, y, z]: Wektor): KatySily => {
  const { kat, pochylenie } = katyKierunku([bezSzumu(x), bezSzumu(y), bezSzumu(z)]);

  return { ...(kat !== 0 && { kat }), ...(pochylenie !== 0 && { pochylenie }) };
};

function naBelce(u: Uklad, o: Extract<ObciazenieUkladu, { prety: string[] }>, osie: Float64Array): Obciazenie {
  const { prety: _, przypadek, ...reszta } = o;
  const { dzialanie, obustronny, nazwa: przypadku } = u.przypadki.find((p) => p.id === przypadek)!;
  const wspolne = { nazwa: o.nazwa || przypadku || NAZWY[o.rodzaj] || '', dzialanie };

  if (o.rodzaj !== 'sila' && o.rodzaj !== 'liniowe') {
    if ('wzgledem' in reszta) delete reszta.wzgledem;

    return { ...reszta, ...wspolne } as Obciazenie;
  }

  const { wzgledem, kat, pochylenie, ...bez } = reszta as typeof o;
  const k = kierunekSily({ kat, pochylenie });

  const w = (i: 0 | 1 | 2) => {
    const os = wiersz(osie, i);

    return os[0] * k[0] + os[1] * k[1] + os[2] * k[2];
  };

  const lokalnie: Wektor = wzgledem === 'preta' ? k : [w(0), w(1), w(2)];
  const razem = { ...wspolne, mimosrod: o.mimosrod ?? 0, ...(obustronny && { obustronne: obustronny }), ...katyLokalne(lokalnie) };

  if (bez.rodzaj !== 'liniowe') return { ...bez, ...razem };
  const { naRzut, ...liniowe } = bez;
  const rzut = naRzut ? Math.sqrt(Math.max(0, 1 - lokalnie[0] ** 2)) : 1;

  return { ...liniowe, q1: liniowe.q1 * rzut, q2: liniowe.q2 * rzut, ...razem };
}

function doKonca(z: Projekt['zbrojenie'], L: number): Projekt['zbrojenie'] {
  const g = <T extends { odX: number; doX: number }>(q: T): T => (q.doX !== L && Math.abs(q.doX - L) < 1e-3 ? { ...q, doX: L } : q);

  return { ...z, prety: z.prety.map(g), strzemiona: z.strzemiona.map(g) };
}

const PRZEGUB = { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'wolny' } as const;

const PRZESUWNA = { ...PRZEGUB, wzdluz: 'wolny' } as const;

const UTWIERDZENIE = { ...PRZEGUB, obrot: 'zablokowany' } as const;

export function belkaZPreta(u: Uklad, id: string): Projekt {
  const p = pret(u, id);
  const e = elementPreta(u, id);
  const m = u.materialy.find((q) => q.id === p.material)!;
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;

  if (m.rodzaj !== 'beton' || s.rodzaj !== 'ksztalt') throw new Error(`Pręt ${id} nie jest żelbetowy.`);
  const rygiel = rygielPreta(u, id);
  const [a, b] = [wezel(u, rygiel.od), wezel(u, rygiel.do)];
  const { osie } = osiePreta(a, b, p.obrot);
  const L = zaokraglijX(dlugoscCiagu(u, rygiel.prety.map((q) => q.id)));
  const [lewy, prawy] = [trzymany(u, a.id), trzymany(u, b.id)];
  const podpora = (w: string, x: number, wiezy: Podpora['wiezy']): Podpora => ({ id: w, x, wiezy, blokujeSkrecanie: x === 0 || !lewy || wiezy === UTWIERDZENIE, szerokosc: szerokoscOparcia(u, w), osiadanie: 0, kotwa: 10_000 });
  const podpory = lewy && prawy ? [podpora(a.id, 0, PRZEGUB), podpora(b.id, L, PRZESUWNA)] : [lewy ? podpora(a.id, 0, UTWIERDZENIE) : podpora(b.id, L, UTWIERDZENIE)];

  const wlasne = u.obciazenia.flatMap((o) => {
    const c = 'prety' in o ? naRyglu(u, o, rygiel, L) : null;

    return c ? [naBelce(u, c, osie)] : [];
  });

  const poziomy = Math.abs(osie[1]!) < 1e-9;
  const ciezar = u.przypadki.some((c) => c.ciezarWlasny);
  const { id: _, rodzaj: __, wiek = 28, ...beton } = m;

  return {
    wersja: 1, nazwa: nazwaRygla(u, p),
    belka: {
      dlugosc: L, podpory, ...(e.stezonaZBoku !== undefined && { stezonaZBoku: e.stezonaZBoku }), ...(e.strzalkaOdwrotna !== undefined && { strzalkaOdwrotna: e.strzalkaOdwrotna }),
      ...(e.przyrostGraniczny !== undefined && { przyrostGraniczny: e.przyrostGraniczny }), ...(p.obrot && { obrot: p.obrot }),
    },
    przekroj: s.ksztalt, materialy: { ...beton, stalPodluzna: e.stalPodluzna, stalStrzemion: e.stalStrzemion }, srodowisko: { ...e.srodowisko, wiekObciazenia: wiek },
    zbrojenie: doKonca(e.zbrojenie, L), ...(e.pozar && { pozar: e.pozar }), parametry: parametryWRamie(u, e.parametry),
    ciezarWlasny: ciezar && poziomy,
    obciazenia: [...wlasne, ...(ciezar && !poziomy ? [ciezarPochyly(beton.ciezar, s.ksztalt, L, osie)] : []), ...zRamy(u, rygiel, L, lewy, prawy)],
  };
}

type NaPretach = Extract<ObciazenieUkladu, { prety: string[] }>;

function naRyglu(u: Uklad, o: NaPretach, { prety, poczatki }: CiagRygla, L: number): NaPretach | null {
  const czesci = czesciObciazenia(u, o).flatMap((c) => {
    const i = prety.findIndex((p) => p.id === c.prety[0]);

    return i < 0 ? [] : [{ c, od: poczatki[i]! }];
  });

  const [pierwsza, ostatnia] = [czesci[0], czesci.at(-1)];

  if (!pierwsza || !ostatnia) return null;
  const { c, od } = pierwsza;
  const wRyglu = { ...c, id: o.id, prety: prety.map((p) => p.id) };

  if (c.rodzaj === 'liniowe' && ostatnia.c.rodzaj === 'liniowe') return { ...wRyglu, x1: od + c.x1, x2: Math.min(ostatnia.od + ostatnia.c.x2, L), q2: ostatnia.c.q2 } as NaPretach;

  if (c.rodzaj === 'skrecajace_liniowe' && ostatnia.c.rodzaj === 'skrecajace_liniowe') return { ...wRyglu, x1: od + c.x1, x2: Math.min(ostatnia.od + ostatnia.c.x2, L), t2: ostatnia.c.t2 } as NaPretach;

  return ('x' in c ? { ...wRyglu, x: Math.min(od + c.x, L) } : wRyglu) as NaPretach;
}

function ciezarPochyly(gamma: number, przekroj: Przekroj, L: number, osie: Float64Array): Obciazenie {
  const q = (gamma * geometriaPrzekroju(przekroj).A) / 1e6;

  return { id: idZRamy('ciezar'), nazwa: 'Ciężar własny', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0, ...katyLokalne([-osie[1]!, -osie[4]!, -osie[7]!]) };
}

function zRamy(u: Uklad, { prety, poczatki }: CiagRygla, L: number, lewy: boolean, prawy: boolean): Obciazenie[] {
  const wynik = policzonyRaz(u);

  if (!wynik.ok) return [];
  const teraz = stanTeraz(wynik);
  const kawalki = prety.map((p) => wykresPreta(wynik, teraz, wynik.model.numerPreta.get(p.id)!, 1).sily);
  const [pierwszy, ostatni] = [kawalki[0]!, kawalki.at(-1)!];
  const [od, dokad] = [(t: Tablica) => t[0]!, (t: Tablica) => t.at(-1)!];
  const naj = Math.max(...kawalki.flatMap((k) => [...[k.V, k.N, k.bok.V].flatMap((t) => [...t].map(Math.abs)), ...[k.M, k.bok.M, k.T].flatMap((t) => [...t].map((v) => Math.abs(v) / L))]));
  const dzialanie = u.przypadki.every((p) => p.dzialanie === 'G') ? 'G' : 'A';

  const o = (co: string, wartosc: number, dane: Partial<Obciazenie>, moment = false): Obciazenie[] =>
    (Math.abs(wartosc) / (moment ? L : 1) <= 1e-6 * naj ? [] : [{ id: idZRamy(co), nazwa: 'Z ramy', dzialanie, ...dane } as Obciazenie]);

  const moment = (co: string, x: number, M: number, kat?: number) => o(co, M, { rodzaj: 'moment', x, M, ...(kat && { kat }) }, true);
  const sila = (co: string, x: number, P: number, k: KatySily = {}) => o(co, P, { rodzaj: 'sila', x, P, mimosrod: 0, ...k });
  const poczatek = [...moment('Mp', 0, od(pierwszy.M)), ...moment('Bp', 0, od(pierwszy.bok.M), 90)];
  const koniec = [...moment('Mk', L, -dokad(ostatni.M)), ...moment('Bk', L, -dokad(ostatni.bok.M), 90)];
  const skret = (x: number, T: number, co = 'T') => o(co, T, { rodzaj: 'skrecajacy', x, T }, true);

  const wWezlach = kawalki.slice(1).flatMap((za, i): Obciazenie[] => {
    const [przed, x, nr] = [kawalki[i]!, zaokraglijX(poczatki[i + 1]!), i + 1];

    return [
      ...moment(`M${nr}`, x, od(za.M) - dokad(przed.M)), ...moment(`Bm${nr}`, x, od(za.bok.M) - dokad(przed.bok.M), 90), ...sila(`V${nr}`, x, dokad(przed.V) - od(za.V)), ...sila(`B${nr}`, x, dokad(przed.bok.V) - od(za.bok.V), { kat: 90 }),
      ...sila(`N${nr}`, x, dokad(przed.N) - od(za.N), { pochylenie: 90 }), ...skret(x, dokad(przed.T) - od(za.T), `T${nr}`),
    ];
  });

  if (lewy && prawy) return [...poczatek, ...wWezlach, ...koniec, ...sila('N', L, dokad(ostatni.N), { pochylenie: 90 }), ...skret(L, dokad(ostatni.T))];

  if (lewy) return [...wWezlach, ...koniec, ...sila('V', L, dokad(ostatni.V)), ...sila('B', L, dokad(ostatni.bok.V), { kat: 90 }), ...sila('N', L, dokad(ostatni.N), { pochylenie: 90 }), ...skret(L, dokad(ostatni.T))];

  return [...poczatek, ...wWezlach, ...sila('V', 0, -od(pierwszy.V)), ...sila('B', 0, -od(pierwszy.bok.V), { kat: 90 }), ...sila('N', 0, -od(pierwszy.N), { pochylenie: 90 }), ...skret(0, -od(pierwszy.T))];
}

export function wpiszBelke(u0: Uklad, id: string, przed: Projekt, po: Projekt): Uklad {
  if (teSame(przed, po)) return u0;
  const e = elementPreta(u0, id);
  const { stalPodluzna, stalStrzemion, ...beton } = po.materialy;
  const { wiekObciazenia: wiek, ...srodowisko } = po.srodowisko;
  const { stezonaZBoku, strzalkaOdwrotna, przyrostGraniczny } = po.belka;

  const zbrojenie = po.przekroj !== przed.przekroj && zaokraglone(po.zbrojenie) === zaokraglone(przykladoweZbrojenie(przed.przekroj, przed.belka.dlugosc))
    ? przykladoweZbrojenie(po.przekroj, po.belka.dlugosc) : po.zbrojenie;

  const element: ElementBelka = {
    id: e.id, rodzaj: 'belka', prety: [...e.prety], stalPodluzna, stalStrzemion, srodowisko, zbrojenie, parametry: po.parametry, ...(po.pozar && { pozar: po.pozar }),
    ...(stezonaZBoku !== undefined && { stezonaZBoku }), ...(strzalkaOdwrotna !== undefined && { strzalkaOdwrotna }), ...(przyrostGraniczny !== undefined && { przyrostGraniczny }),
  };

  let u: Uklad = zParametrami({ ...u0, elementy: [...(u0.elementy ?? []).filter((q) => q.id !== e.id), element] }, przed.parametry, po.parametry);

  if (JSON.stringify(po.przekroj) !== JSON.stringify(przed.przekroj)) u = ustawKsztalt(u, new Set(e.prety), po.przekroj);

  if (JSON.stringify([beton, wiek]) !== JSON.stringify([bezStali(przed), przed.srodowisko.wiekObciazenia])) u = ustawMaterial(u, new Set(e.prety), { rodzaj: 'beton', ...beton, wiek });

  if (po.ciezarWlasny !== przed.ciezarWlasny) u = zCiezarem(u, po.ciezarWlasny);

  return zObciazeniami(u, id, przed, po);
}

const bezStali = ({ materialy: { stalPodluzna: _stal, stalStrzemion: _strzemiona, ...beton } }: Projekt) => beton;

const jezdziNaZmiane = ({ u, id }: { readonly u: Uklad; readonly id: string }): boolean =>
  u.przypadki.some((p) => p.id === id && p.grupa !== undefined) && u.obciazenia.some((o) => o.rodzaj === 'pojazd' && o.przejazd && o.przypadek === id);

function zObciazeniami(u: Uklad, id: string, przed: Projekt, po: Projekt): Uklad {
  const rygiel = ciagPreta(u, id);
  const lezyTu = (o: ObciazenieUkladu): o is NaPretach => 'prety' in o && o.prety.some((q) => rygiel.includes(q));
  const bylo = new Map(przed.obciazenia.map((o) => [o.id, o]));
  const jest = po.obciazenia.filter((o) => !jestZRamy(o));
  const zostaly = new Set(jest.filter((o) => JSON.stringify(o) === JSON.stringify(bylo.get(o.id))).map((o) => o.id));

  if (zostaly.size === jest.length && jest.length === przed.obciazenia.filter((o) => !jestZRamy(o)).length) return u;
  const zmieniane = u.obciazenia.filter((o) => lezyTu(o) && !zostaly.has(o.id));

  let nowy: Uklad = {
    ...jakoWlasne(u, new Set(zmieniane.map((o) => o.przypadek))), obciazenia: u.obciazenia.flatMap((o): ObciazenieUkladu[] => (!lezyTu(o) || zostaly.has(o.id) ? [o]
      : czesciObciazenia(u, o).filter((c) => !rygiel.includes(c.prety[0]!)).map((c, i) => ({ ...c, id: `${o.id}/${i + 1}` })))),
  };

  const pochyly = Math.abs(osiePreta(...konce(u, pret(u, id))).osie[0]! - 1) > 1e-9;

  for (const o of jest) {
    if (zostaly.has(o.id)) continue;
    const { dzialanie, nazwa, ...reszta } = o;
    const swoj = u.przypadki.find((p) => p.id === u.obciazenia.find((q) => q.id === o.id)?.przypadek);
    const wspolny = swoj?.dzialanie === dzialanie ? { u: nowy, id: swoj.id } : zPrzypadkiem(nowy, dzialanie, 'obustronne' in o && o.obustronne);
    const s = o.rodzaj === 'pojazd' && o.przejazd && jezdziNaZmiane(wspolny) ? nowyPrzypadek(wspolny.u, dzialanie) : wspolny;

    if ('obustronne' in reszta) delete reszta.obustronne;
    const zKierunkiem = o.rodzaj === 'sila' || o.rodzaj === 'liniowe' || o.rodzaj === 'moment';
    nowy = { ...s.u, obciazenia: [...s.u.obciazenia, { ...reszta, ...(nazwa !== NAZWY[o.rodzaj] && { nazwa }), przypadek: s.id, prety: [...rygiel], ...(zKierunkiem && pochyly && { wzgledem: 'preta' }) }] };
  }

  return uporzadkuj(nowy);
}

function wzgledemPodpor({ x, projekt: { belka: { podpory } } }: Model, w: Tablica): Tablica {
  const n = x.length;
  const [pierwsza] = podpory;

  if (podpory.length === 1) {
    const lewa = pierwsza!.x === 0;
    const [i, j] = lewa ? [0, x.findIndex((v) => v > 0)] : [n - 1, x.findLastIndex((v) => v < x[n - 1]!)];
    const nachylenie = (w[j]! - w[i]!) / (x[j]! - x[i]!);

    return w.map((v, k) => v - w[i]! - nachylenie * (x[k]! - x[i]!));
  }

  return w.map((v, k) => v - w[0]! - ((w[n - 1]! - w[0]!) * x[k]!) / x[n - 1]!);
}

function rygielZSilami(u: Uklad, id: string): RygielZSilami | null {
  const projekt = belkaZPreta(u, id);
  const sily = silyNaModelu({ u, e: elementPreta(u, id), model: zbudujModel(projekt) });

  return sily.ok ? { projekt, przypadki: sily.przypadki } : null;
}

function rygielPoRysach(u: Uklad, id: string): RygielZSilami | null {
  const projekt = belkaZPreta(u, id);
  const sily = silyZRamy(u, id, projekt);

  return sily.ok ? { projekt, przypadki: sily.przypadki } : null;
}

export function silyZRamy(u: Uklad, id: string, belka: Projekt, zrodlo: ZrodloPoprawek = odRazu): SilyBelkiUkladu {
  const model = zbudujModel(belka);
  const policzone = silyNaModelu({ u, e: elementPreta(u, id), model });

  if (!policzone.ok) return policzone;

  const poprawki = zrodlo(u).poprawki.naPretach.get(id);
  const poprawione = zPoprawkami(policzone.przypadki, poprawki && poprawkiNaStacjach(poprawki, model.x));
  const przypadki = poprawione.map((p, k) => (k === 0 ? { ...p, ciagleKonce: ciagleKonce(u, id) } : p));
  zapamietajRame(przypadki, zrodlaRygla(u, (inny) => rygielZSilami(inny, id), (inny) => rygielPoRysach(inny, id)));

  return { ...policzone, przypadki };
}

const sztywno = (p: Pret, koniec: string): boolean => (p.od === koniec ? p.koniecOd : p.koniecDo)?.obrot !== 'wolny';

function ciagleKonce(u: Uklad, id: string): CiagleKonce {
  const { prety, od, do: dokad } = rygielPreta(u, id);
  const [pierwszy, ostatni] = [prety[0], prety.at(-1)];
  const dalej = (koniec: string, moj: Pret | undefined): boolean => moj !== undefined && sztywno(moj, koniec) && wWezle(u, koniec).some((q) => !prety.includes(q) && rola(u, q) === 'rygiel' && sztywno(q, koniec));

  return [dalej(od, pierwszy), dalej(dokad, ostatni)];
}

function zPoprawkami(przypadki: Przypadek[], poprawki: PoprawkiPreta | undefined): Przypadek[] {
  if (!poprawki) return przypadki;

  const { odObciazen, zCalejRamy } = poprawki;
  const dodane = przypadki.length - odObciazen.length;

  if (dodane !== 0 && dodane !== 1) return przypadki;

  return przypadki.map((p, k) => {
    const odObciazeniaKNm = odObciazen[k - dodane];

    return odObciazeniaKNm ? { ...p, poRysach: { odObciazeniaKNm, ...(k === dodane && { zCalejRamy }) } } : p;
  });
}

export interface SilyNaModelu {
  readonly u: Uklad;
  readonly e: ElementBelka;
  readonly model: Model;
}

export function silyNaModelu({ u, e, model }: SilyNaModelu): SilyBelkiUkladu {
  const belka = model.projekt;
  const policzone = przypadkiElementu({ ...u, elementy: [e] }, e.id, model);

  if (!policzone.ok) return policzone;
  const n = model.x.length;

  const przypadki = policzone.przypadki.map((p): Przypadek => {
    const { M, V, T, N, bok } = p.sily;

    const reakcje = p.reakcje.map((r) => {
      const [i, znak] = r.x === 0 ? [0, 1] : [n - 1, -1];
      const wspornik = belka.belka.podpory.length === 1;

      return {
        ...r, R: znak * V[i]!, M: wspornik ? znak * M[i]! : 0, T: -znak * T[i]!, ...(r.bok && bok && { bok: { R: znak * bok.V[i]!, M: wspornik ? znak * bok.M[i]! : 0 } }),
        ...(Number.isFinite(r.wzdluz) && N && { wzdluz: r.x === 0 || wspornik ? znak * N[i]! : 0 }),
      };
    });

    return { ...p, reakcje, ugiecie: wzgledemPodpor(model, p.ugiecie), ...(p.ugiecieBok && { ugiecieBok: wzgledemPodpor(model, p.ugiecieBok) }) };
  });

  const bezCiezaru: Przypadek[] = przypadki.some((p) => p.idObciazenia === ID_CIEZARU_WLASNEGO) ? [] : [{ ...przypadki[0]!, ...zlozStan([przypadki[0]!], [0]), idObciazenia: ID_CIEZARU_WLASNEGO, dzialanie: 'G', przeslo: null }];

  return { ...policzone, przypadki: [...bezCiezaru, ...przypadki] };
}

const bezPodluznej = (p: Przypadek): Przypadek => ({ ...p, sily: { ...p.sily, N: null } });

export type MnoznikiPokazanego = (przypadki: readonly Przypadek[]) => Float64Array | undefined;

const proby = new WeakMap<Projekt, Projekt>();

const doZbadania = new WeakSet<Projekt>();

export interface Rygiel {
  nazwa: string;
  poczatek: Projekt;
  doUkladu(belka: Projekt): Uklad;
  zUkladu(uklad: Uklad): Projekt;
  policz(belka: Projekt, pokazany?: MnoznikiPokazanego, zrodlo?: ZrodloPoprawek): WynikAnalizy;
  doProby(belka: Projekt): Projekt;
  slupy: ReadonlyMap<string, { dol: boolean; gora: boolean }>;
  uwaga: string;
}

const MM_W_M = 1000;

const zPasmem = ({ model, analiza: { sprawdzenia } }: Extract<WynikAnalizy, { ok: true }>): Sprawdzenie[] => sprawdzenia.map((s) => {
  if (!s.id.startsWith('sgu-ugiecie-')) return s;

  const polozenie = { ugiecieMm: s.wartosc, rozpietoscM: (s.granica * model.projekt.parametry.ugiecieGraniczne) / MM_W_M, wysokoscM: model.geometria.h / MM_W_M };

  return { ...s, opis: `${s.opis} ${zdaniePasma(polozenie)}` };
});

const SKAD_MOMENTY = {
  poprzednie: 'To jest jeszcze poprzednia liczba, bo rama po zmianie liczy się od nowa.',
  brak: 'Rama po zarysowaniu dopiero się liczy, więc na razie momenty są z ramy bez rys.',
  nieudane: 'Rachunku ramy po zarysowaniu nie udało się dokończyć, więc momenty są z ramy bez rys.',
} as const satisfies Record<Exclude<DostepnePoprawki['stan'], 'aktualne'>, string>;

const naRazie = new WeakSet<WynikAnalizy>();

const zRamyPoRysach = (s: Sprawdzenie): boolean => s.id.startsWith('sgu-ugiecie-') || s.id.startsWith('sgu-przyrost-');

function zPodpisemMomentow(w: WynikAnalizy, stan: keyof typeof SKAD_MOMENTY): WynikAnalizy {
  if (!w.ok) return w;

  const podpisany = {
    ...w, analiza: { ...w.analiza, sprawdzenia: w.analiza.sprawdzenia.map((s) => (zRamyPoRysach(s) ? { ...s, nazwa: stan === 'nieudane' ? s.nazwa : `${s.nazwa}, liczy się nowa`, opis: `${SKAD_MOMENTY[stan]} ${s.opis}` } : s)) },
  };

  if (stan !== 'nieudane') naRazie.add(podpisany);

  return podpisany;
}

export const czekaNaRame = (w: WynikAnalizy): boolean => naRazie.has(w);

export function rygielRamy(u0: Uklad, id: string, poczatek: Projekt = belkaZPreta(u0, id)): Rygiel {
  const uklady = new WeakMap<Projekt, Uklad>();
  const nazwa = nazwaRygla(u0, pret(u0, id));

  const doUkladu = (belka: Projekt): Uklad => {
    let u = uklady.get(belka);

    if (!u) uklady.set(belka, (u = wpiszBelke(u0, id, poczatek, belka)));

    return u;
  };

  const { od, do: dokad } = rygielPreta(u0, id);
  const slupy = new Map([od, dokad].map((w) => [w, slupyWezla(u0, w)]));
  const zespolony = [od, dokad].every((w) => wezel(u0, w).podpora === undefined);
  const popraw = (w: WynikAnalizy): WynikAnalizy => (w.ok ? { ...w, analiza: { ...w.analiza, sprawdzenia: zPasmem(w).filter((s) => !zespolony || (s.id !== 'odrywanie' && s.id !== 'docisk')) } } : w);
  const zUkladu = (u: Uklad): Projekt => (u === u0 ? poczatek : belkaZPreta(u, id));

  return {
    nazwa, poczatek, doUkladu, zUkladu,
    policz: (belka, pokazany, zrodlo = odRazu) => {
      const u = doUkladu(belka);
      const dostepne = zrodlo(u);
      const policzone = silyZRamy(u, id, belka, () => dostepne);

      if (!policzone.ok) return { ...policzone, mechanizm: null };
      const przypadki = doZbadania.has(belka) ? policzone.przypadki.map(bezPodluznej) : policzone.przypadki;

      const wynik = popraw(analizuj(belka, undefined, przypadki, pokazany?.(przypadki)));
      const { pominiete } = policzone.sily;
      const zPominietymi = wynik.ok && pominiete.length > 0 ? { ...wynik, pominiete } : wynik;

      return dostepne.stan === 'aktualne' ? zPominietymi : zPodpisemMomentow(zPominietymi, dostepne.stan);
    },
    doProby: (belka) => {
      if (doZbadania.has(belka)) return belka;
      let bez = proby.get(belka);

      if (!bez) {
        proby.set(belka, (bez = { ...belka, obciazenia: belka.obciazenia.filter((o) => o.id !== idZRamy('N')) }));
        doZbadania.add(bez);
      }

      return bez;
    },
    slupy,
    uwaga: SILY_RYGLA_Z_RAMY,
  };
}
