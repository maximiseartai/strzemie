/** Losowe belki, celowo wprowadzony powód i pytanie do programu, skąd różnica. Cudze liczby daje `cudzy.ts`, a nie silnik. */
import {
  betonKlasy, nowyProjekt, przygotujRachunek, RODZAJE_PODPOR, rozpoznaj, wymiarujZginanie, zbudujModel,
  type CudzaLiczba, type IdPowodu, type KlasaBetonu, type Projekt, type PytanieOWynik, type Rachunek, type WielkoscWyniku,
} from '@strzemie/silnik';
import { policz, ZWYKLE, type Belka, type Ustawienia } from './cudzy.ts';

type Los = { los: () => number; miedzy: (a: number, b: number) => number; z: <T>(l: readonly T[]) => T };

/** mulberry32 */
export function losowe(ziarno: number): Los {
  let a = ziarno;
  const los = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { los, miedzy: (min, max) => min + (max - min) * los(), z: (l) => l[Math.floor(los() * l.length)]! };
}

const co = (v: number, krok: number): number => Math.round(v / krok) * krok;

export function losowaBelka(r: Los): { b: Belka; klasa: KlasaBetonu } {
  const ile = r.z([1, 1, 2, 2, 3, 4]);
  const klasa = r.z(['C20/25', 'C25/30', 'C30/37', 'C35/45'] as const);
  const { fck, Ecm } = betonKlasy(klasa);
  const przesla = Array.from({ length: ile }, () => co(r.miedzy(4, 8), 0.1));
  const teowy = r.los() < 0.4;
  const h = co(r.miedzy(teowy ? 400 : 450, 750), 50);
  const bw = r.z([250, 300, 350]);
  const wysieg = Math.min(700, 0.2 * 0.7 * Math.min(...przesla) * 1000);
  return {
    klasa,
    b: {
      przesla, t: r.z([200, 250, 300, 400]), g: co(r.miedzy(6, 30), 0.5), q: co(r.miedzy(4, 25), 0.5), P: r.los() < 0.3 ? { nr: Math.floor(r.los() * ile), P: co(r.miedzy(20, 80), 5) } : null,
      bw, h, polka: teowy ? { bf: bw + 2 * co(r.miedzy(200, wysieg), 10), hf: r.z([80, 100, 120]) } : null, fck, Ecm, c: r.z([20, 25, 30, 35]), fiS: r.z([6, 8]),
      dol: { n: r.z([3, 4, 5, 6]), fi: r.z([16, 20, 25]) }, gora: { n: r.z([2, 3, 4]), fi: r.z([12, 16, 20]) },
    },
  };
}

export function naProjekt({ b, klasa }: { b: Belka; klasa: KlasaBetonu }): Projekt {
  const p = nowyProjekt();
  const L = b.przesla.reduce((s, v) => s + v, 0);
  let x = 0;
  const osie = [0, ...b.przesla.map((d) => (x = Math.round((x + d) * 1e6) / 1e6))];
  p.belka = {
    dlugosc: osie.at(-1)!,
    podpory: osie.map((o, i) => ({ id: 'ABCDEFGH'[i]!, x: o, wiezy: RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy, blokujeSkrecanie: true, szerokosc: b.t, osiadanie: 0 })),
  };
  p.przekroj = b.polka ? { ksztalt: 'teowy', bw: b.bw, h: b.h, bf: b.polka.bf, hf: b.polka.hf, polka: 'gora' } : { ksztalt: 'prostokat', b: b.bw, h: b.h };
  p.materialy.beton = klasa;
  p.zbrojenie = {
    otulina: b.c, polki: null,
    prety: (['dol', 'gora'] as const).map((s) => ({ id: s, polozenie: s, warstwa: 1, liczba: b[s].n, srednica: b[s].fi, odX: 0, doX: L })),
    strzemiona: [{ id: 's', odX: 0, doX: L, srednica: b.fiS, ramiona: 2, rozstaw: 150 }],
  };
  p.obciazenia = [
    { id: 'g', nazwa: 'Stałe', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: b.g, q2: b.g, mimosrod: 0 },
    { id: 'q', nazwa: 'Użytkowe', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: b.q, q2: b.q, mimosrod: 0 },
    ...(b.P ? [{ id: 'P', nazwa: 'Siła', dzialanie: 'G' as const, rodzaj: 'sila' as const, x: Math.round((osie[b.P.nr]! + b.przesla[b.P.nr]! / 2) * 1e6) / 1e6, P: b.P.P, mimosrod: 0 }] : []),
  ];
  return p;
}

// ---------------------------------------------------------------- co ktoś zrobił inaczej

interface Zmiana {
  ustaw?: (b: Belka, r: Los) => Partial<Ustawienia>;
  /** Pomyłka w danych, np. inna rozpiętość. */
  dane?: (b: Belka, r: Los) => void;
  zapis?: 'jednostka' | 'dziesiec' | 'znak' | 'trzyCyfry';
  sprezyste?: true;
}

export const ZNANE: Partial<Record<IdPowodu, Zmiana>> = {
  // ψ0 = 1 i ψ0 = 0,5 dają co do cyfry to samo co 6.10 i samo 6.10b, dlatego program podaje je razem.
  kombinacja: { ustaw: (_, r) => r.z([{ kombinacja: '6.10' }, { kombinacja: '6.10' }, { psi0: 1 }]) },
  ciezar: { ustaw: () => ({ ciezar: false }) },
  wspolczynniki: { ustaw: () => ({ kombinacja: '6.10', gammaG: 1, gammaQ: 1 }) },
  uklady: { ustaw: () => ({ uklady: 'cala' }) },
  ciezarPrzeslami: { ustaw: () => ({ ciezarPrzeslami: true }) },
  podpory: { ustaw: (_, r) => ({ k: 10 ** r.miedzy(4.2, 5.3) }) },
  // Robot i Soldis podają moment w osi, więc ten sposób trafia się najczęściej.
  nadPodpora: { ustaw: (_, r) => ({ nadPodpora: r.z(['os', 'os', 'lico']) }) },
  obok: { ustaw: (b, r) => ({ obok: r.z([-1, 1]) * r.miedzy(0.04, 0.13) * Math.min(...b.przesla) }) },
  otulina: { ustaw: (_, r) => ({ dc: r.z([-10, -5, 5, 10, 15]) }) },
  gammaC: { ustaw: () => ({ gammaC: 1.5 }) },
  beton: { ustaw: (b, r) => ({ fck: b.fck + r.z(b.fck > 20 ? [-5, 5] : [5, 10]) }) },
  fyd: { ustaw: () => ({ fyd: 420 }) },
  prostokat: { ustaw: () => ({ prostokat: true }) },
  sciskane: { ustaw: () => ({ sciskane: false }) },
  metoda: { ustaw: () => ({ blok: true }) },
  sprezyste: { sprezyste: true },
  jednostka: { zapis: 'jednostka' }, dziesiec: { zapis: 'dziesiec' }, znak: { zapis: 'znak' }, zaokraglenie: { zapis: 'trzyCyfry' },
};

/** Przyczyny, o których program nic nie wie. Tu jedyna dobra odpowiedź to „żaden” albo „nie wiem”. */
export const SPOZA_LISTY: Record<string, Zmiana> = {
  'przęsła dłuższe o 2 do 8%': { dane: (b, r) => { const f = r.miedzy(1.02, 1.08); b.przesla = b.przesla.map((v) => v * f); } },
  'jedno przęsło inne o 0,2 do 0,8 m': { dane: (b, r) => { b.przesla[0]! += r.z([-1, 1]) * r.miedzy(0.2, 0.8); } },
  'obciążenie stałe inne o 5 do 30%': { dane: (b, r) => { b.g *= 1 + r.z([-1, 1]) * r.miedzy(0.05, 0.3); } },
  'obciążenie zmienne inne o 5 do 40%': { dane: (b, r) => { b.q *= 1 + r.z([-1, 1]) * r.miedzy(0.05, 0.4); } },
  'dodatkowa siła': { dane: (b, r) => { b.P = b.P ? null : { nr: 0, P: r.miedzy(10, 60) }; } },
  'belka wyższa albo niższa o 20 do 60 mm': { dane: (b, r) => { b.h += r.z([-1, 1]) * r.miedzy(20, 60); } },
  'inne gamma obciążeń': { ustaw: (_, r) => ({ gammaG: r.z([1.1, 1.2, 1.5]), gammaQ: r.z([1.3, 1.4, 1.6]) }) },
  'inna szerokość belki': { dane: (b, r) => { b.bw += r.z([-50, 50, 100]); } },
  'utwierdzenie na końcu': { ustaw: () => ({ utwierdzona: true }) },
};

export type Zestaw = 'jedna liczba' | 'dwie liczby' | 'cztery liczby';

/** To, co student przepisze: najpierw moment w najbardziej obciążonym przęśle i pręty do niego, potem podpora i reakcja albo nośność. */
function pytania(rachunek: Rachunek, zestaw: Zestaw, przekroj: boolean, r: Los): PytanieOWynik[] {
  const M = rachunek.podzial.przesla.map((_, nr) => rachunek.licz({ wielkosc: 'M', miejsce: { rodzaj: 'przeslo', nr } }, {}));
  const przeslo = { rodzaj: 'przeslo', nr: M.indexOf(Math.max(...M.filter(Number.isFinite))) } as const;
  const podpora = { rodzaj: 'podpora', nr: przeslo.nr + (przeslo.nr + 1 < rachunek.podpory.length - 1 ? 1 : 0) } as const;
  const ciagla = rachunek.podpory.length > 2;
  const co = (wielkosc: WielkoscWyniku, miejsce: PytanieOWynik['miejsce']): PytanieOWynik => ({ wielkosc, miejsce });
  if (zestaw === 'jedna liczba') return [przekroj ? co(r.z(['As', 'As', 'MRd']), przeslo) : r.z([co('M', przeslo), ...(ciagla ? [co('M', podpora), co('R', podpora)] : [])])];
  if (zestaw === 'dwie liczby') return ciagla && !przekroj ? [co('M', przeslo), co('M', podpora)] : [co('M', przeslo), co('As', przeslo)];
  return ciagla ? [co('M', przeslo), co('M', podpora), co('As', przeslo), co('MRd', przeslo)] : [co('M', przeslo), co('R', podpora), co('As', przeslo), co('MRd', przeslo)];
}

export interface Wynik {
  prawdziwe: string[];
  wniosek: string;
  /** Które miejsce na liście ma prawdziwy powód. 0 = pierwsze, -1 = brak. */
  miejsce: number;
  pierwszy: string;
  /** Pierwsze na liście jest coś, czego nikt nie zrobił. */
  obcy: boolean;
  inne: number;
  szansa: number;
  belka: number;
}

const PRZEKROJOWE = new Set<string>(['otulina', 'gammaC', 'beton', 'fyd', 'prostokat', 'sciskane', 'metoda']);
const MNOZNIK: Record<WielkoscWyniku, readonly number[]> = { M: [1000, 1e-3], V: [1000], R: [1000], As: [100], MRd: [1000], ugiecie: [0.1], rysa: [1e-3] };

export const ZAPISY = ['pełny zapis', 'trzy cyfry'] as const;

export type Zapis = (typeof ZAPISY)[number];

/** @param powody jeden albo dwa z listy znanych, albo jeden spoza niej. null = ta zmiana niczego w tej belce nie rusza. */
export function sprawdz(ziarno: number, powody: readonly string[], zestaw: Zestaw): Record<Zapis, Wynik> | null {
  const r = losowe(ziarno);
  const wylosowana = losowaBelka(r);
  const projekt = naProjekt(wylosowana);
  const rachunek = przygotujRachunek(projekt)!;
  const zmiany = powody.map((p) => ZNANE[p as IdPowodu] ?? SPOZA_LISTY[p]!);
  const b = structuredClone(wylosowana.b);
  const osobno = zmiany.map((z): Ustawienia => { z.dane?.(b, r); return { ...ZWYKLE, ...z.ustaw?.(b, r) }; });
  const u = osobno.reduce((s, v) => ({ ...s, ...Object.fromEntries(Object.entries(v).filter(([k, w]) => w !== ZWYKLE[k as keyof Ustawienia])) }), { ...ZWYKLE });
  const lista: PytanieOWynik[] = zmiany.some((z) => z.sprezyste) ? [{ wielkosc: 'ugiecie', miejsce: pytania(rachunek, 'dwie liczby', true, r)[0]!.miejsce }]
    : pytania(rachunek, zestaw, powody.some((p) => PRZEKROJOWE.has(p)) || (zmiany[0]!.dane !== undefined && r.los() < 0.5), r);
  const licz = (belka: Belka, ust: Ustawienia, wzor: Ustawienia) => {
    const p = policz(belka, ust);
    const w = policz(belka, wzor);
    return lista.map(({ wielkosc, miejsce: m }) => {
      const gora = m.rodzaj === 'podpora';
      // Powód w odczycie zmienia moment, ale tylko ten, który ktoś odczytał z wykresu.
      const M = gora ? p.nadPodpora(m.nr) : p.wPrzesle(m.nr);
      switch (wielkosc) {
        case 'M': return M;
        case 'R': return p.reakcja(m.nr);
        case 'As': return p.As(M, gora);
        case 'MRd': return p.MRd(gora);
        case 'ugiecie': return w.ugiecieSprezyste(m.nr, 0.3);
        case 'V':
        case 'rysa': return NaN;
      }
    });
  };
  // Belki zarysowanej ten drugi program nie liczy, więc ugięcie bez żadnego powodu daje Strzemię.
  const bez = licz(wylosowana.b, ZWYKLE, ZWYKLE).map((v, i) => (lista[i]!.wielkosc === 'ugiecie' ? rachunek.licz(lista[i]!, {}) : v));
  const cudze = licz(b, u, u);
  // Przekrój, w którym Strzemię układa pręty w dwóch rzędach albo dodaje ściskane, ma inne d od początku i nie mierzy powodu.
  const M0 = lista.find((q) => q.wielkosc === 'As');
  if (M0) {
    const model = zbudujModel(projekt);
    const sgn = rachunek.obwiednia({})!;
    const w = wymiarujZginanie(model, { sgn, sprawdzenia: [] }, 'dol');
    if (!w || w.As2 > 0 || (w.prety?.warstwy ?? 2) > 1) return null;
  }
  if ([...bez, ...cudze].some((v) => !Number.isFinite(v) || Math.abs(v) < 1e-3)) return null;

  let liczby = cudze;
  if (zmiany.some((z) => z.zapis === 'jednostka')) { const i = Math.floor(r.los() * liczby.length); const m = r.z(MNOZNIK[lista[i]!.wielkosc]); liczby = liczby.map((v, k) => (k === i ? v * m : v)); }
  if (zmiany.some((z) => z.zapis === 'dziesiec')) { const i = Math.floor(r.los() * liczby.length); const m = r.z([10, 0.1]); liczby = liczby.map((v, k) => (k === i ? v * m : v)); }
  if (zmiany.some((z) => z.zapis === 'znak')) liczby = liczby.map((v) => -v);
  const zaokraglone = zmiany.some((z) => z.zapis === 'trzyCyfry');
  // Zmiana mniejsza niż pół procenta ginie w zaokrągleniu i nie ma czego szukać.
  if (!zaokraglone && !liczby.some((v, i) => Math.abs(v / bez[i]! - 1) > 0.006)) return null;
  // Oba powody muszą coś zmieniać, także wtedy, gdy drugi już działa. Inaczej są jednym.
  if (powody.length === 2) for (const [k, z] of zmiany.entries()) {
    if (z.zapis) continue;
    const bezNiego = licz(b, osobno[1 - k]!, osobno[1 - k]!);
    if (!bezNiego.some((v, i) => Math.abs(cudze[i]! / v - 1) > 0.006)) return null;
  }

  const wpisane = (zapis: Zapis): CudzaLiczba[] => liczby.map((v, i) => {
    const rzad = Math.floor(Math.log10(Math.abs(v)));
    const cyfry = zapis === 'trzy cyfry' || zaokraglone ? 3 : 5;
    const wartosc = Number(v.toPrecision(cyfry));
    // Kto zaokrąglił po drodze, a potem wpisał „165,0”, nie zostawia śladu zaokrąglenia w zapisie.
    const krok = 10 ** (rzad + 1 - (zaokraglone ? 5 : cyfry));
    return { ...lista[i]!, wartosc, dokladnosc: krok / 2 };
  });
  const nazwa = (p: readonly string[]) => [...p].sort().join('+');
  const prawdziwe = nazwa(powody);

  const rozpoznany = (zapis: Zapis): Wynik => {
    const w = rozpoznaj(rachunek, wpisane(zapis));
    const zgodne = zaokraglone && w.wniosek === 'zgodne';
    const [pierwsze] = w.dopasowania;

    return {
      prawdziwe: [...powody], wniosek: w.wniosek, miejsce: zgodne ? 0 : w.dopasowania.findIndex((d) => nazwa(d.powody) === prawdziwe), pierwszy: pierwsze ? nazwa(pierwsze.powody) : w.wniosek,
      obcy: !zgodne && (pierwsze?.powody ?? []).some((q) => !powody.includes(q)), inne: w.inne, szansa: pierwsze?.szansa ?? 0, belka: ziarno,
    };
  };

  return { 'pełny zapis': rozpoznany('pełny zapis'), 'trzy cyfry': rozpoznany('trzy cyfry') };
}
