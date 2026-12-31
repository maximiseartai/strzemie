/**
 * Pola belki w tablicy, którą czyta shader. Wiersz tablicy to jedna czwórka wielkości, kolumna to miejsce na belce.
 * Zmiana obciążenia przepisuje tylko tę tablicę, geometria zostaje.
 *
 *   0  ugięcie m, pochylenie osi, wartość mapy przekroju (0 do 1), kąt skręcenia rad
 *   1  σ betonu na górze, σ betonu na dole, wysokość zera naprężeń od spodu m (-1 = rozkład liniowy), σ strzemion
 *   2  szerokość rysy od zginania względem granicy, jej wysokość m (ujemna = od góry, 0 = brak rys), przesunięcie wzdłuż belki m
 *   3  szerokość rysy ukośnej względem granicy, jej kierunek od ścinania (1 = wznosi się w prawo, 0 = brak), kierunek spirali od skręcania
 *   4+ σ grup prętów, po cztery w wierszu
 *
 * Trzy ostatnie wiersze ma tylko belka, która zgina się w dwóch płaszczyznach albo ma siłę podłużną. W zwykłej są w nich zera.
 *
 *   W_BOK          ugięcie w bok m, pochylenie osi w bok, wysokość wykresu na bryle w pionie i w bok, m
 *   W_PLASZCZYZNA  odkształcenie w promilach: przy spodzie w osi, na metr w górę i na metr ku patrzącemu, stan (0 = brak, 1 = cały, 2 = w rysie)
 *   W_SKRAJNE      największe i najmniejsze odkształcenie w narożach, σ betonu przy jednym i przy drugim
 */
import type { Geometria, Model, PolaStanu, Tablica, UkladZmienny } from '@strzemie/silnik';
import { element, wymagane } from '@strzemie/silnik/krotki';

export const KOLUMNY = 512;
/** Belka jedzie wzdłuż tylko wtedy, gdy nic jej tam nie trzyma. Trzeci kanał tego wiersza. */
export const W_PRZESUWU = 2;
export const WIERSZ_GRUP = 4;
export const W_BOK = WIERSZ_GRUP + 6;
export const W_PLASZCZYZNA = W_BOK + 1;
export const W_SKRAJNE = W_BOK + 2;
export const WIERSZE = W_BOK + 3;

/** Brak wartości po jednej stronie, na przykład na końcu pręta, nie psuje wartości po drugiej. */
const miedzy = (a: number, b: number, t: number) =>
  Number.isNaN(a) ? b : Number.isNaN(b) ? a : a === b ? a : a + (b - a) * t;

export interface WStacjach {
  readonly x: Tablica;
}

export function wMiejscu<P extends WStacjach>(zapis: P, ktore: (zapis: P) => ArrayLike<number>, x: number): number {
  const { x: stacje } = zapis;
  const pole = ktore(zapis);
  let a = 0;
  let b = stacje.length - 1;
  while (b - a > 1) {
    const s = (a + b) >> 1;
    if (element(stacje, s) <= x) a = s;
    else b = s;
  }
  const dl = element(stacje, b) - element(stacje, a);
  return miedzy(element(pole, a), element(pole, b), dl > 0 ? Math.min(Math.max((x - element(stacje, a)) / dl, 0), 1) : 1);
}

/** Ta sama interpolacja, której używa shader. */
export function probka(dane: Float32Array, L: number, wiersz: number, kanal: number, x: number): number {
  const u = Math.min(Math.max(x / L, 0), 1) * (KOLUMNY - 1);
  const i = Math.min(Math.floor(u), KOLUMNY - 2);
  const o = (wiersz * KOLUMNY + i) * 4 + kanal;
  return element(dane, o) + (element(dane, o + 4) - element(dane, o)) * (u - i);
}

/** Wykres rysowany na bryle: wartości w obu płaszczyznach i ile metrów na ekranie ma jednostka. */
export interface WykresPol extends WStacjach {
  pion: Tablica;
  bok: Tablica | null;
  skala: number;
}

/** Kolumny, z których liczy się pochylenie w kolumnie `i`. Nie sięgają za przegub, bo załamanie albo uskok wyszłyby jako stroma rampa. */
function sasiednie(i: number, dx: number, przeguby: readonly number[]): [number, number] {
  const x = i * dx;
  const wolne = (od: number, doo: number) => !przeguby.some((g) => g > od + 1e-9 && g <= doo + 1e-9);
  return [i > 0 && wolne(x - dx, x) ? i - 1 : i, i < KOLUMNY - 1 && wolne(x, x + dx) ? i + 1 : i];
}

/** Najdalsze miejsce belki, która nie stoi, przebywa taką część drogi do podłogi. Nic nie wychodzi wtedy z kadru. */
export const WYCHYLENIE = 0.55;

/** Belka, która nie stoi, w pełnym wychyleniu: jej sztywne części przesunięte tak, jak pozwalają podpory. `amplituda` to największe przesunięcie, m. */
export function polaRuchu(model: Model, { ruch, kierunek }: UkladZmienny, amplituda: number): Float32Array<ArrayBuffer> {
  const dane = new Float32Array(KOLUMNY * WIERSZE * 4);
  const dx = model.projekt.belka.dlugosc / (KOLUMNY - 1);
  const [wiersz, kanal] = kierunek === 'pion' ? [0, 0] : kierunek === 'bok' ? [W_BOK, 0] : [W_PRZESUWU, 2];
  for (let i = 0; i < KOLUMNY; i++) {
    const t = ruch.findLast((q) => q.od <= i * dx + 1e-9) ?? wymagane(ruch[0], 'część ruchomej belki');
    const o = (wiersz * KOLUMNY + i) * 4 + kanal;
    dane[o] = amplituda * (t.przesuniecie + t.przyrost * (i * dx - t.od));
    if (kierunek !== 'wzdluz') dane[o + 1] = amplituda * t.przyrost;
    // Bez wyniku nie ma rys ani naprężeń, a przekrój uchodzi za niezarysowany.
    dane[(KOLUMNY + i) * 4 + 2] = -1;
  }
  return dane;
}

export interface UdzialMapy extends WStacjach {
  readonly czescGranicy: Tablica;
}

interface Kolumny {
  readonly lewa: Uint16Array;
  readonly udzial: Float32Array;
}

function kolumnyMiedzyStacjami(stacje: Tablica, L: number): Kolumny {
  const dx = L / (KOLUMNY - 1);
  const lewa = new Uint16Array(KOLUMNY);
  const udzial = new Float32Array(KOLUMNY);

  for (let i = 0, a = 0; i < KOLUMNY; i++) {
    const x = Math.min(i * dx, L);

    while (a < stacje.length - 2 && element(stacje, a + 1) <= x) a++;
    const dl = element(stacje, a + 1) - element(stacje, a);
    lewa[i] = a;
    udzial[i] = dl > 0 ? Math.min((x - element(stacje, a)) / dl, 1) : 1;
  }

  return { lewa, udzial };
}

/** Tablica dla shadera. */
export function utworzPola(model: Model, pola: PolaStanu, mapa: UdzialMapy | null, wykres: WykresPol | null = null): Float32Array<ArrayBuffer> {
  const dane = new Float32Array(KOLUMNY * WIERSZE * 4);
  const { geometria, projekt } = model;
  const L = projekt.belka.dlugosc;
  const h = geometria.h / 1000;
  const dx = L / (KOLUMNY - 1);
  const ustaw = (wiersz: number, kanal: number, i: number, v: number) => {
    // Nieskończone wytężenie ma być po prostu czerwone, a brak danych bez koloru.
    dane[(wiersz * KOLUMNY + i) * 4 + kanal] = Number.isNaN(v) ? 0 : Math.min(Math.max(v, -1e6), 1e6);
  };

  const kolumnyPol = kolumnyMiedzyStacjami(pola.x, L);
  const { lewa } = kolumnyPol;
  const kolumnyDla = ({ x }: WStacjach): Kolumny => (x === pola.x ? kolumnyPol : kolumnyMiedzyStacjami(x, L));
  const przepisz = (wiersz: number, kanal: number, pole: ArrayLike<number>, mnoznik = 1, kolumny: Kolumny = kolumnyPol) => {
    for (let i = 0; i < KOLUMNY; i++) {
      const a = element(kolumny.lewa, i);
      ustaw(wiersz, kanal, i, miedzy(element(pole, a), element(pole, a + 1), element(kolumny.udzial, i)) * mnoznik);
    }
  };
  const czytaj = (wiersz: number, kanal: number, i: number) => element(dane, (wiersz * KOLUMNY + i) * 4 + kanal);

  // Belka bez skończonego ugięcia zostaje prosta, a dymek pokazuje kreskę zamiast liczby.
  przepisz(0, 0, pola.ugiecie.map((v) => (Number.isFinite(v) ? v : 0)), 1e-3);
  const przeguby = (projekt.belka.przeguby ?? []).map((g) => g.x);
  for (let i = 0; i < KOLUMNY; i++) {
    const [a, b] = sasiednie(i, dx, przeguby);
    ustaw(0, 1, i, b > a ? (czytaj(0, 0, b) - czytaj(0, 0, a)) / ((b - a) * dx) : 0);
  }
  if (mapa) przepisz(0, 2, mapa.czescGranicy, 1, kolumnyDla(mapa));
  przepisz(0, 3, pola.katSkrecenia, 1e-3);
  przepisz(1, 0, pola.sigmaBetonuGora);
  przepisz(1, 1, pola.sigmaBetonuDol);
  przepisz(1, 3, pola.sigmaStrzemion);
  przepisz(2, 0, pola.rysa, 1 / projekt.parametry.wMax);
  przepisz(3, 0, pola.rysaSkosna, 1 / projekt.parametry.wMax);
  pola.sigmaPretow.forEach((sigma, g) => przepisz(WIERSZ_GRUP + (g >> 2), g & 3, sigma));

  if (pola.bok) {
    przepisz(W_BOK, 0, pola.bok.ugiecie.map((v) => (Number.isFinite(v) ? v : 0)), 1e-3);
    for (let i = 0; i < KOLUMNY; i++) {
      const [a, b] = sasiednie(i, dx, przeguby);
      ustaw(W_BOK, 1, i, b > a ? (czytaj(W_BOK, 0, b) - czytaj(W_BOK, 0, a)) / ((b - a) * dx) : 0);
    }
  }
  if (wykres) {
    przepisz(W_BOK, 2, wykres.pion, wykres.skala, kolumnyDla(wykres));
    if (wykres.bok) przepisz(W_BOK, 3, wykres.bok, wykres.skala, kolumnyDla(wykres));
  }
  zapiszRysy(model, pola, h, { lewa, ustaw });
  if (pola.plaszczyzna) zapiszPlaszczyzne(model, pola, pola.plaszczyzna, { lewa, ustaw });
  return dane;
}

/** Odkształcenia w narożach, z których powstają kolory w poprzek belki i wysokość rys na każdej ścianie. */
export function skrajneOdksztalcenia({ obrys }: Geometria, e0: number, ky: number, kz: number): [max: number, min: number] {
  let [max, min] = [-Infinity, Infinity];
  for (const { y, z } of obrys) {
    const e = e0 + ky * y + kz * z;
    if (e > max) max = e;
    if (e < min) min = e;
  }
  return [max, min];
}

/** Jak w `zapiszRysy`: stan przekroju się nie miesza, więc kolumna bierze stację po swojej lewej stronie. */
function zapiszPlaszczyzne({ geometria, stal: { fyk } }: Model, pola: PolaStanu, { eps0, ky, kz }: NonNullable<PolaStanu['plaszczyzna']>, { lewa, ustaw }: Dostep): void {
  for (let i = 0; i < KOLUMNY; i++) {
    const k = element(lewa, i);
    const [e, a, b] = [element(eps0, k), element(ky, k), element(kz, k)];
    const [max, min] = skrajneOdksztalcenia(geometria, e, a, b);
    const wRysie = pola.zarysowany[k] === 1;
    const [gora, dol] = [element(pola.sigmaBetonuGora, k), element(pola.sigmaBetonuDol, k)];
    // Cały przekrój jest sprężysty, więc naprężenie w każdym punkcie ma ten sam stosunek do odkształcenia. W rysie beton nic nie ciągnie.
    const E = Math.max(Math.abs(gora), Math.abs(dol)) / Math.max(Math.abs(max), Math.abs(min), 1e-12);
    ustaw(W_PLASZCZYZNA, 0, i, e);
    ustaw(W_PLASZCZYZNA, 1, i, a * 1000);
    ustaw(W_PLASZCZYZNA, 2, i, b * 1000);
    ustaw(W_PLASZCZYZNA, 3, i, wRysie ? 2 : 1);
    ustaw(W_SKRAJNE, 0, i, max);
    ustaw(W_SKRAJNE, 1, i, min);
    ustaw(W_SKRAJNE, 2, i, wRysie ? 0 : E * max);
    ustaw(W_SKRAJNE, 3, i, wRysie ? Math.min(gora, dol, 0) : E * min);
    if (!wRysie || max <= 0) continue;
    // Rysa idzie od najbardziej rozciąganego naroża w stronę osi obojętnej, a nie prosto w górę.
    const plynie = pola.sigmaPretow.some((t) => element(t, k) >= 0.999 * fyk);
    const doOsi = max / Math.max(Math.hypot(a, b) * 1000, 1e-9);
    ustaw(2, 1, i, (a > 0 ? -1 : 1) * Math.min((plynie ? DO_OSI_PO_PLYNIECIU : DO_OSI) * doOsi, 1e3));
  }
}

/** Rysa od zginania kończy się przed osią obojętną, a gdy pręty płyną, podchodzi do niej bliżej. W2. */
const DO_OSI = 0.9;
const DO_OSI_PO_PLYNIECIU = 0.95;

/** Od takiej części wpływu siły poprzecznej skręcanie zmienia kształt rysy. */
const SKRECA = 0.4;

interface Dostep {
  lewa: Uint16Array;
  ustaw: (wiersz: number, kanal: number, i: number, v: number) => void;
}

/** Tu nie ma wartości pośrednich: przekrój jest zarysowany albo nie, więc każda kolumna bierze stację po swojej lewej stronie. */
function zapiszRysy(model: Model, pola: PolaStanu, h: number, { lewa, ustaw }: Dostep): void {
  const { geometria: g, stal: { fyk }, beton: { fctm } } = model;
  // Rysa owija belkę, gdy skręcanie znaczy dla niej tyle co siła poprzeczna. Do tego porównania wystarczą przybliżone nośności samego betonu, kNm i kN.
  const Tc = (wymagane(g.rury(0)[0], 'wartość').oporBetonu * fctm) / 1e6;
  const Vc = (0.2 * fctm * g.bw * g.h) / 1000;
  for (let i = 0; i < KOLUMNY; i++) {
    const k = element(lewa, i);
    const odGory = element(pola.sily.M, k) < 0;
    const zarysowany = pola.zarysowany[k] === 1;
    // Przy samym zginaniu bez prętów silnik osi nie podaje, bo beton jest wtedy przecięty prawie na wylot.
    const osOdSpodu = Number.isNaN(pola.yOsi[k]) ? (odGory ? 0.1 : 0.9) * h : element(pola.yOsi, k) / 1000;
    ustaw(1, 2, i, zarysowany ? osOdSpodu : -1);
    const plynie = pola.sigmaPretow.some((t) => element(t, k) >= 0.999 * fyk);
    const wysokosc = (plynie ? DO_OSI_PO_PLYNIECIU : DO_OSI) * (odGory ? h - osOdSpodu : osOdSpodu);
    ustaw(2, 1, i, zarysowany ? (odGory ? -wysokosc : wysokosc) : 0);
    const skosne = element(pola.rozstawRysSkosnych, k) > 0;
    const [V, T] = [element(pola.sily.V, k), element(pola.sily.T, k)];
    const spirala = Math.abs(T) / Tc > SKRECA * (Math.abs(V) / Vc);
    ustaw(3, 1, i, skosne ? (V < 0 ? -1 : 1) : 0);
    ustaw(3, 2, i, skosne && spirala ? (T < 0 ? -1 : 1) : 0);
  }
}
