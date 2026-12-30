/**
 * Tabela sił skopiowana z dowolnego programu: x, M, V i N. Rozpoznaje tabulator, średnik i kilka odstępów, przecinek i kropkę oraz jednostki
 * w nagłówku. Czego nie rozumie, oddaje z numerem wiersza i powodem.
 */
import { naLiczbe, uprosc, type Niezrozumiany, type WierszSil } from './typy.ts';

type Kolumna = 'x' | 'N' | 'V' | 'M' | 'T' | 'Vbok' | 'Mbok' | 'pret' | 'przypadek' | 'wezel' | null;

export interface TabelaSil {
  /** Siły w kN i kNm, x w m od początku pręta. Znaki momentu i siły poprzecznej są jeszcze cudze, bo z samej tabeli nie da się ich poznać. */
  wiersze: WierszSil[];
  /** Co stoi w kolejnych kolumnach. */
  kolumny: Kolumna[];
  /** Tabela nie miała nagłówka, więc kolumny przyjęto po kolei: x, M, V, N. */
  bezNaglowka: boolean;
  /** Połowa ostatniej cyfry zapisanego momentu, kNm. */
  dokladnosc: number;
  niezrozumiane: Niezrozumiany[];
}

const NAZWY: readonly (readonly [RegExp, Kolumna])[] = [
  [/^(?:X|XM|POLOZENIE|ODLEGLOSC|WSPOLRZEDNA.*|PUNKT|POZYCJA|MIEJSCE|DISTANCE|LOCATION|POSITION|STATION|POINT|ABSZISSE|STELLE)$/, 'x'],
  [/^(?:PRET|PRETY|ELEMENT|BAR|MEMBER|BEAM|STAB|BARRE|NAZWA|NRPRETA|MEMBERNO|PRZESLO)$/, 'pret'],
  [/^(?:PRZYPADEK|KOMBINACJA|OBCIAZENIE|CASE|LC|LOADCASE|LOADING|COMBINATION|CO|CAS|LF|SCHEMAT|GRUPA)$/, 'przypadek'],
  [/^(?:WEZEL|NODE|NODENO|KNOTEN|NOEUD)$/, 'wezel'],
  [/^(?:MY|M|MED|MYED|M2|MOMENT|MOMENTZGINAJACY|MOMENTGNACY|MOMENTMY|BENDINGMOMENT|MGN|MZG)$/, 'M'],
  [/^(?:MZ|M3|MBOK)$/, 'Mbok'],
  [/^(?:VZ|V|Q|QZ|VED|VZED|FZ|SILAPOPRZECZNA|SILATNACA|TNACA|SHEAR|SHEARFORCE|TZ|V2)$/, 'V'],
  [/^(?:VY|FY|TY|V3|QY)$/, 'Vbok'],
  [/^(?:N|FX|NED|P|SILAPODLUZNA|SILAOSIOWA|SILANORMALNA|NORMALNA|NORMALFORCE|AXIAL|AXIALFORCE|NX)$/, 'N'],
  [/^(?:MX|MT|TED|MOMENTSKRECAJACY|TORSION|MXT)$/, 'T'],
];
const JEDNOSTKI: Record<string, number> = {
  M: 1, CM: 0.01, MM: 0.001, KN: 1, N: 1e-3, MN: 1e3, DAN: 1e-2, KNM: 1, NM: 1e-3, MNM: 1e3, KNCM: 0.01, NMM: 1e-6, DANM: 1e-2,
};

const rozdziel = (linia: string): string[] => {
  const pola = linia.includes('\t') ? linia.split('\t') : linia.includes(';') ? linia.split(';') : linia.includes('|') ? linia.split('|').filter((s, i, t) => s.trim() !== '' || (i > 0 && i < t.length - 1)) : linia.trim().split(/\s{2,}|\s(?=[-+\u2212]?\d)|(?<=\d)\s/);
  return pola.map((s) => s.trim());
};

/** „MY (kNm)”, „M_y [kNm]” i „Moment zginający, kNm” na nazwę bez ozdób i mnożnik jednostki. */
function naglowek(tekst: string): { kolumna: Kolumna; razy: number | null } {
  const jednostka = /[[(,]\s*([A-Za-z·*.²]+)\s*[\])]?\s*$/.exec(tekst)?.[1];
  const razy = jednostka ? JEDNOSTKI[uprosc(jednostka).replace(/[^A-Z]/g, '')] ?? null : null;
  const nazwa = uprosc(razy === null ? tekst : tekst.slice(0, tekst.search(/[[(,]\s*[A-Za-z·*.²]+\s*[\])]?\s*$/))).replace(/[^A-Z0-9]/g, '');
  return { kolumna: NAZWY.find(([w]) => w.test(nazwa))?.[1] ?? null, razy };
}

/** null = w tekście nie ma żadnej tabeli z liczbami. */
export function czytajTabele(tekst: string): TabelaSil | null {
  const linie = tekst.split(/\r\n|\r|\n/).map((t, i) => ({ t: t.replace(/\u00a0/g, ' '), linia: i + 1 })).filter(({ t }) => t.trim() !== '');
  const niezrozumiane: Niezrozumiany[] = [];
  const nieRozumiem = ({ t, linia }: { t: string; linia: number }, powod: string) => niezrozumiane.push({ linia, tekst: t.trim().slice(0, 200), powod });

  // Robot łączy pręt, punkt i przypadek w jednej kolumnie: „Pręt/Punkt (m)/Przypadek” i „1/ 0,50/ 2 (K)”.
  const rozbij = (pola: string[]): string[] => (pola[0]?.includes('/') ? [...pola[0].split('/').map((s) => s.trim()), ...pola.slice(1)] : pola);
  let kolumny: Kolumna[] = [];
  let razy: (number | null)[] = [];
  let pierwszy = 0;
  for (; pierwszy < linie.length; pierwszy++) {
    const pola = rozbij(rozdziel(linie[pierwszy]!.t));
    if (pola.filter((s) => Number.isFinite(naLiczbe(s))).length >= Math.min(2, pola.length)) break;
    const jednostki = pola.map((s) => JEDNOSTKI[uprosc(s).replace(/[^A-Z]/g, '')] ?? null);
    // Drugi wiersz nagłówka ma same jednostki. Litera „N” jest wtedy niutonem, a nie siłą podłużną.
    if (kolumny.length > 0 && pola.every((s, i) => s === '' || jednostki[i] !== null)) { razy = razy.map((r, i) => r ?? jednostki[i] ?? null); continue; }
    const h = pola.map(naglowek);
    if (h.some((k) => k.kolumna !== null)) [kolumny, razy] = [h.map((k) => k.kolumna), h.map((k) => k.razy)];
  }
  if (pierwszy >= linie.length) return null;
  const bezNaglowka = !kolumny.some((k) => k === 'M' || k === 'V' || k === 'N');
  if (bezNaglowka) {
    const ile = rozbij(rozdziel(linie[pierwszy]!.t)).length;
    kolumny = (['x', 'M', 'V', 'N'] as const).slice(0, ile);
    razy = [];
  }

  const wiersze: WierszSil[] = [];
  let dokladnosc = Infinity;
  let pret = '';
  let przypadek = '';
  for (const linia of linie.slice(pierwszy)) {
    const pola = rozbij(rozdziel(linia.t));
    const w: WierszSil = { pret, przypadek, x: NaN };
    let powod = '';
    kolumny.forEach((k, i) => {
      const s = pola[i] ?? '';
      if (k === null || s === '' || powod) return;
      if (k === 'pret') { w.pret = pret = s; return; }
      if (k === 'przypadek') { w.przypadek = przypadek = s; return; }
      if (k === 'wezel') return;
      const v = naLiczbe(s);
      if (!Number.isFinite(v)) { powod = `„${s}” to nie jest liczba.`; return; }
      w[k] = v * (razy[i] ?? 1);
      if (k === 'M') dokladnosc = Math.min(dokladnosc, 0.5 * 10 ** -(/[.,](\d+)$/.exec(s)?.[1]?.length ?? 0) * (razy[i] ?? 1));
    });
    if (!powod && !Number.isFinite(w.x)) powod = kolumny.includes('wezel') ? 'Tu jest numer węzła, a nie położenie. Skopiuj tabelę z punktami wzdłuż pręta.' : 'Nie ma położenia x.';
    if (!powod && w.M === undefined && w.V === undefined && w.N === undefined) powod = 'Nie ma tu żadnej siły.';
    if (powod) nieRozumiem(linia, powod);
    else wiersze.push(w);
  }
  if (wiersze.length === 0 && niezrozumiane.length === 0) return null;
  return { wiersze, kolumny, bezNaglowka, dokladnosc: Number.isFinite(dokladnosc) ? dokladnosc : 0.05, niezrozumiane };
}

/** Siły wzdłuż całej belki: najmniejsza i największa wartość w każdym miejscu po wszystkich przypadkach z tabeli. */
export interface CudzeSily {
  x: number[];
  Mmin: number[];
  Mmax: number[];
  V: number[];
  N: number[];
}

/**
 * Składa pręty jeden za drugim. Większość programów liczy x od początku każdego pręta, a nie od początku belki.
 * @param odwrocM cudzy program daje minus momentowi, który rozciąga dół
 */
export function ulozNaBelce(tabela: TabelaSil, odwrocM: boolean, przypadek: string | null): CudzeSily & { dlugosc: number } {
  const wybrane = przypadek === null ? tabela.wiersze : tabela.wiersze.filter((w) => w.przypadek === przypadek);
  const prety = [...new Set(wybrane.map((w) => w.pret))];
  const koniec = new Map(prety.map((p) => [p, Math.max(...wybrane.filter((w) => w.pret === p).map((w) => w.x))]));
  // Gdy każdy pręt zaczyna się od zera, x jest od początku pręta. Gdy nie, tabela ma już położenia na całej belce.
  const odZera = prety.length > 1 && prety.every((p) => Math.min(...wybrane.filter((w) => w.pret === p).map((w) => w.x)) < 1e-6);
  const poczatek = new Map<string, number>();
  let suma = 0;
  for (const p of prety) { poczatek.set(p, odZera ? suma : 0); suma += koniec.get(p)!; }

  const miejsca = new Map<string, { x: number; M: number[]; V: number[]; N: number[] }>();
  for (const w of wybrane) {
    const x = Math.round((w.x + poczatek.get(w.pret)!) * 1e6) / 1e6;
    // Na styku prętów są dwa różne miejsca o tym samym x: koniec jednego i początek drugiego.
    const k = `${odZera ? prety.indexOf(w.pret) : 0}/${x}`;
    const m = miejsca.get(k) ?? { x, M: [], V: [], N: [] };
    if (w.M !== undefined) m.M.push(odwrocM ? -w.M : w.M);
    if (w.V !== undefined) m.V.push(w.V);
    if (w.N !== undefined) m.N.push(w.N);
    miejsca.set(k, m);
  }
  const lista = [...miejsca.values()].sort((a, b) => a.x - b.x);
  const skrajna = (t: readonly number[]) => t.reduce((naj, v) => (Math.abs(v) > Math.abs(naj) ? v : naj), 0);
  return {
    x: lista.map((m) => m.x), Mmin: lista.map((m) => (m.M.length > 0 ? Math.min(...m.M) : NaN)), Mmax: lista.map((m) => (m.M.length > 0 ? Math.max(...m.M) : NaN)),
    V: lista.map((m) => (m.V.length > 0 ? skrajna(m.V) : NaN)), N: lista.map((m) => (m.N.length > 0 ? skrajna(m.N) : 0)),
    dlugosc: lista.at(-1)?.x ?? 0,
  };
}
