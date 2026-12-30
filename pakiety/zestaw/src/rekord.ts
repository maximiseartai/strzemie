/**
 * Uzgodniony format danych `strzemie-belka/1.0.0`: jeden płaski rekord na belkę, te same nazwy w JSON i CSV.
 * Jednostka jest końcówką nazwy. Zmiana nazwy lub jednostki podnosi pierwszą liczbę wersji, nowe pole podnosi drugą.
 */
import { z } from 'zod';
import { KLASY_BETONU } from '@strzemie/silnik';

export const SCHEMAT_BELKI = 'strzemie-belka/1.0.0';

export const ZBIORY = ['pokazowy', 'sprawdzajacy', 'kalibracyjny', 'testowy', 'poza_zakresem', 'trudny', 'wlasny'] as const;
export type IdZbioru = (typeof ZBIORY)[number];

const mm = z.number().positive();
const sztuki = z.number().int().positive();
const wynik = z.number().nonnegative();
const flaga = z.union([z.literal(0), z.literal(1)]);

/** Kolejność pól jest kolejnością kolumn w CSV. */
export const zRekord = z.strictObject({
  id: z.string().min(1).max(40),
  zbior: z.enum(ZBIORY),
  b_mm: mm,
  h_mm: mm,
  l_eff_mm: mm,
  beton: z.enum(KLASY_BETONU),
  f_ck_mpa: z.number().positive(),
  f_yk_mpa: z.literal(500),
  /** Otulina strzemienia. */
  c_nom_mm: mm,
  n_dol_szt: sztuki,
  fi_dol_mm: mm,
  n_gora_szt: sztuki,
  fi_gora_mm: mm,
  fi_strz_mm: mm,
  n_ciec_strz: sztuki,
  s_strz_mm: mm,
  /** Od góry przekroju do osi prętów dolnych. */
  d_mm: mm,
  /** Od góry przekroju do osi prętów górnych. */
  d2_mm: mm,
  as_dol_mm2: z.number().positive(),
  as_gora_mm2: z.number().positive(),
  /** Wszystkie cięcia, na metr belki. */
  asw_s_mm2_m: z.number().positive(),
  /** Moment prawie stały w środku przęsła, przy nim liczymy rysę i ugięcie. */
  m_qp_knm: z.number().positive(),
  m_rd_knm: wynik,
  v_rd_kn: wynik,
  /** Samo skręcanie, kąt krzyżulców dobrany do niego. */
  t_rd_knm: wynik,
  /** 0 = belka niezarysowana. */
  w_k_mm: wynik,
  f_mm: wynik,
  ctg_v: z.number().positive(),
  stal_plynie: flaga,
  zarysowana: flaga,
  ogranicza_v: z.enum(['strzemiona', 'beton', 'oba', 'bez_strzemion']),
});

export type Rekord = z.infer<typeof zRekord>;

/** To, co wybiera projektant. Reszta rekordu jest z tego wyliczona. */
export const POLA_DANYCH = [
  'b_mm', 'h_mm', 'l_eff_mm', 'beton', 'c_nom_mm', 'n_dol_szt', 'fi_dol_mm', 'n_gora_szt', 'fi_gora_mm',
  'fi_strz_mm', 'n_ciec_strz', 's_strz_mm', 'm_qp_knm',
] as const satisfies readonly (keyof Rekord)[];
export type DaneBelki = Pick<Rekord, (typeof POLA_DANYCH)[number]>;

/** Założenia wspólne dla wszystkich belek zestawu. Współczynnik pełzania zależy od belki, więc podajemy metodę, nie liczbę. */
export const zZalozenia = z.strictObject({
  gamma_c: z.number(),
  gamma_s: z.number(),
  alfa_cc: z.number(),
  ctg_min: z.number(),
  ctg_max: z.number(),
  w_gran_mm: z.number(),
  ugiecie_gran: z.string(),
  schemat_statyczny: z.string(),
  wilgotnosc_proc: z.number(),
  wiek_obciazenia_dni: z.number(),
  pelzanie: z.string(),
  skurcz: z.boolean(),
  skrecanie: z.string(),
});

export const POWODY_ODRZUCENIA = [
  'proporcje', 'odstepPretow', 'zbrojenieMinimalne', 'zbrojenieMaksymalne', 'rozstawStrzemion', 'stopienStrzemion', 'stalPlynie', 'powtorzona',
] as const;
export type PowodOdrzucenia = (typeof POWODY_ODRZUCENIA)[number];

export const IDY_ZAKRESOW = ['podstawowy', 'poza_zakresem', 'trudny'] as const;
export type IdZakresu = (typeof IDY_ZAKRESOW)[number];

/** Przebieg losowania jednej części zestawu. Belka odpada na pierwszym niespełnionym warunku. */
export const zLosowanie = z.strictObject({
  zakres: z.enum(IDY_ZAKRESOW),
  przyjete: z.number().int(),
  kandydaci: z.number().int(),
  odrzucone: z.partialRecord(z.enum(POWODY_ODRZUCENIA), z.number().int()),
});
export type Losowanie = z.infer<typeof zLosowanie>;

export const zMeta = z.strictObject({
  schemat: z.literal(SCHEMAT_BELKI),
  norma: z.string(),
  silnik: z.string(),
  ziarno: z.number().int().min(0).max(0xffffffff),
  zalozenia: zZalozenia,
  losowanie: z.array(zLosowanie),
});
export type Meta = z.infer<typeof zMeta>;

export const zZestaw = zMeta.extend({ rekordy: z.array(zRekord) });
export type Zestaw = z.infer<typeof zZestaw>;
