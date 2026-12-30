/** Wariant z przeglądu (`szukaj.ts` w `@strzemie/uproszczony`) jako projekt i jego sprawdzenie pełnym silnikiem. Działa też w przeglądarce. */
import { analizuj, betonKlasy, KLASY_BETONU, nowyProjekt, wykazStali, type IdOddzialywania, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import type { Ceny, WariantBelki as Wariant, Zadanie } from '@strzemie/uproszczony';

/**
 * Belka z wariantu z prawdziwymi obciążeniami: ciężar własny, stałe i zmienne.
 * @param kategoria oddziaływanie zmienne, z którego `Zadanie` ma ψ₀ i ψ₂
 */
export function wariantNaProjekt(z: Zadanie, { belka: b }: Pick<Wariant, 'belka'>, kategoria: IdOddzialywania): Projekt {
  const p = nowyProjekt();
  const L = z.L / 1000;
  const zasieg = { odX: 0, doX: L };
  const rowne = (id: string, nazwa: string, dzialanie: IdOddzialywania, q: number) =>
    ({ id, nazwa, dzialanie, rodzaj: 'liniowe' as const, x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });
  return {
    ...p,
    nazwa: `Belka ${b.b} × ${b.h} mm z przeglądu wariantów`,
    belka: { dlugosc: L, podpory: p.belka.podpory.map((s, i) => ({ ...s, x: i * L, szerokosc: z.podpora })) },
    przekroj: { ksztalt: 'prostokat', b: b.b, h: b.h },
    materialy: { ...p.materialy, beton: KLASY_BETONU.find((k) => k.startsWith(`C${b.fck}/`))! },
    parametry: { ...p.parametry, wMax: z.wMax, ugiecieGraniczne: z.ugiecie },
    zbrojenie: {
      otulina: b.c, polki: null,
      prety: [
        { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: b.nDol, srednica: b.fiDol, ...zasieg },
        { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: b.nGora, srednica: b.fiGora, ...zasieg },
      ],
      strzemiona: [{ id: 's-1', ...zasieg, srednica: b.fiStrz, ramiona: b.ramiona, rozstaw: b.rozstaw }],
    },
    ciezarWlasny: true,
    obciazenia: [rowne('g-1', 'Stałe', 'G', z.g), ...(z.q > 0 ? [rowne('q-1', 'Zmienne', kategoria, z.q)] : [])],
  };
}

export interface Potwierdzenie {
  projekt: Projekt;
  /** Warunki, których belka nie spełnia. Pusta lista = silnik potwierdza wybór. */
  przekroczone: Sprawdzenie[];
  /** kg z wykazu stali i koszt z tą masą. */
  stal: number;
  koszt: number;
}

/** Koszt belki o znanym wykazie stali. Tak samo liczymy belkę z przeglądu, z propozycji zmian i narysowaną na oko. */
export function kosztBelki({ przekroj, materialy, belka: { dlugosc } }: Projekt, stal: number, ceny: Ceny): number {
  if (przekroj.ksztalt !== 'prostokat') throw new Error('Koszt liczymy tylko dla prostokąta.');
  const { b, h } = przekroj;
  const { fck } = betonKlasy(materialy.beton);
  const cenaBetonu = ceny.beton[fck];
  if (cenaBetonu === undefined) throw new Error(`Brakuje ceny betonu ${materialy.beton}.`);
  return (b * h * 1e-6 * cenaBetonu + (b + 2 * h) * 1e-3 * ceny.deskowanie) * dlugosc + stal * ceny.stal;
}

export function potwierdz(z: Zadanie, wariant: Pick<Wariant, 'belka'>, kategoria: IdOddzialywania): Potwierdzenie {
  const projekt = wariantNaProjekt(z, wariant, kategoria);
  const wynik = analizuj(projekt);
  if (!wynik.ok) throw new Error(wynik.uwagi.map((u) => u.tresc).join(' '));
  const stal = wykazStali(projekt, wynik).masa;
  return { projekt, przekroczone: wynik.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone'), stal, koszt: kosztBelki(projekt, stal, z.ceny) };
}
