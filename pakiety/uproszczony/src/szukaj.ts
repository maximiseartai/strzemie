/**
 * Przegląd wszystkich wariantów belki swobodnie podpartej: beton, szerokość, wysokość, pręty i strzemiona. Każdy wariant liczy szybki algorytm.
 * Złe odpadają, a z dobrych zostają najtańsze, najlżejsze i najniższe. Najlepsze trzeba jeszcze potwierdzić silnikiem, bo sprawdza on więcej warunków.
 *
 * Praca dzieli się na porcje, więc można ją puścić w wątku przeglądarki, pokazywać postęp i przerwać między porcjami:
 *   const wyniki = podziel(zadanie, 40).map((p) => przeszukaj(zadanie, p));
 *   const { najtansze } = polacz(wyniki);
 */
import { betonO, policzSzybko, type Belka, type Beton } from './szybki.ts';

export interface Zadanie {
  /** Rozpiętość, mm. */
  L: number;
  /** Obciążenie charakterystyczne, kN/m: stałe bez ciężaru belki i zmienne. */
  g: number;
  q: number;
  /** Współczynniki obciążenia zmiennego, PN-EN 1990, tablica A1.1. */
  psi0: number;
  psi2: number;
  /** f_ck, MPa, do 50. */
  betony: readonly number[];
  /** Otulina strzemienia, mm. */
  otulina: number;
  szerokosci: readonly number[];
  wysokosci: readonly number[];
  /** Szerokość podpory, mm. */
  podpora: number;
  /** Dopuszczalna rysa, mm, i dzielnik rozpiętości dla ugięcia, np. 250. */
  wMax: number;
  ugiecie: number;
  ceny: Ceny;
}

/** zł za kg stali w belce i za m² deskowania. */
export interface Ceny {
  /** zł za m³, osobno dla każdego f_ck z `Zadanie.betony`. */
  beton: Readonly<Record<number, number>>;
  stal: number;
  deskowanie: number;
}

export interface Wariant {
  belka: Belka;
  koszt: number;
  /** kg, szacunek bez zakładów i odgięć. */
  stal: number;
  /** m³ i m². */
  beton: number;
  deskowanie: number;
  /** Część nośności albo granicy, którą belka wykorzystuje. */
  wykorzystanie: { zginanie: number; scinanie: number; rysa: number; ugiecie: number };
}

export const POWODY = ['konstrukcja', 'zginanie', 'scinanie', 'docisk', 'rysa', 'ugiecie'] as const;
export type Powod = (typeof POWODY)[number];

export interface WynikSzukania {
  /** Wszystkie warianty, także te odrzucone od razu, bo pręty się nie mieszczą albo jest ich za mało. */
  przejrzane: number;
  /** Tyle z nich policzył szybki algorytm. */
  policzone: number;
  dobre: number;
  /** Pierwszy niespełniony warunek. */
  odrzucone: Record<Powod, number>;
  /** Najwyżej `ILE` wariantów, każdy z innym betonem, szerokością albo wysokością. */
  najtansze: Wariant[];
  najlzejsze: Wariant[];
  najnizsze: Wariant[];
}

/** Numery komórek siatki beton × szerokość × wysokość, od włącznie, do wyłącznie. */
export interface Porcja {
  od: number;
  do: number;
}

export const ILE = 20;
const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;
const GORNE = [10, 12, 16, 20] as const;
const STRZEMIONA = [6, 8, 10, 12] as const;
const RAMIONA = [2, 4] as const;
const ROZSTAWY = [75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400] as const;
const NAJWIECEJ_PRETOW = 10;
const FYK = 500;
const CIEZAR_BETONU = 25;
const GESTOSC_STALI = 7850;

const komorek = (z: Zadanie): number => z.betony.length * z.szerokosci.length * z.wysokosci.length;

/** Warianty rozdzielone na `czesci` porcji podobnej wielkości. */
export function podziel(z: Zadanie, czesci: number): Porcja[] {
  const ile = komorek(z);
  const n = Math.min(czesci, ile);
  return Array.from({ length: n }, (_, i) => ({ od: Math.floor((i * ile) / n), do: Math.floor(((i + 1) * ile) / n) }));
}

const pole = (n: number, fi: number): number => (n * Math.PI * fi * fi) / 4;

/** Obciążenia i momenty przy danym przekroju, kN i kNm. Kombinacje (6.10a) i (6.10b) z polskim ξ = 0,85. */
export function skutki(z: Zadanie, b: number, h: number) {
  const L = z.L / 1000;
  const G = z.g + CIEZAR_BETONU * b * h * 1e-6;
  const qEd = Math.max(1.35 * G + 1.5 * z.psi0 * z.q, 0.85 * 1.35 * G + 1.5 * z.q);
  const m = (L * L) / 8;
  return { qEd, MEd: qEd * m, Mchar: (G + z.q) * m, Mqp: (G + z.psi2 * z.q) * m };
}

/**
 * Ugięcie, gdy belkę zarysowało wcześniej pełne obciążenie, a zostało tylko prawie stałe. Algorytm zna jeden moment, więc liczymy z pełnym
 * i zmniejszamy część od obciążenia. Część od skurczu zostaje cała i bierzemy ją z przekroju zarysowanego, co lekko zawyża.
 * To przybliżenie służy tylko do wyboru, wynik potwierdza silnik.
 */
function ugieciePoZarysowaniu(b: Belka, beton: Beton, Mchar: number, Mqp: number): number {
  const f = (M: number, pelzanie: 'liniowe' | 'nieliniowe' = 'liniowe'): number => policzSzybko({ ...b, Mqp: M }, beton, pelzanie).f!;
  // Przy ogromnym momencie cała belka jest zarysowana i ugięcie to a·M + skurcz, więc skurcz wychodzi z dwóch punktów prostej.
  const skurcz = 2 * f(1e3 * Mchar) - f(2e3 * Mchar);
  const udzial = Mqp / Mchar;
  return udzial * f(Mchar) + (1 - udzial) * skurcz + f(Mqp, 'nieliniowe') - f(Mqp);
}

/**
 * Rysa, którą otworzyło pełne obciążenie, a trzyma już tylko prawie stałe. Rysa maleje co najmniej tak szybko jak moment, bo pomoc betonu
 * między rysami (7.9) znaczy przy mniejszym naprężeniu więcej, więc ta proporcja jest po bezpiecznej stronie.
 */
const rysaPoZarysowaniu = (b: Belka, beton: Beton, Mchar: number, Mqp: number): number => (policzSzybko({ ...b, Mqp: Mchar }, beton).wk * Mqp) / Mchar;

/** Przy remisie wygrywa tańszy, potem niższy, węższy i ze słabszego betonu, żeby kolejność porcji niczego nie zmieniała. */
const przed = (a: Wariant, b: Wariant, klucz: (v: Wariant) => number): boolean =>
  (klucz(a) - klucz(b) || a.koszt - b.koszt || a.belka.h - b.belka.h || a.belka.b - b.belka.b || a.belka.fck - b.belka.fck) < 0;

/** Wstawia wariant do listy posortowanej rosnąco i skraca ją do `ILE` pozycji. */
function dopisz(lista: Wariant[], w: Wariant, klucz: (v: Wariant) => number): void {
  let i = lista.length;
  while (i > 0 && przed(w, lista[i - 1]!, klucz)) i--;
  lista.splice(i, 0, w);
  if (lista.length > ILE) lista.pop();
}

const KLUCZE = {
  najtansze: (w: Wariant) => w.koszt,
  najlzejsze: (w: Wariant) => w.stal,
  najnizsze: (w: Wariant) => w.belka.h,
} as const;
type Lista = keyof typeof KLUCZE;
const LISTY = Object.keys(KLUCZE) as Lista[];

const pusty = (): WynikSzukania => ({
  przejrzane: 0, policzone: 0, dobre: 0, odrzucone: { konstrukcja: 0, zginanie: 0, scinanie: 0, docisk: 0, rysa: 0, ugiecie: 0 }, najtansze: [], najlzejsze: [], najnizsze: [],
});

export function przeszukaj(z: Zadanie, porcja: Porcja): WynikSzukania {
  const wynik = pusty();
  const nB = z.szerokosci.length;
  const nH = z.wysokosci.length;
  for (let nr = porcja.od; nr < porcja.do; nr++) {
    przeszukajKomorke(z, z.betony[Math.floor(nr / (nB * nH))]!, z.szerokosci[Math.floor(nr / nH) % nB]!, z.wysokosci[nr % nH]!, wynik);
  }
  return wynik;
}

/** Wszystkie pręty i strzemiona w jednym przekroju z jednego betonu. Do list trafia tylko najlepszy z tej komórki. */
function przeszukajKomorke(z: Zadanie, fck: number, b: number, h: number, wynik: WynikSzukania): void {
  const { odrzucone } = wynik;
  const beton = betonO(fck);
  const { qEd, MEd, Mchar, Mqp } = skutki(z, b, h);
  const objetosc = b * h * z.L * 1e-9;
  const deskowanie = (b + 2 * h) * z.L * 1e-6;
  const cenaBetonu = z.ceny.beton[fck];
  if (cenaBetonu === undefined) throw new Error(`Brakuje ceny betonu o f_ck = ${fck} MPa.`);
  const stale = objetosc * cenaBetonu + deskowanie * z.ceny.deskowanie;
  const c = z.otulina;
  const najlepsze: Partial<Record<Lista, Wariant>> = {};
  const belka: Belka = { b, h, bf: b, hf: 0, fck, c, nDol: 2, fiDol: 12, nDol2: 0, nGora: 2, fiGora: 10, fiStrz: 6, ramiona: 2, rozstaw: 100, L: z.L, Mqp, schemat: 'swobodna' };
  const wPrzekroju = GORNE.length * RAMIONA.length * ROZSTAWY.length;

  // Belka to nie tarcza, 5.3.1(3), i nie wyboczy się w bok bez usztywnienia, 5.9(3). Od 1000 mm potrzebuje prętów na bokach, 7.3.3(3), a tych tu nie ma.
  if (z.L < 3 * h || h >= 1000 || h > 2.5 * b || z.L / b > 50 / Math.cbrt(h / b)) {
    const ile = STRZEMIONA.length * SREDNICE.length * (NAJWIECEJ_PRETOW - 1) * wPrzekroju;
    wynik.przejrzane += ile;
    odrzucone.konstrukcja += ile;
    return;
  }
  const odRamion = (0.08 * Math.sqrt(fck)) / FYK;
  // Docisk nad podporą skrajną, 6.5.4(4): reakcja na jeden mm² podparcia i wytrzymałość węzła.
  const reakcja = (qEd * z.L) / 2000;
  const naMm2 = (reakcja * 1e3) / (z.podpora * b);
  const wezla = 0.85 * (1 - fck / 250) * beton.fcd;
  for (const fiStrz of STRZEMIONA) {
    belka.fiStrz = fiStrz;
    const doPreta = c + fiStrz;
    const obwodStrzemienia = 2 * (b - 2 * c) + 2 * (h - 2 * c) + 20 * fiStrz;
    for (const fiDol of SREDNICE) {
      belka.fiDol = fiDol;
      const d = h - doPreta - fiDol / 2;
      const wolne = b - 2 * doPreta;
      for (let nDol = 2; nDol <= NAJWIECEJ_PRETOW; nDol++) {
        belka.nDol = nDol;
        wynik.przejrzane += wPrzekroju;
        const As = pole(nDol, fiDol);
        // Odstęp prętów 8.2(2) przy kruszywie 16 mm, otulina 4.4.1.2(3) z odchyłką 10 mm, zbrojenie najmniejsze i największe 9.2.1.1,
        // i ramiona strzemion nie dalej niż 0,75·d, 9.2.2(8).
        const zle = (wolne - nDol * fiDol) / (nDol - 1) < Math.max(fiDol, 21) || c < fiStrz + 10 || doPreta < fiDol + 10
          || As < Math.max((0.26 * beton.fctm) / FYK, 0.0013) * b * d || As > 0.04 * b * h;
        if (zle) {
          odrzucone.konstrukcja += wPrzekroju;
          continue;
        }
        // Ramię sił jest zawsze mniejsze niż d, więc ta belka na pewno nie przeniesie momentu.
        if ((As * FYK) / 1.15 * d < MEd * 1e6) {
          odrzucone.zginanie += wPrzekroju;
          continue;
        }
        for (const fiGora of GORNE) {
          belka.fiGora = fiGora;
          const As2 = pole(2, fiGora);
          // Pręty górne przy podporze na 15% momentu w przęśle, 9.2.1.2(1), i oba pręty mieszczą się obok siebie.
          const brakGornych = (As2 * FYK) / 1.15 * 0.9 * d < 0.15 * MEd * 1e6;
          let zapasUgiecia: number | undefined;
          let rysa: number | undefined;
          for (const ramiona of RAMIONA) {
            belka.ramiona = ramiona;
            const zleRamiona = (wolne + fiStrz) / (ramiona - 1) > Math.min(0.75 * d, 600);
            for (const rozstaw of ROZSTAWY) {
              const rho = pole(ramiona, fiStrz) / rozstaw / b;
              if (brakGornych || zleRamiona || rozstaw > 0.75 * d || rho < odRamion || 2 * fiGora + 21 > wolne) {
                odrzucone.konstrukcja++;
                continue;
              }
              belka.rozstaw = rozstaw;
              wynik.policzone++;
              const w = policzSzybko(belka, beton);
              if (w.MRd < MEd) { odrzucone.zginanie++; continue; }
              // Strzemiona liczy się na siłę w odległości d od lica podpory, 6.2.1(8).
              const VEd = (qEd * (z.L / 2 - z.podpora / 2 - d)) / 1000;
              if (w.VRd < VEd) { odrzucone.scinanie++; continue; }
              // Krzyżulec wchodzi w węzeł tym bardziej płasko, im bardziej wykorzystane są strzemiona.
              const ctg = Math.min(2, Math.max(1, (2 * reakcja) / w.VRd));
              if (naMm2 * (1 + ctg * ctg) > wezla) { odrzucone.docisk++; continue; }
              rysa ??= w.wk > 0 || Mchar <= Mqp ? w.wk : rysaPoZarysowaniu(belka, beton, Mchar, Mqp);
              if (rysa > z.wMax) { odrzucone.rysa++; continue; }
              const granica = z.L / z.ugiecie;
              if (w.f! > granica) { odrzucone.ugiecie++; continue; }
              // Rysy od pełnego obciążenia zostają. Strzemiona na rysę i ugięcie nie wpływają, więc wystarcza policzyć to raz dla danych prętów.
              zapasUgiecia ??= Mchar > Mqp ? granica - ugieciePoZarysowaniu(belka, beton, Mchar, Mqp) : granica - w.f!;
              if (zapasUgiecia < 0) { odrzucone.ugiecie++; continue; }
              wynik.dobre++;

              const strzemion = Math.ceil(z.L / rozstaw) + 1;
              // Cztery ramiona to dwa strzemiona, drugie węższe o dwie trzecie.
              const naStrzemie = ramiona === 2 ? obwodStrzemienia : 2 * obwodStrzemienia - (4 / 3) * (b - 2 * c);
              const stal = ((As + As2) * z.L + pole(1, fiStrz) * naStrzemie * strzemion) * GESTOSC_STALI * 1e-9;
              const koszt = stale + stal * z.ceny.stal;
              for (const lista of LISTY) {
                const dotad = najlepsze[lista];
                if (dotad && (lista === 'najlzejsze' ? stal >= dotad.stal : koszt >= dotad.koszt)) continue;
                najlepsze[lista] = {
                  belka: { ...belka }, koszt, stal, beton: objetosc, deskowanie,
                  wykorzystanie: { zginanie: MEd / w.MRd, scinanie: VEd / w.VRd, rysa: rysa / z.wMax, ugiecie: 1 - zapasUgiecia / granica },
                };
              }
            }
          }
        }
      }
    }
  }
  for (const lista of LISTY) if (najlepsze[lista]) dopisz(wynik[lista], najlepsze[lista], KLUCZE[lista]);
}

/** Składa wyniki porcji. Kolejność porcji niczego nie zmienia, więc można je liczyć w kilku wątkach. */
export function polacz(wyniki: readonly WynikSzukania[]): WynikSzukania {
  const razem = pusty();
  for (const w of wyniki) {
    razem.przejrzane += w.przejrzane;
    razem.policzone += w.policzone;
    razem.dobre += w.dobre;
    for (const p of POWODY) razem.odrzucone[p] += w.odrzucone[p];
    for (const lista of LISTY) for (const v of w[lista]) dopisz(razem[lista], v, KLUCZE[lista]);
  }
  return razem;
}
