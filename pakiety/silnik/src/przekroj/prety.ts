/** Rozmieszczenie prętów w przekroju. Wymiary w mm, osie jak w `geometria.ts`. */
import { ostatni, wymagane } from '../krotki.ts';
import type { GrupaPretow, Projekt } from '../schemat.ts';
import { geometriaPrzekroju, zakresSrodnika, zakresyZ, type Geometria, type Odcinek } from './geometria.ts';

export interface PretWPrzekroju {
  /** Indeks w `projekt.zbrojenie.prety`. */
  indeksGrupy: number;
  nr: number;
  y: number;
  z: number;
  srednica: number;
  As: number;
  /** Otulina i warstwy nie zostawiają mu miejsca, więc stoi przy krawędzi, a nie tam, gdzie powinien. */
  nieMiesciSie?: true;
}

export const poleKola = (srednica: number): number => Math.PI * srednica ** 2 / 4;

/** Najmniejszy odstęp prętów w świetle wg 8.2(2): max(średnica, d_g + 5, 20). */
export const minOdstepPretow = (srednica: number, kruszywo: number): number =>
  Math.max(srednica, kruszywo + 5, 20);

export const najwiekszeStrzemie = (projekt: Projekt): number =>
  projekt.zbrojenie.strzemiona.reduce((m, s) => Math.max(m, s.srednica), 0);

/** Brak pola w dokumencie znaczy: w środniku. */
export const zasiegGrupy = (g: GrupaPretow): 'srodnik' | 'polka' => g.zasieg ?? 'srodnik';

interface GrupaWWarstwie {
  readonly i: number;
  readonly g: GrupaPretow;
  miejsca: readonly number[];
}

const zachodza = (a: GrupaPretow, b: GrupaPretow): boolean => a.odX < b.doX && b.odX < a.doX;

/**
 * Położenia prętów wszystkich grup. Pręt ma jedno miejsce w przekroju na całej swojej długości,
 * więc grupy leżące w tej samej warstwie i zachodzące na siebie wzdłuż belki dostają rozłączne miejsca,
 * a grupy rozłączne (np. górą nad dwiema podporami) mogą zająć te same.
 * Pręt, który wypadłby poza beton, zostaje przy krawędzi. Bez tego ramię sił byłoby ujemne, a każda nośność bez sensu.
 */
export function rozmiescPrety(projekt: Projekt, geometria: Geometria = geometriaPrzekroju(projekt.przekroj)): PretWPrzekroju[][] {
  const { prety, otulina } = projekt.zbrojenie;
  const { h, srodniki } = geometria;
  const odKrawedzi = otulina + najwiekszeStrzemie(projekt);
  const wynik = new Map<number, PretWPrzekroju[]>();
  const zasiegWarstw = { dol: odKrawedzi, gora: odKrawedzi };

  for (const strona of ['dol', 'gora'] as const) {
    for (let warstwa = 1; warstwa <= 4; warstwa++) {
      const wWarstwie = prety.flatMap((g, i): GrupaWWarstwie[] => (g.polozenie === strona && g.warstwa === warstwa ? [{ i, g, miejsca: [] }] : []));

      if (wWarstwie.length === 0) continue;
      const fiMax = Math.max(...wWarstwie.map(({ g }) => g.srednica));
      const odstep = minOdstepPretow(fiMax, projekt.materialy.kruszywo);
      if (warstwa > 1) zasiegWarstw[strona] += odstep;
      const wysokosc = (srednica: number, glebiejMm = 0) => {
        const odSkraju = zasiegWarstw[strona] + srednica / 2 + glebiejMm;
        return wBetonie(strona === 'dol' ? odSkraju : h - odSkraju, srednica, h);
      };

      const wZasiegu = (zasieg: 'srodnik' | 'polka') => wWarstwie.filter(({ g }) => zasiegGrupy(g) === zasieg);
      const wSrodniku = wZasiegu('srodnik');
      const wPolce = wZasiegu('polka');
      const zakresy = (zasieg: 'srodnik' | 'polka') => zakresyZ(geometria, wysokosc(fiMax).y, zasieg, odKrawedzi + fiMax / 2);
      const obok = wSrodniku.length > 0 && wPolce.length > 0;
      const miejscaWPolce = obok ? pozaSrodnikiem(zakresy('polka'), zakresy('srodnik'), fiMax + odstep) : zakresy('polka');

      for (const [grupa, odcinki] of [[wSrodniku, zakresy('srodnik')], [wPolce, miejscaWPolce]] as const) {
        if (grupa.length === 0) continue;
        przydzielMiejsca(grupa);
        const z = pozycje(Math.max(...grupa.flatMap(({ miejsca }) => miejsca)) + 1, odcinki);

        for (const { i, g: { srednica, glebiejMm }, miejsca } of grupa) {
          wynik.set(i, miejsca.map((m, nr) => ({
            indeksGrupy: i, nr, z: wymagane(z[m], `miejsce ${m + 1} w warstwie prętów`), srednica, As: poleKola(srednica), ...wysokosc(srednica, glebiejMm),
          })));
        }
      }
      zasiegWarstw[strona] += fiMax;
    }
  }

  const yDol = zasiegWarstw.dol;
  const yGora = h - zasiegWarstw.gora;
  prety.forEach((g, i) => {
    if (g.polozenie !== 'bok') return;
    const naScianie = Math.ceil(g.liczba / 2);
    wynik.set(i, Array.from({ length: g.liczba }, (_, nr) => {
      const wysokosc = wBetonie(yDol + ((yGora - yDol) * (Math.floor(nr / 2) + 1)) / (naScianie + 1), g.srednica, h);
      const lico = (s: (typeof srodniki)[number]) => zakresSrodnika(s, h, wysokosc.y, odKrawedzi + g.srednica / 2);

      return { indeksGrupy: i, nr, ...wysokosc, z: nr % 2 === 0 ? lico(srodniki[0]).od : lico(ostatni(srodniki)).do, srednica: g.srednica, As: poleKola(g.srednica) };
    }));
  });

  return prety.map((_, i) => wynik.get(i) ?? []);
}

/** Wysokość osi pręta, który ma cały zostać w przekroju. */
function wBetonie(y: number, srednica: number, h: number): Pick<PretWPrzekroju, 'y' | 'nieMiesciSie'> {
  const r = Math.min(srednica, h) / 2;
  return y >= r && y <= h - r ? { y } : { y: Math.min(Math.max(y, r), h - r), nieMiesciSie: true };
}

/** Zostawia części odcinków oddalone od prętów środnika. Gdy nic nie zostaje, oddaje całe odcinki, a zbyt mały odstęp wykryje sprawdzenie 8.2. */
function pozaSrodnikiem(odcinki: Odcinek[], srodniki: Odcinek[], odstep: number): Odcinek[] {
  const wolne = srodniki.reduce((lista, s) => lista.flatMap((o) => [
    { od: o.od, do: Math.min(o.do, s.od - odstep) }, { od: Math.max(o.od, s.do + odstep), do: o.do },
  ].filter((w) => w.do >= w.od)), odcinki);
  return wolne.length > 0 ? wolne : odcinki;
}

/** Położenia `ile` prętów od lewej. Odcinki dostają pręty proporcjonalnie do długości, a pojedynczy pręt odcinka staje w narożu belki. */
function pozycje(ile: number, odcinki: readonly Odcinek[]): number[] {
  const razem = odcinki.reduce((s, o) => s + (o.do - o.od), 0);

  const udzialy = odcinki.map((o, i) => {
    const idealnie = razem > 0 ? (ile * (o.do - o.od)) / razem : ile / odcinki.length;

    return { o, i, idealnie, n: Math.floor(idealnie + 1e-9) };
  });

  const reszta = ile - udzialy.reduce((s, { n }) => s + n, 0);
  const wgReszty = udzialy.toSorted((a, b) => (b.idealnie - b.n) - (a.idealnie - a.n) || a.i - b.i);

  for (const udzial of wgReszty.slice(0, reszta)) udzial.n++;

  return udzialy.flatMap(({ o: { od, do: dokad }, n }) => {
    if (n === 1) return [odcinki.length === 1 ? (od + dokad) / 2 : Math.abs(od) > Math.abs(dokad) ? od : dokad];
    return Array.from({ length: n }, (_, m) => od + ((dokad - od) * m) / (n - 1));
  });
}

/** Każda grupa dostaje numery miejsc w warstwie. Dłuższe grupy dostają miejsca skrajne (naroża strzemion). */
function przydzielMiejsca(grupy: readonly GrupaWWarstwie[]): void {
  let ile = 0;

  for (const { g } of grupy) {
    const wPrzekroju = grupy.filter(({ g: inna }) => inna === g || (inna.odX <= g.odX && g.odX < inna.doX));
    ile = Math.max(ile, wPrzekroju.reduce((s, x) => s + x.g.liczba, 0));
  }
  const kolejnosc = Array.from({ length: ile }, (_, i) => (i % 2 === 0 ? i / 2 : ile - 1 - (i - 1) / 2));
  const odNajdluzszej = grupy.toSorted((a, b) => (b.g.doX - b.g.odX) - (a.g.doX - a.g.odX) || a.i - b.i);

  for (const ta of odNajdluzszej) {
    const zajete = new Set(grupy.flatMap((inna) => (inna !== ta && zachodza(inna.g, ta.g) ? inna.miejsca : [])));
    const wolne = kolejnosc.filter((m) => !zajete.has(m));
    // Przy trzech wzajemnie przesuniętych grupach wolnych miejsc może zabraknąć, wtedy dokładamy nowe.
    let nowe = ile;

    while (wolne.length < ta.g.liczba) wolne.push(nowe++);
    ta.miejsca = wolne.slice(0, ta.g.liczba).sort((a, b) => a - b);
  }
}
