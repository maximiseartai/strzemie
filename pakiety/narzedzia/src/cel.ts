import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Teczka } from '@strzemie/strop';
import type { ElementStopa, Uklad } from '@strzemie/uklady';
import { wczytajTresc, type Tresc } from '@strzemie/dokumenty';
import { daSieOtworzycSlup, ID_SLUPA } from '@strzemie/edycja/slup';
import { daSieOtworzyc, rygielRamy } from '@strzemie/edycja/rygiel';
import { analizuj, zProjekt, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { ZodError } from 'zod';
import { idStopy } from './okno.ts';
import { edytorBelki, polaBelki, poprawBelke, rachunekBelki } from './rodzaje/belka.ts';
import { edytorPowierzchni } from './rodzaje/powierzchnia.ts';
import { edytorSlupa } from './rodzaje/slup.ts';
import { edytorStopy } from './rodzaje/stopa.ts';
import { edytorElementu, edytorStropu, elementStropu } from './rodzaje/strop.ts';
import type { Belka, Czesc, Edytor } from './rodzaje/typ.ts';
import { OPISY, RODZAJE_OPISU, type RodzajOpisu } from './rodzaje/schematy.ts';
import { edytorUkladu, zZelbetu } from './rodzaje/uklad.ts';
import { bezObcychPol, jestSurowe, krokiSciezki, przyjmij } from './sciezka.ts';
import { BladNarzedzia, opisBledow } from './typ.ts';
import type { Liczba, Rachunek } from './wspolne.ts';

export type RodzajDokumentu = 'belka' | 'konstrukcja' | 'słup' | 'stopa' | 'strop' | 'ściana' | 'płyta';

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

  return jestSamymSlupem(t) ? 'słup' : jestStopa(t) ? 'stopa' : 'konstrukcja';
}

export interface Cel {
  rodzaj: RodzajDokumentu;
  co: string;
  tresc: Tresc;
  elementy: readonly string[];
  dane(): Record<string, unknown>;
  czesci(): Czesc[];
  rachunek(): Rachunek;
  liczby(): Liczba[];
  belka(): Belka;
  ustaw(gdzie: string, wartosc: unknown): Tresc;
  dodaj(rodzaj: string, dane: Record<string, unknown>): { tresc: Tresc; id: string };
  usun(id: string): Tresc;
  popraw(nr: number): Tresc;
  pola(): Record<string, unknown>;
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
    rachunek: (u) => rachunekBelki(analiza(u).wynik),
    ustaw: (u, kroki, wartosc, gdzie) => {
      if (kroki[0] === 'dlugosc' || (kroki[0] === 'belka' && (kroki[1] === 'dlugosc' || kroki[1] === 'podpory'))) throw new BladNarzedzia('Długość i podpory rygla należą do ramy: ustaw węzeł albo prety.<id>.dlugosc bez pola element.');

      return zmien(u, (p) => {
        const w = edytorBelki.ustaw(p, kroki, wartosc, gdzie);

        return jestSurowe(w) ? przyjmij(w, zProjekt) : w;
      });
    },
    dodaj: (u, rodzaj, dane) => {
      if (rodzaj === 'podpora' || rodzaj === 'przegub') throw new BladNarzedzia('Podpory i przeguby rygla należą do ramy: dodaj je bez pola element.');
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

function sprawdzone(o: RodzajOpisu, rodzaj: string, dane: Record<string, unknown>): Record<string, unknown> {
  const { dodawane } = OPISY[o];
  const schemat = Object.hasOwn(dodawane, rodzaj) ? dodawane[rodzaj] : undefined;

  if (!schemat) throw new BladNarzedzia(`${o} nie przyjmuje „${rodzaj}”. Można dodać: ${Object.keys(dodawane).join(', ')}.`);
  const w = schemat.safeParse(dane);

  if (!w.success) throw new BladNarzedzia(`Nic nie zmieniono. Dodawane „${rodzaj}” jest złe: ${opisBledow(w.error)} Pola podaje opis z czego: ${o} i dodaj: ${rodzaj}.`);

  return dane;
}

function zwiaz<D extends Tresc>(e: Edytor<D>, d: D, rodzaj: RodzajDokumentu, elementy: readonly string[]): Cel {
  return {
    rodzaj, co: e.co, tresc: d, elementy, dane: () => e.dane(d), czesci: () => e.czesci(d), rachunek: () => e.rachunek(d), liczby: () => e.liczby?.(d) ?? [],
    belka: () => {
      if (!e.belka) throw new BladNarzedzia(`To pytanie dotyczy belki, a wybrany jest ${e.co}.${elementy.length > 0 ? ` Podaj element: ${elementy.join(', ')}.` : ''}`);

      return e.belka(d);
    },
    ustaw: (gdzie, wartosc) => {
      const w = e.ustaw(d, krokiSciezki(gdzie), wartosc, gdzie);

      return poprawnaTresc(jestSurowe(w) ? w.surowe : w);
    },
    dodaj: (co, dane) => {
      const s = e.dodaj(d, co, sprawdzone(opisDla(rodzaj, e.co), co, dane));

      return { tresc: poprawnaTresc(s.d), id: s.id };
    },
    usun: (id) => poprawnaTresc(e.usun(d, id)),
    popraw: (nr) => {
      if (!e.popraw) throw new BladNarzedzia('Poprawki są tylko dla belki i konstrukcji, która nie stoi.');

      return poprawnaTresc(e.popraw(d, nr));
    },
    pola: () => (e.pola ?? e.dane)(d),
  };
}

export function cel(t: Tresc, element?: string): Cel {
  const rodzaj = rodzajDokumentu(t);

  if (jestStropem(t)) {
    const elementy = t.elementy.map((e) => e.id);

    if (element === undefined) return zwiaz(edytorStropu, t, rodzaj, elementy);
    elementStropu(t, element);

    return zwiaz(edytorElementu(element), t, rodzaj, elementy);
  }

  if (jestUkladem(t)) {
    if (rodzaj === 'słup') return zwiaz(edytorSlupa(ID_SLUPA, true), t, rodzaj, []);

    if (rodzaj === 'stopa') return zwiaz(edytorStopy(null), t, rodzaj, []);
    const elementy = [...zZelbetu(t).map((p) => p.id), ...stopy(t).map((e) => idStopy(e.wezel))];

    if (element === undefined) return zwiaz(edytorUkladu, t, rodzaj, elementy);
    const pod = stopaRamy(t, element);

    if (pod) return zwiaz(edytorStopy(pod.wezel), t, rodzaj, elementy);
    const pret = t.prety.find((p) => p.id === element);

    if (pret && daSieOtworzycSlup(t, pret)) return zwiaz(edytorSlupa(element, false), t, rodzaj, elementy);

    if (pret && daSieOtworzyc(t, pret)) return zwiaz(edytorRygla(element), t, rodzaj, elementy);
    throw new BladNarzedzia(`Element „${element}” nie jest żelbetowym ryglem, słupem ani stopą. Są: ${elementy.join(', ') || 'żadne'}.`);
  }

  if (element !== undefined) throw new BladNarzedzia(`${rodzaj} nie ma elementów, pomiń pole element.`);

  return jestPowierzchnia(t) ? zwiaz(edytorPowierzchni, t, rodzaj, []) : zwiaz(edytorBelki, t, rodzaj, []);
}

export function poprawnaTresc(t: unknown): Tresc {
  let przyjeta: Tresc;

  try {
    przyjeta = wczytajTresc(t);
  } catch (e) {
    if (e instanceof ZodError) throw new BladNarzedzia(`Nic nie zmieniono. ${opisBledow(e)}`);
    throw new BladNarzedzia(e instanceof Error ? e.message : 'To nie jest dokument Strzemienia.');
  }

  bezObcychPol(t, przyjeta);

  return przyjeta;
}
