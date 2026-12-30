/** Położenie wszystkiego, co jest na rysunku prętów. Ten sam układ służy ekranowi, kartce i podglądowi propozycji. */
import { odLewejNaPrzekroju, type GrupaPretow, type Model, type Wykaz } from '@strzemie/silnik';

type UlozonyPret = Wykaz['prety'][number];
export type Sekcja = Model['sekcje'][number];

/** Jeden pręt wyciągnięty pod belkę, dokładnie pod miejscem, w którym w niej leży. */
export interface Wyciagniety extends UlozonyPret {
  sztuk: number;
  /** Oś pręta na rysunku, px. */
  py: number;
  /** Zagięte końce, px. Dodatnie = w dół ekranu. */
  hakOd: number;
  hakDo: number;
  /** Długość zakładu z poprzednim kawałkiem tego samego pręta, m. 0 = nie ma zakładu. */
  zaklad: number;
}

export interface UkladWidoku {
  szerokosc: number;
  wysokosc: number;
  /** px na mm wzdłuż belki. */
  skala: number;
  /** Miejsce na belce, m, na px. */
  x: (m: number) => number;
  /** Wysokość nad spodem belki, mm, na px. */
  y: (mm: number) => number;
  /** Końce betonu, m. */
  beton: { od: number; do: number };
  yStref: number;
  yPrzesel: number;
  wyciagniete: Wyciagniety[];
}

interface Opcje {
  szerokosc: number;
  /** px na mm. Podana = rysunek w skali na papier, brak = belka wypełnia szerokość. */
  skala?: number;
  /** Bez wyciągniętych prętów i wymiarów zostaje sama belka. */
  samaBelka?: boolean;
}

/** Miejsce nad belką na litery przekrojów i pod nią na podpory. */
const NAD = 28;
export const PODPORA = 12;
const RZAD_WYMIAROW = 28;
const NAD_PRETEM = 24;
const POD_PRETEM = 16;
const BRZEG = 8;
/** Na ekranie długa belka byłaby cieńsza niż jej zbrojenie, a długi hak wyższy niż belka. */
const NAJNIZSZA_BELKA = 64;
const NAJDLUZSZY_HAK = 28;

const kolejnosc: Record<GrupaPretow['polozenie'], number> = { gora: 0, bok: 1, dol: 2 };

/** Beton leży na całej szerokości podpory, a ściana stoi poza belką, m. */
function zasieg({ projekt: { belka } }: Model, { prety }: Pick<Wykaz, 'prety'>): { beton: UkladWidoku['beton']; od: number; do: number } {
  const { dlugosc: L, podpory } = belka;
  const naKoncu = (x: number, rodzaj: 'przegubowa' | 'utwierdzenie') => podpory.filter((p) => p.rodzaj === rodzaj && Math.abs(p.x - x) < 1e-6);
  const oparcie = (x: number) => Math.max(0, ...naKoncu(x, 'przegubowa').map((p) => p.szerokosc / 2000));
  const sciana = (x: number) => Math.max(0, ...naKoncu(x, 'utwierdzenie').map(gruboscSciany));
  const beton = { od: -oparcie(0), do: L + oparcie(L) };
  return {
    beton, od: Math.min(beton.od, -sciana(0), ...prety.map((p) => p.odX)), do: Math.max(beton.do, L + sciana(L), ...prety.map((p) => p.doX)),
  };
}

export const gruboscSciany = ({ szerokosc }: { szerokosc: number }): number => Math.max(szerokosc, 200) / 1000;

/** Ile milimetrów w poziomie zajmuje belka z podporami. */
export function dlugoscRysunku(model: Model, wykaz: Pick<Wykaz, 'prety'>): number {
  const { od, do: dokad } = zasieg(model, wykaz);
  return (dokad - od) * 1000;
}

export const SZEROKOSC_BRZEGOW = 2 * BRZEG;

export function ulozWidok(model: Model, wykaz: Wykaz, { szerokosc, skala: zadana, samaBelka = false }: Opcje): UkladWidoku {
  const { beton, od, do: dokad } = zasieg(model, wykaz);
  const skala = zadana ?? (szerokosc - SZEROKOSC_BRZEGOW) / ((dokad - od) * 1000);
  const { h } = model.geometria;
  const wysBelki = zadana ? h * skala : Math.max(h * skala, NAJNIZSZA_BELKA);
  const x = (m: number) => BRZEG + (m - od) * 1000 * skala;
  const gora = samaBelka ? BRZEG : NAD;
  const dol = gora + wysBelki;
  const yStref = dol + PODPORA + RZAD_WYMIAROW;
  const yPrzesel = yStref + RZAD_WYMIAROW;
  let py = yPrzesel + BRZEG;
  const wyciagniete = samaBelka ? [] : rozne(model, wykaz).map((p): Wyciagniety => {
    const hak = (mm: number) => -Math.sign(mm) * (zadana ? Math.abs(mm) * skala : Math.min(Math.abs(mm) * skala, NAJDLUZSZY_HAK));
    const [hakOd, hakDo] = [hak(p.ramieOd), hak(p.ramieDo)];
    py += Math.max(NAD_PRETEM, -hakOd, -hakDo);
    const pret = { ...p, py, hakOd, hakDo };
    py += Math.max(POD_PRETEM, hakOd + BRZEG, hakDo + BRZEG);
    return pret;
  });
  return {
    szerokosc: Math.ceil(x(dokad) + BRZEG), wysokosc: Math.ceil(samaBelka ? dol + PODPORA + BRZEG : py), skala, x, y: (mm) => dol - (mm / h) * wysBelki, beton, yStref, yPrzesel, wyciagniete,
  };
}

/** Od górnych do dolnych, tak jak leżą w belce. Kawałki jednego pręta stoją pod sobą, więc widać zakład. */
function rozne({ projekt: { zbrojenie } }: Model, { prety }: Wykaz): (UlozonyPret & { sztuk: number; zaklad: number })[] {
  const taSama = (a: UlozonyPret, b: UlozonyPret) => a.nr === b.nr && a.indeksGrupy === b.indeksGrupy && a.odX === b.odX && a.doX === b.doX;
  const polozenie = (p: UlozonyPret) => kolejnosc[zbrojenie.prety[p.indeksGrupy]!.polozenie];
  const jeden = prety.filter((p, i) => prety.findIndex((q) => taSama(p, q)) === i)
    .sort((a, b) => polozenie(a) - polozenie(b) || b.y - a.y || a.indeksGrupy - b.indeksGrupy || a.odX - b.odX);
  return jeden.map((p, i) => {
    const poprzedni = jeden[i - 1];
    return { ...p, sztuk: prety.filter((q) => taSama(p, q)).length, zaklad: poprzedni?.indeksGrupy === p.indeksGrupy ? Math.max(0, poprzedni.doX - p.odX) : 0 };
  });
}

/** Pręty jednej grupy leżą w widoku z boku jeden za drugim, więc wystarczy narysować jeden. */
export const wWidoku = ({ prety }: Wykaz): UlozonyPret[] => [...new Map(prety.map((p) => [[p.indeksGrupy, p.y, p.odX, p.doX].join('/'), p])).values()];

export interface Przekroj {
  /** Litera, ta sama co w pliku DXF. */
  nazwa: string;
  sekcja: Sekcja;
  /** Miejsce znaku na belce, m. */
  x: number;
}

/** Miejsca, w których zmienia się układ prętów albo rodzaj strzemion. Sam rozstaw strzemion nie zmienia przekroju. */
export function roznePrzekroje({ sekcje }: Model): Przekroj[] {
  const klucz = (s: Sekcja) => [s.prety.map((p) => `${p.indeksGrupy}.${p.nr}`).join(), s.strzemiona?.srednica, s.strzemiona?.ramiona].join('/');
  return [...new Map(sekcje.map((s) => [klucz(s), s] as const).reverse()).values()].sort((a, b) => a.indeks - b.indeks)
    .map((sekcja, i) => ({ nazwa: String.fromCharCode(65 + i), sekcja, x: (sekcja.odX + sekcja.doX) / 2 }));
}

/** Miejsce na opisy prętów obok przekroju, px. */
export const OPISY_PRZEKROJU = 88;
const NAD_PRZEKROJEM = 24;
const POD_PRZEKROJEM = 24;

export interface UkladPrzekroju {
  szerokosc: number;
  wysokosc: number;
  x: (z: number) => number;
  y: (mm: number) => number;
  /** Krawędzie betonu na rysunku, px. Opisy stoją na prawo od prawej. */
  lewa: number;
  prawa: number;
}

/** @param skala px na mm, w obu kierunkach ta sama */
export function ulozPrzekroj({ geometria }: Model, skala: number, zOpisami = true): UkladPrzekroju {
  const { h, szerokoscCalkowita: { od, do: dokad } } = geometria;
  const dol = (zOpisami ? NAD_PRZEKROJEM : BRZEG) + h * skala;
  return {
    szerokosc: Math.ceil((dokad - od) * skala + 2 * BRZEG + (zOpisami ? OPISY_PRZEKROJU : 0)), wysokosc: Math.ceil(dol + (zOpisami ? POD_PRZEKROJEM : BRZEG)),
    // Ta sama strona co w pliku DXF i w panelu przekroju, bo rysunki trafiają na budowę razem.
    lewa: BRZEG, prawa: BRZEG + (dokad - od) * skala, x: (z) => BRZEG + odLewejNaPrzekroju(geometria, z) * skala, y: (mm) => dol - mm * skala,
  };
}

/** Przekrój mieści się w podanym prostokącie, px. */
export const skalaPrzekroju = ({ geometria: { h, szerokoscCalkowita: { od, do: dokad } } }: Model, szerokosc: number, wysokosc: number): number =>
  Math.min(szerokosc / (dokad - od), wysokosc / h);
