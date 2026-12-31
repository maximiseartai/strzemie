import { czlon, Liczba, plKrotko, podstaw, wpisz, type Wybor } from '@strzemie/silnik/wspolne';
import { najmniejsza, zEC3, znaczaco, type Slad } from './pret-slad.ts';
import { BETA, IMPERFEKCJA, LAMBDA_LT0, type WspolczynnikZwichrzenia } from './zwichrzenie.ts';

const S = String.raw;

const BEZ = '';

export interface ZwichrzenieWKrokach {
  z: WspolczynnikZwichrzenia;
  lambda: Liczba;
  Cm: Liczba;
  walcowane: boolean;
  smuklosc: number;
  metoda: Wybor;
}

export interface RedukcjaMomentu {
  chi: Liczba;
  symbol: string;
}

export function krokiRedukcji({ z, lambda: l, Cm, walcowane, smuklosc, metoda }: ZwichrzenieWKrokach, { krok }: Slad): RedukcjaMomentu {
  const punkt = walcowane ? '6.3.2.3(1) (6.57)' : '6.3.2.2(1) (6.56)';
  const [poczatek, beta] = walcowane ? [LAMBDA_LT0, BETA] : [0.2, 1];
  const zBeta = zEC3(beta, punkt);
  const alfa = IMPERFEKCJA[z.krzywa];
  const jeden = { wartosc: 1, zapis: zEC3(1, punkt) };

  const fi = krok({
    symbol: S`\Phi_{LT}`, nazwa: 'Wielkość pomocnicza', punkt: walcowane ? '6.3.2.3(1) (6.57)' : '6.3.2.2(1) (6.56)', jednostka: BEZ, wynik: z.fi, opis: `h/b = ${plKrotko(smuklosc)}, więc krzywa ${z.krzywa} i α = ${plKrotko(alfa)}.`,
    wzor: walcowane ? S`\Phi_{LT} = 0{,}5\left[1 + \alpha_{LT}(\bar\lambda_{LT} - 0{,}4) + 0{,}75\,\bar\lambda_{LT}^2\right]` : S`\Phi_{LT} = 0{,}5\left[1 + \alpha_{LT}(\bar\lambda_{LT} - 0{,}2) + \bar\lambda_{LT}^2\right]`,
    ...podstaw`${zEC3(0.5, punkt)} \cdot \left[1 + ${wpisz(Liczba.zNormy(alfa, { norma: 'EC3-1-1:2006', punkt: 'tabl. 6.3' }, metoda), 2)} \cdot (${znaczaco(l, 4)} - ${zEC3(poczatek, punkt)}) + ${zBeta} \cdot ${znaczaco(l, 4)}^2\right]`,
  });

  const zWzoru = { wartosc: 1 / (z.fi + Math.sqrt(z.fi ** 2 - beta * z.lambda ** 2)), zapis: czlon`\frac{1}{${znaczaco(fi, 4)} + \sqrt{${znaczaco(fi, 4)}^2 - ${zBeta} \cdot ${znaczaco(l, 4)}^2}}` };
  const krepy = z.lambda <= poczatek;

  const chi = krok({
    symbol: S`\chi_{LT}`, nazwa: 'Współczynnik zwichrzenia', punkt: krepy ? '6.3.2.2(4)' : walcowane ? '6.3.2.3(1) (6.57)' : '6.3.2.2(1) (6.56)', jednostka: BEZ, wynik: z.chi, opis: krepy ? 'Od jednego miejsca, w którym coś trzyma pas, do następnego jest tak blisko, że zwichrzenie niczego nie zabiera.' : 'Tyle zostaje z nośności przekroju, bo górny pas może uciec w bok.',
    wzor: krepy ? S`\bar\lambda_{LT} \le \bar\lambda_{LT,0} \;\Rightarrow\; \chi_{LT} = 1` : walcowane ? S`\chi_{LT} = \frac{1}{\Phi_{LT} + \sqrt{\Phi_{LT}^2 - 0{,}75\,\bar\lambda_{LT}^2}} \le \min\left(1; \frac{1}{\bar\lambda_{LT}^2}\right)` : S`\chi_{LT} = \frac{1}{\Phi_{LT} + \sqrt{\Phi_{LT}^2 - \bar\lambda_{LT}^2}} \le 1`,
    ...(krepy ? podstaw`${zEC3(1, '6.3.2.2(4)')}` : podstaw`${walcowane ? najmniejsza(zWzoru, jeden, { wartosc: 1 / z.lambda ** 2, zapis: czlon`\frac{1}{${znaczaco(l, 4)}^2}` }) : najmniejsza(zWzoru, jeden)}`),
  });

  if (!walcowane) return { chi, symbol: S`\chi_{LT}` };

  const kc = krok({ symbol: 'k_c', nazwa: 'Poprawka na kształt wykresu momentów', punkt: 'NA.17 i tabl. B.3', jednostka: BEZ, wynik: z.kc, opis: 'Między miejscami, w których coś trzyma górny pas, moment nie wszędzie jest największy.', wzor: S`k_c = \sqrt{C_{mLT}}`, ...podstaw`\sqrt{${znaczaco(Cm, 4)}}` });
  const zlagodzone = { wartosc: 1 - 0.5 * (1 - z.kc) * (1 - 2 * (z.lambda - 0.8) ** 2), zapis: czlon`1 - ${zEC3(0.5, '6.3.2.3(2)')} \cdot (1 - ${znaczaco(kc, 4)}) \cdot \left[1 - 2 \cdot (${znaczaco(l, 4)} - ${zEC3(0.8, '6.3.2.3(2)')})^{2}\right]` };
  const f = krok({ symbol: 'f', nazwa: 'Złagodzenie', punkt: '6.3.2.3(2)', jednostka: BEZ, wynik: z.f, opis: 'Im szybciej moment maleje, tym łagodniejsze zwichrzenie.', wzor: S`f = 1 - 0{,}5(1 - k_c)\left[1 - 2(\bar\lambda_{LT} - 0{,}8)^2\right] \le 1`, ...podstaw`${najmniejsza(zlagodzone, jeden)}` });
  const poPoprawce = { wartosc: z.chi / z.f, zapis: czlon`\frac{${znaczaco(chi, 4)}}{${znaczaco(f, 4)}}` };
  const chiMod = krok({ symbol: S`\chi_{LT,mod}`, nazwa: 'Współczynnik zwichrzenia po poprawce', punkt: '6.3.2.3(2) (6.58)', jednostka: BEZ, wynik: z.chiMod, opis: 'Ten współczynnik idzie do nośności.', wzor: S`\chi_{LT,mod} = \frac{\chi_{LT}}{f} \le 1`, ...podstaw`${najmniejsza(poPoprawce, jeden)}` });

  return { chi: chiMod, symbol: S`\chi_{LT,mod}` };
}
