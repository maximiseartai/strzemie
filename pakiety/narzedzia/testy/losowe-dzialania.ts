import { jestLiczba, jestLista, jestPolami, jestTekstem, zPolaJson, type Json } from '@strzemie/edycja/json';
import { describe, expect, it } from 'vitest';
import { wczytajTresc, type Tresc } from '@strzemie/dokumenty';
import { pusta } from '@strzemie/edycja/powierzchnia-wzory';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { BladNarzedzia } from '../src/index.ts';
import { cel } from '../src/cel.ts';
import { nowyDokument, type RodzajNowego } from '../src/nowy.ts';
import { OPISY } from '../src/rodzaje/schematy.ts';
import { maCzesc } from '../src/slowami.ts';
import { bezSladu, PO_ANGIELSKU, rozmowa } from './pomoc.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 1);

const KROKOW = 14;

function losowe(ziarno: number): () => number {
  let s = ziarno;

  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const sciezki = (v: Json, gdzie: readonly string[] = []): string[] => {
  if (jestLista(v)) return v.flatMap((w, i) => sciezki(w, [...gdzie, jestPolami(w) && jestTekstem(w.id) ? w.id : String(i)]));

  if (!jestPolami(v)) return [];

  return Object.entries(v).flatMap(([k, w]) => [...(gdzie.length > 0 || k !== 'id' ? [[...gdzie, k].join('.')] : []), ...sciezki(w, [...gdzie, k])]);
};

const elementDzialania = (d: Json): string | undefined => (jestPolami(d) && jestTekstem(d.element) ? d.element : undefined);

const wszystkieLiczby = (v: Json): string[] => (jestLiczba(v) ? [zapisKrotko(v, 4)] : jestLista(v) ? v.flatMap(wszystkieLiczby) : jestPolami(v) ? Object.values(v).flatMap(wszystkieLiczby) : []);

const PUSTE = { 'pusta konstrukcja': () => pustyUklad(), 'pusta ściana': () => pusta('tarcza'), 'pusta płyta': () => pusta('plyta') } as const satisfies Record<string, () => Tresc>;

export const losoweDzialania = (rodzaje: readonly RodzajNowego[]): void => losoweDzialaniaNa(Object.fromEntries(rodzaje.map((rodzaj) => [rodzaj, () => nowyDokument(rodzaj, {}, undefined)])));

export const losoweDzialaniaNaPustych = (): void => losoweDzialaniaNa(PUSTE);

function losoweDzialaniaNa(poczatki: Readonly<Record<string, () => Tresc>>): void {
  describe.each(Object.entries(poczatki))('losowe działania: %s', (rodzaj, poczatek) => {
    it.each(Array.from({ length: ZIAREN }, (_, i) => i + 1))('ziarno %i: każde to jeden krok, który da się cofnąć, albo zdanie, co poprawić', async (ziarno) => {
      const los = losowe(ziarno * 7919 + rodzaj.length);
      const z = <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]!;
      const k = rozmowa(poczatek());
      const liczba = () => z([0, 1, 2.5, 4, 8, 20, 250, 300, 600, -3, 1e6, Number((los() * 10).toFixed(2))]);
      const wartosc = () => z<() => Json>([liczba, liczba, liczba, () => null, () => 'C35/45', () => true, () => 'dowolny tekst', () => ({ ksztalt: 'prostokat', b: 300, h: 500 }), () => []])();

      for (let i = 0; i < KROKOW; i++) {
        const s = await k.wolaj('stan');
        const element = s.elementy.length > 0 && los() < 0.5 ? { element: z(s.elementy) } : {};
        const ids = [...s.czesci.map((c) => c.id), ...s.elementy, 'A', 'nie-ma'];
        const przyklady = Object.values(OPISY).flatMap((o) => o.przyklady);

        const dzialanie = z<() => Json>([
          () => ({ co: 'ustaw', ...element, gdzie: z(sciezki(zPolaJson.parse(s.dane))), wartosc: wartosc() }),
          () => ({ co: 'ustaw', ...element, gdzie: z(sciezki(bezSladu(k.okno.tresc()))), wartosc: wartosc() }),
          () => ({ co: 'usun', ...element, id: z(ids) }),
          () => ({ co: 'dodaj', ...element, rodzaj: z(['obciazenie', 'prety', 'strzemiona', 'podpora', 'przegub', 'pret', 'zestaw', 'otwor', 'element', 'polaczenie']), dane: z<() => Json>([() => ({}), () => ({ rodzaj: 'liniowe', q1: liczba(), q2: liczba() }), () => ({ x: liczba(), y: liczba(), b: 1, h: 1 }), () => ({ pret: z(ids), q: liczba() }), () => ({ od: z(ids), do: { x: liczba(), y: liczba() } }), () => ({ x: liczba() }), () => ({ rodzaj: 'slup' })])() }),
          () => z(przyklady),
        ])();

        const przed = bezSladu(k.okno.tresc());
        const krokow = k.okno.krokow();
        const opis = `ziarno ${ziarno}, krok ${i}: ${JSON.stringify(dzialanie)}`;

        let zmiany: readonly string[] = [];
        let dodane: readonly string[] = [];

        try {
          ({ zmiany, dodane } = await k.wolaj('zmien', { wersja: s.wersja, dzialania: [dzialanie] }));
        } catch (e) {
          if (!(e instanceof BladNarzedzia)) throw new Error(opis, { cause: e });
          expect(e.message.length, opis).toBeGreaterThan(10);
          expect(e.message, opis).not.toMatch(PO_ANGIELSKU);
          expect(k.okno.krokow(), opis).toBe(krokow);
          expect(bezSladu(k.okno.tresc()), opis).toEqual(przed);
          continue;
        }

        expect(k.okno.krokow(), opis).toBe(krokow + 1);
        expect(zmiany.length, opis).toBe(1);

        for (const id of dodane) expect(maCzesc(cel(k.okno.tresc(), elementDzialania(dzialanie)), id), `${opis}: dodane „${id}”`).toBe(true);
        const [, jest] = / → (\u2212?[\d,\u202f]+)/.exec(zmiany[0]!) ?? [];
        const liczby = [k.okno.tresc(), ...['', ...cel(k.okno.tresc()).elementy].map((e) => cel(k.okno.tresc(), e || undefined).pola())].flatMap(wszystkieLiczby);

        if (jest !== undefined) expect(liczby, `${opis}: ${zmiany[0]}`).toContain(jest);
        expect(() => wczytajTresc(JSON.parse(JSON.stringify(k.okno.tresc()))), opis).not.toThrow();

        if (los() < 0.5) {
          await k.zmien({ co: 'cofnij' });
          expect(bezSladu(k.okno.tresc()), opis).toEqual(przed);
        }
      }
    });
  });
}
