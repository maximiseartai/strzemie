/** Wykres sił narysowany na pręcie. Moment leży po stronie rozciąganej, tak jak na zajęciach. */
import { ciagPreta, osiePreta, przedzialyPreta, skrajne, wartosc, wiersz, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
import { PISMO, poleTekstu, szerokoscTekstu, type PodpisWMiejscu } from '../ui/etykiety.ts';
import { odcinkiKrzywych, rozstawObokLinii, type OdcinekRysunku, type PodpisPrzyLinii } from '../ui/obok-linii.ts';
import { razNa } from '@strzemie/edycja/raz';
import { osieKamery, rzut, rzutKierunku, type Kamera, type Px } from '../kamera/rzut.ts';
import { jestKratownica, konce, miedzy, type Punkt } from '@strzemie/edycja/uklad';
import type { Obwiednie } from './obwiednia.ts';
import { bezZer } from './rozmieszczenie.ts';
import type { Najwieksza, Obliczona, Wielkosc } from './wynik.ts';

type Skladowa = Parameters<typeof przedzialyPreta>[3];

/** Wartość w `ile + 1` równych odstępach. */
export function naDlugosci(wynik: Policzony, stan: Stan, nr: number, co: Skladowa, ile: number): Float64Array {
  const L = wynik.model.prety[nr]!.L;
  const odcinki = przedzialyPreta(wynik, stan, nr, co);
  let j = 0;

  return Float64Array.from({ length: ile + 1 }, (_, i) => {
    const x = (L * i) / ile;

    while (j < odcinki.length - 1 && x > odcinki[j]!.do) j++;

    return wartosc(odcinki[j]!.a, x - odcinki[j]!.od);
  });
}

export interface WykresNaPrecie {
  pret: string;
  d: string;
  podpisy: PodpisWMiejscu[];
}

export const SZEROKI_WYKRES_OD_PX = 544;

export function zLiczbamiNaRysunku(wykres: WykresNaPrecie, szer: number): WykresNaPrecie {
  return {
    ...wykres, podpisy: wykres.podpisy.map((p) => {
      const { x0, x1 } = poleTekstu(p);

      return { ...p, x: p.x + Math.max(-x0, 0) - Math.max(x1 - szer, 0) };
    }),
  };
}

const NA_PRZEDZIAL = 12;

/** Mniejszych wartości nie podpisujemy, bo na wykresie i tak ich nie widać. */
const NIEWIDOCZNE = 0.02;

interface Wartosc {
  x: number;
  naOsi: Punkt;
  rzedna: number;
  waga: number;
  tekst: string;
}

interface Krzywa {
  naOsi: Float64Array;
  rzedne: Float64Array;
}

interface PretWykresu {
  id: string;
  L: number;
  konce: readonly [Punkt, Punkt];
  wPoprzek: Punkt;
  jednaSila: boolean;
  krzywa: Krzywa;
  najwieksza: readonly Wartosc[];
  wszystkie: readonly Wartosc[];
}

function krzywaPreta(A: Punkt, B: Punkt, L: number, x: ArrayLike<number>, rzedna: (nr: number) => number): Krzywa {
  const [naOsi, rzedne] = [new Float64Array(3 * x.length), new Float64Array(x.length)];

  for (let i = 0; i < x.length; i++) {
    const p = miedzy(A, B, x[i]! / L);
    naOsi[3 * i] = p.x;
    naOsi[3 * i + 1] = p.y;
    naOsi[3 * i + 2] = p.z;
    rzedne[i] = rzedna(i);
  }

  return { naOsi, rzedne };
}

function pretWykresu(u: Uklad, w: Obliczona, nr: number, co: Wielkosc): PretWykresu {
  const p = u.prety[nr]!;
  const naj = Math.abs(w.naj[co].wartosc);
  const [A, B] = konce(u, p);
  const { L, osie } = osiePreta(A, B, p.obrot);
  const skladowa = wPlaszczyznie(w, nr, co);
  const os = wiersz(osie, skladowa === 'M' || skladowa === 'V' || skladowa === 'N' ? 1 : 2);
  // Dodatni moment rozciąga dół przekroju, a w bok stronę patrzącego.
  const znak = skladowa === 'M' ? -1 : 1;
  const odcinki = przedzialyPreta(w.policzony, w.teraz, nr, skladowa);

  const probki = odcinki.flatMap((q) => Array.from({ length: NA_PRZEDZIAL + 1 }, (_, i) => {
    const t = ((q.do - q.od) * i) / NA_PRZEDZIAL;

    return { x: q.od + t, rzedna: znak * wartosc(q.a, t) };
  }));

  const { min, max } = skrajne(w.policzony, w.teraz, nr, skladowa);
  const naj1 = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min : max;
  const [q0, qn] = [odcinki[0]!, odcinki.at(-1)!];

  const opisz = (lista: readonly { x: number; wartosc: number }[]): Wartosc[] => lista.flatMap(({ x, wartosc: v }) => (
    Math.abs(v) < NIEWIDOCZNE * naj ? [] : [{ x, naOsi: miedzy(A, B, x / L), rzedna: znak * v, waga: Math.abs(v), tekst: bezZer(co === 'M' ? Math.abs(v) : v, 1) }]
  ));

  // Stała wartość ma jeden podpis, w połowie pręta.
  const stala = max.wartosc - min.wartosc < 0.01 * naj ? opisz([{ x: L / 2, wartosc: naj1.wartosc }]) : null;

  return {
    id: p.id, L, konce: [A, B], wPoprzek: { x: os[0], y: os[1], z: os[2] }, jednaSila: p.praca === 'osiowa' && co === 'N',
    krzywa: krzywaPreta(A, B, L, probki.map((q) => q.x), (i) => probki[i]!.rzedna),
    najwieksza: stala ?? opisz([naj1]),
    wszystkie: stala ?? opisz([naj1, { x: 0, wartosc: wartosc(q0.a, 0) }, { x: L, wartosc: wartosc(qn.a, qn.do - qn.od) }, naj1 === min ? max : min]),
  };
}

const pretyWykresu = razNa((u: Uklad, w: Obliczona, co: Wielkosc): readonly PretWykresu[] => u.prety.map((_, nr) => pretWykresu(u, w, nr, co)));

type NaEkran = (krzywa: Krzywa, wPoprzek: Px, wysokosc: number, naj: number) => Float64Array;

function rzutKrzywych(k: Kamera): NaEkran {
  const { prawo, gora } = osieKamery(k);
  const { srodek, s, cx, cy } = k;

  return ({ naOsi, rzedne }, [ex, ey], wysokosc, naj) => {
    const px = new Float64Array(2 * rzedne.length);

    for (let i = 0; i < rzedne.length; i++) {
      const [x, y, z] = [naOsi[3 * i]! - srodek.x, naOsi[3 * i + 1]! - srodek.y, naOsi[3 * i + 2]! - srodek.z];
      const h = (rzedne[i]! * wysokosc) / naj;
      px[2 * i] = cx + s * (x * prawo.x + y * prawo.y + z * prawo.z) + ex * h;
      px[2 * i + 1] = cy - s * (x * gora.x + y * gora.y + z * gora.z) + ey * h;
    }

    return px;
  };
}

function poleWykresu(poczatek: Px, krzywa: Float64Array, koniec: Px): string {
  let d = `M${f(poczatek[0])} ${f(poczatek[1])}`;

  for (let i = 0; i < krzywa.length; i += 2) d += `L${f(krzywa[i]!)} ${f(krzywa[i + 1]!)}`;

  return `${d}L${f(koniec[0])} ${f(koniec[1])}Z`;
}

/**
 * @param wysokosc największa rzędna, px
 * @param podpisy `najwieksza` na każdym pręcie albo `wszystkie`, czyli też na końcach
 * @param stoja podpisy, które już są na rysunku i zostają na swoim miejscu
 */
export function wykresPretow(u: Uklad, w: Obliczona, k: Kamera, co: Wielkosc, wysokosc: number, podpisy: 'najwieksza' | 'wszystkie', stoja: readonly PodpisWMiejscu[] = []): WykresNaPrecie[] {
  const naj = Math.abs(w.naj[co].wartosc);

  if (naj < 1e-6) return [];
  const [E, naEkran, jednostkowa] = [rzut(k), rzutKrzywych(k), { ...k, s: 1 }];
  const naPrecie = jestKratownica(u);

  const wykresy = pretyWykresu(u, w, co).map((p): WykresZLiniami => {
    const wPoprzek = rzutKierunku(jednostkowa, p.wPoprzek);
    const [ex, ey] = wPoprzek;
    const krzywa = naEkran(p.krzywa, wPoprzek, wysokosc, naj);
    const [poczatek, koniec] = [E(p.konce[0]), E(miedzy(...p.konce, 1))];
    const d = poleWykresu(poczatek, krzywa, koniec);
    const dlugosc = Math.hypot(koniec[0] - poczatek[0], koniec[1] - poczatek[1]);
    const pret: OdcinekRysunku = [poczatek, koniec];

    if (dlugosc < NAJKROTSZY_Z_PODPISAMI_PX && !p.jednaSila) return { pret: p.id, d, os: pret, krzywe: [krzywa], przyLinii: [] };
    const [wx, wy] = [(koniec[0] - poczatek[0]) / dlugosc, (koniec[1] - poczatek[1]) / dlugosc];
    const zajete: Px[] = [];

    const gotowe = p[podpisy].flatMap(({ x, naOsi, rzedna, waga, tekst }) => {
      const stopa = E(naOsi);

      if (naPrecie) return [{ waga, naZewnatrz: [0, 0] as const, wzdluz: [wx, wy] as const, naOsi: stopa, swojPret: pret, tylkoNaPrecie: p.jednaSila, podpis: { x: stopa[0], y: stopa[1] + 4, tekst, kotwica: 'middle' as const } }];
      const wPx = (rzedna * wysokosc) / naj;
      const szczyt: Px = [stopa[0] + ex * wPx, stopa[1] + ey * wPx];
      const [dx, dy] = [szczyt[0] - stopa[0], szczyt[1] - stopa[1]];
      const h = Math.hypot(dx, dy) || 1;
      // Na końcu pręta podpis odsuwa się od węzła, żeby dwa pręty z jednego naroża nie pisały w tym samym miejscu.
      const odWezla = odstepOdWezla(tekst, wx);
      const cofnij = x < 1e-6 ? odWezla : x > p.L - 1e-6 ? -odWezla : 0;
      const [tx, ty] = [szczyt[0] + (dx / h) * 11 + wx * cofnij, szczyt[1] + (dy / h) * 11 + wy * cofnij + 4];

      if (zajete.some(([a, b]) => Math.abs(a - tx) < 36 && Math.abs(b - ty) < 15)) return [];
      zajete.push([tx, ty]);

      // Strona wykresu momentu mówi, co jest rozciągane, więc znak byłby drugi raz tym samym.
      return [{ waga, naZewnatrz: [dx / h, dy / h] as const, wzdluz: [wx, wy] as const, naOsi: stopa, swojPret: pret, podpis: { x: tx, y: ty, tekst, kotwica: dx / h > 0.5 ? 'start' as const : dx / h < -0.5 ? 'end' as const : 'middle' as const } }];
    });

    return { pret: p.id, d, os: pret, krzywe: [krzywa], przyLinii: gotowe };
  });

  return rozstaw(wykresy, stoja);
}

const NAJKROTSZY_Z_PODPISAMI_PX = 40;

const NAJBLIZEJ_WEZLA_PX = 14;

const odstepOdWezla = (tekst: string, poziomo: number): number => Math.max(NAJBLIZEJ_WEZLA_PX, Math.abs(poziomo) * (szerokoscTekstu(tekst, PISMO) / 2 + 6));

interface WykresZLiniami {
  pret: string;
  d: string;
  os: OdcinekRysunku;
  krzywe: readonly Float64Array[];
  przyLinii: readonly PodpisPrzyLinii[];
}

function rozstaw(wykresy: readonly WykresZLiniami[], stoja: readonly PodpisWMiejscu[] = []): WykresNaPrecie[] {
  const miejsca = rozstawObokLinii(wykresy.flatMap((w) => w.przyLinii), wykresy.map((w) => w.os), odcinkiKrzywych(wykresy.flatMap((w) => w.krzywe)), stoja);

  return wykresy.map(({ pret, d, przyLinii }) => ({ pret, d, podpisy: przyLinii.flatMap((q) => miejsca.get(q.podpis) ?? []) }));
}

const f = (v: number): number => Math.round(v * 10) / 10;

/** Miejsce na pręcie i na krzywej: stopa na osi pręta, szczyt na wykresie, px. Wykres i kursor pytają o to samo. */
export interface NaKrzywej {
  stopa: Px;
  szczyt: Px;
}

/** Ile px ma jednostka siły i w którą stronę pręta rośnie wykres. Moment leży po stronie rozciąganej. */
export function ukladPreta(u: Uklad, k: Kamera, nr: number, co: Wielkosc, naj: number, wysokosc: number): { L: number; punkt: (x: number, v: number) => NaKrzywej; wPoprzek: Px } {
  const p = u.prety[nr]!;
  const [A, B] = konce(u, p);
  const { L, osie } = osiePreta(A, B, p.obrot);
  const os = wiersz(osie, 1);
  const [ex, ey] = rzutKierunku({ ...k, s: 1 }, { x: os[0], y: os[1], z: os[2] });
  const znak = co === 'M' ? -1 : 1;
  const E = rzut(k);

  return {
    L, wPoprzek: [ex * znak, ey * znak],
    punkt: (x, v) => { const [px, py] = E(miedzy(A, B, x / L)); const h = naj > 0 ? (znak * v * wysokosc) / naj : 0;

 return { stopa: [px, py], szczyt: [px + ex * h, py + ey * h] }; },
  };
}

interface ObwiedniaNaRysunku {
  id: string;
  L: number;
  konce: readonly [Punkt, Punkt];
  wPoprzek: Punkt;
  sam: boolean;
  krzywe: readonly [Krzywa, Krzywa];
  wartosci: readonly Wartosc[];
}

function pretObwiedni(u: Uklad, o: Obwiednie, nr: number, co: Wielkosc): ObwiedniaNaRysunku {
  const p = u.prety[nr]!;
  const [A, B] = konce(u, p);
  const { L, osie } = osiePreta(A, B, p.obrot);
  const os = wiersz(osie, 1);
  const znak = co === 'M' ? -1 : 1;
  const { x, sily } = o.prety[nr]!;
  const krzywa = (t: ArrayLike<number>) => krzywaPreta(A, B, L, x, (i) => znak * t[i]!);

  return {
    id: p.id, L, konce: [A, B], wPoprzek: { x: os[0], y: os[1], z: os[2] }, sam: ciagPreta(u, p.id).length === 1,
    krzywe: [krzywa(sily[co]!.max), krzywa(sily[co]!.min)],
    wartosci: o.podpisy[co].filter((q) => q.nr === nr).map((q) => ({
      x: q.x, naOsi: miedzy(A, B, (co === 'N' ? L / 2 : q.x) / L), rzedna: znak * q.wartosc, waga: Math.abs(q.wartosc), tekst: bezZer(co === 'M' ? Math.abs(q.wartosc) : q.wartosc, 1),
    })),
  };
}

const pretyObwiedni = razNa((u: Uklad, o: Obwiednie, co: Wielkosc): readonly ObwiedniaNaRysunku[] => u.prety.map((_, nr) => pretObwiedni(u, o, nr, co)));

/** Obwiednia na pręcie: pole od osi do największej wartości i pole od osi do najmniejszej. */
export function obwiedniaPretow(u: Uklad, w: Obliczona, o: Obwiednie, k: Kamera, co: Wielkosc, wysokosc: number): WykresNaPrecie[] {
  const naj = Math.abs(w.naj[co].wartosc);

  if (naj < 1e-6) return [];
  const [E, naEkran, jednostkowa] = [rzut(k), rzutKrzywych(k), { ...k, s: 1 }];

  const wykresy = pretyObwiedni(u, o, co).map((p): WykresZLiniami => {
    const wPoprzek = rzutKierunku(jednostkowa, p.wPoprzek);
    const [a, b] = [E(p.konce[0]), E(miedzy(...p.konce, 1))];
    const os: OdcinekRysunku = [a, b];
    const krzywe = p.krzywe.map((krzywa) => naEkran(krzywa, wPoprzek, wysokosc, naj));
    const dlugosc = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const wzdluz: Px = [(b[0] - a[0]) / dlugosc, (b[1] - a[1]) / dlugosc];
    const odKtorej = dlugosc < NAJKROTSZY_Z_PODPISAMI_PX && p.sam ? (1 - 1e-9) * naj : NIEWIDOCZNE * naj;

    const przyLinii = p.wartosci.filter((q) => q.waga >= odKtorej).map(({ x, naOsi, rzedna, waga, tekst }): PodpisPrzyLinii => {
      const stopa = E(naOsi);
      const wPx = (rzedna * wysokosc) / naj;
      const szczyt: Px = [stopa[0] + wPoprzek[0] * wPx, stopa[1] + wPoprzek[1] * wPx];
      const [dx, dy] = [szczyt[0] - stopa[0], szczyt[1] - stopa[1]];
      const h = Math.hypot(dx, dy) || 1;
      const odWezla = odstepOdWezla(tekst, wzdluz[0]);
      const cofnij = co === 'N' ? 0 : x < 1e-6 ? odWezla : x > p.L - 1e-6 ? -odWezla : 0;

      return {
        waga, naZewnatrz: [dx / h, dy / h], wzdluz, naOsi: stopa, swojPret: os,
        podpis: {
          x: szczyt[0] + (dx / h) * 11 + wzdluz[0] * cofnij, y: szczyt[1] + (dy / h) * 11 + wzdluz[1] * cofnij + 4,
          tekst, kotwica: dx / h > 0.5 ? 'start' : dx / h < -0.5 ? 'end' : 'middle',
        },
      };
    });

    return { pret: p.id, d: krzywe.map((krzywa) => poleWykresu(a, krzywa, b)).join(''), os, krzywe, przyLinii };
  });

  return rozstaw(wykresy);
}

/** W ramie przestrzennej pręt zgina się w dwóch płaszczyznach. Rysujemy tę, w której bardziej. */
function wPlaszczyznie(w: Obliczona, nr: number, co: Wielkosc): Skladowa {
  if (co === 'N') return 'N';
  const [pion, bok]: [Skladowa, Skladowa] = co === 'M' ? ['M', 'Mbok'] : ['V', 'Vbok'];

  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s);

 return Math.max(-min.wartosc, max.wartosc); };

  return naj(bok) > 1.05 * naj(pion) ? bok : pion;
}

/** Trzy siły zaznaczonego pręta, każda największa na jego długości. */
export function silyPreta(w: Obliczona, nr: number): Record<Wielkosc, Najwieksza['wartosc']> {
  if (w.obwiednia) {
    const s = w.obwiednia.skrajne[nr]!;
    const wieksza = (q: Wielkosc) => (Math.abs(s[q].min) > Math.abs(s[q].max) ? s[q].min : s[q].max);

    return { M: Math.abs(wieksza('M')), V: Math.abs(wieksza('V')), N: wieksza('N') };
  }

  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s);

 return Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.wartosc : max.wartosc; };

  return { M: Math.abs(naj(wPlaszczyznie(w, nr, 'M'))), V: Math.abs(naj(wPlaszczyznie(w, nr, 'V'))), N: naj('N') };
}
