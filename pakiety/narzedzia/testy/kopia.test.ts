import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const rama = () => rozmowa(nowyDokument('rama', {}, undefined));

const ile = ({ prety, wezly, obciazenia }: Uklad) => ({ prety: prety.length, wezly: wezly.length, podpory: wezly.filter((w) => w.podpora).length, obciazenia: obciazenia.length });

const konstrukcja = (k: ReturnType<typeof rama>): Uklad => {
  const t = k.okno.tresc();

  if (!('wezly' in t)) throw new Error('To nie jest konstrukcja.');

  return t;
};

describe('agent powiela kawałek konstrukcji', () => {
  it('jedno działanie robi z ramy halę: sześć ram, rygle między nimi, podpory i obciążenia przy każdej', async () => {
    const k = rama();
    const jedna = ile(konstrukcja(k));
    await k.zmien({ co: 'dodaj', rodzaj: 'kopia', dane: { przesun: { z: -6 }, razy: 5 } });
    const wolneWezly = jedna.wezly - jedna.podpory;
    expect(ile(konstrukcja(k))).toEqual({ prety: 6 * jedna.prety + 5 * wolneWezly, wezly: 6 * jedna.wezly, podpory: 6 * jedna.podpory, obciazenia: 6 * jedna.obciazenia });
    expect(k.okno.krokow()).toBe(1);
  });

  it('druga nawa stoi na wspólnym słupie, a lustro i obrót o 180° dają tę samą ramę', async () => {
    const { wezly } = konstrukcja(rama());
    const prawy = Math.max(...wezly.map((w) => w.x));

    const nawy = await Promise.all([
      { przesun: { x: prawy } },
      { lustro: { os: 'x', miejsce: prawy } },
      { obrot: { wokol: 'y', srodek: { x: prawy, y: 0 }, stopnie: 180 } },
    ].map(async (dane) => {
      const k = rama();
      await k.zmien({ co: 'dodaj', rodzaj: 'kopia', dane });

      return ile(konstrukcja(k));
    }));

    const jedna = ile(konstrukcja(rama()));
    expect(nawy[0]).toMatchObject({ prety: 2 * jedna.prety - 1, wezly: 2 * jedna.wezly - 2, podpory: 2 * jedna.podpory - 1 });
    expect(nawy[1]).toMatchObject({ prety: 2 * jedna.prety - 1, podpory: 2 * jedna.podpory - 1 });
    expect(nawy[2]).toEqual(nawy[1]);
  });

  it.each([
    [{}, /przesun.*lustro.*obrot/],
    [{ prety: ['ZZ'], przesun: { z: -6 } }, /Nie ma pręta „ZZ”/],
    [{ przesun: {} }, /nic nie doszło/],
    [{ przesun: { z: -6 }, razy: 0 }, /razy/],
    [{ przesun: { z: -6 }, razy: 51 }, /razy/],
    [{ przesun: { z: 'daleko' } }, /przesun\.z/],
  ])('%j: mówi, co poprawić, i niczego nie zmienia', async (dane, powod) => {
    const k = rama();
    const przed = k.okno.tresc();
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'dodaj', rodzaj: 'kopia', dane }] })).toMatch(powod);
    expect(k.okno.tresc()).toEqual(przed);
  });
});
