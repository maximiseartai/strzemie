/** Jak ugięta belka układa się na proste części, zanim się rozpadnie. */
import { zaokraglijX, type Model } from '../model.ts';
import { ostatniaStacja, pierwszaStacja } from '../statyka/uklad.ts';
import type { PolaStanu, Tablica } from '../wyniki.ts';
import type { Cialo } from './czesci.ts';
import type { Pekniecie } from './typy.ts';
import { MM, wartosc } from './wspolne.ts';

/** Bez płynięcia po odciążeniu zostaje ok. ćwierć ugięcia (JCU, belka B, research/08, 5.4). */
export const ZOSTAJE = 0.24;

/**
 * Ugięcie części bez załamania w przegubie, mm: na długości przegubu belkę zastępuje prosta styczna, a całe załamanie zostaje w pęknięciu.
 * Wartości są w stacjach modelu, sensowne tylko od `odX` do `doX`.
 */
function ugiecieBezPrzegubow(model: Model, pola: PolaStanu, pekniecia: readonly Pekniecie[], odX: number, doX: number): Tablica {
  const h = model.geometria.h * MM;
  const { x } = model;
  const w = pola.ugiecie.map((v) => (Number.isFinite(v) ? v : 0));
  const zasieg = 0.45 * h;
  // Część, która zostaje na podporze, nie ma przy niej załamania.
  const przegub = (xp: number, strona: 1 | -1) =>
    pekniecia.some((p) => p.ksztalt === 'poprzeczne' && Math.abs(p.x - xp) < 1e-9 && p.naPodporze !== (strona === 1 ? 'prawa' : 'lewa'));
  if (doX - odX < 2.5 * zasieg) return w;
  for (const [koniec, strona] of [[odX, 1], [doX, -1]] as const) {
    if (!przegub(koniec, strona) || koniec <= 0 || koniec >= x[x.length - 1]!) continue;
    const od = koniec + strona * zasieg;
    const i = strona === 1 ? ostatniaStacja(x, od) : pierwszaStacja(x, od);
    const s = pochylenie(x, pola.ugiecie, x[i]!, odX, doX);
    for (let k = i; k >= 0 && k < x.length && strona * (x[k]! - koniec) >= -1e-9; k -= strona) w[k] = pola.ugiecie[i]! + s * (x[k]! - x[i]!);
  }
  return w;
}

/** Kształt jednej części w wybranej chwili przed zniszczeniem. */
export interface KsztaltCzesci {
  /** Położenie sztywnej części: przesunięcie jej środka masy i obrót. */
  start: { dx: number; dy: number; obrot: number };
  /** Wygięcie względem tej prostej, mm, dodatnie w dół, w stacjach modelu. */
  wygiecie: Tablica;
}

type Zakres = Pick<Cialo, 'odX' | 'doX' | 'nieruchome' | 'cx' | 'cy'>;

/**
 * Dzieli ugiętą belkę na proste części i to, o co każda jest wygięta. Prosta przechodzi przez podporę i koniec przy pęknięciu, więc całe
 * załamanie w przegubie widać jako rozwarcie rysy, a nie jako łuk. W poziomie części rozsuwają się tak, żeby stykały się na osi obojętnej:
 * o tyle popękana belka naprawdę się wydłuża.
 */
export function ksztalty(model: Model, pola: PolaStanu, pekniecia: readonly Pekniecie[], czesci: readonly Zakres[]): KsztaltCzesci[] {
  const { x } = model;
  const wynik = czesci.map((c): KsztaltCzesci => {
    const w = ugiecieBezPrzegubow(model, pola, pekniecia, c.odX, c.doX);
    const w0 = (gdzie: number) => wartosc(x, w, zaokraglijX(gdzie), gdzie >= c.doX - 1e-9 ? 'lewa' : 'prawa');
    const podpory = c.nieruchome ? [] : model.projekt.belka.podpory.map((p) => p.x).filter((v) => v >= c.odX - 1e-6 && v <= c.doX + 1e-6);
    const [a, b] = podpory.length >= 2 ? [Math.min(...podpory), Math.max(...podpory)]
      : podpory.length === 1 && podpory[0]! - c.odX < 0.2 * (c.doX - c.odX) ? [podpory[0]!, c.doX]
        : podpory.length === 1 && c.doX - podpory[0]! < 0.2 * (c.doX - c.odX) ? [c.odX, podpory[0]!] : [c.odX, c.doX];
    const s = c.nieruchome || b - a < 1e-9 ? 0 : (w0(b) - w0(a)) / (b - a);
    const przy = c.nieruchome ? 0 : podpory.length === 1 ? w0(podpory[0]!) - s * podpory[0]! : w0(a) - s * a;
    const obrot = -Math.atan(s * MM);
    // Punkt na spodzie belki, wokół którego się obróciła, zostaje na swojej wysokości.
    const xr = podpory[0] ?? (a + b) / 2;
    const dy = -(przy + s * xr) * MM + Math.sin(obrot) * (c.cx - xr) + Math.cos(obrot) * c.cy - c.cy;
    const dx = xr + Math.cos(obrot) * (c.cx - xr) - Math.sin(obrot) * c.cy - c.cx;
    return { start: c.nieruchome ? { dx: 0, dy: 0, obrot: 0 } : { dx, dy, obrot }, wygiecie: w.map((v, i) => v - przy - s * x[i]!) };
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
    const p = pekniecia.find((q) => Math.abs(q.x - czesci[i]!.odX) < 1e-9);
    if (p) rozsuniecie[i] = rozsuniecie[i - 1]! + naOsi(i - 1, p.x, p.yOsi) - naOsi(i, p.x, p.yOsi);
  }
  const stala = czesci.findIndex((c) => c.nieruchome);
  const zeSciana = pekniecia.some((p) => p.x < 1e-6);
  const odejmij = stala >= 0 ? rozsuniecie[stala]! : zeSciana ? rozsuniecie[0]! + 0 : (rozsuniecie[0]! + rozsuniecie.at(-1)!) / 2;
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

/** Nachylenie osi, mm na m, z różnicy w odległości jednej stacji, nie dalej niż do końca części. */
function pochylenie(x: Tablica, w: Tablica, gdzie: number, odX: number, doX: number): number {
  let a = pierwszaStacja(x, gdzie);
  let b = ostatniaStacja(x, gdzie);
  while (a > 0 && x[a - 1]! >= odX - 1e-9 && x[b]! - x[a]! < 1e-3) a--;
  while (b < x.length - 1 && x[b + 1]! <= doX + 1e-9 && x[b]! - x[a]! < 1e-3) b++;
  return b > a && x[b]! > x[a]! ? (w[b]! - w[a]!) / (x[b]! - x[a]!) : 0;
}
