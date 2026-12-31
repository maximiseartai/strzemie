import { analizuj, nowyProjekt, RODZAJE_PODPOR, sladObliczen, type Projekt } from '@strzemie/silnik';
import { assert, describe, expect, it } from 'vitest';

import { policz, stanTarczy, wPunkcieTarczy, type PoliczonaTarcza, type StanTarczy } from '../src/index.ts';

import { belkaSciana, prostokat } from './pomoc.ts';

const [H, B, Q] = [1, 250, 100];

interface Uklad {
  readonly przesel: number;
  readonly L: number;
  readonly podpora: number;
}

function sciana({ przesel, L, podpora }: Uklad): PoliczonaTarcza {
  const w = policz(belkaSciana({
    obrys: prostokat(przesel * L + podpora, H), grubosc: B,
    podpory: Array.from({ length: przesel + 1 }, (_, i) => ({ id: `P${i}`, rodzaj: 'slup', krawedz: 'dol', s: podpora / 2 + i * L, szerokosc: 1000 * podpora, x: i === 0 ? 'zablokowany' : 'wolny', y: 'zablokowany' })),
    obciazenia: [{ id: 'q', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q: Q }],
  }), { gestosc: 2 });

  assert(w.ok);

  return w;
}

const PODZIAL = 60;

function rozciaganie(w: PoliczonaTarcza, stan: StanTarczy, x: number): number {
  let sila = 0;

  for (let i = 0; i < PODZIAL; i++) {
    const sigma = wPunkcieTarczy(w, stan, { x, y: (H * (i + 0.5)) / PODZIAL })?.sigmaX ?? 0;

    if (sigma <= 0) break;
    sila += (sigma * B * H) / PODZIAL;
  }

  return sila;
}

function belka({ przesel, L, podpora }: Uklad): Projekt {
  const p = nowyProjekt();
  const dlugosc = przesel * L;

  return {
    ...p, ciezarWlasny: false, przekroj: { ksztalt: 'prostokat', b: B, h: 1000 * H },
    belka: { ...p.belka, dlugosc, podpory: Array.from({ length: przesel + 1 }, (_, i) => ({ id: `P${i}`, x: i * L, wiezy: { ...RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, ...(i === 0 && { wzdluz: 'zablokowany' }) }, blokujeSkrecanie: true, szerokosc: 1000 * podpora, osiadanie: 0 })) },
    zbrojenie: { ...p.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: dlugosc })), strzemiona: [{ id: 's', odX: 0, doX: dlugosc, srednica: 8, ramiona: 2, rozstaw: 150 }] },
    obciazenia: [{ id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: dlugosc, q1: Q, q2: Q, mimosrod: 0 }],
  };
}

function zBelki(u: Uklad) {
  const w = analizuj(belka(u));
  assert(w.ok, w.ok ? '' : w.uwagi[0]?.tresc);
  const [skrajna] = w.analiza.reakcje.charakterystyczna;
  const F = sladObliczen(w, 'zakotwienieNaPodporze').find((k) => k.symbol === 'F_{Ed}')?.wynik ?? Number.NaN;

  return { sciag: F / w.model.projekt.parametry.gammaGsup, skrajna: skrajna?.R ?? Number.NaN };
}

describe('belka krótsza niż trzy wysokości a ta sama ściana policzona elementami skończonymi', () => {
  it.each([
    { przesel: 1, L: 1, podpora: 0.1 }, { przesel: 1, L: 1.5, podpora: 0.15 }, { przesel: 1, L: 2, podpora: 0.2 }, { przesel: 1, L: 2.5, podpora: 0.25 },
    { przesel: 2, L: 1.5, podpora: 0.15 }, { przesel: 2, L: 2, podpora: 0.2 }, { przesel: 2, L: 2.5, podpora: 0.25 }, { przesel: 3, L: 2, podpora: 0.2 },
  ])('przęseł $przesel po $L m przy h = 1 m: ściąg do 15% i reakcja skrajna do 6% od sprężystej tarczy', (u) => {
    const w = sciana(u);
    const stan = stanTarczy(w, [1]);
    const zTarczy = Math.max(...Array.from({ length: 13 }, (_, i) => rozciaganie(w, stan, u.podpora / 2 + u.L * (0.2 + i / 40))));
    const reakcja = (stan.reakcje[0]?.y ?? Number.NaN) - (Q * u.podpora) / 2;
    const { sciag, skrajna } = zBelki(u);

    expect(Math.abs(sciag / zTarczy - 1), `ściąg ${sciag.toFixed(1)}, tarcza ${zTarczy.toFixed(1)}`).toBeLessThan(0.15);
    expect(Math.abs(skrajna / reakcja - 1), `reakcja ${skrajna.toFixed(1)}, tarcza ${reakcja.toFixed(1)}`).toBeLessThan(0.06);
  });
});
