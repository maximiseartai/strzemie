import { ustawProfil } from '@strzemie/edycja/uklad';
import { wymagane } from '@strzemie/silnik/wspolne';
import { policzPret, type PretStalowy } from '@strzemie/stal';
import { describe, expect, it } from 'vitest';
import { elementyStalowe, policzPretStalowy, ramaWKombinacjach, wyboczenie, type PretStalowyUkladu, type RamaWKombinacjach, type Uklad } from '../src/index.ts';
import { mnoznikRamy } from '../src/mnoznik-ramy.ts';
import { losowaRama } from './losowa-rama.ts';

function stalowa(ziarno: number, wPrzestrzeni = false): Uklad {
  const u = losowaRama(ziarno);
  const slupy = new Set(u.prety.flatMap((p) => (p.id.startsWith('Słup') ? [p.id] : [])));
  const { ruchy, ...zProfilami } = ustawProfil(ustawProfil(u, slupy, 'HEB 200'), new Set(u.prety.flatMap((p) => (slupy.has(p.id) ? [] : [p.id]))), 'IPE 300');

  return wPrzestrzeni || !ruchy ? zProfilami : { ...zProfilami, ruchy };
}

function policzona(u: Uklad): RamaWKombinacjach {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error('Tej ramy nie da się policzyć.');

  return r;
}

const prety = (u: Uklad): PretStalowyUkladu[] => elementyStalowe(u).flatMap((e) => {
  const w = policzPretStalowy(u, e);

  return w.ok ? [w] : [];
});

const RAMY = [...[1, 2, 3, 4, 5, 6].map((z) => [`w płaszczyźnie, ziarno ${z}`, stalowa(z)] as const), ['w przestrzeni, ziarno 2', stalowa(2, true)] as const].map(([nazwa, u]) => ({ nazwa, r: policzona(u), prety: prety(u) }));

const zDokladnymWszedzie = (r: RamaWKombinacjach, { pret, kombinacje, wynik }: PretStalowyUkladu): PretStalowy => ({
  ...pret, zestawy: pret.zestawy.map((zestaw, nr) => {
    const kombinacja = wymagane(kombinacje[nr], `kombinacja ${nr}`);
    const { ostrozny, dokladny } = mnoznikRamy(r);
    const wzietyDoPreta = nr === wynik.statecznosc.zestaw ? dokladny(kombinacja) : ostrozny;
    const ileRazy = wymagane(wyboczenie(r.rama, kombinacja.mnozniki, { elementy: [], postac: false }).mnoznik ?? undefined, 'mnożnik krytyczny') / wymagane(wzietyDoPreta ?? undefined, 'mnożnik wzięty do pręta');

    return { ...zestaw, ...(zestaw.krytyczneRamyKN && { krytyczneRamyKN: { wPionie: ileRazy * zestaw.krytyczneRamyKN.wPionie, wBok: ileRazy * zestaw.krytyczneRamyKN.wBok } }) };
  }),
});

describe('mnożnik krytyczny ramy w sprawdzeniu pręta', () => {
  it.each(RAMY)('$nazwa: ostrożny mnożnik jest nie większy od żadnego dokładnego', ({ r, prety: policzone }) => {
    const ostrozny = wymagane(mnoznikRamy(r).ostrozny ?? undefined, 'mnożnik ostrożny');
    const dokladne = policzone.flatMap((p) => p.kombinacje.map((k) => mnoznikRamy(r).dokladny(k) ?? Infinity));

    expect(ostrozny).toBeGreaterThan(0);
    expect(Math.min(...dokladne) / ostrozny).toBeGreaterThanOrEqual(1);
  });

  it.each(RAMY)('$nazwa: pominięte układy obciążeń nie zmieniają wykorzystania ani siły krytycznej', ({ r, prety: policzone }) => {
    for (const p of policzone) {
      const { statecznosc } = policzPret(zDokladnymWszedzie(r, p));

      expect(p.wynik.statecznosc.wytezenie / statecznosc.wytezenie, p.element.id).toBeCloseTo(1, 5);
      expect(p.wynik.statecznosc.wPionie.Ncr / statecznosc.wPionie.Ncr, p.element.id).toBeCloseTo(1, 5);
    }
  });

  it('mnożnik bez węzłów w środku prętów zgadza się z macierzą geometryczną po podziale na 16 elementów', () => {
    for (const { r, prety: policzone } of RAMY.slice(0, 3)) {
      const { mnozniki } = wymagane(policzone[0]?.kombinacje[0], 'kombinacja');
      const { mnoznik, naZajeciach } = wyboczenie(r.rama, mnozniki, { elementy: [16], postac: false });

      expect((mnoznik ?? 0) / (naZajeciach[0]?.mnoznik ?? Infinity)).toBeCloseTo(1, 4);
    }
  });
});
