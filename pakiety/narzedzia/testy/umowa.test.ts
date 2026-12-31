import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';
import { INSTRUKCJA, NARZEDZIA } from '../src/index.ts';
import { nowyDokument, RODZAJE_NOWEGO } from '../src/nowy.ts';
import { OPISY, RODZAJE_OPISU } from '../src/rodzaje/schematy.ts';
import type { LiczbyZeZrodlem, OknoOdczytu } from '../src/typ.ts';
import { zDaneDokumentu, zLiczba, zZmierzona } from '../src/wspolne.ts';
import { rozmowa } from './pomoc.ts';

const BUDZET_ZNAKOW = 12_000;
const NAJDLUZSZY_WYNIK = 8 * 1024;

describe('umowa z agentem', () => {
  it('opisy i schematy wejścia mieszczą się w budżecie kontekstu', () => {
    const znaki = NARZEDZIA.map((n) => ({ nazwa: n.nazwa, ile: n.opis.length + JSON.stringify(z.toJSONSchema(n.wejscie)).length }));
    expect(znaki.reduce((s, n) => s + n.ile, 0), JSON.stringify(znaki)).toBeLessThanOrEqual(BUDZET_ZNAKOW);
  });
  it('najważniejsze zdania instrukcji są w pierwszych 512 znakach, bo tyle na pewno czyta Codex', () => {
    expect(INSTRUKCJA.slice(0, 512)).toMatch(/Zacznij od stan.*Nie licz sam.*z jednostką/);
  });
  it('kolejność narzędzi jest stała, a nowe dopisuje się na końcu', () => {
    expect(NARZEDZIA.map((n) => n.nazwa)).toEqual(['stan', 'opis', 'zmien', 'policz', 'dobierz', 'dokument', 'oddaj', 'zadanie', 'ekran']);
  });
  it.each(NARZEDZIA.map((n) => [n.nazwa, n] as const))('%s: nazwy bez polskich liter, wejście i wynik to obiekt, opis mówi, czego nie robi', (_, n) => {
    for (const s of [n.wejscie, n.wynik]) {
      const j = z.toJSONSchema(s, { io: 'input' });
      expect(j.type).toBe('object');
      for (const k of Object.keys(j.properties ?? {})) expect(k).toMatch(/^[A-Za-z][A-Za-z0-9_]*$/);
    }
    expect(n.nazwa).toMatch(/^[a-z]+$/);
    expect(n.opis).toMatch(/\b[Nn]ie(czego)? /);
    expect(n.opis.length).toBeLessThan(700);
  });
  it('liczba w wyniku bez źródła i zwykłe unknown nie przechodzą przez typy', () => {
    const gola = z.object({ wynik: z.array(z.object({ moment: z.number() })) });
    const nieznana = z.object({ wynik: z.unknown() });
    const zeZrodlem = z.object({ x: zZmierzona.nullable(), liczby: z.array(zLiczba), dane: zDaneDokumentu, tekst: z.string().optional() });
    expectTypeOf<LiczbyZeZrodlem<typeof gola>>().toHaveProperty('liczbaBezZrodla');
    expectTypeOf<LiczbyZeZrodlem<typeof nieznana>>().toHaveProperty('liczbaBezZrodla');
    expectTypeOf<LiczbyZeZrodlem<typeof zeZrodlem>>().toEqualTypeOf<unknown>();
  });
  it('narzędzie do odczytu nie ma w typach polecenia zapisu', () => {
    type Co = Parameters<OknoOdczytu['wykonaj']>[0]['co'];
    expectTypeOf<Co>().toEqualTypeOf<'migawka' | 'zapisane'>();
  });
});

describe.each(RODZAJE_NOWEGO)('nowy dokument: %s', (rodzaj) => {
  const k = rozmowa(nowyDokument(rodzaj, {}, undefined));
  it('stan i warunki mieszczą się w 8 KB', async () => {
    const wyniki = [await k.wolaj('stan'), await k.wolaj('policz', { pytanie: { o: 'warunki' } })];
    expect(Math.max(...wyniki.map((w) => JSON.stringify(w).length))).toBeLessThanOrEqual(NAJDLUZSZY_WYNIK);
  });
});

describe.each(RODZAJE_OPISU)('opis: %s', (czego) => {
  it('mieści się w 8 KB, także dla każdej dodawanej części', async () => {
    const k = rozmowa();
    const opisy = [await k.wolaj('opis', { czego }), ...(await Promise.all(Object.keys(OPISY[czego].dodawane).map((dodaj) => k.wolaj('opis', { czego, dodaj }))))];
    for (const o of opisy) expect(JSON.stringify(o).length, JSON.stringify(o).slice(0, 120)).toBeLessThanOrEqual(NAJDLUZSZY_WYNIK);
  });
});
