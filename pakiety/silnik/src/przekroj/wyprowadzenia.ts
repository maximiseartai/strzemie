import { ostatni, type Niepusta } from '../krotki.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { miejscaDlaCyfr, texKrotko } from '../zapis.ts';
import type { KsztaltKlocka, Zlozony } from './klocki.ts';
import type { PretSciskany, Wyboczenie } from './wyboczenie-klockow.ts';

const t = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 4));

const KN_CM2_W_GPA = 100;

const MPA_W_KN_CM2 = 10;

export function wyprowadzenieEulera({ A }: Pick<Zlozony, 'A'>, { E }: Pick<PretSciskany, 'E'>, w: Wyboczenie): Krok[] {
  const { I, i, lw, lambda } = w.plaszczyzny[w.decyduje];
  const [sprezystosc, pole, bezwladnosc, promien, dlugosc] = [E * KN_CM2_W_GPA, A / 100, I / 1e4, i / 10, lw * 100];
  const silaKN = (Math.PI ** 2 * sprezystosc * bezwladnosc) / dlugosc ** 2;
  const sigma = { ...Z_MECHANIKI, symbol: '\\sigma_{kr}', jednostka: 'MPa' };
  const pozaZakresem = w.wzor === 'tetmajer' ? ' Ten pręt ma smukłość mniejszą od granicznej, więc dla niego obowiązuje już prosta, a nie ta krzywa.' : '';

  return [
    {
      ...Z_MECHANIKI, symbol: 'F_{kr}', nazwa: 'Siła krytyczna Eulera', opis: 'Od niej się zaczyna. Długość wyboczeniowa to μ razy L.', jednostka: 'kN', wynik: silaKN,
      wzor: 'F_{kr} = \\frac{\\pi^2 E I}{l_w^2}', podstawienie: `\\frac{\\pi^2 \\cdot ${t(sprezystosc)} \\cdot ${t(bezwladnosc)}}{${t(dlugosc)}^2}`,
    },
    {
      ...sigma, nazwa: 'Dzielimy przez pole', opis: 'Naprężenie to siła na jednostkę pola.', wynik: (MPA_W_KN_CM2 * silaKN) / pole,
      wzor: '\\sigma_{kr} = \\frac{F_{kr}}{A} = \\frac{\\pi^2 E}{l_w^2} \\cdot \\frac{I}{A}', podstawienie: `10 \\cdot \\frac{${t(silaKN)}}{${t(pole)}}`,
    },
    {
      ...sigma, nazwa: 'Promień bezwładności zamiast I', opis: 'Promień i jest tak dobrany, że I = A·i², więc I/A to po prostu i².', wynik: (MPA_W_KN_CM2 * Math.PI ** 2 * sprezystosc * promien ** 2) / dlugosc ** 2,
      wzor: '\\frac{I}{A} = i^2 \\;\\Rightarrow\\; \\sigma_{kr} = \\frac{\\pi^2 E\\,i^2}{l_w^2}', podstawienie: `10 \\cdot \\frac{\\pi^2 \\cdot ${t(sprezystosc)} \\cdot ${t(promien)}^2}{${t(dlugosc)}^2}`,
    },
    {
      ...sigma, nazwa: 'Smukłość zamiast długości', opis: `Zostają tylko materiał i smukłość. Smukłość stoi w mianowniku w kwadracie, więc wykres to hiperbola Eulera: dwa razy smuklejszy pręt wytrzymuje cztery razy mniejsze naprężenie.${pozaZakresem}`,
      wzor: '\\lambda = \\frac{l_w}{i} \\;\\Rightarrow\\; \\sigma_{kr} = \\frac{\\pi^2 E}{\\lambda^2}', podstawienie: `\\frac{\\pi^2 \\cdot ${t(E * 1e3)}}{${t(lambda)}^2}`, wynik: (Math.PI ** 2 * E * 1e3) / lambda ** 2,
    },
  ];
}

interface Calka {
  poleCm2: number;
  poleWzor: string;
  wiersze: Niepusta<{ nazwa: string; opis: string; wzor: string; podstawienie: string; wynikCm3: number }>;
}

function wycinekKola(R: number, polowek: 1 | 2): Calka {
  const kat = polowek === 2 ? '\\pi' : '\\frac{\\pi}{2}';
  const nawias = polowek === 2 ? '(1 + 1)' : '(0 + 1)';
  const S = (polowek * R ** 3) / 3;

  return {
    poleCm2: (polowek * Math.PI * R ** 2) / 4, poleWzor: polowek === 2 ? '\\frac{\\pi R^2}{2}' : '\\frac{\\pi R^2}{4}',
    wiersze: [
      {
        nazwa: 'Definicja', opis: 'Każdy kawałek pola razy jego odległość od osi. Kawałek koła ma boki dr i r·dα, a leży r·sin α nad osią.', wynikCm3: S,
        wzor: `S_y = \\int_A z\\,dA = \\int_0^R\\!\\int_0^{${kat}} r\\sin\\alpha \\cdot r\\,d\\alpha\\,dr`, podstawienie: `\\int_0^{${t(R)}} r^2\\,dr \\cdot \\int_0^{${kat}} \\sin\\alpha\\,d\\alpha`,
      },
      { nazwa: 'Dwie całki osobno', opis: 'Promień i kąt nie zależą od siebie. Całka z sinusa to minus cosinus.', wzor: `S_y = \\frac{R^3}{3} \\cdot \\left[-\\cos\\alpha\\right]_0^{${kat}}`, podstawienie: `\\frac{${t(R)}^3}{3} \\cdot ${nawias}`, wynikCm3: (R ** 3 / 3) * polowek },
      { nazwa: 'Wynik', opis: polowek === 2 ? 'Półkole ma dwa razy więcej niż jego ćwiartka.' : 'Ćwiartka ma połowę tego, co półkole.', wzor: polowek === 2 ? 'S_y = \\frac{2}{3}R^3' : 'S_y = \\frac{1}{3}R^3', podstawienie: `\\frac{${polowek}}{3} \\cdot ${t(R)}^3`, wynikCm3: S },
    ],
  };
}

function zPaskow(b: number, h: number, trojkat: boolean): Calka {
  const szerokosc = trojkat ? 'b\\left(1 - \\frac{z}{h}\\right)' : 'b';

  return {
    poleCm2: trojkat ? (b * h) / 2 : b * h, poleWzor: trojkat ? '\\frac{b h}{2}' : 'b h',
    wiersze: [
      {
        nazwa: 'Definicja', opis: trojkat ? 'Poziomy pasek na wysokości z ma grubość dz, a jego szerokość maleje od b przy podstawie do zera w wierzchołku.' : 'Poziomy pasek na wysokości z ma szerokość b i grubość dz.', wynikCm3: (b * h ** 2) / (trojkat ? 6 : 2),
        wzor: `S_y = \\int_A z\\,dA = \\int_0^h z \\cdot ${szerokosc}\\,dz`, podstawienie: `\\int_0^{${t(h)}} z \\cdot ${trojkat ? `${t(b)}\\left(1 - \\frac{z}{${t(h)}}\\right)` : t(b)}\\,dz`,
      },
      {
        nazwa: 'Wynik', opis: trojkat ? 'Od h²/2 odejmuje się h²/3, więc zostaje h²/6.' : 'Całka z z to z²/2.', wynikCm3: trojkat ? b * (h ** 2 / 2 - h ** 2 / 3) : (b * h ** 2) / 2,
        wzor: trojkat ? 'S_y = b\\left(\\frac{h^2}{2} - \\frac{h^2}{3}\\right) = \\frac{b h^2}{6}' : 'S_y = \\frac{b h^2}{2}', podstawienie: `\\frac{${t(b)} \\cdot ${t(h)}^2}{${trojkat ? 6 : 2}}`,
      },
    ],
  };
}

function calka(k: KsztaltKlocka): Calka | null {
  switch (k.rodzaj) {
    case 'polkole': return wycinekKola(k.r / 10, 2);
    case 'cwiercKole': return wycinekKola(k.r / 10, 1);
    case 'prostokat': return zPaskow(k.b / 10, k.h / 10, false);
    case 'trojkat': return zPaskow(k.b / 10, k.h / 10, true);
    case 'kolo': case 'wielokat': case 'profil': return null;
    default: return k satisfies never;
  }
}

export function wyprowadzenieMomentuStatycznego(ksztalt: KsztaltKlocka): Krok[] | null {
  const c = calka(ksztalt);

  if (!c) return null;

  const S = ostatni(c.wiersze).wynikCm3;

  return [
    ...c.wiersze.map(({ wynikCm3, ...wiersz }): Krok => ({ ...Z_MECHANIKI, ...wiersz, symbol: 'S_y', jednostka: 'cm³', wynik: wynikCm3 })),
    { ...Z_MECHANIKI, symbol: 'z_c', nazwa: 'Środek ciężkości', opis: 'Moment statyczny podzielony przez pole mówi, jak wysoko nad osią leży środek ciężkości figury.', wzor: `z_c = \\frac{S_y}{A},\\quad A = ${c.poleWzor}`, podstawienie: `\\frac{${t(S)}}{${t(c.poleCm2)}}`, wynik: S / c.poleCm2, jednostka: 'cm' },
  ];
}
