/**
 * Wymiary wstępne belki z momentu i założonego stopnia zbrojenia, zanim znane są pręty. Liczy się je od tyłu: stopień zbrojenia mówi, jak wysoka
 * będzie strefa ściskana, a z niej i z momentu wychodzi wysokość użyteczna.
 */
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Model } from '../model.ts';
import { najwiekszeStrzemie } from '../przekroj/prety.ts';
import type { Analiza, Krok } from '../wyniki.ts';
import { srednicaStrony } from './konstrukcja.ts';
import { fcd, fyd, pl, tex, texKrotko as t } from './wspolne.ts';
import { bezWymiarowania } from './wymiarowanie.ts';

/** Szerokości, które się deskuje, mm. */
export const SZEROKOSCI_BELEK = [150, 180, 200, 250, 300, 350, 400, 450, 500, 600] as const;
/** Stopień zbrojenia, przy którym belka wychodzi zwykle najtaniej. */
export const RO_EKONOMICZNE = { od: 0.008, do: 0.015 } as const;
/** Szerokość do wysokości, od której belka nie jest ani chwiejna, ani niepotrzebnie ciężka. */
export const PROPORCJA = { od: 1 / 3, do: 1 / 2 } as const;

export interface WymiaryWstepne {
  /** mm. */
  b: number;
  h: number;
  d: number;
  /** b/h i czy mieści się w zwykłych granicach. */
  proporcja: number;
  proporcjonalna: boolean;
  /** Tyle stali beton nie zrównoważy, zanim się zmiażdży. */
  zaDuzoStali: boolean;
  kroki: KrokZeZrodlem[];
}

/** Dlaczego wymiarów nie da się tak dobrać. null = da się. */
export function bezWymiarowWstepnych(model: Model): string | null {
  if (model.projekt.przekroj.ksztalt !== 'prostokat') return 'Te wzory są dla prostokąta, a ta belka ma inny kształt. W teowniku ściskana jest szeroka półka, więc wysokość dobiera się na rysy i ugięcie.';
  return bezWymiarowania(model);
}

/** Największy moment, na który dobiera się wymiary, kNm. */
export const momentDoWymiarow = ({ sgn }: Pick<Analiza, 'sgn'>): number => Math.max(...sgn.Mmax, ...sgn.Mmin.map((v) => -v));

/** Do 80 cm wysokość stopniuje się co 5 cm, wyżej co 10. */
function doDeskowania(h: number): number {
  const krok = h > 800 ? 100 : 50;
  return Math.ceil(h / krok - 1e-9) * krok;
}

/** @param ro założony stopień zbrojenia, ułamek */
export function wymiaryWstepne(model: Model, MEd: number, b: number, ro: number): WymiaryWstepne {
  const { beton, stal, projekt: { zbrojenie } } = model;
  const kroki: Krok[] = [];
  const dodaj = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = '3.1.7(3)') =>
    kroki.push({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });
  const fc = beton.eta * fcd(model, kroki);
  const fy = fyd(model, kroki);
  kroki[0]!.nazwa = 'Wytrzymałość obliczeniowa betonu';
  kroki[1]!.nazwa = 'Granica plastyczności stali';
  const [eta, etaL] = beton.eta === 1 ? ['', ''] : [String.raw`\eta \cdot `, String.raw`${tex(beton.eta, 2)} \cdot `];
  const Fcd = `${etaL}${tex(fc / beton.eta, 2)}`;

  const xi = (ro * fy) / fc;
  const xiLim = (beton.lambda * beton.epsCu3) / (beton.epsCu3 + fy / stal.Es);
  const mu = xi * (1 - xi / 2);
  const d = Math.sqrt((MEd * 1e6) / (mu * fc * b));
  const [fi, fiS] = [srednicaStrony(model, 'dol'), najwiekszeStrzemie(model.projekt)];
  const a1 = zbrojenie.otulina + fiS + fi / 2;
  const h = doDeskowania(d + a1);
  const proporcja = b / h;
  const proporcjonalna = proporcja >= PROPORCJA.od - 1e-9 && proporcja <= PROPORCJA.do + 1e-9;

  dodaj(String.raw`\xi_{eff}`, 'Ksi, względna wysokość strefy ściskanej', `Tyle betonu równoważy założone zbrojenie. Granica to ${pl(xiLim, 3)}.`, xi, '',
    String.raw`\xi_{eff} = \rho \cdot \frac{f_{yd}}{${eta}f_{cd}}`, String.raw`${t(ro, 4)} \cdot \frac{${tex(fy)}}{${Fcd}}`);
  dodaj(String.raw`\mu_{eff}`, 'Mi, względny moment', 'Jaką część tego, co mógłby unieść beton, wykorzysta belka z takim zbrojeniem.', mu, '',
    String.raw`\mu_{eff} = \xi_{eff} \cdot (1 - \frac{\xi_{eff}}{2})`, String.raw`${tex(xi, 4)} \cdot (1 - \frac{${tex(xi, 4)}}{2})`);
  dodaj('d', 'Potrzebna wysokość użyteczna', 'Od ściskanej krawędzi do środka prętów rozciąganych.', d, 'mm',
    String.raw`d = \sqrt{\frac{M_{Ed}}{\mu_{eff} \cdot ${eta}f_{cd} \cdot b}}`, String.raw`\sqrt{\frac{${tex(MEd)} \cdot 10^6}{${tex(mu, 4)} \cdot ${Fcd} \cdot ${t(b)}}}`);
  dodaj('a_1', 'Odległość prętów od krawędzi', 'Otulina, strzemię i połowa pręta. Zakładamy jeden rząd.', a1, 'mm',
    String.raw`a_1 = c_{nom} + \phi_s + \frac{\phi}{2}`, String.raw`${t(zbrojenie.otulina)} + ${t(fiS)} + \frac{${t(fi)}}{2}`, '4.4.1');
  dodaj('h', 'Wysokość belki', 'Zaokrąglona w górę: do 80 cm co 5 cm, wyżej co 10 cm.', h, 'mm', String.raw`h \ge d + a_1`, String.raw`${tex(d)} + ${t(a1)} = ${tex(d + a1)}`);
  dodaj('b / h', proporcjonalna ? 'Proporcja jest dobra' : proporcja > PROPORCJA.do ? 'Belka jest za szeroka' : 'Belka jest za wąska',
    proporcjonalna ? 'Zwykle od jednej trzeciej do połowy.' : `Zwykle od jednej trzeciej do połowy. Weź ${proporcja > PROPORCJA.do ? 'mniejszą' : 'większą'} szerokość i policz jeszcze raz.`, proporcja, '',
    String.raw`\frac{1}{3} \le \frac{b}{h} \le \frac{1}{2}`, String.raw`\frac{${t(b)}}{${t(h)}}`, '');
  return { b, h, d, proporcja, proporcjonalna, zaDuzoStali: xi > xiLim, kroki: wgNormy('EC2-1-1:2008', kroki) };
}

/** Wymiary dla każdej szerokości z listy, przy której proporcja jest dobra albo bliska dobrej, i propozycja: ta najbliżej środka zakresu. */
export function propozycjeWymiarow(model: Model, MEd: number, ro: number): { wiersze: WymiaryWstepne[]; najlepsza: WymiaryWstepne } {
  const wszystkie = SZEROKOSCI_BELEK.map((b) => wymiaryWstepne(model, MEd, b, ro));
  const srodek = (PROPORCJA.od + PROPORCJA.do) / 2;
  const daleko = (w: WymiaryWstepne) => Math.abs(w.proporcja - srodek);
  const najlepsza = wszystkie.reduce((a, w) => (daleko(w) < daleko(a) ? w : a));
  const i = wszystkie.indexOf(najlepsza);
  const zwykle = wszystkie.filter((w) => w.proporcjonalna);
  const [od, dokad] = [wszystkie.indexOf(zwykle[0] ?? najlepsza), wszystkie.indexOf(zwykle.at(-1) ?? najlepsza)];
  return { wiersze: wszystkie.slice(Math.max(0, Math.min(od, i) - 1), Math.max(dokad, i) + 2), najlepsza };
}
