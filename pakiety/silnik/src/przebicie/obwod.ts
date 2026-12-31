import { wymagane } from '../krotki.ts';
import type { WKierunkach } from '../stopa/dane.ts';
import { momentyPola, przytnij, type PunktRzutu } from '../stopa/pole.ts';
import { boki, iloczyn, NIC_M, odleglosc, odlegloscBokow, odlegloscOdBoku, podziel, przesuniety, punktKawalka, roznica, wektorowy, wWielokacie, type Bok } from './ciecie.ts';
import { sumaObwodu, type Kawalek } from './kawalki.ts';

export interface PoleObciazenia {
  readonly srodek: PunktRzutu;
  readonly bok: WKierunkach<number>;
  readonly promien: number | null;
}

export type OtworWPlycie =
  | { readonly id: string; readonly rodzaj: 'wielokat'; readonly naroza: readonly PunktRzutu[] }
  | { readonly id: string; readonly rodzaj: 'kolo'; readonly srodek: PunktRzutu; readonly promien: number };

export interface RzutPlyty {
  readonly obrys: readonly PunktRzutu[];
  readonly otwory: readonly OtworWPlycie[];
}

export type PolozeniePola = 'srodek' | 'krawedz' | 'naroze';

export interface Obwod {
  readonly a: number;
  readonly kawalki: readonly Kawalek[];
  readonly u: number;
  readonly srodek: PunktRzutu;
  readonly polozenie: PolozeniePola;
  readonly krawedzie: readonly KrawedzSwobodna[];
  readonly bezOtworow: number;
  readonly uciekaZPlyty: boolean;
  readonly zredukowany: number;
  readonly przyLicu: number;
}

interface KrawedzSwobodna extends Bok {
  readonly nr: number;
  readonly normalna: PunktRzutu;
  readonly kat: number;
}

interface CzescPetli {
  readonly normalne: readonly [number, number];
  readonly kawalek: Kawalek;
}

const PELNY = 2 * Math.PI;

const CWIERC = Math.PI / 2;

const TEN_SAM_KAT = 1e-7;

const NAJWIECEJ_KRAWEDZI = 6;

const WIEKSZOSC_PETLI = 0.6;

const ZASLONIETY = 0.1;

const BOKI_LUKU = 8;

const TUZ_ZA_LICEM_M = 1e-5;

const naOkregu = (kat: number): PunktRzutu => ({ L: Math.cos(kat), B: Math.sin(kat) });

const dlugosc = (kawalki: readonly Kawalek[]): number => sumaObwodu(kawalki).u;

function narozaPola({ srodek, bok, promien }: PoleObciazenia): readonly [PunktRzutu, PunktRzutu, PunktRzutu, PunktRzutu] {
  const [x, y] = promien === null ? [bok.L / 2, bok.B / 2] : [0, 0];
  const w = (L: number, B: number): PunktRzutu => ({ L: srodek.L + L, B: srodek.B + B });

  return [w(x, y), w(-x, y), w(-x, -y), w(x, -y)];
}

function petla(pole: PoleObciazenia, a: number): CzescPetli[] {
  const r = a + (pole.promien ?? 0);
  const [n1, n2, n3, n4] = narozaPola(pole);

  return ([[n4, n1], [n1, n2], [n2, n3], [n3, n4]] as const).flatMap(([z, naroze], i): CzescPetli[] => {
    const normalna = naOkregu(i * CWIERC);
    const kat = [i * CWIERC, (i + 1) * CWIERC] as const;

    return [
      ...(odleglosc(z, naroze) > NIC_M ? [{ normalne: [kat[0], kat[0]], kawalek: { rodzaj: 'odcinek', od: przesuniety(z, normalna, r), do: przesuniety(naroze, normalna, r) } } as const] : []),
      ...(r > NIC_M ? [{ normalne: kat, kawalek: { rodzaj: 'luk', s: naroze, r, kat } } as const] : []),
    ];
  });
}

function wZakresieNormalnych(czesci: readonly CzescPetli[], [od, dokad]: readonly [number, number]): Kawalek[] {
  return [0, 1, 2].flatMap((obieg) => czesci.flatMap(({ normalne: [f, g], kawalek }): Kawalek[] => {
    const [f0, g0] = [f + (obieg - 1) * PELNY, g + (obieg - 1) * PELNY];

    if (kawalek.rodzaj === 'odcinek') return f0 > od - TEN_SAM_KAT && f0 < dokad + TEN_SAM_KAT ? [kawalek] : [];
    const [p, q] = [Math.max(f0, od), Math.min(g0, dokad)];

    return q - p > TEN_SAM_KAT ? [{ ...kawalek, kat: [p - (obieg - 1) * PELNY, q - (obieg - 1) * PELNY] }] : [];
  }));
}

function krawedzie({ obrys }: RzutPlyty): KrawedzSwobodna[] {
  const pole = boki(obrys).reduce((s, { od, do: dokad }) => s + wektorowy(od, dokad), 0);

  return boki(obrys).map((bok, nr) => {
    const wzdluz = roznica(bok.do, bok.od);
    const l = Math.hypot(wzdluz.L, wzdluz.B) * Math.sign(pole);
    const normalna = { L: wzdluz.B / l, B: -wzdluz.L / l };

    return { ...bok, nr, normalna, kat: Math.atan2(normalna.B, normalna.L) };
  });
}

function doKrawedzi(punkt: PunktRzutu, e: KrawedzSwobodna, wszystkie: readonly KrawedzSwobodna[]): Kawalek[] | null {
  const ile = iloczyn(roznica(e.od, punkt), e.normalna);

  if (ile < -NIC_M) return null;
  const naKrawedzi = przesuniety(punkt, e.normalna, ile);

  if (odlegloscOdBoku(naKrawedzi, e) > 1e-6) return null;
  const odcinek: Kawalek = { rodzaj: 'odcinek', od: punkt, do: naKrawedzi };
  const przeszkoda = wszystkie.some((q) => q !== e && iloczyn(q.normalna, e.normalna) < 1 - NIC_M && odlegloscBokow(q, { od: punkt, do: przesuniety(punkt, e.normalna, Math.max(0, ile - 1e-6)) }) < NIC_M);

  return przeszkoda ? null : ile > NIC_M ? [odcinek] : [];
}

function zostajaceNormalne(wybrane: readonly KrawedzSwobodna[]): { zakres: readonly [number, number]; odKrawedzi: KrawedzSwobodna; doKrawedzi: KrawedzSwobodna }[] {
  const wgKata = wybrane.toSorted((a, b) => a.kat - b.kat);

  return wgKata.flatMap((e, i) => {
    const nastepna = wgKata[i + 1] ?? wymagane(wgKata[0], 'krawędź płyty');
    const obieg = i === wgKata.length - 1 ? PELNY : 0;
    const zakres = [e.kat + CWIERC, nastepna.kat + obieg - CWIERC] as const;

    return zakres[1] - zakres[0] > -TEN_SAM_KAT ? [{ zakres, odKrawedzi: e, doKrawedzi: nastepna }] : [];
  });
}

function skrajnyPunkt(pole: PoleObciazenia, a: number, { kat, wStrone }: { readonly kat: number; readonly wStrone: PunktRzutu }): PunktRzutu {
  const normalna = naOkregu(kat);

  const naroze = narozaPola(pole).reduce((naj, p) => {
    const [dalej, bok] = [iloczyn(roznica(p, naj), normalna), iloczyn(roznica(p, naj), wStrone)];

    return dalej > 1e-6 || (dalej > -1e-6 && bok > 0) ? p : naj;
  });

  return przesuniety(naroze, normalna, a + (pole.promien ?? 0));
}

export function czescPozaObwodem(pole: PoleObciazenia, { obrys, otwory }: RzutPlyty, a: number): number {
  const wierzcholki = petla(pole, a).flatMap(({ kawalek: k }) => (k.rodzaj === 'odcinek' ? [k.od] : Array.from({ length: BOKI_LUKU }, (_, i) => punktKawalka(k, i / BOKI_LUKU))));
  const wewnatrz = boki(wierzcholki).reduce<readonly PunktRzutu[]>((w, { od, do: dokad }) => przytnij(w, { p0: wektorowy(od, dokad), L: od.B - dokad.B, B: dokad.L - od.L }), obrys);
  const [cala, wObwodzie] = [obrys, wewnatrz].map((w) => Math.abs(momentyPola(w).A));
  const wOtworach = otwory.reduce((s, o) => s + (o.rodzaj === 'kolo' ? Math.PI * o.promien ** 2 : Math.abs(momentyPola(o.naroza).A)), 0);

  return Math.min(1, Math.max(0, 1 - Math.max(0, (wObwodzie ?? 0) - wOtworach) / (cala ?? 1)));
}

interface PrzyBrzegu {
  readonly kat: number;
  readonly bokPola: readonly Kawalek[];
  readonly przedluzenie: readonly Kawalek[];
}

interface Uciety {
  readonly kawalki: readonly Kawalek[];
  readonly przyBrzegu: readonly PrzyBrzegu[];
}

interface Zadanie {
  readonly pole: PoleObciazenia;
  readonly rzut: RzutPlyty;
  readonly brzegi: readonly KrawedzSwobodna[];
}

function uciety({ pole, rzut, brzegi }: Zadanie, a: number, wybrane: readonly KrawedzSwobodna[]): Uciety | null {
  const czesci = petla(pole, a);
  const kawalki: Kawalek[] = [];
  const przyBrzegu: PrzyBrzegu[] = [];

  for (const { zakres, odKrawedzi, doKrawedzi: dokad } of zostajaceNormalne(wybrane)) {
    const srodkowe = wZakresieNormalnych(czesci, zakres);
    const cale = srodkowe.every((k) => Math.abs(dlugosc(podziel(k, brzegi, (p) => wWielokacie(rzut.obrys, p))) - dlugosc([k])) < 1e-6);
    const pierwszy = doKrawedzi(skrajnyPunkt(pole, a, { kat: zakres[0], wStrone: odKrawedzi.normalna }), odKrawedzi, brzegi);
    const ostatni = doKrawedzi(skrajnyPunkt(pole, a, { kat: zakres[1], wStrone: dokad.normalna }), dokad, brzegi);

    if (!cale || !pierwszy || !ostatni) return null;
    kawalki.push(...pierwszy, ...srodkowe, ...ostatni);
    const proste = (kat: number): Kawalek[] => srodkowe.filter((k) => k.rodzaj === 'odcinek' && Math.abs(iloczyn(roznica(k.do, k.od), naOkregu(kat))) < 1e-6 && iloczyn(roznica(k.od, pole.srodek), naOkregu(kat)) > 0);

    if (zakres[1] - zakres[0] > TEN_SAM_KAT) przyBrzegu.push({ kat: zakres[0], bokPola: proste(zakres[0]), przedluzenie: pierwszy }, { kat: zakres[1], bokPola: proste(zakres[1]), przedluzenie: ostatni });
  }

  return kawalki.length > 0 ? { kawalki, przyBrzegu } : null;
}

interface Sektor {
  readonly srodek: PunktRzutu;
  readonly od: number;
  readonly kat: number;
}

const ZASIEG_OTWORU = 6;

function brzegOtworu(otwor: OtworWPlycie, pole: PoleObciazenia): number {
  const r = pole.promien ?? 0;
  const naroza = narozaPola(pole);

  if (otwor.rodzaj === 'kolo') return (pole.promien === null ? Math.min(...boki(naroza).map((b) => odlegloscOdBoku(otwor.srodek, b))) : odleglosc(otwor.srodek, pole.srodek) - r) - otwor.promien;

  return (pole.promien === null ? Math.min(...boki(otwor.naroza).flatMap((b) => boki(naroza).map((c) => odlegloscBokow(b, c)))) : Math.min(...boki(otwor.naroza).map((b) => odlegloscOdBoku(pole.srodek, b)))) - r;
}

function sektorOtworu(otwor: OtworWPlycie, srodek: PunktRzutu): Sektor {
  if (otwor.rodzaj === 'kolo') {
    const doSrodka = roznica(otwor.srodek, srodek);
    const polowa = Math.asin(Math.min(1, otwor.promien / Math.hypot(doSrodka.L, doSrodka.B)));

    return { srodek, od: Math.atan2(doSrodka.B, doSrodka.L) - polowa, kat: 2 * polowa };
  }

  const srodekOtworu = otwor.naroza.reduce((s, p) => przesuniety(s, p, 1 / otwor.naroza.length), { L: 0, B: 0 });
  const kierunek = Math.atan2(srodekOtworu.B - srodek.B, srodekOtworu.L - srodek.L);
  const [wzdluz, wPoprzek] = [naOkregu(kierunek), naOkregu(kierunek + CWIERC)];
  const punkty = otwor.naroza.map((p) => ({ l: iloczyn(roznica(p, srodek), wzdluz), b: iloczyn(roznica(p, srodek), wPoprzek) }));
  const [l0, l1, b0, b1] = [Math.min(...punkty.map((p) => p.l)), Math.max(...punkty.map((p) => p.l)), Math.min(...punkty.map((p) => p.b)), Math.max(...punkty.map((p) => p.b))];
  const rozszerzenie = Math.max(1, Math.sqrt((l1 - l0) / (b1 - b0)));
  const katy = punkty.map(({ l, b }) => Math.atan2((b0 + b1) / 2 + (b - (b0 + b1) / 2) * rozszerzenie, l));
  const [od, dokad] = [Math.min(...katy), Math.max(...katy)];

  return { srodek, od: kierunek + od, kat: dokad - od };
}

const wSektorze = ({ srodek, od, kat }: Sektor, p: PunktRzutu): boolean => {
  const { L, B } = roznica(p, srodek);

  return ((((Math.atan2(B, L) - od) % PELNY) + PELNY) % PELNY) < kat;
};

const promienie = ({ srodek, od, kat }: Sektor): Bok[] => [od, od + kat].map((k) => ({ od: srodek, do: przesuniety(srodek, naOkregu(k), 1) }));

const bezSektorow = (kawalki: readonly Kawalek[], sektory: readonly Sektor[]): Kawalek[] =>
  kawalki.flatMap((k) => podziel(k, sektory.flatMap(promienie), (p) => !sektory.some((s) => wSektorze(s, p))));

function widoczne({ pole, rzut, brzegi }: Zadanie, a: number): Kawalek[] {
  const promienieNarozy = rzut.obrys.filter((p) => odleglosc(p, pole.srodek) > NIC_M).map((p) => ({ od: pole.srodek, do: p }));
  const widac = (p: PunktRzutu): boolean => wWielokacie(rzut.obrys, p) && !brzegi.some((e) => odlegloscOdBoku(p, e) > 1e-6 && odlegloscOdBoku(pole.srodek, e) > 1e-6 && odlegloscBokow({ od: pole.srodek, do: p }, e) < NIC_M);

  return petla(pole, a).flatMap(({ kawalek }) => podziel(kawalek, [...brzegi, ...promienieNarozy], widac));
}

const podzbiory = <T>(lista: readonly T[]): T[][] => Array.from({ length: 2 ** lista.length }, (_, maska) => lista.filter((__, i) => Math.floor(maska / 2 ** i) % 2 === 1));

const POLOZENIE = ['srodek', 'krawedz', 'naroze'] as const satisfies readonly PolozeniePola[];

interface Zasieg {
  readonly a: number;
  readonly d: number;
  readonly otworyDo?: number;
}

const NAJDALEJ_PRZY_BRZEGU = 1.5;

const UKOS = Math.PI / 4;

const wGlabZakresu = (kat: number, [od, dokad]: readonly [number, number]): number => Math.max(...[-PELNY, 0, PELNY].map((obieg) => Math.min(kat + obieg - od, dokad - kat - obieg)));

const bokPrzyKacie = ({ bok, promien }: PoleObciazenia, kat: number): number => (promien !== null ? Infinity : Math.abs(Math.cos(kat)) > Math.abs(Math.sin(kat)) ? bok.B : bok.L);

function obwodPrzyLicu({ zadanie, sektory, d, naj }: { readonly zadanie: Zadanie; readonly sektory: readonly Sektor[]; readonly d: number; readonly naj: { readonly nr: number; readonly wybrane: readonly KrawedzSwobodna[] } }): number {
  const { pole } = zadanie;

  if (naj.nr === 0) return dlugosc(bezSektorow(petla(pole, 0).map(({ kawalek }) => kawalek), sektory));

  if (naj.wybrane.length === 0) return dlugosc(bezSektorow(widoczne(zadanie, TUZ_ZA_LICEM_M), sektory));

  const granica = NAJDALEJ_PRZY_BRZEGU * d;

  if (pole.promien !== null) return zostajaceNormalne(naj.wybrane).reduce((s, { zakres }) => s + dlugosc(bezSektorow(wZakresieNormalnych(petla(pole, 0), zakres), sektory)), 0);

  return petla(pole, 0).reduce((s, { kawalek, normalne: [kat] }) => {
    const wGlab = Math.max(...zostajaceNormalne(naj.wybrane).map(({ zakres }) => wGlabZakresu(kat, zakres)));

    return s + (wGlab <= TEN_SAM_KAT - UKOS ? 0 : Math.min(dlugosc(bezSektorow([kawalek], sektory)), wGlab < UKOS - TEN_SAM_KAT ? granica : Infinity));
  }, 0);
}

export function obwodKrytyczny(pole: PoleObciazenia, rzut: RzutPlyty, { a, d, otworyDo = ZASIEG_OTWORU * d }: Zasieg): Obwod {
  const brzegi = krawedzie(rzut);
  const zadanie = { pole, rzut, brzegi };
  const sektory = rzut.otwory.filter((o) => brzegOtworu(o, pole) <= Math.min(otworyDo, ZASIEG_OTWORU * d)).map((o) => sektorOtworu(o, pole.srodek));
  const polowaPetli = dlugosc(petla(pole, a).map(({ kawalek }) => kawalek)) / 2;
  const odSrodka = (e: KrawedzSwobodna): number => iloczyn(roznica(e.od, pole.srodek), e.normalna);
  const bliskie = brzegi.filter((e) => 2 * odSrodka(e) < polowaPetli + pole.bok.L + pole.bok.B && doKrawedzi(pole.srodek, e, brzegi) !== null).toSorted((x, y) => odSrodka(x) - odSrodka(y)).slice(0, NAJWIECEJ_KRAWEDZI);

  const widoczny = widoczne(zadanie, a);
  const pelny = Math.abs(dlugosc(widoczny) - 2 * polowaPetli) < 1e-6;
  const bezKrawedzi = { kawalki: widoczny, wybrane: [], przyBrzegu: [], nr: pelny ? 0 : dlugosc(widoczny) > WIEKSZOSC_PETLI * 2 * polowaPetli ? 1 : 2 };

  const kandydaci = [
    ...(pelny ? [bezKrawedzi] : []),
    ...podzbiory(bliskie).filter((w) => w.length > 0).flatMap((wybrane) => {
      const u = uciety(zadanie, a, wybrane);

      return u ? [{ ...u, wybrane, nr: Math.min(2, wybrane.length) }] : [];
    }),
    ...(pelny ? [] : [bezKrawedzi]),
  ];

  const zOtworami = kandydaci.map((k) => ({ ...k, czynne: bezSektorow(k.kawalki, sektory) }));
  const naj = zOtworami.reduce((x, y) => (dlugosc(y.czynne) < dlugosc(x.czynne) - 1e-9 ? y : x));
  const { u, SL, SB } = sumaObwodu(naj.czynne);

  const zbedne = naj.przyBrzegu.reduce((s, { kat, bokPola, przedluzenie }) => {
    const czynne = dlugosc(bezSektorow([...bokPola, ...przedluzenie], sektory));

    return s + czynne - Math.min(czynne, NAJDALEJ_PRZY_BRZEGU * d, bokPrzyKacie(pole, kat) / 2);
  }, 0);

  return {
    a, kawalki: naj.czynne, u, srodek: u > NIC_M ? { L: SL / u, B: SB / u } : pole.srodek, polozenie: wymagane(POLOZENIE[naj.nr], 'położenie pola obciążenia'), krawedzie: naj.wybrane,
    bezOtworow: dlugosc(naj.kawalki), uciekaZPlyty: (naj.wybrane.length === 0 && naj.nr === POLOZENIE.length - 1) || u < ZASLONIETY * dlugosc(naj.kawalki), zredukowany: u - zbedne, przyLicu: obwodPrzyLicu({ zadanie, sektory, d, naj }),
  };
}
