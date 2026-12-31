/** Położenie wszystkiego, co jest na rysunku prętów. Ten sam układ służy ekranowi, kartce i podglądowi propozycji. */
import { odLewejNaPrzekroju, oparta, poziomyKrawedzi, zamocowana, type GrupaPretow, type Model, type Wykaz } from '@strzemie/silnik';

type UlozonyPret = Wykaz['prety'][number];
export type Sekcja = Model['sekcje'][number];

/** Jeden pręt wyciągnięty pod belkę, dokładnie pod miejscem, w którym w niej leży. */
export interface Wyciagniety extends UlozonyPret {
  sztuk: number;
  srednica: number;
  /** Oś pręta na rysunku, px. */
  py: number;
  /** Zagięte końce, px. Dodatnie = w dół ekranu. */
  hakOd: number;
  hakDo: number;
  /** Długość zakładu z poprzednim kawałkiem tego samego pręta, m. 0 = nie ma zakładu. */
  zaklad: number;
  /** Niższy z dwóch zachodzących na siebie kawałków, px. */
  yZakladu: number;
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
  yPodpor: number | null;
  /** Pas na obwiednię momentów między belką a prętami, px. null = rysunek jej nie ma. */
  obwiednia: { gora: number; dol: number } | null;
  wyciagniete: Wyciagniety[];
}

interface Opcje {
  szerokosc: number;
  /** px na mm. Podana = rysunek w skali na papier, brak = belka wypełnia szerokość. */
  skala?: number;
  /** Bez wyciągniętych prętów i wymiarów zostaje sama belka. */
  samaBelka?: boolean;
  /** Wysokość pasa na obwiednię, px. */
  obwiednia?: number;
}

/** Miejsce nad belką na litery przekrojów i pod nią na podpory. */
const NAD = 28;
export const PODPORA = 12;
const RZAD_WYMIAROW = 28;
const NAD_PRETEM = 24;
const POD_PRETEM = 16;
/** Kawałek na zakład leży tyle niżej, a pod nim mieści się długość zakładu. */
const ZAKLAD_NIZEJ = 8;
const POD_ZAKLADEM = 24;
/** Najmniejsza przerwa między prętami w jednym rzędzie, żeby uchwyty na ich końcach się nie zlały. */
const OBOK = 48;
const BRZEG = 8;
/** Nad obwiednią stoi podpis szczytu z osi podpory, a pod nią zaczynają się pręty. */
const NAD_OBWIEDNIA = 24;
const POD_OBWIEDNIA = 16;
/** Na ekranie długa belka byłaby cieńsza niż jej zbrojenie, a długi hak wyższy niż belka. */
const NAJNIZSZA_BELKA = 64;
const NAJDLUZSZY_HAK = 28;

const kolejnosc: Record<GrupaPretow['polozenie'], number> = { gora: 0, bok: 1, dol: 2 };

/** Beton leży na całej szerokości podpory, a ściana stoi poza belką, m. */
function zasieg({ projekt: { belka } }: Model, { prety }: Pick<Wykaz, 'prety'>): { beton: UkladWidoku['beton']; od: number; do: number } {
  const { dlugosc: L, podpory } = belka;
  const naKoncu = (x: number, jaka: typeof oparta) => podpory.filter((p) => jaka(p) && Math.abs(p.x - x) < 1e-6);
  const oparcie = (x: number) => Math.max(0, ...naKoncu(x, oparta).map((p) => p.szerokosc / 2000));
  const sciana = (x: number) => Math.max(0, ...naKoncu(x, zamocowana).map(gruboscSciany));
  const beton = { od: -oparcie(0), do: L + oparcie(L) };
  return {
    beton, od: Math.min(beton.od, -sciana(0), ...prety.map((p) => p.odX)), do: Math.max(beton.do, L + sciana(L), ...prety.map((p) => p.doX)),
  };
}

export function licaPodpor({ projekt: { belka: { podpory } } }: Model, { od, do: dokad }: UkladWidoku['beton']): number[] {
  const lica = podpory.flatMap((p) => (oparta(p) && p.szerokosc > 0 ? [p.x - p.szerokosc / 2000, p.x + p.szerokosc / 2000] : [p.x]));

  return [od, ...lica, dokad].filter((x) => x >= od - 1e-6 && x <= dokad + 1e-6).toSorted((a, b) => a - b).filter((x, i, t) => i === 0 || x - t[i - 1]! > 1e-4);
}

export const gruboscSciany = ({ szerokosc }: { szerokosc: number }): number => Math.max(szerokosc, 200) / 1000;

/** Ile milimetrów w poziomie zajmuje belka z podporami. */
export function dlugoscRysunku(model: Model, wykaz: Pick<Wykaz, 'prety'>): number {
  const { od, do: dokad } = zasieg(model, wykaz);
  return (dokad - od) * 1000;
}

export const SZEROKOSC_BRZEGOW = 2 * BRZEG;

export function ulozWidok(model: Model, wykaz: Wykaz, { szerokosc, skala: zadana, samaBelka = false, obwiednia = 0 }: Opcje): UkladWidoku {
  const { beton, od, do: dokad } = zasieg(model, wykaz);
  const skala = zadana ?? (szerokosc - SZEROKOSC_BRZEGOW) / ((dokad - od) * 1000);
  const { h } = model.geometria;
  const wysBelki = zadana ? h * skala : Math.max(h * skala, NAJNIZSZA_BELKA);
  const x = (m: number) => BRZEG + (m - od) * 1000 * skala;
  const gora = samaBelka ? BRZEG : NAD;
  const dol = gora + wysBelki;
  const yStref = dol + PODPORA + RZAD_WYMIAROW;
  const yPrzesel = yStref + RZAD_WYMIAROW;
  const yPodpor = zadana ? yPrzesel + RZAD_WYMIAROW : null;
  let py = (yPodpor ?? yPrzesel) + BRZEG;
  const pas = obwiednia === 0 || samaBelka ? null : { gora: py + NAD_OBWIEDNIA, dol: py + NAD_OBWIEDNIA + obwiednia };
  if (pas) py = pas.dol + POD_OBWIEDNIA;
  const wyciagniete = samaBelka ? [] : wRzedach(model, rozne(model, wykaz), x).flatMap((rzad): Wyciagniety[] => {
    const hak = (mm: number) => -Math.sign(mm) * (zadana ? Math.abs(mm) * skala : Math.min(Math.abs(mm) * skala, NAJDLUZSZY_HAK));
    const prety = rzad.map((p) => ({ ...p, hakOd: hak(p.ramieOd), hakDo: hak(p.ramieDo) }));
    const nizej = Math.max(...prety.map((p) => p.nizej));
    py += Math.max(NAD_PRETEM, ...prety.flatMap((p) => [-p.hakOd, -p.hakDo]));
    const ulozone = prety.map(({ nizej: o, ...p }) => ({ ...p, py: py + o, yZakladu: py + ZAKLAD_NIZEJ }));
    py += Math.max(nizej + (prety.some((p) => p.zaklad > 0) ? POD_ZAKLADEM : POD_PRETEM), ...prety.flatMap((p) => [p.nizej + p.hakOd + BRZEG, p.nizej + p.hakDo + BRZEG]));
    return ulozone;
  });
  // Pod ostatnim prętem mieści się jeszcze odczyt przy ciągniętym końcu.
  if (pas) py += BRZEG;
  return {
    szerokosc: Math.ceil(x(dokad) + BRZEG), wysokosc: Math.ceil(samaBelka ? dol + PODPORA + BRZEG : py), skala, x, y: (mm) => dol - (mm / h) * wysBelki, beton, yStref, yPrzesel, yPodpor, obwiednia: pas, wyciagniete,
  };
}

type Rozny = ReturnType<typeof rozne>[number];

/**
 * Pręty, które na siebie nie zachodzą, stoją w jednym rzędzie, więc cały arkusz mieści się na ekranie. Kolejny kawałek tego samego pręta
 * jest o `nizej` px niżej od poprzedniego: tak widać zakład.
 */
function wRzedach({ projekt: { zbrojenie } }: Model, prety: readonly Rozny[], x: (m: number) => number): (Rozny & { nizej: number })[][] {
  const rzedy: (Rozny & { nizej: number })[][] = [];
  const strona = (p: Rozny) => zbrojenie.prety[p.indeksGrupy]!.polozenie;
  for (const p of prety) {
    const rzad = rzedy.at(-1);
    const poprzedni = rzad?.at(-1);
    if (rzad && poprzedni?.indeksGrupy === p.indeksGrupy && p.zaklad > 0) {
      rzad.push({ ...p, nizej: poprzedni.nizej === 0 ? ZAKLAD_NIZEJ : 0 });
    } else if (rzad && poprzedni && strona(poprzedni) === strona(p) && rzad.every((q) => q.y === p.y && q.srednica === p.srednica) && x(p.odX) - x(poprzedni.doX) >= OBOK) {
      rzad.push({ ...p, nizej: 0 });
    } else rzedy.push([{ ...p, nizej: 0 }]);
  }
  return rzedy;
}

/** Od górnych do dolnych, tak jak leżą w belce. Kawałki jednego pręta idą po kolei. */
function rozne({ projekt: { zbrojenie } }: Model, { prety, pozycje }: Wykaz): (UlozonyPret & { sztuk: number; zaklad: number; srednica: number })[] {
  const taSama = (a: UlozonyPret, b: UlozonyPret) => a.nr === b.nr && a.indeksGrupy === b.indeksGrupy && a.odX === b.odX && a.doX === b.doX;
  const polozenie = (p: UlozonyPret) => kolejnosc[zbrojenie.prety[p.indeksGrupy]!.polozenie];
  const jeden = prety.filter((p, i) => prety.findIndex((q) => taSama(p, q)) === i)
    .sort((a, b) => polozenie(a) - polozenie(b) || b.y - a.y || a.indeksGrupy - b.indeksGrupy || a.odX - b.odX);
  return jeden.map((p, i) => {
    const poprzedni = jeden[i - 1];
    return { ...p, srednica: pozycje[p.nr - 1]!.srednica, sztuk: prety.filter((q) => taSama(p, q)).length, zaklad: poprzedni?.indeksGrupy === p.indeksGrupy ? Math.max(0, poprzedni.doX - p.odX) : 0 };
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
const RZAD_WYMIAROW_PRZEKROJU = 20;

export interface UkladPrzekroju {
  szerokosc: number;
  wysokosc: number;
  x: (z: number) => number;
  y: (mm: number) => number;
  /** Krawędzie betonu na rysunku, px. Opisy stoją na prawo od prawej. */
  lewa: number;
  prawa: number;
  wymiary: { readonly z: readonly number[]; readonly y: readonly number[] };
}

const naWymiary = (poziomy: readonly number[]): number => (poziomy.length === 0 ? 0 : RZAD_WYMIAROW_PRZEKROJU * (poziomy.length > 2 ? 2 : 1));

/** @param skala px na mm, w obu kierunkach ta sama */
export function ulozPrzekroj({ geometria }: Model, skala: number, zOpisami = true): UkladPrzekroju {
  const { h, obrys, szerokoscCalkowita: { od, do: dokad } } = geometria;
  const dol = (zOpisami ? NAD_PRZEKROJEM : BRZEG) + h * skala;
  const wymiary = zOpisami ? { z: poziomyKrawedzi(obrys.map((p) => p.z)), y: poziomyKrawedzi(obrys.map((p) => p.y)) } : { z: [], y: [] };
  const lewa = BRZEG + naWymiary(wymiary.y);

  return {
    szerokosc: Math.ceil(lewa + (dokad - od) * skala + BRZEG + (zOpisami ? OPISY_PRZEKROJU : 0)), wysokosc: Math.ceil(dol + BRZEG + naWymiary(wymiary.z)),
    lewa, prawa: lewa + (dokad - od) * skala, x: (z) => lewa + odLewejNaPrzekroju(geometria, z) * skala, y: (mm) => dol - mm * skala, wymiary,
  };
}

/** Przekrój mieści się w podanym prostokącie, px. */
export const skalaPrzekroju = ({ geometria: { h, szerokoscCalkowita: { od, do: dokad } } }: Model, szerokosc: number, wysokosc: number): number =>
  Math.min(szerokosc / (dokad - od), wysokosc / h);
