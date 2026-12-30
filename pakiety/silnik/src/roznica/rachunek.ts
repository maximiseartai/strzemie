/** Ta sama belka policzona z cudzymi założeniami. Każda liczba idzie zwykłą drogą silnika, tylko ze zmienionym projektem albo innym miejscem odczytu. */
import { PARAMETRY_PL } from '../domyslne.ts';
import { zbudujModel, type Model, type Sekcja } from '../model.ts';
import { sztywnosc, trzyma } from '../podpory.ts';
import { geometriaPrzekroju, type Strona } from '../przekroj/geometria.ts';
import { najwiekszeStrzemie } from '../przekroj/prety.ts';
import type { Podpora, Projekt } from '../schemat.ts';
import { wymiarujZginanie } from '../sgn/wymiarowanie.ts';
import { srednicaStrony } from '../sgn/konstrukcja.ts';
import { polozeniePreta } from '../sgn/wspolne.ts';
import { nosnoscZginania } from '../sgn/zginanie.ts';
import { odCieciwy, ugieciaPrzesel } from '../sgu/ugiecia.ts';
import { przygotujUzytkowanie, stacjaPorownania, type Uzytkowanie } from '../sgu/uklady.ts';
import { przypadkiPodstawowe, przypadkiRownowagi, type Przypadek } from '../statyka/belka.ts';
import { zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import { najgorszyUkladStanu, obwiedniaReakcji, obwiedniaSgn, zlozStan } from '../statyka/kombinacje.ts';
import { podzialZginania, type Podzial } from '../statyka/uklad.ts';
import type { Obwiednia, Tablica, ZakresReakcji } from '../wyniki.ts';
import { nosnoscBlokiem, zbrojenieBlokiem } from './blok.ts';
import type { MiejsceWyniku, PytanieOWynik, WielkoscWyniku, Zalozenia } from './typy.ts';

interface Statyka {
  model: Model;
  przypadki: readonly Przypadek[];
  sgn: Obwiednia;
  reakcje: ZakresReakcji[];
}

/** Belka gotowa do liczenia z różnymi założeniami. Wyniki pośrednie zapamiętuje, więc kolejne założenia kosztują ułamek milisekundy. */
export interface Rachunek {
  projekt: Projekt;
  /** Części belki i podpory, od lewej. Do nich odnosi się `MiejsceWyniku.nr`. */
  podzial: Podzial;
  podpory: Podpora[];
  /** Stacje, m. Te same przy każdych założeniach. */
  x: Tablica;
  /** Wartość ze znakiem Strzemienia. NaN = tej wielkości tu nie ma. */
  licz(pytanie: PytanieOWynik, z: Zalozenia): number;
  /** To samo wzdłuż całej belki. `gora` to obwiednia po stronie górnych włókien, gdy wielkość ma dwie strony. */
  krzywa(wielkosc: Exclude<WielkoscWyniku, 'R'>, z: Zalozenia): Krzywa | null;
  /** Potrzebne zbrojenie przy podanym momencie, cm². */
  zbrojenie(M: number, pytanie: PytanieOWynik, z: Zalozenia): number;
  obwiednia(z: Zalozenia): Obwiednia | null;
}

export interface Krzywa {
  dol: Tablica;
  gora: Tablica | null;
}

const [GRUPA_STATYKI, GRUPA_PRZEKROJU] = [
  ['kombinacja', 'bezCiezaru', 'bezWspolczynnikow', 'calaBelka', 'ciezarPrzeslami', 'podpory', 'nadPodpora'], ['otulina', 'gammaC', 'beton', 'fyd', 'prostokat'],
] as const satisfies readonly (readonly (keyof Zalozenia)[])[];

const klucz = (z: Zalozenia, pola: readonly (keyof Zalozenia)[]): string => pola.map((p) => z[p] ?? '').join('|');

/** null = belki nie da się policzyć albo pracuje w dwóch płaszczyznach, a wtedy jedna liczba nie wystarcza do porównania. */
export function przygotujRachunek(projekt: Projekt): Rachunek | null {
  const bazowy = zbudujModel(projekt);
  if (bazowy.przestrzen || !przypadkiPodstawowe(bazowy).ok) return null;
  const wynikPodzialu = podzialZginania(bazowy);
  if (!wynikPodzialu.ok) return null;
  const podzial = wynikPodzialu.wartosc;
  const podpory = projekt.belka.podpory.filter((p) => trzyma(p.wiezy.pion)).sort((a, b) => a.x - b.x);
  const { x } = bazowy;

  const pamiec = <T,>(licz: (z: Zalozenia) => T, pola: readonly (keyof Zalozenia)[]) => {
    const gotowe = new Map<string, T>();
    return (z: Zalozenia): T => {
      const k = klucz(z, pola);
      if (!gotowe.has(k)) gotowe.set(k, licz(z));
      return gotowe.get(k)!;
    };
  };

  const statyka = pamiec((z): Statyka | null => {
    const model = zbudujModel(projektStatyki(projekt, podpory, z));
    const w = przypadkiPodstawowe(model);
    if (!w.ok) return null;
    // Równowaga (EQU) już umie podzielić ciężar na przęsła, więc wystarczy złożyć go tamtą drogą.
    const przypadki = z.ciezarPrzeslami ? przypadkiRownowagi(model, w.wartosc) : w.wartosc;
    const wOsi = obwiedniaSgn(model, przypadki);
    return { model, przypadki, sgn: z.nadPodpora === 'os' ? wOsi : z.nadPodpora === 'lico' ? zLica(model, wOsi) : zmniejszNadPodporami(model, przypadki, wOsi), reakcje: obwiedniaReakcji(model, przypadki, 'sgn') };
  }, GRUPA_STATYKI);

  const przekroj = pamiec((z) => zbudujModel(projektPrzekroju(projekt, z)), GRUPA_PRZEKROJU);

  const uzytkowanie = pamiec((z): Uzytkowanie | null => {
    const model = zbudujModel(projektPrzekroju(projektStatyki(projekt, podpory, z), z));
    const w = przypadkiPodstawowe(model);
    return w.ok ? przygotujUzytkowanie(model, w.wartosc) : null;
  }, [...GRUPA_STATYKI, ...GRUPA_PRZEKROJU]);

  // ---------------------------------------------------------------- odczyt sił

  const wartoscW = (t: Tablica, miejsce: number, zPrawej: boolean): number => {
    const m = Math.min(Math.max(miejsce, 0), x.at(-1)!);
    if (zPrawej) {
      let i = x.length - 1;
      while (i > 0 && x[i]! > m) i--;
      return x[i] === m || i === x.length - 1 ? t[i]! : t[i]! + ((t[i + 1]! - t[i]!) * (m - x[i]!)) / (x[i + 1]! - x[i]!);
    }
    let i = 0;
    while (i < x.length - 1 && x[i]! < m) i++;
    return x[i] === m || i === 0 ? t[i]! : t[i - 1]! + ((t[i]! - t[i - 1]!) * (m - x[i - 1]!)) / (x[i]! - x[i - 1]!);
  };

  /** Co można odczytać przy podporze: po obu stronach osi, a z `obok` tylko w tym jednym miejscu, o ile belka tam jest. Dodatnie w prawo. */
  const przyPodporze = (t: Tablica, p: Podpora, obok = 0): number[] => {
    const L = x.at(-1)!;
    const miejsce = p.x + obok;
    if (obok !== 0) return miejsce >= 0 && miejsce <= L ? [wartoscW(t, miejsce, obok > 0)] : [];
    return [...(p.x > 0 ? [wartoscW(t, p.x, false)] : []), ...(p.x < L ? [wartoscW(t, p.x, true)] : [])];
  };

  const stacjaSzczytu = (sgn: Obwiednia, nr: number): number => {
    const { od, do: doo } = podzial.przesla[nr]!;
    let i = od;
    for (let k = od + 1; k <= doo; k++) if (sgn.Mmax[k]! > sgn.Mmax[i]! * (1 + 1e-9)) i = k;
    return i;
  };

  const moment = (m: MiejsceWyniku, z: Zalozenia): number => {
    const s = statyka(z);
    if (!s) return NaN;
    if (m.rodzaj === 'przeslo') {
      const miejsce = m.x ?? x[stacjaSzczytu(s.sgn, m.nr)]!;
      const M = wartoscW(s.sgn.Mmax, miejsce + (z.obok ?? 0), (z.obok ?? 0) > 0);
      return M > 0 ? M : NaN;
    }
    const p = podpory[m.nr]!;
    const wOsi = Math.min(...przyPodporze(s.sgn.Mmin, p));
    // Moment rozciągający górę mniejszy niż tysięczna część momentu w przęśle to zaokrąglenie albo zwykła podpora na końcu belki.
    if (!(wOsi < -1e-3 * Math.max(1, ...s.sgn.Mmax))) return NaN;
    if (z.obok) return Math.min(...przyPodporze(s.sgn.Mmin, p, z.obok));
    const przyjety = s.sgn.nadPodporami?.podpory.find((q) => q.idPodpory === p.id)?.przyjety;
    // Tabela ma wartość w konkretnym miejscu, a nie tę, na którą wymiaruje się całą podporę.
    return przyjety === undefined || m.x !== undefined ? wOsi : -przyjety;
  };

  const sila = (m: MiejsceWyniku, z: Zalozenia): number => {
    const s = statyka(z);
    if (!s || m.rodzaj !== 'podpora') return NaN;
    const [a, b] = [s.sgn.Vmin, s.sgn.Vmax].map((t) => przyPodporze(t, podpory[m.nr]!, z.obok));
    return [...a!, ...b!].reduce((naj, v) => (Math.abs(v) > Math.abs(naj) ? v : naj), 0);
  };

  // ---------------------------------------------------------------- przekrój

  const strona = (m: MiejsceWyniku): Strona => (m.rodzaj === 'przeslo' ? 'dol' : 'gora');
  /** Przekrój, o który pyta użytkownik: ten z największym momentem w Strzemieniu. Inne założenia go nie przesuwają, żeby porównać to samo miejsce. */
  const stacja = (m: MiejsceWyniku): number => {
    const s = statyka({});
    if (!s) return 0;
    if (m.rodzaj === 'przeslo') return stacjaSzczytu(s.sgn, m.nr);
    const { x: xp } = podpory[m.nr]!;
    return x.reduce((naj, v, i) => (Math.abs(v - xp) < Math.abs(x[naj]! - xp) ? i : naj), 0);
  };
  const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje.find((s) => s.odX <= x[i]! && x[i]! <= s.doX) ?? model.sekcje[0]!;

  const zera = new Float64Array(x.length);
  const zbrojenieW = (M: number, i: number, s: Strona, z: Zalozenia): number => {
    if (!Number.isFinite(M) || M === 0) return NaN;
    const model = przekroj(z);
    // Gęstość stacji zależy od przekroju, więc bierzemy najbliższą w tym modelu.
    const k = model.x.reduce((naj, v, j) => (Math.abs(v - x[i]!) < Math.abs(model.x[naj]! - x[i]!) ? j : naj), 0);
    const obwiednia = (znak: number) => { const t = new Float64Array(model.x.length); t[k] = znak * Math.abs(M); return t; };
    const puste = model.x.length === zera.length ? zera : new Float64Array(model.x.length);
    const sgn: Obwiednia = { Mmin: s === 'gora' ? obwiednia(-1) : puste, Mmax: s === 'dol' ? obwiednia(1) : puste, Vmin: puste, Vmax: puste, Tmin: puste, Tmax: puste };
    const w = wymiarujZginanie(model, { sgn, sprawdzenia: [] }, s);
    if (!w) return NaN;
    if (z.jedenRzad) {
      const d = model.geometria.h - model.projekt.zbrojenie.otulina - najwiekszeStrzemie(projekt) - srednicaStrony(model, s) / 2;
      return zbrojenieBlokiem(model, sekcjaW(model, i), s, Math.abs(M), d) / 100;
    }
    if (!z.innaMetoda) return w.As1 / 100;
    return metodaOgolna(model, sekcjaW(model, i), s, Math.abs(M), w.kroki.find((q) => q.symbol === 'd')!.wynik, w.As1) / 100;
  };

  const nosnoscW = (i: number, s: Strona, z: Zalozenia): number => {
    const model = przekroj(z);
    const pelna = sekcjaW(model, i);
    const sekcja = z.bezSciskanych ? { ...pelna, prety: pelna.prety.filter((p) => polozeniePreta(model, p) === s) } : pelna;
    return z.innaMetoda ? nosnoscBlokiem(model, sekcja, s) : nosnoscZginania(model, sekcja, s).MRd;
  };

  // ---------------------------------------------------------------- użytkowalność

  const ugiecie = (nr: number, z: Zalozenia): { wartosc: number; ksztalt: Tablica } => {
    const czesc = podzial.przesla[nr]!;
    if (z.sprezyste) {
      const s = statyka(z);
      if (!s) return { wartosc: NaN, ksztalt: zera };
      const i = stacjaPorownania(x, czesc);
      const { mnozniki } = najgorszyUkladStanu(s.model, s.przypadki, z.sprezyste, s.przypadki.map((q) => odCieciwy(x, q.ugiecie, czesc, i)));
      // Belka bez rys ma jedną sztywność, więc inny przekrój albo beton tylko powiększa ten sam kształt.
      const EI = ({ beton, geometria }: Model) => beton.Ecm * geometria.I;
      const w = zlozStan(s.przypadki, mnozniki).ugiecie.map((v) => (v * EI(bazowy)) / EI(przekroj(z)));
      let naj = 0;
      for (let k = czesc.od; k <= czesc.do; k++) naj = Math.max(naj, Math.abs(odCieciwy(x, w, czesc, k)));
      return { wartosc: naj, ksztalt: w };
    }
    const u = uzytkowanie(z);
    if (!u) return { wartosc: NaN, ksztalt: zera };
    const uklady = u.ukladyUgiecia();
    let naj: { wartosc: number; ksztalt: Tablica } = { wartosc: -1, ksztalt: zera };
    for (const q of uklady) {
      const w = ugieciaPrzesel(u.model, q.pola.ugiecie, projekt.belka.strzalkaOdwrotna).przesla[nr];
      if (w && Math.abs(w.w) > naj.wartosc) naj = { wartosc: Math.abs(w.w), ksztalt: naSiatke(q.pola.ugiecie, u.model.x, x) };
    }
    return naj.wartosc < 0 || czesc.dlugosc <= 0 ? { wartosc: NaN, ksztalt: zera } : naj;
  };

  const rysa = (m: MiejsceWyniku, z: Zalozenia): number => {
    const u = uzytkowanie(z);
    const pole = u?.skrajne.quasiStala[m.rodzaj === 'przeslo' ? 0 : 1];
    if (!u || !pole) return NaN;
    const [od, doo] = m.rodzaj === 'przeslo'
      ? [x[podzial.przesla[m.nr]!.od]!, x[podzial.przesla[m.nr]!.do]!] : [podpory[m.nr]!.x - 0.05, podpory[m.nr]!.x + 0.05];
    let naj = 0;
    u.model.x.forEach((v, i) => { if (v >= od && v <= doo) naj = Math.max(naj, pole.rysa[i]!); });
    return naj > 0 ? naj : NaN;
  };

  return {
    projekt, podzial, podpory, x,
    zbrojenie: (M, { miejsce }, z) => zbrojenieW(M, stacja(miejsce), strona(miejsce), z),
    obwiednia: (z) => statyka(z)?.sgn ?? null,
    licz({ wielkosc, miejsce }, z) {
      switch (wielkosc) {
        case 'M': return moment(miejsce, z);
        case 'V': return sila(miejsce, z);
        case 'R': return miejsce.rodzaj === 'podpora' ? (statyka(z)?.reakcje.find((r) => r.idPodpory === podpory[miejsce.nr]!.id)?.Rmax ?? NaN) : NaN;
        case 'As': return zbrojenieW(moment(miejsce, z), stacja(miejsce), strona(miejsce), z);
        case 'MRd': return miejsce.rodzaj === 'podpora' && Number.isNaN(moment(miejsce, {})) ? NaN : nosnoscW(stacja(miejsce), strona(miejsce), z);
        case 'ugiecie': return miejsce.rodzaj === 'przeslo' ? ugiecie(miejsce.nr, z).wartosc : NaN;
        case 'rysa': return rysa(miejsce, z);
        default: return wielkosc satisfies never;
      }
    },
    krzywa(wielkosc, z) {
      const s = statyka(z);
      if (!s) return null;
      switch (wielkosc) {
        case 'M': return { dol: s.sgn.Mmax, gora: s.sgn.Mmin };
        case 'V': return { dol: s.sgn.Vmax, gora: s.sgn.Vmin };
        case 'As': {
          const wzdluz = (t: Tablica, st: Strona): Tablica => coKilka(x, (i) => {
            const M = st === 'dol' ? t[i]! : -t[i]!;
            return M > 1e-3 ? zbrojenieW(M, i, st, z) : 0;
          });
          return { dol: wzdluz(s.sgn.Mmax, 'dol'), gora: wzdluz(s.sgn.Mmin, 'gora').map((v) => -v) };
        }
        case 'MRd': {
          const wzdluz = (st: Strona) => { const g = new Map<number, number>(); return x.map((_, i) => { const nr = bazowy.sekcjaStacji[i]!; if (!g.has(nr)) g.set(nr, nosnoscW(i, st, z)); return g.get(nr)!; }); };
          return { dol: wzdluz('dol'), gora: wzdluz('gora').map((v) => -v) };
        }
        case 'ugiecie': {
          const nr = podzial.przesla.reduce((naj, _, i) => (ugiecie(i, z).wartosc > ugiecie(naj, z).wartosc ? i : naj), 0);
          return { dol: ugiecie(nr, z).ksztalt, gora: null };
        }
        case 'rysa': {
          const u = uzytkowanie(z);
          if (!u) return null;
          const [a, b] = u.skrajne.quasiStala;
          return { dol: naSiatke(a!.rysa, u.model.x, x), gora: b ? naSiatke(b.rysa, u.model.x, x).map((v) => -v) : null };
        }
        default: return wielkosc satisfies never;
      }
    },
  };
}

// ---------------------------------------------------------------- cudzy projekt

function projektStatyki(projekt: Projekt, podpory: readonly Podpora[], z: Zalozenia): Projekt {
  const { parametry: p } = projekt;
  const parametry = {
    ...p,
    ...(z.kombinacja === '6.10b' ? { kombinacja: '6.10' as const, gammaGsup: p.ksi * p.gammaGsup } : z.kombinacja ? { kombinacja: z.kombinacja } : {}),
    ...(z.bezWspolczynnikow && { kombinacja: '6.10' as const, gammaGsup: 1, gammaGinf: 1, gammaQ: 1 }),
    ...(z.calaBelka && { szachownica: false }),
  };
  const [pierwsza, ostatnia] = [podpory[0]?.id, podpory.at(-1)?.id];
  const zmien = (podpora: Podpora): Podpora => {
    const q = z.nadPodpora === 'szczyt' ? { ...podpora, zespolona: false } : podpora;
    if (z.podpory === undefined) return q;
    if (z.podpory === 'sztywne') {
      const sztywna = (w: Podpora['wiezy']['pion']) => (typeof w === 'object' ? 'zablokowany' : w);
      return { ...q, wiezy: { ...q.wiezy, pion: sztywna(q.wiezy.pion), obrot: typeof q.wiezy.obrot === 'object' ? 'wolny' : q.wiezy.obrot } };
    }
    return q.id === pierwsza || q.id === ostatnia || sztywnosc(q.wiezy.pion) !== Infinity ? q : { ...q, wiezy: { ...q.wiezy, pion: { sztywnosc: z.podpory } } };
  };
  return { ...projekt, parametry, ciezarWlasny: projekt.ciezarWlasny && !z.bezCiezaru, belka: { ...projekt.belka, podpory: projekt.belka.podpory.map(zmien) } };
}

function projektPrzekroju(projekt: Projekt, z: Zalozenia): Projekt {
  const { przekroj: q, materialy, zbrojenie } = projekt;
  const nowy = z.prostokat && 'bw' in q ? { ksztalt: 'prostokat' as const, b: q.bw, h: q.h } : q;
  return {
    ...projekt, przekroj: nowy,
    // Belka waży tyle samo. Zmienia się tylko przekrój, który ktoś wziął do obliczeń.
    materialy: {
      ...materialy, ...(z.beton && { beton: z.beton }), ...(nowy !== q && { ciezar: (materialy.ciezar * geometriaPrzekroju(q).A) / geometriaPrzekroju(nowy).A }),
    },
    zbrojenie: z.otulina === undefined ? zbrojenie : { ...zbrojenie, otulina: Math.max(1, z.otulina) },
    parametry: {
      ...projekt.parametry, ...(z.gammaC && { gammaC: z.gammaC }),
      ...(z.fyd && { gammaS: zbudujModel(projekt).stal.fyk / z.fyd }),
    },
  };
}

/** Otulina, przy której pręty pierwszej warstwy leżą w odległości `a1` od krawędzi. */
export const otulinaZ = (projekt: Projekt, a1: number, srednica: number): number => a1 - najwiekszeStrzemie(projekt) - srednica / 2;

export const GAMMA_C = [PARAMETRY_PL.gammaC, 1.5] as const;

// ---------------------------------------------------------------- pomoce

/**
 * Moment odczytany w licu z wykresu, tak jak robi się to na kartce. Bez dolnej granicy z 5.3.2.2(3), czyli 65% pełnego utwierdzenia, której
 * silnik pilnuje w belce zespolonej z podporą.
 */
function zLica({ x, strefyPodpor }: Model, wOsi: Obwiednia): Obwiednia {
  const Mmin = wOsi.Mmin.slice();
  const podpory = strefyPodpor.map((s) => {
    const wStrefie = [...x.keys()].filter((i) => x[i]! >= s.od - 1e-9 && x[i]! <= s.do + 1e-9);
    const lico = Math.max(0, -wOsi.Mmin[wStrefie[0]!]!, -wOsi.Mmin[wStrefie.at(-1)!]!);
    const szczyt = Math.max(0, ...wStrefie.map((i) => -wOsi.Mmin[i]!));
    for (const i of wStrefie) Mmin[i] = Math.max(Mmin[i]!, -lico);
    return { idPodpory: s.id, x: s.x, od: s.od, do: s.do, zasada: 'lico' as const, wOsi: szczyt, przyjety: lico, reakcja: null, najmniej: null };
  });
  return { ...wOsi, Mmin, nadPodporami: { MminWOsi: wOsi.Mmin, podpory } };
}

/** Pole prętów, przy którym metoda ogólna daje dokładnie moment `M`. Pręty leżą na głębokości `d`, a ściskanych nie ma, jak w wymiarowaniu. */
function metodaOgolna(model: Model, sekcja: Sekcja, strona: Strona, M: number, d: number, start: number): number {
  const wzor = sekcja.prety.find((p) => polozeniePreta(model, p) === strona);
  if (!wzor) return NaN;
  const y = strona === 'dol' ? model.geometria.h - d : d;
  const nosnosc = (As: number) => nosnoscZginania(model, { ...sekcja, prety: [{ ...wzor, y, As }] }, strona).MRd;
  let a = { As: start * 0.9, brak: nosnosc(start * 0.9) - M };
  let b = { As: start * 1.1, brak: nosnosc(start * 1.1) - M };
  for (let i = 0; i < 12 && Math.abs(b.brak) > 1e-7 * M && b.brak !== a.brak; i++) {
    const As = b.As - (b.brak * (b.As - a.As)) / (b.brak - a.brak);
    [a, b] = [b, { As, brak: nosnosc(As) - M }];
  }
  return Math.abs(b.brak) < 1e-4 * M && b.As > 0 ? b.As : NaN;
}

const naSiatke = (t: Tablica, z: Tablica, na: Tablica): Tablica => {
  if (z.length === na.length && z.every((v, i) => v === na[i])) return t;
  let i = 0;
  return na.map((v) => {
    while (i < z.length - 2 && z[i + 1]! < v) i++;
    const [a, b] = [z[i]!, z[i + 1]!];
    return b > a ? t[i]! + ((t[i + 1]! - t[i]!) * (Math.min(v, b) - a)) / (b - a) : t[i]!;
  });
};

/** Wymiarowanie jest dużo wolniejsze od odczytu momentu, a krzywa jest gładka, więc liczymy co trzecią stację i oba brzegi każdego skoku. */
function coKilka(x: Tablica, f: (i: number) => number): Tablica {
  const wynik = new Float64Array(x.length);
  let poprzednia = 0;
  wynik[0] = f(0);
  for (let i = 1; i < x.length; i++) {
    if (i % 3 !== 0 && i !== x.length - 1 && x[i] !== x[i - 1] && x[i] !== x[i + 1]) continue;
    wynik[i] = f(i);
    for (let k = poprzednia + 1; k < i; k++) wynik[k] = wynik[poprzednia]! + ((wynik[i]! - wynik[poprzednia]!) * (x[k]! - x[poprzednia]!)) / (x[i]! - x[poprzednia]!);
    poprzednia = i;
  }
  return wynik;
}
