import type { Beton, Stal } from '../materialy.ts';
import type { Parametry } from '../schemat.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Krok } from '../wyniki.ts';
import { tex, texKrotko as t } from './wspolne.ts';

const Z_ZAJEC = 'zasada z zajęć';

const SMUKLOSC_PLYTY = { cienka: 30, gruba: 20 } as const;

const NIEZNANY_CIEZAR_STOPY = 1.1;

export interface PlytaWstepna {
  readonly od: number;
  readonly do: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

export function plytaWstepna(l: number): PlytaWstepna {
  const granica = (n: number, symbol: string, opis: string): Krok => ({ symbol, opis, punkt: Z_ZAJEC, jednostka: 'mm', wynik: (l * 1000) / n, wzor: String.raw`${symbol} = \frac{l}{${n}}`, podstawienie: String.raw`\frac{${t(l * 1000)}}{${n}}` });
  const kroki = wgNormy('EC2-1-1:2008', [granica(SMUKLOSC_PLYTY.cienka, 'h_{min}', 'Cieńsza płyta zwykle za mocno się ugina.'), granica(SMUKLOSC_PLYTY.gruba, 'h_{max}', 'Grubsza płyta jest zwykle niepotrzebnie ciężka.')]);

  return { od: kroki[0]!.wynik, do: kroki[1]!.wynik, kroki };
}

export interface SlupWstepnyDane {
  readonly N: number;
  readonly b: number;
  readonly ro: number;
  readonly beton: Beton;
  readonly stal: Stal;
  readonly parametry: Pick<Parametry, 'alfaCC' | 'gammaC' | 'gammaS'>;
}

export interface WymiarWstepny {
  readonly wymiar: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

export function slupWstepny({ N, b, ro, beton, stal, parametry: { alfaCC, gammaC, gammaS } }: SlupWstepnyDane): WymiarWstepny {
  const [fcd, fyd] = [(alfaCC * beton.fck) / gammaC, stal.fyk / gammaS];
  const sigma = Math.min(fyd, stal.Es * beton.epsC3);
  const h = (N * 1000) / ((beton.eta * fcd + ro * sigma) * b);

  return {
    wymiar: h,
    kroki: wgNormy<Krok>('EC2-1-1:2008', [
      { symbol: String.raw`\sigma_s`, opis: 'Naprężenie w prętach, gdy cały beton jest już zgnieciony. Stal nie skróci się bardziej niż beton obok.', punkt: '3.1.7(2), 6.1(5)', jednostka: 'MPa', wynik: sigma, wzor: String.raw`\sigma_s = \min(f_{yd}; E_s \cdot \varepsilon_{c3})`, podstawienie: String.raw`\min(${tex(fyd, 1)}; ${t(stal.Es, 0)} \cdot ${tex(beton.epsC3, 5)})` },
      { symbol: 'h', opis: 'Wysokość przekroju słupa krępego, ściskanego osiowo. Na moment i smukłość trzeba dodać zapas.', punkt: Z_ZAJEC, jednostka: 'mm', wynik: h, wzor: String.raw`h = \frac{N_{Ed}}{(f_{cd} + \rho \cdot \sigma_s) \cdot b}`, podstawienie: String.raw`\frac{${tex(N, 1)} \cdot 10^3}{(${tex(beton.eta * fcd, 2)} + ${t(ro, 3)} \cdot ${tex(sigma, 1)}) \cdot ${t(b)}}` },
    ]),
  };
}

export function stopaWstepna(N: number, opor: number): WymiarWstepny {
  const bok = Math.sqrt((NIEZNANY_CIEZAR_STOPY * N) / opor);

  return {
    wymiar: bok,
    kroki: wgNormy<Krok>('EC2-1-1:2008', [{ symbol: 'B', opis: 'Bok stopy kwadratowej pod słupem ściskanym osiowo. Siła jest większa o 10%, bo ciężaru stopy i gruntu nad nią jeszcze nie znamy.', punkt: Z_ZAJEC, jednostka: 'm', wynik: bok, wzor: String.raw`B = \sqrt{\frac{1{,}1 \cdot N_{Ed}}{q}}`, podstawienie: String.raw`\sqrt{\frac{1{,}1 \cdot ${tex(N, 1)}}{${tex(opor, 1)}}}` }]),
  };
}
