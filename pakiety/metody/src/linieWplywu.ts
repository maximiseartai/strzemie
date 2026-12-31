import { zKropka } from '@strzemie/silnik/zapis';
import { bezResztek, jestKratownica, kierunekSily, najwiekszyModul, ostrzezenia, policzUklad, zdejmijWiez, type ObciazenieUkladu, type Policzony, type Rachunek, type Uklad, type WiezUkladu, type ZUwagami } from '@strzemie/uklady';
import { bezWydluzen } from './metodaPrzemieszczen.ts';
import { metodaSil, rozwiaz, wspolczynnik, type MetodaSil } from './metodaSil.ts';
import { wPunkcie } from './praca.ts';
import { odcietaCzesc, reakcjePodpor, type Reakcja } from './reakcje.ts';
import type { SilaPreta } from './silyWPretach.ts';
import { ukladyPodstawowe } from './wiezi.ts';
import { jestPlaski, odPrzypadku } from './zadanie.ts';

export type RuchReakcji = 'x' | 'y' | 'wokolZ';

export type WielkoscLinii =
  | { co: 'reakcja'; wezel: string; ruch: RuchReakcji }
  | { co: 'sila'; pret: string; x: number; sila: SilaPreta }
  | { co: 'przemieszczenie'; pret: string; x: number; kierunek: 'poziomo' | 'pionowo' };

export type Szescian = readonly [number, number, number, number];

export interface OdcinekToru {
  pret: number;
  id: string;
  od: number;
  do: number;
  a: Szescian;
}

export interface Skrajna {
  odcinek: OdcinekToru;
  x: number;
  wartosc: number;
}

export interface LiniaUkladu extends ZUwagami {
  uklad: Uklad;
  wynik: Policzony;
  wielkosc: WielkoscLinii;
  tor: string[];
  odcinki: OdcinekToru[];
  najwieksza: Skrajna;
  najmniejsza: Skrajna;
  stopien: number;
  kratownica: boolean;
}

export type WynikLinii = { ok: true; linia: LiniaUkladu } | { ok: false; powod: string };

const PROBKI = [0.1, 0.4, 0.7, 0.95] as const;

export const wartoscSzescianu = ([a, b, c, d]: Szescian, t: number): number => a + t * (b + t * (c + t * d));

export function wartoscLinii({ odcinki }: Pick<LiniaUkladu, 'odcinki'>, pret: string, x: number): number | null {
  const odcinek = odcinki.find((o) => o.id === pret && x >= o.od - 1e-9 && x <= o.do + 1e-9);

  return odcinek ? bezResztek(wartoscSzescianu(odcinek.a, Math.min(Math.max(x, odcinek.od), odcinek.do) - odcinek.od), skalaLinii(odcinki)) : null;
}

export function wzorOdPoczatkuPreta({ a: [a, b, c, d], od, do: dokad }: OdcinekToru, skala: number): Szescian {
  const czysty = (v: number, k: number) => bezResztek(v * dokad ** k, skala) / dokad ** k;

  return [czysty(a - b * od + c * od ** 2 - d * od ** 3, 0), czysty(b - 2 * c * od + 3 * d * od ** 2, 1), czysty(c - 3 * d * od, 2), czysty(d, 3)];
}

type Kawalek = Omit<OdcinekToru, 'a'>;

const os2 = (p: Policzony['model']['prety'][number]) => ({ u: [p.osie[0]!, p.osie[1]!] as const, w: [-p.osie[3]!, -p.osie[4]!] as const });

export function przesuniecie(r: Rachunek, nr: number, x: number, kierunek: 'poziomo' | 'pionowo'): number {
  const { u, w } = os2(r.wynik.model.prety[nr]!);
  const [wzdluz, poprzek] = [wPunkcie(r, nr, 'u', x), wPunkcie(r, nr, 'w', x)];

  return kierunek === 'poziomo' ? u[0] * wzdluz + w[0] * poprzek : -(u[1] * wzdluz + w[1] * poprzek);
}

function odczytaj(r: Rachunek, w: WielkoscLinii): number {
  const { model } = r.wynik;

  if (w.co === 'reakcja') return reakcjePodpor(r).find((q) => q.wezel === w.wezel && q.ruch === w.ruch)?.wartosc ?? 0;

  const nr = model.numerPreta.get(w.pret)!;

  if (w.co === 'przemieszczenie') return przesuniecie(r, nr, w.x, w.kierunek);

  if (w.sila !== 'T') return wPunkcie(r, nr, w.sila, w.x);

  const { osie } = model.prety[nr]!;
  const zgodny = osie[0]! * osie[4]! - osie[1]! * osie[3]! > 0;

  return (zgodny ? 1 : -1) * wPunkcie(r, nr, 'V', w.x);
}

function kawalkiToru({ model }: Policzony, tor: readonly string[], w: WielkoscLinii): Kawalek[] {
  return tor.flatMap((id): Kawalek[] => {
    const pret = model.numerPreta.get(id)!;
    const { L } = model.prety[pret]!;
    const dzieli = w.co === 'sila' && w.pret === id && w.x > 1e-9 && w.x < L - 1e-9;

    return dzieli ? [{ pret, id, od: 0, do: w.x }, { pret, id, od: w.x, do: L }] : [{ pret, id, od: 0, do: L }];
  });
}

function szescianPrzezProbki(v: readonly number[], h: number): Szescian {
  const [a, b, c, d] = rozwiaz(PROBKI.map((s) => [1, s, s ** 2, s ** 3]), v);

  return [a!, b! / h, c! / h ** 2, d! / h ** 3];
}

export const skalaLinii = (odcinki: readonly OdcinekToru[]): number => najwiekszyModul(odcinki.flatMap((o) => [0, 0.25, 0.5, 0.75, 1].map((s) => wartoscSzescianu(o.a, s * (o.do - o.od)))));

const skalaRodziny = (linie: readonly (readonly OdcinekToru[])[]): number => najwiekszyModul(linie.map(skalaLinii));

function bezResztekLinii(odcinki: readonly OdcinekToru[], skala = skalaLinii(odcinki)): OdcinekToru[] {
  return odcinki.map((o) => {
    const h = o.do - o.od;
    const czysty = (k: 0 | 1 | 2 | 3) => bezResztek(o.a[k] * h ** k, skala) / h ** k;

    return { ...o, a: [czysty(0), czysty(1), czysty(2), czysty(3)] };
  });
}

const zFunkcji = (kawalki: readonly Kawalek[], f: (k: Kawalek, x: number) => number): OdcinekToru[] =>
  bezResztekLinii(kawalki.map((k) => ({ ...k, a: szescianPrzezProbki(PROBKI.map((s) => f(k, k.od + s * (k.do - k.od))), k.do - k.od) })));

interface Przejazd {
  ok: true;
  wynik: Policzony;
  kawalki: Kawalek[];
  przy: (k: Kawalek, x: number) => Rachunek;
}

const przezWezly = ({ model }: Policzony, pret: number): boolean => model.prety[pret]!.dane.praca === 'osiowa';

const nazwaPrzypadku = (pret: string, x: number): string => `sila ${pret} ${zKropka(x, 9)}`;

const nazwaWezla = (wezel: string): string => `wezel ${wezel}`;

function przejazd(uklad: Uklad, tor: readonly string[], w: WielkoscLinii): Przejazd | { ok: false; powod: string } {
  const bezObciazen: Uklad = { ...uklad, obciazenia: [], przypadki: [{ id: 'pusty', nazwa: '', dzialanie: 'G' }], kombinacje: [], elementy: [] };
  const pusty = policzUklad(bezObciazen);

  if (!pusty.ok) return { ok: false, powod: pusty.uwagi[0]!.tresc };

  const kawalki = kawalkiToru(pusty, tor, w);
  const przypadki = new Map<string, ObciazenieUkladu>();

  for (const k of kawalki) {
    if (przezWezly(pusty, k.pret)) {
      const { od, do: dokad } = pusty.model.prety[k.pret]!.dane;

      for (const wezel of [od, dokad]) przypadki.set(nazwaWezla(wezel), { id: nazwaWezla(wezel), przypadek: nazwaWezla(wezel), rodzaj: 'silaWezla', wezel, P: 1 });
    } else {
      for (const s of PROBKI) {
        const x = k.od + s * (k.do - k.od);
        przypadki.set(nazwaPrzypadku(k.id, x), { id: nazwaPrzypadku(k.id, x), przypadek: nazwaPrzypadku(k.id, x), rodzaj: 'sila', prety: [k.id], x, P: 1 });
      }
    }
  }

  const wynik = policzUklad({ ...bezObciazen, przypadki: [...przypadki.keys()].map((id) => ({ id, nazwa: id, dzialanie: 'G' as const })), obciazenia: [...przypadki.values()] });

  if (!wynik.ok) return { ok: false, powod: wynik.uwagi[0]!.tresc };

  const rachunki = new Map<string, Rachunek>();

  const wezPrzypadek = (id: string): Rachunek => {
    const jest = rachunki.get(id) ?? odPrzypadku(wynik, id);
    rachunki.set(id, jest);

    return jest;
  };

  return {
    ok: true,
    wynik,
    kawalki,
    przy: (k, x) => {
      if (!przezWezly(wynik, k.pret)) return wezPrzypadek(nazwaPrzypadku(k.id, x));

      const { od, do: dokad } = wynik.model.prety[k.pret]!.dane;

      return wezPrzypadek(nazwaWezla(x < (k.od + k.do) / 2 ? od : dokad));
    },
  };
}

function liniaZPrzejazdu({ wynik, kawalki, przy }: Przejazd, f: (r: Rachunek) => number): OdcinekToru[] {
  return bezResztekLinii(kawalki.flatMap((k) => {
    if (!przezWezly(wynik, k.pret)) return zFunkcji([k], (q, x) => f(przy(q, x)));

    const [poczatek, koniec] = [f(przy(k, k.od)), f(przy(k, k.do))];
    const { L } = wynik.model.prety[k.pret]!;

    return [{ ...k, od: 0, do: L, a: [poczatek, (koniec - poczatek) / L, 0, 0] as const }];
  }));
}

function miejscaSkrajnych({ od, do: dokad, a: [, b, c, d] }: OdcinekToru): number[] {
  const h = dokad - od;
  const delta = c ** 2 - 3 * b * d;
  const pierwiastki = Math.abs(d) * h > 1e-12 * Math.abs(c) ? (delta >= 0 ? [(-c + Math.sqrt(delta)) / (3 * d), (-c - Math.sqrt(delta)) / (3 * d)] : []) : c === 0 ? [] : [-b / (2 * c)];

  return [0, ...pierwiastki.filter((t) => t > 1e-9 && t < h - 1e-9), h];
}

function skrajna(odcinki: readonly OdcinekToru[], znak: 1 | -1): Skrajna {
  const skala = skalaLinii(odcinki);
  const kandydaci = odcinki.flatMap((odcinek) => miejscaSkrajnych(odcinek).map((t): Skrajna => ({ odcinek, x: odcinek.od + t, wartosc: bezResztek(wartoscSzescianu(odcinek.a, t), skala) })));

  return kandydaci.reduce((a, b) => (znak * b.wartosc > znak * a.wartosc + 1e-9 * Math.abs(a.wartosc) ? b : a));
}

export function torPoWierzchu({ wezly, prety }: Uklad, strona: 'gora' | 'dol' = 'gora'): string[] {
  const miejsce = new Map(wezly.map((w) => [w.id, w]));

  const odcinki = prety.map((p) => {
    const [a, b] = [miejsce.get(p.od)!, miejsce.get(p.do)!];
    const [lewy, prawy] = a.x <= b.x ? [a, b] : [b, a];

    return { id: p.id, od: lewy.x, do: prawy.x, y: (x: number) => lewy.y + ((x - lewy.x) * (prawy.y - lewy.y)) / (prawy.x - lewy.x) };
  }).filter((o) => o.do - o.od > 1e-6 && Math.abs(o.y(o.do) - o.y(o.od)) <= o.do - o.od);

  const wyzej = strona === 'gora' ? 1 : -1;

  return odcinki
    .filter((o) => {
      const srodek = (o.od + o.do) / 2;

      return odcinki.every((q) => q === o || srodek < q.od - 1e-6 || srodek > q.do + 1e-6 || wyzej * q.y(srodek) <= wyzej * o.y(srodek) + 1e-6);
    })
    .toSorted((a, b) => a.od - b.od)
    .map((o) => o.id);
}

export function liniaWplywuUkladu(zadany: Uklad, tor: readonly string[], wielkosc: WielkoscLinii): WynikLinii {
  if (!jestPlaski(zadany)) return { ok: false, powod: 'Linie wpływu liczą się tu dla układów płaskich.' };

  if (tor.length === 0) return { ok: false, powod: 'Wskaż choć jeden pręt, po którym jedzie siła.' };

  const uklad = zadany.prety.every((p) => p.praca === 'osiowa') ? zadany : bezWydluzen(zadany);
  const jazda = przejazd(uklad, tor, wielkosc);

  if (!jazda.ok) return jazda;

  const odcinki = liniaZPrzejazdu(jazda, (r) => odczytaj(r, wielkosc));

  return {
    ok: true,
    linia: {
      uklad, wielkosc, tor: [...tor], odcinki, wynik: jazda.wynik, uwagi: ostrzezenia(jazda.wynik), stopien: jazda.wynik.wyznaczalnosc.stopien, kratownica: jestKratownica(jazda.wynik),
      najwieksza: skrajna(odcinki, 1), najmniejsza: skrajna(odcinki, -1),
    },
  };
}

export interface FunkcjaReakcji {
  symbol: string;
  odcinki: OdcinekToru[];
}

export interface WyrazCzesci {
  symbol: string;
  ramie: number;
}

export interface PrzedzialRownowagi {
  odcinek: OdcinekToru;
  podpory: string[];
  wyrazy: WyrazCzesci[];
}

export interface DrogaRownowagi {
  reakcje: FunkcjaReakcji[];
  przedzialy: PrzedzialRownowagi[] | null;
}

const ramieReakcji = (q: Reakcja, [x, y]: readonly [number, number]): number => (q.ruch === 'wokolZ' ? 1 : (q.gdzie[1] - y) * q.kierunek[0] - (q.gdzie[0] - x) * q.kierunek[1]);

function udzialReakcji(q: Reakcja, linia: LiniaUkladu): number {
  const w = linia.wielkosc;

  if (w.co !== 'sila') return 0;

  const p = linia.wynik.model.prety[linia.wynik.model.numerPreta.get(w.pret)!]!;
  const { u, w: poprzek } = os2(p);
  const od = linia.wynik.model.wezly[p.od]!;

  if (w.sila === 'M') return ramieReakcji(q, [od.x + u[0] * w.x, od.y + u[1] * w.x]);

  const kierunek = w.sila === 'N' ? u : poprzek;

  return q.kierunek[0] * kierunek[0] + q.kierunek[1] * kierunek[1];
}

function przedzialRownowagi(linia: LiniaUkladu, odcinek: OdcinekToru, reakcje: ReadonlyMap<string, { q: Reakcja; odcinki: OdcinekToru[] }>): PrzedzialRownowagi | null {
  const w = linia.wielkosc;

  if (w.co !== 'sila') return null;

  const nr = linia.wynik.model.numerPreta.get(w.pret)!;
  const strony = (['od', 'do'] as const).map((koniec) => odcietaCzesc(linia.wynik, nr, koniec));
  const [zaKoncem, zaPoczatkiem] = strony;

  if (!zaKoncem || !zaPoczatkiem) return null;

  const silaZaPoczatkiem = odcinek.pret === nr ? odcinek.do <= w.x + 1e-9 : zaPoczatkiem.prety.has(odcinek.pret);
  const czesc = silaZaPoczatkiem ? zaKoncem : zaPoczatkiem;
  const nalezace = [...reakcje.values()].filter(({ q }) => czesc.wezly.has(linia.wynik.model.numerWezla.get(q.wezel)!));
  const wyrazy = nalezace.map(({ q, odcinki }) => ({ symbol: q.symbol, ramie: udzialReakcji(q, linia), odcinki }));
  const srodek = (odcinek.do - odcinek.od) * 0.37;
  const suma = wyrazy.reduce((s, { ramie, odcinki }) => s + ramie * wartoscSzescianu(odcinki.find((o) => o.pret === odcinek.pret && Math.abs(o.od - odcinek.od) < 1e-9)!.a, srodek), 0);
  const wartosc = wartoscSzescianu(odcinek.a, srodek);
  const skala = Math.max(Math.abs(linia.najwieksza.wartosc), Math.abs(linia.najmniejsza.wartosc));
  const znak = Math.abs(suma - wartosc) <= Math.abs(suma + wartosc) ? 1 : -1;

  if (Math.abs(znak * suma - wartosc) > 1e-5 * skala) return null;

  return { odcinek, podpory: [...new Set(nalezace.map(({ q }) => q.wezel))], wyrazy: wyrazy.flatMap(({ symbol, ramie }) => (Math.abs(ramie) < 1e-9 ? [] : [{ symbol, ramie: znak * ramie }])) };
}

export function drogaRownowagi(linia: LiniaUkladu): DrogaRownowagi | null {
  if (linia.stopien > 0 || linia.wielkosc.co === 'przemieszczenie') return null;

  const jazda = przejazd(linia.uklad, linia.tor, linia.wielkosc);

  if (!jazda.ok) return null;

  const pierwsza = jazda.kawalki[0]!;

  const reakcje = new Map(reakcjePodpor(jazda.przy(pierwsza, pierwsza.od + PROBKI[0] * (pierwsza.do - pierwsza.od))).map((q) => [q.symbol, {
    q,
    odcinki: liniaZPrzejazdu(jazda, (r) => reakcjePodpor(r).find((z) => z.symbol === q.symbol)?.wartosc ?? 0),
  }]));

  const przedzialy = linia.kratownica ? [] : linia.odcinki.map((o) => przedzialRownowagi(linia, o, reakcje));

  return {
    reakcje: [...reakcje.values()].map(({ q, odcinki }) => ({ symbol: q.symbol, odcinki })),
    przedzialy: przedzialy.length > 0 && przedzialy.every((p) => p !== null) ? przedzialy : null,
  };
}

export interface DrogaMetodaSil {
  metoda: MetodaSil;
  zdjete: WiezUkladu[];
  delta: number[][];
  deltaP: OdcinekToru[][];
  X: OdcinekToru[][];
  skale: { deltaP: number; X: number };
  podstawowa: OdcinekToru[];
  jedynki: number[];
  razem: OdcinekToru[];
}

const toSzukanaReakcja = (w: WielkoscLinii, wiez: WiezUkladu): boolean => w.co === 'reakcja' && wiez.co === 'podpora' && wiez.wezel === w.wezel && wiez.ruch === w.ruch;

const kombinacja = (kawalki: readonly OdcinekToru[], skladniki: readonly (readonly [number, readonly OdcinekToru[]])[]): OdcinekToru[] => bezResztekLinii(kawalki.map((k, nr) => {
  const razem = (stopien: 0 | 1 | 2 | 3) => skladniki.reduce((suma, [c, odcinki]) => suma + c * odcinki[nr]!.a[stopien], 0);

  return { ...k, a: [razem(0), razem(1), razem(2), razem(3)] };
}));

const SILA_JEDNOSTKOWA = 1;

export function drogaMetodaSil(linia: LiniaUkladu): DrogaMetodaSil | null {
  if (linia.stopien === 0) return null;

  const mozliwe = ukladyPodstawowe(linia.wynik, 4);
  const zdjete = mozliwe.find((z) => z.some((wiez) => toSzukanaReakcja(linia.wielkosc, wiez))) ?? mozliwe[0];
  const metoda = zdjete && metodaSil({ ...linia.uklad, obciazenia: [] }, zdjete);

  if (!zdjete || !metoda) return null;

  const jazda = przejazd(zdjete.reduce(zdejmijWiez, linia.uklad), linia.tor, linia.wielkosc);

  if (!jazda.ok) return null;

  const stany = zdjete.map((_, i) => odPrzypadku(metoda.podstawowy, `X${i + 1}`));

  const ugiecieToru = (r: Rachunek): OdcinekToru[] => {
    const osiowe = (k: Kawalek): OdcinekToru => {
      const [poczatek, koniec] = [przesuniecie(r, k.pret, k.od, 'pionowo'), przesuniecie(r, k.pret, k.do, 'pionowo')];

      return { ...k, a: [poczatek, (koniec - poczatek) / (k.do - k.od), 0, 0] };
    };

    return bezResztekLinii(jazda.kawalki.map((k) => (przezWezly(jazda.wynik, k.pret) ? osiowe(k) : zFunkcji([k], (q, x) => przesuniecie(r, q.pret, x, 'pionowo'))[0]!)));
  };

  const ugiecia = stany.map(ugiecieToru);
  const skale = { deltaP: skalaRodziny(ugiecia), X: SILA_JEDNOSTKOWA };
  const deltaP = ugiecia.map((odcinki) => bezResztekLinii(odcinki, skale.deltaP));
  const delta = zdjete.map((_, i) => zdjete.map((_w, k) => wspolczynnik(metoda, i, k)));
  const odwrotna = zdjete.map((_, k) => rozwiaz(delta, zdjete.map((_w, i) => Number(i === k))));
  const surowe = zdjete.map((_, i) => kombinacja(deltaP[0]!, deltaP.map((d, k) => [-odwrotna[k]![i]!, d] as const)));

  skale.X = Math.max(SILA_JEDNOSTKOWA, skalaRodziny(surowe));

  const X = surowe.map((odcinki) => bezResztekLinii(odcinki, skale.X));
  const podstawowa = liniaZPrzejazdu(jazda, (r) => odczytaj(r, linia.wielkosc));

  const jedynki = zdjete.map((wiez, i) => {
    if (toSzukanaReakcja(linia.wielkosc, wiez)) return wiez.ruch === 'wokolZ' ? -1 : 1;

    return odczytaj(stany[i]!, linia.wielkosc);
  });

  return { metoda, zdjete, delta, deltaP, X, skale, podstawowa, jedynki, razem: kombinacja(podstawowa, [[1, podstawowa], ...X.map((x, i) => [jedynki[i]!, x] as const)]) };
}

export function stanOdJedynki(linia: LiniaUkladu, pret: string, x: number, kierunek: 'poziomo' | 'pionowo' = 'pionowo'): Rachunek | null {
  const { model } = linia.wynik;
  const p = model.prety[model.numerPreta.get(pret)!]!;
  const naWezle = przezWezly(linia.wynik, p.nr);
  const wspolne = { id: 'jedynka', przypadek: 'jedynka', P: 1, ...(kierunek === 'poziomo' && { pochylenie: 90 }) };

  const wynik = policzUklad({
    ...linia.uklad,
    kombinacje: [],
    elementy: [],
    przypadki: [{ id: 'jedynka', nazwa: '', dzialanie: 'G' }],
    obciazenia: [naWezle ? { ...wspolne, rodzaj: 'silaWezla', wezel: x < p.L / 2 ? p.dane.od : p.dane.do } : { ...wspolne, rodzaj: 'sila', prety: [pret], x }],
  });

  return wynik.ok ? odPrzypadku(wynik, 'jedynka') : null;
}

export interface SkladnikObciazenia {
  id: string;
  rodzaj: 'sila' | 'rozlozone';
  P: number;
  rzedna: number;
  wartosc: number;
}

export interface WartoscZLinii {
  skladniki: SkladnikObciazenia[];
  suma: number;
}

const GAUSS3 = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;

const wDol = (o: ObciazenieUkladu): boolean => {
  if (!('kat' in o || 'pochylenie' in o)) return true;

  const { kat = 0, pochylenie = 0 } = o as { kat?: number; pochylenie?: number };

  return kierunekSily({ kat, pochylenie })[1] < -1 + 1e-9;
};

function calkaPodRozlozonym(linia: LiniaUkladu, o: Extract<ObciazenieUkladu, { rodzaj: 'liniowe' }>): SkladnikObciazenia | null {
  const { model } = linia.wynik;
  let poczatek = 0;
  let [wartosc, wypadkowa] = [0, 0];

  for (const id of o.prety) {
    const { L } = model.prety[model.numerPreta.get(id)!]!;

    for (const odcinek of linia.odcinki.filter((q) => q.id === id)) {
      const [od, dokad] = [Math.max(o.x1 - poczatek, odcinek.od), Math.min(o.x2 - poczatek, odcinek.do)];

      if (dokad <= od) continue;

      for (const [s, waga] of GAUSS3) {
        const x = od + s * (dokad - od);
        const q = o.q1 + ((o.q2 - o.q1) * (x + poczatek - o.x1)) / (o.x2 - o.x1);
        wartosc += waga * (dokad - od) * q * wartoscSzescianu(odcinek.a, x - odcinek.od);
        wypadkowa += waga * (dokad - od) * q;
      }
    }

    if (!linia.tor.includes(id)) return null;

    poczatek += L;
  }

  return { id: o.id, rodzaj: 'rozlozone', P: wypadkowa, rzedna: wypadkowa === 0 ? 0 : wartosc / wypadkowa, wartosc };
}

export function wartoscZObciazen(linia: LiniaUkladu, obciazenia: readonly ObciazenieUkladu[]): WartoscZLinii | null {
  const { model } = linia.wynik;

  const skladniki = obciazenia.map((o): SkladnikObciazenia | null => {
    if (('wzgledem' in o && o.wzgledem === 'preta') || !wDol(o)) return null;

    if (o.rodzaj === 'liniowe') return o.naRzut ? null : calkaPodRozlozonym(linia, o);

    if (o.rodzaj === 'sila' && o.prety.length === 1) {
      const rzedna = wartoscLinii(linia, o.prety[0]!, o.x);

      return rzedna === null ? null : { id: o.id, rodzaj: 'sila', P: o.P, rzedna, wartosc: o.P * rzedna };
    }

    if (o.rodzaj !== 'silaWezla') return null;

    const pret = model.prety.find((p) => linia.tor.includes(p.dane.id) && (p.dane.od === o.wezel || p.dane.do === o.wezel));
    const rzedna = pret ? wartoscLinii(linia, pret.dane.id, pret.dane.od === o.wezel ? 0 : pret.L) : null;

    return rzedna === null ? null : { id: o.id, rodzaj: 'sila', P: o.P, rzedna, wartosc: o.P * rzedna };
  });

  if (skladniki.length === 0 || skladniki.some((s) => s === null)) return null;

  const gotowe = skladniki.filter((s) => s !== null);

  return { skladniki: gotowe, suma: gotowe.reduce((suma, s) => suma + s.wartosc, 0) };
}
