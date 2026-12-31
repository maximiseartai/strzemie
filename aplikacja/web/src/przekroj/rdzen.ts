/** Rdzeń na rysunku: skala, miejsce siły, prosta przez całe pole i liczby do tabeli. Czysta geometria, bez Reacta. */
import { charakterystyki, type Geometria, type OsZerowa, type PrzekrojSprezysty, type Punkt } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { utworzRzut, type Rzut } from './uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Miejsce wokół przekroju: na liczby przy narożach i na siłę, która wychodzi poza beton, px. */
const MARGINES = { x: 52, y: 32 } as const;
const NAJWYZEJ = 220;

export interface PoleRysunku extends Rzut {
  szerokosc: number;
  wysokosc: number;
}

/** Cały przekrój w skali, także z szeroką półką: rdzeń zależy od wszystkich naroży, więc niczego nie urywamy. */
export function utworzPole({ h, szerokoscCalkowita: { od, do: dokad } }: Pick<Geometria, 'h' | 'szerokoscCalkowita'>, szerokosc: number, najwyzej: number = NAJWYZEJ): PoleRysunku {
  const skala = Math.min((szerokosc - 2 * MARGINES.x) / (dokad - od), najwyzej / h);
  const wysokosc = Math.round(h * skala) + 2 * MARGINES.y;
  return { ...utworzRzut({ skala, x0: szerokosc / 2 + ((od + dokad) / 2) * skala, dol: wysokosc - MARGINES.y }), szerokosc, wysokosc };
}

/** Mimośród: o ile siła jest przesunięta od środka ciężkości, mm. Dodatni w prawo na rysunku i w górę. */
export interface Mimosrod {
  wBok: number;
  wGore: number;
}

/** Na rysunku dodatnie z leży po lewej, a czytający liczy w prawo. */
export const punktSilyNaPrzekroju = ({ yc, zc }: Pick<PrzekrojSprezysty, 'yc' | 'zc'>, e: Mimosrod): Punkt => ({ y: yc + e.wGore, z: zc - e.wBok });
export const mimosrodPunktu = ({ yc, zc }: Pick<PrzekrojSprezysty, 'yc' | 'zc'>, p: Punkt): Mimosrod => ({ wBok: zc - p.z || 0, wGore: p.y - yc || 0 });

/** Tyle pikseli od osi siła przeskakuje na nią, bo dokładnie na osi najłatwiej porównać rysunek z wzorem. */
const PRZYCIAGANIE = 5;

/** Mimośród w miejscu wskazanym na rysunku, px. Zostaje w polu rysunku i ma pełne milimetry. @param dokladnie bez przyciągania do osi */
export function mimosrodZEkranu(p: Pick<PrzekrojSprezysty, 'yc' | 'zc'>, pole: PoleRysunku, x: number, y: number, dokladnie: boolean): Mimosrod {
  const [x0, y0] = [pole.z(p.zc), pole.y(p.yc)];
  const wPolu = (v: number, max: number) => Math.min(Math.max(v, 8), max - 8);
  const mm = (px: number) => (!dokladnie && Math.abs(px) <= PRZYCIAGANIE ? 0 : Math.round(px / pole.skala)) || 0;
  return { wBok: mm(wPolu(x, pole.szerokosc) - x0), wGore: mm(y0 - wPolu(y, pole.wysokosc)) };
}

/** Miejsce siły na rysunku. Gdy leży za daleko, zostaje na brzegu pola, w tym samym kierunku od środka. */
export function miejsceSily(p: Pick<PrzekrojSprezysty, 'yc' | 'zc'>, pole: PoleRysunku, e: Mimosrod): { x: number; y: number; poza: boolean } {
  const [x0, y0] = [pole.z(p.zc), pole.y(p.yc)];
  const [dx, dy] = [e.wBok * pole.skala, -e.wGore * pole.skala];
  const doBrzegu = (d: number, od: number, max: number) => (d > 0 ? (max - 12 - od) / d : d < 0 ? (12 - od) / d : Infinity);
  const t = Math.min(1, doBrzegu(dx, x0, pole.szerokosc), doBrzegu(dy, y0, pole.wysokosc));
  return { x: x0 + dx * t, y: y0 + dy * t, poza: t < 1 };
}

/** Od czego zaczyna się oglądanie: siła na osi, w połowie drogi od środka do brzegu rdzenia. Wszystko jest ściskane, ale już nierówno. */
export const mimosrodNaStart = (p: PrzekrojSprezysty, rdzen: readonly Punkt[]): Mimosrod =>
  ({ wBok: 0, wGore: Math.max(Math.round((Math.max(...rdzen.map((q) => q.y)) - p.yc) / 10) * 5, 1) });

/** Okrągła siła, od której beton ma w środku około 5 MPa, kN. */
export function silaNaStart(A: number): number {
  const dokladnie = (5 * A) / 1000;
  const rzad = 10 ** Math.floor(Math.log10(dokladnie));
  return ([5, 2, 1].find((v) => v * rzad <= dokladnie) ?? 1) * rzad;
}

export type Odcinek = readonly [x1: number, y1: number, x2: number, y2: number];

/** Część prostej, która mieści się w polu rysunku, od lewej. null = cała leży poza nim. */
export function prostaWPolu(punkt: { x: number; y: number }, kat: number, { szerokosc, wysokosc }: Pick<PoleRysunku, 'szerokosc' | 'wysokosc'>): Odcinek | null {
  const [kx, ky] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180)];
  let [od, dokad] = [-Infinity, Infinity];
  for (const [p, k, max] of [[punkt.x, kx, szerokosc], [punkt.y, ky, wysokosc]] as const) {
    if (Math.abs(k) < 1e-9) {
      if (p < 0 || p > max) return null;
      continue;
    }
    const [a, b] = [-p / k, (max - p) / k];
    od = Math.max(od, Math.min(a, b));
    dokad = Math.min(dokad, Math.max(a, b));
  }
  if (od >= dokad) return null;
  const konce = [od, dokad].map((t) => [punkt.x + kx * t, punkt.y + ky * t] as const).sort((a, b) => a[0] - b[0]);
  return [...wymagane(konce[0], 'koniec'), ...wymagane(konce[1], 'koniec')];
}

/** Oś obojętna na rysunku. Dodatni kąt wznosi się ku dodatniemu z, czyli w lewo. */
export const osWPolu = ({ punkt, kat }: OsZerowa, pole: PoleRysunku): Odcinek | null => prostaWPolu({ x: pole.z(punkt.z), y: pole.y(punkt.y) }, kat, pole);

export interface Prostokat {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Prostokąt tekstu, którego środek linii bazowej stoi w (x, y). */
export function ramkaTekstu(tekst: string, x: number, y: number, kotwica: 'start' | 'middle' | 'end' = 'middle'): Prostokat {
  const w = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - w : x - w / 2;
  return { x0, y0: y - 11, x1: x0 + w, y1: y + 4 };
}

const wspolne = (a: Prostokat, b: Prostokat): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Miejsce podpisu przy prostej. Sprawdza kolejne punkty od końców do środka, po obu stronach, i bierze pierwszy, w którym podpis niczego
 * nie zasłania. Gdy takiego nie ma, wolno mu wejść na beton, ale nie na `wazne`.
 */
export function miejscePodpisu(tekst: string, [x1, y1, x2, y2]: Odcinek, pole: Pick<PoleRysunku, 'szerokosc' | 'wysokosc'>, beton: Prostokat, wazne: readonly Prostokat[]): { x: number; y: number } {
  const dl = Math.hypot(x2 - x1, y2 - y1) || 1;
  const pol = szerokoscTekstu(tekst, PISMO) / 2;
  // O tyle odsuwamy środek podpisu w poprzek prostej, żeby cały stał po jednej jej stronie.
  const [nx, ny] = [-(y2 - y1) / dl, (x2 - x1) / dl];
  const odsuniecie = Math.abs(nx) * (pol + 4) + Math.abs(ny) * 11;
  const kandydaci = [0, 1, 0.1, 0.9, 0.2, 0.8, 0.3, 0.7, 0.4, 0.6, 0.5].flatMap((t) => [-1, 1].map((strona) => {
    const x = Math.min(Math.max(x1 + (x2 - x1) * t + nx * strona * odsuniecie, pol + 2), pole.szerokosc - pol - 2);
    const y = Math.min(Math.max(y1 + (y2 - y1) * t + ny * strona * odsuniecie + 4, 12), pole.wysokosc - 5);
    const ramka = ramkaTekstu(tekst, x, y);
    // Przycięty do pola podpis mógł wejść na samą prostą.
    const odProstej = Math.abs((x - x1) * nx + (y - 4 - y1) * ny);
    return { x, y, koszt: (wazne.some((w) => wspolne(w, ramka)) ? 4 : 0) + (odProstej < odsuniecie - 3 ? 2 : 0) + (wspolne(beton, ramka) ? 1 : 0) };
  }));
  return kandydaci.reduce((a, b) => (b.koszt < a.koszt ? b : a));
}

/** Naprężenie poniżej zaokrąglenia na ekranie nie jest ani ściskaniem, ani rozciąganiem. */
const ZERO = 0.05;

/** Jedno zdanie pod rysunkiem. @param fctm średnia wytrzymałość betonu na rozciąganie, MPa */
export function opisNaprezen({ min, max }: { min: number; max: number }, fctm: number): string {
  if (max < ZERO && min > -ZERO) return 'Bez siły nie ma naprężeń.';
  if (max < ZERO) return 'Cały przekrój jest ściskany.';
  if (max > fctm) return 'Rozciągany beton pęknie.';
  return min > -ZERO ? 'Cały przekrój jest rozciągany.' : 'Część przekroju jest rozciągana.';
}

export interface WierszCharakterystyk {
  nazwa: string;
  /** Litera i indeks. Dwie, gdy wartości są dwie: przy zginaniu w pionie i w bok. */
  symbole: readonly (readonly [string, string])[];
  opis: string;
  wartosci: readonly string[];
  jednostka: string;
}

/** Charakterystyki do tabeli, w centymetrach jak w tablicach. Przekrój bez osi symetrii dostaje też momenty główne. */
export function wierszeCharakterystyk(p: PrzekrojSprezysty, S: number | null): WierszCharakterystyk[] {
  const c = charakterystyki(p);
  const cm = (v: number, potega: number, miejsca = 0) => zapis(v / 10 ** potega, miejsca);
  const dwie = (litera: string) => [[litera, 'y'], [litera, 'z']] as const;
  return [
    { nazwa: 'Pole', symbole: [['A', '']], opis: 'Pole przekroju. Siła podzielona przez nie to naprężenie średnie.', wartosci: [cm(p.A, 2)], jednostka: 'cm²' },
    { nazwa: 'Środek ciężkości', symbole: [['z', 'c']], opis: 'Wysokość środka ciężkości nad spodem. Siła przyłożona w tym punkcie działa na cały przekrój jednakowo.', wartosci: [cm(p.yc, 1, 1)], jednostka: 'cm' },
    { nazwa: 'Moment bezwładności', symbole: dwie('I'), opis: 'Mówi, jak trudno wygiąć taki kształt. Rośnie z sześcianem wysokości, dlatego belka stoi, a nie leży.', wartosci: [cm(p.I, 4), cm(p.Ibok, 4)], jednostka: 'cm⁴' },
    ...(Math.abs(p.D) > 1e-6 * p.I ? [{
      nazwa: 'Największy moment główny', symbole: [['I', '1']] as const, wartosci: [cm(c.I1, 4)], jednostka: 'cm⁴',
      opis: `Największy moment bezwładności tego kształtu. Jego oś jest obrócona o ${zapis(Math.abs(c.kat), 1)}° od poziomu, bo przekrój nie ma osi symetrii.`,
    }, {
      nazwa: 'Najmniejszy moment główny', symbole: [['I', '2']] as const, wartosci: [cm(c.I2, 4)], jednostka: 'cm⁴',
      opis: 'Najmniejszy moment bezwładności. W tę stronę kształt zgina się najłatwiej.',
    }] : []),
    { nazwa: 'Promień bezwładności', symbole: dwie('i'), opis: 'Pierwiastek z momentu bezwładności podzielonego przez pole. Od niego zależy wielkość rdzenia.', wartosci: [cm(Math.sqrt(p.I / p.A), 1, 1), cm(Math.sqrt(p.Ibok / p.A), 1, 1)], jednostka: 'cm' },
    {
      nazwa: 'Wskaźnik wytrzymałości', symbole: dwie('W'), opis: 'Moment podzielony przez niego daje naprężenie na krawędzi najdalszej od środka, dopóki beton nie pęknie.',
      wartosci: [cm(Math.min(c.W.gora, c.W.dol), 3), cm(Math.min(c.W.lewa, c.W.prawa), 3)], jednostka: 'cm³',
    },
    ...(S === null ? [] : [{ nazwa: 'Moment statyczny', symbole: [['S', 'y']] as const, opis: 'Pole części nad środkiem ciężkości razy jej odległość od niego. Od niego zależy naprężenie styczne.', wartosci: [cm(S, 3)], jednostka: 'cm³' }]),
  ];
}

/** Do nazwy rysunku dla czytnika. */
export const opisMimosrodu = ({ wBok, wGore }: Mimosrod): string => {
  const w = (v: number, plus: string, minus: string) => (v === 0 ? null : `${zapis(Math.abs(v), 0)} mm ${v > 0 ? plus : minus}`);
  return [w(wBok, 'w prawo', 'w lewo'), w(wGore, 'w górę', 'w dół')].filter((v) => v !== null).join(' i ') || 'w środku ciężkości';
};

/** Na przykład „(5,0; 0,0), (0,0; 8,3)”, w centymetrach. */
export const wspolrzedneRdzenia = (p: PrzekrojSprezysty, rdzen: readonly Punkt[]): string =>
  rdzen.map((q) => mimosrodPunktu(p, q)).map((e) => `(${zapis(e.wBok / 10, 1)}; ${zapis(e.wGore / 10, 1)})`).join(', ');
