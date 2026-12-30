/** Belki, dla których błąd algorytmów jest zmierzony. Granice pochodzą z planu eksperymentu, zakres podstawowy. */
import { obliczA } from './algorytmy.ts';
import { naA, type Wejscie } from './typy.ts';

const PRET = (srednica: number): number => (Math.PI * srednica ** 2) / 4;

export const ZAKRES = {
  szerokosc: { od: 200, do: 400 },
  wysokosc: { od: 300, do: 800 },
  /** h/b. */
  proporcje: { od: 1, do: 3 },
  beton: { od: 20, do: 50 },
  otulina: { od: 25, do: 40 },
  srednicaDolnych: { od: 12, do: 32 },
  liczbaDolnych: { od: 2, do: 6 },
  /** Pole prętów górnych, mm²: od 2φ10 do 4φ20. */
  poleGornych: { od: 2 * PRET(10), do: 4 * PRET(20) },
  srednicaStrzemion: { od: 6, do: 12 },
  ramiona: { od: 2, do: 4 },
  rozstaw: { od: 75, do: 300 },
  /** L/d. */
  smuklosc: { od: 8, do: 22 },
  /** Moment prawie stały przez nośność na zginanie. */
  obciazenie: { od: 0.35, do: 0.7 },
} as const;
export type Cecha = keyof typeof ZAKRES;

export interface Przekroczenie {
  cecha: Cecha;
  wartosc: number;
  od: number;
  do: number;
}

const cechy = (b: Wejscie): Record<Cecha, number> => ({
  szerokosc: b.b_mm,
  wysokosc: b.h_mm,
  proporcje: b.h_mm / b.b_mm,
  beton: b.f_ck_mpa,
  otulina: b.c_nom_mm,
  srednicaDolnych: b.fi_dol_mm,
  liczbaDolnych: b.as_dol_mm2 / PRET(b.fi_dol_mm),
  poleGornych: b.as_gora_mm2,
  srednicaStrzemion: b.fi_strz_mm,
  ramiona: b.n_ciec_strz,
  rozstaw: b.s_strz_mm,
  smuklosc: b.l_eff_mm / b.d_mm,
  obciazenie: b.m_qp_knm / obliczA(naA(b)).y1,
});

/** Pola prętów w zestawie mają pięć cyfr, a nośność w `obciazenie` jest tylko oszacowana, więc przy niej zapas jest większy. */
const LUZ: Partial<Record<Cecha, number>> = { obciazenie: 0.05 };
const LUZ_ZAOKRAGLENIA = 1e-3;

/** Wszystko, czym belka wychodzi poza zakres. Pusta lista znaczy, że błąd algorytmu dla takich belek jest znany. */
export function pozaZakresem(b: Wejscie): Przekroczenie[] {
  const c = cechy(b);
  return (Object.keys(ZAKRES) as Cecha[]).flatMap((cecha) => {
    const { od, do: do_ } = ZAKRES[cecha];
    const luz = LUZ[cecha] ?? LUZ_ZAOKRAGLENIA;
    const wartosc = c[cecha];
    return wartosc >= od * (1 - luz) && wartosc <= do_ * (1 + luz) ? [] : [{ cecha, wartosc, od, do: do_ }];
  });
}
