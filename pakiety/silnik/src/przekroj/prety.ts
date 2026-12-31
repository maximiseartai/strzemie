/** Rozmieszczenie prętów w przekroju. Wymiary w mm, osie jak w `geometria.ts`. */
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
  const wynik: PretWPrzekroju[][] = prety.map(() => []);
  const zasiegWarstw = { dol: odKrawedzi, gora: odKrawedzi };

  for (const strona of ['dol', 'gora'] as const) {
    for (let warstwa = 1; warstwa <= 4; warstwa++) {
      const indeksy = prety.flatMap((g, i) => (g.polozenie === strona && g.warstwa === warstwa ? [i] : []));
      if (indeksy.length === 0) continue;
      const fiMax = Math.max(...indeksy.map((i) => prety[i]!.srednica));
      const odstep = minOdstepPretow(fiMax, projekt.materialy.kruszywo);
      if (warstwa > 1) zasiegWarstw[strona] += odstep;
      const wysokosc = (srednica: number, glebiejMm = 0) => {
        const odSkraju = zasiegWarstw[strona] + srednica / 2 + glebiejMm;
        return wBetonie(strona === 'dol' ? odSkraju : h - odSkraju, srednica, h);
      };

      const wZasiegu = (zasieg: 'srodnik' | 'polka') => indeksy.filter((i) => zasiegGrupy(prety[i]!) === zasieg);
      const wSrodniku = wZasiegu('srodnik');
      const wPolce = wZasiegu('polka');
      const zakresy = (zasieg: 'srodnik' | 'polka') => zakresyZ(geometria, wysokosc(fiMax).y, zasieg, odKrawedzi + fiMax / 2);
      const obok = wSrodniku.length > 0 && wPolce.length > 0;
      const miejscaWPolce = obok ? pozaSrodnikiem(zakresy('polka'), zakresy('srodnik'), fiMax + odstep) : zakresy('polka');

      for (const [grupa, odcinki] of [[wSrodniku, zakresy('srodnik')], [wPolce, miejscaWPolce]] as const) {
        if (grupa.length === 0) continue;
        const miejsca = przydzielMiejsca(grupa.map((i) => prety[i]!));
        const z = pozycje(Math.max(...miejsca.flat()) + 1, odcinki);
        grupa.forEach((i, k) => {
          const { srednica, glebiejMm } = prety[i]!;
          wynik[i] = miejsca[k]!.map((m, nr) => ({
            indeksGrupy: i, nr, z: z[m]!, srednica, As: poleKola(srednica), ...wysokosc(srednica, glebiejMm),
          }));
        });
      }
      zasiegWarstw[strona] += fiMax;
    }
  }

  const yDol = zasiegWarstw.dol;
  const yGora = h - zasiegWarstw.gora;
  prety.forEach((g, i) => {
    if (g.polozenie !== 'bok') return;
    const naScianie = Math.ceil(g.liczba / 2);
    wynik[i] = Array.from({ length: g.liczba }, (_, nr) => {
      const wysokosc = wBetonie(yDol + ((yGora - yDol) * (Math.floor(nr / 2) + 1)) / (naScianie + 1), g.srednica, h);
      const lico = (s: (typeof srodniki)[number]) => zakresSrodnika(s, h, wysokosc.y, odKrawedzi + g.srednica / 2);
      return { indeksGrupy: i, nr, ...wysokosc, z: nr % 2 === 0 ? lico(srodniki[0]!).od : lico(srodniki.at(-1)!).do, srednica: g.srednica, As: poleKola(g.srednica) };
    });
  });
  return wynik;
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
  const dlugosci = odcinki.map((o) => o.do - o.od);
  const razem = dlugosci.reduce((s, d) => s + d, 0);
  const idealnie = dlugosci.map((d) => (razem > 0 ? (ile * d) / razem : ile / odcinki.length));
  const liczby = idealnie.map((v) => Math.floor(v + 1e-9));
  const reszta = ile - liczby.reduce((s, n) => s + n, 0);
  const wgReszty = idealnie.map((_, i) => i).sort((a, b) => (idealnie[b]! - liczby[b]!) - (idealnie[a]! - liczby[a]!) || a - b);
  for (const i of wgReszty.slice(0, reszta)) liczby[i]!++;
  return odcinki.flatMap(({ od, do: dokad }, i) => {
    const n = liczby[i]!;
    if (n === 1) return [odcinki.length === 1 ? (od + dokad) / 2 : Math.abs(od) > Math.abs(dokad) ? od : dokad];
    return Array.from({ length: n }, (_, m) => od + ((dokad - od) * m) / (n - 1));
  });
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
