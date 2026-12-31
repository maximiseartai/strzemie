/**
 * Plik, który wymienia ze Strzemieniem skrypt `windows/strzemie_robot.py`. Wszystko jest w nim tak, jak widzi to Robot: N, m, rad, oś Z w górę,
 * numery zamiast nazw i nazwy stałych RobotOM. Ten sam zapis służy do czytania i do pisania.
 */
import { osiePreta, wiersz as os, type Wektor, type Wezel } from '@strzemie/uklady';
import { z } from 'zod';
import { dlugosc, iloczyn, jednostkowy, naZwPionie, plus, razy, wektorowo } from '../osie.ts';

const nr = z.number().int().positive();
const nazwa = z.string().min(1);
const szesc = z.array(z.number()).length(6);

const zKoniec = z.object({ stan: z.array(z.string().nullable()).length(6), sprezyny: szesc });
export const zRobot = z.object({
  rodzaj: z.literal('robot'),
  wersja: z.literal(1),
  nazwa: z.string(),
  /** Rama płaska: węzły ruszają się tylko w X i Z i obracają wokół Y. */
  plaska: z.boolean(),
  wezly: z.array(z.object({ nr, x: z.number(), y: z.number(), z: z.number(), podpora: nazwa.nullable() })),
  /** Kolejność zawsze: UX, UY, UZ, RX, RY, RZ. */
  podpory: z.array(z.object({ nazwa, stale: z.array(z.boolean()).length(6), sprezyny: szesc, obrot: z.array(z.number()).length(3), jednostronna: z.boolean().optional() })),
  prety: z.array(z.object({
    nr, od: nr, do: nr,
    /** Stopnie, prawoskrętnie wokół osi pręta. */
    gamma: z.number(), kratownica: z.boolean(), przekroj: nazwa.nullable(), material: nazwa.nullable(), zwolnienie: nazwa.nullable(),
  })),
  /** RO to ciężar, N/m³. */
  materialy: z.array(z.object({ nazwa, E: z.number(), G: z.number(), RO: z.number(), LX: z.number() })),
  przekroje: z.array(z.object({
    nazwa, material: nazwa.nullable(), AX: z.number(), IX: z.number(), IY: z.number(), IZ: z.number(),
    /** Belka żelbetowa: b, h. */
    prostokat: z.array(z.number()).length(2).optional(),
    /** b, h, bf, hf. */
    teowy: z.array(z.number()).length(4).optional(),
    profil: nazwa.optional(),
  })),
  zwolnienia: z.array(z.object({ nazwa, od: zKoniec, do: zKoniec })),
  przypadki: z.array(z.object({ nr, nazwa: z.string(), natura: z.string().nullable(), rekordy: z.array(z.object({ typ: z.string(), obiekty: z.array(nr), wartosci: z.record(z.string(), z.number()) })) })),
  kombinacje: z.array(z.object({ nr, nazwa: z.string(), skladniki: z.array(z.tuple([nr, z.number()])) })),
  /** Pręt, przypadek, położenie od 0 do 1, FX, FY, FZ, MX, MY, MZ. */
  sily: z.array(z.array(z.number()).length(9)),
});
export type Robot = z.infer<typeof zRobot>;
export type RekordRobota = Robot['przypadki'][number]['rekordy'][number];

/** Pręt odchylony mniej niż tyle jest dla Robota pionowy, m na metr. */
const PIONOWY = 1e-3;

/**
 * Osie z i y pręta w Robocie przy gamma = 0, w jego osiach globalnych. Góra przekroju patrzy do góry, a w pręcie pionowym oś y pokrywa się
 * z Y układu, więc góra patrzy w −X, gdy pręt idzie w górę, i w +X, gdy w dół.
 */
function osieRobota(a: Wezel, b: Wezel): { z: Wektor; y: Wektor } {
  const x = jednostkowy(naZwPionie([b.x - a.x, b.y - a.y, b.z - a.z]));
  const wzor: Wektor = Math.hypot(x[0], x[1]) < PIONOWY ? [-Math.sign(x[2]), 0, 0] : [0, 0, 1];
  const zOs = jednostkowy(plus(wzor, x, -iloczyn(wzor, x)));
  return { z: zOs, y: wektorowo(zOs, x) };
}

/** Kierunek góry przekroju w osiach globalnych Robota. */
export function goraRobota(a: Wezel, b: Wezel, gamma: number): Wektor {
  const { z: zOs, y } = osieRobota(a, b);
  const kat = (gamma * Math.PI) / 180;
  return plus(razy(zOs, Math.cos(kat)), y, -Math.sin(kat));
}

export function gammaRobota(a: Wezel, b: Wezel, obrot: number | undefined): number {
  const { z: zOs, y } = osieRobota(a, b);
  const gora = naZwPionie(os(osiePreta(a, b, obrot).osie, 1));
  const kat = (Math.atan2(-iloczyn(gora, y), iloczyn(gora, zOs)) * 180) / Math.PI;
  return Math.abs(kat) < 1e-9 ? 0 : kat;
}

export const NATURY = { I_CN_PERMANENT: 'G', I_CN_EXPLOATATION: 'A', I_CN_WIND: 'wiatr', I_CN_SNOW: 'snieg', I_CN_TEMPERATURE: 'temperatura', I_CN_ACCIDENTAL: 'wyjatkowe' } as const;

const DZIALANIA = new Map<string, (typeof NATURY)[keyof typeof NATURY]>(Object.entries(NATURY));

export const dzialanieNatury = (natura: string | null): (typeof NATURY)[keyof typeof NATURY] => DZIALANIA.get(natura ?? '') ?? 'A';

export const jestZero = (v: Wektor): boolean => dlugosc(v) === 0;
