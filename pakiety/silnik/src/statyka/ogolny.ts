/**
 * Układ ogólny: belka z przegubami, łyżwami i sprężynami. Każdy odcinek między węzłami jest belką swobodnie podpartą, a niewiadome to
 * momenty i ugięcia obu jego końców. W węźle zawsze są cztery równania: albo ciągłość ugięcia i obrotu, albo zerowa siła, którą
 * połączenie puszcza, i do tego równowaga sił i momentów z podporą.
 *
 * Belka bez tych rzeczy ma prostszą drogę w `zgodnosc.ts`. Test sprawdza, że obie dają to samo.
 */
import type { Tablica } from '../wyniki.ts';
import { calkujOdcinek, podatnoscKoncow, przesunSztywno, type Os } from './calkowanie.ts';
import { jadro } from './niezmiennosc.ts';
import type { Podzial, Wezel } from './uklad.ts';
import type { Krzywizny } from './zgodnosc.ts';

export interface UkladOgolny {
  podzial: Podzial;
  os: Os;
  /** Obroty końców od jednostkowych momentów, po cztery na odcinek, jak w `podatnoscKoncow`. */
  F: Float64Array;
  rozklad: Rozklad;
  /** Mnożnik, który z niewiadomej robi ugięcie w metrach. Bez niego momenty i ugięcia różniłyby się o pięć rzędów wielkości. */
  skala: number;
  bufor: { koniec: Float64Array; w: Tablica };
}

/** Rozkład LU z wyborem wiersza. Macierz leży wierszami. */
interface Rozklad {
  n: number;
  lu: Float64Array;
  kolejnosc: Int32Array;
  /** Przez tyle dzielimy każdy wiersz, żeby wybór największego wyrazu miał sens. */
  waga: Float64Array;
}

/** Niewiadome odcinka `k`: momenty na lewym i prawym końcu, a potem ugięcia tam. */
const MA = (k: number): number => 4 * k;
const MB = (k: number): number => 4 * k + 1;
const WA = (k: number): number => 4 * k + 2;
const WB = (k: number): number => 4 * k + 3;

type Wyraz = readonly [niewiadoma: number, wspolczynnik: number];

interface Rownanie {
  lewa: Wyraz[];
  /** Skąd bierze się prawa strona. */
  rodzaj: 'ugiecie' | 'ciaglosc' | 'obrot' | 'obrotPodpory' | 'sila' | 'silaLewa' | 'silaPrawa' | 'moment' | 'momentLewy' | 'momentPrawy';
}

/** Równania jednego węzła: `l` to odcinek po jego lewej, `p` po prawej, null = koniec belki. */
function rownaniaWezla(w: Wezel, l: number | null, p: number | null, { F, podzial: { odcinki }, skala: s }: Pick<UkladOgolny, 'F' | 'podzial' | 'skala'>): Rownanie[] {
  const wynik: Rownanie[] = [];
  const L = (k: number) => odcinki[k]!.dlugosc;
  /** Siła poprzeczna od momentów na końcach. */
  const V = (k: number, znak: number): Wyraz[] => [[MB(k), znak / L(k)], [MA(k), -znak / L(k)]];
  const obrotL = (k: number, znak: number): Wyraz[] => [[WB(k), (znak * s) / L(k)], [WA(k), (-znak * s) / L(k)], [MA(k), -znak * F[4 * k + 2]!], [MB(k), -znak * F[4 * k + 3]!]];
  const obrotP = (k: number, znak: number): Wyraz[] => [[WB(k), (znak * s) / L(k)], [WA(k), (-znak * s) / L(k)], [MA(k), znak * F[4 * k]!], [MB(k), znak * F[4 * k + 1]!]];
  const strona = (znakL: number, znakP: number, zL: (k: number, z: number) => Wyraz[], zP: (k: number, z: number) => Wyraz[]): Wyraz[] =>
    [...(l === null ? [] : zL(l, znakL)), ...(p === null ? [] : zP(p, znakP))];
  const ugiecie: Wyraz = p !== null ? [WA(p), s] : [WB(l!), s];
  const posrodku = l !== null && p !== null;

  if (w.bezSily) {
    wynik.push({ rodzaj: 'silaLewa', lewa: V(l!, 1) }, { rodzaj: 'silaPrawa', lewa: V(p!, 1) });
  } else {
    if (posrodku) wynik.push({ rodzaj: 'ciaglosc', lewa: [[WB(l), s], [WA(p), -s]] });
    if (w.sztywnosc === Infinity) wynik.push({ rodzaj: 'ugiecie', lewa: [ugiecie] });
    else wynik.push({ rodzaj: 'sila', lewa: [...strona(-1, 1, V, V), ...(w.sztywnosc > 0 ? [[ugiecie[0], -w.sztywnosc * s] as const] : [])] });
  }
  if (w.bezMomentu) {
    wynik.push({ rodzaj: 'momentLewy', lewa: [[MB(l!), 1]] }, { rodzaj: 'momentPrawy', lewa: [[MA(p!), 1]] });
  } else {
    if (posrodku) wynik.push({ rodzaj: 'obrot', lewa: [...obrotP(p, 1), ...obrotL(l, -1)] });
    const obrot = p !== null ? obrotP(p, 1) : obrotL(l!, 1);
    if (w.sztywnoscObrotu === Infinity) wynik.push({ rodzaj: 'obrotPodpory', lewa: obrot });
    else {
      const skok = strona(-1, 1, (k, z) => [[MB(k), z]], (k, z) => [[MA(k), z]]);
      wynik.push({ rodzaj: 'moment', lewa: [...skok, ...(w.sztywnoscObrotu > 0 ? obrot.map(([n, c]) => [n, c * w.sztywnoscObrotu] as const) : [])] });
    }
  }
  return wynik;
}

/** Rodzaje równań każdego węzła, w tej samej kolejności, w jakiej weszły do macierzy. */
const rownania = (z: Pick<UkladOgolny, 'F' | 'podzial' | 'skala'>): { w: number; l: number | null; p: number | null; r: Rownanie }[] =>
  z.podzial.wezly.flatMap((wezel, w) => {
    const [l, p] = [w === 0 ? null : w - 1, w === z.podzial.odcinki.length ? null : w];
    return rownaniaWezla(wezel, l, p, z).map((r) => ({ w, l, p, r }));
  });

export function przygotujOgolny(podzial: Podzial, os: Os): UkladOgolny {
  const { odcinki } = podzial;
  const n = os.x.length;
  const F = new Float64Array(4 * odcinki.length);
  const bufor = { koniec: new Float64Array(2), w: new Float64Array(n) };
  const robocze = { ksztalt: new Float64Array(n), zera: new Float64Array(n), ...bufor };
  odcinki.forEach((o, k) => podatnoscKoncow(os, o, F, 4 * k, robocze));
  // Ugięcie od jednostkowego momentu na najbardziej podatnym odcinku.
  const skala = odcinki.reduce((s, o, k) => Math.max(s, Math.abs(F[4 * k]!) * o.dlugosc), 0) || 1;
  const wspolne = { F, podzial, skala };
  const ile = 4 * odcinki.length;
  const A = new Float64Array(ile * ile);
  rownania(wspolne).forEach(({ r }, i) => { for (const [k, c] of r.lewa) A[i * ile + k]! += c; });
  return { ...wspolne, os, bufor, rozklad: rozloz(A, ile) };
}

export function rozloz(lu: Float64Array, n: number): Rozklad {
  const kolejnosc = Int32Array.from({ length: n }, (_, i) => i);
  const waga = Float64Array.from({ length: n }, (_, i) => lu.subarray(i * n, (i + 1) * n).reduce((s, v) => Math.max(s, Math.abs(v)), 0) || 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lu[i * n + j]! /= waga[i]!;
  for (let k = 0; k < n; k++) {
    let naj = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(lu[i * n + k]!) > Math.abs(lu[naj * n + k]!)) naj = i;
    if (naj !== k) {
      for (let j = 0; j < n; j++) [lu[k * n + j], lu[naj * n + j]] = [lu[naj * n + j]!, lu[k * n + j]!];
      [kolejnosc[k], kolejnosc[naj]] = [kolejnosc[naj]!, kolejnosc[k]!];
    }
    for (let i = k + 1; i < n; i++) {
      const m = (lu[i * n + k]! /= lu[k * n + k]!);
      if (m !== 0) for (let j = k + 1; j < n; j++) lu[i * n + j]! -= m * lu[k * n + j]!;
    }
  }
  return { n, lu, kolejnosc, waga };
}

export function rozwiaz({ n, lu, kolejnosc, waga }: Rozklad, b: Float64Array): Float64Array {
  const y = Float64Array.from(kolejnosc, (i) => b[i]! / waga[i]!);
  for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) y[i]! -= lu[i * n + j]! * y[j]!;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) y[i]! -= lu[i * n + j]! * y[j]!;
    y[i]! /= lu[i * n + i]!;
  }
  return y;
}

/** Dopisuje do `M` i `V` udział momentów na końcach odcinków i zapisuje ugięcie (m) do `w`, tak jak `uzgodnij`. */
export function uzgodnijOgolnie(z: UkladOgolny, p: Krzywizny, w: Tablica): void {
  const { podzial: { odcinki }, os, bufor: { koniec }, rozklad, skala } = z;
  const { M, V, qa, qb, wymuszona, osiadania } = p;
  const zera = new Float64Array(z.podzial.wezly.length);
  const [sila, moment, obroty] = [p.silaWezla ?? zera, p.momentWezla ?? zera, p.obroty ?? zera];
  const obrotLewy = new Float64Array(odcinki.length);
  const obrotPrawy = new Float64Array(odcinki.length);
  odcinki.forEach((o, k) => {
    calkujOdcinek(os, o, M, qa, qb, wymuszona, w, koniec);
    obrotLewy[k] = -(koniec[1]! + (p.przesuniecia?.[k] ?? 0)) / o.dlugosc;
    obrotPrawy[k] = obrotLewy[k]! + koniec[0]!;
  });

  const uklad = rownania(z);
  const b = Float64Array.from(uklad, ({ w: nr, l, p: pr, r }) => {
    const wezel = z.podzial.wezly[nr]!;
    const [Vl, Vp] = [l === null ? 0 : V[odcinki[l]!.do]!, pr === null ? 0 : V[odcinki[pr]!.od]!];
    switch (r.rodzaj) {
      case 'ugiecie': return osiadania[nr]!;
      case 'ciaglosc': return 0;
      case 'obrot': return obrotPrawy[l!]! - obrotLewy[pr!]!;
      case 'obrotPodpory': return obroty[nr]! - (pr !== null ? obrotLewy[pr]! : obrotPrawy[l!]!);
      // Reakcja rośnie z ugięciem ponad to, o ile podpora osiadła sama.
      case 'sila': return Vl - Vp - sila[nr]! - (wezel.sztywnosc > 0 ? wezel.sztywnosc * osiadania[nr]! : 0);
      case 'silaLewa': return -Vl;
      // Siła przyłożona w samym połączeniu działa na część po jego prawej.
      case 'silaPrawa': return -Vp - sila[nr]!;
      case 'moment': return moment[nr]! + (wezel.sztywnoscObrotu > 0 ? wezel.sztywnoscObrotu * (obroty[nr]! - (pr !== null ? obrotLewy[pr]! : obrotPrawy[l!]!)) : 0);
      case 'momentLewy': return 0;
      case 'momentPrawy': return moment[nr]!;
      default: return r.rodzaj satisfies never;
    }
  });
  const X = rozwiaz(rozklad, b);

  odcinki.forEach((o, k) => {
    const [A, B] = [X[MA(k)]!, X[MB(k)]!];
    const [wa, wb] = [skala * X[WA(k)]!, skala * X[WB(k)]!];
    if (A !== 0 || B !== 0) {
      const dV = (B - A) / o.dlugosc;
      const x0 = os.x[o.od]!;
      for (let i = o.od; i < o.do; i++) {
        M[i]! += A + dV * (os.x[i]! - x0);
        V[i]! += dV;
      }
      M[o.do]! += B;
      V[o.do]! += dV;
    }
    calkujOdcinek(os, o, M, qa, qb, wymuszona, w, koniec);
    przesunSztywno(os.x, o, w, wa, (wb - wa - koniec[1]! - (p.przesuniecia?.[k] ?? 0)) / o.dlugosc);
    if (!p.przesuniecia) w[o.do] = wb;
  });
}

// --- Momenty, które nie potrzebują obciążenia ---

/** Rozkład momentów, który sam jest w równowadze: tyle belka może dołożyć do każdego rozwiązania, nie zmieniając obciążenia. */
export interface StanWlasny {
  /** Momenty na lewym i prawym końcu każdego odcinka, po dwa. */
  konce: Float64Array;
  /** Koniec odcinka, w którym ten stan ma moment 1, a pozostałe stany zero: `2k` = lewy odcinka `k`, `2k + 1` = prawy. */
  koniec: number;
  /** Reakcje w węzłach: siła w górę, kN, i moment, kNm. */
  sila: Float64Array;
  moment: Float64Array;
}

/** Po jednym stanie na każdą nadliczbową więź. W belce statycznie wyznaczalnej nie ma żadnego. */
export function stanyWlasne({ odcinki, wezly }: Podzial): StanWlasny[] {
  const n = 2 * odcinki.length;
  const wiersze: Float64Array[] = [];
  const dodaj = (...wyrazy: Wyraz[]) => {
    const w = new Float64Array(n);
    for (const [k, c] of wyrazy) w[k]! += c;
    wiersze.push(w);
  };
  // Ściągnięte do najdłuższego odcinka, żeby próg zera znaczył zawsze to samo.
  const L = Math.max(...odcinki.map((o) => o.dlugosc));
  const V = (k: number, znak: number): Wyraz[] => [[2 * k + 1, (znak * L) / odcinki[k]!.dlugosc], [2 * k, (-znak * L) / odcinki[k]!.dlugosc]];
  wezly.forEach((w, i) => {
    const [l, p] = [i === 0 ? null : i - 1, i === odcinki.length ? null : i];
    if (w.bezSily) {
      if (l !== null) dodaj(...V(l, 1));
      if (p !== null) dodaj(...V(p, 1));
    } else if (w.sztywnosc === 0) dodaj(...(l === null ? [] : V(l, -1)), ...(p === null ? [] : V(p, 1)));
    if (w.bezMomentu) {
      if (l !== null) dodaj([2 * l + 1, 1]);
      if (p !== null) dodaj([2 * p, 1]);
    } else if (w.sztywnoscObrotu === 0) dodaj(...(l === null ? [] : [[2 * l + 1, -1] as const]), ...(p === null ? [] : [[2 * p, 1] as const]));
  });
  return jadro(wiersze, n).map((konce) => {
    const Vk = (k: number) => (konce[2 * k + 1]! - konce[2 * k]!) / odcinki[k]!.dlugosc;
    const sila = Float64Array.from(wezly, (_, i) => (i < odcinki.length ? Vk(i) : 0) - (i > 0 ? Vk(i - 1) : 0));
    const moment = Float64Array.from(wezly, (_, i) => (i < odcinki.length ? konce[2 * i]! : 0) - (i > 0 ? konce[2 * i - 1]! : 0));
    return { konce, sila, moment, koniec: -1 };
  }).map((s, j, wszystkie) => ({
    ...s, koniec: Array.from({ length: n }, (_, k) => k).find((k) => s.konce[k] === 1 && wszystkie.every((q, i) => i === j || q.konce[k] === 0))!,
  }));
}
