/** Geometria przekroju betonowego i rozmieszczenie prętów. Wymiary w mm, y od spodu, z od osi symetrii. */
import type { GrupaPretow, Projekt, Przekroj } from '../schemat.ts';

/** Poziomy pas przekroju o stałej szerokości. Każdy obsługiwany kształt to suma pasów od spodu do góry. */
export interface Pasmo {
  y0: number;
  y1: number;
  b: number;
}

export interface Geometria {
  pasma: readonly Pasmo[];
  h: number;
  /** Szerokość środnika. */
  bw: number;
  A: number;
  /** Środek ciężkości od spodu. */
  yc: number;
  I: number;
  /** Obwód zewnętrzny. */
  u: number;
}

export function pasmaPrzekroju(p: Przekroj): Pasmo[] {
  if (p.ksztalt === 'prostokat') return [{ y0: 0, y1: p.h, b: p.b }];
  if (p.polka === 'gora') {
    return [
      { y0: 0, y1: p.h - p.hf, b: p.bw },
      { y0: p.h - p.hf, y1: p.h, b: p.bf },
    ];
  }
  return [
    { y0: 0, y1: p.hf, b: p.bf },
    { y0: p.hf, y1: p.h, b: p.bw },
  ];
}

export function geometriaPrzekroju(p: Przekroj): Geometria {
  const pasma = pasmaPrzekroju(p);
  let A = 0;
  let S = 0;
  for (const { y0, y1, b } of pasma) {
    const a = b * (y1 - y0);
    A += a;
    S += a * (y0 + y1) / 2;
  }
  const yc = S / A;
  let I = 0;
  for (const { y0, y1, b } of pasma) {
    const wys = y1 - y0;
    I += b * wys ** 3 / 12 + b * wys * ((y0 + y1) / 2 - yc) ** 2;
  }
  const bw = p.ksztalt === 'prostokat' ? p.b : p.bw;
  const bMax = p.ksztalt === 'prostokat' ? p.b : p.bf;
  return { pasma, h: p.h, bw, A, yc, I, u: 2 * (bMax + p.h) };
}

export interface PretWPrzekroju {
  /** Indeks w `projekt.zbrojenie.prety`. */
  indeksGrupy: number;
  nr: number;
  y: number;
  z: number;
  srednica: number;
  As: number;
}

export const poleKola = (srednica: number): number => Math.PI * srednica ** 2 / 4;

/** Najmniejszy odstęp prętów w świetle wg 8.2(2): max(średnica, d_g + 5, 20). */
export const minOdstepPretow = (srednica: number, kruszywo: number): number =>
  Math.max(srednica, kruszywo + 5, 20);

export const najwiekszeStrzemie = (projekt: Projekt): number =>
  projekt.zbrojenie.strzemiona.reduce((m, s) => Math.max(m, s.srednica), 0);

const zachodza = (a: GrupaPretow, b: GrupaPretow): boolean => a.odX < b.doX && b.odX < a.doX;

/**
 * Położenia prętów wszystkich grup. Pręt ma jedno miejsce w przekroju na całej swojej długości,
 * więc grupy leżące w tej samej warstwie i zachodzące na siebie wzdłuż belki dostają rozłączne miejsca,
 * a grupy rozłączne (np. górą nad dwiema podporami) mogą zająć te same.
 */
export function rozmiescPrety(projekt: Projekt): PretWPrzekroju[][] {
  const { prety, otulina } = projekt.zbrojenie;
  const { bw, h } = geometriaPrzekroju(projekt.przekroj);
  const odKrawedzi = otulina + najwiekszeStrzemie(projekt);
  const wynik: PretWPrzekroju[][] = prety.map(() => []);
  const zasiegWarstw = { dol: odKrawedzi, gora: odKrawedzi };

  for (const strona of ['dol', 'gora'] as const) {
    for (let warstwa = 1; warstwa <= 4; warstwa++) {
      const indeksy = prety.flatMap((g, i) => (g.polozenie === strona && g.warstwa === warstwa ? [i] : []));
      if (indeksy.length === 0) continue;
      const grupy = indeksy.map((i) => prety[i]!);
      const fiMax = Math.max(...grupy.map((g) => g.srednica));
      if (warstwa > 1) zasiegWarstw[strona] += minOdstepPretow(fiMax, projekt.materialy.kruszywo);

      const miejsca = przydzielMiejsca(grupy);
      const ile = Math.max(...miejsca.flat()) + 1;
      const zSkrajny = bw / 2 - odKrawedzi - fiMax / 2;
      grupy.forEach((g, k) => {
        const yOdKrawedzi = zasiegWarstw[strona] + g.srednica / 2;
        wynik[indeksy[k]!] = miejsca[k]!.map((m, nr) => ({
          indeksGrupy: indeksy[k]!,
          nr,
          y: strona === 'dol' ? yOdKrawedzi : h - yOdKrawedzi,
          z: ile === 1 ? 0 : -zSkrajny + (2 * zSkrajny * m) / (ile - 1),
          srednica: g.srednica,
          As: poleKola(g.srednica),
        }));
      });
      zasiegWarstw[strona] += fiMax;
    }
  }

  const yDol = zasiegWarstw.dol;
  const yGora = h - zasiegWarstw.gora;
  prety.forEach((g, i) => {
    if (g.polozenie !== 'bok') return;
    const naScianie = Math.ceil(g.liczba / 2);
    const zBok = bw / 2 - odKrawedzi - g.srednica / 2;
    wynik[i] = Array.from({ length: g.liczba }, (_, nr) => ({
      indeksGrupy: i,
      nr,
      y: yDol + ((yGora - yDol) * (Math.floor(nr / 2) + 1)) / (naScianie + 1),
      z: nr % 2 === 0 ? -zBok : zBok,
      srednica: g.srednica,
      As: poleKola(g.srednica),
    }));
  });
  return wynik;
}

/** Dla każdej grupy lista numerów miejsc w warstwie. Dłuższe grupy dostają miejsca skrajne (naroża strzemion). */
function przydzielMiejsca(grupy: GrupaPretow[]): number[][] {
  let ile = 0;
  for (const g of grupy) {
    const wPrzekroju = grupy.filter((inna) => inna === g || (inna.odX <= g.odX && g.odX < inna.doX));
    ile = Math.max(ile, wPrzekroju.reduce((s, x) => s + x.liczba, 0));
  }
  const kolejnosc = Array.from({ length: ile }, (_, i) => (i % 2 === 0 ? i / 2 : ile - 1 - (i - 1) / 2));
  const wynik: number[][] = grupy.map(() => []);
  const odNajdluzszej = grupy.map((_, i) => i).sort((a, b) =>
    (grupy[b]!.doX - grupy[b]!.odX) - (grupy[a]!.doX - grupy[a]!.odX) || a - b);
  for (const i of odNajdluzszej) {
    const zajete = new Set(grupy.flatMap((inna, j) => (j !== i && zachodza(inna, grupy[i]!) ? wynik[j]! : [])));
    const wolne = kolejnosc.filter((m) => !zajete.has(m));
    // Przy trzech wzajemnie przesuniętych grupach wolnych miejsc może zabraknąć, wtedy dokładamy nowe.
    let nowe = ile;
    while (wolne.length < grupy[i]!.liczba) wolne.push(nowe++);
    wynik[i] = wolne.slice(0, grupy[i]!.liczba).sort((a, b) => a - b);
  }
  return wynik;
}
