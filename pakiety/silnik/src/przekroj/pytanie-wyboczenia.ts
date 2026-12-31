import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { miejscaDlaCyfr, texKrotko } from '../zapis.ts';
import { naprezenieKrytyczne, smukloscGraniczna, type PlaszczyznaWyboczenia, type PretSciskany, type Wyboczenie } from './wyboczenie-klockow.ts';

export type PlaszczyznaPytania = 'slabsza' | 0 | 1;

export interface WarunekWyboczenia {
  co: 'silaKN' | 'naprezenieMPa' | 'granica';
  cel: number;
  plaszczyzna: PlaszczyznaPytania;
}

export interface PretPytania {
  polePrzekrojuMm2: number;
  dane: PretSciskany;
  wyboczenie: Wyboczenie;
}

export interface ZnalezioneWyboczenie {
  wartosc: number;
  wiekszeSpelnia: boolean;
  pret: PretPytania;
}

const MNOZNIK_KROKU = 1.05;

const NAJDALEJ_KROKOW = 95;

const POLOWIENIA = 60;

export const plaszczyznaPytania = ({ wyboczenie }: PretPytania, { plaszczyzna }: Pick<WarunekWyboczenia, 'plaszczyzna'>): PlaszczyznaWyboczenia => wyboczenie.plaszczyzny[plaszczyzna === 'slabsza' ? wyboczenie.decyduje : plaszczyzna];

export function mierzonaWielkosc(pret: PretPytania, warunek: Pick<WarunekWyboczenia, 'co' | 'plaszczyzna'>): number {
  const { lambda } = plaszczyznaPytania(pret, warunek);

  if (warunek.co === 'granica') return lambda;

  const naprezenie = naprezenieKrytyczne(lambda, pret.dane);

  return warunek.co === 'naprezenieMPa' ? naprezenie : (naprezenie * pret.polePrzekrojuMm2) / 1000;
}

const zapas = (pret: PretPytania, warunek: WarunekWyboczenia): number => mierzonaWielkosc(pret, warunek) - (warunek.co === 'granica' ? smukloscGraniczna(pret.dane.E, pret.dane.RH) : warunek.cel);

export function odwrocWyboczenie(pretPrzy: (v: number) => PretPytania | null, warunek: WarunekWyboczenia, teraz: number): ZnalezioneWyboczenie | null {
  const zapasPrzy = (v: number): number | null => {
    const pret = pretPrzy(v);

    return pret && zapas(pret, warunek);
  };

  const przedzial = (od: number, dokad: number): { mniejsza: number; wieksza: number } | null => {
    const [mniejsza, wieksza] = [Math.min(od, dokad), Math.max(od, dokad)];
    const [a, b] = [zapasPrzy(mniejsza), zapasPrzy(wieksza)];

    return a !== null && b !== null && a * b <= 0 ? { mniejsza, wieksza } : null;
  };

  for (let i = 0; i < NAJDALEJ_KROKOW; i++) {
    const znaleziony = przedzial(teraz * MNOZNIK_KROKU ** i, teraz * MNOZNIK_KROKU ** (i + 1)) ?? przedzial(teraz / MNOZNIK_KROKU ** i, teraz / MNOZNIK_KROKU ** (i + 1));

    if (!znaleziony) continue;

    let { mniejsza, wieksza } = znaleziony;
    const wiekszeSpelnia = zapasPrzy(wieksza)! >= zapasPrzy(mniejsza)!;

    for (let k = 0; k < POLOWIENIA; k++) {
      const srodek = (mniejsza + wieksza) / 2;

      if (zapasPrzy(srodek)! >= 0 === wiekszeSpelnia) wieksza = srodek;
      else mniejsza = srodek;
    }

    const wartosc = (mniejsza + wieksza) / 2;

    return { wartosc, wiekszeSpelnia, pret: pretPrzy(wartosc)! };
  }

  return null;
}

const cyfry = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 4));

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, ...Z_MECHANIKI });

function krokSmuklosci(warunek: WarunekWyboczenia, { E, RH, Re }: PretSciskany, naprezenieMPa: number): Krok {
  const graniczna = smukloscGraniczna(E, RH);

  if (warunek.co === 'granica') return krok(String.raw`\lambda_{gr}`, 'Smukłość graniczna', 'Pręt ma być na granicy zakresu sprężystego, więc jego smukłość ma być dokładnie taka.', graniczna, '', String.raw`\lambda_{gr} = \pi\sqrt{\frac{E}{R_H}}`, String.raw`\pi\sqrt{\frac{${cyfry(E * 1000)}}{${cyfry(RH)}}}`);

  if (naprezenieMPa <= RH) return krok(String.raw`\lambda`, 'Potrzebna smukłość', 'Wzór Eulera rozwiązany względem smukłości.', Math.PI * Math.sqrt((E * 1000) / naprezenieMPa), '', String.raw`\lambda = \pi\sqrt{\frac{E}{\sigma_{kr}}}`, String.raw`\pi\sqrt{\frac{${cyfry(E * 1000)}}{${cyfry(naprezenieMPa)}}}`);

  return krok(String.raw`\lambda`, 'Potrzebna smukłość', 'Naprężenie jest większe niż granica proporcjonalności, więc zamiast Eulera obowiązuje prosta Tetmajera-Jasińskiego.', (graniczna * (Re - naprezenieMPa)) / (Re - RH), '', String.raw`\lambda = \lambda_{gr}\,\frac{R_e - \sigma_{kr}}{R_e - R_H}`, String.raw`${cyfry(graniczna)} \cdot \frac{${cyfry(Re)} - ${cyfry(naprezenieMPa)}}{${cyfry(Re)} - ${cyfry(RH)}}`);
}

export function krokiPytania(warunek: WarunekWyboczenia, { pret }: ZnalezioneWyboczenie, szukanaDlugosc: boolean): Krok[] {
  const { polePrzekrojuMm2: pole, dane } = pret;
  const { os, mi, I, i, lw } = plaszczyznaPytania(pret, warunek);
  const naprezenieMPa = warunek.co === 'naprezenieMPa' ? warunek.cel : (warunek.cel * 1000) / pole;
  const [Icm, icm, poleCm] = [I / 1e4, i / 10, pole / 100];

  if (warunek.co === 'silaKN' && naprezenieMPa <= dane.RH) {
    if (szukanaDlugosc) return [krok('L', 'Długość', 'Wzór Eulera rozwiązany względem długości.', dane.L, 'm', String.raw`L = \frac{\pi}{\mu_${os}}\sqrt{\frac{E\,I_${os}}{F_{kr}}}`, String.raw`\frac{\pi}{${cyfry(mi)}}\sqrt{\frac{${cyfry(dane.E * 100)} \cdot ${cyfry(Icm)}}{${cyfry(warunek.cel)}}} \cdot 10^{-2}`)];

    return [krok(`I_${os}`, 'Potrzebny moment bezwładności', 'Wzór Eulera rozwiązany względem I. Szukany wymiar to ten, przy którym przekrój ma dokładnie tyle.', (warunek.cel * lw ** 2 * 100) / (Math.PI ** 2 * dane.E), 'cm⁴', String.raw`I_${os} = \frac{F_{kr}\,(\mu_${os} L)^2}{\pi^2 E}`, String.raw`\frac{${cyfry(warunek.cel)} \cdot ${cyfry(100 * lw)}^2}{\pi^2 \cdot ${cyfry(dane.E * 100)}}`)];
  }

  const smuklosc = krokSmuklosci(warunek, dane, naprezenieMPa);
  const zSily = warunek.co === 'silaKN' ? [krok(String.raw`\sigma_{kr}`, 'Naprężenie przy tej sile', 'Zależy też od pola, więc przy szukanym wymiarze program sprawdza kolejne wartości.', naprezenieMPa, 'MPa', String.raw`\sigma_{kr} = \frac{F_{kr}}{A}`, String.raw`\frac{${cyfry(warunek.cel)}}{${cyfry(poleCm)}} \cdot 10`)] : [];

  const ostatni = szukanaDlugosc
    ? krok('L', 'Długość', 'Smukłość to długość wyboczeniowa podzielona przez promień bezwładności.', dane.L, 'm', String.raw`L = \frac{${smuklosc.symbol}\,i_${os}}{\mu_${os}}`, String.raw`\frac{${cyfry(smuklosc.wynik)} \cdot ${cyfry(icm)}}{${cyfry(mi)}} \cdot 10^{-2}`)
    : krok(`i_${os}`, 'Potrzebny promień bezwładności', 'Szukany wymiar to ten, przy którym przekrój ma dokładnie taki promień.', icm, 'cm', String.raw`i_${os} = \sqrt{\frac{I_${os}}{A}} = \frac{\mu_${os} L}{${smuklosc.symbol}}`, String.raw`\frac{${cyfry(mi)} \cdot ${cyfry(100 * dane.L)}}{${cyfry(smuklosc.wynik)}}`);

  return [...zSily, smuklosc, ostatni];
}
