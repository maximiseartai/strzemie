/**
 * Najczęstsze układy z parametrami. Ekran buduje suwaki z opisu parametrów, więc nowy układ to jedna funkcja i jeden wpis w `GOTOWE`.
 *
 * Węzły ram nazywają się jak osie na rzucie budynku: litera osi i numer piętra, a w ramie przestrzennej jeszcze numer ramy. Pręty kratownicy
 * jak na zajęciach: G to pas górny, D dolny, S słupek, K krzyżulec.
 */
import { zUklad, OGRANICZENIA, type Lacznik, type Material, type ObciazenieUkladu, type PodporaWezla, type Pret, type PrzekrojUkladu, type Uklad, type WiezyWezla, type Wezel } from './schemat.ts';

const [Z, W] = ['zablokowany', 'wolny'] as const;
const wiezy = (x: boolean, y: boolean, z: boolean, wokolX: boolean, wokolY: boolean, wokolZ: boolean): WiezyWezla => {
  const jak = (v: boolean) => (v ? Z : W);
  return { x: jak(x), y: jak(y), z: jak(z), wokolX: jak(wokolX), wokolY: jak(wokolY), wokolZ: jak(wokolZ) };
};
const UTWIERDZENIE = wiezy(true, true, true, true, true, true);
/** Przegub u podstawy słupa. Stopa i tak nie da się słupowi obrócić wokół własnej osi. */
const PRZEGUB = wiezy(true, true, true, false, true, false);
const PRZESUWNA = wiezy(false, true, true, true, true, false);

const BETON: Material = { id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 };
const STAL: Material = { id: 'stal', rodzaj: 'wlasny', nazwa: 'Stal', E: 210_000, G: 81_000, alfaT: 1.2e-5, ciezar: 78.5 };
const prostokat = (id: string, b: number, h: number): PrzekrojUkladu => ({ id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b, h } });
/** Rura kwadratowa: bok i ścianka, mm. */
const rura = (id: string, a: number, t: number): PrzekrojUkladu => {
  const s = a - 2 * t;
  const I = (a ** 4 - s ** 4) / 12e4;
  return { id, rodzaj: 'wlasny', nazwa: `Rura ${a} × ${a} × ${t}`, A: (a * a - s * s) / 100, I, Ibok: I, J: ((a - t) ** 3 * t) / 1e4, h: a, b: a };
};

const litera = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `${litera(Math.floor(i / 26) - 1)}${litera(i % 26)}`);
const CIEZAR: Uklad['przypadki'][number] = { id: 'ciezar', nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true };
const uklad = (u: Omit<Uklad, 'rodzaj' | 'wersja'>): Uklad => zUklad.parse({ rodzaj: 'uklad', wersja: 2, ...u });
const kolejne = <T>(ile: number, f: (i: number) => T): T[] => Array.from({ length: ile }, (_, i) => f(i));

export interface RamaPortalowa {
  /** m. */
  rozpietosc: number;
  wysokosc: number;
  /** O ile kalenica jest wyżej od okapu, m. 0 = rygiel poziomy. */
  kalenica: number;
  podstawa: 'utwierdzona' | 'przegubowa';
  /** kN na metr rzutu rygla i kN/m na lewy słup. */
  snieg: number;
  wiatr: number;
}

export function ramaPortalowa({ rozpietosc: l, wysokosc: h, kalenica, podstawa, snieg, wiatr }: RamaPortalowa): Uklad {
  const podpora: PodporaWezla = { wiezy: podstawa === 'utwierdzona' ? UTWIERDZENIE : PRZEGUB };
  const dwuspadowa = kalenica > 0;
  const rygle: Pret[] = dwuspadowa
    ? [{ id: 'Rygiel lewy', od: 'A1', do: 'K', przekroj: 'rygiel', material: 'beton' }, { id: 'Rygiel prawy', od: 'K', do: 'B1', przekroj: 'rygiel', material: 'beton' }]
    : [{ id: 'Rygiel', od: 'A1', do: 'B1', przekroj: 'rygiel', material: 'beton' }];
  const dlugosc = dwuspadowa ? 2 * Math.hypot(l / 2, kalenica) : l;
  return uklad({
    nazwa: 'Rama portalowa', ruchy: [...OGRANICZENIA.plaski],
    wezly: [
      { id: 'A0', x: 0, y: 0, z: 0, podpora }, { id: 'B0', x: l, y: 0, z: 0, podpora }, { id: 'A1', x: 0, y: h, z: 0 }, { id: 'B1', x: l, y: h, z: 0 },
      ...(dwuspadowa ? [{ id: 'K', x: l / 2, y: h + kalenica, z: 0 }] : []),
    ],
    materialy: [BETON], przekroje: [prostokat('slup', 300, 500), prostokat('rygiel', 300, 700)],
    prety: [{ id: 'Słup A', od: 'A0', do: 'A1', przekroj: 'slup', material: 'beton' }, { id: 'Słup B', od: 'B0', do: 'B1', przekroj: 'slup', material: 'beton' }, ...rygle],
    przypadki: [CIEZAR, { id: 'snieg', nazwa: 'Śnieg', dzialanie: 'snieg', dowolnie: true }, { id: 'wiatr', nazwa: 'Wiatr', dzialanie: 'wiatr', dowolnie: true, obustronny: true }],
    obciazenia: [
      { id: 'snieg', przypadek: 'snieg', rodzaj: 'liniowe', prety: rygle.map((p) => p.id), x1: 0, x2: dlugosc, q1: snieg, q2: snieg, naRzut: true },
      { id: 'wiatr', przypadek: 'wiatr', rodzaj: 'liniowe', prety: ['Słup A'], x1: 0, x2: h, q1: wiatr, q2: wiatr, pochylenie: 90 },
    ],
  });
}

export interface RamaWielopietrowa {
  przesla: number;
  rozpietosc: number;
  pietra: number;
  wysokosc: number;
  /** Ile ram stoi jedna za drugą. 1 = rama płaska. */
  ramy: number;
  rozstaw: number;
  /** kN/m na każdy rygiel i kN na każde piętro jednej ramy. */
  uzytkowe: number;
  wiatr: number;
}

export function ramaWielopietrowa({ przesla, rozpietosc, pietra, wysokosc, ramy, rozstaw, uzytkowe, wiatr }: RamaWielopietrowa): Uklad {
  const plaska = ramy === 1;
  const id = (i: number, j: number, k: number) => `${litera(i)}${j}${plaska ? '' : `/${k + 1}`}`;
  const wszystkie = kolejne(ramy, (k) => kolejne(pietra + 1, (j) => kolejne(przesla + 1, (i) => ({ i, j, k })))).flat(2);
  const slupy = wszystkie.filter(({ j }) => j < pietra).map(({ i, j, k }): Pret => ({ id: `Słup ${id(i, j + 1, k)}`, od: id(i, j, k), do: id(i, j + 1, k), przekroj: 'slup', material: 'beton' }));
  const rygle = wszystkie.filter(({ i, j }) => j > 0 && i < przesla).map(({ i, j, k }): Pret => (
    { id: `Rygiel ${litera(i)}${litera(i + 1)}${j}${plaska ? '' : `/${k + 1}`}`, od: id(i, j, k), do: id(i + 1, j, k), przekroj: 'rygiel', material: 'beton' }));
  const podluzne = wszystkie.filter(({ j, k }) => j > 0 && k < ramy - 1).map(({ i, j, k }): Pret => (
    { id: `Belka ${litera(i)}${j}/${k + 1}`, od: id(i, j, k), do: id(i, j, k + 1), przekroj: 'belka', material: 'beton' }));
  return uklad({
    nazwa: plaska ? 'Rama wielopiętrowa' : 'Szkielet budynku', ...(plaska && { ruchy: [...OGRANICZENIA.plaski] }),
    wezly: wszystkie.map(({ i, j, k }): Wezel => ({ id: id(i, j, k), x: i * rozpietosc, y: j * wysokosc, z: -k * rozstaw, ...(j === 0 && { podpora: { wiezy: UTWIERDZENIE } }) })),
    materialy: [BETON], przekroje: [prostokat('slup', 400, 400), prostokat('rygiel', 300, 600), ...(plaska ? [] : [prostokat('belka', 300, 500)])],
    prety: [...slupy, ...rygle, ...podluzne],
    przypadki: [CIEZAR, { id: 'uzytkowe', nazwa: 'Użytkowe', dzialanie: 'B' }, { id: 'wiatr', nazwa: 'Wiatr', dzialanie: 'wiatr', dowolnie: true, obustronny: true }],
    obciazenia: [
      ...rygle.map((p): ObciazenieUkladu => ({ id: `q ${p.id}`, przypadek: 'uzytkowe', rodzaj: 'liniowe', prety: [p.id], x1: 0, x2: rozpietosc, q1: uzytkowe, q2: uzytkowe })),
      ...wszystkie.filter(({ i, j }) => i === 0 && j > 0).map(({ j, k }): ObciazenieUkladu => ({ id: `W ${id(0, j, k)}`, przypadek: 'wiatr', rodzaj: 'silaWezla', wezel: id(0, j, k), P: wiatr, pochylenie: 90 })),
    ],
  });
}

export const RODZAJE_KRATOWNIC = {
  pratt: { nazwa: 'Pratta', opis: 'Krzyżulce opadają ku środkowi i są rozciągane, a słupki ściskane.' },
  howe: { nazwa: 'Howe’a', opis: 'Krzyżulce wznoszą się ku środkowi i są ściskane, a słupki rozciągane.' },
  warren: { nazwa: 'Warrena', opis: 'Same krzyżulce, na zmianę ściskane i rozciągane.' },
  trojkatna: { nazwa: 'Dachowa trójkątna', opis: 'Pas górny ma spadek dachu, a słupki sięgają od niego do pasa dolnego.' },
} as const;
export type RodzajKratownicy = keyof typeof RODZAJE_KRATOWNIC;

export interface Kratownica {
  rodzaj: RodzajKratownicy;
  rozpietosc: number;
  wysokosc: number;
  /** Liczba pól pasa dolnego. W dachowej zaokrąglana w górę do parzystej. */
  pola: number;
  /** kN w każdym węźle pasa górnego. */
  sila: number;
}

export function kratownica({ rodzaj, rozpietosc, wysokosc, pola, sila }: Kratownica): Uklad {
  const n = rodzaj === 'trojkatna' ? 2 * Math.ceil(pola / 2) : pola;
  const a = rozpietosc / n;
  const srodek = n / 2;
  const dol = kolejne(n + 1, (i) => ({ x: i * a, y: 0 }));
  const gora = rodzaj === 'warren' ? kolejne(n, (i) => ({ x: (i + 0.5) * a, y: wysokosc }))
    : rodzaj === 'trojkatna' ? kolejne(n - 1, (i) => ({ x: (i + 1) * a, y: (wysokosc * Math.min(i + 1, n - i - 1)) / srodek }))
      : kolejne(n + 1, (i) => ({ x: i * a, y: wysokosc }));
  const d = (i: number) => String(i + 1);
  const g = (i: number) => String(n + 2 + i);
  const pary: Record<'D' | 'G' | 'S' | 'K', [string, string][]> = { D: kolejne(n, (i) => [d(i), d(i + 1)]), G: kolejne(gora.length - 1, (i) => [g(i), g(i + 1)]), S: [], K: [] };
  switch (rodzaj) {
    case 'pratt':
    case 'howe':
      pary.S = kolejne(n + 1, (i) => [d(i), g(i)]);
      // W środku krzyżulec zmienia kierunek. Przy nieparzystej liczbie pól środkowe należy do lewej połowy.
      pary.K = kolejne(n, (i) => ((i < srodek) === (rodzaj === 'pratt') ? [g(i), d(i + 1)] : [d(i), g(i + 1)]));
      break;
    case 'warren':
      pary.K = kolejne(n, (i): [string, string][] => [[d(i), g(i)], [g(i), d(i + 1)]]).flat();
      break;
    case 'trojkatna':
      // Górny węzeł nad dolnym `i` ma numer i − 1, bo nad podporami oba pasy się schodzą.
      pary.G = [[d(0), g(0)], ...pary.G, [g(n - 2), d(n)]];
      pary.S = kolejne(n - 1, (i) => [d(i + 1), g(i)]);
      pary.K = kolejne(n - 2, (i) => (i + 1 < srodek ? [g(i), d(i + 2)] : [d(i + 1), g(i + 1)]));
      break;
    default: rodzaj satisfies never;
  }
  const przekroj = { D: 'pas', G: 'pas', S: 'skratowanie', K: 'skratowanie' } as const;
  return uklad({
    nazwa: rodzaj === 'trojkatna' ? 'Kratownica dachowa' : `Kratownica ${RODZAJE_KRATOWNIC[rodzaj].nazwa}`, ruchy: [...OGRANICZENIA.plaski],
    wezly: [
      ...dol.map((p, i): Wezel => ({ id: d(i), ...p, z: 0, ...(i === 0 ? { podpora: { wiezy: PRZEGUB } } : i === n ? { podpora: { wiezy: PRZESUWNA } } : {}) })), ...gora.map((p, i): Wezel => ({ id: g(i), ...p, z: 0 })),
    ],
    materialy: [STAL], przekroje: [rura('pas', 100, 6), rura('skratowanie', 60, 4)],
    prety: (['G', 'D', 'S', 'K'] as const).flatMap((k) => pary[k].map(([od, dokad], i): Pret => ({ id: `${k}${i + 1}`, od, do: dokad, przekroj: przekroj[k], material: 'stal', praca: 'osiowa' }))),
    przypadki: [{ id: 'sily', nazwa: 'Siły w węzłach', dzialanie: 'G' }],
    obciazenia: gora.map((_, i): ObciazenieUkladu => ({ id: `P${i + 1}`, przypadek: 'sily', rodzaj: 'silaWezla', wezel: g(i), P: sila })),
  });
}

export interface Ruszt {
  /** Ile belek biegnie w prawo i ile w głąb. */
  wPrawo: number;
  wGlab: number;
  /** Długość belek w każdym kierunku, m. */
  dlugosc: number;
  glebokosc: number;
  /** Belki zespolone w jednej płaszczyźnie albo leżące na sobie, które przekazują tylko siłę pionową. */
  skrzyzowania: 'zespolone' | 'oparte';
  /** kN/m na belki biegnące w prawo. */
  obciazenie: number;
}

export function ruszt({ wPrawo, wGlab, dlugosc, glebokosc, skrzyzowania, obciazenie }: Ruszt): Uklad {
  const osobno = skrzyzowania === 'oparte';
  const x = kolejne(wGlab + 2, (i) => (i * dlugosc) / (wGlab + 1));
  const z = kolejne(wPrawo + 2, (k) => (-k * glebokosc) / (wPrawo + 1));
  // Belka biegnąca w prawo leży na belce biegnącej w głąb, więc w skrzyżowaniu są dwa węzły.
  const id = (i: number, k: number, dolna = false) => `${litera(i)}${k}${dolna && osobno && i > 0 && i <= wGlab && k > 0 && k <= wPrawo ? 'd' : ''}`;
  const wezly: Wezel[] = [];
  const laczniki: Lacznik[] = [];
  const [wzdluz, wPoprzek] = [wiezy(false, true, false, true, false, false), wiezy(false, true, false, false, false, true)];
  for (let k = 0; k < z.length; k++) {
    for (let i = 0; i < x.length; i++) {
      const [skrajneX, skrajneZ] = [i === 0 || i === wGlab + 1, k === 0 || k === wPrawo + 1];
      if (skrajneX && skrajneZ) continue;
      wezly.push({ id: id(i, k), x: x[i]!, y: 0, z: z[k]!, ...((skrajneX || skrajneZ) && { podpora: { wiezy: skrajneX ? wzdluz : wPoprzek } }) });
      if (osobno && !skrajneX && !skrajneZ) {
        wezly.push({ id: id(i, k, true), x: x[i]!, y: 0, z: z[k]! });
        laczniki.push({ id: `Oparcie ${id(i, k)}`, a: id(i, k), b: id(i, k, true), wiezy: { y: Z } });
      }
    }
  }
  const wPrawoPrety = kolejne(wPrawo, (k) => kolejne(wGlab + 1, (i): Pret => ({ id: `${k + 1}-${litera(i)}${litera(i + 1)}`, od: id(i, k + 1), do: id(i + 1, k + 1), przekroj: 'belka', material: 'beton' })));
  const wGlabPrety = kolejne(wGlab, (i) => kolejne(wPrawo + 1, (k): Pret => ({ id: `${litera(i + 1)}-${k}${k + 1}`, od: id(i + 1, k, true), do: id(i + 1, k + 1, true), przekroj: 'belka', material: 'beton' })));
  return uklad({
    nazwa: 'Ruszt belkowy', ruchy: [...OGRANICZENIA.ruszt], wezly, ...(osobno && { laczniki }), materialy: [BETON], przekroje: [prostokat('belka', 300, 500)], prety: [...wPrawoPrety.flat(), ...wGlabPrety.flat()],
    przypadki: [CIEZAR, { id: 'uzytkowe', nazwa: 'Użytkowe', dzialanie: 'A' }],
    obciazenia: wPrawoPrety.map((ciag, k): ObciazenieUkladu => ({ id: `q${k + 1}`, przypadek: 'uzytkowe', rodzaj: 'liniowe', prety: ciag.map((p) => p.id), x1: 0, x2: dlugosc, q1: obciazenie, q2: obciazenie })),
  });
}

// --- Dla ekranu ---

export type ParametrUkladu =
  | { klucz: string; nazwa: string; jednostka: string; min: number; max: number; krok: number; start: number }
  | { klucz: string; nazwa: string; opcje: readonly { wartosc: string; nazwa: string }[]; start: string };
export type WartosciParametrow = Record<string, number | string>;

export interface GotowyUklad {
  nazwa: string;
  opis: string;
  parametry: readonly ParametrUkladu[];
}

const liczba = (klucz: string, nazwa: string, jednostka: string, min: number, max: number, krok: number, start: number): ParametrUkladu => ({ klucz, nazwa, jednostka, min, max, krok, start });

export const GOTOWE = {
  ramaPortalowa: {
    nazwa: 'Rama portalowa', opis: 'Dwa słupy i rygiel, prosty albo dwuspadowy. Tak wygląda hala.',
    parametry: [
      liczba('rozpietosc', 'Rozpiętość', 'm', 3, 30, 0.5, 12), liczba('wysokosc', 'Wysokość słupa', 'm', 2, 12, 0.25, 5), liczba('kalenica', 'Kalenica nad okapem', 'm', 0, 6, 0.25, 1.5),
      { klucz: 'podstawa', nazwa: 'Podstawa słupa', opcje: [{ wartosc: 'utwierdzona', nazwa: 'Utwierdzona' }, { wartosc: 'przegubowa', nazwa: 'Przegubowa' }], start: 'utwierdzona' },
      liczba('snieg', 'Śnieg', 'kN/m', 0, 30, 0.5, 6), liczba('wiatr', 'Wiatr', 'kN/m', 0, 15, 0.5, 3),
    ],
  },
  ramaWielopietrowa: {
    nazwa: 'Rama wielopiętrowa', opis: 'Szkielet budynku. Kilka ram jedna za drugą daje ramę przestrzenną.',
    parametry: [
      liczba('przesla', 'Przęsła', '', 1, 8, 1, 2), liczba('rozpietosc', 'Rozpiętość przęsła', 'm', 3, 12, 0.5, 6), liczba('pietra', 'Piętra', '', 1, 12, 1, 3), liczba('wysokosc', 'Wysokość piętra', 'm', 2.5, 6, 0.1, 3.3),
      liczba('ramy', 'Ramy jedna za drugą', '', 1, 5, 1, 1), liczba('rozstaw', 'Rozstaw ram', 'm', 3, 9, 0.5, 5), liczba('uzytkowe', 'Obciążenie rygla', 'kN/m', 0, 60, 1, 15), liczba('wiatr', 'Wiatr na piętro', 'kN', 0, 50, 1, 10),
    ],
  },
  kratownica: {
    nazwa: 'Kratownica', opis: 'Pręty połączone przegubami, siły w węzłach. Pręty są tylko ściskane albo rozciągane.',
    parametry: [
      { klucz: 'rodzaj', nazwa: 'Rodzaj', opcje: Object.entries(RODZAJE_KRATOWNIC).map(([wartosc, { nazwa }]) => ({ wartosc, nazwa })), start: 'pratt' },
      liczba('rozpietosc', 'Rozpiętość', 'm', 4, 60, 0.5, 18), liczba('wysokosc', 'Wysokość', 'm', 0.5, 8, 0.1, 2.5), liczba('pola', 'Pola', '', 2, 20, 1, 6), liczba('sila', 'Siła w węźle', 'kN', 0, 100, 1, 20),
    ],
  },
  ruszt: {
    nazwa: 'Ruszt', opis: 'Belki w dwóch kierunkach, które razem niosą obciążenie z góry.',
    parametry: [
      liczba('wPrawo', 'Belki w prawo', '', 1, 6, 1, 2), liczba('wGlab', 'Belki w głąb', '', 1, 6, 1, 3), liczba('dlugosc', 'Długość w prawo', 'm', 3, 20, 0.5, 9), liczba('glebokosc', 'Długość w głąb', 'm', 3, 20, 0.5, 7),
      { klucz: 'skrzyzowania', nazwa: 'Skrzyżowania', opcje: [{ wartosc: 'zespolone', nazwa: 'Zespolone' }, { wartosc: 'oparte', nazwa: 'Jedna belka leży na drugiej' }], start: 'zespolone' },
      liczba('obciazenie', 'Obciążenie belek', 'kN/m', 0, 50, 1, 10),
    ],
  },
} as const satisfies Record<string, GotowyUklad>;
export type IdGotowego = keyof typeof GOTOWE;

export const wartosciStartowe = (id: IdGotowego): WartosciParametrow => Object.fromEntries((GOTOWE[id].parametry as readonly ParametrUkladu[]).map((p) => [p.klucz, p.start]));

/** Układ z wartości suwaków. Brakująca wartość jest startowa, a liczba poza zakresem trafia na jego brzeg. */
export function zbudujGotowy(id: IdGotowego, wartosci: WartosciParametrow = {}): Uklad {
  const w = Object.fromEntries((GOTOWE[id].parametry as readonly ParametrUkladu[]).map((p) => {
    const v = wartosci[p.klucz];
    if ('opcje' in p) return [p.klucz, p.opcje.some((o) => o.wartosc === v) ? v : p.start];
    return [p.klucz, typeof v === 'number' && Number.isFinite(v) ? Math.min(p.max, Math.max(p.min, p.krok === 1 ? Math.round(v) : v)) : p.start];
  }));
  switch (id) {
    case 'ramaPortalowa': return ramaPortalowa(w as unknown as RamaPortalowa);
    case 'ramaWielopietrowa': return ramaWielopietrowa(w as unknown as RamaWielopietrowa);
    case 'kratownica': return kratownica(w as unknown as Kratownica);
    case 'ruszt': return ruszt(w as unknown as Ruszt);
    default: return id satisfies never;
  }
}
