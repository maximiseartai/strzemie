import { jestLiczba, type Json, type PolaJson } from '@strzemie/edycja/json';
import {
  wGranicach, zdanieGranicy,
  analizuj, nowaPodpora, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, rodzajPodpory, rodzajPrzegubu, sladObliczen, zapasBelki, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Obciazenie, type Projekt, type RodzajObciazenia, type WynikAnalizy,
} from '@strzemie/silnik';
import {
  dodajObciazenie, dodajPodpore, dodajPrety, dodajPrzegub, dodajStrzemiona, LIMITY, NAZWA_RODZAJU, popraw, ustawPodpore, ustawPrzegub, usun, zLiterami, zmienDlugosc, zmienPodpore, zmienPrzegub, type CzescBelki,
} from '@strzemie/edycja/belka';
import { ZASTRZEZENIE_BELKI } from '@strzemie/edycja/zastrzezenia';
import { ustawPole, type Surowe } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { nieLiczy, zaokraglij, wTekscie, zaokraglijWszystko, zdania, type Rachunek } from '../wspolne.ts';
import { jakoLiczba, jakoTekst, nieDodaje, dodana, type Czesc, type Dodane, type Edytor } from './typ.ts';
import { cudze, cytat, idy, zdanie } from '../zdanie.ts';

const RODZAJE_OBCIAZEN = Object.keys(NAZWA_RODZAJU) as RodzajObciazenia[];

const PODPORY = Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[];

const PRZEGUBY = Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[];

const DO_DODANIA = ['podpora', 'przegub', 'prety', 'strzemiona', 'obciazenie'] as const;

export function opisObciazenia(o: Obciazenie): string {
  const { id: _, zeStropu, ...pola } = o as typeof o & { zeStropu?: Json };

  return `obciążenie ${JSON.stringify(zaokraglijWszystko(pola))}${zeStropu ? ', zebrane ze stropu' : ''}`;
}

export function czesciBelki({ belka, zbrojenie, obciazenia }: Pick<Projekt, 'belka' | 'zbrojenie' | 'obciazenia'>): Czesc[] {
  return [
    ...belka.podpory.map((s) => ({ id: s.id, co: `podpora ${rodzajPodpory(s) ?? 'własna'}, x = ${wTekscie(s.x)} m, szerokość ${s.szerokosc} mm` })),
    ...(belka.przeguby ?? []).map((g) => ({ id: g.id, co: `przegub ${rodzajPrzegubu(g) ?? 'własny'}, x = ${wTekscie(g.x)} m` })),
    ...zbrojenie.prety.map((g) => ({ id: g.id, co: `pręty ${g.polozenie}, warstwa ${g.warstwa}, ${g.liczba} × ⌀${g.srednica}, od ${zaokraglij(g.odX)} do ${wTekscie(g.doX)} m` })),
    ...zbrojenie.strzemiona.map((s) => ({ id: s.id, co: `strzemiona ⌀${s.srednica} co ${s.rozstaw} mm, ramiona ${s.ramiona}, od ${zaokraglij(s.odX)} do ${wTekscie(s.doX)} m` })),
    ...obciazenia.map((o) => ({ id: o.id, co: opisObciazenia(o) })),
  ];
}

export const pretyBelki = ({ zbrojenie: { prety, strzemiona } }: Pick<Projekt, 'zbrojenie'>): string => [...prety.map((g) => `${g.polozenie} ${g.liczba}⌀${g.srednica}`), ...new Set(strzemiona.map((s) => `strzemiona ⌀${s.srednica} co ${s.rozstaw}`))].join(', ');

export function daneBelki(p: Projekt): PolaJson {
  const { przekroj, materialy, srodowisko, zbrojenie: { otulina, polki }, ciezarWlasny, pozar, belka: { podpory: _, przeguby: __, ...belka } } = p;

  return { nazwa: p.nazwa, belka, przekroj, materialy, srodowisko, zbrojenie: { otulina, ...(polki && { polki }) }, ciezarWlasny, ...(pozar && { pozar }) };
}

export const polaBelki = (p: Projekt): PolaJson => ({ ...p, dlugosc: p.belka.dlugosc });

export function rachunekBelki(w: WynikAnalizy): Rachunek {
  if (!w.ok) return nieLiczy([...zdania(w.uwagi), ...(w.mechanizm ? [`Pomoże jedna z poprawek, w zmien {co: popraw, nr}: ${w.mechanizm.poprawki.map((q, i) => `${i} = ${JSON.stringify(q)}`).join('; ')}`] : [])]);

  return { sprawdzenia: w.analiza.sprawdzenia, bledy: [], niesprawdzone: [], nieObejmuje: [ZASTRZEZENIE_BELKI], uwagi: w.analiza.uwagi, kroki: (id) => sladObliczen(w, id), zapas: () => {
    const { mnoznik, przyczyna } = zapasBelki(w);

    return { mnoznik, zrodlo: `potem wyczerpie się ${przyczyna ?? 'nośność'}` };
  } };
}

export function czescBelki({ belka, zbrojenie, obciazenia }: Pick<Projekt, 'belka' | 'zbrojenie' | 'obciazenia'>, id: string): CzescBelki | null {
  const jest = (lista: readonly { id: string }[] | undefined) => lista?.some((c) => c.id === id) ?? false;

  if (jest(obciazenia)) return { rodzaj: 'obciazenie', id };

  if (jest(zbrojenie.prety)) return { rodzaj: 'prety', id };

  if (jest(zbrojenie.strzemiona)) return { rodzaj: 'strzemiona', id };

  if (jest(belka.podpory)) return { rodzaj: 'podpora', id };

  return jest(belka.przeguby) ? { rodzaj: 'przegub', id } : null;
}

function naMiejsce(p: Projekt, po: Projekt, co: 'podpory' | 'przeguby', id: string, x: number): Projekt {
  const jest = po.belka[co]?.find((c) => c.id === id)?.x;

  if (jest === undefined) throw new BladNarzedzia(zdanie`Nie ma ${cudze(id)}. Są: ${idy((p.belka[co] ?? []).map((c) => c.id))}.`);

  if (Math.abs(jest - x) > 1e-3) throw new BladNarzedzia(zdanie`${cudze(id)} nie stanie w x = ${x} m, najbliżej ${jest} m. Nie mija sąsiedniej i nie wychodzi poza belkę.`);

  return po;
}

export function ustawWBelce(p: Projekt, kroki: readonly string[], wartosc: Json, gdzie: string): Projekt | Surowe {
  const [a, b, c, d] = kroki;

  if ((kroki.length === 1 && a === 'dlugosc') || (kroki.length === 2 && a === 'belka' && b === 'dlugosc')) {
    const nowa = jakoLiczba(wartosc, gdzie);

    if (!wGranicach('dlugoscBelki').safeParse(nowa).success) throw new BladNarzedzia(cytat(zdanieGranicy('dlugoscBelki')));

    return zmienDlugosc(p, nowa);
  }

  if (a === 'belka' && b === 'podpory' && c !== undefined && kroki.length === 4) {
    if (d === 'x') return naMiejsce(p, ustawPodpore(p, c, jakoLiczba(wartosc, gdzie)), 'podpory', c, wartosc as number);

    if (d === 'rodzaj') return zmienPodpore(c, { wiezy: RODZAJE_PODPOR[jakoTekst(wartosc, gdzie, PODPORY)].wiezy })(p);
  }

  if (a === 'belka' && b === 'przeguby' && c !== undefined && kroki.length === 4) {
    if (d === 'x') return naMiejsce(p, ustawPrzegub(p, c, jakoLiczba(wartosc, gdzie)), 'przeguby', c, wartosc as number);

    if (d === 'rodzaj') return zmienPrzegub(c, { zwalnia: { ...RODZAJE_PRZEGUBOW[jakoTekst(wartosc, gdzie, PRZEGUBY)].zwalnia } })(p);
  }

  return ustawPole(p, kroki, wartosc);
}

const pelna = (p: Projekt, ile: number, limit: number, co: string): void => {
  if (ile >= limit) throw new BladNarzedzia(zdanie`Belka ma już ${ile} (${cudze(co)}), więcej się nie da.`);
};

function dopisz<T extends { id: string }>(lista: readonly T[], id: string, dane: PolaJson): T[] {
  const { id: _, ...pola } = dane;

  return lista.map((e) => (e.id === id ? { ...e, ...pola } : e));
}

export function dodajDoBelki(p: Projekt, rodzaj: string, dane: PolaJson): Dodane<Projekt> {
  const { x, rodzaj: odmiana } = dane;

  switch (rodzaj) {
    case 'podpora': {
      pelna(p, p.belka.podpory.length, LIMITY.podpory, 'podpór');
      const { x: _, rodzaj: __, ...pola } = dane;

      let { projekt, id } = x === undefined ? dodajPodpore(p) : (() => {
        const miejsce = jakoLiczba(x, 'x');

        if (miejsce < 0 || miejsce > p.belka.dlugosc) throw new BladNarzedzia(zdanie`Podpora musi stać na belce, od 0 do ${p.belka.dlugosc} m.`);
        const podpory = zLiterami([...p.belka.podpory, nowaPodpora('nowa', miejsce)]);

        return { projekt: { ...p, belka: { ...p.belka, podpory } }, id: podpory.find((s) => s.x === miejsce)!.id };
      })();

      if (odmiana !== undefined) projekt = zmienPodpore(id, { wiezy: RODZAJE_PODPOR[jakoTekst(odmiana, 'rodzaj', PODPORY)].wiezy })(projekt);

      return dodana({ ...projekt, belka: { ...projekt.belka, podpory: dopisz(projekt.belka.podpory, id, pola) } }, id);
    }

    case 'przegub': {
      pelna(p, p.belka.przeguby?.length ?? 0, LIMITY.przeguby, 'przegubów');
      const { projekt, id } = dodajPrzegub(p, x === undefined ? undefined : jakoLiczba(x, 'x'));

      return dodana(odmiana === undefined ? projekt : zmienPrzegub(id, { zwalnia: { ...RODZAJE_PRZEGUBOW[jakoTekst(odmiana, 'rodzaj', PRZEGUBY)].zwalnia } })(projekt), id);
    }

    case 'prety': {
      pelna(p, p.zbrojenie.prety.length, LIMITY.prety, 'grup prętów');
      const { projekt, id } = dodajPrety(p);

      return dodana({ ...projekt, zbrojenie: { ...projekt.zbrojenie, prety: dopisz(projekt.zbrojenie.prety, id, dane) } }, id);
    }

    case 'strzemiona': {
      pelna(p, p.zbrojenie.strzemiona.length, LIMITY.strzemiona, 'stref strzemion');
      const { projekt, id } = dodajStrzemiona(p);

      return dodana({ ...projekt, zbrojenie: { ...projekt.zbrojenie, strzemiona: dopisz(projekt.zbrojenie.strzemiona, id, dane) } }, id);
    }

    case 'obciazenie': {
      pelna(p, p.obciazenia.length, LIMITY.obciazenia, 'obciążeń');
      const { projekt, id } = dodajObciazenie(p, jakoTekst(odmiana, 'dane.rodzaj', RODZAJE_OBCIAZEN), jestLiczba(x) ? x : p.belka.dlugosc / 2);

      return dodana({ ...projekt, obciazenia: dopisz(projekt.obciazenia, id, dane) }, id);
    }

    default: return nieDodaje('Belka', DO_DODANIA)(rodzaj);
  }
}

export function usunZBelki(p: Projekt, id: string): Projekt {
  const czesc = czescBelki(p, id);

  if (!czesc) throw new BladNarzedzia(zdanie`Nie ma części ${cudze(id)}. Są: ${idy(czesciBelki(p).map((c) => c.id))}.`);
  const po = usun(p, czesc);

  if (po === p) throw new BladNarzedzia(zdanie`Ostatniej podpory się nie usuwa, bo belka by spadła.`);

  return po;
}

export function poprawBelke(p: Projekt, w: WynikAnalizy, nr: number): Projekt {
  if (w.ok || !w.mechanizm) throw new BladNarzedzia(zdanie`Ta belka stoi, więc nie ma czego poprawiać.`);
  const poprawka = w.mechanizm.poprawki[nr];

  if (!poprawka) throw new BladNarzedzia(zdanie`Nie ma poprawki ${nr}. Są od 0 do ${w.mechanizm.poprawki.length - 1}.`);

  return popraw(p, poprawka);
}

export const edytorBelki: Edytor<Projekt> = {
  co: 'belka',
  dane: daneBelki,
  pola: polaBelki,
  czesci: czesciBelki,
  rachunek: (p) => rachunekBelki(analizuj(p)),
  ustaw: ustawWBelce,
  dodaj: dodajDoBelki,
  usun: usunZBelki,
  popraw: (p, nr) => poprawBelke(p, analizuj(p), nr),
  belka: (projekt) => ({ projekt, wynik: analizuj(projekt) }),
};
