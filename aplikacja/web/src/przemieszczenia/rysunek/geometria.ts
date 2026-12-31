/**
 * Płaski układ prętów na ekranie: gdzie leży pręt, jak idzie po nim wykres i jak się odkształca. Same funkcje z dokumentu i wyniku na piksele,
 * bez stanu ekranu i bez Reacta, więc bierze je każdy widok, który rysuje ramę albo kratownicę.
 */
import { bezResztek, skalaSil,
  miejscaZerowe, osiePreta, osOdksztalcona, przedzialyPreta, wartosc, type Policzony, type PodporaWezla, type Przedzial, type Stan, type Uklad, type Wielkosc,
} from '@strzemie/uklady';
import { trzyma } from '@strzemie/silnik';
import { znakPodpory, type Znak } from '../../schemat/symbole.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type Punkt = readonly [number, number];
export type WielkoscWykresu = Extract<Wielkosc, 'M' | 'V' | 'N'>;

export interface Margines { gora: number; prawo: number; dol: number; lewo: number }

/** Metry na piksele. y rośnie w górę, na ekranie w dół. */
export interface Rzut {
  /** px na m. */
  skala: number;
  px: (x: number, y: number) => Punkt;
  zPx: (px: number, py: number) => Punkt;
}

/** Krótkie konstrukcje nie rozrastają się na cały ekran. */
const NAJWIEKSZA_SKALA = 150;

export function dopasuj(wezly: readonly { x: number; y: number }[], { szer, wys, margines: m }: { szer: number; wys: number; margines: Margines }): Rzut {
  const [xs, ys] = [wezly.map((w) => w.x), wezly.map((w) => w.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [w, h] = [Math.max(szer - m.lewo - m.prawo, 1), Math.max(wys - m.gora - m.dol, 1)];
  const skala = Math.min(x1 > x0 ? w / (x1 - x0) : Infinity, y1 > y0 ? h / (y1 - y0) : Infinity, NAJWIEKSZA_SKALA);
  const [cx, cy] = [m.lewo + (w - skala * (x1 - x0)) / 2, m.gora + (h - skala * (y1 - y0)) / 2];
  return { skala, px: (x, y) => [cx + skala * (x - x0), cy + skala * (y1 - y)], zPx: (px, py) => [x0 + (px - cx) / skala, y1 - (py - cy) / skala] };
}

export interface PretNaEkranie {
  id: string;
  a: Punkt;
  b: Punkt;
  /** m. */
  L: number;
  /** Kierunki na ekranie, długości 1. */
  wzdluz: Punkt;
  /** Strona, którą rozciąga dodatni moment. */
  dol: Punkt;
}

const wezelUkladu = (u: Uklad, id: string) => wymagane(u.wezly.find((w) => w.id === id), 'węzeł');

export function pretNaEkranie(uklad: Uklad, nr: number, rzut: Rzut): PretNaEkranie {
  const p = wymagane(uklad.prety[nr], 'pręt');
  const [a, b] = [wezelUkladu(uklad, p.od), wezelUkladu(uklad, p.do)];
  const { L, osie } = osiePreta(a, b, p.obrot);
  return { id: p.id, a: rzut.px(a.x, a.y), b: rzut.px(b.x, b.y), L, wzdluz: [wymagane(osie[0], 'oś pręta'), -wymagane(osie[1], 'oś pręta')], dol: [-wymagane(osie[3], 'oś pręta'), wymagane(osie[4], 'oś pręta')] };
}

/** Miejsce na pręcie w odległości `x` od początku, odsunięte o `odsun` px w stronę dołu przekroju. */
export function punktPreta({ a, b, L, dol }: PretNaEkranie, x: number, odsun = 0): Punkt {
  const t = x / L;
  return [a[0] + (b[0] - a[0]) * t + dol[0] * odsun, a[1] + (b[1] - a[1]) * t + dol[1] * odsun];
}

const f = (v: number): string => String(Math.round(v * 10) / 10);
export const doPunktu = ([x, y]: Punkt): string => `${f(x)} ${f(y)}`;
export const lamana = (punkty: readonly Punkt[]): string => (punkty.length === 0 ? '' : `M${punkty.map(doPunktu).join('L')}`);

/** Moment odkłada się po stronie rozciąganej, a siły podłużne i poprzeczne dodatnie po stronie góry. */
const strona = (w: WielkoscWykresu): 1 | -1 => (w === 'M' ? 1 : -1);

/**
 * Wzory wykresu ze znakiem z kartki. Silnik liczy siłę poprzeczną w osiach pręta, więc jej znak zależy tam od tego, z której strony pręt narysowano.
 * Na kartce jest dodatnia, gdy obraca pręt zgodnie z zegarem, i prawy słup narysowany z góry na dół ma ten sam znak co narysowany z dołu.
 */
export function przedzialyNaRysunku(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu): Przedzial[] {
  const { osie: o } = wymagane(wynik.model.prety[nr], 'pręt');
  const przedzialy = przedzialyPreta(wynik, stan, nr, wielkosc);
  return wielkosc !== 'V' || wymagane(o[0], 'obciążenie') * wymagane(o[4], 'obciążenie') - wymagane(o[1], 'obciążenie') * wymagane(o[3], 'obciążenie') > 0 ? przedzialy : przedzialy.map((p) => ({ ...p, a: p.a.map((v) => -v) }));
}

const NA_KRZYWEJ = 12;

/** Wartości wykresu w punktach, przez które rysuje się go bez śladu załamań. W skoku miejsce jest podwojone. */
function przebieg(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu): { x: number; v: number }[] {
  return przedzialyNaRysunku(wynik, stan, nr, wielkosc).flatMap(({ od, do: dokad, a }) => {
    const h = dokad - od;
    const krzywy = Math.max(Math.abs(wymagane(a[2], 'wartość')) * h ** 2, Math.abs(wymagane(a[3], 'wartość')) * h ** 3) > 1e-6 * Math.max(Math.abs(wymagane(a[0], 'wartość')), Math.abs(wymagane(a[1], 'wartość')) * h, 1e-9);
    const ile = krzywy ? NA_KRZYWEJ : 1;
    return Array.from({ length: ile + 1 }, (_, i) => ({ x: od + (h * i) / ile, v: wartosc(a, (h * i) / ile) }));
  });
}

/** `kontur` to linia wykresu z rzędnymi na końcach pręta, `pole` to figura do wypełnienia. */
export function sciezkaWykresu(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu, rzut: Rzut, pxNaJednostke: number): { kontur: string; pole: string } {
  const p = pretNaEkranie(wynik.model.uklad, nr, rzut);
  const s = strona(wielkosc) * pxNaJednostke;
  const punkty = [p.a, ...przebieg(wynik, stan, nr, wielkosc).map(({ x, v }) => punktPreta(p, x, v * s)), p.b];
  return { kontur: lamana(punkty), pole: `${lamana(punkty)}Z` };
}

export interface Rzedna {
  x: number;
  wartosc: number;
  ekstremum: boolean;
}

/** Punkty charakterystyczne jednego pręta: końce, skoki, załamania i największe wartości w środku. */
export function rzedne(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu): Rzedna[] {
  const lista: Rzedna[] = [];
  const dodaj = (x: number, v: number, ekstremum: boolean) => {
    const q = lista.at(-1);
    if (q && Math.abs(q.x - x) < 1e-6 && Math.abs(q.wartosc - v) <= 1e-6 * Math.max(Math.abs(v), 1e-3)) return;
    lista.push({ x, wartosc: v, ekstremum });
  };
  const przedzialy = przedzialyNaRysunku(wynik, stan, nr, wielkosc);
  let nachylenie = NaN;
  for (const { od, do: dokad, a } of przedzialy) {
    const h = dokad - od;
    const pochodna = Float64Array.from({ length: a.length - 1 }, (_, k) => (k + 1) * wymagane(a[k + 1], 'wartość'));
    // Granica, na której nic się nie dzieje, bierze się z innego obciążenia i nie jest punktem charakterystycznym.
    const poprzednia = lista.at(-1);
    const gladko = poprzednia && Math.abs(poprzednia.wartosc - wymagane(a[0], 'wartość')) <= 1e-6 * Math.max(Math.abs(wymagane(a[0], 'wartość')), 1e-3) && Math.abs(nachylenie - wymagane(a[1], 'wartość')) <= 1e-5 * Math.max(Math.abs(wymagane(a[1], 'wartość')), 1e-3) && poprzednia.x > 0;
    if (gladko) lista.pop();
    else dodaj(od, wymagane(a[0], 'wartość'), false);
    for (const t of miejscaZerowe(pochodna, h)) dodaj(od + t, wartosc(a, t), true);
    dodaj(dokad, wartosc(a, h), false);
    nachylenie = wartosc(pochodna, h);
  }
  return lista;
}

/** Największa rzędna w całym układzie. Wykres, który ma w nim same zera, dostaje zero. */
export function najwieksza(wynik: Policzony, stan: Stan, wielkosc: WielkoscWykresu): number {
  const v = wynik.model.prety.reduce((m, _, nr) => przebieg(wynik, stan, nr, wielkosc).reduce((q, r) => Math.max(q, Math.abs(r.v)), m), 0);

  return bezResztek(v, skalaSil(wynik, stan));
}

/** px na kNm albo kN, żeby największa rzędna miała `najwyzej` px. */
export function skalaWykresu(wynik: Policzony, stan: Stan, wielkosc: WielkoscWykresu, najwyzej: number): number {
  const v = najwieksza(wynik, stan, wielkosc);
  return v === 0 ? 0 : najwyzej / v;
}

/** Miejsce na wykresie: koniec rzędnej w odległości `x` od początku pręta. */
export const naWykresie = (p: PretNaEkranie, x: number, v: number, wielkosc: WielkoscWykresu, pxNaJednostke: number): Punkt => punktPreta(p, x, v * strona(wielkosc) * pxNaJednostke);

// ---------------------------------------------------------------- odkształcenie

/** Oś pręta po odkształceniu. @param powiekszenie ile razy większa niż naprawdę */
export function sciezkaOdksztalcona(wynik: Policzony, stan: Stan, nr: number, rzut: Rzut, powiekszenie: number): string {
  const p = pretNaEkranie(wynik.model.uklad, nr, rzut);
  const ile = 24;
  const d = osOdksztalcona(wynik, stan, nr, ile);
  const k = (powiekszenie * rzut.skala) / 1000;
  return lamana(Array.from({ length: ile + 1 }, (_, i) => {
    const [x, y] = punktPreta(p, (p.L * i) / ile);
    return [x + k * wymagane(d[3 * i], 'wartość'), y - k * wymagane(d[3 * i + 1], 'wartość')];
  }));
}

/** Przesunięcie węzła na ekranie, px. */
export function przesuniecieWezla(stan: Stan, nr: number, rzut: Rzut, powiekszenie: number): Punkt {
  const k = powiekszenie * rzut.skala;
  return [k * wymagane(stan.ruch[6 * nr], 'ruch'), -k * wymagane(stan.ruch[6 * nr + 1], 'ruch')];
}

/** Okrągłe powiększenie, przy którym największe przesunięcie ma najwyżej `najwyzej` px. */
export function dobierzPowiekszenie(wynik: Policzony, stan: Stan, rzut: Rzut, najwyzej: number): number {
  const najdalej = wynik.model.prety.reduce((m, _, nr) => osOdksztalcona(wynik, stan, nr, 8).reduce((q, v) => Math.max(q, Math.abs(v)), m), 0);
  if (najdalej < 1e-9) return 1;
  return Math.max(okragle((1000 * najwyzej) / (najdalej * rzut.skala)), 0.01);
}

/** Największa okrągła liczba nie większa od podanej. */
export function okragle(v: number): number {
  const rzad = 10 ** Math.floor(Math.log10(v));
  return rzad * ([8, 6, 5, 4, 3, 2.5, 2, 1.5, 1].find((k) => k * rzad <= v) ?? 1);
}

// ---------------------------------------------------------------- podpory i przeguby

export interface PodporaNaEkranie {
  wezel: string;
  x: number;
  y: number;
  /** Stopnie na ekranie, o które obraca się znak narysowany pod poziomą belką. */
  obrot: number;
  znak: Znak;
}

/** Kierunek, w którym układ odchodzi od węzła: średnia z kierunków prętów. */
function odWezla(uklad: Uklad, id: string): Punkt {
  const w = wezelUkladu(uklad, id);

  return uklad.prety.reduce<Punkt>(([x, y], p) => {
    const drugi = p.od === id ? p.do : p.do === id ? p.od : null;
    if (drugi === null) return [x, y];
    const q = wezelUkladu(uklad, drugi);
    const L = Math.hypot(q.x - w.x, q.y - w.y);
    return [x + (q.x - w.x) / L, y + (q.y - w.y) / L];
  }, [0, 0]);
}

/** Znak podpory z wykładów, ten sam co przy belce, obrócony tak, jak stoi w układzie. null = węzeł nie jest podparty. */
export function podporaNaEkranie(uklad: Uklad, id: string, rzut: Rzut, polowaPreta = 2): PodporaNaEkranie | null {
  const w = wezelUkladu(uklad, id);
  const { podpora } = w;
  const v = podpora?.wiezy;

  if (!v || !(trzyma(v.x) || trzyma(v.y) || trzyma(v.wokolZ))) return null;
  const [x, y] = rzut.px(w.x, w.y);
  const [dx, dy] = odWezla(uklad, id);
  const wlasny = -(podpora.obrot?.z ?? 0);
  const rysuj = (wiezy: Parameters<typeof znakPodpory>[0]['wiezy'], obrot: number, strona: -1 | 0 | 1, pol = polowaPreta): PodporaNaEkranie =>
    ({ wezel: id, x, y, obrot, znak: znakPodpory({ wiezy }, { x: 0, yGora: -pol, yDol: pol, strona }) });
  if (v.wokolZ === 'zablokowany') {
    // Ściana stoi w poprzek pręta, po drugiej stronie niż on.
    const poziomo = Math.abs(dx) >= Math.abs(dy);
    return poziomo ? rysuj({ pion: v.y, wzdluz: v.x, obrot: v.wokolZ }, wlasny, dx > 0 ? -1 : 1, 7) : rysuj({ pion: v.x, wzdluz: v.y, obrot: v.wokolZ }, (dy > 0 ? 90 : -90) + wlasny, 1, 7);
  }
  // Wałek, który trzyma tylko w poziomie, opiera się o ścianę z boku.
  if (!trzyma(v.y) && trzyma(v.x)) return rysuj({ pion: v.x, wzdluz: 'wolny', obrot: v.wokolZ }, (dx > 0 ? 90 : -90) + wlasny, 0);
  return rysuj({ pion: v.y, wzdluz: v.x, obrot: v.wokolZ }, wlasny + (dy < -0.5 && Math.abs(dx) < 0.5 ? 180 : 0), 0);
}

export interface PrzegubNaEkranie {
  x: number;
  y: number;
  /** null = przegub obejmuje wszystkie pręty w węźle. */
  pret: string | null;
}

/** Odległość kółka od węzła, gdy przegub ma tylko jeden z prętów. */
const PRZY_WEZLE = 9;

export function przegubyUkladu(uklad: Uklad, rzut: Rzut): PrzegubNaEkranie[] {
  const wolny = (p: Uklad['prety'][number], k: 'od' | 'do') => p.praca === 'osiowa' || (k === 'od' ? p.koniecOd : p.koniecDo)?.obrot === 'wolny';
  return uklad.wezly.flatMap((w): PrzegubNaEkranie[] => {
    const konce = uklad.prety.flatMap((p, nr) => (['od', 'do'] as const).filter((k) => p[k] === w.id).map((k) => ({ p, nr, k })));
    const zwolnione = konce.filter(({ p, k }) => wolny(p, k));
    if (zwolnione.length === 0) return [];
    const [x, y] = rzut.px(w.x, w.y);
    // Dwa pręty i jeden przegub to po prostu przegub w węźle.
    if (zwolnione.length >= konce.length - 1) return [{ x, y, pret: null }];
    return zwolnione.map(({ p, nr, k }) => {
      const q = pretNaEkranie(uklad, nr, rzut);
      const s = k === 'od' ? 1 : -1;
      return { x: x + s * q.wzdluz[0] * PRZY_WEZLE, y: y + s * q.wzdluz[1] * PRZY_WEZLE, pret: p.id };
    });
  });
}

/** Najbliższe miejsce na układzie, m od początku pręta, i odległość w px. */
export function najblizszyPunkt(uklad: Uklad, rzut: Rzut, [x, y]: Punkt): { pret: number; x: number; odleglosc: number } {
  return uklad.prety.reduce((naj, _, nr) => {
    const p = pretNaEkranie(uklad, nr, rzut);
    const dl = p.L * rzut.skala;
    const t = Math.min(Math.max((x - p.a[0]) * p.wzdluz[0] + (y - p.a[1]) * p.wzdluz[1], 0), dl);
    const odleglosc = Math.hypot(x - p.a[0] - t * p.wzdluz[0], y - p.a[1] - t * p.wzdluz[1]);
    return odleglosc < naj.odleglosc ? { pret: nr, x: t / rzut.skala, odleglosc } : naj;
  }, { pret: 0, x: 0, odleglosc: Infinity });
}

/** Które przesunięcia i obroty trzyma podpora. */
export const trzymaneRuchy = (p: PodporaWezla | undefined): ('x' | 'y' | 'wokolZ')[] => (['x', 'y', 'wokolZ'] as const).filter((r) => p !== undefined && trzyma(p.wiezy[r]));

