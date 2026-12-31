/** Teczka jako graf sztuk: w jakiej kolejności liczyć, czy połączenia się nie zapętlają i gdzie każda sztuka stoi w rzucie. */
import type { Podpora, Uwaga } from '@strzemie/silnik';
import { ileSztuk, nazwaElementu, PODSTAWA, type Element, type Polaczenie, type Teczka } from './schemat.ts';
import { pl } from '@strzemie/silnik/zapis';

/** Jedna sztuka elementu. */
export interface Sztuka {
  klucz: string;
  element: Element;
  nr: number;
  /** Połączenia, którymi siły przychodzą i odchodzą. */
  przychodzi: Polaczenie[];
  odchodzi: Polaczenie[];
}

export const kluczSztuki = (element: string, nr = 0): string => `${element}#${nr}`;

export type Graf =
  | { ok: true; /** Od góry stropu w dół. */ sztuki: Sztuka[]; uwagi: Uwaga[] }
  /** `petla` to id elementów po kolei. Ostatni obciąża pierwszy. */
  | { ok: false; petla: string[]; uwagi: Uwaga[] };

export const podporyElementu = (e: Element): readonly Podpora[] => (e.rodzaj === 'plyta' ? e.plyta.belka.podpory : e.rodzaj === 'belka' ? e.projekt.belka.podpory : []);

/** Kto może kogo obciążyć. */
const PRZYJMUJE: Record<Element['rodzaj'], readonly Element['rodzaj'][]> = { plyta: ['belka'], belka: ['belka', 'slup'], slup: ['belka', 'stopa'], stopa: [] };

/** Dlaczego tego połączenia nie da się użyć. null = jest dobre. */
function wada({ z, do: d }: Polaczenie, elementy: ReadonlyMap<string, Element>): string | null {
  const [a, b] = [elementy.get(z.element), elementy.get(d.element)];
  if (!a || !b) return 'jednego z elementów nie ma już w teczce';
  if (!PRZYJMUJE[a.rodzaj].includes(b.rodzaj)) return `„${nazwaElementu(a)}” nie może oprzeć się na „${nazwaElementu(b)}”`;
  if ((z.nr ?? 0) >= ileSztuk(a) || (d.nr ?? 0) >= ileSztuk(b)) return 'nie ma tylu sztuk';
  if (a.rodzaj === 'slup' ? z.podpora !== PODSTAWA : !podporyElementu(a).some((p) => p.id === z.podpora)) return `„${nazwaElementu(a)}” nie ma podpory ${z.podpora}`;
  if (b.rodzaj === 'belka' && a.rodzaj !== 'plyta') {
    if (d.x === undefined) return 'nie wiadomo, w którym miejscu belki działa siła';
    if (d.x > b.projekt.belka.dlugosc + 1e-9) return `miejsce ${pl(d.x, 2)} m leży poza belką „${nazwaElementu(b)}”`;
  }
  return null;
}

export function zbudujGraf({ elementy, polaczenia }: Teczka): Graf {
  const wgId = new Map(elementy.map((e) => [e.id, e]));
  const sztuki = new Map<string, Sztuka>();
  for (const element of elementy) for (let nr = 0; nr < ileSztuk(element); nr++) sztuki.set(kluczSztuki(element.id, nr), { klucz: kluczSztuki(element.id, nr), element, nr, przychodzi: [], odchodzi: [] });
  const uwagi: Uwaga[] = [];
  polaczenia.forEach((p, i) => {
    const w = wada(p, wgId);
    if (w) uwagi.push({ poziom: 'ostrzezenie', pole: `polaczenia.${i}`, tresc: `Połączenie nie działa: ${w}.` });
    else {
      sztuki.get(kluczSztuki(p.z.element, p.z.nr))!.odchodzi.push(p);
      sztuki.get(kluczSztuki(p.do.element, p.do.nr))!.przychodzi.push(p);
    }
  });

  const czeka = new Map([...sztuki.values()].map((s) => [s.klucz, s.przychodzi.length]));
  const kolejka = [...sztuki.values()].filter((s) => s.przychodzi.length === 0);
  for (let i = 0; i < kolejka.length; i++) {
    for (const p of kolejka[i]!.odchodzi) {
      const klucz = kluczSztuki(p.do.element, p.do.nr);
      const zostalo = czeka.get(klucz)! - 1;
      czeka.set(klucz, zostalo);
      if (zostalo === 0) kolejka.push(sztuki.get(klucz)!);
    }
  }
  if (kolejka.length === sztuki.size) return { ok: true, sztuki: kolejka, uwagi };

  // Każda sztuka, która została, dostaje siłę od innej, która też została. Idąc pod prąd, w końcu trafimy drugi raz w to samo miejsce.
  const zostaly = new Set([...sztuki.keys()].filter((k) => czeka.get(k)! > 0));
  const sciezka: string[] = [];
  let k = [...zostaly][0]!;
  while (!sciezka.includes(k)) {
    sciezka.push(k);
    k = sztuki.get(k)!.przychodzi.map((p) => kluczSztuki(p.z.element, p.z.nr)).find((q) => zostaly.has(q))!;
  }
  const petla = sciezka.slice(sciezka.indexOf(k)).reverse().map((q) => sztuki.get(q)!.element);
  const nazwy = petla.map((e) => `„${nazwaElementu(e)}”`);
  return {
    ok: false, petla: petla.map((e) => e.id),
    uwagi: [...uwagi, {
      poziom: 'blad', pole: 'polaczenia',
      tresc: petla.length === 1 ? `${nazwy[0]} obciąża sam siebie. Usuń to połączenie.`
        : `Elementy obciążają się w kółko: ${[...nazwy, nazwy[0]].join(' → ')}. Żaden nie stoi na gruncie, więc usuń jedno z tych połączeń.`,
    }],
  };
}

/** Początek sztuki w rzucie i kierunek, w którym biegnie, m. Pasmo płyty i podciągi biegną wzdłuż x, żebra wzdłuż z. */
export interface Polozenie {
  x: number;
  z: number;
  os: 'x' | 'z';
}

/** Punkt sztuki w odległości `t` od jej początku. */
export const punktSztuki = ({ x, z, os }: Polozenie, t: number): { x: number; z: number } => (os === 'x' ? { x: x + t, z } : { x, z: z + t });

/**
 * Rzut odtworzony z połączeń: żebro stoi tam, gdzie płyta ma podporę, a podciąg tam, gdzie podporę ma żebro. Każde połączenie to równanie
 * „te dwa punkty są w jednym miejscu”. Gdy jedno żebro oddaje siłę w kilku miejscach podciągu, jak na zajęciach, liczy się pierwsze.
 */
export function polozenia(sztuki: readonly Sztuka[]): Map<string, Polozenie> {
  const osie = new Map<string, 'x' | 'z'>();
  const wPoprzek = (os: 'x' | 'z') => (os === 'x' ? 'z' : 'x');
  for (const s of sztuki) {
    const p = s.przychodzi[0];
    const dawca = p && osie.get(kluczSztuki(p.z.element, p.z.nr))!;
    osie.set(s.klucz, dawca ? wPoprzek(dawca) : s.element.rodzaj === 'plyta' ? 'x' : 'z');
  }
  /** Sąsiednia współrzędna i o ile jest większa. */
  const rownania = new Map<string, { do: string; o: number }[]>();
  const rowne = (a: string, b: string, o: number) => {
    for (const [z, d, r] of [[a, b, o], [b, a, -o]] as const) rownania.set(z, [...(rownania.get(z) ?? []), { do: d, o: r }]);
  };
  for (const s of sztuki) {
    for (const p of s.odchodzi) {
      const cel = kluczSztuki(p.do.element, p.do.nr);
      const t = podporyElementu(s.element).find((q) => q.id === p.z.podpora)?.x ?? 0;
      if (s.element.rodzaj === 'plyta') rowne(`${s.klucz}.x`, `${cel}.x`, t);
      else {
        for (const os of ['x', 'z'] as const) rowne(`${s.klucz}.${os}`, `${cel}.${os}`, (osie.get(s.klucz) === os ? t : 0) - (osie.get(cel) === os ? (p.do.x ?? 0) : 0));
      }
    }
  }
  const wartosci = new Map<string, number>();
  for (const s of sztuki) {
    for (const os of ['x', 'z'] as const) {
      const start = `${s.klucz}.${os}`;
      if (wartosci.has(start)) continue;
      wartosci.set(start, 0);
      const kolejka = [start];
      for (const w of kolejka) {
        for (const r of rownania.get(w) ?? []) {
          if (wartosci.has(r.do)) continue;
          wartosci.set(r.do, wartosci.get(w)! + r.o);
          kolejka.push(r.do);
        }
      }
    }
  }
  return new Map(sztuki.map((s) => [s.klucz, { x: wartosci.get(`${s.klucz}.x`)!, z: wartosci.get(`${s.klucz}.z`)!, os: osie.get(s.klucz)! }]));
}
