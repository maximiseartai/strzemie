import type { Krok } from '../wyniki.ts';
import { tex } from '../zapis.ts';

export const OPIS_RAMIENIA = 'Ramię sił wewnętrznych, czyli odległość między wypadkową rozciągania a wypadkową ściskania.';

export const krokSilyWPretach = (Fs_N: number, As_mm2: number): Krok => ({
  symbol: 'F_{s1}', punkt: '6.1', jednostka: 'kN', wynik: Fs_N / 1e3,
  opis: 'Siła w rozciąganych prętach: ich pole razy naprężenie. Gdy stal płynie, naprężenie już nie rośnie, więc siłę zwiększa tylko większe pole.',
  wzor: String.raw`F_{s1} = A_{s1} \cdot \sigma_{s1}`, podstawienie: String.raw`${tex(As_mm2, 0)} \cdot ${tex(Fs_N / As_mm2)} \cdot 10^{-3}`,
});

interface PunktSily {
  readonly y: number;
  readonly z: number;
}

const PIONOWO_MM = 1e-6;

const roznica = (a: number, b: number): string => String.raw`${tex(a)} - (${tex(b)})`;

export function krokRamienia(rozciaganie: PunktSily, sciskanie: PunktSily): Krok {
  const [dy, dz] = [sciskanie.y - rozciaganie.y, sciskanie.z - rozciaganie.z];
  const wspolne = { symbol: 'z', punkt: '6.1', jednostka: 'mm', wynik: Math.hypot(dy, dz), opis: OPIS_RAMIENIA } as const;

  return Math.abs(dz) < PIONOWO_MM
    ? { ...wspolne, wzor: 'z = |y_c - y_s|', podstawienie: `|${roznica(sciskanie.y, rozciaganie.y)}|` }
    : { ...wspolne, wzor: String.raw`z = \sqrt{(y_c - y_s)^2 + (z_c - z_s)^2}`, podstawienie: String.raw`\sqrt{(${roznica(sciskanie.y, rozciaganie.y)})^2 + (${roznica(sciskanie.z, rozciaganie.z)})^2}` };
}
