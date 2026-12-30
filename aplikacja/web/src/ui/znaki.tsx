/**
 * Znaki budowlane, których nie ma w lucide. Ta sama siatka 24, ta sama kreska i te same propsy, więc na ekranie nie widać, który skąd jest.
 */
import { createLucideIcon, type LucideIcon, type LucideIconNode } from 'lucide-react';

export type Znak = LucideIcon;

const kreski = (nazwa: string, ...d: string[]): Znak => createLucideIcon(nazwa, d.map((q, i) => ['path', { d: q, key: String(i) }]));
const zlozony = (nazwa: string, czesci: LucideIconNode[]): Znak => createLucideIcon(nazwa, czesci);
const wypelnienie = (d: string): LucideIconNode => ['path', { d, fill: 'currentColor', fillOpacity: 0.35, stroke: 'none', key: 'pole' }];

// ---------------------------------------------------------------- dane belki

export const ZnakPodpor = zlozony('podpory', [
  ['path', { d: 'M3 5h18v4H3zM6.5 9l-3 5.5h6zM2.5 18h8M13.5 18h8', key: 'a' }], ['circle', { cx: 17.5, cy: 11.75, r: 2.75, key: 'b' }],
]);
export const ZnakKsztaltu = zlozony('ksztalt', [
  ['rect', { x: 10, y: 4, width: 11, height: 16, rx: 1, key: 'a' }], ['path', { d: 'M5 4v16M3 4h4M3 20h4', key: 'b' }],
]);
export const ZnakBetonu = zlozony('beton', [
  ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2, key: 'a' }], ['path', { d: 'm7 7.5 3.5.8-2 2.7zM14.2 14.5l3.3.3-1.4 2.7z', key: 'b' }],
  ['circle', { cx: 15.5, cy: 8.2, r: 1.4, key: 'c' }], ['circle', { cx: 8.7, cy: 15.8, r: 1.4, key: 'd' }],
]);
export const ZnakStrzemienia = zlozony('strzemie', [
  ['path', { d: 'M9.5 3H17a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2l4.5 4.5', key: 'a' }],
  ['path', { d: 'M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01', strokeWidth: 3, key: 'b' }],
]);
export const ZnakObciazenia = kreski('obciazenie', 'M3 3.5h18M5 3.5V12M12 3.5V12M19 3.5V12M3 10l2 2 2-2M10 10l2 2 2-2M17 10l2 2 2-2M3 16.5h18v4H3z');
/** Słup z prętami, a pod nim cokół. */
export const ZnakSlupa = kreski('slup', 'M8.5 3h7v13.5h-7zM12 3v13.5M5 16.5h14V21H5z');
export const ZnakPretow = kreski('prety', 'M4 4v4.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4M3 15.5h18M3 20h18');

/** Dwie kartki, a na wierzchniej belka: to samo zadanie, każdy ma swoje dane. */
export const ZnakZadania = kreski('zadanie', 'M8 3h12v14H8zM4 7v14h12M11 8.5h6M12.5 8.5l-1.5 3h3zM15.5 8.5l-1.5 3h3z');
// ---------------------------------------------------------------- rysowanie konstrukcji

export const ZnakPreta = zlozony('pret', [['path', { d: 'M6.2 17.8 17.8 6.2', key: 'a' }], ['circle', { cx: 4.8, cy: 19.2, r: 2, key: 'b' }], ['circle', { cx: 19.2, cy: 4.8, r: 2, key: 'c' }]]);
export const ZnakPodpory = kreski('podpora', 'M12 5l-5.5 9h11zM4 18h16M7 18l-2.5 3M12 18l-2.5 3M17 18l-2.5 3');
export const ZnakPrzegubu = zlozony('przegub', [['path', { d: 'M2.5 12h6M15.5 12h6', key: 'a' }], ['circle', { cx: 12, cy: 12, r: 3.5, key: 'b' }]]);
/** Siła, obciążenie i moment mają na belce znaki z `dane/ikony.tsx`. */
export const ZnakWezla = zlozony('wezel', [['circle', { cx: 12, cy: 12, r: 3, key: 'a' }], ['path', { d: 'M12 2.5V9M12 15v6.5M2.5 12H9M15 12h6.5', key: 'b' }]]);
export const ZnakKraty = kreski('krata', 'M2.5 18h19L16 7H8zM8 7l4 11 4-11');
/** Dwie ramy, jedna za drugą. */
export const ZnakWGlab = kreski('wglab', 'M4 20V9h9v11M13 9l6-5v11l-6 5M4 9l6-5h9');
/** Pręt ściskany albo rozciągany wzdłuż osi. */
export const ZnakSil = kreski('sily', 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4');
/** Słup na stopie, a pod nią strzałki gruntu. */
export const ZnakStopy = kreski('stopa', 'M10 2.5V9M14 2.5V9M3 9h18v5H3zM6 21.5v-4M12 21.5v-4M18 21.5v-4M4.5 19 6 17.5 7.5 19M10.5 19l1.5-1.5 1.5 1.5M16.5 19l1.5-1.5 1.5 1.5');
/** Warstwy gruntu. */
export const ZnakGruntu = kreski('grunt', 'M2.5 5h19M6 5l-2 3M12 5l-2 3M18 5l-2 3M3 13c3-2 6 2 9 0s6-2 9 0M3 19c3-2 6 2 9 0s6-2 9 0');
/** Słup wybija stożek z płyty. */
export const ZnakPrzebicia = kreski('przebicie', 'M10 2.5V10M14 2.5V10M2.5 10H10l-4 8H2.5zM21.5 10H14l4 8h3.5zM10 10h4l4 8H6z');
/** Strop z góry: ściany, podciąg i żebra w poprzek niego. */
export const ZnakRzutu = kreski('rzut', 'M3 4h18v16H3zM3 12h18M9 4v16M15 4v16');
export const ZnakPlyty = kreski('plyta', 'M2.5 9 9 5h12.5L15 9zM2.5 9v3.5H15V9M15 12.5l6.5-4V5');
export const ZnakBelki = kreski('belka', 'M2.5 8.5h19v5h-19zM5.5 13.5l-2 4h4zM18.5 13.5l-2 4h4z');
export const ZnakKonstrukcji = kreski('konstrukcja', 'M4 20V6h16v14M2 20h4M18 20h4');

/** Ściana z oknem na dwóch podporach. */
export const ZnakSciany = kreski('sciana', 'M3 4h18v13H3zM9 8h6v4.5H9zM3 20.5h4M17 20.5h4');
/** Dwa rogi obrysu, a między nimi prostokąt. */
export const ZnakObrysu = zlozony('obrys', [['path', { d: 'M5 16.5V5h11.5M19 7.5V19H7.5', key: 'a' }], ['circle', { cx: 5, cy: 19, r: 2, key: 'b' }], ['circle', { cx: 19, cy: 5, r: 2, key: 'c' }]]);
/** Siła, która schodzi z góry, omija okno i zbiega się w podporach. */
export const ZnakNitek = kreski('nitki', 'M9 3c0 5-5 6-5 12v6M12 3c0 4-5 7-5 12v6M15 3c0 5 5 6 5 12v6M12 3c0 4 5 7 5 12v6');

// ---------------------------------------------------------------- widoki i to, co widać na belce

export const ZnakWykresow = kreski('wykresy', 'M3 5h18M3 5c3 15.5 15 15.5 18 0M9 5v10.6M15 5v10.6');
export const ZnakProby = kreski('proba', 'M12 2v5.5M9.5 5 12 7.5 14.5 5M2.5 9.5l8 3.5L9 17.5l-6.5-3zM21.5 9.5l-8 3.5 1.5 4.5 6.5-3z');
export const ZnakPrzekroju = zlozony('przekroj', [
  ['rect', { x: 3, y: 3, width: 10, height: 18, rx: 1, key: 'a' }], ['path', { d: 'M3 10h10M17 21V3h4.5L17 10', key: 'b' }],
]);
/** Półka na środniku i koło obok: przekrój składany z części. */
export const ZnakKlockow = zlozony('klocki', [
  ['path', { d: 'M3 4h12v5H3zM6.5 9v11h5V9', key: 'a' }], ['circle', { cx: 18, cy: 16.5, r: 3.5, key: 'b' }],
]);
/** Prostokąt z rombem w środku: tak wygląda rdzeń zwykłej belki. */
export const ZnakRdzenia = kreski('rdzen', 'M5 3h14v18H5zM12 8l3 4-3 4-3-4z');
export const ZnakRys = kreski('rysy', 'M3 5h18v14H3zM8 19l1-4-1.5-2.5L9 9M15 19l-1-3.5 1.5-2.5-1-3');
/** Ugięta belka z prętem, który już się wyciąga, i ta sama belka w dwóch kawałkach. */
export const ZnakPlyniecia = kreski('plyniecie', 'M3 6c5 6 13 6 18 0v7c-5 6-13 6-18 0zM6.5 13.2c3.6 2.4 7.4 2.4 11 0');
export const ZnakPekniecia = kreski('pekniecie', 'M2.5 8l8 3.5L9 16.5l-6.5-3zM21.5 8l-8 3.5 1.5 5 6.5-3z');
export const ZnakUgiecia = kreski('ugiecie', 'M3 7c5 6 13 6 18 0v4.5c-5 6-13 6-18 0z');
export const ZnakScinania = kreski('scinanie', 'M3 12h18M3 12V4.5l9 3V12M12 12v4.5l9 3V12');
/** Siła nad belką i linia, która mówi, co z niej wynika. */
export const ZnakWplywu = kreski('wplyw', 'M3 10h18M3 10l8 9 10-9M11 2v6M8.5 5.5 11 8l2.5-2.5');
/** Słup z ryglem, który się wychylił, i ten sam układ prosto. */
export const ZnakPrzemieszczenia = kreski('przemieszczenie', 'M5 21C5 14 6 9 9 5.5h11', 'M3 21h5M5 17.5v-2.5M5 12V9.5M20 5.5V9M17.5 9h5');
/** Dwa wykresy momentów na jednej belce, które się rozchodzą. */
export const ZnakRoznicy = kreski('roznica', 'M3 5h18M3 5c3 8 15 8 18 0M3 5c3 18 15 18 18 0');
export const ZnakPrzedzialow = kreski('przedzialy', 'M3 19h18M3 4v15M9 9v10M16 9v10M21 4v15M3 6c2 3 4 4 6 4M9 13c2.5 2 4.5 2 7 0M16 10c2 0 3.5-1.5 5-4');

// ---------------------------------------------------------------- skąd patrzymy

const SZESCIAN = 'M12 2.7 20.3 7.3v9.4L12 21.3l-8.3-4.6V7.3zM3.7 7.3 12 12l8.3-4.7M12 12v9.3';
/** Sześcian z wypełnioną ścianą, na którą się patrzy. */
const szescian = (nazwa: string, sciana?: string): Znak => zlozony(nazwa, [
  ...(sciana ? [wypelnienie(sciana)] : []),
  ['path', { d: SZESCIAN, key: 'b' }],
]);
export const ZnakZUkosa = szescian('z-ukosa');
export const ZnakZBoku = szescian('z-boku', 'M3.7 7.3 12 12v9.3l-8.3-4.6z');
export const ZnakZPrzodu = szescian('z-przodu', 'M20.3 7.3 12 12v9.3l8.3-4.6z');
export const ZnakZGory = szescian('z-gory', 'M12 2.7 20.3 7.3 12 12 3.7 7.3z');

// ---------------------------------------------------------------- paski boczne

/** Pole otwartego paska jest wypełnione, więc po samym znaku widać, czy pasek stoi. */
const pasek = (nazwa: string, kreska: string, pole: string | null): Znak => zlozony(nazwa, [
  ...(pole ? [wypelnienie(pole)] : []),
  ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2, key: 'b' }], ['path', { d: kreska, key: 'c' }],
]);
export const LewyPasekOtwarty = pasek('lewy-otwarty', 'M9 3v18', 'M9 3v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z');
export const LewyPasekSchowany = pasek('lewy-schowany', 'M9 3v18', null);
export const PrawyPasekOtwarty = pasek('prawy-otwarty', 'M15 3v18', 'M15 3v18h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z');
export const PrawyPasekSchowany = pasek('prawy-schowany', 'M15 3v18', null);
