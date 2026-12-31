/**
 * Strop jako bryły w przestrzeni. Rzut wynika z połączeń, a wysokości z tego, co na czym leży. Każdy element to prostopadłościan, a okrągły
 * słup walec. x i z jak w rzucie teczki, y w górę od wierzchu stopy, wszystko w metrach.
 *
 * Rozsunięty strop ma szczeliny między piętrami elementów. Widać wtedy każdy styk i siłę, która przez niego przechodzi.
 */
import { drogaDoGruntu, ileSztuk, kluczSztuki, type DrogaDoGruntu, type Element, type Polozenie, type SilySztuki, type Sily, type StykDrogi, type Teczka } from '@strzemie/strop';
import type { Punkt } from '@strzemie/edycja/uklad';

export type Poziom = 'plyta' | 'zebro' | 'podciag' | 'slup' | 'stopa';

export interface BrylaElementu {
  klucz: string;
  element: string;
  nr: number;
  rodzaj: Element['rodzaj'];
  od: Punkt;
  do: Punkt;
  walec: boolean;
  /** Oś, wzdłuż której element biegnie. */
  os: 'x' | 'z' | 'y';
}

export interface Bryly {
  elementy: BrylaElementu[];
  wgKlucza: ReadonlyMap<string, BrylaElementu>;
  /** Ściany, na których leżą krawędzie stropu bez własnej podpory w teczce. */
  sciany: { od: Punkt; do: Punkt }[];
  /** Wierzch ścian. Tam kończy się siła, która nie idzie na słup. */
  wierzchScian: number;
  /** Obrys samego stropu w rzucie. */
  rzut: { x0: number; x1: number; z0: number; z1: number };
  /** Skrajne punkty całości, do kadru. */
  naroza: Punkt[];
}

const SCIANA = 0.25;
const WYSOKOSC_BEZ_SLUPA = 3;

type Ok = Extract<Sily, { ok: true }>;

const wymiaryBelki = (e: Extract<Element, { rodzaj: 'belka' }>): { b: number; h: number; hf: number } => {
  const p = e.projekt.przekroj;
  const b = 'bw' in p ? p.bw : 'b' in p ? p.b : 'bg' in p ? p.bg : 300;
  return { b: b / 1000, h: p.h / 1000, hf: p.ksztalt === 'teowy' && p.polka === 'gora' ? p.hf / 1000 : 0 };
};

/** Belka, którą obciąża inna belka, leży niżej. Pierwsza pod płytą jest żebrem, następne podciągami. */
function poziomy(t: Teczka): Map<string, Poziom> {
  const wynik = new Map<string, Poziom>();
  for (const e of t.elementy) {
    if (e.rodzaj !== 'belka') { wynik.set(e.id, e.rodzaj); continue; }
    const naNiej = t.polaczenia.some((p) => p.do.element === e.id && t.elementy.find((q) => q.id === p.z.element)?.rodzaj === 'belka');
    wynik.set(e.id, naNiej ? 'podciag' : 'zebro');
  }
  return wynik;
}

/** Elementy, których nic nie łączy z resztą, stoją obok stropu, a nie w nim, bo ich miejsca nikt jeszcze nie podał. */
function osobno(t: Teczka, sily: Ok): Map<string, Polozenie> {
  const grupa = new Map<string, string>();
  const korzen = (k: string): string => { let q = k; while (grupa.get(q) !== q) q = grupa.get(q)!; return q; };
  for (const e of t.elementy) for (let nr = 0; nr < ileSztuk(e); nr++) grupa.set(kluczSztuki(e.id, nr), kluczSztuki(e.id, nr));
  for (const { sztuka } of sily.sztuki.values()) for (const p of sztuka.odchodzi) grupa.set(korzen(sztuka.klucz), korzen(kluczSztuki(p.do.element, p.do.nr)));
  const zasieg = new Map<string, { x0: number; x1: number; z0: number; z1: number }>();
  const siega = (e: Element) => (e.rodzaj === 'plyta' ? e.plyta.belka.dlugosc : e.rodzaj === 'belka' ? e.projekt.belka.dlugosc : 1);
  const wgSztuk = new Map<string, string[]>();
  for (const [klucz, m] of sily.polozenia) {
    const L = siega(t.elementy.find((q) => klucz.startsWith(`${q.id}#`))!);
    const g = korzen(klucz);
    const q = zasieg.get(g) ?? { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    zasieg.set(g, { x0: Math.min(q.x0, m.x), x1: Math.max(q.x1, m.x + (m.os === 'x' ? L : 1)), z0: Math.min(q.z0, m.z), z1: Math.max(q.z1, m.z + (m.os === 'z' ? L : 1)) });
    wgSztuk.set(g, [...(wgSztuk.get(g) ?? []), klucz]);
  }
  const grupy = [...wgSztuk].sort(([, a], [, b]) => b.length - a.length);
  const wynik = new Map<string, Polozenie>();
  // Przed stropem, od strony patrzącego, jeden obok drugiego.
  const przod = grupy.length > 0 ? zasieg.get(grupy[0]![0])!.z1 + 2 : 0;
  let x = 0;
  grupy.forEach(([g, klucze], i) => {
    const z = zasieg.get(g)!;
    const [dx, dz] = i === 0 ? [0, 0] : [x - z.x0, przod - z.z0];
    if (i > 0) x += z.x1 - z.x0 + 1.5;
    for (const k of klucze) { const m = sily.polozenia.get(k)!; wynik.set(k, { ...m, x: m.x + dx, z: m.z + dz }); }
  });
  return wynik;
}

/** @param rozsun od 0 (strop złożony) do 1 (widać każdy styk) */
export function bryly(t: Teczka, sily: Ok, rozsun: number): Bryly {
  const pietro = poziomy(t);
  const miejsca = osobno(t, sily);
  const belki = t.elementy.filter((e) => e.rodzaj === 'belka');
  const wys = (p: Poziom) => Math.max(0, ...belki.filter((e) => pietro.get(e.id) === p).map((e) => wymiaryBelki(e).h));
  const plyta = Math.max(0, ...t.elementy.flatMap((e) => (e.rodzaj === 'plyta' ? [e.plyta.grubosc / 1000] : [])));
  const nosna = wys('podciag') || wys('zebro');
  const H = Math.max(0, ...t.elementy.flatMap((e) => (e.rodzaj === 'slup' ? [e.slup.wysokosc] : []))) || WYSOKOSC_BEZ_SLUPA;
  const gora = H + nosna / 2;

  // W większym stropie szczeliny są większe. Element postawiony obok ich nie zmienia, więc obraz pod kursorem stoi.
  const najdluzszy = Math.max(0, ...t.elementy.map((e) => (e.rodzaj === 'plyta' ? e.plyta.belka.dlugosc : e.rodzaj === 'belka' ? e.projekt.belka.dlugosc : 0)));
  const s = rozsun * Math.min(Math.max(najdluzszy / 20, 1), 2);
  const slup = 0.7 * s;
  const podciag = slup + (t.elementy.some((e) => e.rodzaj === 'slup') ? 0.8 * s : 0);
  const zebro = podciag + (wys('podciag') > 0 ? rozsun * wys('zebro') + 0.6 * s : 0);
  const w: Record<Poziom, number> = { stopa: 0, slup, podciag, zebro, plyta: zebro + (belki.length > 0 ? rozsun * plyta + 0.9 * s : 0) };

  // Wzdłuż żeber płyta ma tyle, ile belki pod nią, a płyta bez belek jest samym pasmem.
  const podPlyta = (id: string) => t.polaczenia.filter((p) => p.z.element === id).map((p) => ({ m: miejsca.get(kluczSztuki(p.do.element, p.do.nr))!, L: dlugosc(t, p.do.element) }));
  const elementy: BrylaElementu[] = [];
  for (const e of t.elementy) {
    for (let nr = 0; nr < ileSztuk(e); nr++) {
      const klucz = kluczSztuki(e.id, nr);
      const m = miejsca.get(klucz);
      if (!m) continue;
      const wspolne = { klucz, element: e.id, nr, rodzaj: e.rodzaj, walec: false };
      const dy = w[pietro.get(e.id)!];
      const pudlo = (x: number, y: number, z: number, a: number, h: number, c: number) => ({ od: { x, y: y + dy, z }, do: { x: x + a, y: y + h + dy, z: z + c } });
      switch (e.rodzaj) {
        case 'plyta': {
          const pod = podPlyta(e.id);
          const [z0, z1] = pod.length > 0 ? [Math.min(...pod.map((q) => q.m.z)), Math.max(...pod.map((q) => q.m.z + q.L))] : [m.z, m.z + 1];
          elementy.push({ ...wspolne, os: 'x', ...pudlo(m.x, gora - plyta, z0, e.plyta.belka.dlugosc, e.plyta.grubosc / 1000, z1 - z0) });
          break;
        }
        case 'belka': {
          const { b, h, hf } = wymiaryBelki(e);
          const L = e.projekt.belka.dlugosc;
          // Na stropie widać samą część belki pod płytą.
          const [y, wysokosc] = [gora - h, Math.max(h - (plyta || hf), 0.05)];
          elementy.push({ ...wspolne, os: m.os === 'x' ? 'x' : 'z', ...(m.os === 'x' ? pudlo(m.x, y, m.z - b / 2, L, wysokosc, b) : pudlo(m.x - b / 2, y, m.z, b, wysokosc, L)) });
          break;
        }
        case 'slup': {
          const p = e.slup.przekroj;
          // `h` leży w płaszczyźnie belki, którą słup podpiera, a podciąg biegnie wzdłuż x.
          const [a, c] = p.ksztalt === 'kolo' ? [p.srednica / 1000, p.srednica / 1000] : [p.h / 1000, p.b / 1000];
          elementy.push({ ...wspolne, walec: p.ksztalt === 'kolo', os: 'y', ...pudlo(m.x - a / 2, 0, m.z - c / 2, a, gora - nosna, c) });
          break;
        }
        case 'stopa': {
          const { B, L, wysokosc } = e.stopa;
          elementy.push({ ...wspolne, os: 'y', ...pudlo(m.x - B / 2, -wysokosc, m.z - L / 2, B, wysokosc, L) });
          break;
        }
        default: e satisfies never;
      }
    }
  }
  const wgKlucza = new Map(elementy.map((b) => [b.klucz, b]));
  const strop = elementy.filter((b) => b.rodzaj === 'plyta');
  const obrys = strop.length > 0 ? strop : elementy;
  const naj = (f: (b: BrylaElementu) => number, ile: (...v: number[]) => number) => (obrys.length > 0 ? ile(...obrys.map(f)) : 0);
  const rzut = { x0: naj((b) => b.od.x, Math.min), x1: naj((b) => b.do.x, Math.max), z0: naj((b) => b.od.z, Math.min), z1: naj((b) => b.do.z, Math.max) };
  const stopy = elementy.filter((b) => b.rodzaj === 'stopa');
  const dol = stopy.length > 0 ? Math.min(...stopy.map((b) => b.od.y)) : 0;
  const wszystkie = [...elementy.flatMap((b) => naroza(b.od, b.do)), ...naroza({ x: rzut.x0, y: dol, z: rzut.z0 }, { x: rzut.x1, y: 0, z: rzut.z1 })];
  const wierzchScian = gora - Math.max(plyta, 0.05);
  return { elementy, wgKlucza, sciany: scianyStropu(t, sily, rzut, wierzchScian), wierzchScian, rzut, naroza: wszystkie };
}

export const naroza = (a: Punkt, b: Punkt): Punkt[] => [a.x, b.x].flatMap((x) => [a.y, b.y].flatMap((y) => [a.z, b.z].map((z) => ({ x, y, z }))));
const dlugosc = (t: Teczka, id: string): number => { const e = t.elementy.find((q) => q.id === id); return e?.rodzaj === 'belka' ? e.projekt.belka.dlugosc : 1; };

/** Krawędź, przy której płyta albo żebra mają podporę bez odbiorcy, leży na ścianie. */
function scianyStropu(t: Teczka, sily: Ok, { x0, x1, z0, z1 }: Bryly['rzut'], h: number): Bryly['sciany'] {
  const plyta = t.elementy.find((e) => e.rodzaj === 'plyta');
  if (!plyta) return [];
  const wolne = (s: SilySztuki | undefined, x: number) => s?.oddaje.some((o) => o.polaczenie === null && Math.abs(o.x - x) < 1e-6) ?? false;
  const p = sily.sztuki.get(kluczSztuki(plyta.id));
  const zebra = t.polaczenia.filter((q) => q.z.element === plyta.id).map((q) => sily.sztuki.get(kluczSztuki(q.do.element, q.do.nr)));
  const d = SCIANA;
  const sciana = (ax: number, az: number, bx: number, bz: number) => ({ od: { x: ax, y: 0, z: az }, do: { x: bx, y: h, z: bz } });
  return [
    ...(wolne(p, 0) ? [sciana(x0 - d, z0 - d, x0, z1 + d)] : []), ...(wolne(p, plyta.plyta.belka.dlugosc) ? [sciana(x1, z0 - d, x1 + d, z1 + d)] : []),
    ...(zebra.some((s) => wolne(s, 0)) ? [sciana(x0, z0 - d, x1, z0)] : []), ...(zebra.some((s) => s && wolne(s, dlugosc(t, s.sztuka.element.id))) ? [sciana(x0, z1, x1, z1 + d)] : []),
  ];
}

/** Bryła pod kursorem, najbliższa patrzącemu. Promień idzie z `z` w kierunku `d`. */
export function trafiona(lista: readonly BrylaElementu[], z: Punkt, d: Punkt): { bryla: BrylaElementu; punkt: Punkt } | null {
  let naj: { bryla: BrylaElementu; t: number } | null = null;
  for (const bryla of lista) {
    let [blisko, daleko] = [-Infinity, Infinity];
    for (const os of ['x', 'y', 'z'] as const) {
      if (Math.abs(d[os]) < 1e-9) { if (z[os] < bryla.od[os] || z[os] > bryla.do[os]) blisko = Infinity; continue; }
      const [a, b] = [(bryla.od[os] - z[os]) / d[os], (bryla.do[os] - z[os]) / d[os]];
      blisko = Math.max(blisko, Math.min(a, b));
      daleko = Math.min(daleko, Math.max(a, b));
    }
    if (blisko <= daleko && (!naj || blisko < naj.t)) naj = { bryla, t: blisko };
  }
  return naj && { bryla: naj.bryla, punkt: { x: z.x + naj.t * d.x, y: z.y + naj.t * d.y, z: z.z + naj.t * d.z } };
}

// ---------------------------------------------------------------- strumień siły

/** Kawałek drogi. `ile` to część siły, która nim idzie, a wzdłuż belki tyle, ile siły poprzecznej wywołuje w niej ta siła. */
export interface Kawalek {
  od: Punkt;
  do: Punkt;
  ile: number;
  /** Od góry stropu. Tym kolejniej się pojawia, im niżej leży. */
  pietro: number;
  /** Czy to styk dwóch elementów, a nie droga wzdłuż jednego z nich. */
  styk: StykDrogi | null;
}

export interface Strumien {
  droga: DrogaDoGruntu;
  kawalki: Kawalek[];
  /** Ile z siły niesie każda sztuka. */
  udzialy: ReadonlyMap<string, number>;
}

const PIETRO: Record<Element['rodzaj'], number> = { plyta: 0, belka: 1, slup: 3, stopa: 4 };
/** Cieńszego strumienia i tak nie widać. */
const WIDOCZNY = 0.04;

export function strumien(t: Teczka, sily: Ok, b: Bryly, sila: { x: number; z: number }): Strumien | null {
  const droga = drogaDoGruntu(t, sily, sila);
  if (!droga) return null;
  const pietro = poziomy(t);
  const pietroBelki = (id: string, r: Element['rodzaj']) => PIETRO[r] + (r === 'belka' && pietro.get(id) === 'podciag' ? 1 : 0);
  const kawalki: Kawalek[] = [];
  const udzialy = new Map<string, number>();
  const wchodzi = new Map<string, { t: number; P: number }[]>();
  const dodaj = (klucz: string, w: number, P: number) => { wchodzi.set(klucz, [...(wchodzi.get(klucz) ?? []), { t: w, P }]); udzialy.set(klucz, (udzialy.get(klucz) ?? 0) + P); };
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta' && sila.x >= q.od.x - 1e-6 && sila.x <= q.do.x + 1e-6);
  if (!plyta) return null;
  dodaj(plyta.klucz, sila.x, 1);
  for (const s of droga.styki) if (s.do) { const k = kluczSztuki(s.do.element, s.do.nr); const q = b.wgKlucza.get(k); if (q) dodaj(k, q.os === 'z' ? s.punkt.z : s.punkt.x, s.udzial); }

  for (const bryla of b.elementy) {
    const wejscia = wchodzi.get(bryla.klucz);
    if (!wejscia) continue;
    const wyjscia = droga.styki.filter((s) => s.z.element === bryla.element && s.z.nr === bryla.nr);
    const p = pietroBelki(bryla.element, bryla.rodzaj);
    const srodek = { x: (bryla.od.x + bryla.do.x) / 2, y: (bryla.od.y + bryla.do.y) / 2, z: (bryla.od.z + bryla.do.z) / 2 };
    if (bryla.os === 'y') {
      const ile = udzialy.get(bryla.klucz)!;
      if (Math.abs(ile) >= WIDOCZNY) kawalki.push({ od: { ...srodek, y: bryla.do.y }, do: { ...srodek, y: bryla.od.y }, ile, pietro: 2 * p, styk: null });
    } else {
      // Wzdłuż płyty i belki grubość strumienia to siła poprzeczna od tej jednej siły.
      const os = bryla.os;
      const na = (v: number): Punkt => (os === 'x' ? { x: v, y: srodek.y, z: bryla.rodzaj === 'plyta' ? sila.z : srodek.z } : { x: srodek.x, y: srodek.y, z: v });
      const zmiany = [...wejscia.map((q) => ({ t: q.t, V: -q.P })), ...wyjscia.map((s) => ({ t: s.punkt[os], V: s.udzial }))].sort((a, c) => a.t - c.t);
      let V = 0;
      zmiany.forEach((q, i) => {
        V += q.V;
        const nastepna = zmiany[i + 1];
        if (nastepna && nastepna.t - q.t > 1e-6 && Math.abs(V) >= WIDOCZNY) kawalki.push({ od: na(V < 0 ? q.t : nastepna.t), do: na(V < 0 ? nastepna.t : q.t), ile: Math.abs(V), pietro: 2 * p, styk: null });
      });
    }
    for (const s of wyjscia) {
      if (Math.abs(s.udzial) < WIDOCZNY) continue;
      const dol = s.do ? b.wgKlucza.get(kluczSztuki(s.do.element, s.do.nr))?.do.y : undefined;
      const x = bryla.os === 'y' ? srodek.x : s.punkt.x;
      const z = bryla.os === 'y' ? srodek.z : s.punkt.z;
      const wGrunt = bryla.rodzaj === 'stopa' ? bryla.od.y - 0.9 : bryla.rodzaj === 'slup' ? 0 : Math.min(b.wierzchScian, bryla.od.y - 0.4);
      kawalki.push({ od: { x, y: bryla.od.y, z }, do: { x, y: dol ?? wGrunt, z }, ile: s.udzial, pietro: 2 * p + 1, styk: s });
    }
  }
  return { droga, kawalki, udzialy };
}

/** Droga słowami, dla czytnika ekranu: „Płyta, Żebro 3, Podciąg 1, Słup 1, Stopa 1”. */
export function drogaSlowami(t: Teczka, { glowna }: DrogaDoGruntu, nazwa: (id: string, nr: number) => string): string {
  const elementy = glowna.map((s) => nazwa(s.z.element, s.z.nr));
  const ostatni = glowna.at(-1);
  const koniec = ostatni?.do ? nazwa(ostatni.do.element, ostatni.do.nr) : t.elementy.some((e) => e.id === ostatni?.z.element && (e.rodzaj === 'stopa' || e.rodzaj === 'slup')) ? 'grunt' : 'ściana';
  return [...elementy, koniec].join(', ');
}

