import { Liczba, NORMY, zrodlaWprost, type Plyta, type Projekt, type SkadDana, type ZrodloLiczby } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { ileSztuk, nazwaElementu, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { zaznaczeniePola } from '../dane/uwagi.ts';
import type { Zaznaczenie } from '../stan/widok.ts';
import { daneRamy, jestRama } from './dane-ramy.ts';
import { poleDanej } from './pole-danej.ts';
import { zWielkiej } from './wielka-litera.ts';

export interface Dokumenty {
  readonly projekt: Projekt | null;
  readonly teczka: Teczka | null;
  readonly element: string | null;
  readonly skad: SkadDana;
  readonly zRamy: boolean;
  readonly otworzWRamie: ((pole: string) => (() => void) | null) | null;
}

export interface WierszDrogi {
  readonly klucz: string;
  readonly symbol: string | null;
  readonly nazwa: string;
  readonly wartosc: string;
  readonly liczba: Liczba | null;
  readonly dalej: boolean;
  readonly pole: string | null;
  readonly cel: Zaznaczenie | null;
  readonly najwieksza: boolean;
}

type Sciezka = readonly string[];

const CYFR_ZNACZACYCH = 4;

function zapiszLiczbe(v: number, jednostka: string): string {
  const przedPrzecinkiem = v === 0 ? 1 : Math.floor(Math.log10(Math.abs(v))) + 1;

  return `${zapisKrotko(v, Math.min(Math.max(CYFR_ZNACZACYCH - przedPrzecinkiem, 0), 4))}${jednostka === '' ? '' : `\u202f${jednostka}`}`;
}

type Rozpoznane = { readonly rodzaj: 'dana'; readonly sciezka: Sciezka } | { readonly rodzaj: 'zRamy'; readonly rama: Uklad; readonly sciezka: Sciezka } | { readonly rodzaj: 'policzona'; readonly liczba: Liczba };

function rozpoznaj(z: ZrodloLiczby): Rozpoznane {
  const miejsce = !(z instanceof Liczba) ? z.miejsce : z.pochodzenie.rodzaj === 'dane' ? z.pochodzenie : null;

  if (miejsce) return jestRama(miejsce.dokument) ? { rodzaj: 'zRamy', rama: miejsce.dokument, sciezka: miejsce.sciezka } : { rodzaj: 'dana', sciezka: miejsce.sciezka };

  return z instanceof Liczba ? { rodzaj: 'policzona', liczba: z } : { rodzaj: 'dana', sciezka: z.miejsce.sciezka };
}

function sciezkaZrodla(z: ZrodloLiczby): Sciezka | null {
  const zrodlo = rozpoznaj(z);

  return zrodlo.rodzaj === 'dana' ? zrodlo.sciezka : null;
}

const elementTeczki = ({ teczka }: Dokumenty, [grupa, nr]: Sciezka) => (teczka && grupa === 'elementy' ? teczka.elementy[Number(nr)] ?? null : null);

function wProjekcie(d: Dokumenty, sciezka: Sciezka): string | null {
  const element = elementTeczki(d, sciezka);

  if (!element) return sciezka[0] === 'polaczenia' ? null : sciezka.join('.');

  return element.id === d.element && sciezka[2] === 'projekt' ? sciezka.slice(3).join('.') : null;
}

type Ugieta = Projekt | Plyta;

function dokumentSciezki(d: Dokumenty, sciezka: Sciezka): Ugieta | null {
  const element = elementTeczki(d, sciezka);

  if (!element) return sciezka[0] === 'polaczenia' ? null : d.projekt;

  return element.rodzaj === 'plyta' ? element.plyta : element.rodzaj === 'belka' ? element.projekt : null;
}

const wDokumencie = (d: Dokumenty, sciezka: Sciezka): readonly string[] => (elementTeczki(d, sciezka) ? sciezka.slice(3) : sciezka);

function podpisListy(d: Dokumenty, sciezka: Sciezka): string {
  const doc = dokumentSciezki(d, sciezka);
  const [grupa, lista, nr] = wDokumencie(d, sciezka);
  const warstwa = sciezka.indexOf('warstwy');

  if (!doc) return '';

  if (grupa === 'obciazenia') {
    const o = doc.obciazenia[Number(lista)];
    const w = warstwa >= 0 && o?.rodzaj === 'liniowe' ? o.zeStropu?.strop.warstwy[Number(sciezka[warstwa + 1])] : undefined;

    return w ? w.nazwa : o ? `„${o.nazwa}”` : '';
  }

  if (grupa === 'belka' && lista === 'podpory') return `podpora ${doc.belka.podpory[Number(nr)]?.id ?? ''}`;

  if (grupa === 'zbrojenie' && lista === 'prety') return doc.zbrojenie.prety[Number(nr)]?.polozenie === 'gora' ? 'pręty górne' : 'pręty dolne';

  return grupa === 'zbrojenie' && lista === 'strzemiona' ? 'strzemiona' : '';
}

function nazwaPolaczenia({ teczka }: Dokumenty, [, nr]: Sciezka): string {
  const z = teczka?.polaczenia[Number(nr)]?.z;
  const element = teczka?.elementy.find((e) => e.id === z?.element);

  return element && z ? `${nazwaElementu(element)}${ileSztuk(element) > 1 ? ` ${(z.nr ?? 0) + 1}` : ''}` : '';
}

interface NazwaDanej {
  readonly nazwa: string;
  readonly jednostka: string;
}

export function nazwaDanej(d: Dokumenty, sciezka: Sciezka, jednaWartosc = false): NazwaDanej {
  const element = elementTeczki(d, sciezka);
  const pole = poleDanej(sciezka);
  const czyje = [element && element.id !== d.element ? nazwaElementu(element) : '', podpisListy(d, sciezka), sciezka[0] === 'polaczenia' ? nazwaPolaczenia(d, sciezka) : ''].filter((q) => q !== '');

  return { nazwa: zWielkiej([...czyje, jednaWartosc ? 'wartość' : pole?.nazwa ?? sciezka.join('.')].join(', ')), jednostka: pole?.jednostka ?? '' };
}

const ROZPIETOSC = /^belka\.(?:dlugosc|podpory\.\d+\.x)$/u;

function rozpietosci({ belka: { dlugosc, podpory } }: Ugieta): string {
  const osie = [...new Set([...podpory.map((p) => p.x), dlugosc])].filter((x) => x > 0).toSorted((a, b) => a - b);
  const przesla: string[] = [];
  let poprzednia = 0;

  for (const x of osie) {
    przesla.push(zapisKrotko(x - poprzednia, 2));
    poprzednia = x;
  }

  const [pierwsze] = przesla;

  return przesla.length > 1 && przesla.every((l) => l === pierwsze) ? `${przesla.length} × ${pierwsze}\u202fm` : `${przesla.join(' + ')}\u202fm`;
}

function zRozpietosci(d: Dokumenty, sciezka: Sciezka, doc: Ugieta): WierszDrogi {
  const element = elementTeczki(d, sciezka);

  return { klucz: `rozpietosci/${element?.id ?? ''}`, symbol: null, nazwa: zWielkiej([...(element && element.id !== d.element ? [nazwaElementu(element)] : []), 'rozpiętości'].join(', ')), wartosc: rozpietosci(doc), liczba: null, dalej: false, pole: wProjekcie(d, sciezka), cel: null, najwieksza: false };
}

const celPola = ({ projekt }: Dokumenty, pole: string | null): Zaznaczenie | null => (projekt && pole ? zaznaczeniePola(projekt, pole) : null);

function celLiczby(d: Dokumenty, zrodla: readonly ZrodloLiczby[]): Zaznaczenie | null {
  const cele = zrodla.flatMap((z) => {
    const sciezka = sciezkaZrodla(z);
    const pole = sciezka && wProjekcie(d, sciezka);
    const cel = celPola(d, pole);

    return cel && cel.rodzaj !== 'podpora' ? [cel] : [];
  });

  const [pierwszy] = cele;

  return pierwszy && cele.every((c) => c.id === pierwszy.id && c.rodzaj === pierwszy.rodzaj) ? pierwszy : null;
}

function zDanej(d: Dokumenty, z: ZrodloLiczby, sciezka: Sciezka, jednaWartosc: boolean): WierszDrogi {
  const { nazwa, jednostka } = nazwaDanej(d, sciezka, jednaWartosc);
  const pole = wProjekcie(d, sciezka);

  return {
    klucz: sciezka.join('.'), symbol: null, nazwa, wartosc: z instanceof Liczba ? zapiszLiczbe(z.wartosc, jednostka) : z.wartosc,
    liczba: null, dalej: false, pole, cel: celPola(d, pole), najwieksza: false,
  };
}

function zLiczby(l: Liczba, nr: number): WierszDrogi {
  const { pochodzenie: p } = l;
  const wspolne = { klucz: String(nr), wartosc: zapiszLiczbe(l.wartosc, l.jednostka), liczba: l, pole: null, cel: null, najwieksza: false } as const;

  switch (p.rodzaj) {
    case 'krok': return { ...wspolne, symbol: p.krok.symbol, nazwa: p.krok.nazwa ?? '', dalej: true };
    case 'rachunek': return { ...wspolne, symbol: null, nazwa: p.nazwa, dalej: true };
    case 'nieznane': return { ...wspolne, symbol: null, nazwa: p.nazwa, dalej: false };
    case 'norma': return { ...wspolne, symbol: null, nazwa: `${NORMY[p.norma].znak}, ${p.punkt}`, dalej: p.z.length > 0 };
    case 'przyjeta': return { ...wspolne, symbol: null, nazwa: p.powod, dalej: false };
    case 'dane': return { ...wspolne, symbol: null, nazwa: p.sciezka.join('.'), dalej: false };
    default: return p satisfies never;
  }
}

function rozwin(d: Dokumenty, z: ZrodloLiczby): readonly ZrodloLiczby[] {
  const wyzej = sciezkaZrodla(z) && zrodlaWprost(z, d.skad);

  return wyzej && wyzej.length > 0 ? wyzej : [z];
}

function najwieksza(zrodla: readonly ZrodloLiczby[]): Liczba | null {
  const policzone = zrodla.flatMap((z) => (z instanceof Liczba && z.pochodzenie.rodzaj === 'rachunek' ? [z] : []));
  const [pierwsza] = policzone;
  const porownywalne = policzone.filter((l) => l.jednostka === pierwsza?.jednostka);

  return porownywalne.length > 1 ? porownywalne.reduce((naj, l) => (Math.abs(l.wartosc) > Math.abs(naj.wartosc) ? l : naj)) : null;
}

export function wierszeDrogi(d: Dokumenty, liczba: Liczba): readonly WierszDrogi[] {
  const zrodla = (zrodlaWprost(liczba, d.skad) ?? []).flatMap((q) => rozwin(d, q));
  const glowna = najwieksza(zrodla);

  const wartosci = new Map(zrodla.flatMap((z) => {
    const sciezka = sciezkaZrodla(z);

    return sciezka ? [[sciezka.join('.'), z.wartosc] as const] : [];
  }));

  const [policzone, dane] = [new Map<Liczba, WierszDrogi>(), new Map<string, WierszDrogi>()];
  const zRamy = new Map<Uklad, readonly (readonly [Sciezka, ZrodloLiczby])[]>();

  for (const z of zrodla) {
    const zrodlo = rozpoznaj(z);

    if (zrodlo.rodzaj === 'policzona') {
      if (!policzone.has(zrodlo.liczba)) policzone.set(zrodlo.liczba, { ...zLiczby(zrodlo.liczba, policzone.size), najwieksza: z === glowna });

      continue;
    }

    if (zrodlo.rodzaj === 'zRamy') {
      zRamy.set(zrodlo.rama, [...(zRamy.get(zrodlo.rama) ?? []), [zrodlo.sciezka, z]]);

      continue;
    }

    const { sciezka } = zrodlo;
    const doc = dokumentSciezki(d, sciezka);
    const napis = sciezka.join('.');
    const naKoncu = napis.endsWith('.q2') && wartosci.get(napis.replace(/q2$/u, 'q1')) === z.wartosc;
    const doKonca = napis.endsWith('.x2') && z.wartosc === doc?.belka.dlugosc;

    if (naKoncu || doKonca) continue;
    const jednaWartosc = napis.endsWith('.q1') && wartosci.get(napis.replace(/q1$/u, 'q2')) === z.wartosc;
    const wiersz = doc && ROZPIETOSC.test(wDokumencie(d, sciezka).join('.')) ? zRozpietosci(d, sciezka, doc) : zDanej(d, z, sciezka, jednaWartosc);

    const ten = `${wiersz.nazwa}/${wiersz.wartosc}`;

    if (!dane.has(ten)) dane.set(ten, wiersz);
  }

  const ramy = [...zRamy].flatMap(([rama, dalsze]) => daneRamy(rama, dalsze)).map((dana): WierszDrogi => ({ klucz: `rama/${dana.nazwa}`, symbol: null, ...dana, liczba: null, dalej: false, pole: d.otworzWRamie?.(dana.pole) ? dana.pole : null, cel: null, najwieksza: false }));

  return [...policzone.values(), ...dane.values(), ...ramy];
}

export const celWiersza = (d: Dokumenty, { cel, liczba }: WierszDrogi): Zaznaczenie | null => cel ?? (liczba && !d.zRamy ? celLiczby(d, zrodlaWprost(liczba) ?? []) : null);

export function przekrojDrogi(d: Dokumenty, liczba: Liczba): number | null {
  const przekroj = (zrodlaWprost(liczba, d.skad) ?? []).find((z) => z instanceof Liczba && z.pochodzenie.rodzaj === 'rachunek' && z.pochodzenie.nazwa.startsWith('Przekrój '));

  return przekroj instanceof Liczba ? przekroj.wartosc : null;
}
