export interface Ramka {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Rozmiar {
  readonly szer: number;
  readonly wys: number;
}

export interface Miejsce {
  readonly left: number;
  readonly bottom: number;
}

const BRZEG = 16;

const NAD_LEGENDA_MAPY = 56;

const KROK = 8;

const ODSTEP = 4;

export function ilePrzykrywa({ left, bottom }: Miejsce, { szer, wys }: Rozmiar, okno: Rozmiar, zajete: readonly Ramka[]): number {
  const dol = okno.wys - bottom + ODSTEP;
  const gora = dol - wys - 2 * ODSTEP;

  return zajete.filter((z) => z.left < left + szer + ODSTEP && z.right > left - ODSTEP && z.top < dol && z.bottom > gora).length;
}

export function wolneMiejsce(rozmiar: Rozmiar, okno: Rozmiar, zajete: readonly Ramka[]): Miejsce {
  const doPrawej = Math.max(okno.szer - BRZEG - rozmiar.szer, BRZEG);
  const kolumny = [doPrawej, (okno.szer - rozmiar.szer) / 2, BRZEG];
  const najwyzej = Math.max(okno.wys - BRZEG - rozmiar.wys, NAD_LEGENDA_MAPY);
  let najlepsze: Miejsce = { left: doPrawej, bottom: NAD_LEGENDA_MAPY };
  let najmniej = Infinity;

  for (let bottom = NAD_LEGENDA_MAPY; bottom <= najwyzej && najmniej > 0; bottom += KROK) {
    for (const left of kolumny) {
      const ile = ilePrzykrywa({ left, bottom }, rozmiar, okno, zajete);

      if (ile < najmniej) [najlepsze, najmniej] = [{ left, bottom }, ile];
    }
  }

  return najlepsze;
}
