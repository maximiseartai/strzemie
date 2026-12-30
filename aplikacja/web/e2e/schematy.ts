/**
 * Dwadzieścia układów z formularzy i rozwiązań na stronach uczelni, opisanych własnymi liczbami. Źródła i omówienie: research/24, część 3.
 * `ukladZe` składa z opisu dokument wprost, z pominięciem kodu rysowania, więc jest niezależnym wzorem dla tego, co ktoś narysuje.
 */
import { RODZAJE_PODPOR, type IdRodzajuPodpory, type Wiezy } from '@strzemie/silnik';
import { katyKierunku, OGRANICZENIA, zUklad, type ObciazenieUkladu, type Pret, type Uklad, type Wektor, type Wezel } from '@strzemie/uklady';

type XYZ = readonly [number, number, number?];
/** Węzeł albo miejsce na pręcie, w części jego długości. */
export type Gdzie = number | { pret: number; t: number };

export interface Schemat {
  nr: number;
  nazwa: string;
  zrodlo: string;
  wezly: readonly XYZ[];
  prety: readonly (readonly [number, number])[];
  /** Rodzaj, kąt przeciwnie do zegara i czy sprężyna trzyma też w bok. */
  podpory: Readonly<Record<number, readonly [IdRodzajuPodpory, number?, boolean?]>>;
  przeguby?: readonly number[];
  /** Przegub tylko na jednym pręcie, przy podanym węźle. */
  przegubyPreta?: readonly (readonly [pret: number, wezel: number])[];
  sily?: readonly (readonly [Gdzie, Wektor, number])[];
  rozlozone?: readonly (readonly [pret: number, Wektor, number])[];
  momenty?: readonly (readonly [wezel: number, number])[];
  kratownica?: true;
  /** Pręty 300 × 300. Pozostałe mają 300 × 500. Brak = typ wynika z tego, czy pręt jest pionowy. */
  cienkie?: readonly number[];
  /** Węzły, w których pręty leżą na sobie, a nie są połączone. */
  naSobie?: readonly number[];
  /** Reakcje podane w źródle, kN: w prawo i w górę. */
  reakcje?: Readonly<Record<number, { x?: number; y?: number }>>;
  /** O ile wynik może różnić się od źródła. W łuku pręty są proste, więc liczby są tylko bliskie. */
  tolerancja?: number;
}

const [DOL, GORA, LEWO, PRAWO]: Wektor[] = [[0, -1, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0]];
const ciag = (n: number) => Array.from({ length: n - 1 }, (_, i) => [i, i + 1] as const);
const LUK = Array.from({ length: 9 }, (_, i): XYZ => {
  const [x, r] = [(14 * i) / 8, 8.125];
  return [x, Math.round(100 * (Math.sqrt(r * r - (x - 7) ** 2) - (r - 4))) / 100];
});
const [NP, PP, UT, SP]: IdRodzajuPodpory[] = ['przegubowaNieprzesuwna', 'przegubowaPrzesuwna', 'utwierdzenie', 'sprezysta'];

const LITEWKA_1 = 'https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-01.pdf';
const LITEWKA_2 = 'https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-02.pdf';
const LITEWKA_MGR = 'https://przemyslaw.litewka.pracownik.put.poznan.pl/proj2_01_mpk.pdf';
const GAWECKI = 'https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf';
const NYSA = 'https://www.dbc.wroc.pl/Content/14906/Zdanowicz_Mechanika_budowli.pdf';
const KRATY = 'http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_05_kraty.pdf';

export const SCHEMATY: readonly Schemat[] = [
  { nr: 1, nazwa: 'Belka przegubowa z utwierdzeniem', zrodlo: GAWECKI, wezly: [[0, 0], [3, 0], [4.5, 0], [6, 0], [7.5, 0], [9.5, 0], [11.5, 0], [14.5, 0]], prety: ciag(8), podpory: { 0: [PP!], 3: [PP!], 7: [UT!] }, przeguby: [4, 6],
    rozlozone: [[0, DOL!, 20]], sily: [[0, LEWO!, 30], [5, DOL!, 32], [6, GORA!, 45]], momenty: [[2, -12]], reakcje: { 0: { y: 43 }, 3: { y: 33 }, 7: { x: 30, y: -29 } } },
  { nr: 2, nazwa: 'Belka czteroprzęsłowa z przegubem i dwiema sztywnościami', zrodlo: LITEWKA_2, wezly: [[0, 0], [5, 0], [9, 0], [13, 0], [18, 0]], prety: ciag(5), cienkie: [0, 1], podpory: { 0: [PP!], 1: [PP!], 3: [PP!], 4: [UT!] }, przeguby: [2],
    rozlozone: [[0, DOL!, 10], [1, DOL!, 10]], sily: [[{ pret: 3, t: 0.5 }, DOL!, 30]] },
  { nr: 3, nazwa: 'Rygiel z przegubem na ukośnym słupie', zrodlo: LITEWKA_1, wezly: [[0, 5], [2, 5], [3.5, 5], [8, 5], [6, 0]], prety: [[0, 1], [1, 2], [2, 3], [2, 4]], podpory: { 0: [PP!], 4: [UT!] }, przeguby: [1], rozlozone: [[2, DOL!, 8]], sily: [[{ pret: 0, t: 0.5 }, DOL!, 12]] },
  { nr: 4, nazwa: 'Rama z przegubem i podporą w bok', zrodlo: LITEWKA_1, wezly: [[0, 5], [3, 5], [5, 5], [8, 5], [8, 0], [1.5, 0]], prety: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5]], podpory: { 5: [UT!], 4: [PP!, 90] }, przeguby: [2],
    rozlozone: [[1, DOL!, 10], [2, DOL!, 10]], sily: [[0, DOL!, 15]] },
  { nr: 5, nazwa: 'Rama z łamanym ryglem i przegubem', zrodlo: LITEWKA_1, wezly: [[0, 0], [0, 4], [4, 4], [8, 5.5], [10, 6.25], [8, 0]], prety: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5]], podpory: { 0: [NP!], 5: [NP!] }, przeguby: [2],
    rozlozone: [[1, DOL!, 10]], sily: [[4, DOL!, 12], [1, PRAWO!, 8]] },
  { nr: 6, nazwa: 'Rama schodkowa, dwie sztywności', zrodlo: LITEWKA_2, wezly: [[0, 4], [3, 4], [6, 6], [9, 6], [3, 0]], prety: [[0, 1], [1, 2], [2, 3], [1, 4]], cienkie: [1, 3], podpory: { 0: [UT!], 4: [NP!], 3: [PP!] }, rozlozone: [[2, DOL!, 12]], sily: [[{ pret: 0, t: 0.5 }, DOL!, 20]] },
  { nr: 7, nazwa: 'Rama z dachem dwuspadowym i wspornikiem', zrodlo: LITEWKA_2, wezly: [[0, 4], [2, 4], [2, 0], [6, 6], [10, 4], [10, 0]], prety: [[0, 1], [2, 1], [1, 3], [3, 4], [4, 5]], podpory: { 2: [UT!], 5: [UT!] },
    rozlozone: [[2, DOL!, 8], [3, DOL!, 8]], sily: [[0, DOL!, 10], [4, LEWO!, 12]] },
  { nr: 8, nazwa: 'Rama z ukośnym słupem i dwoma wspornikami', zrodlo: NYSA, wezly: [[0, 0], [4.5, 6], [0, 6], [10, 6], [12, 6], [10, 2]], prety: [[0, 1], [2, 1], [1, 3], [3, 4], [5, 3]], podpory: { 0: [PP!], 5: [NP!] },
    rozlozone: [[1, DOL!, 15], [2, DOL!, 15], [3, DOL!, 15]], sily: [[{ pret: 0, t: 0.5 }, LEWO!, 30]], momenty: [[4, 10]], reakcje: { 0: { y: 74 }, 5: { x: 30, y: 106 } } },
  { nr: 9, nazwa: 'Rama z zastrzałem na sprężynie', zrodlo: LITEWKA_MGR, wezly: [[0, 0], [2, 4], [2, 0], [7, 4], [7, 0]], prety: [[0, 1], [2, 1], [1, 3], [3, 4]], cienkie: [1, 3], podpory: { 0: [SP!, 0, true], 2: [UT!], 4: [UT!] }, przegubyPreta: [[2, 1]], rozlozone: [[2, DOL!, 12]], sily: [[3, LEWO!, 10]] },
  { nr: 10, nazwa: 'Rama z ryglem na sprężynie', zrodlo: LITEWKA_MGR, wezly: [[0, 0], [2, 4], [4, 4], [7, 4], [4, 0]], prety: [[0, 1], [1, 2], [2, 3], [2, 4]], cienkie: [0, 3], podpory: { 0: [UT!], 4: [UT!], 3: [SP!] }, przeguby: [1], rozlozone: [[1, DOL!, 10], [2, DOL!, 10]], sily: [[1, PRAWO!, 20]] },
  { nr: 11, nazwa: 'Rama piętrowa na boku', zrodlo: LITEWKA_MGR, wezly: [[0, 4], [6, 4], [6, 2], [0, 2], [6, 0]], prety: [[0, 1], [1, 2], [3, 2], [2, 4]], podpory: { 0: [UT!], 3: [SP!], 4: [UT!] }, przeguby: [1], rozlozone: [[0, DOL!, 8]], sily: [[{ pret: 2, t: 0.5 }, DOL!, 16]] },
  { nr: 12, nazwa: 'Rama z zastrzałem na jednostronnym przegubie', zrodlo: LITEWKA_MGR, wezly: [[0, 4], [3, 4], [7, 4], [7, 0], [3, 0]], prety: [[0, 1], [1, 2], [2, 3], [4, 2]], cienkie: [2, 3], podpory: { 0: [UT!], 1: [PP!], 3: [UT!], 4: [SP!, 0, true] }, przegubyPreta: [[3, 2]], rozlozone: [[1, DOL!, 10]], sily: [[2, LEWO!, 15]] },
  { nr: 13, nazwa: 'Kratownica z opadającym pasem i podporą w środku', zrodlo: LITEWKA_1, kratownica: true, wezly: [[0, 0], [2, 0], [4, 0], [6, 0], [0, 2.1], [2, 1.8], [4, 1.5], [6, 1.2]],
    prety: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3], [3, 7]], podpory: { 0: [NP!], 2: [PP!] }, sily: [[4, DOL!, 10], [5, DOL!, 20], [6, DOL!, 20], [7, DOL!, 10]] },
  { nr: 14, nazwa: 'Kratownica z samych trójkątów', zrodlo: KRATY, kratownica: true, wezly: [[0, 0], [2, 0], [4, 0], [6, 0], [1, 2], [3, 2], [5, 2]], prety: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3]], podpory: { 0: [NP!], 3: [PP!] },
    sily: [[4, DOL!, 15], [5, DOL!, 15], [6, DOL!, 15]] },
  { nr: 15, nazwa: 'Kratownica z krzyżulcami K', zrodlo: KRATY, kratownica: true, wezly: [[0, 0], [2, 0], [4, 0], [6, 0], [0, 1.5], [2, 1.5], [6, 1.5], [0, 3], [2, 3], [4, 3], [6, 3]],
    prety: [[0, 1], [1, 2], [2, 3], [7, 8], [8, 9], [9, 10], [0, 4], [4, 7], [1, 5], [5, 8], [2, 9], [3, 6], [6, 10], [4, 1], [4, 8], [5, 2], [5, 9], [6, 2], [6, 9]], podpory: { 0: [NP!], 3: [PP!] }, sily: [[7, DOL!, 10], [8, DOL!, 20], [9, DOL!, 20], [10, DOL!, 10]] },
  { nr: 16, nazwa: 'Kratownica do metody Rittera', zrodlo: GAWECKI, kratownica: true, wezly: [[0, 0], [3, 1.5], [6, 3], [9, 3], [9, 0], [6, 0], [3, 0]], prety: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 4], [6, 5], [0, 6], [1, 6], [1, 5], [2, 5], [2, 4]], podpory: { 0: [NP!], 4: [PP!] },
    sily: [[1, LEWO!, 20], [5, DOL!, 50]], reakcje: { 0: { x: 20, y: 20 }, 4: { y: 30 } } },
  { nr: 17, nazwa: 'Łuk trójprzegubowy z ośmiu prętów', zrodlo: NYSA, wezly: LUK, prety: ciag(9), podpory: { 0: [NP!], 8: [NP!] }, przeguby: [4], cienkie: [], rozlozone: [[4, DOL!, 5], [5, DOL!, 5], [6, DOL!, 5], [7, DOL!, 5]], sily: [[{ pret: 2, t: 0.857 }, DOL!, 15]],
    reakcje: { 0: { x: 24.69, y: 18.39 }, 8: { x: -24.69, y: 31.61 } }, tolerancja: 1.6 },
  { nr: 18, nazwa: 'Ruszt z trzech belek leżących na sobie', zrodlo: 'research/24, źródło [zuk]', wezly: [[0, 0, -3], [2, 0, -3], [4, 0, -3], [6, 0, -3], [2, 0, 0], [2, 0, -6], [4, 0, 0], [4, 0, -6]], prety: [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5], [6, 2], [2, 7]], naSobie: [1, 2],
    podpory: { 0: [NP!], 3: [UT!], 4: [NP!], 5: [NP!], 6: [NP!], 7: [NP!] }, rozlozone: [[5, DOL!, 10]], sily: [[{ pret: 4, t: 0.5 }, DOL!, 20]] },
  { nr: 19, nazwa: 'Rama przestrzenna z trzech prętów', zrodlo: 'research/24, źródło [pwr]', wezly: [[0, 0, 0], [0, 5, 0], [0, 5, -4], [3, 5, -4]], prety: ciag(4), podpory: { 0: [UT!] }, rozlozone: [[1, PRAWO!, 2]], sily: [[3, DOL!, 10]], reakcje: { 0: { x: -8, y: 10 } } },
  { nr: 20, nazwa: 'Rama przestrzenna z krzyżem', zrodlo: 'https://przemyslaw.litewka.pracownik.put.poznan.pl/przykproj.html', wezly: [[0, 0, 0], [0, 4, 0], [0, 4, -2], [0, 4, -4], [0, 0, -4], [-3, 4, -2], [3, 4, -2], [0, 0, -2]], prety: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 2], [2, 6], [2, 7]],
    podpory: { 0: [UT!], 6: [PP!], 4: [PP!, 90] }, rozlozone: [[3, PRAWO!, 3]], sily: [[5, DOL!, 10]] },
];

export const punkt = ([x, y, z = 0]: XYZ) => ({ x, y, z });
const srodekPreta = (s: Schemat, i: number, t: number) => {
  const [a, b] = s.prety[i]!.map((k) => punkt(s.wezly[k]!)) as [{ x: number; y: number; z: number }, { x: number; y: number; z: number }];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
};
export const miejsce = (s: Schemat, g: Gdzie, t?: number) => (typeof g === 'number' ? punkt(s.wezly[g]!) : srodekPreta(s, g.pret, t ?? g.t));
export const pionowy = (s: Schemat, i: number): boolean => { const [a, b] = s.prety[i]!.map((k) => punkt(s.wezly[k]!)); return a!.x === b!.x && a!.z === b!.z; };
export const jestCienki = (s: Schemat, i: number): boolean => s.cienkie?.includes(i) ?? pionowy(s, i);

export function ukladZe(s: Schemat): Uklad {
  const w3d = s.wezly.some(([, , z = 0]) => z !== 0);
  const id = (i: number, dolny = false) => `w${i}${dolny && s.naSobie?.includes(i) ? 'd' : ''}`;
  const wGlab = (i: number) => { const [a, b] = s.prety[i]!; return s.wezly[a]![0] === s.wezly[b]![0]; };
  const wezly = s.wezly.flatMap((w, i): Wezel[] => {
    const p = s.podpory[i];
    const wiezy: Wiezy | null = p ? RODZAJE_PODPOR[p[0]].wiezy : null;
    // Przegub nie daje prętowi obrócić się wokół własnej osi. W osiach podpory obróconej o 90° pręt pionowy leży wzdłuż x.
    const [a, b] = s.prety.find((q) => q.includes(i))!.map((k) => punkt(s.wezly[k]!));
    const wzdluz = a!.z !== b!.z ? 'z' : (a!.y !== b!.y) !== (p?.[1] === 90) ? 'y' : 'x';
    const obrot = (os: string) => (wiezy!.obrot === 'wolny' && os === wzdluz ? 'zablokowany' as const : wiezy!.obrot);
    const podpora = wiezy && {
      wiezy: { x: p![2] ? 'zablokowany' as const : wiezy.wzdluz, y: wiezy.pion, z: 'zablokowany' as const, wokolX: obrot('x'), wokolY: obrot('y'), wokolZ: obrot('z') },
      ...(p![1] && { obrot: { z: p![1] } }),
    };
    const pierwszy: Wezel = { id: id(i), ...punkt(w), ...(podpora && { podpora }) };
    return s.naSobie?.includes(i) ? [pierwszy, { id: id(i, true), ...punkt(w) }] : [pierwszy];
  });
  const przegub = { obrot: 'wolny', obrotWBok: 'wolny' } as const;
  const wolny = (i: number, w: number) => s.przeguby?.includes(w) || s.przegubyPreta?.some(([p, k]) => p === i && k === w);
  const prety = s.prety.map(([a, b], i): Pret => ({
    id: `p${i}`, od: id(a, wGlab(i)), do: id(b, wGlab(i)), przekroj: s.kratownica ? 'rura' : jestCienki(s, i) ? 'cienki' : 'gruby', material: s.kratownica ? 'stal' : 'beton', ...(s.kratownica && { praca: 'osiowa' }),
    ...(wolny(i, a) && { koniecOd: przegub }), ...(wolny(i, b) && { koniecDo: przegub }),
  }));
  const L = (i: number) => { const [a, b] = [srodekPreta(s, i, 0), srodekPreta(s, i, 1)]; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); };
  const obciazenia: ObciazenieUkladu[] = [
    ...(s.sily ?? []).map(([g, k, P], n): ObciazenieUkladu => (typeof g === 'number' ? { id: `P${n}`, przypadek: 'A', rodzaj: 'silaWezla', wezel: id(g), P, ...katyKierunku(k) }
      : { id: `P${n}`, przypadek: 'A', rodzaj: 'sila', prety: [`p${g.pret}`], x: g.t * L(g.pret), P, ...katyKierunku(k) })),
    ...(s.rozlozone ?? []).map(([p, k, q], n): ObciazenieUkladu => ({ id: `q${n}`, przypadek: 'A', rodzaj: 'liniowe', prety: [`p${p}`], x1: 0, x2: L(p), q1: q, q2: q, ...katyKierunku(k), ...(k[1] !== 0 && !pionowy(s, p) && { naRzut: true }) })),
    ...(s.momenty ?? []).map(([w, M], n): ObciazenieUkladu => ({ id: `M${n}`, przypadek: 'A', rodzaj: 'momentWezla', wezel: id(w), M })),
  ];
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 1, nazwa: s.nazwa, wezly, prety, obciazenia, przypadki: [{ id: 'A', nazwa: '', dzialanie: 'A' }], ...(!w3d && { ruchy: [...OGRANICZENIA.plaski] }),
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 }, { id: 'stal', rodzaj: 'wlasny', E: 210_000, G: 81_000 }],
    przekroje: [
      { id: 'cienki', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 300 } }, { id: 'gruby', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 500 } },
      { id: 'rura', rodzaj: 'wlasny', A: 12.16, I: 117.4, Ibok: 117.4, J: 175.6, h: 80, b: 80 },
    ],
    ...(s.naSobie && { laczniki: s.naSobie.map((i) => ({ id: `l${i}`, a: id(i), b: id(i, true), wiezy: { y: 'zablokowany' } })) }),
  });
}
