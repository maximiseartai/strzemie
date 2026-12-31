/** Nazwy wielkości i miejsc oraz zdania odpowiedzi. */
import { POWODY, type CudzaLiczba, type Dopasowanie, type IdPowodu, type PytanieOWynik, type Rachunek, type Rozpoznanie, type WielkoscWyniku } from '@strzemie/silnik';
import { Crosshair, DecimalsArrowRight, Diff, Divide, Percent, Ruler, Sigma, Weight } from 'lucide-react';
import { jednostka, zJednostka, zapis, type Wielkosc } from '../format.ts';
import { ZnakBetonu, ZnakKsztaltu, ZnakObciazenia, ZnakPodpor, ZnakPretow, ZnakPrzedzialow, ZnakPrzekroju, ZnakUgiecia, ZnakWykresow, type Znak } from '../ui/znaki.tsx';
import { element, wymagane } from '@strzemie/silnik/krotki';

export const FORMAT: Record<WielkoscWyniku, Wielkosc> = { M: 'moment', V: 'sila', R: 'sila', As: 'pole', MRd: 'moment', ugiecie: 'ugiecie', rysa: 'rysa' };
export const jednostkaWyniku = (w: WielkoscWyniku): string => jednostka(FORMAT[w]);

/** Wielkości na liście „Inna liczba”, w kolejności, w jakiej przepisuje się je z programu. */
export const WIELKOSCI: readonly WielkoscWyniku[] = ['M', 'V', 'R', 'As', 'MRd', 'ugiecie', 'rysa'];

const NAZWA: Record<WielkoscWyniku, { przeslo: string; podpora: string }> = {
  M: { przeslo: 'Moment w przęśle', podpora: 'Moment nad' }, V: { przeslo: '', podpora: 'Siła poprzeczna przy' }, R: { przeslo: '', podpora: 'Reakcja' },
  As: { przeslo: 'Potrzebne pręty w przęśle', podpora: 'Potrzebne pręty nad' }, MRd: { przeslo: 'Nośność w przęśle', podpora: 'Nośność nad' },
  ugiecie: { przeslo: 'Ugięcie w przęśle', podpora: '' }, rysa: { przeslo: 'Rysa w przęśle', podpora: 'Rysa nad' },
};

export function nazwaPytania({ wielkosc, miejsce }: PytanieOWynik, r: Rachunek): string {
  if (miejsce.rodzaj === 'podpora') return `${NAZWA[wielkosc].podpora}\u00a0${r.podpory[miejsce.nr]?.id ?? ''}`;
  const czesc = r.podzial.przesla[miejsce.nr];
  const nazwa = NAZWA[wielkosc].przeslo;
  if (czesc && czesc.rodzaj !== 'przeslo') return `${nazwa.slice(0, nazwa.lastIndexOf(' w '))} na wsporniku`;
  return r.podzial.przesla.filter((p) => p.rodzaj === 'przeslo').length > 1 ? `${nazwa}\u00a0${miejsce.nr + 1}` : nazwa;
}

export const zapisWyniku = (v: number, w: WielkoscWyniku): string => zJednostka(v, FORMAT[w]);
/** „+10,9%” */
export const zapisZmiany = (stosunek: number): string => {
  const p = (stosunek - 1) * 100;
  return Math.abs(p) < 0.05 ? 'bez zmian' : Math.abs(p) > 500 ? `${zapis(stosunek, 0)} razy` : `${p > 0 ? '+' : ''}${zapis(p, 1)}%`;
};

export const ZNAK_POWODU: Record<IdPowodu, Znak> = {
  kombinacja: Sigma, ciezar: Weight, wspolczynniki: Percent, uklady: ZnakObciazenia, ciezarPrzeslami: ZnakPrzedzialow, podpory: ZnakPodpor, nadPodpora: ZnakWykresow, obok: Crosshair,
  otulina: ZnakPrzekroju, gammaC: Divide, beton: ZnakBetonu, fyd: ZnakPretow, prostokat: ZnakKsztaltu, sciskane: ZnakPretow, metoda: ZnakPrzekroju, sprezyste: ZnakUgiecia,
  jednostka: Ruler, dziesiec: DecimalsArrowRight, zaokraglenie: DecimalsArrowRight, znak: Diff,
};

export const kluczPowodu = ({ nazwy }: Pick<Dopasowanie, 'nazwy'>): string => nazwy.join('+');
const mala = (t: string) => t.charAt(0).toLocaleLowerCase('pl') + t.slice(1);
const duza = (t: string) => t.charAt(0).toLocaleUpperCase('pl') + t.slice(1);
/** „Inna kombinacja obciążeń i moment w osi podpory”. Trzy nazwy rozdziela przecinek. */
export const nazwaPowodow = ({ nazwy }: Pick<Dopasowanie, 'nazwy'>): string => nazwy.map((n, i) => (i === 0 ? n : `${i === nazwy.length - 1 ? ' i ' : ', '}${mala(n)}`)).join('');

const ILE: Record<number, string> = { 2: 'dwa', 3: 'trzy' };

const najlepsze = ({ dopasowania }: Pick<Rozpoznanie, 'dopasowania'>) => wymagane(dopasowania[0], 'najlepsze dopasowanie');

function dlaczego({ powody }: Pick<Dopasowanie, 'powody'>): string {
  const [pierwszy, drugi] = powody;

  return pierwszy !== undefined && drugi === undefined ? POWODY[pierwszy].dlaczego : 'Włączaj po jednym, żeby zobaczyć, ile zmienia każdy.';
}

/** Jeden powód ma swoją nazwę, a kilku naraz nikt nie przeczyta w nagłówku. Nazwy stoją wtedy na przełącznikach. */
const razem = (d: Dopasowanie): string => (d.nazwy.length === 1 ? nazwaPowodow(d) : `${ILE[d.nazwy.length]} powody naraz`);
export const nazwaNaWykresie = (d: Pick<Dopasowanie, 'nazwy'>): string => (d.nazwy.length === 1 ? nazwaPowodow(d) : 'Wszystkie powody naraz');

/** Powody, które warto pokazać. Reszta pasuje tylko przypadkiem. */
export const mozliwe = (d: Rozpoznanie['dopasowania']): Rozpoznanie['dopasowania'] => d.filter((q) => q.szansa > 0.03).slice(0, 4);

const zNazwa = (d: Dopasowanie, przedJednym: string, przedKilkoma: string): string => (d.nazwy.length === 1 ? `${przedJednym} ${mala(razem(d))}` : `${przedKilkoma} ${razem(d)}`);

/** Jedno zdanie na górze. Mówi tyle, ile wiadomo, i nic więcej. */
export function tytul(r: Rozpoznanie): string {
  switch (r.wniosek) {
    case 'zgodne': return 'To ten sam wynik';
    case 'jeden': return duza(razem(najlepsze(r)));
    case 'raczej': return zNazwa(najlepsze(r), 'Najpewniej:', 'Najpewniej');
    case 'kilka': return mozliwe(r.dopasowania).length > 1 ? 'Pasuje kilka powodów' : zNazwa(najlepsze(r), 'Może to:', 'Może');
    case 'zaden': return 'Żaden znany powód nie pasuje';
    default: return r.wniosek satisfies never;
  }
}

/** Co z tego wynika i na ile można na tym polegać. */
export function wyjasnienie(r: Rozpoznanie, liczby: readonly CudzaLiczba[]): string {
  const { wniosek, dopasowania, innyZnak, wlasne } = r;

  switch (wniosek) {
    case 'zgodne': return 'Różnica mieści się w zaokrągleniu, więc nie ma czego tłumaczyć.';
    case 'jeden': return dlaczego(najlepsze(r));
    case 'raczej': return `${dlaczego(najlepsze(r))}${podobnie(najlepsze(r), wlasne, liczby)}`;
    case 'kilka': return mozliwe(dopasowania).length === 1 ? 'Ten powód pasuje, ale równie dobrze może to być coś spoza listy.' : `Każdy z nich daje takie liczby${innyZnak.length > 0 ? ', tylko z innym znakiem' : ''}. Rozstrzygnie następna liczba.`;
    case 'zaden': return 'Porównaj najpierw rozpiętości, obciążenia i przekrój. Program zna tylko powody z listy poniżej, a ten jest spoza niej.';
    default: return wniosek satisfies never;
  }
}

const Z_OBCIAZEN: readonly IdPowodu[] = ['kombinacja', 'ciezar', 'wspolczynniki'];
/** Powód, który zmienia całe obciążenie, wygląda tak samo jak źle wpisana liczba. Program mówi to wprost, zamiast udawać pewność. */
function podobnie({ powody, przewidziane }: Dopasowanie, wlasne: readonly number[], liczby: readonly CudzaLiczba[]): string {
  const [pierwszy, drugi] = powody;
  const i = liczby.findIndex((l) => l.wielkosc === 'M' || l.wielkosc === 'R' || l.wielkosc === 'V');

  if (pierwszy === undefined || drugi !== undefined || !Z_OBCIAZEN.includes(pierwszy) || i < 0) return liczby.length === 1 ? ' Jedna liczba to za mało, żeby mieć pewność.' : '';
  const zmiana = (element(przewidziane, i) / Math.abs(element(wlasne, i)) - 1) * 100;
  return ` Tak samo wyglądałoby jednak obciążenie ${zmiana > 0 ? 'większe' : 'mniejsze'} o ${zapis(Math.abs(zmiana), 1)}%, więc sprawdź też dane.`;
}

/** Powody, których nazwa mówi już wszystko. */
const SAMA_NAZWA: readonly IdPowodu[] = ['ciezar', 'wspolczynniki', 'uklady', 'ciezarPrzeslami', 'sciskane', 'metoda', 'dziesiec', 'zaokraglenie', 'znak'];

/** Wszystko, co przy powodzie jest konkretem: „wzór 6.10 zamiast 6.10a i 6.10b”. */
export const konkrety = (d: Pick<Dopasowanie, 'opisy' | 'powody'>): string => {
  const bezNazw = new Set(d.powody.flatMap((powod, i) => (SAMA_NAZWA.includes(powod) ? [i] : [])));
  const t = d.opisy.filter((_, i) => !bezNazw.has(i)).join(', ');

  return duza(t);
};
