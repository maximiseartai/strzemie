/** Pręt ciągnięty po obwodzie: co zmienia ruch wzdłuż boku i w poprzek, i że zawsze wychodzi z niego zbrojenie, które da się policzyć. */
import { describe, expect, it } from 'vitest';
import { geometriaSlupa, zPretySlupa, type PretySlupa, type PrzekrojSlupa } from '@strzemie/silnik';
import { boki, liczbaPretow, SREDNICE, strzemionaDla } from '@strzemie/edycja/slup';
import { poRuchu, zKlawisza, type Ruch } from '../src/slup/prety.ts';

const PROSTOKAT = { ksztalt: 'prostokat', b: 300, h: 500 } as const;
const chwyc = (prety: PretySlupa, ktory: (p: Ruch['pret']) => boolean, przekroj: PrzekrojSlupa = PROSTOKAT): Ruch => {
  const geometria = geometriaSlupa({ przekroj, zbrojenie: { otulina: 30, prety, strzemiona: strzemionaDla(przekroj, prety, false) } });
  return { prety, geometria, pret: geometria.prety.find(ktory)!, os: null };
};
const naBokuH = (prety: PretySlupa) => chwyc(prety, (p) => p.bok === 'przod');
/** Naroże po prawej i bliżej patrzącego: dół przekroju, przód. */
const naroze = (prety: PretySlupa) => chwyc(prety, (p) => p.narozny && p.bok === 'dol' && p.z > 0);

describe('ciągnięcie pręta', () => {
  it('drgnięcie ręki niczego nie zmienia', () => expect(poRuchu(naBokuH(boki(2, 3, 20)), 2, 2, 1)).toBeNull());
  it('bliżej naroża prętów na boku jest więcej, po obu stronach słupa', () => {
    const r = naBokuH(boki(2, 3, 20));
    // Środkowy pręt boku h dojeżdża do połowy drogi między środkiem a narożem.
    const po = poRuchu(r, -106, 0, 1) as Extract<PretySlupa, { uklad: 'boki' }>;
    expect(po.przod.liczba + 2).toBe(5);
    expect(po.tyl).toEqual(po.przod);
    expect(po.dol).toEqual(boki(2, 3, 20).uklad === 'boki' ? { liczba: 2, srednica: 20 } : null);
  });
  it('z naroża wyciąga się nowe pręty wzdłuż tego boku, wzdłuż którego idzie ręka', () => {
    const wzdluzH = poRuchu(naroze(boki(2, 2, 16)), 200, 0, 1) as Extract<PretySlupa, { uklad: 'boki' }>;
    expect(wzdluzH.przod.liczba).toBeGreaterThan(0);
    expect(wzdluzH.dol.liczba).toBe(2);
    const wzdluzB = poRuchu(naroze(boki(2, 2, 16)), 0, -120, 1) as Extract<PretySlupa, { uklad: 'boki' }>;
    expect(wzdluzB.dol.liczba).toBeGreaterThan(2);
    expect(wzdluzB.gora).toEqual(wzdluzB.dol);
    expect(wzdluzB.przod.liczba).toBe(0);
  });
  it('na zewnątrz średnica rośnie, a do środka maleje, zawsze do takiej, którą można kupić', () => {
    const r = () => naBokuH(boki(2, 3, 20));
    const srednica = (p: PretySlupa | null) => (p as Extract<PretySlupa, { uklad: 'boki' }>).dol.srednica;
    expect(srednica(poRuchu(r(), 0, 17, 1))).toBe(25);
    expect(srednica(poRuchu(r(), 0, -17, 1))).toBe(16);
    expect(srednica(poRuchu(r(), 0, 900, 1))).toBe(SREDNICE.at(-1));
    expect(srednica(poRuchu(naroze(boki(2, 3, 20)), -14, 14, 1))).toBe(25);
  });
  it('raz zaczęty ruch nie przełącza się w połowie na drugi', () => {
    const r = naBokuH(boki(2, 3, 20));
    poRuchu(r, -30, 2, 1);
    expect(liczbaPretow(poRuchu(r, -30, 90, 1)!)).toBeGreaterThanOrEqual(6);
    expect(r.os).toBe('wzdluzH');
  });
  it('różne boki zostają różne', () => {
    const p: PretySlupa = { uklad: 'boki', dol: { liczba: 4, srednica: 25 }, gora: { liczba: 2, srednica: 16 }, przod: { liczba: 0, srednica: 16 }, tyl: { liczba: 0, srednica: 16 } };
    const po = poRuchu(chwyc(p, (q) => q.narozny && q.bok === 'gora' && q.z > 0), 0, -80, 1) as typeof p;
    expect(po.gora.liczba).toBeGreaterThan(2);
    expect(po.dol).toEqual(p.dol);
  });
  it('każdy ruch daje poprawne zbrojenie, także w kole', () => {
    const kolo = { ksztalt: 'kolo', srednica: 450 } as const;
    for (const [przekroj, prety] of [[PROSTOKAT, boki(3, 4, 20)], [kolo, { uklad: 'okrag', liczba: 8, srednica: 20 }]] as const) {
      const { geometria } = chwyc(prety, () => true, przekroj);
      for (const pret of geometria.prety) for (let kat = 0; kat < 12; kat++) for (const ile of [8, 60, 300]) {
        const po = poRuchu({ prety, geometria, pret, os: null }, ile * Math.cos((Math.PI * kat) / 6), ile * Math.sin((Math.PI * kat) / 6), 1);
        if (po) expect(zPretySlupa.safeParse(po).success, JSON.stringify(po)).toBe(true);
      }
    }
  });
});

it('strzałki robią to samo co ręka', () => {
  const p = boki(2, 3, 20);
  const pret = chwyc(p, () => true).pret;
  expect(liczbaPretow(zKlawisza(p, pret, 'ArrowRight', false)!)).toBe(liczbaPretow(p) + 2);
  expect(liczbaPretow(zKlawisza(p, pret, 'ArrowRight', true)!)).toBe(liczbaPretow(p) + 2);
  expect((zKlawisza(p, pret, 'ArrowUp', false) as Extract<PretySlupa, { uklad: 'boki' }>).dol.srednica).toBe(25);
  expect(zKlawisza(p, pret, 'x', false)).toBeNull();
});
