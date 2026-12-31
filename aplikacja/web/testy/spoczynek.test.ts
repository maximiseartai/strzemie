import { describe, expect, it } from 'vitest';
import { SPOCZYNEK_MS, zegarSpoczynku, type Zegar } from '../src/kamera/spoczynek.ts';

function sztucznyEkran() {
  let [teraz, zlecona] = [0, null as (() => void) | null];

  const zegar: Zegar = {
    teraz: () => teraz,
    wNastepnejKlatce(zrob) {
      zlecona = zrob;

      return () => { zlecona = null; };
    },
  };

  return {
    zegar,
    czekaNaKlatke: () => zlecona !== null,
    klatkaPo(ms: number) {
      teraz += ms;
      const zrob = zlecona;
      zlecona = null;
      zrob?.();
    },
  };
}

function ruszonyObraz() {
  const ekran = sztucznyEkran();
  const obraz = zegarSpoczynku(ekran.zegar);
  let postojow = 0;
  const przestan = obraz.gdyStanie(() => { postojow++; });
  obraz.ruszyl();

  return { ...ekran, obraz, przestan, ilePostojow: () => postojow };
}

describe('obraz stoi', () => {
  it('przed pierwszym ruchem stoi i nie zajmuje klatek', () => {
    const { zegar, czekaNaKlatke } = sztucznyEkran();

    expect(zegarSpoczynku(zegar).stoi()).toBe(true);
    expect(czekaNaKlatke()).toBe(false);
  });

  it('krótka przerwa ręki to jeszcze nie postój', () => {
    const { obraz, klatkaPo, ilePostojow } = ruszonyObraz();

    for (let ms = 16; ms < SPOCZYNEK_MS; ms += 16) klatkaPo(16);
    expect(obraz.stoi()).toBe(false);
    obraz.ruszyl();
    klatkaPo(16);
    klatkaPo(16);
    expect([obraz.stoi(), ilePostojow()]).toEqual([false, 0]);
  });

  it.each([160, 370])('jedna klatka spóźniona o %i ms w środku ruchu to nie postój', (ms) => {
    const { obraz, klatkaPo, ilePostojow } = ruszonyObraz();
    klatkaPo(ms);
    expect(obraz.stoi()).toBe(false);
    obraz.ruszyl();
    klatkaPo(ms);
    expect([obraz.stoi(), ilePostojow()]).toEqual([false, 0]);
  });

  it('po każdym zatrzymaniu mówi raz i przestaje zajmować klatki', () => {
    const { obraz, klatkaPo, ilePostojow, czekaNaKlatke, przestan } = ruszonyObraz();
    klatkaPo(SPOCZYNEK_MS);
    klatkaPo(16);
    expect([obraz.stoi(), ilePostojow(), czekaNaKlatke()]).toEqual([true, 1, false]);
    obraz.ruszyl();
    klatkaPo(SPOCZYNEK_MS);
    klatkaPo(16);
    expect(ilePostojow()).toBe(2);
    przestan();
    obraz.ruszyl();
    klatkaPo(SPOCZYNEK_MS);
    klatkaPo(16);
    expect([obraz.stoi(), ilePostojow()]).toEqual([true, 2]);
  });

  it('zwolniony nie odezwie się po zamknięciu rysunku', () => {
    const { obraz, klatkaPo, ilePostojow, czekaNaKlatke } = ruszonyObraz();
    obraz.zwolnij();
    expect(czekaNaKlatke()).toBe(false);
    klatkaPo(SPOCZYNEK_MS);
    klatkaPo(16);
    expect(ilePostojow()).toBe(0);
  });
});
