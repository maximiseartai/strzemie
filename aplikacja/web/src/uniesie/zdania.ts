/** Odpowiedź słowami. Liczby zaokrąglamy zawsze w dół, żeby zaokrąglenie nie dodało belce nośności. */
import type { Niewiadoma, OdpowiedzObciazenia, Projekt, Sprawdzenie, Uniesie } from '@strzemie/silnik';
import { odmiana } from '../dane/opisy.ts';
import { wykorzystanie, zapis } from '../format.ts';
import { gdzie } from '../powloka/dzialania.ts';
import { klucze } from '@strzemie/silnik/krotki';

type Przyczyna = Uniesie['decyduje'];
type Ilosc = Pick<Uniesie, 'wartosc' | 'jednostka'>;

/** Przyjęta masa człowieka, kg. */
export const MASA_OSOBY = 80;
/** Przyspieszenie ziemskie, m/s². */
const G = 9.81;
/** Tylu ludzi stoi na metrze w ciasnym tłumie. */
const TLUM = 6;

/** Tyle miejsc, ile ma ta wielkość na bryle i w danych belki. Metr kwadratowy to mniejsza liczba, więc ma o jedno więcej. */
const MIEJSCA: Record<Ilosc['jednostka'], number> = { 'kN/m': 1, 'kN/m²': 2, kN: 1 };

/** To, co widać i co trafia do projektu. */
export const wDol = ({ wartosc, jednostka }: Ilosc): number => {
  const m = 10 ** MIEJSCA[jednostka];
  return Math.floor(wartosc * m + 1e-9) / m;
};
export const zapisIlosci = (i: Ilosc): string => `${zapis(wDol(i), MIEJSCA[i.jednostka])}\u202f${i.jednostka}`;

/** Kilogramy, a przy ludziach na stropie także ich liczba. */
export function masa(i: Ilosc, ludzie: boolean): string {
  const { jednostka } = i;
  const kilogramy = (wDol(i) * 1000) / G;
  const kg = `${zapis(Math.floor(kilogramy), 0)}\u202fkg`;
  if (jednostka === 'kN') return kg;
  if (jednostka === 'kN/m') return `${kg} na metr belki`;
  if (!ludzie) return `${kg}/m²`;
  const osoby = Math.floor(kilogramy / MASA_OSOBY);
  return `${kg}/m², ${osoby > TLUM ? 'więcej niż ciasny tłum' : osoby === 0 ? 'mniej niż jedna osoba na metrze' : `${osoby} ${odmiana(osoby, 'osoba', 'osoby', 'osób')} na metrze`}`;
}

const zMalej = (t: string): string => t.charAt(0).toLocaleLowerCase('pl') + t.slice(1);

/** Nazwy sprawdzeń, które w zdaniu brzmią inaczej niż na liście. */
const W_ZDANIU: readonly [RegExp, string][] = [
  [/^sgu-ugiecie/, 'ugięcie'],
  [/^sgu-przyrost/, 'ugięcie po wykonaniu ścianek'],
  [/^docisk$/, 'docisk'],
  [/^zakotwienie/, 'zakotwienie prętów'],
];

/** Warunek i miejsce, na przykład „zginanie w x = 3,00 m”. */
export function warunek(s: Sprawdzenie, p: Projekt): string {
  const nazwa = W_ZDANIU.find(([id]) => id.test(s.id))?.[1] ?? zMalej(s.nazwa);
  const miejsce = gdzie(s.x, p);
  return miejsce ? `${nazwa} ${s.id.startsWith('zakotwienie') ? miejsce.replace('nad', 'w').replace('podporą', 'podporze') : miejsce}` : nazwa;
}

/** „4 fi 20” z silnika bez odstępów, tak jak wszędzie na ekranie. */
export const zeSrednica = (t: string): string => t.replaceAll(/(\d) fi (?=\d)/g, '$1⌀');

/** Przy podporze miejsce mówi już wszystko. */
export const coDecyduje = ({ sprawdzenie, element }: Przyczyna, p: Projekt): string =>
  `${warunek(sprawdzenie, p)}${element.rodzaj === 'podpora' ? '' : `: ${zeSrednica(element.opis)}`}`;

const DO_SPRAWDZENIA: Record<Niewiadoma, string> = { beton: 'beton', stal: 'stal', strzemiona: 'strzemiona', pretyGorne: 'pręty górne', zakotwienie: 'zakotwienie' };

/** Na przykład „beton, stal i strzemiona”. */
export function doSprawdzenia(niewiadome: readonly Niewiadoma[]): string {
  const nazwy = klucze(DO_SPRAWDZENIA).filter((n) => niewiadome.includes(n)).map((n) => DO_SPRAWDZENIA[n]);
  return nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i\u00a0${nazwy.at(-1)}`;
}

/** Belka, która się nie zniszczy, ale będzie przeszkadzać: najpierw o przyszłości, potem o dziś. */
const PRZESZKADZA: readonly [RegExp, string, string][] = [
  [/^sgu-(ugiecie|smuklosc)/, 'będzie się za bardzo uginać', 'za bardzo się ugina'],
  [/^sgu-przyrost/, 'mogą popękać ścianki, jeśli na niej stoją', 'mogą pękać ścianki, jeśli na niej stoją'],
  [/^sgu-rysa/, 'rysy będą za szerokie', 'ma za szerokie rysy'],
];
const przeszkadza = (s: Sprawdzenie) => PRZESZKADZA.find(([id]) => id.test(s.id)) ?? [/./, 'beton i stal będą pracować mocniej, niż dopuszcza norma', 'pracuje mocniej, niż dopuszcza norma'] as const;

export const przeszkadzaDzis = (s: Sprawdzenie): string => przeszkadza(s)[2];

/** null = ugięcie i rysy nie ograniczają belki bardziej niż nośność. */
export function zdanieUzytkowania(u: OdpowiedzObciazenia | null, glowna: Uniesie): string | null {
  if (u?.rodzaj === 'nieUniesieObecnego' && u.decyduje.sprawdzenie.grupa === 'uzytkowalnosc') return `Nie zniszczy się, ale już dziś ${przeszkadzaDzis(u.decyduje.sprawdzenie)}.`;
  if (u?.rodzaj !== 'uniesie' || u.decyduje.sprawdzenie.grupa !== 'uzytkowalnosc' || wDol(u) >= wDol(glowna)) return null;
  return `Już od ${zapisIlosci(u)} ${przeszkadza(u.decyduje.sprawdzenie)[1]}.`;
}

/** Od tego warunku zależy sama liczba, więc stoi przy niej, a nie wśród szczegółów. */
export const tylkoZagiete = ({ zastrzezenia }: Uniesie): boolean => zastrzezenia.some((s) => s.id.startsWith('zakotwienie') && s.opis.includes('Zagnij pręty'));

export const zdanieSkoku = ({ decyduje: { sprawdzenie } }: Uniesie): string =>
  `Granica przychodzi nagle: teraz to ${wykorzystanie(sprawdzenie.wytezenie)}, a przy odrobinie więcej od razu jest przekroczona.`;

export const zdanieNastepnego = ({ nastepne, jednostka }: Uniesie, p: Projekt): string | null =>
  nastepne && `Po wzmocnieniu tego miejsca uniesie ${zapisIlosci({ wartosc: nastepne.wartosc, jednostka })}. Wtedy zdecyduje ${coDecyduje(nastepne.przyczyna, p)}.`;
