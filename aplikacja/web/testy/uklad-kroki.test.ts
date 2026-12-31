import { describe, expect, it } from 'vitest';
import { analizuj, sladObliczen } from '@strzemie/silnik';
import { ciagiPretow, type Uklad } from '@strzemie/uklady';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { pret } from '@strzemie/edycja/uklad';
import { zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

const RAMY = ['projekt', 'rama', 'pietra', 'rama3d'] as const satisfies readonly IdZaczatku[];

const ZERO_Z_MINUSEM = /[-\u2212]0(?:(?:,|\{,\})0+)?(?![\d,{])/;

const rygle = (u: Uklad): string[] => [...new Set(ciagiPretow(u).values())].flatMap(([id]) => (daSieOtworzyc(u, pret(u, id!)) ? [id!] : []));

function otworz(u: Uklad, id: string) {
  const otwarty = otwartyPret(u, id);
  const belka = otwarty.zUkladu(u);
  const sily = otwarty.sily(belka)!;
  const wynik = analizuj(belka, undefined, sily);

  if (!wynik.ok) throw new Error(`Rygiel ${id} się nie liczy.`);

  return { belka, sily, wynik };
}

describe('rygiel otwarty z ramy', () => {
  it.each(RAMY)('%s: każdy krok każdego sprawdzenia się liczy', (rama) => {
    const u = zbudujZaczatek(rama);
    const lista = rygle(u);
    expect(lista.length).toBeGreaterThan(0);

    for (const id of lista) {
      const { wynik } = otworz(u, id);

      for (const s of wynik.analiza.sprawdzenia) expect(() => sladObliczen(wynik, s.id), `${id}, ${s.id}`).not.toThrow();
    }
  });

  it.each(RAMY)('%s: zero w kroku nie ma minusa', (rama) => {
    const u = zbudujZaczatek(rama);

    const zMinusem = rygle(u).flatMap((id) => {
      const { wynik } = otworz(u, id);

      return wynik.analiza.sprawdzenia.flatMap((s) => sladObliczen(wynik, s.id).map((k) => `${k.podstawienie} ${k.opis}`).filter((t) => ZERO_Z_MINUSEM.test(t)));
    });

    expect(zMinusem.slice(0, 3)).toEqual([]);
  });

  it.each(RAMY)('%s: siły mówią o przęśle belki, a nie o pręcie ramy', (rama) => {
    const u = zbudujZaczatek(rama);

    for (const id of rygle(u)) {
      const { belka, sily } = otworz(u, id);
      const przesel = Math.max(1, belka.belka.podpory.length - 1);

      expect(sily.filter((p) => p.przeslo !== null && p.przeslo >= przesel).map((p) => p.idObciazenia), id).toEqual([]);
    }
  });

  it('krok nazywa schemat i pręt, który działa, a wykluczające się układy jednym zdaniem', () => {
    const { wynik } = otworz(zbudujZaczatek('projekt'), 'DE');
    const opisy = ['zginanie', 'sgu-ugiecie-1'].flatMap((id) => sladObliczen(wynik, id).map((k) => k.opis)).join('\n');

    expect(opisy).toContain('„Użytkowe” tylko tu: pręt DE');
    expect(opisy.match(/„Śnieg[^”]*”/g)!.length).toBeLessThanOrEqual(2);
    expect(opisy).toMatch(/Rama ma przechył w (prawo|lewo)\./);
  });
});
