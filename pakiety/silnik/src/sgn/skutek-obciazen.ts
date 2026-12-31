import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { ID_CIEZARU_WLASNEGO, ID_OSIADANIA, TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import { ciag, czlon, Liczba, takze, Wybor, wpisz, type Czlon, type ZrodloLiczby } from '../liczba.ts';
import type { Model } from '../model.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { wyszukiwarka, zCzegoMnoznik, type StanKombinacji } from '../statyka/kombinacje.ts';
import { ramaPrzypadkow } from '../statyka/zrodla-ramy.ts';
import { przebuduj, przekrojBelki, type Kotwica } from './miejsce.ts';
import { pl } from './wspolne.ts';

export interface ObciazonaBelka {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
  readonly stan?: StanKombinacji;
}

interface Wielkosc {
  readonly nazwa: string;
  readonly jednostka: string;
  readonly zaimek: string;
}

export const MOMENT: Wielkosc = { nazwa: 'Moment', jednostka: 'kNm', zaimek: 'go' };

export const REAKCJA: Wielkosc = { nazwa: 'Reakcja', jednostka: 'kN', zaimek: 'ją' };

export const MOMENT_W_BOK: Wielkosc = { nazwa: 'Moment w bok', jednostka: 'kNm', zaimek: 'go' };

export const SILA_PODLUZNA: Wielkosc = { nazwa: 'Siła podłużna', jednostka: 'kN', zaimek: 'ją' };

export interface Skutek {
  readonly wielkosc: Wielkosc;
  readonly przekroj: { readonly gdzie: Kotwica; readonly x: number; readonly policzony?: Liczba } | null;
  readonly udzial: Liczba | null;
  readonly wModelu: (model: Model) => (przypadek: Przypadek) => number;
}

interface Skladnik {
  readonly nr: number;
  readonly przypadek: Przypadek;
  readonly mnoznik: number;
  readonly wartosc: number;
}

export interface Rozlozony {
  readonly skutek: Skutek;
  readonly razem: number;
  readonly skladniki: readonly Skladnik[];
}

interface Czesc {
  readonly dzialanie: Przypadek['dzialanie'];
  readonly mnoznik: number;
  readonly wgObciazen: Map<string, readonly Skladnik[]>;
}

export const DOKLADNIE = 1e-9;

export const tyleSamo = (a: number, b: number): boolean => Math.abs(a - b) <= DOKLADNIE * Math.max(1, Math.abs(a), Math.abs(b));

const PRZYPADEK_WYJATKOWY = { norma: 'EC0:2004', punkt: '6.4.3.3 (6.11)' } as const;

const UZYTKOWE = { norma: 'EC0:2004', punkt: '6.5.3' } as const;

const TABLICA_PSI = { norma: 'EC0:2004', punkt: 'tabl. A1.1' } as const;

export function najgorszyUklad({ model, przypadki, stan = 'sgn' }: ObciazonaBelka, skutek: Skutek): Float64Array {
  const mnozniki = new Float64Array(przypadki.length);
  wyszukiwarka(model, przypadki, stan).uklad(Float64Array.from(przypadki, skutek.wModelu(model)), mnozniki);

  return mnozniki;
}

export function rozloz(belka: ObciazonaBelka, skutek: Skutek, mnozniki: Float64Array = najgorszyUklad(belka, skutek)): Rozlozony {
  const wPrzypadku = skutek.wModelu(belka.model);

  const wszystkie = belka.przypadki.map((przypadek, nr): Skladnik => {
    const mnoznik = mnozniki[nr];

    if (mnoznik === undefined) throw new Error(`Układ nie mówi, z jakim współczynnikiem wchodzi obciążenie ${przypadek.idObciazenia}.`);

    return { nr, przypadek, mnoznik, wartosc: wPrzypadku(przypadek) };
  });

  const razem = wszystkie.reduce((suma, { mnoznik, wartosc }) => suma + mnoznik * wartosc, 0) * (skutek.udzial?.wartosc ?? 1);

  return { skutek, razem, skladniki: wszystkie.filter(({ mnoznik, wartosc }) => mnoznik !== 0 && Math.abs(wartosc) > DOKLADNIE) };
}

function czesci(skladniki: readonly Skladnik[]): readonly Czesc[] {
  const wgWspolczynnika = new Map<string, Czesc>();

  for (const skladnik of skladniki) {
    const { przypadek: { dzialanie, idObciazenia }, mnoznik } = skladnik;
    const klucz = `${dzialanie}|${mnoznik}`;
    const czesc = wgWspolczynnika.get(klucz) ?? { dzialanie, mnoznik, wgObciazen: new Map<string, readonly Skladnik[]>() };
    wgWspolczynnika.set(klucz, czesc);
    czesc.wgObciazen.set(idObciazenia, [...(czesc.wgObciazen.get(idObciazenia) ?? []), skladnik]);
  }

  return [...wgWspolczynnika.values()];
}

function mnoznikZNormy({ model: { projekt, sytuacja }, stan = 'sgn' }: ObciazonaBelka, { dzialanie, mnoznik }: Czesc): Czlon {
  const p = Liczba.dane(projekt).parametry;
  const czynniki = zCzegoMnoznik(projekt.parametry, dzialanie, mnoznik, { sytuacja, stan })?.map(({ parametr, wartosc }) => (parametr ? p[parametr] : Liczba.zNormy(wartosc, wartosc === 1 ? (stan === 'sgn' ? PRZYPADEK_WYJATKOWY : UZYTKOWE) : TABLICA_PSI)));
  const [pierwszy, ...reszta] = (czynniki ?? []).map((l) => wpisz(l, 2));

  return pierwszy ? ciag([pierwszy, ...reszta], String.raw` \cdot `) : wpisz(Liczba.zRachunku('Współczynnik kombinacji', mnoznik, '', () => []), 2);
}

function nazwaObciazenia({ projekt }: Model, id: string, { dzialanie, zUkladu }: Przypadek): string {
  if (id === ID_CIEZARU_WLASNEGO) return '„Ciężar własny”';

  if (id === ID_OSIADANIA) return '„Osiadanie podpór”';

  if (zUkladu) return `„${zUkladu.nazwaSchematu}”`;

  const o = projekt.obciazenia.find((q) => q.id === id);
  const nazwa = o?.nazwa.trim() || TABELA_ODDZIALYWAN[dzialanie].nazwa;

  return o && 'x' in o ? `„${nazwa}” w x = ${pl(o.x, 2)} m` : `„${nazwa}”`;
}

const zalezyOdSztywnosci = ({ belka }: Model['projekt']): boolean => belka.podpory.some((p) => p.osiadanie !== 0 || Object.values(p.wiezy).some((w) => Object(w) === w));

function kandydaci({ projekt }: Model, id: string, { przekroj }: Skutek): readonly Liczba[] {
  const dane = Liczba.dane(projekt);
  const wszystkie = [...liczbyW(dane.belka), ...(przekroj?.gdzie.dane ?? []), ...dane.obciazenia.filter((o) => o.id === id).flatMap(liczbyW), ...liczbyW(dane.przekroj), dane.materialy.ciezar];

  return [...new Map(wszystkie.map((l) => [l.pochodzenie.rodzaj === 'dane' ? l.pochodzenie.sciezka.join('.') : '', l])).values()];
}

function zrodlaObciazenia({ model, przypadki }: ObciazonaBelka, id: string, skladniki: readonly Skladnik[], skutek: Skutek): readonly ZrodloLiczby[] {
  const { projekt } = model;
  const numery = new Set(skladniki.map((s) => s.nr));

  const suma = (m: Model, nowe: readonly Przypadek[]): number => {
    const wPrzypadku = skutek.wModelu(m);

    return nowe.reduce((razem, p, nr) => (numery.has(nr) ? razem + wPrzypadku(p) : razem), 0);
  };

  if (przypadki.some((p) => p.zUkladu)) return ramaPrzypadkow(przypadki)?.coZmienia(id, (p, nowe) => suma(przebuduj(model, p), nowe)) ?? [];

  const znalezione = coZmienia(projekt, kandydaci(model, id, skutek), (p) => {
    const m = przebuduj(model, p);
    const nowe = przypadkiPodstawowe(m);

    if (!nowe.ok || nowe.wartosc.length !== przypadki.length) return [Number.NaN];

    return [suma(m, nowe.wartosc)];
  }).flat();

  return zalezyOdSztywnosci(projekt) ? [...znalezione, Wybor.zPola(Liczba.dane(projekt).materialy, 'beton')] : znalezione;
}

function wartoscCzesci(belka: ObciazonaBelka, { skutek, razem: calosc }: Rozlozony, { dzialanie, wgObciazen }: Czesc): Liczba {
  const { nazwa, jednostka, zaimek } = skutek.wielkosc;

  const obciazenia = [...wgObciazen].flatMap(([id, skladniki]) => {
    const wartosc = skladniki.reduce((suma, s) => suma + s.wartosc, 0);

    return skladniki.slice(0, 1).map(({ przypadek }) => Liczba.prostoZDanych(`${nazwa} od obciążenia ${nazwaObciazenia(belka.model, id, przypadek)}`, wartosc, jednostka, () => [...zrodlaObciazenia(belka, id, skladniki, skutek), ...(skutek.przekroj?.policzony ? [skutek.przekroj.policzony] : [])]));
  });

  const [jedno, ...wiecej] = obciazenia;

  if (jedno && wiecej.length === 0) return jedno;

  const razem = obciazenia.reduce((suma, l) => suma + l.wartosc, 0);
  const czego = dzialanie === 'G' ? `obciążeń stałych, które ${zaimek} ${razem * calosc < 0 ? 'zmniejszają' : 'zwiększają'}` : `obciążeń: ${TABELA_ODDZIALYWAN[dzialanie].nazwa}`;

  return Liczba.zRachunku(`${nazwa} od ${czego}`, razem, jednostka, obciazenia);
}

export function rozpisz(belka: ObciazonaBelka, rozlozony: Rozlozony): Czlon | null {
  const { skutek, skladniki } = rozlozony;

  const [pierwszy, ...reszta] = czesci(skladniki).map((czesc) => {
    const wartosc = wartoscCzesci(belka, rozlozony, czesc);

    return wartosc.wartosc < 0 ? czlon`${mnoznikZNormy(belka, czesc)} \cdot (${wpisz(wartosc, 2)})` : czlon`${mnoznikZNormy(belka, czesc)} \cdot ${wpisz(wartosc, 2)}`;
  });

  if (!pierwszy) return null;
  const miejsce = skutek.przekroj ? [skutek.przekroj.policzony ?? przekrojBelki(belka.model, skutek.przekroj.x, skutek.przekroj.gdzie)] : [];
  const suma = czlon`${ciag([pierwszy, ...reszta], ' + ')}${takze(miejsce)}`;

  return skutek.udzial ? czlon`${wpisz(skutek.udzial, 2)} \cdot (${suma})` : suma;
}
