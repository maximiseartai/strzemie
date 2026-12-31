import { sztywnosc, trzyma } from '@strzemie/silnik';
import { bezResztek, najwiekszyModul, przedzialyPreta, RUCHY_PRETA, type PodporaWezla, type Rachunek } from '@strzemie/uklady';
import { rozwiaz } from './metodaSil.ts';
import { ruchPodpory } from './praca.ts';
import { reakcjePodpor } from './reakcje.ts';
import { tex4, texNazwy } from './zapis.ts';

export type Calkowania = 0 | 1 | 2;

export interface CzlonClebscha {
  a: number;
  stopien: number;
  wartosc: number;
}

export interface NiewiadomaClebscha {
  symbol: string;
  co: 'reakcja' | 'moment' | 'zalamanie' | 'C' | 'D';
  a: number;
  wartosc: number;
}

export interface WarunekClebscha {
  co: 'ugiecie' | 'obrot' | 'przegub' | 'silaZaKoncem' | 'momentZaKoncem' | 'sprezyna';
  x: number;
  wspolczynniki: number[];
  prawa: number;
}

export interface RownanieClebscha {
  EI: number;
  L: number;
  obciazenia: CzlonClebscha[];
  niewiadome: NiewiadomaClebscha[];
  warunki: WarunekClebscha[];
}

export type WynikClebscha = { ok: true; rownanie: RownanieClebscha } | { ok: false; powod: string };

const ZNIKOMY = 1e-9;

const ROZBIEZNOSC = 1e-5;

const silnia = (n: number): number => (n < 2 ? 1 : n * silnia(n - 1));

const potega = (x: number, a: number, n: number): number => (x < a - 1e-9 ? 0 : (x - a) ** n / silnia(n));

function skokiMomentu(r: Rachunek): CzlonClebscha[] {
  const { prety } = r.wynik.model;
  const kawalki = prety.flatMap((p, nr) => przedzialyPreta(r.wynik, r.stan, p.nr, 'M').map((q) => ({ od: prety.slice(0, nr).reduce((s, w) => s + w.L, 0) + q.od, L: q.do - q.od, a: q.a })));
  const najwiekszy = Math.max(1e-9, ...kawalki.flatMap(({ a, L }) => [0, 1, 2, 3].map((k) => Math.abs(a[k]!) * L ** k)));
  const skoki: CzlonClebscha[] = [];

  for (const { od, L, a } of kawalki) {
    for (const k of [0, 1, 2, 3]) {
      const dotad = skoki.reduce((suma, s) => suma + (s.stopien >= k ? s.wartosc * potega(od, s.a, s.stopien - k) : 0), 0);
      const zmiana = a[k]! * silnia(k) - dotad;

      if ((Math.abs(zmiana) / silnia(k)) * L ** k > ZNIKOMY * najwiekszy) skoki.push({ a: od, stopien: k, wartosc: zmiana });
    }
  }

  return skoki;
}

const toSamoMiejsce = (p: Omit<CzlonClebscha, 'wartosc'>, q: Omit<CzlonClebscha, 'wartosc'>): boolean => p.stopien === q.stopien && Math.abs(p.a - q.a) < 1e-9;

const wiezi = (podpora: PodporaWezla | undefined) => ({ pion: podpora?.wiezy.y ?? 'wolny', obrot: podpora?.wiezy.wokolZ ?? 'wolny' }) as const;

function powodOdmowy(r: Rachunek): string | null {
  const { prety, uklad } = r.wynik.model;

  if (prety.some((p, i) => p.osie[0]! < 1 - 1e-9 || (i > 0 && prety[i - 1]!.do !== p.od))) return 'Jednym równaniem opisuje się prostą belkę. Ta konstrukcja się załamuje albo rozgałęzia.';

  if (prety.some((p) => Math.abs(p.podatnosc.c11 / prety[0]!.podatnosc.c11 - 1) > 1e-9)) return 'Belka zmienia sztywność po długości, więc jedno równanie z EI przed całką nie wystarczy.';

  if (r.wynik.obciazenia.przypadki.some((q, c) => r.mnozniki[c] !== 0 && q.prety.some((p) => p !== null && p.krzywizna !== 0))) return 'Belka wygina się też od temperatury. To równanie opisuje samo zginanie od sił.';

  if (uklad.wezly.some((w) => trzyma(wiezi(w.podpora).obrot) && wiezi(w.podpora).obrot !== 'zablokowany')) return 'Podpora sprężyście trzyma obrót, a zadania z zajęć mają tu podpory sztywne.';

  return null;
}

function niewiadomeBelki(r: Rachunek): Omit<NiewiadomaClebscha, 'wartosc'>[] {
  const { prety, uklad, wezly } = r.wynik.model;
  const x0 = wezly[prety[0]!.od]!.x;

  const obrotNaKoncu = RUCHY_PRETA.indexOf('obrot');
  const przegub = (nr: number): boolean => prety.some((p) => (p.od === nr && p.konce[obrotNaKoncu] === 0) || (p.do === nr && p.konce[6 + obrotNaKoncu] === 0));

  const wWezle = uklad.wezly.flatMap((w, nr): Omit<NiewiadomaClebscha, 'wartosc'>[] => {
    const { pion, obrot } = wiezi(w.podpora);
    const a = w.x - x0;
    const nazwa = texNazwy(w.id);
    const srodkowy = nr !== prety[0]!.od && nr !== prety.at(-1)!.do;

    return [
      ...(trzyma(pion) ? [{ symbol: `R_{${nazwa}}`, co: 'reakcja' as const, a }] : []),
      ...(obrot === 'zablokowany' ? [{ symbol: `M_{${nazwa}}`, co: 'moment' as const, a }] : []),
      ...(srodkowy && przegub(nr) ? [{ symbol: String.raw`\Theta_{${nazwa}}`, co: 'zalamanie' as const, a }] : []),
    ];
  });

  return [...wWezle.toSorted((p, q) => p.a - q.a), { symbol: 'C', co: 'C', a: 0 }, { symbol: 'D', co: 'D', a: 0 }];
}

const mnoznikNiewiadomej = ({ co, a }: Pick<NiewiadomaClebscha, 'co' | 'a'>, x: number, calkowania: Calkowania): number => {
  if (co === 'reakcja') return (calkowania === 0 ? 1 : -1) * potega(x, a, 1 + calkowania);

  if (co === 'moment') return (calkowania === 0 ? 1 : -1) * potega(x, a, calkowania);

  if (co === 'zalamanie') return calkowania === 0 ? 0 : potega(x, a, calkowania - 1);

  if (co === 'C') return [0, 1, x][calkowania]!;

  return calkowania === 2 ? 1 : 0;
};

const odObciazen = (obciazenia: readonly CzlonClebscha[], x: number, calkowania: Calkowania): number => (calkowania === 0 ? 1 : -1) * obciazenia.reduce((suma, { a, stopien, wartosc }) => suma + wartosc * potega(x, a, stopien + calkowania), 0);

export const zRownania = ({ obciazenia, niewiadome }: Pick<RownanieClebscha, 'obciazenia' | 'niewiadome'>, x: number, calkowania: Calkowania): number => niewiadome.reduce((suma, n) => suma + n.wartosc * mnoznikNiewiadomej(n, x, calkowania), odObciazen(obciazenia, x, calkowania));

export function rownanieClebscha(r: Rachunek): WynikClebscha {
  const powod = powodOdmowy(r);

  if (powod !== null) return { ok: false, powod };

  const { prety, uklad, wezly } = r.wynik.model;
  const EI = 1 / prety[0]!.podatnosc.c11;
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const x0 = wezly[prety[0]!.od]!.x;
  const reakcje = reakcjePodpor(r).filter((q) => q.ruch !== 'x');
  const zPodpor = reakcje.map((q): CzlonClebscha => ({ a: q.gdzie[0] - x0, stopien: q.ruch === 'y' ? 1 : 0, wartosc: q.wartosc }));
  const skoki = skokiMomentu(r);
  const skala = najwiekszyModul([...skoki, ...zPodpor].map((s) => s.wartosc));

  const obciazenia = skoki.flatMap((s): CzlonClebscha[] => {
    const wartosc = bezResztek(s.wartosc - zPodpor.filter((q) => toSamoMiejsce(q, s)).reduce((suma, q) => suma + q.wartosc, 0), 100 * skala);

    return wartosc === 0 ? [] : [{ ...s, wartosc }];
  });

  const bezSkoku = zPodpor.filter((q) => q.wartosc !== 0 && !skoki.some((s) => toSamoMiejsce(q, s)) && q.a < L - 1e-9).map((q) => ({ ...q, wartosc: -q.wartosc }));
  const wszystkie = [...obciazenia, ...bezSkoku, ...naKoncu(r, L)].toSorted((p, q) => p.a - q.a || p.stopien - q.stopien);
  const nazwane = niewiadomeBelki(r);

  const warunek = (co: WarunekClebscha['co'], x: number, calkowania: Calkowania, wartosc: number): WarunekClebscha => ({ co, x, wspolczynniki: nazwane.map((n) => mnoznikNiewiadomej(n, x, calkowania)), prawa: wartosc - odObciazen(wszystkie, x, calkowania) });

  const zaKoncem = (co: 'silaZaKoncem' | 'momentZaKoncem'): WarunekClebscha => {
    const stopien = co === 'silaZaKoncem' ? 1 : 0;
    const wspolczynniki = nazwane.map((n) => (n.co === 'reakcja' ? potega(L, n.a, 1 - stopien) : n.co === 'moment' && stopien === 0 ? 1 : 0));

    return { co, x: L, wspolczynniki, prawa: -wszystkie.reduce((suma, s) => suma + (s.stopien >= stopien ? s.wartosc * potega(L, s.a, s.stopien - stopien) : 0), 0) };
  };

  const przyPodporach = uklad.wezly.flatMap((w): WarunekClebscha[] => {
    const { pion, obrot } = wiezi(w.podpora);
    const x = w.x - x0;
    const wDol = -EI * ruchPodpory(r, w.id, 'y');
    const zeSprezyna = warunek('sprezyna', x, 2, wDol);
    const numer = nazwane.findIndex((n) => n.co === 'reakcja' && Math.abs(n.a - x) < 1e-9);

    return [
      ...(pion === 'zablokowany' ? [warunek('ugiecie', x, 2, wDol)] : trzyma(pion) ? [{ ...zeSprezyna, wspolczynniki: zeSprezyna.wspolczynniki.map((v, i) => v - (i === numer ? EI / sztywnosc(pion) : 0)) }] : []),
      ...(obrot === 'zablokowany' ? [warunek('obrot', x, 1, -EI * ruchPodpory(r, w.id, 'wokolZ'))] : []),
    ];
  });

  const warunki = [zaKoncem('silaZaKoncem'), zaKoncem('momentZaKoncem'), ...nazwane.filter((n) => n.co === 'zalamanie').map((n) => warunek('przegub', n.a, 0, 0)), ...przyPodporach.toSorted((p, q) => p.x - q.x)];

  if (warunki.length !== nazwane.length) return { ok: false, powod: 'Warunków jest tu inna liczba niż niewiadomych.' };

  const wartosci = rozwiaz(warunki.map((w) => w.wspolczynniki), warunki.map((w) => w.prawa));
  const niewiadome = nazwane.map((n, i) => ({ ...n, wartosc: wartosci[i]! }));
  const zgodne = reakcje.every((q) => Math.abs((niewiadome.find((n) => Math.abs(n.a - (q.gdzie[0] - x0)) < 1e-9 && n.co === (q.ruch === 'y' ? 'reakcja' : 'moment'))?.wartosc ?? Number.NaN) - q.wartosc) <= ROZBIEZNOSC * Math.max(skala, 1e-9));

  if (!zgodne) return { ok: false, powod: 'Równanie nie zgadza się tu z rachunkiem całej belki, więc go nie pokazujemy.' };

  const skale = { reakcja: skala, moment: skala * L, zalamanie: skala * L ** 2, C: skala * L ** 2, D: skala * L ** 3 };

  return { ok: true, rownanie: { EI, L, obciazenia: wszystkie, warunki, niewiadome: niewiadome.map((n) => ({ ...n, wartosc: bezResztek(n.wartosc, skale[n.co]) })) } };
}

function naKoncu(r: Rachunek, L: number): CzlonClebscha[] {
  const { prety, uklad } = r.wynik.model;
  const ostatni = uklad.wezly[prety.at(-1)!.do]!.id;

  return uklad.obciazenia.flatMap((o): CzlonClebscha[] => {
    const numer = r.wynik.obciazenia.przypadki.findIndex((_, i) => uklad.przypadki[i]?.id === o.przypadek);
    const mnoznik = r.mnozniki[numer] ?? 0;

    if (mnoznik === 0) return [];

    if (o.rodzaj === 'silaWezla' && o.wezel === ostatni) return [{ a: L, stopien: 1, wartosc: -mnoznik * o.P * Math.cos(((o.pochylenie ?? 0) * Math.PI) / 180) }].filter((q) => Math.abs(q.wartosc) > 1e-12);

    return o.rodzaj === 'momentWezla' && o.wezel === ostatni ? [{ a: L, stopien: 0, wartosc: mnoznik * o.M }] : [];
  });
}

export interface MiejsceSkrajne {
  x: number;
  ugiecie: number;
}

const PODZIAL = 200;

const POLOWIENIA = 50;

export function najwiekszeUgiecie(rownanie: RownanieClebscha): MiejsceSkrajne {
  const { L } = rownanie;
  const obrot = (x: number): number => zRownania(rownanie, x, 1);
  const siatka = Array.from({ length: PODZIAL + 1 }, (_, i) => (L * i) / PODZIAL);

  const poziome = siatka.slice(1).flatMap((prawy, i) => {
    let [a, b] = [siatka[i]!, prawy];

    if (obrot(a) * obrot(b) > 0) return [];

    for (let k = 0; k < POLOWIENIA; k++) {
      const s = (a + b) / 2;

      if (obrot(a) * obrot(s) <= 0) b = s;
      else a = s;
    }

    return [(a + b) / 2];
  });

  const zalamania = rownanie.niewiadome.filter((n) => n.co === 'zalamanie').map((n) => n.a);

  return [0, L, ...poziome, ...zalamania].map((x) => ({ x, ugiecie: zRownania(rownanie, x, 2) / rownanie.EI })).reduce((naj, q) => (Math.abs(q.ugiecie) > Math.abs(naj.ugiecie) + 1e-15 ? q : naj));
}

const nawias = (a: number, n: number): string => {
  const podstawa = a < 1e-9 ? 'x' : String.raw`\langle x - ${tex4(a)}\rangle`;

  if (n === 0) return a < 1e-9 ? '' : `${podstawa}^0`;

  return n === 1 ? podstawa : `${podstawa}^{${n}}`;
};

function czlon(wspolczynnik: string, n: number, a: number): string {
  const ulamek = silnia(n) === 1 ? wspolczynnik : String.raw`\frac{${wspolczynnik}}{${silnia(n)}}`;
  const reszta = nawias(a, n);

  return reszta === '' ? ulamek : String.raw`${ulamek}\,${reszta}`;
}

export function wzorClebscha({ obciazenia, niewiadome, L }: RownanieClebscha, calkowania: Calkowania, jak: 'symbole' | 'liczby'): string {
  const znak = calkowania === 0 ? 1 : -1;
  const widoczne = <T extends { a: number }>(lista: readonly T[]): T[] => lista.filter((q) => q.a < L - 1e-9);

  const wyrazNiewiadomej = (n: NiewiadomaClebscha): { ujemny: boolean; tekst: string }[] => {
    if (jak === 'liczby' && n.wartosc === 0) return [];

    const wspolczynnik = jak === 'symbole' ? n.symbol : tex4(Math.abs(n.wartosc));
    const odwrocony = jak === 'liczby' && n.wartosc < 0;

    if (n.co === 'C') return calkowania === 0 ? [] : [{ ujemny: odwrocony, tekst: calkowania === 1 ? wspolczynnik : String.raw`${wspolczynnik}\,x` }];

    if (n.co === 'D') return calkowania === 2 ? [{ ujemny: odwrocony, tekst: wspolczynnik }] : [];

    if (n.co === 'zalamanie') return calkowania === 0 ? [] : [{ ujemny: odwrocony, tekst: czlon(wspolczynnik, calkowania - 1, n.a) }];

    return [{ ujemny: znak < 0 !== odwrocony, tekst: czlon(wspolczynnik, (n.co === 'reakcja' ? 1 : 0) + calkowania, n.a) }];
  };

  const stale = niewiadome.filter((n) => n.co === 'C' || n.co === 'D').toReversed();
  const pozostale = niewiadome.filter((n) => n.co !== 'C' && n.co !== 'D');

  const wyrazy = [
    ...stale.flatMap(wyrazNiewiadomej),
    ...widoczne(pozostale).flatMap(wyrazNiewiadomej),
    ...widoczne(obciazenia).map((q) => ({ ujemny: znak * q.wartosc < 0, tekst: czlon(tex4(Math.abs(q.wartosc)), q.stopien + calkowania, q.a) })),
  ];

  return wyrazy.length === 0 ? '0' : wyrazy.map(({ ujemny, tekst }, i) => `${ujemny ? '-' : i > 0 ? '+' : ''} ${tekst}`).join(' ').trim();
}
