/** Wczytywanie zapisanego dokumentu. Belka i układ są osobnymi dokumentami, a rozpoznaje je pole `rodzaj`, którego belka nigdy nie miała. */
import { zProjekt, type Projekt } from '@strzemie/silnik';
import { z } from 'zod';
import { KLIMATYCZNE, LUZ_NA_KONCU_M, zObciazenieUkladu, zUklad, type Uklad } from './schemat.ts';

export type Dokument = { rodzaj: 'belka'; projekt: Projekt } | { rodzaj: 'uklad'; uklad: Uklad };

type Surowy = Record<string, unknown>;

const surowy = (json: unknown): json is Surowy => typeof json === 'object' && json !== null && !Array.isArray(json);

const zBezRelacjiCzyliDowolnie = z.looseObject({ dzialanie: z.enum(KLIMATYCZNE), grupa: z.undefined().optional() }).transform((p) => ({ ...p, dowolnie: true }));

const zPrzypadkiWersji1 = z.array(z.union([zBezRelacjiCzyliDowolnie, z.unknown()])).or(z.unknown());

/** `MIGRACJE[i]` podnosi układ z wersji i + 1 do i + 2. Pole dodane później jest opcjonalne i migracji nie potrzebuje. */
const MIGRACJE: readonly ((d: Surowy) => Surowy)[] = [
  (d) => ({ ...d, wersja: 2, przypadki: zPrzypadkiWersji1.parse(d['przypadki']) }),
];

const zPunktem = z.looseObject({ id: z.string(), x: z.number(), y: z.number(), z: z.number() });

const zDlugosciami = z.looseObject({
  wezly: z.array(zPunktem), prety: z.array(z.looseObject({ id: z.string(), od: z.string(), do: z.string() })), obciazenia: z.array(z.unknown()),
});

const zRozlozonym = z.looseObject({ rodzaj: z.literal(['liniowe', 'skrecajace_liniowe']), prety: z.array(z.string()), x1: z.number(), x2: z.number() });

function doKoncaPreta(d: Surowy) {
  const odczytany = zDlugosciami.safeParse(d);

  if (!odczytany.success) return d;

  const { wezly, prety, obciazenia } = odczytany.data;
  const wezel = new Map(wezly.map((w) => [w.id, w]));
  const dlugosci = new Map(prety.map((p) => [p.id, [wezel.get(p.od), wezel.get(p.do)] as const]));

  const dlugosc = (ids: readonly string[]): number => ids.reduce((s, id) => {
    const [a, b] = dlugosci.get(id) ?? [];

    return a && b ? s + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : NaN;
  }, 0);

  return {
    ...d, obciazenia: obciazenia.map((o) => {
      const r = zRozlozonym.safeParse(o);

      return r.success && zObciazenieUkladu.safeParse(o).success ? przyciete(r.data, dlugosc(r.data.prety)) : o;
    }),
  };
}

function przyciete(o: z.infer<typeof zRozlozonym>, L: number) {
  if (!(o.x2 > L + LUZ_NA_KONCU_M && o.x1 < L)) return o;

  const koniec = z.object({ q1: z.number(), q2: z.number() }).or(z.object({ t1: z.number(), t2: z.number() }).transform(({ t1, t2 }) => ({ q1: t1, q2: t2 }))).safeParse(o);

  if (!koniec.success) return o;

  const naKoncu = koniec.data.q1 + ((koniec.data.q2 - koniec.data.q1) * (L - o.x1)) / (o.x2 - o.x1);

  return { ...o, x2: L, ...(o.rodzaj === 'liniowe' ? { q2: naKoncu } : { t2: naKoncu }) };
}

export const WERSJA_UKLADU = MIGRACJE.length + 1;

/** Rzuca `ZodError`, gdy dokument jest zepsuty, i zwykły błąd, gdy pochodzi z nowszego programu. */
export function wczytajDokument(json: unknown): Dokument {
  if (!surowy(json) || json['rodzaj'] !== 'uklad') return { rodzaj: 'belka', projekt: zProjekt.parse(json) };
  const { wersja } = json;

  if (typeof wersja === 'number' && wersja > WERSJA_UKLADU) throw new Error(`Układ zapisano w nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);
  const zmiany = typeof wersja === 'number' && Number.isInteger(wersja) && wersja > 0 ? MIGRACJE.slice(wersja - 1) : [];

  return { rodzaj: 'uklad', uklad: zUklad.parse(doKoncaPreta(zmiany.reduce((d, f) => f(d), json))) };
}
