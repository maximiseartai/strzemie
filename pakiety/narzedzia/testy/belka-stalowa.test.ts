import { belkaStalowaNaStart, wynikBelkiStalowej, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import type { PolaJson } from '@strzemie/edycja/json';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { dodajPret } from '@strzemie/edycja/uklad';
import { OPIS_UZYTKOWANIA } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const WPL_IPE_300_CM3 = 628.4;

const FY_S235 = 235;

const belka = (rozpietosc: number) => rozmowa(nowyDokument('belka_stalowa', { rozpietosc }, undefined));

const ustaw = (gdzie: string, wartosc: PolaJson[string]): PolaJson => ({ co: 'ustaw', gdzie, wartosc });

describe('belka stalowa', () => {
  it('stan podaje wymiary, zakres i nośność przekroju z tablic', async () => {
    const { rodzaj, dane, liczby, werdykt } = await belka(6).wolaj('stan');
    expect(rodzaj).toBe('belka stalowa');
    expect(dane).toMatchObject({ rozpietosc: 6, profil: 'IPE 300', gatunek: 'S235', gornyPas: { trzyma: 'nikt' }, strop: { rozstaw: 2.5 } });
    expect(liczby.find((l) => l.co.startsWith('M_c,Rd'))!.wartosc).toBeCloseTo((WPL_IPE_300_CM3 * FY_S235) / 1000, 1);
    expect(werdykt.nieObejmuje).toEqual([expect.stringMatching(/połączeń/)]);
  });
  it('dobrany profil po wstawieniu spełnia warunki, a drugi raz nie ma już czego dobierać', async () => {
    const k = belka(7);
    expect((await k.wolaj('stan')).werdykt.spelnione).toBe(false);
    const { propozycje: [profil] } = await k.wolaj('dobierz', { czego: 'wymiary' });
    expect(await k.zmien({ co: 'przyjmij', propozycja: profil!.propozycja })).toMatchObject({ zmiany: [`propozycja silnika: ${profil!.opis}`], po: { spelnione: true } });
    expect(await k.blad('dobierz', { czego: 'wymiary' })).toBe(`„${profil!.opis}” jest już najlżejszym profilem, który wystarczy.`);
    expect(await k.blad('dobierz', { czego: 'zbrojenie' })).toMatch(/nie ma zbrojenia/);
  });
  it.each([
    [[4.5, 2], [2, 4.5], '2; 4,5 m'], [3, [1.75, 3.5, 5.25], '1,75; 3,5; 5,25 m'],
  ])('górny pas trzymany w %j daje belki w %j i ślad „%s”', async (podane, miejsca, slad) => {
    const k = belka(7);
    const { zmiany, przed, po } = await k.zmien(ustaw('gornyPas.gdzie', podane));
    expect(zmiany).toEqual([`miejsca belek poprzecznych ${slad}`]);
    expect((await k.wolaj('stan')).dane.gornyPas).toEqual({ trzyma: 'belki', gdzie: miejsca });
    expect(po.przekroczone.find((w) => w.zrodlo === 'stal-zwichrzenie')?.wytezenie ?? 0).toBeLessThan(przed.przekroczone.find((w) => w.zrodlo === 'stal-zwichrzenie')!.wytezenie);
  });
  it.each([
    [ustaw('gornyPas.gdzie', [2, 2.1]), /co najmniej 0,2 m od siebie/], [ustaw('gornyPas.gdzie', [0]), /od podpór/], [ustaw('gornyPas.gdzie', 8), /najwyżej 7/], [ustaw('gornyPas', 'plyta'), /gornyPas\.trzyma albo gornyPas\.gdzie/],
    [ustaw('profil', 'RK 100x100x5'), /IPE, HEA, HEB/], [ustaw('rozpietosc', 31), /od 1 do 30 m/], [ustaw('strop.rozstaw', 0.1), /od 0,3 do 15 m/], [ustaw('przekroj', {}), /nie ma pola „przekroj”/],
    [{ co: 'dodaj', rodzaj: 'obciazenie', dane: { q: 3 } }, /ma tylko pola do ustawienia/], [{ co: 'usun', id: 'strop' }, /przez strop/],
  ] as const)('%j: mówi, co poprawić', async (dzialanie, powod) => {
    const k = belka(7);
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [dzialanie] })).toMatch(powod);
  });
  it('siły, reakcje i kroki są z tego samego obciążenia, co warunki', async () => {
    const k = belka(6);
    const pytaj = (pytanie: PolaJson) => k.wolaj('policz', { pytanie });
    const { liczby } = await k.wolaj('stan');
    const [MEd, VEd] = liczby.map((l) => l.wartosc);
    expect((await pytaj({ o: 'sily', x: 3 })).liczby!.find((l) => l.co.startsWith('M największe'))!.wartosc).toBe(MEd);
    expect(Math.max(...(await pytaj({ o: 'reakcje' })).liczby!.map((l) => l.wartosc))).toBe(VEd);
    const qEd = (await pytaj({ o: 'kroki', zrodlo: 'obciazenie' })).kroki!.find((q) => q.symbol.startsWith('q_{Ed'))!.wynik;
    expect((qEd * 6 ** 2) / 8 / MEd!).toBeCloseTo(1, 3);
  });
});

const zSila = (P: number, pochylenie: number): Uklad => {
  const u = belkaStalowaNaStart();

  return { ...u, obciazenia: [...u.obciazenia, { id: 'n', przypadek: u.obciazenia.at(-1)!.przypadek, rodzaj: 'silaWezla', wezel: u.wezly.at(-1)!.id, P, pochylenie }] };
};

describe('belka stalowa z siłą, której nie ma na ekranie stropu', () => {
  it.each([[3000, 'stal-sila'], [-3000, 'stal-wyboczenie'], [9e5, 'stal-sila']] as const)('siła %i kN w osi: agent dostaje liczbę i nazwę warunku, którego belka nie spełnia', async (P, warunek) => {
    const { rodzaj, werdykt } = await rozmowa(zSila(P, 90)).wolaj('stan');
    const wpis = werdykt.przekroczone.find((w) => w.zrodlo === `AB/${warunek}`);

    expect(rodzaj).toBe('konstrukcja');
    expect(werdykt.spelnione).toBe(false);
    expect(werdykt.niesprawdzone).toEqual([]);
    expect(wpis?.wytezenie).toBeGreaterThan((1.5 * Math.abs(P) * 1000) / (5380 * FY_S235) - 0.01);
  });

  it('granicy ugięcia, której nie ma na ekranie, agent też nie ustawi', async () => {
    for (const zla of [1, 10, 5000]) await expect(belka(9).zmien(ustaw('ugiecieGraniczne', zla))).rejects.toThrow('od L/100 do L/1000');
  });
});

it('sposób użytkowania stropu zmienia też obciążenie, na belce stalowej i na ryglu ramy tak samo jak w oknie', async () => {
  const stal = belka(6);
  await stal.zmien(ustaw('strop.uzytkowanie', 'C5'));
  expect((await stal.wolaj('stan')).dane.strop).toMatchObject({ uzytkowanie: 'C5', q: OPIS_UZYTKOWANIA.C5.q });
  const rama = rozmowa(nowyDokument('rama', {}, undefined));
  const { dodane: [id] } = await rama.zmien({ co: 'dodaj', rodzaj: 'strop', dane: { rygle: ['CD'] } });
  await rama.zmien(ustaw(`stropy.${id}.uzytkowanie`, 'C5'));
  expect((await rama.wolaj('stan')).dane.stropy).toEqual([expect.objectContaining({ uzytkowanie: 'C5', q: OPIS_UZYTKOWANIA.C5.q })]);
});

describe('belka stalowa w większej konstrukcji', () => {
  const start = belkaStalowaNaStart();
  const drugi = dodajPret(start, { x: 0, y: 3, z: 0 }, { x: 4, y: 3, z: 0 });
  const nowe = drugi.u.wezly.filter((w) => w.y === 3).map((w) => w.id);
  const dwie: Uklad = ustawPodpore(drugi.u, new Set(nowe), { rodzaj: 'przegubowaNieprzesuwna', kat: 0, wBok: false });

  it('jej warunki wchodzą do werdyktu całości, a drugi pręt, bez wybranych ustawień, liczy się sam jako S235', async () => {
    const [stalowa] = start.elementy!;
    const w = wynikBelkiStalowej(dwie, stalowa!.id);
    expect(w.ok).toBe(true);
    const { rodzaj, werdykt } = await rozmowa(dwie).wolaj('stan');
    expect(rodzaj).toBe('konstrukcja');
    expect(werdykt.przekroczone.map((q) => q.zrodlo)).toContain('AB/stal-zwichrzenie');
    expect(werdykt.niesprawdzone).toEqual([]);
    expect(wynikPretaStalowego(dwie, 'stal CD')).toMatchObject({ ok: true, pret: { gatunek: 'S235' } });
  });
});
