/** Jak ugięta belka układa się na proste części, zanim się rozpadnie. */
import { zaokraglijX, type Model } from '../model.ts';
import { ostatniaStacja, pierwszaStacja } from '../statyka/uklad.ts';
import type { PolaStanu, Tablica } from '../wyniki.ts';
import type { Cialo } from './czesci.ts';
import { lyzwa, polaczeniaBelki, prowadnica } from './polaczenia.ts';
import type { Pekniecie } from './typy.ts';
import { MM, wartosc } from './wspolne.ts';

/** Bez płynięcia po odciążeniu zostaje ok. ćwierć ugięcia (JCU, belka B, research/08, 5.4). */
export const ZOSTAJE = 0.24;

/**
 * Ugięcie części bez załamania w przegubie, mm: na długości przegubu belkę zastępuje prosta styczna, a całe załamanie zostaje w pęknięciu.
 * Wartości są w stacjach pól, sensowne tylko od `odX` do `doX`.
 */
function ugiecieBezPrzegubow(model: Model, pola: PolaStanu, pekniecia: readonly Pekniecie[], odX: number, doX: number): Tablica {
  const h = model.geometria.h * MM;
  const { x } = pola;
  const w = pola.ugiecie.map((v) => (Number.isFinite(v) ? v : 0));
  const zasieg = 0.45 * h;
  // Część, która zostaje na podporze, nie ma przy niej załamania.
  const przegub = (xp: number, strona: 1 | -1) =>
    pekniecia.some((p) => p.ksztalt === 'poprzeczne' && Math.abs(p.x - xp) < 1e-9 && p.naPodporze !== (strona === 1 ? 'prawa' : 'lewa'));
  if (doX - odX < 2.5 * zasieg) return w;
  for (const [koniec, strona] of [[odX, 1], [doX, -1]] as const) {
    // Na końcu belki przegub plastyczny jest tylko w łyżwie, bo ona jest środkiem dłuższej belki.
    const naKoncu = koniec <= 0 || koniec >= x[x.length - 1]!;
    if (!przegub(koniec, strona) || (naKoncu && !naLyzwie(model, koniec))) continue;
    const od = koniec + strona * zasieg;
    const i = strona === 1 ? ostatniaStacja(x, od) : pierwszaStacja(x, od);
    const s = pochylenie(x, pola.ugiecie, x[i]!, odX, doX);
    for (let k = i; k >= 0 && k < x.length && strona * (x[k]! - koniec) >= -1e-9; k -= strona) w[k] = pola.ugiecie[i]! + s * (x[k]! - x[i]!);
  }
  return w;
}

const naLyzwie = (model: Model, x: number): boolean => model.projekt.belka.podpory.some((p) => lyzwa(p) && Math.abs(p.x - x) < 1e-6);

/** Kształt jednej części w wybranej chwili przed zniszczeniem. */
export interface KsztaltCzesci {
  /** Położenie sztywnej części: przesunięcie jej środka masy i obrót. */
  start: { dx: number; dy: number; obrot: number };
  x: Tablica;
  /** Wygięcie względem tej prostej, mm, dodatnie w dół, w stacjach `x`. */
  wygiecie: Tablica;
}

type Zakres = Pick<Cialo, 'odX' | 'doX' | 'nieruchome' | 'cx' | 'cy'>;

/**
 * Dzieli ugiętą belkę na proste części i to, o co każda jest wygięta. Prosta przechodzi przez podporę i koniec przy pęknięciu, więc całe
 * załamanie w przegubie widać jako rozwarcie rysy, a nie jako łuk. W poziomie części rozsuwają się tak, żeby stykały się na osi obojętnej:
 * o tyle popękana belka naprawdę się wydłuża.
 */
export function ksztalty(model: Model, pola: PolaStanu, pekniecia: readonly Pekniecie[], czesci: readonly Zakres[]): KsztaltCzesci[] {
  const { x } = pola;
  const polaczenia = polaczeniaBelki(model).map((g) => g.x);
  const przeciete = (v: number) => polaczenia.some((g) => Math.abs(g - v) < 1e-9);
  const wynik = czesci.map((c): KsztaltCzesci => {
    const w = doKoncow(x, ugiecieBezPrzegubow(model, pola, pekniecia, c.odX, c.doX), przeciete(c.odX) ? c.odX : null, przeciete(c.doX) ? c.doX : null);
    const w0 = (gdzie: number) => wartosc(x, w, zaokraglijX(gdzie), gdzie >= c.doX - 1e-9 ? 'lewa' : 'prawa');
    const prowadzi = c.nieruchome ? undefined : prowadnica(model, pekniecia, c);
    if (prowadzi) {
      // Łyżwa nie daje się części obrócić, więc sztywna część opada prosto, a całe wygięcie jest poza nią.
      const w1 = w0(zaokraglijX(prowadzi.x));
      return { x, start: { dx: 0, dy: -w1 * MM, obrot: 0 }, wygiecie: w.map((v) => v - w1) };
    }
    const podpory = c.nieruchome ? [] : model.projekt.belka.podpory.filter((p) => !lyzwa(p)).map((p) => p.x).filter((v) => v >= c.odX - 1e-6 && v <= c.doX + 1e-6);
    // Część przypięta do sąsiedniej prostuje się po pęknięciu, więc połączenie musi leżeć na jej prostej. Inaczej rozeszłoby się na obrazie.
    const polaczenie = przeciete(c.odX) === przeciete(c.doX) ? null : przeciete(c.odX) ? c.odX : c.doX;
    const [a, b] = polaczenie !== null && podpory.length === 1 && Math.abs(podpory[0]! - polaczenie) > 0.2 * (c.doX - c.odX)
      ? [Math.min(podpory[0]!, polaczenie), Math.max(podpory[0]!, polaczenie)]
      : podpory.length >= 2 ? [Math.min(...podpory), Math.max(...podpory)]
      : podpory.length === 1 && podpory[0]! - c.odX < 0.2 * (c.doX - c.odX) ? [podpory[0]!, c.doX]
        : podpory.length === 1 && c.doX - podpory[0]! < 0.2 * (c.doX - c.odX) ? [c.odX, podpory[0]!] : [c.odX, c.doX];
    const s = c.nieruchome || b - a < 1e-9 ? 0 : (w0(b) - w0(a)) / (b - a);
    const przy = c.nieruchome ? 0 : podpory.length === 1 ? w0(podpory[0]!) - s * podpory[0]! : w0(a) - s * a;
    const obrot = -Math.atan(s * MM);
    // Punkt na spodzie belki, wokół którego się obróciła, zostaje na swojej wysokości.
    const xr = podpory[0] ?? (a + b) / 2;
    const dy = -(przy + s * xr) * MM + Math.sin(obrot) * (c.cx - xr) + Math.cos(obrot) * c.cy - c.cy;
    const dx = xr + Math.cos(obrot) * (c.cx - xr) - Math.sin(obrot) * c.cy - c.cx;
    return { x, start: c.nieruchome ? { dx: 0, dy: 0, obrot: 0 } : { dx, dy, obrot }, wygiecie: w.map((v, i) => v - przy - s * x[i]!) };
  });
  const yc = model.geometria.yc * MM;
  const naOsi = (i: number, xp: number, y: number) => {
    const { start: { dx, obrot }, wygiecie } = wynik[i]!;
    const c = czesci[i]!;
    // Przekrój na końcu części jest obrócony razem z nią, a do tego o własne pochylenie wygiętej osi.
    const x1 = xp + pochylenie(x, wygiecie, zaokraglijX(xp), c.odX, c.doX) * MM * (y - yc);
    return c.cx + dx + Math.cos(obrot) * (x1 - c.cx) - Math.sin(obrot) * (y - c.cy);
  };
  const rozsuniecie = new Float64Array(czesci.length);
  for (let i = 1; i < czesci.length; i++) {
    const { odX } = czesci[i]!;
    const p = pekniecia.find((q) => Math.abs(q.x - odX) < 1e-9);
    if (!p && przeciete(odX)) rozsuniecie[i] = rozsuniecie[i - 1]! + naOsi(i - 1, odX, yc) - naOsi(i, odX, yc);
    if (p) rozsuniecie[i] = rozsuniecie[i - 1]! + naOsi(i - 1, p.x, p.yOsi) - naOsi(i, p.x, p.yOsi);
  }
  const stala = czesci.findIndex((c) => c.nieruchome);
  const zeSciana = pekniecia.some((p) => p.x < 1e-6);
  const prowadzona = czesci.findIndex((c) => !c.nieruchome && prowadnica(model, pekniecia, c) !== undefined);
  // Pęknięcie w łyżwie na końcu belki: część dotyka tam swojego odbicia, więc jej oś obojętna zostaje na osi symetrii.
  const wLyzwie = prowadzona < 0 ? ([[0, 0], [czesci.length - 1, x[x.length - 1]!]] as const).flatMap(([i, koniec]) => {
    const p = naLyzwie(model, koniec) && pekniecia.find((q) => Math.abs(q.x - koniec) < 1e-6);
    return p ? [rozsuniecie[i]! - (koniec - naOsi(i, koniec, p.yOsi))] : [];
  })[0] : undefined;
  const odejmij = stala >= 0 ? rozsuniecie[stala]! : prowadzona >= 0 ? rozsuniecie[prowadzona]! : wLyzwie !== undefined ? wLyzwie : zeSciana ? rozsuniecie[0]! + 0 : (rozsuniecie[0]! + rozsuniecie.at(-1)!) / 2;
  wynik.forEach((q, i) => {
    const c = czesci[i]!;
    if (c.nieruchome) return;
    const o = rozsuniecie[i]! - odejmij;
    q.start.dx += o;
    // Obrócona część przesunęła się po podporze, więc opiera się na niej innym miejscem spodu.
    if (model.projekt.belka.podpory.some((p) => p.x >= c.odX - 1e-6 && p.x <= c.doX + 1e-6)) q.start.dy += o * Math.tan(q.start.obrot);
  });
  return wynik;
}

/** Za połączeniem jest już inna część, więc ugięcie tej biegnie tam płasko. Bez tego uskok w łyżwie wyglądałby jak załamanie. */
function doKoncow(x: Tablica, w: Tablica, odX: number | null, doX: number | null): Tablica {
  const wynik = w.slice();
  if (odX !== null) wynik.fill(w[ostatniaStacja(x, odX)]!, 0, ostatniaStacja(x, odX));
  if (doX !== null) wynik.fill(w[pierwszaStacja(x, doX)]!, pierwszaStacja(x, doX));
  return wynik;
}

/** Gdzie jest na wygiętej części punkt, który w prostej belce był w (`x`, `y`). Tak samo wygina ją scena. Wymiary w m, w układzie części. */
export function kotwa({ geometria }: Model, { x: stacje, wygiecie }: KsztaltCzesci, { odX, doX }: Pick<Zakres, 'odX' | 'doX'>, x: number, y: number): { x: number; y: number } {
  const w = wartosc(stacje, wygiecie, x, x >= doX - 1e-9 ? 'lewa' : 'prawa');
  return { x: x + pochylenie(stacje, wygiecie, x, odX, doX) * MM * (y - geometria.yc * MM), y: y - w * MM };
}

/** Nachylenie osi, mm na m, z różnicy w odległości jednej stacji, nie dalej niż do końca części. */
function pochylenie(x: Tablica, w: Tablica, gdzie: number, odX: number, doX: number): number {
  let a = pierwszaStacja(x, gdzie);
  let b = ostatniaStacja(x, gdzie);
  while (a > 0 && x[a - 1]! >= odX - 1e-9 && x[b]! - x[a]! < 1e-3) a--;
  while (b < x.length - 1 && x[b + 1]! <= doX + 1e-9 && x[b]! - x[a]! < 1e-3) b++;
  return b > a && x[b]! > x[a]! ? (w[b]! - w[a]!) / (x[b]! - x[a]!) : 0;
}
