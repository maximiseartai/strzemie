/**
 * Obciążenia prętów rozłożone na siły i momenty w osiach pręta, jedno obciążenie dokumentu naraz. Silnik zamienia ciągi, kąty, rzuty
 * i mimośrody na te same składowe, z których liczy, więc zapis do obcego programu nie może policzyć ich inaczej.
 */
import type { Uwaga } from '@strzemie/silnik';
import { katyKierunku, osiePodpory, osiePreta, ostrzezenia, policzUklad, RUCHY, wiersz as os, zbudujModel, type ObciazenieUkladu, type PodporaWezla, type Policzony, type Pret, type Uklad, type Wektor, type Wezel } from '@strzemie/uklady';
import { dlugosc, naZwPionie, plus, razy } from './osie.ts';
import { zProstymiPodporami } from './podpory-prosto.ts';

const SKLADOWE = 6;
/** Wzdłuż, w dół przekroju, w bok, skręcanie, moment w bok i moment w pionie, jak w `statyka/obciazenia.ts`. */
export type Skladowe = readonly number[];

export interface NaPrecie {
  obciazenie: ObciazenieUkladu;
  pret: string;
  /** m od początku pręta. Siła skupiona ma `x1 === x2`. */
  x1: number;
  x2: number;
  s1: Skladowe;
  s2: Skladowe;
}

/** Tak małe składowe zostają po zaokrągleniach kątów. */
const RESZTA = 1e-12;
const zeruj = (s: Float64Array): Skladowe => { const m = s.reduce((a, v) => Math.max(a, Math.abs(v)), 0); return Array.from(s, (v) => (Math.abs(v) <= RESZTA * m ? 0 : v)); };

export type Rozlozone = { ok: true; wynik: Policzony; obciazenia: NaPrecie[]; uwagi: Uwaga[] } | { ok: false; uwagi: Uwaga[] };

export function rozlozNaPrety(uklad: Uklad): Rozlozone {
  const naPretach = uklad.obciazenia.filter((o) => 'prety' in o && o.rodzaj !== 'temperatura');
  const id = (i: number) => `o${i}`;
  // Każde obciążenie dostaje własny przypadek, więc jego części nie mieszają się z innymi.
  const wynik = policzUklad({
    ...uklad, kombinacje: [], elementy: [],
    przypadki: naPretach.length > 0 ? naPretach.map((_, i) => ({ id: id(i), nazwa: '', dzialanie: 'G' })) : [{ id: id(0), nazwa: '', dzialanie: 'G' }],
    obciazenia: naPretach.map((o, i) => ({ ...o, przypadek: id(i) })),
  });
  if (!wynik.ok) return { ok: false, uwagi: wynik.uwagi };
  const { granice, przypadki } = wynik.obciazenia;
  const obciazenia = naPretach.flatMap((obciazenie, c) => przypadki[c]!.prety.flatMap((o, nr): NaPrecie[] => {
    if (!o) return [];
    const pret = uklad.prety[nr]!.id;
    const g = granice[nr]!;
    const wynikPreta: NaPrecie[] = [];
    if (o.skoki) for (let j = 0; j < g.length; j++) {
      const s = zeruj(o.skoki.slice(j * SKLADOWE, (j + 1) * SKLADOWE));
      if (s.some((v) => v !== 0)) wynikPreta.push({ obciazenie, pret, x1: g[j]!, x2: g[j]!, s1: s, s2: s });
    }
    let poprzedni: NaPrecie | null = null;
    if (o.ciagle) for (let j = 0; j < g.length - 1; j++) {
      const i = 2 * j * SKLADOWE;
      const h = g[j + 1]! - g[j]!;
      const s1 = zeruj(o.ciagle.slice(i, i + SKLADOWE));
      const s2 = zeruj(Float64Array.from(s1, (v, k) => v + h * o.ciagle![i + SKLADOWE + k]!));
      if ([...s1, ...s2].every((v) => v === 0)) { poprzedni = null; continue; }
      if (poprzedni && tenSamTrapez(poprzedni, s1, s2, h)) { poprzedni.x2 = g[j + 1]!; poprzedni.s2 = s2; } else wynikPreta.push((poprzedni = { obciazenie, pret, x1: g[j]!, x2: g[j + 1]!, s1, s2 }));
    }
    return wynikPreta;
  }));
  return { ok: true, wynik, obciazenia, uwagi: ostrzezenia(wynik) };
}

/**
 * Dokument, który obcy program policzy tak samo jak my. Zmieniają się dwie rzeczy, których obce programy nie mają:
 * - Sprężyna, której podstawa zeszła o Δ, ciągnie węzeł siłą k·Δ. Obce programy pozwalają zadać ruch tylko tam, gdzie podpora trzyma sztywno,
 *   więc zapisujemy tę siłę. Siły w prętach są takie same, inna jest tylko reakcja sprężyny.
 * - Ruch, którego nasz układ nie ma, w obcym programie jest zablokowany podporami. Ogrzanie wywołałoby tam siły, których u nas nie ma.
 */
export function doZapisu(uklad: Uklad): Uklad {
  const model = zbudujModel(uklad);
  const obciazenia = uklad.obciazenia.flatMap((o): ObciazenieUkladu[] => {
    if (o.rodzaj === 'temperatura') {
      return o.prety.map((id, i) => {
        const { dziala } = model.prety[model.numerPreta.get(id)!]!;
        return { ...o, id: i === 0 ? o.id : `${o.id} ${id}`, prety: [id], roznica: dziala.pion ? o.roznica : 0, roznicaBok: dziala.bok ? o.roznicaBok ?? 0 : 0, rownomierna: dziala.wzdluz ? o.rownomierna ?? 0 : 0 };
      });
    }
    return o.rodzaj === 'osiadanie' ? osiadanieBezSprezyn(uklad, o) : [o];
  });
  return zProstymiPodporami({ ...uklad, obciazenia });
}

function osiadanieBezSprezyn(uklad: Uklad, o: Extract<ObciazenieUkladu, { rodzaj: 'osiadanie' }>): ObciazenieUkladu[] {
  const podpora = uklad.wezly.find((w) => w.id === o.wezel)!.podpora;
  const [sztywne, sila]: [typeof o.ruch, number[]] = [{}, [0, 0, 0, 0, 0, 0]];
  RUCHY.forEach((r, i) => {
    const [ruch, w] = [o.ruch[r], podpora?.wiezy[r]];
    if (!ruch || w === undefined || w === 'wolny' || (uklad.ruchy && !uklad.ruchy.includes(r))) return;
    if (typeof w === 'object') sila[i] = (w.sztywnosc * ruch) / 1000; else sztywne[r] = ruch;
  });
  const osie = podpora ? osiePodpory(podpora) : null;
  const wUkladzie = (od: 0 | 3): Wektor => {
    const v = sila.slice(od, od + 3) as unknown as Wektor;
    return osie ? plus(plus(razy(os(osie, 0), v[0]), os(osie, 1), v[1]), os(osie, 2), v[2]) : v;
  };
  const [F, M] = [wUkladzie(0), wUkladzie(3)];
  const { id, przypadek, wezel } = o;
  return [
    ...(Object.keys(sztywne).length > 0 ? [{ ...o, ruch: sztywne }] : []),
    ...(dlugosc(F) > 0 ? [{ id: `${id} F`, przypadek, rodzaj: 'silaWezla' as const, wezel, P: dlugosc(F), ...katyKierunku(F) }] : []),
    // Dodatni moment w dokumencie kręci przeciwnie do osi z i y.
    ...(dlugosc(M) > 0 ? [{ id: `${id} M`, przypadek, rodzaj: 'momentWezla' as const, wezel, M: dlugosc(M), ...katyKierunku([M[0], M[2], -M[1]]) }] : []),
  ];
}

/** Więzi węzła w programie, w którym każdy węzeł ma sześć ruchów: tych, których nasz układ nie ma, nie wolno mu wykonać. */
export const wiezyWPrzestrzeni = ({ ruchy }: Uklad, { podpora }: Wezel): PodporaWezla['wiezy'] =>
  Object.fromEntries(RUCHY.map((r) => [r, ruchy && !ruchy.includes(r) ? 'zablokowany' : podpora?.wiezy[r] ?? 'wolny'])) as PodporaWezla['wiezy'];

/** Cudza siła w środku dzieli obciążenie na odcinki. Tu składamy je z powrotem w jedno. */
function tenSamTrapez(p: NaPrecie, s1: Skladowe, s2: Skladowe, h: number): boolean {
  const skala = 1e-9 * Math.max(...p.s1.map(Math.abs), ...s2.map(Math.abs), ...s1.map(Math.abs));
  return s1.every((v, k) => Math.abs(v - p.s2[k]!) <= skala && Math.abs((s2[k]! - v) / h - (p.s2[k]! - p.s1[k]!) / (p.x2 - p.x1)) * h <= skala);
}

// --- Osie programów z pionowym Z ---

/** Siła w osiach pręta (x, y, z z góry przekroju). Silnik liczy ją wzdłuż, w dół i w bok. */
export const silaWPrecie = ([wzdluz, wDol, bok]: Skladowe): Wektor => [wzdluz! + 0, -bok! + 0, -wDol! + 0];
/** Moment w tych samych osiach, prawoskrętnie. Silnik liczy momenty zginające przeciwnie do osi y i z. */
export const momentWPrecie = (s: Skladowe): Wektor => [s[3]! + 0, s[5]! + 0, -s[4]! + 0];

/** Siła w osiach układu, gdy leży na jednej z nich, bo tak ją czyta człowiek. Inaczej w osiach pręta. */
export function naOsie(p: Pret, wezly: ReadonlyMap<string, Wezel>, s1: Skladowe, s2: Skladowe): { lokalnie: boolean; v1: Wektor; v2: Wektor } {
  const { osie } = osiePreta(wezly.get(p.od)!, wezly.get(p.do)!, p.obrot);
  const wUkladzie = (s: Skladowe): Wektor => naZwPionie(plus(plus(razy(os(osie, 0), s[0]!), os(osie, 1), -s[1]!), os(osie, 2), s[2]!));
  const [g1, g2] = [wUkladzie(s1), wUkladzie(s2)];
  const skala = 1e-9 * Math.max(dlugosc(g1), dlugosc(g2));
  const osieSily = ([0, 1, 2] as const).filter((k) => Math.abs(g1[k]) > skala || Math.abs(g2[k]) > skala);
  if (osieSily.length !== 1) return { lokalnie: true, v1: silaWPrecie(s1), v2: silaWPrecie(s2) };
  const [k] = osieSily;
  const jedna = (g: Wektor): Wektor => [Number(k === 0) * g[0] + 0, Number(k === 1) * g[1] + 0, Number(k === 2) * g[2] + 0];
  return { lokalnie: false, v1: jedna(g1), v2: jedna(g2) };
}
