import { describe, expect, it } from 'vitest';
import type { Tresc } from '@strzemie/dokumenty';
import { wczytajTresc } from '@strzemie/dokumenty';
import { BladNarzedzia } from '../src/index.ts';
import { nowyDokument, RODZAJE_NOWEGO } from '../src/nowy.ts';
import { OPISY } from '../src/rodzaje/schematy.ts';
import { rozmowa } from './pomoc.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 6);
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

const sciezki = (v: unknown, gdzie: string[] = []): string[] => {
  if (Array.isArray(v)) return v.flatMap((w: unknown, i) => sciezki(w, [...gdzie, typeof w === 'object' && w !== null && 'id' in w ? String(w.id) : String(i)]));
  if (typeof v === 'object' && v !== null) return Object.entries(v).flatMap(([k, w]) => [...(gdzie.length > 0 || k !== 'id' ? [[...gdzie, k].join('.')] : []), ...sciezki(w, [...gdzie, k])]);
  return [];
};
const bezSladu = ({ agent: _, ...t }: Tresc) => t;

describe.each(RODZAJE_NOWEGO)('losowe działania: %s', (rodzaj) => {
  it.each(Array.from({ length: ZIAREN }, (_, i) => i + 1))('ziarno %i: każde to jeden krok, który da się cofnąć, albo zdanie, co poprawić', async (ziarno) => {
    const los = losowe(ziarno * 7919 + rodzaj.length);
    const z = <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]!;
    const k = rozmowa(nowyDokument(rodzaj, {}, undefined));
    const liczba = () => z([0, 1, 2.5, 4, 8, 20, 250, 300, 600, -3, 1e6, Number((los() * 10).toFixed(2))]);
    const wartosc = () => z<() => unknown>([liczba, liczba, liczba, () => null, () => 'C35/45', () => true, () => 'dowolny tekst', () => ({ ksztalt: 'prostokat', b: 300, h: 500 }), () => []])();
    for (let i = 0; i < KROKOW; i++) {
      const s = await k.wolaj('stan');
      const element = s.elementy.length > 0 && los() < 0.5 ? { element: z(s.elementy as string[]) } : {};
      const ids = [...(s.czesci as { id: string }[]).map((c) => c.id), ...(s.elementy as string[]), 'A', 'nie-ma'];
      const przyklady = Object.values(OPISY).flatMap((o) => o.przyklady);
      const dzialanie = z<() => unknown>([
        () => ({ co: 'ustaw', ...element, gdzie: z(sciezki(s.dane)), wartosc: wartosc() }),
        () => ({ co: 'ustaw', ...element, gdzie: z(sciezki(bezSladu(k.okno.tresc()))), wartosc: wartosc() }),
        () => ({ co: 'usun', ...element, id: z(ids) }),
        () => ({ co: 'dodaj', ...element, rodzaj: z(['obciazenie', 'prety', 'strzemiona', 'podpora', 'przegub', 'pret', 'zestaw', 'otwor', 'element', 'polaczenie']), dane: z<() => unknown>([() => ({}), () => ({ rodzaj: 'liniowe', q1: liczba(), q2: liczba() }), () => ({ x: liczba(), y: liczba(), b: 1, h: 1 }), () => ({ pret: z(ids), q: liczba() }), () => ({ od: z(ids), do: { x: liczba(), y: liczba() } }), () => ({ x: liczba() }), () => ({ rodzaj: 'slup' })])() }),
        () => z(przyklady),
      ])();
      const przed = bezSladu(k.okno.tresc());
      const krokow = k.okno.krokow();
      const opis = `ziarno ${ziarno}, krok ${i}: ${JSON.stringify(dzialanie)}`;
      try {
        await k.wolaj('zmien', { wersja: s.wersja, dzialania: [dzialanie] });
      } catch (e) {
        if (!(e instanceof BladNarzedzia)) throw new Error(opis, { cause: e });
        expect(e.message.length, opis).toBeGreaterThan(10);
        expect(k.okno.krokow(), opis).toBe(krokow);
        expect(bezSladu(k.okno.tresc()), opis).toEqual(przed);
        continue;
      }
      expect(k.okno.krokow(), opis).toBe(krokow + 1);
      expect(() => wczytajTresc(JSON.parse(JSON.stringify(k.okno.tresc()))), opis).not.toThrow();
      if (los() < 0.5) {
        await k.zmien({ co: 'cofnij' });
        expect(bezSladu(k.okno.tresc()), opis).toEqual(przed);
      }
    }
  }, 120_000);
});
