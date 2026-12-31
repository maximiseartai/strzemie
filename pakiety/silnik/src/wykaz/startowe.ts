import type { Beton, Stal } from '../materialy.ts';
import { dlugoscZakotwienia, type MaterialyZakotwienia } from '../sgn/zakotwienie.ts';
import { pl, tex } from '../sgn/wspolne.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Krok } from '../wyniki.ts';
import { najkrotszeRamie, potracenie90, ramieKotwiace, wGore10 } from './ksztalt.ts';

export interface WarunkiStartowe {
  readonly betonStopy: Beton;
  readonly betonSlupa: Beton;
  readonly stal: Stal;
  readonly parametry: MaterialyZakotwienia['projekt']['parametry'];
  readonly srednica: number;
  readonly naProsto: number;
}

export interface ZakotwienieStartowe {
  readonly srednica: number;
  readonly lbd: number;
  readonly naProsto: number;
  readonly ramie: number;
  readonly zaklad: number;
  readonly sciskanie: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

const OPISY = new Map([
  ['f_{bd}', 'Przyczepność pręta do betonu. Pręt stoi pionowo, więc warunki są dobre.'],
  ['l_{bd}', 'Tyle pręta musi siedzieć w stopie, żeby oddał betonowi całą siłę.'],
  ['l_0', 'Zakład pręta startowego z prętem słupa, liczony w betonie słupa. Wszystkie pręty łączą się w jednym miejscu.'],
]);

const NAZWY = new Map([
  ['f_{yd}', 'Granica plastyczności prętów'],
  ['f_{bd}', 'Przyczepność'],
  ['l_{b,rqd}', 'Podstawowa długość zakotwienia'],
  [String.raw`\alpha_2`, 'Wpływ otuliny'],
  ['l_{bd}', 'Zakotwienie w stopie'],
  ['l_0', 'Zakład ze słupem'],
]);

const oPreciePionowym = (kroki: readonly Krok[]): Krok[] => kroki.map((k) => ({ ...k, nazwa: k.nazwa ?? NAZWY.get(k.symbol) ?? k.symbol, opis: OPISY.get(k.symbol) ?? k.opis }));

export function zakotwienieStartowe(warunki: WarunkiStartowe): ZakotwienieStartowe {
  const { betonStopy, betonSlupa, stal, parametry, srednica, naProsto } = warunki;

  const { lbrqd, lbd, fbd } = dlugoscZakotwienia({ beton: betonStopy, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra' });

  const { l0 } = dlugoscZakotwienia({ beton: betonSlupa, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra' });

  const [ramie, sciskanie] = [ramieKotwiace(srednica, lbd, naProsto), ((lbrqd * 4 * fbd) / srednica) * Math.min(1, naProsto / lbrqd)];

  return {
    srednica, lbd, naProsto, ramie, zaklad: wGore10(l0), sciskanie,
    get kroki() {
      return krokiStartowe(warunki, { ramie, sciskanie });
    },
  };
}

function krokiStartowe({ betonStopy, betonSlupa, stal, parametry, srednica, naProsto }: WarunkiStartowe, { ramie, sciskanie }: Pick<ZakotwienieStartowe, 'ramie' | 'sciskanie'>): KrokZeZrodlem[] {
  const [wStopie, wSlupie]: [Krok[], Krok[]] = [[], []];

  const { lbrqd, lbd, fbd } = dlugoscZakotwienia({ beton: betonStopy, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra' }, wStopie);

  dlugoscZakotwienia({ beton: betonSlupa, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra' }, wSlupie);

  const zagiecie: Krok = {
    symbol: 'l_z', nazwa: 'Zagięcie na siatce', opis: `Zagięcie pręta na siatce: co najmniej łuk i 5 średnic, a gdy odcinek prosty jest za krótki, jeszcze to, czego brakuje do zakotwienia. Na budowie ${pl(ramie)} mm.`, punkt: '8.3(3), 8.4.4(1)', jednostka: 'mm', wynik: Math.max(najkrotszeRamie(srednica), lbd - naProsto + potracenie90(srednica)),
    wzor: String.raw`l_z = \max(l_{z,min}; l_{bd} - l_{prosty} + \Delta)`, podstawienie: String.raw`\max(${tex(najkrotszeRamie(srednica))}; ${tex(lbd)} - ${tex(naProsto)} + ${tex(potracenie90(srednica))})`,
  };

  const przySciskaniu: Krok = {
    symbol: String.raw`\sigma_{sc}`, nazwa: 'Ile ściskania odda pręt', opis: 'Naprężenie ściskające, które pręt odda stopie. Przy ściskaniu zagięcie nie pomaga, więc liczy się tylko odcinek prosty.', punkt: '8.4.1(3), 8.4.3(2)', jednostka: 'MPa', wynik: sciskanie,
    wzor: String.raw`\sigma_{sc} = f_{yd} \cdot \min(1; \frac{l_{prosty}}{l_{b,rqd}})`, podstawienie: String.raw`${tex((lbrqd * 4 * fbd) / srednica, 1)} \cdot \min(1; \frac{${tex(naProsto)}}{${tex(lbrqd)}})`,
  };

  return wgNormy('EC2-1-1:2008', [...oPreciePionowym(wStopie.filter((k) => k.symbol !== 'l_0')), zagiecie, przySciskaniu, ...oPreciePionowym(betonSlupa.fck === betonStopy.fck ? wSlupie.filter((k) => k.symbol === 'l_0') : wSlupie)]);
}
