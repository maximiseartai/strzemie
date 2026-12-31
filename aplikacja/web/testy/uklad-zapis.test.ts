/** Konstrukcja jako dokument: zapis, powrót do belki i praca w pręcie otwartym jak belka. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { sprawdzNowaTresc, sprawdzTresc } from '../src/api/klient.ts';
import * as powiadomienia from '../src/api/powiadomienia.tsx';
import { nowaBelka, nowaKonstrukcja, otworzPlik, otworzZapisany, zapisz } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, naEkranieUklad, zmienNazwe } from '../src/stan/dokument.ts';
import { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { otworzUklad, useUklad, zamknijElement, zmienUklad } from '../src/stan/uklad.ts';
import { otworzRygiel } from '../src/uklad/otwarty-pret.ts';
import { dodajPret, pustyUklad, rola } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

let baza: Map<string, { id: string; rewizja: number; nazwa: string; zmieniono: string; projekt: { nazwa: string } }>;
const json = (tresc: unknown) => new Response(JSON.stringify(tresc));

beforeEach(() => {
  baza = new Map();
  vi.stubGlobal('fetch', async (adres: string, { method = 'GET', body }: RequestInit = {}) => {
    const id = adres.split('/')[3];
    if (method === 'GET') return json(id ? baza.get(id) : [...baza.values()]);
    const { projekt } = JSON.parse(body as string);
    const nowy = { id: id ?? `p${baza.size + 1}`, rewizja: (baza.get(id ?? '')?.rewizja ?? 0) + 1, nazwa: projekt.nazwa, zmieniono: '2026-12-30T00:00:00Z', projekt };
    baza.set(nowy.id, nowy);
    return json(nowy);
  });
  otworzProjekt(nowyProjekt(), null);
});

const nazwy = () => [...baza.values()].map((w) => w.nazwa);
const rama = () => zbudujZaczatek('rama');
const rygiel = (u = useUklad.getState().uklad!) => u.prety.find((p) => rola(u, p) === 'rygiel')!.id;
const otworzPierwszyRygiel = () => {
  otworzUklad(rama());
  otworzRygiel(rygiel());
};

describe('zapis konstrukcji', () => {
  it('pusta kartka nie trafia na listę, a pierwszy pręt tak', async () => {
    await nowaKonstrukcja(pustyUklad());
    await zapisz();
    expect(nazwy()).toEqual([]);
    zmienUklad((u) => dodajPret(u, { x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }).u);
    await zapisz();
    expect(nazwy()).toEqual(['Konstrukcja']);
  });

  it('konstrukcja i belka leżą na jednej liście i wracają takie, jakie były', async () => {
    zmienProjekt((p) => ({ ...p, nazwa: 'Moja belka' }));
    zakonczGest();
    const belka = useProjekt.getState().projekt;
    await nowaKonstrukcja(rama());
    zmienNazwe('Moja rama');
    const konstrukcja = useUklad.getState().uklad;
    await nowaBelka();
    expect(naEkranieUklad()).toBe(false);
    expect(nazwy()).toEqual(['Moja belka', 'Moja rama']);
    await otworzZapisany('p2');
    expect(dokument().tresc).toEqual(konstrukcja);
    await otworzZapisany('p1');
    expect(dokument().tresc).toEqual(belka);
    expect(useUklad.getState().uklad).toBeNull();
  });

  it('konstrukcja z pliku albo linku przechodzi przez schemat, a zepsuta mówi zdaniem, co jest nie tak', () => {
    const u = rama();
    expect(sprawdzTresc(JSON.parse(JSON.stringify(u)))).toEqual({ ok: true, tresc: u, zmiany: [] });
    const bezWezla = sprawdzTresc({ ...u, wezly: u.wezly.slice(1) });
    expect(bezWezla).toMatchObject({ ok: false, powod: expect.stringMatching(/\.$/) });
    expect(sprawdzTresc({ rodzaj: 'coś z przyszłości' }).ok).toBe(false);
  });
});

describe('pręt otwarty jak belka', () => {
  it('zapis dotyczy całej konstrukcji, a nie belki, która jest na ekranie', async () => {
    otworzPierwszyRygiel();
    zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h: 650 } }));
    zakonczGest();
    await zapisz();
    expect([...baza.values()].map((w) => w.projekt)).toEqual([useUklad.getState().uklad]);
    expect(useUklad.getState().uklad!.przekroje.some((s) => s.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' && s.ksztalt.h === 650)).toBe(true);
  });

  it('po powrocie z belki cofa się zmiana po zmianie', () => {
    otworzPierwszyRygiel();
    const przed = useUklad.getState().uklad;
    for (const h of [600, 650, 700]) {
      zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h } }));
      zakonczGest();
    }
    zamknijElement();
    const wysokosci: number[] = [];

    for (let i = 0; i < 3; i++) {
      const przekroj = useUklad.getState().uklad!.przekroje.at(-1);
      wysokosci.push(przekroj?.rodzaj === 'ksztalt' ? przekroj.ksztalt.h : 0);
      cofnijNaEkranie();
    }

    expect(wysokosci).toEqual([700, 650, 600]);
    expect(useUklad.getState().uklad).toBe(przed);
  });

  it('zmiana cofnięta jeszcze w belce nie zmienia konstrukcji', () => {
    otworzPierwszyRygiel();
    const przed = useUklad.getState().uklad;
    zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h: 700 } }));
    zakonczGest();
    cofnijNaEkranie();
    zamknijElement();
    expect(useUklad.getState().uklad).toEqual(przed);
  });
});

const stara = () => {
  const u = rama();

  return { ...u, nazwa: 'Dawna rama', obciazenia: [...u.obciazenia, { id: 'dawna', nazwa: 'Regał', przypadek: u.przypadki[0]?.id, rodzaj: 'sila', prety: [rygiel(u)], x: 900, P: 5, kat: 0 }] };
};

describe('stary plik z obciążeniem, które na nic nie działało', () => {
  it.each([
    ['z listy projektów', async () => {
      baza.set('dawny', { id: 'dawny', rewizja: 1, nazwa: 'Dawna rama', zmieniono: '2026-11-01T00:00:00Z', projekt: stara() });
      await otworzZapisany('dawny');
    }],
    ['z pliku', () => otworzPlik(new File([JSON.stringify(stara())], 'rama.json'))],
  ])('otwarty %s działa i mówi, co program poprawił', async (_, otworz) => {
    const powiadom = vi.spyOn(powiadomienia, 'powiadom').mockReturnValue({ bezPrzycisku: () => undefined });
    await otworz();

    expect(useUklad.getState().uklad).toEqual({ ...rama(), nazwa: 'Dawna rama' });
    expect(powiadom.mock.calls.map(([{ tytul, opis }]) => `${tytul}. ${opis}`)).toEqual([expect.stringMatching(/^Program poprawił ten projekt przy otwieraniu. Usunięto obciążenie Regał.*Siły są takie same jak przedtem.$/u)]);
    powiadom.mockRestore();
  });

  it('agent dostaje odmowę zamiast cichej poprawki', () => {
    const w = sprawdzNowaTresc(stara());

    expect(w.ok ? 'przyjęte' : w.powod).toContain('Wpisz od 0 do');
  });
});
