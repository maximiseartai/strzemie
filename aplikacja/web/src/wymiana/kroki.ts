import type { Uklad } from '@strzemie/uklady';
import type { JezykRobota, LiczbyDoPorownania } from '@strzemie/wymiana';
import { odmiana } from '../dane/opisy.ts';
import { zJednostka } from '../format.ts';
import type { DoRobota } from './zapis.ts';

export type Dokad = 'robot' | 'saf';

export interface LiczbaDoPorownania {
  nazwa: string;
  gdzie: string;
  wartosc: string;
}

const KIERUNEK = { UX: 'poziomo (UX)', UY: 'w głąb (UY)', UZ: 'w pionie (UZ)' } as const;

interface Nazwy {
  pret: (id: string) => string;
  wezel: (id: string) => string;
}

const NAZWA_SILY = { M: 'Największy moment', N: 'Największa siła podłużna' } as const;

const nazwyPrzezNumer = ({ prety, wezly }: Pick<DoRobota, 'prety' | 'wezly'>): Nazwy => ({
  pret: (id) => `pręt ${prety.get(id) ?? id}, u nas ${id}`, wezel: (id) => `węzeł ${wezly.get(id) ?? id}, u nas ${id}`,
});

const nazwyWprost: Nazwy = { pret: (id) => `pręt ${id}`, wezel: (id) => `węzeł ${id}` };

export function trzyLiczby({ sumaReakcjiKN, sila, ruch }: LiczbyDoPorownania, numery: Pick<DoRobota, 'prety' | 'wezly'> | null): LiczbaDoPorownania[] {
  const { pret, wezel } = numery ? nazwyPrzezNumer(numery) : nazwyWprost;

  return [
    { nazwa: 'Suma reakcji pionowych', gdzie: 'wszystkie podpory razem', wartosc: zJednostka(sumaReakcjiKN, 'sila') },
    {
      nazwa: NAZWA_SILY[sila.wielkosc], wartosc: zJednostka(Math.abs(sila.wartosc), sila.wielkosc === 'M' ? 'moment' : 'sila'),
      gdzie: sila.wielkosc === 'M' ? `${pret(sila.pret)}, ${zJednostka(sila.xM, 'polozenie')} od początku` : pret(sila.pret),
    },
    { nazwa: 'Największe przesunięcie', gdzie: `${wezel(ruch.wezel)}, ${KIERUNEK[ruch.os]}`, wartosc: zJednostka(Math.abs(ruch.mm), 'ugiecie') },
  ];
}

interface SlowaRobota {
  plik: string;
  otworz: string;
  analiza: string;
  obliczenia: string;
  widok: string;
  tabele: string;
  reakcje: string;
  sily: string;
  przemieszczenia: string;
  edycjaTekstowa: string;
  obciazenia: string;
}

export const MENU_ROBOTA: Readonly<Record<JezykRobota, SlowaRobota>> = {
  pl: {
    plik: 'Plik', otworz: 'Otwórz', analiza: 'Analiza', obliczenia: 'Obliczenia', widok: 'Widok', tabele: 'Tabele', reakcje: 'Reakcje', sily: 'Siły', przemieszczenia: 'Przemieszczenia',
    edycjaTekstowa: 'Edycja tekstowa', obciazenia: 'Obciążenia',
  },
  en: {
    plik: 'File', otworz: 'Open', analiza: 'Analysis', obliczenia: 'Calculations', widok: 'View', tabele: 'Tables', reakcje: 'Reactions', sily: 'Forces', przemieszczenia: 'Displacements',
    edycjaTekstowa: 'Text Edition', obciazenia: 'Loads',
  },
};

export function krokiRobota(u: Uklad, jezyk: JezykRobota, { razem }: Pick<DoRobota, 'razem'>): string[] {
  const m = MENU_ROBOTA[jezyk];
  const [wezlow, pretow] = [u.wezly.length, u.prety.length];

  return [
    `Wybierz „${m.plik}”, „${m.otworz}”, a na liście rodzajów plików „.str”. Wskaż zapisany plik.`,
    `Sprawdź, czy jest ${wezlow} ${odmiana(wezlow, 'węzeł', 'węzły', 'węzłów')} i ${pretow} ${odmiana(pretow, 'pręt', 'pręty', 'prętów')} i czy rysunek jest taki sam.`,
    `Policz: „${m.analiza}”, „${m.obliczenia}”.`,
    `Otwórz „${m.widok}”, „${m.tabele}”: ${m.reakcje}, ${m.sily} i ${m.przemieszczenia}. Wybierz kombinację numer ${razem}.`,
    'Porównaj trzy liczby z tabeli niżej. Znaku nie porównuj, bo każdy program ma swój.',
  ];
}

export const KROKI_SAF: readonly string[] = [
  'Zapisz plik i otwórz w drugim programie import SAF.',
  'Sprawdź, czy rysunek jest taki sam, a w podporach, czy trzymają to samo.',
  'Policz konstrukcję.',
  'Otwórz reakcje, siły w prętach i przemieszczenia dla kombinacji RAZEM.',
  'Porównaj trzy liczby z tabeli niżej. Znaku nie porównuj, bo każdy program ma swój.',
];

export const GDY_SIE_ROZNI = 'Inne reakcje to brakujące obciążenie. Te same reakcje, a inny moment, to inny przekrój, podpora albo przegub. Samo przesunięcie zależy od modułu E, który tamten program ma w swojej bazie.';
