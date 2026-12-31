import { z } from 'zod';

import { pl } from '../sgn/wspolne.ts';
import type { Uwaga } from '../wyniki.ts';

export const GLEBOKOSCI_PRZEMARZANIA = [0.8, 1, 1.2, 1.4] as const;

export type GlebokoscPrzemarzania = (typeof GLEBOKOSCI_PRZEMARZANIA)[number];

const MIEJSCOWOSCI = {
  Augustów: 1.4,
  'Biała Podlaska': 1,
  Białystok: 1.2,
  'Bielsko-Biała': 1,
  Bydgoszcz: 1,
  Chełm: 1,
  Ciechanów: 1,
  Częstochowa: 1,
  Elbląg: 1,
  Ełk: 1.4,
  Gdańsk: 1,
  'Gorzów Wielkopolski': 0.8,
  'Jelenia Góra': 1,
  Kalisz: 0.8,
  Katowice: 1,
  Kielce: 1.2,
  Konin: 1,
  Koszalin: 0.8,
  Kraków: 1,
  Krosno: 1.2,
  Legnica: 0.8,
  Leszno: 0.8,
  Lublin: 1,
  Łomża: 1.2,
  Łódź: 1,
  'Nowy Sącz': 1.2,
  Olsztyn: 1.2,
  Opole: 1,
  Ostrołęka: 1.2,
  Piła: 0.8,
  Płock: 1,
  Poznań: 0.8,
  Przemyśl: 1.2,
  Radom: 1,
  Rzeszów: 1,
  Siedlce: 1,
  Sieradz: 1,
  Skierniewice: 1,
  Słupsk: 1,
  Suwałki: 1.4,
  Szczecin: 0.8,
  Tarnobrzeg: 1,
  Tarnów: 1,
  Toruń: 1,
  Wałbrzych: 1,
  Warszawa: 1,
  Włocławek: 1,
  Wrocław: 0.8,
  Zakopane: 1.2,
  Zamość: 1,
  'Zielona Góra': 0.8,
} as const satisfies Readonly<Record<string, GlebokoscPrzemarzania>>;

export type MiejscowoscPrzemarzania = keyof typeof MIEJSCOWOSCI;

export const PRZEMARZANIE_W_MIEJSCOWOSCIACH = {
  punkt: 'PN-81/B-03020, rys. 1',
  naGranicyStref: 'głębsza z dwóch stref, reguła własna',
  miejscowosci: MIEJSCOWOSCI,
} as const;

export const zPrzemarzanie = z.object({
  glebokosc: z.union([z.literal(0.8), z.literal(1), z.literal(1.2), z.literal(1.4)]),
  miejscowosc: z.string().min(1).max(80).optional(),
});

export type Przemarzanie = z.infer<typeof zPrzemarzanie>;

const NAJPLYCEJ_W_OGOLE = 0.5;

const [NAJPLYTSZE, , , NAJGLEBSZE] = GLEBOKOSCI_PRZEMARZANIA;

const GRUNT_WYSADZINOWY = 'W pyle, glinie, ile i piasku pylastym lód podnosi stopę, więc ma stać głębiej.';

const uwaga = (poziom: Uwaga['poziom'], tresc: string): Uwaga => ({ poziom, pole: 'stopa.glebokosc', tresc });

const NIE_WYSADZINOWY = 'Grunt pod stopą nie zatrzymuje wody, więc lód jej nie podniesie i norma na to pozwala.';

export function uwagiPrzemarzania(glebokosc: number, przemarzanie: Przemarzanie | undefined, wysadzinowy = true): Uwaga[] {
  const zaPlytko: readonly Uwaga[] = glebokosc < NAJPLYCEJ_W_OGOLE ? [uwaga('ostrzezenie', 'Stopa leży płycej niż 0,5 m. Deszcz i wykop obok mogą naruszyć grunt pod nią.')] : [];

  if (przemarzanie) {
    const { glebokosc: strefa, miejscowosc } = przemarzanie;

    return glebokosc < strefa
      ? [...zaPlytko, uwaga(wysadzinowy ? 'ostrzezenie' : 'informacja', `Spód leży na ${pl(glebokosc, 2)} m, a ${miejscowosc === undefined ? 'w tej strefie' : `w miejscowości ${miejscowosc}`} grunt przemarza do ${pl(strefa, 1)} m. ${wysadzinowy ? GRUNT_WYSADZINOWY : NIE_WYSADZINOWY}`)]
      : [...zaPlytko];
  }

  if (glebokosc < NAJPLYTSZE) {
    return [...zaPlytko, uwaga(wysadzinowy ? 'ostrzezenie' : 'informacja', `Spód leży na ${pl(glebokosc, 2)} m, a grunt w Polsce przemarza na 0,8 do 1,4 m. ${wysadzinowy ? GRUNT_WYSADZINOWY : NIE_WYSADZINOWY}`)];
  }

  return glebokosc < NAJGLEBSZE ? [uwaga('informacja', 'Nie podano miejscowości, więc przemarzanie nie jest sprawdzone. W Polsce sięga od 0,8 do 1,4 m.')] : [];
}
