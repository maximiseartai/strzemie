/** Ustawienie kamery tak, żeby belka wypełniła wolne miejsce na ekranie. */
import { Matrix4, Vector3 } from 'three';
import type { Model } from '@strzemie/silnik';
import { modul, szczytObciazen, wysokoscPodpor } from './obciazenia.ts';

export type IdWidoku = 'start' | 'bok' | 'przod' | 'gora';

export const WIDOKI_KAMERY: readonly { id: IdWidoku; nazwa: string; klawisz: string }[] = [
  { id: 'start', nazwa: 'Z ukosa', klawisz: '0' },
  { id: 'bok', nazwa: 'Z boku', klawisz: '1' },
  { id: 'przod', nazwa: 'Z przodu', klawisz: '2' },
  { id: 'gora', nazwa: 'Z góry', klawisz: '3' },
];

export interface Kadr {
  pozycja: Vector3;
  cel: Vector3;
}

/** Ile obrazu zasłania panel, px, i czy pod belką stoi pasek pękania. */
export interface Zaslonieta {
  prawo: number;
  dol: number;
  pasek?: boolean;
}
const NIC: Zaslonieta = { prawo: 0, dol: 0 };

/** Udział ekranu, w który belka nie ma wchodzić, od każdej krawędzi. */
export interface Marginesy {
  lewy: number;
  prawy: number;
  gora: number;
  dol: number;
}

export const KAT_WIDZENIA = 30;

/**
 * Miejsce pod belką, px. W szerokim oknie zawsze takie samo, żeby kamera stała, gdy pasek pękania zastępuje legendę. Na telefonie pasek jest
 * dwa razy wyższy od legendy, a jego miejsce, trzymane na zapas, zmniejszałoby belkę na każdym innym ekranie.
 */
const POD_BELKA = { zPaskiem: 148, zLegenda: 64, bezNiczego: 24, szerokie: 104 } as const;
/** W niższym obrazie pasek zakryłby samą belkę, więc go nie ma (`scena.module.css`), px. */
export const PASEK_OD = 224;

/** Wysokość, z której patrzymy z ukosa, stopnie. Gdy belka zgina się też w bok, z niższej drugi wykres zasłaniałby całą przednią ścianę. */
const WZNIESIENIE = { zwykle: 17, dwaKierunki: 32, dwaKierunkiWaskie: 24 } as const;

/** Jak daleko od belki sięga wykres na bryle, jako część wysokości podpór. Mniej niż cała, więc nie przebija podłogi. */
export const WYKRES_DO_PODLOGI = 0.8;

/** Kierunek od belki do kamery. Kąty w stopniach: obrót wokół pionu od widoku z boku w stronę prawego końca i wzniesienie. */
const kierunek = (obrot: number, wzniesienie: number): Vector3 => {
  const [a, w] = [(obrot * Math.PI) / 180, (wzniesienie * Math.PI) / 180];
  return new Vector3(Math.sin(a) * Math.cos(w), Math.sin(w), Math.cos(a) * Math.cos(w));
};

/**
 * Najbliższe ustawienie kamery, przy którym wszystkie punkty mieszczą się w kadrze.
 * Każda krawędź ekranu to płaszczyzna przez kamerę, więc w układzie kamery warunki są liniowe i rozwiązanie jest zamknięte.
 */
export function dopasujKadr(k: Vector3, proporcje: number, punkty: readonly Vector3[], m: Marginesy): Kadr {
  const baza = new Matrix4().lookAt(k, new Vector3(), new Vector3(0, 1, 0));
  const [prawo, gora, tyl] = [new Vector3(), new Vector3(), new Vector3()];
  baza.extractBasis(prawo, gora, tyl);
  const ty = Math.tan((KAT_WIDZENIA * Math.PI) / 360);
  const tx = ty * proporcje;
  const os = (kier: Vector3, plus: number, minus: number) => {
    let a = -Infinity;
    let b = -Infinity;
    for (const p of punkty) {
      const [u, w] = [p.dot(kier), p.dot(tyl)];
      a = Math.max(a, u + plus * w);
      b = Math.max(b, -u + minus * w);
    }
    return { potrzebne: (a + b) / (plus + minus), srodek: (w: number) => (a - plus * w + minus * w - b) / 2 };
  };
  const poziom = os(prawo, tx * (1 - 2 * m.prawy), tx * (1 - 2 * m.lewy));
  const pion = os(gora, ty * (1 - 2 * m.gora), ty * (1 - 2 * m.dol));
  const w = Math.max(poziom.potrzebne, pion.potrzebne);
  const pozycja = new Vector3().addScaledVector(prawo, poziom.srodek(w)).addScaledVector(gora, pion.srodek(w)).addScaledVector(tyl, w);
  // Obrót ma się odbywać wokół belki, więc cel leży na głębokości jej środka.
  const glebokosc = punkty.reduce((s, p) => s + p.dot(tyl), 0) / punkty.length;
  return { pozycja, cel: pozycja.clone().addScaledVector(tyl, glebokosc - w) };
}

export function kadrWidoku(
  widok: IdWidoku, model: Model, xPrzekroju: number, przeciety: boolean, szer: number, wys: number, zaslonieta: Zaslonieta = NIC, podloga = wysokoscPodpor(model), dwaKierunki = false,
): Kadr {
  const L = model.projekt.belka.dlugosc;
  const h = model.geometria.h / 1000;
  const b = Math.max(...model.geometria.pasma.map((p) => p.b)) / 1000;
  const proporcje = szer / wys;
  const waskie = szer < 560;
  const px = (v: number, calosc: number) => Math.min(v / calosc, 0.8);
  // U góry stoi podpis siły, na dole legenda, a za prawym końcem belki wartości obciążeń rozłożonych. Uchwyt pod powierzchnią cięcia też potrzebuje miejsca.
  const brzeg = waskie ? 16 : 24;
  const podpisy = model.projekt.obciazenia.some((o) => o.rodzaj === 'liniowe') && !przeciety && widok !== 'gora' && widok !== 'przod' ? (waskie ? 48 : 72) : 0;
  const podBelka = !waskie ? POD_BELKA.szerokie : !zaslonieta.pasek ? POD_BELKA.zLegenda : wys >= PASEK_OD ? POD_BELKA.zPaskiem : POD_BELKA.bezNiczego;
  const m: Marginesy = {
    lewy: px(brzeg, szer), prawy: px(brzeg + podpisy + zaslonieta.prawo, szer),
    gora: px(36, wys), dol: px(podBelka + zaslonieta.dol, wys),
  };
  const pudlo = (x0: number, x1: number, y0: number, y1: number, zz: number) =>
    [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [-zz, zz].map((z) => new Vector3(x, y, z))));
  // Ściana, w której belka jest utwierdzona, sięga dalej niż podpora.
  const sciana = (x: number) => model.projekt.belka.podpory.some((p) => p.rodzaj === 'utwierdzenie' && p.x === x);
  const zaKoncem = (x: number) => (sciana(x) ? 0.65 : 0.2) * h;
  const szczyt = szczytObciazen(model);
  // Obciążenie obok belki, na przykład płyta balkonu, też musi się zmieścić.
  const obok = model.projekt.obciazenia.flatMap((o) => (o.rodzaj === 'sila' || o.rodzaj === 'liniowe' ? [o.mimosrod / 1000] : []));
  const [zaBelka, przedBelka] = [Math.min(...obok, -b / 2), Math.max(...obok, b / 2)];
  // Siła z boku stoi za belką, a wykres w bok wychodzi przed nią. Siła wzdłuż belki na jej końcu stoi przed czołem.
  const zBoku = dwaKierunki ? pudlo(0, L, 0, h, b / 2 + Math.max(0.7 * modul(model), WYKRES_DO_PODLOGI * podloga)) : [];
  const uCzola = [0, L].filter((x) => model.projekt.obciazenia.some((o) => o.rodzaj === 'sila' && o.pochylenie !== undefined && Math.abs(o.pochylenie) === 90 && o.x === x))
    .map((x) => new Vector3(x + (x === 0 ? -1 : 1) * 0.9 * modul(model), h / 2, 0));
  const caly = [
    ...pudlo(-zaKoncem(0), L + zaKoncem(L), -podloga, szczyt, b / 2),
    ...[0, L].flatMap((x) => [h, szczyt].flatMap((y) => [zaBelka, przedBelka].map((z) => new Vector3(x, y, z)))),
    ...zBoku, ...uCzola,
  ];

  switch (widok) {
    case 'start': {
      if (przeciety) {
        // Po przecięciu ważna jest powierzchnia cięcia, więc kamera podchodzi do niej, a reszta belki ucieka w głąb.
        return dopasujKadr(kierunek(48, 16), proporcje, pudlo(xPrzekroju - 1.6 * h, xPrzekroju + (waskie ? 0 : 1.1 * h), -0.45 * h, 1.7 * h, b / 2), m);
      }
      // Smukła belka z boku byłaby kreską, więc im smuklejsza i im węższe okno, tym bardziej patrzymy wzdłuż niej.
      const smuklosc = L / modul(model);
      const najdalej = Math.min(Math.max(26 + 1.6 * smuklosc - 13 * (proporcje - 1.6), 28), 68);
      // Ściana przy prawym końcu zasłania to, co jest tuż za nią, a tam belka pęka najczęściej. Im bardziej z boku patrzymy, tym mniej zasłania.
      // Z wyższego miejsca smukła belka nie jest już kreską, a patrząc wzdłuż niej nie widać, w którą stronę wychodzi wykres w bok.
      const obrot = sciana(L) ? Math.min(najdalej, 30) : dwaKierunki ? Math.min(najdalej, 40) : najdalej;
      // Obciążenie przed belką z góry wygląda, jakby wisiało na jej boku. Z niskiego punktu widać je nad nią.
      return dopasujKadr(kierunek(obrot, dwaKierunki ? (waskie ? WZNIESIENIE.dwaKierunkiWaskie : WZNIESIENIE.dwaKierunki) : przedBelka > b / 2 ? 6 : WZNIESIENIE.zwykle), proporcje, caly, m);
    }
    case 'bok':
      return dopasujKadr(kierunek(0, 0), proporcje, caly, m);
    case 'gora':
      return dopasujKadr(kierunek(0, 89.9), proporcje, caly, m);
    case 'przod': {
      const czolo = przeciety ? xPrzekroju : L;
      return dopasujKadr(kierunek(90, 0), proporcje, pudlo(czolo, czolo, -0.32 * h, 1.35 * h, b * 0.65), m);
    }
    default:
      return widok satisfies never;
  }
}

/** Krzywa CSS `cubic-bezier` policzona w JavaScripcie, żeby kamera poruszała się tak samo jak reszta interfejsu. */
export function krzywa(css: string): (t: number) => number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (css.match(/-?[\d.]+/g) ?? []).map(Number);
  const os = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (t) => {
    let [a, b] = [0, 1];
    for (let i = 0; i < 24; i++) {
      const s = (a + b) / 2;
      if (os(x1, x2, s) < t) a = s;
      else b = s;
    }
    return os(y1, y2, (a + b) / 2);
  };
}
