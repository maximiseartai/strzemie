import type { IdNormy, RodzajMaterialu } from '@strzemie/silnik';
import { tex } from './kroki/zapis.ts';

export const THETA_0 = 1 / 200;

export interface KatPrzechylu {
  theta: number;
  alfaH: number;
  alfaM: number;
}

interface Slupy {
  H: number;
  m: number;
}

interface PrzechylWgNormy {
  norma: IdNormy;
  punkt: string;
  punktSil: string | null;
  slupyLiczyWgSil: boolean;
  powolanie: string;
  kat: (slupy: Slupy) => KatPrzechylu;
  slowami: (slupy: Slupy) => string;
  wzor: string;
  podstawienie: (kat: KatPrzechylu) => string;
}

const metry = (v: number): string => tex(v).replace('{,}', ',');

const zeWspolczynnikow = (alfaH: number, alfaM: number): KatPrzechylu => ({ theta: THETA_0 * alfaH * alfaM, alfaH, alfaM });

const PRZEZ_WYSOKOSC_I_SLUPY = {
  kat: ({ H, m }: Slupy) => zeWspolczynnikow(Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(H))), Math.sqrt(0.5 * (1 + 1 / m))),
  slowami: ({ H, m }: Slupy) => `Wysokość ramy: ${metry(H)} m, słupów obok siebie: ${m}. Im rama jest wyższa i im więcej ma słupów, tym mniej prawdopodobne, że wszystkie wyjdą krzywo w tę samą stronę.`,
  wzor: String.raw`\theta_i = \frac{1}{200} \cdot \frac{2}{\sqrt{l}} \cdot \sqrt{0{,}5 \cdot \left(1 + \frac{1}{m}\right)}`,
  podstawienie: ({ alfaH, alfaM }: KatPrzechylu) => String.raw`\frac{1}{200} \cdot ${tex(alfaH, 3)} \cdot ${tex(alfaM, 3)}`,
};

const PRZEZ_SAMA_WYSOKOSC = {
  kat: ({ H }: Slupy) => zeWspolczynnikow(Math.min(1, Math.sqrt(5 / H)), 1),
  slowami: ({ H }: Slupy) => `Wysokość ramy: ${metry(H)} m. Do 5 m norma nie pozwala zmniejszyć przechyłu, a liczba słupów w drewnie nie pomaga.`,
  wzor: String.raw`\theta_i = \frac{1}{200} \cdot \sqrt{\frac{5}{h}} \le \frac{1}{200}`,
  podstawienie: ({ alfaH }: KatPrzechylu) => String.raw`\frac{1}{200} \cdot ${tex(alfaH, 3)}`,
};

export const PRZECHYL = {
  zelbet: { norma: 'EC2-1-1:2008', punkt: '5.2(5) (5.1)', punktSil: '5.2(8) (5.4)', slupyLiczyWgSil: false, powolanie: '5.2(5) i (8) PN-EN 1992-1-1', ...PRZEZ_WYSOKOSC_I_SLUPY },
  stal: { norma: 'EC3-1-1:2006', punkt: '5.3.2(3) (5.5)', punktSil: '5.3.2(7)', slupyLiczyWgSil: true, powolanie: '5.3.2(3) i (7) PN-EN 1993-1-1', ...PRZEZ_WYSOKOSC_I_SLUPY },
  drewno: { norma: 'EC5-1-1:2010', punkt: '5.4.4(2) (5.1)', punktSil: null, slupyLiczyWgSil: false, powolanie: '5.4.4(2) PN-EN 1995-1-1', ...PRZEZ_SAMA_WYSOKOSC },
} as const satisfies Record<RodzajMaterialu, PrzechylWgNormy>;

export function materialPrzechylu(materialy: ReadonlySet<RodzajMaterialu>, slupy: Slupy): RodzajMaterialu | null {
  const theta = (m: RodzajMaterialu): number => PRZECHYL[m].kat(slupy).theta;

  return [...materialy].filter((m) => !PRZECHYL[m].slupyLiczyWgSil).reduce<RodzajMaterialu | null>((a, b) => (a !== null && theta(a) >= theta(b) ? a : b), null);
}
