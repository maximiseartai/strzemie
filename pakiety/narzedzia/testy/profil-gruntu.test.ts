import { parametryZTablic } from '@strzemie/silnik';
import { policzStopeUkladu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const PIASEK = { co: 'dodaj', rodzaj: 'warstwa', dane: { rodzaj: 'piasekDrobny', strop: 0, stan: 0.6 } };

function zTablic(stan: number) {
  const { ciezar, fi, c, M0, M } = parametryZTablic({ rodzaj: 'piasekDrobny', stan, wilgotnosc: 'wilgotny' })!;

  return { ciezar, fi, c, M0, M };
}

const GLINA = { co: 'dodaj', rodzaj: 'warstwa', dane: { rodzaj: 'glina', strop: 2.2, stan: 0.25 } };

function stopa() {
  const k = rozmowa(nowyDokument('stopa', {}, undefined));
  const uklad = () => k.okno.tresc() as Uklad;

  const grunt = () => {
    const [e] = uklad().elementy!;

    if (e?.rodzaj !== 'stopa' || e.grunt.rodzaj !== 'profil') throw new Error('To nie jest stopa na warstwach.');

    return e.grunt;
  };

  return { ...k, uklad, grunt, idStopy: () => uklad().elementy![0]!.id };
}

describe('warstwy gruntu pod stopą', () => {
  it('z rodzaju i stanu powstaje warstwa z tablic, a osiadanie i jego kroki są takie jak w silniku', async () => {
    const { zmien, wolaj, grunt, uklad, idStopy } = stopa();
    const { zmiany } = await zmien(PIASEK, GLINA, { co: 'ustaw', gdzie: 'grunt.woda', wartosc: 1.8 });
    expect(grunt()).toMatchObject({ woda: 1.8, warstwy: [{ rodzaj: 'piasekDrobny', strop: 0, ...zTablic(0.6) }, { rodzaj: 'glina', strop: 2.2, stan: 0.25 }] });
    expect(zmiany).toEqual(['dodano warstwę gruntu (Piasek drobny od 0 m)', 'dodano warstwę gruntu (Glina od 2,2 m)', expect.stringMatching(/głębokość wody 1,8 m$/)]);
    const w = policzStopeUkladu(uklad(), idStopy());

    if (!w.ok || !w.wynik.osiadanie) throw new Error('Silnik nie policzył osiadania.');
    const { warunki } = await wolaj('policz', { pytanie: { o: 'warunki' } });
    const osiadanie = warunki!.find((q) => q.zrodlo === 'osiadanieStopy')!;
    expect(osiadanie.jednostka).toBe('mm');
    expect(osiadanie.wartosc).toBeCloseTo(w.wynik.osiadanie.s, 1);
    const { kroki } = await wolaj('policz', { pytanie: { o: 'kroki', zrodlo: 'osiadanieStopy' } });
    expect(kroki!.length).toBeGreaterThan(3);
  });
  it('podany parametr zostaje, a zmiana stanu czyta tablice od nowa', async () => {
    const { zmien, grunt } = stopa();
    await zmien({ ...PIASEK, dane: { ...PIASEK.dane, fi: 33 } }, GLINA);
    expect(grunt().warstwy[0]).toMatchObject({ fi: 33, M0: zTablic(0.6).M0 });
    const przed = grunt().warstwy[1]!;
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: 'grunt.warstwy.1.stan', wartosc: 0.5 });
    expect(zmiany[0]).toMatch(/warstwa 2, .* 0,25 → 0,5$/);
    expect(grunt().warstwy[1]!.M0).toBeLessThan(przed.M0!);
    await zmien({ co: 'ustaw', gdzie: 'grunt.warstwy.1.rodzaj', wartosc: 'il' });
    expect(grunt().warstwy[1]).toMatchObject({ rodzaj: 'il', stan: 0.5 });
    expect(grunt().warstwy[1]!.fi).not.toBe(przed.fi);
  });
  it('warstwa na tej samej głębokości zastępuje starą, a usunięcie pierwszej podnosi drugą do terenu', async () => {
    const { zmien, grunt, wolaj, blad, wersja } = stopa();
    await zmien(PIASEK, GLINA, { co: 'dodaj', rodzaj: 'warstwa', dane: { rodzaj: 'torf', strop: 2.2 } });
    expect(grunt().warstwy.map((w) => w.rodzaj)).toEqual(['piasekDrobny', 'torf']);
    expect((await wolaj('stan')).czesci.map((c) => c.id)).toEqual(expect.arrayContaining(['grunt.warstwy.0', 'grunt.warstwy.1']));
    await zmien({ co: 'usun', id: 'grunt.warstwy.0' });
    expect(grunt().warstwy).toMatchObject([{ rodzaj: 'torf', strop: 0 }]);
    expect(await blad('zmien', { wersja: await wersja(), dzialania: [{ co: 'usun', id: 'grunt.warstwy.0' }] })).toMatch(/ostatnia zostaje/);
  });
  it('głębsza warstwa bez pierwszej kończy się zdaniem, od czego zacząć', async () => {
    const { blad, wersja } = stopa();
    expect(await blad('zmien', { wersja: await wersja(), dzialania: [GLINA] })).toMatch(/Zacznij od warstwy ze strop: 0/);
  });
});
