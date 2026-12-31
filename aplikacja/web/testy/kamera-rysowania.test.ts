import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { RuchKamery, type P3 } from '../src/kamera/prawo.ts';
import { kameraKadru } from '../src/kamera/rownolegla.ts';
import { KIERUNKI_KAMERY, katyKamery } from '../src/kamera/rzut.ts';
import { dodajPret, konce, pustyUklad } from '@strzemie/edycja/uklad';
import { obrysRysunku, ogladanyUklad, type SposobRysowania } from '../src/uklad/rozmieszczenie.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { doPx, najblizszaCzesc, naStart, obrazPo, OKNA, sprawdzWlasnosci, uspokoj, wolne, ziarnem } from './kamera-wlasnosci.ts';

function losowaRama(ziarno: number): Uklad {
  const los = ziarnem(ziarno);
  const miejsce = (): P3 => ({ x: Math.round(los() * 30) - 5, y: Math.round(los() * 12), z: ziarno % 2 ? Math.round(los() * 16) - 8 : 0 });
  let [u, od] = [pustyUklad(), miejsce()];

  for (let i = 0; i < 2 + Math.floor(los() * 9); i++) {
    const dokad = miejsce();

    if (Math.hypot(dokad.x - od.x, dokad.y - od.y, dokad.z - od.z) < 0.5) continue;
    ({ u } = dodajPret(u, od, dokad, false));
    od = los() < 0.7 ? dokad : od;
  }

  return u;
}

const sposob = (telefon: boolean): SposobRysowania => ({ telefon, nalozone: 0, zWymiarami: true });

const zDolozonym = (u: Uklad, ziarno: number): Uklad => dodajPret(u, u.wezly[0]!, { x: 20 - ziarno, y: 14, z: 0 }, false).u;

sprawdzWlasnosci(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`losowa rama ${i + 1}`, {
  utworz: (telefon: boolean) => ogladanyUklad(losowaRama(i + 1), sposob(telefon)),
  narysowane: losowaRama(i + 1).prety.map((p) => konce(losowaRama(i + 1), p)),
  zmieniona: (telefon: boolean) => ogladanyUklad(zDolozonym(losowaRama(i + 1), i + 1), sposob(telefon)),
}])));

const rzecz = (u: Uklad) => ogladanyUklad(u, sposob(false));

describe('rama w rękach rysującego', () => {
  const okno = OKNA[0]!;
  const rama = zbudujZaczatek('rama');
  const dalej = dodajPret(rama, { x: 6, y: 4, z: 0 }, { x: 9, y: 4, z: 0 }, false).u;

  it('nowy pręt nie rusza obrazu, dopóki się mieści', () => {
    const r = naStart(rzecz(rama), okno);
    r.rysuj(0.75);
    uspokoj(r);
    const przed = obrazPo(r);
    r.ustaw(okno, rzecz(dalej), { obrazStoi: true });
    uspokoj(r);
    obrazPo(r).forEach((v, i) => expect(v).toBeCloseTo(przed[i]!, 6));
  });
  it('pióro w ręku zostawia miejsce na następny pręt, a odsunąć da się aż do brzegu konstrukcji', () => {
    const r = naStart(rzecz(rama), okno);
    r.rysuj(0.75);
    uspokoj(r);
    const naPrawo = () => okno.szer - Math.max(...rama.wezly.map((w) => doPx(r)(w)[0]));
    const przed = naPrawo();
    r.chwyc();

    for (let i = 0; i < 60; i++) r.przesun(-20, 0);
    r.pusc();
    uspokoj(r);
    expect(naPrawo()).toBeGreaterThan(przed + 300);
    expect(najblizszaCzesc(r, rama.prety.map((p) => konce(rama, p)))).toBeLessThan(1);
  });
  it('z piórem w ręku na ekranie jest też róg, którego jeszcze nikt nie narysował', () => {
    for (let i = 1; i <= 8; i++) for (const [o, telefon] of [[OKNA[0]!, false], [OKNA[2]!, true]] as const) for (const k of Object.values(KIERUNKI_KAMERY)) {
      const u = losowaRama(i);
      const { wezly } = u;
      const r = new RuchKamery(ogladanyUklad(u, { ...sposob(telefon), rysuje: true }), o);

      r.rysuj(0.75);
      r.pokaz(katyKamery(k), true);
      r.dojedz();

      const w = wolne(o);

      for (const { x } of wezly) for (const { y } of wezly) for (const { z } of wezly) {
        const [px, py] = doPx(r)({ x, y, z });

        expect(px >= w.x0 && px <= w.x1 && py >= w.y0 && py <= w.y1, `rama ${i}, okno ${o.szer}, ${x} ${y} ${z}`).toBe(true);
      }
    }
  });
  it('podpisy i wymiary też są całe, gdy obraz stoi', () => {
    for (const id of Object.keys(ZACZATKI) as IdZaczatku[]) for (const [o, telefon] of [[OKNA[0]!, false], [OKNA[2]!, true]] as const) for (const k of Object.values(KIERUNKI_KAMERY)) {
      const u = zbudujZaczatek(id);
      const r = new RuchKamery(ogladanyUklad(u, sposob(telefon)), o);
      r.pokaz(katyKamery(k), true);
      r.dojedz();
      const [q, w] = [obrysRysunku(u, kameraKadru(r.katy, r.kadr()), telefon), wolne(o)];
      expect(Math.max(w.x0 - q.x0, q.x1 - w.x1, w.y0 - q.y0, q.y1 - w.y1), `${id}, ${JSON.stringify(k)}, ${o.szer}`).toBeLessThanOrEqual(0);
    }
  });
});
