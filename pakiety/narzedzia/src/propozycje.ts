import type { Tresc } from '@strzemie/dokumenty';
import { dobierzPretyStopy, dobierzStope, dobierzZbrojenie, type DaneStopy, type Projekt } from '@strzemie/silnik';
import { najlzejszyProfil, ustawProfilBelki, wynikBelkiStalowej } from '@strzemie/edycja/belka-stalowa';
import { opisPretow, zmienZbrojenie, zSlupem } from '@strzemie/edycja/slup';
import { modelStopy, wysokosc } from '@strzemie/edycja/stopa';
import { naProjekt } from '@strzemie/edycja/znajdz/projekt';
import { ocen } from '@strzemie/edycja/znajdz/projekt';
import { ilePrzekrojow, przejrzyj } from '@strzemie/edycja/znajdz/siatka';
import { BEZ_OGRANICZEN, CENY_PRZYKLADOWE, najlepsze, punkty, type Kryterium } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import { ID_SLUPA } from '@strzemie/edycja/slup';
import { dobierzStrop, nazwaElementu } from '@strzemie/strop';
import { dobierzZbrojenieSlupa, policzSlupUkladu, policzStopeUkladu, type Uklad } from '@strzemie/uklady';
import { pretyBelki } from './rodzaje/belka.ts';
import { stopaPoNazwie } from '@strzemie/edycja/nazwy';
import { pretyZNazwy } from './rodzaje/prety-z-nazwy.ts';
import { cel, jestBelka, jestStropem, jestUkladem, type Cel } from './cel.ts';
import { BladNarzedzia } from './typ.ts';
import { liczba, type Liczba } from './wspolne.ts';
import { cudze, cytat, idy, zdanie, zUwag } from './zdanie.ts';

export const DO_DOBRANIA = ['zbrojenie', 'wymiary'] as const;

export type CoDobrac = (typeof DO_DOBRANIA)[number];

export interface Propozycja {
  tresc: Tresc;
  doInnej?(t: Tresc): Tresc;
  opis: string;
  zmiany: string[];
  liczby: Liczba[];
}

const NAJWIECEJ = 3;

const opisWymiarow = ({ przekroj, materialy, zbrojenie }: Projekt): string => `${JSON.stringify(przekroj)}, ${materialy.beton}, ${pretyBelki({ zbrojenie })}`;

function zbrojenieBelki(p: Projekt): Propozycja[] {
  const { propozycje, przekroczone } = dobierzZbrojenie(p);

  if (propozycje.length === 0) throw new BladNarzedzia(przekroczone.length === 0 ? zdanie`Belka spełnia warunki, więc silnik nie ma czego poprawiać. Tańszej szukaj przez dobierz z czego: wymiary.` : zdanie`Silnik nie znalazł zbrojenia, które by wystarczyło. Zmień wymiary albo beton.`);

  return propozycje.map((q) => ({
    tresc: q.projekt, opis: q.zdanie, zmiany: q.zmiany.map((z) => z.opis),
    liczby: [liczba('stal przed', q.stal.przed, 'kg', 'wykaz stali'), liczba('stal po', q.stal.po, 'kg', 'wykaz stali'), liczba('beton przed', q.beton.przed, 'm³', 'wymiary belki'), liczba('beton po', q.beton.po, 'm³', 'wymiary belki')],
  }));
}

export interface GraniceSzukania {
  najwyzej?: number | undefined;
  kryterium?: Kryterium | undefined;
}

function belkaZPrzegladu(c: Cel, p: Projekt, { najwyzej, kryterium = 'koszt' }: GraniceSzukania): Propozycja[] {
  const z = zBelki(p, c.belka().wynik);
  const zlecenie = zloz(szukane({ L: null, g: null, q: null, kategoria: null, otulina: null }, z), z, p, CENY_PRZYKLADOWE);
  const wysokosci = zlecenie.zadanie.wysokosci.filter((h) => h <= (najwyzej ?? BEZ_OGRANICZEN.h));

  if (wysokosci.length === 0) throw new BladNarzedzia(zdanie`Przegląd zna belki o wysokości od 250 do 950 mm.`);
  const zadanie = { ...zlecenie.zadanie, wysokosci };
  const widoczne = punkty(przejrzyj(zadanie, { od: 0, do: ilePrzekrojow(zadanie) }), kryterium);
  const oceny = new Map<unknown, ReturnType<typeof ocen>>();
  let w = najlepsze(widoczne, kryterium, (v) => oceny.get(v));

  for (let i = 0; i < 40 && w.lista.slice(0, NAJWIECEJ).some((q) => !oceny.has(q.wariant)); i++) {
    for (const q of w.lista.slice(0, NAJWIECEJ)) if (!oceny.has(q.wariant)) oceny.set(q.wariant, ocen(zlecenie, q.wariant));
    w = najlepsze(widoczne, kryterium, (v) => oceny.get(v));
  }

  const dobre = w.lista.filter((q) => oceny.get(q.wariant)?.przekroczone.length === 0).slice(0, NAJWIECEJ);

  if (dobre.length === 0) throw new BladNarzedzia(zdanie`W przeglądzie nie ma belki, którą potwierdziłby silnik. Zmień rozpiętość, obciążenie albo pozwól na wyższą belkę.`);

  return dobre.map((q) => {
    const o = oceny.get(q.wariant)!;
    const projekt = naProjekt(zlecenie, q.wariant);

    return {
      tresc: projekt, opis: opisWymiarow(projekt), zmiany: [z.pomija ?? 'Rozpiętość i obciążenia zostają.', `Najbliżej granicy: ${o.najblizej.nazwa}.`],
      liczby: [liczba('stal', o.stal, 'kg', 'wykaz stali'), liczba('koszt, ceny przykładowe', o.koszt, 'zł', 'ceny z ekranu Znajdź belkę'), liczba('najbliżej granicy', o.najblizej.wytezenie, '', o.najblizej.nazwa)],
    };
  });
}

function zbrojenieSlupa(u0: Uklad, id: string): Propozycja[] {
  const { u, e } = zSlupem(u0, id);
  const s = policzSlupUkladu(u, e.id);

  if (!s.ok) throw new BladNarzedzia(zUwag(s.uwagi));
  const { propozycje, uwaga } = dobierzZbrojenieSlupa(s);

  if (propozycje.length === 0) throw new BladNarzedzia(uwaga === null ? zdanie`Żadne zbrojenie nie wystarczy. Powiększ słup.` : cytat(uwaga));

  return propozycje.map((q) => ({
    tresc: zmienZbrojenie(u, id, () => q.zbrojenie), doInnej: (t) => (jestUkladem(t) ? zmienZbrojenie(zSlupem(t, id).u, id, () => q.zbrojenie) : t), opis: `${opisPretow(q.zbrojenie.prety)}, strzemiona ⌀${q.zbrojenie.strzemiona.srednica} co ${q.zbrojenie.strzemiona.rozstaw} mm`, zmiany: [q.powod === 'najmniejStali' ? 'Najmniej stali.' : 'Najmniej prętów.'],
    liczby: [liczba('pole prętów', q.As / 100, 'cm²', 'dobór słupa'), liczba('wytężenie', q.wytezenie, '', 'dobór słupa')],
  }));
}

function stopa(u: Uklad, czego: CoDobrac, wezel: string | null): Propozycja[] {
  const { stopaZ, zmienElement } = modelStopy(wezel);
  const r = policzStopeUkladu(u, stopaZ(u).id);

  if (!r.ok) throw new BladNarzedzia(zUwag(r.uwagi));
  const dane: DaneStopy = r.dane;
  const prety = czego === 'zbrojenie' ? dobierzPretyStopy(dane) : null;

  if (czego === 'zbrojenie' && !prety) throw new BladNarzedzia(zdanie`Żadne pręty nie wystarczą. Powiększ stopę albo dobierz wymiary.`);
  const w = prety ? { ok: true as const, stopa: prety.stopa } : dobierzStope(dane);

  if (!w.ok) throw new BladNarzedzia(cytat(w.powod));
  const { slup: _, ...bryla } = w.stopa;
  const wstaw = (t: Uklad): Uklad => zmienElement(t, { stopa: { ...stopaZ(t).stopa, ...bryla } });
  const po = wstaw(u);
  const [podstawa] = bryla.stopnie;

  return [{ tresc: po, ...(wezel !== null && { doInnej: (t: Tresc) => (jestUkladem(t) ? wstaw(t) : t) }), opis: `${podstawa!.L} × ${podstawa!.B} m, wysokość ${wysokosc(stopaZ(po).stopa)} m`, zmiany: [`Zbrojenie ${JSON.stringify(bryla.zbrojenie)}.`], liczby: [] }];
}

function profilBelkiStalowej(u: Uklad, czego: CoDobrac): Propozycja[] {
  if (czego === 'zbrojenie') throw new BladNarzedzia(zdanie`Belka stalowa nie ma zbrojenia. Profil dobiera czego: wymiary.`);
  const b = wynikBelkiStalowej(u);

  if (!b.ok) throw new BladNarzedzia(zUwag(b.uwagi));
  const { wybrany } = najlzejszyProfil(b);

  if (!wybrany) throw new BladNarzedzia(zdanie`Nie wystarczy żaden IPE, HEA ani HEB. Skróć belkę, zmniejsz rozstaw albo przytrzymaj górny pas.`);
  const { nazwa } = wybrany.przekroj;

  if (nazwa === b.belka.przekroj.nazwa) throw new BladNarzedzia(zdanie`${cudze(nazwa)} jest już najlżejszym profilem, który wystarczy.`);
  const { decyduje } = wybrany;
  const wstaw = (t: Tresc): Tresc => (jestUkladem(t) ? ustawProfilBelki(t, nazwa) : t);

  return [{
    tresc: wstaw(u), doInnej: wstaw, opis: nazwa, zmiany: ['Najlżejszy z IPE, HEA i HEB, który spełnia wszystkie warunki.'],
    liczby: [
      liczba(`ciężar belki, teraz ${b.belka.przekroj.nazwa}`, b.obciazenie.ciezarBelkiKNm, 'kN/m', 'przekrój z tablic'), liczba(`ciężar belki po zmianie na ${nazwa}`, wybrany.obciazenie.ciezarBelkiKNm, 'kN/m', 'przekrój z tablic'),
      ...(decyduje ? [liczba('najbliżej granicy', decyduje.wytezenie, '', decyduje.nazwa)] : []),
    ],
  }];
}

export function policzPropozycje(t: Tresc, element: string | undefined, czego: CoDobrac, granice: GraniceSzukania): Propozycja[] {
  const c = cel(t, element);

  if (jestBelka(t)) return (czego === 'zbrojenie' ? zbrojenieBelki(t) : belkaZPrzegladu(c, t, granice));

  if (jestStropem(t)) {
    if (element !== undefined) throw new BladNarzedzia(zdanie`Strop dobiera się w całości, od płyty po stopę. Pomiń pole element.`);
    const po = dobierzStrop(t, czego === 'zbrojenie' ? 'prety' : 'wymiaryIPrety');
    const zmienione = po.elementy.filter((e) => JSON.stringify(e) !== JSON.stringify(t.elementy.find((q) => q.id === e.id)));

    if (zmienione.length === 0) throw new BladNarzedzia(zdanie`Strop jest już dobrany, nic by się nie zmieniło.`);

    return [{ tresc: po, opis: 'cały strop, od płyty po stopę', zmiany: zmienione.map((e) => nazwaElementu(e)), liczby: [] }];
  }

  if (jestUkladem(t)) {
    if (c.rodzaj === 'belka stalowa') return profilBelkiStalowej(t, czego);

    if (c.rodzaj === 'stopa') return stopa(t, czego, null);
    const pod = element === undefined ? undefined : stopaPoNazwie(t, element);

    if (pod) return stopa(t, czego, pod.wezel);

    if (czego === 'wymiary') throw new BladNarzedzia(zdanie`Wymiarów słupa i ramy silnik nie dobiera. Zmień przekrój przez zmien i sprawdź werdykt.`);

    if (c.rodzaj === 'słup') return zbrojenieSlupa(t, ID_SLUPA);

    if (element !== undefined && c.co === 'słup') return zbrojenieSlupa(t, pretyZNazwy(t, element)[0].id);
    throw new BladNarzedzia(zdanie`Zbrojenie w ramie silnik dobiera tylko dla słupa i stopy, podanych w polu element. Pręty rygla zmień przez zmien i sprawdź werdykt. Elementy: ${idy(c.elementy)}.`);
  }

  throw new BladNarzedzia(zdanie`W ścianie i płycie potrzebne pręty podaje od razu stan, w liczbach. Niczego nie trzeba dobierać.`);
}

export const kluczPropozycji = (wersja: string, element: string | undefined, czego: CoDobrac, { najwyzej, kryterium }: GraniceSzukania): string => [wersja, element ?? '', czego, najwyzej ?? '', kryterium ?? ''].join('|');

export const idPropozycji = (element: string | undefined, czego: CoDobrac, { najwyzej, kryterium }: GraniceSzukania, nr: number): string => [element ?? '', czego, najwyzej ?? '', kryterium ?? '', nr].join('|');

export interface AdresPropozycji {
  readonly element: string | undefined;
  readonly czego: CoDobrac;
  readonly granice: GraniceSzukania;
  readonly nr: number;
}

export function odczytajIdPropozycji(id: string): AdresPropozycji {
  const [element = '', czego, najwyzej = '', kryterium = '', nr] = id.split('|');
  const co = DO_DOBRANIA.find((d) => d === czego);

  if (!co || nr === undefined) throw new BladNarzedzia(zdanie`${cudze(id)} nie jest propozycją z narzędzia dobierz.`);

  return { element: element || undefined, czego: co, granice: { najwyzej: najwyzej ? Number(najwyzej) : undefined, kryterium: (['koszt', 'stal', 'wysokosc'] as const).find((k) => k === kryterium) }, nr: Number(nr) };
}
