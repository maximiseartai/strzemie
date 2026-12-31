/** Wykres sił narysowany na pręcie. Moment leży po stronie rozciąganej, tak jak na zajęciach. */
import { ciagPreta, osiePreta, przedzialyPreta, skrajne, wartosc, wiersz, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
import { PISMO, rozstawPodpisy, szerokoscTekstu, type PodpisWMiejscu, poleNachodzi, poleTekstu, type PoleTekstu } from '../ui/etykiety.ts';
import { rzut, rzutKierunku, type Kamera, type Px } from '../kamera/rzut.ts';
import { jestKratownica, konce, miedzy } from './model.ts';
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

const NA_PRZEDZIAL = 12;
/** Mniejszych wartości nie podpisujemy, bo na wykresie i tak ich nie widać. */
const NIEWIDOCZNE = 0.02;

/**
 * @param wysokosc największa rzędna, px
 * @param podpisy `najwieksza` na każdym pręcie albo `wszystkie`, czyli też na końcach
 */
export function wykresPretow(u: Uklad, w: Obliczona, k: Kamera, co: Wielkosc, wysokosc: number, podpisy: 'najwieksza' | 'wszystkie'): WykresNaPrecie[] {
  const naj = Math.abs(w.naj[co].wartosc);
  if (naj < 1e-6) return [];
  const E = rzut(k);
  const wykresy = u.prety.map((p, nr): WykresNaPrecie & { wagi: number[] } => {
    const [A, B] = konce(u, p);
    const { L, osie } = osiePreta(A, B, p.obrot);
    const skladowa = wPlaszczyznie(w, nr, co);
    const os = wiersz(osie, skladowa === 'M' || skladowa === 'V' || skladowa === 'N' ? 1 : 2);
    const [ex, ey] = rzutKierunku({ ...k, s: 1 }, { x: os[0], y: os[1], z: os[2] });
    // Dodatni moment rozciąga dół przekroju, a w bok stronę patrzącego.
    const znak = skladowa === 'M' ? -1 : 1;
    const punkt = (x: number, v: number): [Px, Px] => {
      const [px, py] = E(miedzy(A, B, x / L));
      const h = (znak * v * wysokosc) / naj;
      return [[px, py], [px + ex * h, py + ey * h]];
    };
    const odcinki = przedzialyPreta(w.policzony, w.teraz, nr, skladowa);
    const linia = odcinki.flatMap((q) => Array.from({ length: NA_PRZEDZIAL + 1 }, (_, i) => { const t = ((q.do - q.od) * i) / NA_PRZEDZIAL; return punkt(q.od + t, wartosc(q.a, t))[1]; }));
    const [poczatek, koniec] = [punkt(0, 0)[0], punkt(L, 0)[0]];
    const d = `M${[poczatek, ...linia, koniec].map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
    const dlugosc = Math.hypot(koniec[0] - poczatek[0], koniec[1] - poczatek[1]);
    const { min, max } = skrajne(w.policzony, w.teraz, nr, skladowa);
    const naj1 = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min : max;

    if (p.praca === 'osiowa' && co === 'N' && Math.abs(naj1.wartosc) >= NIEWIDOCZNE * naj) {
      const [x, y] = E(miedzy(A, B, 0.5));

      return { pret: p.id, d, podpisy: [{ x, y: y + 4, tekst: bezZer(naj1.wartosc, 1), kotwica: 'middle' }], wagi: [Math.abs(naj1.wartosc)] };
    }

    if (dlugosc < NAJKROTSZY_Z_PODPISAMI_PX) return { pret: p.id, d, podpisy: [], wagi: [] };
    const [q0, qn] = [odcinki[0]!, odcinki.at(-1)!];
    // Stała wartość ma jeden podpis, w połowie pręta.
    const stala = max.wartosc - min.wartosc < 0.01 * naj;
    const kandydaci = stala ? [{ x: L / 2, wartosc: naj1.wartosc }] : podpisy === 'najwieksza' ? [naj1] : [naj1, { x: 0, wartosc: wartosc(q0.a, 0) }, { x: L, wartosc: wartosc(qn.a, qn.do - qn.od) }, naj1 === min ? max : min];
    const zajete: Px[] = [];
    const gotowe = kandydaci.flatMap(({ x, wartosc: v }) => {
        if (Math.abs(v) < NIEWIDOCZNE * naj) return [];
        const [stopa, szczyt] = punkt(x, v);
        const [dx, dy] = [szczyt[0] - stopa[0], szczyt[1] - stopa[1]];
        const h = Math.hypot(dx, dy) || 1;
        // Na końcu pręta podpis odsuwa się od węzła, żeby dwa pręty z jednego naroża nie pisały w tym samym miejscu.
        const [wx, wy] = [(koniec[0] - poczatek[0]) / dlugosc, (koniec[1] - poczatek[1]) / dlugosc];
        const tekst = bezZer(co === 'M' ? Math.abs(v) : v, 1);
        const odWezla = odstepOdWezla(tekst, wx);
        const cofnij = x < 1e-6 ? odWezla : x > L - 1e-6 ? -odWezla : 0;
        const [tx, ty] = [szczyt[0] + (dx / h) * 11 + wx * cofnij, szczyt[1] + (dy / h) * 11 + wy * cofnij + 4];
        if (zajete.some(([a, b]) => Math.abs(a - tx) < 36 && Math.abs(b - ty) < 15)) return [];
        zajete.push([tx, ty]);
        // Strona wykresu momentu mówi, co jest rozciągane, więc znak byłby drugi raz tym samym.
        return [{ waga: Math.abs(v), podpis: { x: tx, y: ty, tekst, kotwica: dx / h > 0.5 ? 'start' as const : dx / h < -0.5 ? 'end' as const : 'middle' as const } }];
      });
    return { pret: p.id, d, podpisy: gotowe.map((g) => g.podpis), wagi: gotowe.map((g) => g.waga) };
  });
  return jestKratownica(u) && co === 'N' ? najwiekszeNaPretach(wykresy) : rozstaw(wykresy);
}

const ODSTEP_W_KRATOWNICY_PX = 3;

function najwiekszeNaPretach(wykresy: readonly (WykresNaPrecie & { wagi: number[] })[]): WykresNaPrecie[] {
  const zajete: PoleTekstu[] = [];
  const zostaja = new Set<string>();

  for (const { pret, podpisy: [podpis] } of wykresy.toSorted((a, b) => (b.wagi[0] ?? 0) - (a.wagi[0] ?? 0))) {
    if (!podpis) continue;

    const { x0, x1, y0, y1 } = poleTekstu(podpis);
    const pole = { x0: x0 - ODSTEP_W_KRATOWNICY_PX, x1: x1 + ODSTEP_W_KRATOWNICY_PX, y0, y1 };

    if (zajete.some((q) => poleNachodzi(q, pole))) continue;

    zajete.push(pole);
    zostaja.add(pret);
  }

  return wykresy.map(({ pret, d, podpisy }) => ({ pret, d, podpisy: zostaja.has(pret) ? podpisy : [] }));
}

const NAJKROTSZY_Z_PODPISAMI_PX = 40;
const NAJBLIZEJ_WEZLA_PX = 14;
const odstepOdWezla = (tekst: string, poziomo: number): number => Math.max(NAJBLIZEJ_WEZLA_PX, Math.abs(poziomo) * (szerokoscTekstu(tekst, PISMO) / 2 + 6));

function rozstaw(wykresy: readonly (WykresNaPrecie & { wagi: number[] })[]): WykresNaPrecie[] {
  const miejsca = rozstawPodpisy(wykresy.flatMap((w) => w.podpisy.map((podpis, i) => ({ podpis, waga: w.wagi[i]! }))));
  return wykresy.map(({ pret, d, podpisy }) => ({ pret, d, podpisy: podpisy.flatMap((q) => miejsca.get(q) ?? []) }));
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
    punkt: (x, v) => { const [px, py] = E(miedzy(A, B, x / L)); const h = naj > 0 ? (znak * v * wysokosc) / naj : 0; return { stopa: [px, py], szczyt: [px + ex * h, py + ey * h] }; },
  };
}

/** Obwiednia na pręcie: pole od osi do największej wartości i pole od osi do najmniejszej. */
export function obwiedniaPretow(u: Uklad, w: Obliczona, o: Obwiednie, k: Kamera, co: Wielkosc, wysokosc: number): WykresNaPrecie[] {
  const naj = Math.abs(w.naj[co].wartosc);
  if (naj < 1e-6) return [];
  const wykresy = u.prety.map((p, nr): WykresNaPrecie & { wagi: number[] } => {
    const { L, punkt } = ukladPreta(u, k, nr, co, naj, wysokosc);
    const { x, sily } = o.prety[nr]!;
    const [a, b] = [punkt(0, 0).stopa, punkt(L, 0).stopa];
    const pole = (t: ArrayLike<number>) => `M${[a, ...Array.from(x, (v, i) => punkt(v, t[i]!).szczyt), b].map(([px, py]) => `${f(px)} ${f(py)}`).join('L')}Z`;
    const dlugosc = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rygiel = ciagPreta(u, p.id);
    const odKtorej = dlugosc < NAJKROTSZY_Z_PODPISAMI_PX && rygiel.length === 1 ? (1 - 1e-9) * naj : NIEWIDOCZNE * naj;
    const swoje = o.podpisy[co].filter((q) => q.nr === nr && Math.abs(q.wartosc) >= odKtorej);
    const podpisy = swoje.map((q) => {
      const { stopa, szczyt } = punkt(co === 'N' ? L / 2 : q.x, q.wartosc);
      const [dx, dy] = [szczyt[0] - stopa[0], szczyt[1] - stopa[1]];
      const h = Math.hypot(dx, dy) || 1;
      const tekst = bezZer(co === 'M' ? Math.abs(q.wartosc) : q.wartosc, 1);
      const odWezla = odstepOdWezla(tekst, (b[0] - a[0]) / dlugosc);
      const cofnij = co === 'N' ? 0 : q.x < 1e-6 ? odWezla : q.x > L - 1e-6 ? -odWezla : 0;
      return {
        x: szczyt[0] + (dx / h) * 11 + ((b[0] - a[0]) / dlugosc) * cofnij, y: szczyt[1] + (dy / h) * 11 + ((b[1] - a[1]) / dlugosc) * cofnij + 4,
        tekst, kotwica: dx / h > 0.5 ? 'start' as const : dx / h < -0.5 ? 'end' as const : 'middle' as const,
      };
    });
    return { pret: p.id, d: pole(sily[co]!.max) + pole(sily[co]!.min), podpisy, wagi: swoje.map((q) => Math.abs(q.wartosc)) };
  });
  return rozstaw(wykresy);
}

/** W ramie przestrzennej pręt zgina się w dwóch płaszczyznach. Rysujemy tę, w której bardziej. */
function wPlaszczyznie(w: Obliczona, nr: number, co: Wielkosc): Skladowa {
  if (co === 'N') return 'N';
  const [pion, bok]: [Skladowa, Skladowa] = co === 'M' ? ['M', 'Mbok'] : ['V', 'Vbok'];
  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s); return Math.max(-min.wartosc, max.wartosc); };
  return naj(bok) > 1.05 * naj(pion) ? bok : pion;
}

/** Trzy siły zaznaczonego pręta, każda największa na jego długości. */
export function silyPreta(w: Obliczona, nr: number): Record<Wielkosc, Najwieksza['wartosc']> {
  if (w.obwiednia) {
    const s = w.obwiednia.skrajne[nr]!;
    const wieksza = (q: Wielkosc) => (Math.abs(s[q].min) > Math.abs(s[q].max) ? s[q].min : s[q].max);
    return { M: Math.abs(wieksza('M')), V: Math.abs(wieksza('V')), N: wieksza('N') };
  }
  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s); return Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.wartosc : max.wartosc; };
  return { M: Math.abs(naj(wPlaszczyznie(w, nr, 'M'))), V: Math.abs(naj(wPlaszczyznie(w, nr, 'V'))), N: naj('N') };
}
