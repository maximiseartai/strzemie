/** Czego szukać, żeby zastąpić bieżącą belkę: rozpiętość i obciążenia, a jednym zdaniem to, czego przegląd w niej nie zna. */
import {
  nowyProjekt, obrotBelki, stalGatunku, TABELA_ODDZIALYWAN, type IdOddzialywania, type Obciazenie, type Projekt, type WynikAnalizy,
} from '@strzemie/silnik';
import { zJednostka } from '../format.ts';

/** Rozpiętości, m. Dłuższej belki z prostych prętów i bez prętów na bokach prawie nigdy się nie da znaleźć. */
export const ROZPIETOSC = { od: 2, do: 15 } as const;

export interface ZBelki {
  /** m */
  L: number;
  /** kN/m, bez ciężaru własnego. Siły i obciążenia na części belki zamienione na równomierne. */
  g: number;
  q: number;
  kategoria: IdOddzialywania;
  /** Najsłabszy beton, na który pozwala środowisko, f_ck w MPa. */
  najslabszyBeton: number;
  /** mm */
  otulina: number;
  /** Szerokość węższej podpory, mm. */
  podpora: number;
  /** Czy znaleziona belka może zachować podpory i obciążenia bieżącej. */
  zostaje: boolean;
  /** Nazwy obciążeń zamienionych na równomierne, osobno te, które weszły do stałych i do zmiennych. */
  zamienione: { g: string[]; q: string[] };
  /** Zdanie o tym, czego przegląd nie obejmuje. null = obejmuje wszystko poza `zamienione`. */
  pomija: string | null;
}

export function zBelki(projekt: Projekt, wynik: WynikAnalizy): ZBelki {
  const { belka, obciazenia, zbrojenie } = projekt;
  const { od, do: dokad, pasuje, wspornik } = przeslo(projekt);
  const L = Math.min(Math.max(dokad - od, ROZPIETOSC.od), ROZPIETOSC.do);
  const znane = obciazenia.filter(zna);
  const stale = znane.filter((o) => o.dzialanie === 'G');
  const zmienne = znane.filter((o) => o.dzialanie !== 'G');
  const inna = !pasuje || L !== dokad - od;
  const pominiete = [...czegoNieZna(projekt), ...obciazenia.filter((o) => !zna(o)).map(cudzyslow)];
  const nieRowne = (t: readonly Obciazenie[]): string[] => t.filter((o) => !naCalosci(o, od, dokad)).map(cudzyslow);
  const warunek = (id: string) => (wynik.ok ? wynik.analiza.sprawdzenia.find((s) => s.id === id) : undefined);
  const potrzebnaOtulina = warunek('otulina')?.granica ?? 0;

  return {
    L, g: rownomierne(stale, od, dokad), q: rownomierne(zmienne, od, dokad),
    kategoria: zmienne.reduce<IdOddzialywania>((a, o) => (psi2(o.dzialanie) > psi2(a) ? o.dzialanie : a), zmienne[0]?.dzialanie ?? 'A'),
    najslabszyBeton: warunek('klasaBetonu')?.granica ?? 0,
    // Większa niż dotąd tylko wtedy, gdy obecna jest za mała, bo inaczej silnik odrzuciłby każdą belkę.
    otulina: zbrojenie.otulina >= potrzebnaOtulina ? zbrojenie.otulina : Math.ceil(potrzebnaOtulina / 5) * 5,
    podpora: Math.min(...belka.podpory.map((p) => p.szerokosc)),
    zostaje: !inna && obciazenia.every((o) => zna(o) && !skreca(o) && !wisi(o)),
    zamienione: { g: nieRowne(stale), q: nieRowne(zmienne) },
    pomija: zdanie(inna ? `${zJednostka(L, 'polozenie')}${wspornik ? ' zamiast wspornika' : ''}` : null, pominiete),
  };
}

const psi2 = (id: IdOddzialywania): number => TABELA_ODDZIALYWAN[id].psi?.psi2 ?? 0;

const cudzyslow = ({ nazwa, dzialanie }: Obciazenie): string => `„${nazwa || TABELA_ODDZIALYWAN[dzialanie].nazwa}”`;

// ---------------------------------------------------------------- przęsło

/** Przęsło, dla którego szukamy. `pasuje`, gdy belka ma dokładnie dwie zwykłe podpory na końcach. `wspornik`, gdy nie ma żadnego przęsła. */
function przeslo({ belka: { dlugosc, podpory, przeguby = [] } }: Projekt): { od: number; do: number; pasuje: boolean; wspornik: boolean } {
  const x = podpory.map((p) => p.x).sort((a, b) => a - b);

  const pasuje = x.length === 2 && x[0]! < 1e-6 && x[1]! > dlugosc - 1e-6 && przeguby.length === 0
    && podpory.every((p) => p.wiezy.pion === 'zablokowany' && p.wiezy.obrot === 'wolny');

  const najdluzsze = x.slice(1).map((k, i) => ({ od: x[i]!, do: k })).reduce((a, b) => (b.do - b.od > a.do - a.od ? b : a), { od: 0, do: 0 });
  const wspornik = !(najdluzsze.do > najdluzsze.od);

  return { ...(wspornik ? { od: 0, do: dlugosc } : najdluzsze), pasuje, wspornik };
}

// ---------------------------------------------------------------- obciążenia

/** Obciążenie, które działa prosto w dół. Tylko takie da się zamienić na równomierne. */
function zna(o: Obciazenie): boolean {
  if (TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'wyjatkowe' || (o.rodzaj !== 'sila' && o.rodzaj !== 'liniowe')) return false;
  const wDol = o.rodzaj === 'sila' ? o.P >= 0 : o.q1 >= 0 && o.q2 >= 0;

  return wDol && !o.kat && !o.pochylenie;
}

/** Pionową część takich obciążeń liczymy, a skręcania i podwieszenia przegląd nie zna. */
const skreca = (o: Obciazenie): boolean => o.rodzaj === 'skrecajacy' || o.rodzaj === 'skrecajace_liniowe' || ('mimosrod' in o && o.mimosrod !== 0);

const wisi = (o: Obciazenie): boolean => 'poziom' in o && o.poziom === 'dolna_polka';

const naCalosci = (o: Obciazenie, od: number, dokad: number): boolean => o.rodzaj === 'liniowe' && o.q1 === o.q2 && o.x1 <= od + 1e-6 && o.x2 >= dokad - 1e-6;

const KAWALKI = 100;

/** Obciążenie równomierne, które daje na belce podpartej na końcach co najmniej taki sam moment i taką samą siłę nad podporą, kN/m. */
function rownomierne(obciazenia: readonly Obciazenie[], od: number, dokad: number): number {
  const l = dokad - od;
  const rowne = obciazenia.filter((o) => naCalosci(o, od, dokad)).reduce((s, o) => s + (o.rodzaj === 'liniowe' ? o.q1 : 0), 0);

  // Reszta jako siły: obciążenie na części belki dzielimy na krótkie kawałki.
  const sily = obciazenia.filter((o) => !naCalosci(o, od, dokad)).flatMap((o) => {
    if (o.rodzaj === 'sila') return [{ a: o.x - od, P: o.P }];

    if (o.rodzaj !== 'liniowe') return [];
    const dx = (o.x2 - o.x1) / KAWALKI;

    return Array.from({ length: KAWALKI }, (_, i) => ({ a: o.x1 + (i + 0.5) * dx - od, P: dx * (o.q1 + ((o.q2 - o.q1) * (i + 0.5)) / KAWALKI) }));
  }).filter(({ a }) => a > 0 && a < l);

  if (sily.length === 0) return rowne;
  const moment = (x: number): number => (rowne * x * (l - x)) / 2 + sily.reduce((s, { a, P }) => s + (P * Math.min(x, a) * (l - Math.max(x, a))) / l, 0);
  const miejsca = [...sily.map((s) => s.a), ...Array.from({ length: KAWALKI }, (_, i) => (i * l) / KAWALKI)];
  const reakcja = Math.max(...[(a: number) => l - a, (a: number) => a].map((ramie) => (rowne * l) / 2 + sily.reduce((s, { a, P }) => s + (P * ramie(a)) / l, 0)));
  const q = Math.max((8 * Math.max(...miejsca.map(moment))) / (l * l), (2 * reakcja) / l);

  return Math.ceil(q * 10 - 1e-6) / 10;
}

// ---------------------------------------------------------------- czego nie zna

const WZOR = nowyProjekt();

const KSZTALT: Record<Exclude<Projekt['przekroj']['ksztalt'], 'prostokat'>, string> = {
  teowy: 'przekrój teowy', dwuteowy: 'przekrój dwuteowy', skrzynkowy: 'przekrój skrzynkowy', katowy: 'przekrój kątowy', trapezowy: 'przekrój trapezowy',
};

const WSPOLCZYNNIKI = ['gammaC', 'gammaS', 'alfaCC', 'alfaCT', 'cotThetaMin', 'cotThetaMax', 'cotTheta', 'kombinacja', 'gammaGsup', 'gammaQ', 'ksi'] as const;

function czegoNieZna(p: Projekt): string[] {
  const { przekroj: { ksztalt }, materialy: m, parametry } = p;

  return [
    ksztalt === 'prostokat' ? '' : KSZTALT[ksztalt],
    obrotBelki(p) === 0 ? '' : 'obrót belki',
    [m.stalPodluzna, m.stalStrzemion].every((g) => stalGatunku(g).fyk === 500) ? '' : 'stal inną niż B500',
    m.betonZBadan || (m.cement ?? 'N') !== 'N' || (m.rodzajKruszywa ?? 'kwarcyt') !== 'kwarcyt' || m.kruszywo !== WZOR.materialy.kruszywo ? 'nietypowy beton' : '',
    WSPOLCZYNNIKI.every((k) => parametry[k] === WZOR.parametry[k]) ? '' : 'zmienione współczynniki',
    p.pozar ? 'pożar' : '',
    p.obciazenia.some((o) => zna(o) && skreca(o)) ? 'skręcanie' : '',
    p.obciazenia.some((o) => zna(o) && wisi(o)) ? 'podwieszenie obciążenia' : '',
  ].filter(Boolean);
}

/** @param dlaCzego rozpiętość słowami, gdy szukamy innej belki niż bieżąca */
function zdanie(dlaCzego: string | null, pominiete: readonly string[]): string | null {
  const co = [dlaCzego === null ? '' : `szuka jej na ${dlaCzego}`, pominiete.length > 0 ? `pomija ${wymien(pominiete)}` : ''].filter(Boolean);

  return co.length === 0 ? null : `Przegląd zna tylko prostokątną belkę na dwóch podporach, więc ${co.join(' i ')}.`;
}

/** Na przykład „pożar, skręcanie i moment”. */
export const wymien = (t: readonly string[]): string => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} i ${t.at(-1)!}`);
