/** Zmiany belki wykonywane z panelu danych. Każda zwraca projekt zgodny ze schematem, więc zapis nigdy go nie odrzuci. */
import {
  RODZAJE_PODPOR, zaokraglijX, type GrupaPretow, type Obciazenie, type Podpora, type Projekt, type RodzajObciazenia, type StrefaStrzemion, type Strop,
} from '@strzemie/silnik';
import { cofnij, useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { zaznacz, type Zaznaczenie } from '../stan/widok.ts';

export const LIMITY = { dlugosc: 60, podpory: 8, prety: 24, strzemiona: 12, obciazenia: 40 } as const;

/** Najkrótszy odcinek obciążenia lub zbrojenia, m. */
export const MIN_ODCINEK = 0.05;

let baza: { klucz: string; projekt: Projekt } | null = null;

/**
 * Zmiana w trakcie wpisywania lub przeciągania. Zawsze liczymy ją od projektu sprzed gestu: przy wpisywaniu „12”
 * belka ma przez chwilę 1 m, a obciążenia i tak wracają na swoje miejsca.
 */
export function edytuj(klucz: string, zmiana: (p: Projekt) => Projekt): void {
  const trwa = useProjekt.getState().gest === klucz && baza?.klucz === klucz;
  if (!trwa) baza = { klucz, projekt: useProjekt.getState().projekt };
  const { projekt } = baza!;
  zmienProjekt(() => zmiana(projekt), klucz);
}

/** Wycofuje rozpoczęte wpisywanie, jakby go nie było. Nie da się go ponowić. */
export function odwolajGest(): void {
  zakonczGest();
  cofnij();
  useProjekt.setState({ przyszlosc: [] });
}

/** Zmiana jednym kliknięciem, od razu osobny krok cofania. */
export function zmienRaz(zmiana: (p: Projekt) => Projekt): void {
  zakonczGest();
  zmienProjekt(zmiana);
}

/** Dodaje element i od razu go zaznacza, żeby jego dane były rozwinięte. */
export function dodaj(rodzaj: Zaznaczenie['rodzaj'], nowy: (p: Projekt) => { projekt: Projekt; id: string }): void {
  const { projekt, id } = nowy(useProjekt.getState().projekt);
  zmienRaz(() => projekt);
  zaznacz({ rodzaj, id });
}

const doZakresu = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);
const doCentymetra = (v: number): number => Math.round(v * 100) / 100;

/**
 * Podpora końcowa i obciążenia sięgające końca zostają na końcu. Pozostałe obciążenia i podpory nie zmieniają miejsca,
 * a te, które wypadłyby poza belkę, zatrzymują się na jej końcu. Zbrojenie zachowuje podział belki na strefy.
 */
export function zmienDlugosc(p: Projekt, nowa: number): Projekt {
  const L = p.belka.dlugosc;
  const naKoncu = (x: number) => zaokraglijX(x) >= zaokraglijX(L);
  const punkt = (x: number) => (naKoncu(x) ? nowa : Math.min(x, nowa));
  const strefa = <T extends { odX: number; doX: number }>(s: T): T => {
    const doX = naKoncu(s.doX) ? nowa : Math.max(doCentymetra((s.doX / L) * nowa), MIN_ODCINEK);
    return { ...s, doX, odX: Math.min(doCentymetra((s.odX / L) * nowa), doX - MIN_ODCINEK) };
  };
  const odcinek = <T extends { x1: number; x2: number }>(o: T): T => {
    const x2 = punkt(o.x2);
    return o.x1 <= x2 - MIN_ODCINEK ? { ...o, x2 } : { ...o, x2, x1: Math.max(x2 - (o.x2 - o.x1), 0) };
  };
  const podpory = p.belka.podpory.map((s) => ({ ...s, x: punkt(s.x) }));
  const ostatnia = p.belka.podpory.findIndex((s) => naKoncu(s.x));
  // Przegub poza skróconą belką niczego już nie łączy.
  const przeguby = p.belka.przeguby?.filter((g) => zaokraglijX(g.x) < zaokraglijX(nowa));
  return {
    ...p,
    belka: {
      ...p.belka,
      dlugosc: nowa,
      ...(przeguby && { przeguby }),
      // Dwie podpory w jednym miejscu to jedna podpora. Zostaje ta, która była na końcu.
      podpory: zLiterami(podpory.filter((s, i) => i === ostatnia
        || (podpory.findIndex((inna) => inna.x === s.x) === i && !(ostatnia >= 0 && s.x === nowa)))),
    },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map(strefa), strzemiona: p.zbrojenie.strzemiona.map(strefa) },
    obciazenia: p.obciazenia.map((o): Obciazenie => {
      switch (o.rodzaj) {
        case 'liniowe': return odcinek(o);
        case 'skrecajace_liniowe': return odcinek(o);
        case 'pojazd': return { ...o, x: Math.min(o.x, nowa) };
        case 'temperatura': return o;
        case 'sila':
        case 'moment':
        case 'skrecajacy': return { ...o, x: punkt(o.x) };
        default: return o satisfies never;
      }
    }),
  };
}

/** Ten sam obiekt bez jednego pola. Brak pola znaczy, że program przyjmuje wartość sam. */
export function bez<T extends object, K extends keyof T>(o: T, klucz: K): Omit<T, K> {
  const { [klucz]: _, ...reszta } = o;
  return reszta;
}

export const zmienBelke = (z: Partial<Projekt['belka']>) => (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, ...z } });
export const zmienZbrojenie = (z: Partial<Projekt['zbrojenie']>) => (p: Projekt): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, ...z } });

const podmien = <T extends { id: string }>(lista: T[], id: string, zmiana: (e: T) => T): T[] =>
  lista.map((e) => (e.id === id ? zmiana(e) : e));

export const zmienPodpore = (id: string, z: Partial<Podpora>) => (p: Projekt): Projekt => ({
  ...p, belka: { ...p.belka, podpory: podmien(p.belka.podpory, id, (s) => ({ ...s, ...z })) },
});
export const zmienPrety = (id: string, z: Partial<GrupaPretow>) => (p: Projekt): Projekt => ({
  ...p, zbrojenie: { ...p.zbrojenie, prety: podmien(p.zbrojenie.prety, id, (g) => ({ ...g, ...z })) },
});
export const zmienStrzemiona = (id: string, z: Partial<StrefaStrzemion>) => (p: Projekt): Projekt => ({
  ...p, zbrojenie: { ...p.zbrojenie, strzemiona: podmien(p.zbrojenie.strzemiona, id, (s) => ({ ...s, ...z })) },
});
/** Rodzaj obciążenia się nie zmienia, więc wycinek pól zawsze pasuje do elementu, który je podał. */
export const zmienObciazenie = <T extends Obciazenie>(o: T, z: Partial<Omit<T, 'id' | 'rodzaj'>>) => (p: Projekt): Projekt => ({
  ...p, obciazenia: podmien(p.obciazenia, o.id, (e) => ({ ...e, ...z })),
});

/** Strop, z którego zebrano to obciążenie. */
export const stropObciazenia = (o: Obciazenie | undefined): Strop | null => (o?.rodzaj === 'liniowe' ? o.zeStropu?.strop ?? null : null);

/**
 * Obciążenie, które podpisu nie dostaje, bo opisuje je podpis obok. Strop trapezowy to na belce trójkąt, prostokąt i trójkąt, a dla
 * użytkownika jedna rzecz, więc podpis ma tylko ta część, w której wartość jest największa, a z równych najdłuższa.
 */
export function bezPodpisu(obciazenia: readonly Obciazenie[]): ReadonlySet<string> {
  const czesci = new Map<string, Extract<Obciazenie, { rodzaj: 'liniowe' }>[]>();
  for (const o of obciazenia) {
    if (o.rodzaj !== 'liniowe' || !o.zeStropu) continue;
    const klucz = `${o.zeStropu.strop.id}:${o.zeStropu.czesc}`;
    czesci.set(klucz, [...(czesci.get(klucz) ?? []), o]);
  }
  const waga = (o: { x1: number; x2: number; q1: number; q2: number }) => Math.min(Math.abs(o.q1), Math.abs(o.q2)) * 1e3 + Math.max(Math.abs(o.q1), Math.abs(o.q2)) + (o.x2 - o.x1) * 1e-3;
  return new Set([...czesci.values()].flatMap((lista) => {
    const glowna = lista.reduce((a, b) => (waga(b) > waga(a) ? b : a));
    return lista.filter((o) => o !== glowna).map((o) => o.id);
  }));
}

/** Najmniejszy wolny numer, na przykład `sila-3`. */
export function wolnyId(zajete: readonly { id: string }[], przedrostek: string): { id: string; nr: number } {
  const uzyte = new Set(zajete.map((e) => e.id));
  let nr = 1;
  while (uzyte.has(`${przedrostek}-${nr}`)) nr++;
  return { id: `${przedrostek}-${nr}`, nr };
}

export const NAZWA_RODZAJU: Record<RodzajObciazenia, string> = {
  sila: 'Siła',
  liniowe: 'Obciążenie rozłożone',
  moment: 'Moment zginający',
  skrecajacy: 'Moment skręcający',
  skrecajace_liniowe: 'Skręcanie rozłożone',
  pojazd: 'Pojazd',
  temperatura: 'Różnica temperatur',
};

export function dodajObciazenie(p: Projekt, rodzaj: RodzajObciazenia, x: number): { projekt: Projekt; id: string } {
  const L = p.belka.dlugosc;
  const { id, nr } = wolnyId(p.obciazenia, rodzaj);
  const wspolne = { id, nazwa: `${NAZWA_RODZAJU[rodzaj]} ${nr}`, dzialanie: 'A' } as const;
  const miejsce = doZakresu(doCentymetra(x), 0, L);
  const nowe = ((): Obciazenie => {
    switch (rodzaj) {
      case 'sila': return { ...wspolne, rodzaj, x: miejsce, P: 10, mimosrod: 0 };
      case 'liniowe': return { ...wspolne, rodzaj, x1: 0, x2: L, q1: 5, q2: 5, mimosrod: 0 };
      case 'moment': return { ...wspolne, rodzaj, x: miejsce, M: 10 };
      case 'skrecajacy': return { ...wspolne, rodzaj, x: miejsce, T: 5 };
      case 'skrecajace_liniowe': return { ...wspolne, rodzaj, x1: 0, x2: L, t1: 1, t2: 1 };
      case 'pojazd':
        return { ...wspolne, rodzaj, dzialanie: 'F', x: 0, osie: [{ dx: 0, P: 10 }, { dx: 2.5, P: 20 }], przejazd: true };
      case 'temperatura': return { ...wspolne, rodzaj, dzialanie: 'temperatura', roznica: 10 };
      default: return rodzaj satisfies never;
    }
  })();
  return { projekt: { ...p, obciazenia: [...p.obciazenia, nowe] }, id };
}

export function dodajPrety(p: Projekt): { projekt: Projekt; id: string } {
  const { prety } = p.zbrojenie;
  const { id } = wolnyId(prety, 'prety');
  const srednica = prety.find((g) => g.polozenie === 'dol')?.srednica ?? 16;
  const nowa: GrupaPretow = { id, polozenie: 'dol', warstwa: 1, liczba: 2, srednica, odX: 0, doX: p.belka.dlugosc };
  return { projekt: { ...p, zbrojenie: { ...p.zbrojenie, prety: [...prety, nowa] } }, id };
}

/** Nowa strefa wypełnia pierwszą lukę bez strzemion, a gdy luki nie ma, dzieli najdłuższą strefę na pół. */
export function dodajStrzemiona(p: Projekt): { projekt: Projekt; id: string } {
  const L = p.belka.dlugosc;
  const { strzemiona } = p.zbrojenie;
  const { id } = wolnyId(strzemiona, 'strefa');
  const kolejno = [...strzemiona].sort((a, b) => a.odX - b.odX);
  const zZestawu = (nowe: StrefaStrzemion[]) => ({ projekt: { ...p, zbrojenie: { ...p.zbrojenie, strzemiona: nowe } }, id });
  const wzor = kolejno[0] ?? { srednica: 8, ramiona: 2, rozstaw: 200 };

  let koniec = 0;
  for (const nastepna of [...kolejno.map((s) => ({ od: s.odX, do: s.doX })), { od: L, do: L }]) {
    if (nastepna.od - koniec >= MIN_ODCINEK) {
      const { srednica, ramiona, rozstaw } = wzor;
      return zZestawu([...strzemiona, { id, odX: koniec, doX: nastepna.od, srednica, ramiona, rozstaw }]);
    }
    koniec = Math.max(koniec, nastepna.do);
  }
  const dzielona = kolejno.reduce((a, b) => (b.doX - b.odX > a.doX - a.odX ? b : a));
  const srodek = doCentymetra((dzielona.odX + dzielona.doX) / 2);
  return zZestawu(strzemiona.flatMap((s) =>
    (s.id === dzielona.id ? [{ ...s, doX: srodek }, { ...s, id, odX: srodek }] : [s])));
}

/** Najmniejszy odstęp dwóch podpór, m. */
const MIN_ODSTEP_PODPOR = 0.1;

/** Między sąsiednimi podporami, więc podpory nigdy nie zamieniają się miejscami, a ich litery idą od lewej. */
export function zakresPodpory(p: Pick<Projekt, 'belka'>, id: string): { min: number; max: number } {
  const x = p.belka.podpory.find((s) => s.id === id)?.x ?? 0;
  const inne = p.belka.podpory.filter((s) => s.id !== id).map((s) => s.x);
  return {
    min: Math.max(0, ...inne.filter((v) => v < x).map((v) => doCentymetra(v + MIN_ODSTEP_PODPOR))),
    max: Math.min(p.belka.dlugosc, ...inne.filter((v) => v > x).map((v) => doCentymetra(v - MIN_ODSTEP_PODPOR))),
  };
}

/** Od lewej A, B, C. Te same litery są w danych, na schemacie, w notce i w zdaniach silnika. */
export const zLiterami = (podpory: readonly Podpora[]): Podpora[] =>
  [...podpory].sort((a, b) => a.x - b.x).map((s, i) => ({ ...s, id: String.fromCharCode(65 + i) }));

/** Nowa podpora staje w środku najdłuższego odcinka bez podpory. */
export function dodajPodpore(p: Projekt): { projekt: Projekt; id: string } {
  const L = p.belka.dlugosc;
  const { podpory } = p.belka;
  const miejsca = podpory.map((s) => s.x).sort((a, b) => a - b);
  const odcinki: { x: number; dl: number }[] = miejsca.slice(1).map((b, i) => ({ x: (miejsca[i]! + b) / 2, dl: b - miejsca[i]! }));
  // Wolny koniec podpieramy na samym końcu, a nie w połowie wspornika.
  odcinki.push({ x: 0, dl: miejsca[0]! * 2 }, { x: L, dl: (L - miejsca.at(-1)!) * 2 });
  const { x } = odcinki.reduce((a, b) => (b.dl > a.dl ? b : a));
  const nowa: Podpora = { id: 'nowa', x: doCentymetra(x), wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 };
  const nowe = zLiterami([...podpory, nowa]);
  return { projekt: { ...p, belka: { ...p.belka, podpory: nowe } }, id: nowe.find((s) => s.x === nowa.x)!.id };
}

/** Zwraca ten sam projekt, gdy nie ma czego usunąć. Ostatniej podpory nie usuwamy, bo belka by spadła. */
export function usun(p: Projekt, z: Zaznaczenie): Projekt {
  const pozostale = <T extends { id: string }>(lista: T[]): T[] => lista.filter((e) => e.id !== z.id);
  const zmieniony = ((): Projekt => {
    switch (z.rodzaj) {
      case 'obciazenie': {
        // Strop to jedna rzecz, choć belka dostaje z niego kilka obciążeń. Bez części z nich rachunek byłby fałszywy.
        const strop = stropObciazenia(p.obciazenia.find((o) => o.id === z.id));
        return { ...p, obciazenia: strop ? p.obciazenia.filter((o) => stropObciazenia(o)?.id !== strop.id) : pozostale(p.obciazenia) };
      }
      case 'prety': return { ...p, zbrojenie: { ...p.zbrojenie, prety: pozostale(p.zbrojenie.prety) } };
      case 'strzemiona': return { ...p, zbrojenie: { ...p.zbrojenie, strzemiona: pozostale(p.zbrojenie.strzemiona) } };
      case 'podpora': return p.belka.podpory.length > 1 ? { ...p, belka: { ...p.belka, podpory: zLiterami(pozostale(p.belka.podpory)) } } : p;
      default: return z satisfies never;
    }
  })();
  const ile = (q: Projekt) => q.obciazenia.length + q.zbrojenie.prety.length + q.zbrojenie.strzemiona.length + q.belka.podpory.length;
  return ile(zmieniony) === ile(p) ? p : zmieniony;
}
