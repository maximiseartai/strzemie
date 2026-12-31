import type { PolaJson } from '@strzemie/edycja/json';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const E_STALI = 210e6;

const HEB_200 = { profil: 'HEB 200', I: 5696e-8 };

const IPE_300 = { profil: 'IPE 300', W: 557e-6 };

const L = 5;

const P = 100;

const wspornik = (dokad: { x: number; y: number }, profil: string, sila: PolaJson): PolaJson[] => [
  { co: 'dodaj', rodzaj: 'pret', dane: { od: { x: 0, y: 0 }, do: dokad, profil } },
  { co: 'dodaj', rodzaj: 'podpora', dane: { wezel: 'A', rodzaj: 'utwierdzenie' } },
  { co: 'dodaj', rodzaj: 'obciazenie', dane: { wezel: 'B', ...sila } },
  { co: 'ustaw', gdzie: 'ciezarWlasny', wartosc: false },
];

async function narysowany(zmiany: readonly PolaJson[]) {
  const k = rozmowa(pustyUklad());
  await k.zmien(...zmiany);

  return { ...k, pytaj: (pytanie: PolaJson) => k.wolaj('policz', { pytanie }) };
}

const pionowy = () => narysowany(wspornik({ x: 0, y: L }, HEB_200.profil, { P }));

const poziomy = () => narysowany(wspornik({ x: L, y: 0 }, IPE_300.profil, { P: P / 10 }));

describe('stateczność', () => {
  it('ściskany wspornik wybacza się przy sile Eulera, a jego długość wyboczeniowa to dwie długości', async () => {
    const { liczby, zdania, normy } = await (await pionowy()).pytaj({ o: 'statecznosc' });
    const euler = (Math.PI ** 2 * E_STALI * HEB_200.I) / (4 * L ** 2);
    const [alfa, N, Nkr, l0] = liczby!.map((l) => l.wartosc);
    expect(alfa! / (euler / P)).toBeCloseTo(1, 2);
    expect(N).toBe(P);
    expect(Nkr! / euler).toBeCloseTo(1, 2);
    expect(l0).toBeCloseTo(2 * L, 2);
    expect(zdania!.join(' ')).toContain('PN-EN 1993-1-1:2006, 5.2.1(3)');
    expect(normy).toEqual([expect.stringMatching(/^PN-EN 1993-1-1:2006: /)]);
  });
});

describe('stateczność słupa i odmowy', () => {
  it('sam słup dostaje najmniejszy mnożnik z zestawów, kroki i nazwę zestawu', async () => {
    const k = rozmowa(nowyDokument('slup', {}, undefined));
    const zestawy = (await k.wolaj('stan')).czesci;
    const { liczby, kroki, zdania } = await k.wolaj('policz', { pytanie: { o: 'statecznosc' } });
    const [alfa] = liczby!;
    expect(alfa!.zrodlo).toMatch(/^mechanika, zestaw sił „/);
    expect(kroki!.find((q) => q.opis === 'Mnożnik krytyczny')!.wynik).toBe(alfa!.wartosc);
    expect(zdania!.at(-1)).toContain(`(${zestawy.length})`);
    await k.zmien({ co: 'ustaw', gdzie: 'zestawy.0.N', wartosc: 14_000 });
    const po = await k.wolaj('policz', { pytanie: { o: 'statecznosc' } });
    expect(po.liczby![0]!.wartosc).toBeLessThan(alfa!.wartosc);
  });
  it.each([
    ['belka', undefined, /wybrany jest „belka”/], ['rama', 'CD', /Pomiń pole element/], ['strop', undefined, /Podaj element, który jest słupem/], ['strop', 'zebro', /Wybierz element, który jest słupem/],
  ] as const)('%s, element %s: mówi, o co zapytać', async (rodzaj, element, powod) => {
    expect(await rozmowa(nowyDokument(rodzaj, {}, undefined)).blad('policz', { pytanie: { o: 'statecznosc' }, ...(element && { element }) })).toMatch(powod);
  });
  it('słup stropu ma ten sam rachunek co osobny słup', async () => {
    const { liczby } = await rozmowa(nowyDokument('strop', {}, undefined)).wolaj('policz', { pytanie: { o: 'statecznosc' }, element: 'slup' });
    expect(liczby![0]!.wartosc).toBeGreaterThan(1);
  });
});

const pytanie = (reszta: PolaJson) => ({ pytanie: { o: 'naprezenia', ...reszta } });

describe('naprężenia', () => {
  it('wspornik z siłą na końcu ma przy utwierdzeniu PL/W, a w połowie długości połowę', async () => {
    const k = await poziomy();
    const { liczby, zdania } = await k.pytaj({ o: 'naprezenia', pret: 'AB' });
    const [sigma, M] = liczby!;
    const zTablic = ((P / 10) * L) / IPE_300.W / 1000;
    expect(Math.abs(sigma!.wartosc) / zTablic).toBeCloseTo(1, 2);
    expect(sigma!.co).toContain('x = 0 m');
    expect(Math.abs(M!.wartosc)).toBe((P / 10) * L);
    expect(zdania!.join(' ')).toContain('Czy taki pręt wytrzyma, program jeszcze nie sprawdza.');
    const wPolowie = await k.pytaj({ o: 'naprezenia', pret: 'AB', x: L / 2 });
    expect(Math.abs(wPolowie.liczby![0]!.wartosc) / zTablic).toBeCloseTo(1 / 2, 2);
  });
  it('mówi, czemu nie ma naprężeń w betonie, w miejscu poza prętem i w pręcie, którego nie ma', async () => {
    const zelbet = rozmowa(nowyDokument('rama', {}, undefined));
    const k = await poziomy();
    expect(await zelbet.blad('policz', pytanie({ pret: 'CD' }))).toMatch(/jest z betonu/);
    expect(await k.blad('policz', pytanie({ pret: 'AB', x: L + 1 }))).toMatch(/leży poza nim/);
    expect(await k.blad('policz', pytanie({ pret: 'XY' }))).toMatch(/Nie ma pręta „XY”\. Są: AB\./);
    expect(await k.blad('policz', pytanie({ x: 1 }))).toMatch(/razem z polem pret/);
  });
});
