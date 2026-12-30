/** Kształt belki w zbiorze odłożonym. Taki sam jak w badania.json, więc liczą się tą samą drogą. */
import { z } from 'zod';
import type { Badanie } from '../belki.ts';

const liczba = z.number().nullable();

export const zBadanie: z.ZodType<Badanie> = z.object({
  id: z.string(),
  grupa: z.enum(['zginanie', 'scinanie_bez_strzemion', 'scinanie_ze_strzemionami', 'skrecanie', 'skrecanie_ze_scinaniem_i_zginaniem']),
  zbior: z.string(), seria: z.string(), autor_badania: z.string().nullable(), rok_badania: liczba, nazwa_belki: z.string().nullable(),
  typ_zniszczenia: z.string(),
  schemat: z.object({ L_mm: liczba, a_mm: liczba, obciazenie: z.string() }),
  b: z.number(), h: liczba, d: liczba, sciana_t: liczba, fc_walec: z.number(),
  As: z.number(), fy: z.number(), As2: liczba, d2: liczba, Asw: liczba, s: liczba, fyw: liczba,
  Mu: liczba, Vu: liczba, Tu: liczba, ugiecie_przy_Pu: liczba, Mg_ciezar_wlasny: liczba,
  w_statystyce: z.boolean(), powod_poza_statystyka: z.string().nullable(),
  oryginal: z.object({ d_kruszywa_mm: z.number().nullish(), fsu_MPa: z.number().nullish(), x1_m: z.number().nullish(), y1_m: z.number().nullish() }),
});
