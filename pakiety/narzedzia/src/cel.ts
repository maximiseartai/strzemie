import { poprawnaTresc } from './czytnik.ts';
import { type Json, type PolaJson } from '@strzemie/edycja/json';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Teczka } from '@strzemie/strop';
import type { ElementStopa, Uklad } from '@strzemie/uklady';
import type { Tresc } from '@strzemie/dokumenty';
import { daSieOtworzycSlup, ID_SLUPA } from '@strzemie/edycja/slup';
import { daSieOtworzyc, rygielRamy } from '@strzemie/edycja/rygiel';
import { jestSamaBelkaStalowa } from '@strzemie/edycja/rodzaj-ukladu';
import { przeliczStropyRamy } from '@strzemie/edycja/warstwy-rygla';
import { analizuj, zProjekt, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { idStopy } from './okno.ts';
import { edytorBelki, polaBelki, poprawBelke } from './rodzaje/belka.ts';
import { edytorBelkiStalowej } from './rodzaje/belka-stalowa.ts';
import { edytorPowierzchni } from './rodzaje/powierzchnia.ts';
import { edytorSlupa } from './rodzaje/slup.ts';
import { edytorStopy } from './rodzaje/stopa.ts';
import { edytorElementu, edytorStropu, elementStropu } from './rodzaje/strop.ts';
import type { Belka, Czesc, Edytor, Statecznosc } from './rodzaje/typ.ts';
import { OPISY, RODZAJE_OPISU, type RodzajOpisu } from './rodzaje/schematy.ts';
import { edytorUkladu, rachunekPreta, zZelbetu } from './rodzaje/uklad.ts';
import { czemuPusto } from './pusty.ts';
import { jestSurowe, krokiSciezki, przyjmij } from './sciezka.ts';
import { BladNarzedzia, opisBledow } from './typ.ts';
import { nieLiczy, type Liczba, type Rachunek } from './wspolne.ts';
import { cudze, idy, zdanie } from './zdanie.ts';

export type RodzajDokumentu = 'belka' | 'belka stalowa' | 'konstrukcja' | 'słup' | 'stopa' | 'strop' | 'ściana' | 'płyta';

export const jestUkladem = (t: Tresc): t is Uklad => 'rodzaj' in t && t.rodzaj === 'uklad';

export const jestStropem = (t: Tresc): t is Teczka => 'rodzaj' in t && t.rodzaj === 'teczka';

export const jestPowierzchnia = (t: Tresc): t is Powierzchnia => 'rodzaj' in t && t.rodzaj === 'powierzchnia';

export const jestBelka = (t: Tresc): t is Projekt => !('rodzaj' in t);

export const jestSamymSlupem = ({ prety, elementy }: Uklad): boolean => prety.length === 1 && prety[0]!.id === ID_SLUPA && elementy?.[0]?.rodzaj === 'slup';

const stopy = (u: Uklad): ElementStopa[] => (u.elementy ?? []).filter((e) => e.rodzaj === 'stopa');

export const jestStopa = (u: Uklad): boolean => u.prety.length === 1 && !u.obwiednia && stopy(u).length > 0;

export const stopaRamy = (u: Uklad, element: string): ElementStopa | undefined => stopy(u).find((e) => idStopy(e.wezel) === element);

export function rodzajDokumentu(t: Tresc): RodzajDokumentu {
  if (jestBelka(t)) return 'belka';

  if (jestStropem(t)) return 'strop';

  if (jestPowierzchnia(t)) return t.praca === 'tarcza' ? 'ściana' : 'płyta';

  if (jestSamaBelkaStalowa(t)) return 'belka stalowa';

  return jestSamymSlupem(t) ? 'słup' : jestStopa(t) ? 'stopa' : 'konstrukcja';
}

export interface Cel {
  rodzaj: RodzajDokumentu;
  co: string;
  tresc: Tresc;
  elementy: readonly string[];
  dane(): PolaJson;
  czesci(): Czesc[];
  rachunek(): Rachunek;
  liczby(): Liczba[];
  belka(): Belka;
  sily(x: number | undefined): Liczba[] | null;
  statecznosc(): Statecznosc;
  ustaw(gdzie: string, wartosc: Json): Tresc;
  dodaj(rodzaj: string, dane: PolaJson): { tresc: Tresc; id: string };
  usun(id: string): Tresc;
  popraw(nr: number): Tresc;
  pola(): PolaJson;
}

const edytorRygla = (id: string): Edytor<Uklad> => {
  const analiza = (u: Uklad): Belka => {
    const r = rygielRamy(u, id);
    const wynik: WynikAnalizy = r.popraw(analizuj(r.poczatek, undefined, r.sily(r.poczatek) ?? undefined));

    return { projekt: r.poczatek, wynik };
  };

  const zmien = (u: Uklad, f: (p: Projekt) => Projekt): Uklad => {
    const r = rygielRamy(u, id);

    return r.doUkladu(f(r.poczatek));
  };

  return {
    co: 'rygiel ramy',
    dane: (u) => ({ element: id, ...edytorBelki.dane(rygielRamy(u, id).poczatek) }),
    pola: (u) => polaBelki(rygielRamy(u, id).poczatek),
    czesci: (u) => edytorBelki.czesci(rygielRamy(u, id).poczatek).map((c) => (c.id.startsWith('z-ramy-') ? { ...c, co: `${c.co}, z ramy, nie zmienia się tutaj` } : c)),
    rachunek: (u) => rachunekPreta(u, id),
    ustaw: (u, kroki, wartosc, gdzie) => {
      if (kroki[0] === 'dlugosc' || (kroki[0] === 'belka' && (kroki[1] === 'dlugosc' || kroki[1] === 'podpory'))) throw new BladNarzedzia(zdanie`Długość i podpory rygla należą do ramy: ustaw węzeł albo prety.<id>.dlugosc bez pola element.`);

      return zmien(u, (p) => {
        const w = edytorBelki.ustaw(p, kroki, wartosc, gdzie);

        return jestSurowe(w) ? przyjmij(w, zProjekt) : w;
      });
    },
    dodaj: (u, rodzaj, dane) => {
      if (rodzaj === 'podpora' || rodzaj === 'przegub') throw new BladNarzedzia(zdanie`Podpory i przeguby rygla należą do ramy: dodaj je bez pola element.`);
      let nowe = '';

      const d = zmien(u, (p) => {
        const s = edytorBelki.dodaj(p, rodzaj, dane);
        nowe = s.id;

        return s.d;
      });

      return { d, id: nowe };
    },
    usun: (u, czesc) => zmien(u, (p) => edytorBelki.usun(p, czesc)),
    popraw: (u, nr) => zmien(u, (p) => poprawBelke(p, analiza(u).wynik, nr)),
    belka: analiza,
  };
};

const jestOpisany = (v: string): v is RodzajOpisu => (RODZAJE_OPISU as readonly string[]).includes(v);

const opisDla = (rodzaj: RodzajDokumentu, co: string): RodzajOpisu => (jestOpisany(co) ? co : co === 'rygiel ramy' || co === 'element stropu' ? 'belka' : rodzaj);

function sprawdzone(o: RodzajOpisu, rodzaj: string, dane: PolaJson): PolaJson {
  const { dodawane } = OPISY[o];
  const schemat = Object.hasOwn(dodawane, rodzaj) ? dodawane[rodzaj] : undefined;

  if (Object.keys(dodawane).length === 0) throw new BladNarzedzia(zdanie`${o} ma tylko pola do ustawienia, niczego się do niej nie dodaje. Pola podaje opis z czego: ${o}.`);

  if (!schemat) throw new BladNarzedzia(zdanie`${o} nie przyjmuje ${cudze(rodzaj)}. Można dodać: ${idy(Object.keys(dodawane))}.`);
  const w = schemat.safeParse(dane);

  if (!w.success) throw new BladNarzedzia(zdanie`Nic nie zmieniono. Dodawane ${cudze(rodzaj)} jest złe: ${opisBledow(w.error)} Pola podaje opis z czego: ${o} i dodaj: ${cudze(rodzaj)}.`);

  return dane;
}

function jakPoZmianieWOknie(przed: Tresc, zmieniona: Json): Tresc {
  const po = poprawnaTresc(zmieniona);

  return jestUkladem(przed) && jestUkladem(po) ? przeliczStropyRamy(po, przed) : po;
}

function zwiaz<D extends Tresc>(e: Edytor<D>, d: D, rodzaj: RodzajDokumentu, elementy: readonly string[]): Cel {
  const pusto = czemuPusto(d);

  return {
    rodzaj, co: e.co, tresc: d, elementy, dane: () => e.dane(d), czesci: () => e.czesci(d), rachunek: () => (pusto === null ? e.rachunek(d) : nieLiczy([pusto])), liczby: () => (pusto === null ? e.liczby?.(d) ?? [] : []),
    sily: (x) => e.sily?.(d, x) ?? null,
    statecznosc: () => {
      if (!e.statecznosc) throw new BladNarzedzia(zdanie`Stateczność liczy się dla konstrukcji z prętów i dla słupa, a wybrany jest ${cudze(e.co)}.${rodzaj === 'konstrukcja' ? ' Pomiń pole element.' : rodzaj === 'strop' ? ' Podaj element, który jest słupem.' : ''}`);

      return e.statecznosc(d);
    },
    belka: () => {
      if (!e.belka) throw new BladNarzedzia(zdanie`To pytanie dotyczy belki żelbetowej, a wybrany jest ${cudze(e.co)}.${elementy.length > 0 ? zdanie` Podaj element: ${idy(elementy)}.` : ''}`);

      return e.belka(d);
    },
    ustaw: (gdzie, wartosc) => {
      const w = e.ustaw(d, krokiSciezki(gdzie), wartosc, gdzie);

      return jakPoZmianieWOknie(d, jestSurowe(w) ? w.surowe : w);
    },
    dodaj: (co, dane) => {
      const s = e.dodaj(d, co, sprawdzone(opisDla(rodzaj, e.co), co, dane));

      return { tresc: jakPoZmianieWOknie(d, s.d), id: s.id };
    },
    usun: (id) => jakPoZmianieWOknie(d, e.usun(d, id)),
    popraw: (nr) => {
      if (!e.popraw) throw new BladNarzedzia(zdanie`Poprawki są tylko dla belki i konstrukcji, która nie stoi.`);

      return jakPoZmianieWOknie(d, e.popraw(d, nr));
    },
    pola: () => (e.pola ?? e.dane)(d),
  };
}

const BEZ_ELEMENTOW: ReadonlySet<RodzajDokumentu> = new Set<RodzajDokumentu>(['belka', 'belka stalowa', 'słup', 'stopa', 'ściana', 'płyta']);

export function cel(t: Tresc, element?: string): Cel {
  const rodzaj = rodzajDokumentu(t);

  if (element !== undefined && BEZ_ELEMENTOW.has(rodzaj)) throw new BladNarzedzia(zdanie`${rodzaj} nie ma elementów, pomiń pole element.`);

  if (jestStropem(t)) {
    const elementy = t.elementy.map((e) => e.id);

    if (element === undefined) return zwiaz(edytorStropu, t, rodzaj, elementy);
    elementStropu(t, element);

    return zwiaz(edytorElementu(element), t, rodzaj, elementy);
  }

  if (jestUkladem(t)) {
    if (rodzaj === 'belka stalowa') return zwiaz(edytorBelkiStalowej, t, rodzaj, []);

    if (rodzaj === 'słup') return zwiaz(edytorSlupa(ID_SLUPA, true), t, rodzaj, []);

    if (rodzaj === 'stopa') return zwiaz(edytorStopy(null), t, rodzaj, []);
    const elementy = [...zZelbetu(t).map((p) => p.id), ...stopy(t).map((e) => idStopy(e.wezel))];

    if (element === undefined) return zwiaz(edytorUkladu, t, rodzaj, elementy);
    const pod = stopaRamy(t, element);

    if (pod) return zwiaz(edytorStopy(pod.wezel), t, rodzaj, elementy);
    const pret = t.prety.find((p) => p.id === element);

    if (pret && daSieOtworzycSlup(t, pret)) return zwiaz(edytorSlupa(element, false), t, rodzaj, elementy);

    if (pret && daSieOtworzyc(t, pret)) return zwiaz(edytorRygla(element), t, rodzaj, elementy);
    throw new BladNarzedzia(zdanie`Element ${cudze(element)} nie jest żelbetowym ryglem, słupem ani stopą. Są: ${idy(elementy)}.`);
  }

  return jestPowierzchnia(t) ? zwiaz(edytorPowierzchni, t, rodzaj, []) : zwiaz(edytorBelki, t, rodzaj, []);
}
