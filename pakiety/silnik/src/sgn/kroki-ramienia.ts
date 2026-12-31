import { czlon, podstaw, wpisz, type Czlon, type Liczba } from '../liczba.ts';
import type { Krok } from '../wyniki.ts';

export const OPIS_RAMIENIA = 'Ramię sił wewnętrznych, czyli odległość między wypadkową rozciągania a wypadkową ściskania.';

export const krokSilyWPretach = (sila_kN: number, pole: Liczba, naprezenie: Liczba): Krok => ({
  symbol: 'F_{s1}', punkt: '6.1', jednostka: 'kN', wynik: sila_kN,
  opis: 'Siła w rozciąganych prętach: ich pole razy naprężenie. Gdy stal płynie, naprężenie już nie rośnie, więc siłę zwiększa tylko większe pole.',
  wzor: String.raw`F_{s1} = A_{s1} \cdot \sigma_{s1}`,
  ...podstaw`${wpisz(pole, 0)} \cdot ${naprezenie} \cdot 10^{-3}`,
});

export interface PunktSily {
  readonly y: Liczba;
  readonly z: Liczba;
}

const PIONOWO_MM = 1e-6;

const roznica = (a: Liczba, b: Liczba): Czlon => czlon`${a} - (${b})`;

export function krokRamienia(rozciaganie: PunktSily, sciskanie: PunktSily): Krok {
  const [dy, dz] = [sciskanie.y.wartosc - rozciaganie.y.wartosc, sciskanie.z.wartosc - rozciaganie.z.wartosc];
  const wspolne = { symbol: 'z', punkt: '6.1', jednostka: 'mm', wynik: Math.hypot(dy, dz), opis: OPIS_RAMIENIA } as const;
  const pionowo = roznica(sciskanie.y, rozciaganie.y);

  return Math.abs(dz) < PIONOWO_MM
    ? { ...wspolne, wzor: 'z = |y_c - y_s|', ...podstaw`|${pionowo}|` }
    : { ...wspolne, wzor: String.raw`z = \sqrt{(y_c - y_s)^2 + (z_c - z_s)^2}`, ...podstaw`\sqrt{(${pionowo})^2 + (${roznica(sciskanie.z, rozciaganie.z)})^2}` };
}
