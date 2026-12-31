/**
 * Rygiel otwarty jak belka, także podzielony węzłami na kilka prętów. Wycięty z konstrukcji stoi na dwóch podporach, a na jego końcach działa to, co oddaje mu rama: momenty i siła podłużna.
 * Siły są wtedy te same co w ramie, więc cały widok belki działa bez zmian. Kombinacje biorą je z ramy przypadek po przypadku, przez `sily`.
 */
import {
  geometriaPrzekroju, ID_CIEZARU_WLASNEGO, PARAMETRY_PL, poleKola, zaokraglijX, zbudujModel, zlozStan, type Model, type Obciazenie, type Podpora, type Projekt, type Przekroj, type Przypadek, type Tablica,
} from '@strzemie/silnik';
import {
  ciagPreta, katyKierunku, kierunekSily, osiePreta, parametryWRamie, przypadkiElementu, wiersz, wykresPreta, type ElementBelka, type ObciazenieUkladu, type Pret, type Uklad, type Wektor,
} from '@strzemie/uklady';
import { PRACA_W_BELCE, zakonczPraceWBelce, zmienUklad, type OtwartyPret } from '../stan/uklad.ts';
import { idZRamy, jestZRamy } from '../stan/z-ramy.ts';
import {
  czesciObciazenia, dlugoscCiagu, gabaryt, jakoWlasne, jestPionowy, jestZelbetowy, konce, nazwaRygla, nowyId, pret, rola, uporzadkuj, ustawMaterial, ustawKsztalt, wezel, wWezle, zCiezarem, zParametrami, zPrzypadkiem,
} from './model.ts';
import { jestObliczona, wynikRamy } from './wynik.ts';

export const daSieOtworzyc = (u: Uklad, p: Pret): boolean => jestZelbetowy(u, p) && rola(u, p) === 'rygiel';

// ---------------------------------------------------------------- zbrojenie na początek

const SREDNICE = [16, 20, 25, 28, 32] as const;

const OTULINA = 25;

const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** Około 0,6% przekroju dołem i tyle samo górą, bo w ramie moment nad słupem rozciąga górę. To punkt startu, a nie projekt. */
export function przykladoweZbrojenie(przekroj: Przekroj, L: number): Projekt['zbrojenie'] {
  const { srodniki, h } = geometriaPrzekroju(przekroj);
  const b = Math.min(...srodniki.map((s) => s.b));
  const trzeba = 0.0058 * b * (h - 45);
  const zmiesci = Math.max(2, Math.floor((b - 70) / 50));
  const srednica = SREDNICE.find((d) => zmiesci * poleKola(d) >= trzeba) ?? 32;
  const liczba = Math.min(zmiesci, Math.max(2, Math.ceil(trzeba / poleKola(srednica))));
  const [cwierc, trzy] = [mm(L / 4), mm(L - L / 4)];
  const strefa = (id: string, odX: number, doX: number, rozstaw: number) => ({ id, odX, doX, srednica: 8, ramiona: 2, rozstaw });

  return {
    otulina: OTULINA,
    prety: [{ id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba, srednica, odX: 0, doX: L }, { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba, srednica, odX: 0, doX: L }],
    strzemiona: [strefa('s-1', 0, cwierc, 150), strefa('s-2', cwierc, trzy, 250), strefa('s-3', trzy, L, 150)],
    polki: null,
  };
}

/** Kolejność pól jest taka jak w schemacie, więc zapis i odczyt niczego tu nie zmienia. */
const zaokraglone = (z: Projekt['zbrojenie']) => JSON.stringify(z, (k, v) => (k === 'odX' || k === 'doX' ? mm(v as number) : v as unknown));

/** Nikt jeszcze nie wybrał zbrojenia, więc wynik dotyczy przykładu. */
export const maPrzykladoweZbrojenie = ({ zbrojenie, przekroj, belka }: Pick<Projekt, 'zbrojenie' | 'przekroj' | 'belka'>): boolean =>
  zaokraglone(zbrojenie) === zaokraglone(przykladoweZbrojenie(przekroj, belka.dlugosc));

function elementPreta(u: Uklad, id: string): ElementBelka {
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

// ---------------------------------------------------------------- z konstrukcji do belki

/** Czy coś trzyma pręt w tym węźle: podpora, inny pręt albo pręt, na którym leży. Bez tego koniec jest wolny. */
const trzymany = (u: Uklad, id: string): boolean => wezel(u, id).podpora !== undefined || wWezle(u, id).length > 1 || (u.laczniki ?? []).some((l) => l.a === id || l.b === id);

interface Rygiel {
  prety: readonly Pret[];
  poczatki: readonly number[];
  od: string;
  do: string;
}

function rygielPreta(u: Uklad, id: string): Rygiel {
  const prety = ciagPreta(u, id).map((q) => pret(u, q));
  const poczatki = prety.map((_, i) => dlugoscCiagu(u, prety.slice(0, i).map((q) => q.id)));

  return { prety, poczatki, od: prety[0]!.od, do: prety.at(-1)!.do };
}

/** Szerokość słupa pod ryglem albo nad nim, mm. */
function szerokoscOparcia(u: Uklad, id: string): number {
  const slupy = wWezle(u, id).filter((p) => jestPionowy(...konce(u, p)));
  const wysokosci = slupy.map((p) => u.przekroje.find((q) => q.id === p.przekroj)!).flatMap((s) => (s.rodzaj === 'ksztalt' || s.rodzaj === 'kolo' || s.h ? [gabaryt(s).h] : []));

  return Math.max(wezel(u, id).podpora?.szerokosc ?? 0, ...wysokosci) || 300;
}

function slupyWezla(u: Uklad, id: string): { dol: boolean; gora: boolean } {
  const { y } = wezel(u, id);
  const drugie = wWezle(u, id).filter((q) => jestPionowy(...konce(u, q))).map((q) => wezel(u, q.od === id ? q.do : q.od).y);

  return { dol: drugie.some((v) => v < y), gora: drugie.some((v) => v > y) };
}

const NAZWY: Partial<Record<ObciazenieUkladu['rodzaj'], string>> = { sila: 'Siła', liniowe: 'Obciążenie', moment: 'Moment', temperatura: 'Temperatura', pojazd: 'Pojazd', skrecajacy: 'Skręcanie', skrecajace_liniowe: 'Skręcanie' };

const katyLokalne = (k: Wektor): { kat?: number; pochylenie?: number } => {
  const zaokr = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
  const { kat, pochylenie } = katyKierunku(k.map(zaokr) as unknown as Wektor);

  return { ...(kat !== 0 && { kat }), ...(pochylenie !== 0 && { pochylenie }) };
};

/** Obciążenie pręta w osiach jego przekroju, czyli tak, jak zapisuje je belka. */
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

  if (bez.rodzaj !== 'liniowe') return { ...bez, ...razem } as Obciazenie;
  const { naRzut, ...liniowe } = bez;
  const rzut = naRzut ? Math.sqrt(Math.max(0, 1 - lokalnie[0] ** 2)) : 1;

  return { ...liniowe, q1: liniowe.q1 * rzut, q2: liniowe.q2 * rzut, ...razem } as Obciazenie;
}

/** Pręty sięgają końca belki także wtedy, gdy zaokrąglenie długości skróciło je o mikrometr. */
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
  // Rygiel jest zespolony ze słupem, więc nie może się od niego oderwać.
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
    // Na pochyłym pręcie ciężar działa ukośnie do przekroju, a belka zna go tylko prosto w dół.
    ciezarWlasny: ciezar && poziomy,
    obciazenia: [...wlasne, ...(ciezar && !poziomy ? [ciezarPochyly(beton.ciezar, s.ksztalt, L, osie)] : []), ...zRamy(u, rygiel, L, lewy, prawy)],
  };
}

type NaPretach = Extract<ObciazenieUkladu, { prety: string[] }>;

function naRyglu(u: Uklad, o: NaPretach, { prety, poczatki }: Rygiel, L: number): NaPretach | null {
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

/** Siły na końcach pręta, gdy każde obciążenie działa tak, jak je położono. Mniejsze od milionowej części największej to resztki zaokrągleń. */
function zRamy(u: Uklad, { prety, poczatki }: Rygiel, L: number, lewy: boolean, prawy: boolean): Obciazenie[] {
  const rama = wynikRamy(u);

  if (!jestObliczona(rama)) return [];

  const { policzony: wynik, teraz } = rama;
  const kawalki = prety.map((p) => wykresPreta(wynik, teraz, wynik.model.numerPreta.get(p.id)!, 1).sily);
  const [pierwszy, ostatni] = [kawalki[0]!, kawalki.at(-1)!];
  const [od, dokad] = [(t: Tablica) => t[0]!, (t: Tablica) => t.at(-1)!];
  const naj = Math.max(...kawalki.flatMap((k) => [...[k.V, k.N, k.bok.V].flatMap((t) => [...t].map(Math.abs)), ...[k.M, k.bok.M, k.T].flatMap((t) => [...t].map((v) => Math.abs(v) / L))]));
  // Bez obciążeń zmiennych także to, co przychodzi z ramy, jest stałe.
  const dzialanie = u.przypadki.every((p) => p.dzialanie === 'G') ? 'G' : 'A';

  const o = (co: string, wartosc: number, dane: object, moment = false): Obciazenie[] =>
    (Math.abs(wartosc) / (moment ? L : 1) <= 1e-6 * naj ? [] : [{ id: idZRamy(co), nazwa: 'Z ramy', dzialanie, ...dane } as Obciazenie]);

  const moment = (co: string, x: number, M: number, kat?: number) => o(co, M, { rodzaj: 'moment', x, M, ...(kat && { kat }) }, true);
  const sila = (co: string, x: number, P: number, k: { kat?: number; pochylenie?: number } = {}) => o(co, P, { rodzaj: 'sila', x, P, mimosrod: 0, ...k });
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

  // Na wolnym końcu stoi tylko to, co ktoś zawiesił w węźle.
  if (lewy) return [...wWezlach, ...koniec, ...sila('V', L, dokad(ostatni.V)), ...sila('B', L, dokad(ostatni.bok.V), { kat: 90 }), ...sila('N', L, dokad(ostatni.N), { pochylenie: 90 }), ...skret(L, dokad(ostatni.T))];

  return [...poczatek, ...wWezlach, ...sila('V', 0, -od(pierwszy.V)), ...sila('B', 0, -od(pierwszy.bok.V), { kat: 90 }), ...sila('N', 0, -od(pierwszy.N), { pochylenie: 90 }), ...skret(0, -od(pierwszy.T))];
}

// ---------------------------------------------------------------- z belki do konstrukcji

/** Konstrukcja po zmianach zrobionych w belce. Długość i podpory należą do rysunku, więc ich belka nie zmienia. */
function zBelki(u0: Uklad, id: string, przed: Projekt, po: Projekt): Uklad {
  if (po === przed) return u0;
  const e = elementPreta(u0, id);
  const { stalPodluzna, stalStrzemion, ...beton } = po.materialy;
  const { wiekObciazenia: wiek, ...srodowisko } = po.srodowisko;
  const { stezonaZBoku, strzalkaOdwrotna, przyrostGraniczny } = po.belka;

  // Przykładowe zbrojenie zostaje przykładowe także w innym kształcie.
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

function zObciazeniami(u: Uklad, id: string, przed: Projekt, po: Projekt): Uklad {
  const rygiel = ciagPreta(u, id);
  const lezyTu = (o: ObciazenieUkladu): o is NaPretach => 'prety' in o && o.prety.some((q) => rygiel.includes(q));
  const bylo = new Map(przed.obciazenia.map((o) => [o.id, o]));
  const jest = po.obciazenia.filter((o) => !jestZRamy(o));
  const zostaly = new Set(jest.filter((o) => JSON.stringify(o) === JSON.stringify(bylo.get(o.id))).map((o) => o.id));

  if (zostaly.size === jest.length && jest.length === przed.obciazenia.filter((o) => !jestZRamy(o)).length) return u;
  // Zmienione albo usunięte obciążenie znika z tego pręta, a na pozostałych prętach swojego ciągu zostaje.
  const zmieniane = u.obciazenia.filter((o) => lezyTu(o) && !zostaly.has(o.id));

  let nowy: Uklad = {
    ...jakoWlasne(u, new Set(zmieniane.map((o) => o.przypadek))), obciazenia: u.obciazenia.flatMap((o): ObciazenieUkladu[] => (!lezyTu(o) || zostaly.has(o.id) ? [o]
      : czesciObciazenia(u, o).filter((c) => !rygiel.includes(c.prety[0]!)).map((c, i) => ({ ...c, id: `${o.id}/${i + 1}` })))),
  };

  const pochyly = Math.abs(osiePreta(...konce(u, pret(u, id))).osie[0]! - 1) > 1e-9;

  for (const o of jest) {
    if (zostaly.has(o.id)) continue;
    const { dzialanie, nazwa, ...reszta } = o;
    // Poprawione obciążenie zostaje w swoim schemacie. Dwa układy śniegu mają to samo pochodzenie, więc samo pochodzenie nie wystarczy.
    const swoj = u.przypadki.find((p) => p.id === u.obciazenia.find((q) => q.id === o.id)?.przypadek);
    const s = swoj?.dzialanie === dzialanie ? { u: nowy, id: swoj.id } : zPrzypadkiem(nowy, dzialanie, 'obustronne' in o && o.obustronne);

    if ('obustronne' in reszta) delete reszta.obustronne;
    const zKierunkiem = o.rodzaj === 'sila' || o.rodzaj === 'liniowe' || o.rodzaj === 'moment';
    nowy = { ...s.u, obciazenia: [...s.u.obciazenia, { ...reszta, ...(nazwa !== NAZWY[o.rodzaj] && { nazwa }), przypadek: s.id, prety: [...rygiel], ...(zKierunkiem && pochyly && { wzgledem: 'preta' }) } as ObciazenieUkladu] };
  }

  return uporzadkuj(nowy);
}

// ---------------------------------------------------------------- siły

/** Ugięcie liczy się od cięciwy pręta, a w wsporniku od stycznej w miejscu zamocowania, bo tak podaje je norma i belka. */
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

function silyZRamy(u: Uklad, id: string, belka: Projekt): Przypadek[] | null {
  const model = zbudujModel(belka);
  const e = elementPreta(u, id);
  const zElementem: Uklad = { ...u, elementy: [e] };

  if (!jestObliczona(wynikRamy(u))) return null;
  const n = model.x.length;

  const przypadki = przypadkiElementu(zElementem, e.id, model).map((p): Przypadek => {
    const { M, V, T, N, bok } = p.sily;

    // Na pręt działa w węźle rama, a nie podpora z rysunku, więc reakcja to siła, którą pręt oddaje na swoim końcu.
    const reakcje = p.reakcje.map((r) => {
      const [i, znak] = r.x === 0 ? [0, 1] : [n - 1, -1];
      const wspornik = belka.belka.podpory.length === 1;

      return {
        ...r, R: znak * V[i]!, M: wspornik ? znak * M[i]! : 0, T: -znak * T[i]!, ...(r.bok && bok && { bok: { R: znak * bok.V[i]!, M: wspornik ? znak * bok.M[i]! : 0 } }),
        ...(typeof r.wzdluz === 'number' && N && { wzdluz: r.x === 0 || wspornik ? znak * N[i]! : 0 }),
      };
    });

    return { ...p, reakcje, ugiecie: wzgledemPodpor(model, p.ugiecie), ...(p.ugiecieBok && { ugiecieBok: wzgledemPodpor(model, p.ugiecieBok) }) };
  });

  // Silnik belek zaczyna od ciężaru własnego, zerowego, gdy go nie ma.
  return przypadki.some((p) => p.idObciazenia === ID_CIEZARU_WLASNEGO) ? przypadki : [{ ...przypadki[0]!, ...zlozStan([przypadki[0]!], [0]), idObciazenia: ID_CIEZARU_WLASNEGO, dzialanie: 'G', przeslo: null }, ...przypadki];
}

const bezPodluznej = (p: Przypadek): Przypadek => ({ ...p, sily: { ...p.sily, N: null } });

// ---------------------------------------------------------------- dla widoków belki

/** Oprócz tego, co widzą widoki belki, umie zamienić belkę na konstrukcję i z powrotem, bez zmiany tego, co jest na ekranie. */
export interface PretRamy extends OtwartyPret {
  doUkladu(belka: Projekt): Uklad;
  zUkladu(uklad: Uklad): Projekt;
}

export function otwartyPret(u0: Uklad, id: string): PretRamy {
  const poczatek = belkaZPreta(u0, id);
  const uklady = new WeakMap<Projekt, Uklad>();
  // Próba zgina belkę tylko w pionie, więc bada pręt bez siły podłużnej z ramy, także tej z kombinacji.
  const proby = new WeakMap<Projekt, Projekt>();
  const doZbadania = new WeakSet<Projekt>();
  const nazwa = nazwaRygla(u0, pret(u0, id));

  const doUkladu = (belka: Projekt): Uklad => {
    let u = uklady.get(belka);

    if (!u) uklady.set(belka, (u = zBelki(u0, id, poczatek, belka)));

    return u;
  };

  const { od, do: dokad } = rygielPreta(u0, id);
  const slupy = new Map([od, dokad].map((w) => [w, slupyWezla(u0, w)]));
  const zespolony = [od, dokad].every((w) => wezel(u0, w).podpora === undefined);
  const zUkladu = (u: Uklad): Projekt => (u === u0 ? poczatek : belkaZPreta(u, id));

  return {
    nazwa, poczatek, doUkladu, zUkladu, zamknij: zakonczPraceWBelce,
    przyjmij: (belka) => {
      const nowy = doUkladu(belka);
      zmienUklad(() => nowy, PRACA_W_BELCE);
      // Inny przekrój to inna sztywność, więc rama oddaje teraz prętowi inne siły.
      const zSilami = zUkladu(nowy);

      return JSON.stringify(zSilami.obciazenia) === JSON.stringify(belka.obciazenia) ? belka : zSilami;
    },
    sily: (belka) => {
      const sily = silyZRamy(doUkladu(belka), id, belka);

      return doZbadania.has(belka) ? (sily?.map(bezPodluznej) ?? null) : sily;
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
    popraw: (w) => (w.ok && zespolony ? { ...w, analiza: { ...w.analiza, sprawdzenia: w.analiza.sprawdzenia.filter((s) => s.id !== 'odrywanie' && s.id !== 'docisk') } } : w),
    slupy, przyklad: maPrzykladoweZbrojenie,
    uwaga: 'Siły są z ramy liczonej sprężyście. Jej ugięcia z rysami i smukłości rygla program jeszcze nie sprawdza.',
  };
}
