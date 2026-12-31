import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { miejscaDlaCyfr, pl, texKrotko } from '../zapis.ts';
import type { Klocek } from './klocki.ts';
import type { PrzekrojKlockow } from './naprezenia-klockow.ts';
import { skrecanieKlockow } from './scinanie-klockow.ts';

export interface KatSkrecenia {
  modulGPa: number;
  bezwladnoscCm4: number;
  naMetrRad: number;
  calyRad: number;
  kroki: Krok[];
}

const TEN_SAM_SRODEK_MM = 1e-6;

const STOPNI_W_RADIANIE = 180 / Math.PI;

const t = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 8));

function promienie(klocki: readonly Klocek[]): { zewnetrznyCm: number; wewnetrznyCm: number } | null {
  const [pelny, otwor, ...reszta] = klocki.toSorted((a, b) => Number(a.odjety) - Number(b.odjety));

  if (!pelny || pelny.odjety || pelny.ksztalt.rodzaj !== 'kolo' || reszta.length > 0) return null;

  if (!otwor) return { zewnetrznyCm: pelny.ksztalt.d / 20, wewnetrznyCm: 0 };

  if (!otwor.odjety || otwor.ksztalt.rodzaj !== 'kolo' || Math.hypot(otwor.x - pelny.x, otwor.y - pelny.y) > TEN_SAM_SRODEK_MM) return null;

  return { zewnetrznyCm: pelny.ksztalt.d / 20, wewnetrznyCm: otwor.ksztalt.d / 20 };
}

function zFunkcjiNaprezen(p: PrzekrojKlockow): number | null {
  const s = skrecanieKlockow(p);

  return s && s.J / 1e4;
}

export function katSkrecenia(p: PrzekrojKlockow, MsKNm: number, { E, nu }: { E: number; nu: number }, dlugoscM: number): KatSkrecenia | null {
  const kolo = promienie(p.klocki);
  const bezwladnoscCm4 = kolo ? (Math.PI / 2) * (kolo.zewnetrznyCm ** 4 - kolo.wewnetrznyCm ** 4) : zFunkcjiNaprezen(p);

  if (bezwladnoscCm4 === null) return null;

  const modulGPa = E / (2 * (1 + nu));
  const naMetrRad = MsKNm / (modulGPa * 1e6 * bezwladnoscCm4 * 1e-8);
  const calyRad = naMetrRad * dlugoscM;
  const I = kolo ? 'I_0' : 'I_s';

  return {
    modulGPa, bezwladnoscCm4, naMetrRad, calyRad,
    kroki: [
      { ...Z_MECHANIKI, symbol: 'G', nazwa: 'Moduł sprężystości przy ścinaniu', opis: 'Z modułu E i liczby Poissona ν.', wzor: 'G = \\frac{E}{2(1 + \\nu)}', podstawienie: `\\frac{${t(E)}}{2(1 + ${t(nu)})}`, wynik: modulGPa, jednostka: 'GPa' },
      ...(kolo ? [{
        ...Z_MECHANIKI, symbol: I, nazwa: 'Biegunowy moment bezwładności', opis: 'W kole i w rurze jest dwa razy większy od momentu względem średnicy.', wynik: bezwladnoscCm4, jednostka: 'cm⁴',
        wzor: `I_0 = \\frac{\\pi}{2}\\,${kolo.wewnetrznyCm > 0 ? '(R^4 - r^4)' : 'R^4'}`, podstawienie: `\\frac{\\pi}{2}\\,${kolo.wewnetrznyCm > 0 ? `(${t(kolo.zewnetrznyCm)}^4 - ${t(kolo.wewnetrznyCm)}^4)` : `\\cdot ${t(kolo.zewnetrznyCm)}^4`}`,
      }] : []),
      {
        ...Z_MECHANIKI, symbol: "\\varphi'", nazwa: 'Jednostkowy kąt skręcenia', opis: kolo ? 'O tyle obracają się względem siebie dwa przekroje odległe o metr.' : 'O tyle obracają się względem siebie dwa przekroje odległe o metr. Iₛ to moment bezwładności na skręcanie z tabeli przekroju, policzony dla tego kształtu dokładnie.',
        wzor: `\\varphi' = \\frac{M_s}{G\\,${I}}`, podstawienie: `\\frac{${t(MsKNm)}}{${t(modulGPa)} \\cdot 10^6 \\cdot ${t(bezwladnoscCm4)} \\cdot 10^{-8}}`, wynik: naMetrRad, jednostka: 'rad/m',
      },
      { ...Z_MECHANIKI, symbol: '\\varphi', nazwa: 'Całkowity kąt skręcenia', opis: `Obrót jednego końca względem drugiego, czyli ${pl(calyRad * STOPNI_W_RADIANIE, 2)}°. Moment skręcający jest na całej długości ten sam.`, wzor: "\\varphi = \\varphi'\\,l", podstawienie: `${t(naMetrRad)} \\cdot ${t(dlugoscM)}`, wynik: calyRad, jednostka: 'rad' },
    ],
  };
}
