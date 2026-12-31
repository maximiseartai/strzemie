/** Gdzie na rysunku belki stoją obciążenia, wymiary i podpisy. Podpisy to zwykłe elementy strony, więc na ekranie układania mogą być przyciskami. */
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import { pola, type Pole } from '@strzemie/zadania';
import { opisKierunku } from '@strzemie/edycja/kierunki';

/** `duzy` ma podpisy wysokości przycisku, `zwykly` idzie na kartkę, `maly` pokazuje przykłady obok siebie. */
export type Rozmiar = 'duzy' | 'zwykly' | 'maly';

interface Miary {
  podpis: number;
  odstep: number;
  belka: number;
  grot: number;
}
export const miary = (rozmiar: Rozmiar, cel: number): Miary => ({
  duzy: { podpis: cel, odstep: 8, belka: 20, grot: 4 }, zwykly: { podpis: 18, odstep: 6, belka: 16, grot: 3.5 }, maly: { podpis: 16, odstep: 4, belka: 10, grot: 3 },
})[rozmiar];

const MARGINES = 24;

export interface Podpis {
  /** null = opis bez liczby do zmiany, na przykład pojazd. */
  pole: Pole | null;
  id: string;
  /** Nazwa obciążenia przed liczbą. */
  nazwa: string;
  x: number;
  y: number;
}

export interface UkladRysunku {
  wysokosc: number;
  doPx: (x: number) => number;
  yGora: number;
  yDol: number;
  /** `podpis` to miejsce liczby, w którym strzałki by ją przecinały, px. */
  pasma: { o: Extract<Obciazenie, { x1: number }>; x1: number; x2: number; y: number; h1: number; h2: number; podpis: [number, number] }[];
  strzalki: { o: Obciazenie; x: number; od: number }[];
  wymiary: { id: string; x1: number; x2: number; y: number }[];
  podpisy: Podpis[];
}

interface Odcinek {
  readonly od: number;
  readonly do: number;
}

interface WRzedzie {
  readonly rzad: number;
}

/** Każdy odcinek dostaje najniższy rząd, w którym nie wchodzi na sąsiada. */
function wRzedach<T extends Odcinek>(odcinki: readonly T[], odstep: number): (T & WRzedzie)[] {
  const wynik: (T & WRzedzie)[] = [];

  for (const o of odcinki) {
    const obok = wynik.filter((z) => z.od < o.do + odstep && o.od < z.do + odstep);
    let rzad = 0;

    while (obok.some((z) => z.rzad === rzad)) rzad++;
    wynik.push({ ...o, rzad });
  }

  return wynik;
}

const ileRzedow = (odcinki: readonly WRzedzie[]): number => Math.max(-1, ...odcinki.map((o) => o.rzad)) + 1;

interface Dane {
  projekt: Projekt;
  szerokosc: number;
  rozmiar: Rozmiar;
  /** Wysokość przycisku, px. */
  cel: number;
  /** Szerokość podpisu, px. Zero = tego podpisu nie ma. */
  szerokoscPodpisu: (pole: Pole | null, nazwa: string) => number;
}

export function ulozRysunek({ projekt, szerokosc, rozmiar, cel, szerokoscPodpisu }: Dane): UkladRysunku {
  const { podpis, odstep, belka: h } = miary(rozmiar, cel);
  const L = projekt.belka.dlugosc;
  const wiersz = podpis + odstep;
  const doPx = (x: number) => MARGINES + (x / L) * (szerokosc - 2 * MARGINES);
  const wPolu = (srodek: number, szer: number) => Math.max(szer / 2, Math.min(srodek, szerokosc - szer / 2));
  const wszystkie = pola(projekt);
  const zNazwa = rozmiar !== 'maly';
  const nazwaObciazenia = (o: Obciazenie) => (zNazwa ? [o.nazwa, opisKierunku(o)].filter(Boolean).join(', ') : '');

  // Trójkąt ma jedną liczbę, trapez dwie, a pojazd żadnej do zmiany.
  const podpisyObciazen = projekt.obciazenia.map((o) => {
    const [pierwsze = null, ...dalsze] = wszystkie.filter((p) => p.obciazenie === o.id);
    const podpisz = (pole: Pole | null, nazwa: string) => ({ pole, nazwa, szer: szerokoscPodpisu(pole, nazwa) });
    const glowny = podpisz(pierwsze, nazwaObciazenia(o));

    return { o, glowny, lista: [glowny, ...dalsze.map((pole) => podpisz(pole, ''))] };
  });

  const sily = wRzedach(podpisyObciazen.flatMap(({ o, glowny }) => {
    if ('x1' in o) return [];
    const x = wPolu(doPx('x' in o ? o.x : L / 2), glowny.szer);

    return [{ o, podpis: glowny, x, od: x - glowny.szer / 2, do: x + glowny.szer / 2 }];
  }), odstep);
  const xSil = sily.flatMap(({ o }) => (o.rodzaj === 'pojazd' ? o.osie.map((s) => doPx(o.x + s.dx)) : 'x' in o ? [doPx(o.x)] : []));

  const rozlozone = wRzedach(podpisyObciazen.flatMap(({ o, lista: pelna }) => {
    if (!('x1' in o)) return [];
    const [x1, x2] = [doPx(o.x1), doPx(Math.min(o.x2, L))];
    const zmierz = (l: typeof pelna) => l.reduce((s, p) => s + p.szer, 0) + (l.length - 1) * odstep;
    // Na wąskim ekranie nazwa zasłaniałaby siłę obok. Zostaje sama liczba, a nazwę mówi czytnik i okienko po kliknięciu.
    const zNazwami = wolneMiejsce({ x1, x2, szer: zmierz(pelna) }, xSil);
    const lista = zNazwami === null ? pelna.map((p) => ({ pole: p.pole, nazwa: '', szer: szerokoscPodpisu(p.pole, '') })) : pelna;
    const szer = zmierz(lista);
    const x = wPolu(zNazwami ?? wolneMiejsce({ x1, x2, szer }, xSil) ?? (x1 + x2) / 2, szer);
    return [{ o, lista, x1, x2, x, szer, od: Math.min(x1, x - szer / 2), do: Math.max(x2, x + szer / 2) }];
  }), -0.5);

  const wierszySil = ileRzedow(sily);
  const yPasm = wierszySil * wiersz + (sily.some(({ o }) => o.rodzaj !== 'temperatura') ? odstep * 2 : 0);
  const yGora = yPasm + ileRzedow(rozlozone) * wiersz + 2;
  const yDol = yGora + h;
  const pasma = rozlozone.map(({ o, x1, x2, x, szer, rzad }): UkladRysunku['pasma'][number] => {
    const [w1, w2] = o.rodzaj === 'liniowe' ? [o.q1, o.q2] : [o.t1, o.t2];
    const naj = Math.max(Math.abs(w1), Math.abs(w2)) || 1;
    return { o, x1, x2, y: yGora - rzad * wiersz - 1, h1: ((wiersz - 4) * w1) / naj, h2: ((wiersz - 4) * w2) / naj, podpis: [x - szer / 2 - 2, x + szer / 2 + 2] };
  });

  const PODPORA = 24;
  const wymiary = wszystkie.flatMap((pole) => {
    const { dlugosc } = pole;
    const szer = dlugosc ? szerokoscPodpisu(pole, '') : 0;

    if (!dlugosc || szer <= 0) return [];
    const [x1, x2] = [doPx(dlugosc.od), doPx(dlugosc.do)];
    const x = wPolu((x1 + x2) / 2, szer);

    return [{ pole, rodzaj: dlugosc.rodzaj, x1, x2, x, od: Math.min(x1, x - szer / 2), do: Math.max(x2, x + szer / 2) }];
  });
  const [miejsca, przesla] = [wRzedach(wymiary.filter((w) => w.rodzaj === 'miejsce'), 2), wRzedach(wymiary.filter((w) => w.rodzaj === 'przeslo'), -0.5)];
  const rzedowMiejsc = ileRzedow(miejsca);
  const yWymiaru = (r: number) => yDol + PODPORA + r * wiersz + podpis / 2;
  const zRzedami = [...miejsca.map((w) => ({ ...w, y: yWymiaru(w.rzad) })), ...przesla.map((w) => ({ ...w, y: yWymiaru(rzedowMiejsc + w.rzad) }))];

  return {
    doPx, yGora, yDol, pasma,
    wysokosc: Math.ceil(yDol + PODPORA + (rzedowMiejsc + ileRzedow(przesla)) * wiersz + 2),
    strzalki: sily.flatMap(({ o, podpis: p, rzad }) => {
      if (o.rodzaj === 'temperatura') return [];
      const od = p.szer > 0 ? (wierszySil - 1 - rzad) * wiersz + podpis + 2 : 2;

      return (o.rodzaj === 'pojazd' ? o.osie.map((s) => doPx(o.x + s.dx)) : [doPx(o.x)]).map((x) => ({ o, x, od }));
    }),
    wymiary: zRzedami.map(({ pole, x1, x2, y }) => ({ id: pole.id, x1, x2, y })),
    podpisy: [
      ...rozlozone.flatMap(({ o, lista, x, szer, rzad }) => {
        let od = x - szer / 2;
        return lista.flatMap((p, k): Podpis[] => {
          const srodek = od + p.szer / 2;
          od += p.szer + odstep;
          return p.szer === 0 ? [] : [{ pole: p.pole, id: `${o.id}:${k}`, nazwa: p.nazwa, x: srodek, y: yGora - 1 - rzad * wiersz - (wiersz - 4) / 2 }];
        });
      }),
      ...sily.flatMap(({ o, podpis: p, x, rzad }): Podpis[] => (p.szer === 0 ? [] : [{ pole: p.pole, id: o.id, nazwa: p.nazwa, x, y: (wierszySil - 1 - rzad) * wiersz + podpis / 2 }])),
      ...zRzedami.map(({ pole, x, y }): Podpis => ({ pole, id: pole.id, nazwa: '', x, y })),
    ],
  };
}

/** Środek podpisu najbliżej środka pasma, w którym nie zasłania strzałki siły. null = wszędzie by ją zasłaniał. */
function wolneMiejsce({ x1, x2, szer }: { x1: number; x2: number; szer: number }, strzalki: readonly number[]): number | null {
  const srodek = (x1 + x2) / 2;
  for (let d = 0; d <= (x2 - x1 - szer) / 2; d += 6) {
    const wolne = [srodek - d, srodek + d].find((s) => strzalki.every((x) => Math.abs(x - s) > szer / 2 + 6));
    if (wolne !== undefined) return wolne;
  }
  return null;
}
