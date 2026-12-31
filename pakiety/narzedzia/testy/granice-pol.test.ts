import { jestLista, zJson, type Json } from '@strzemie/edycja/json';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { jakoJson, liczbyDokumentu } from '../../dokumenty/testy/pola-liczbowe.ts';
import { wczytajTresc, type Tresc } from '@strzemie/dokumenty';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const NIEDORZECZNE = [-1e30, 1e30] as const;

const DOKUMENTY = { belka: nowyDokument('belka', {}, undefined), rama: nowyDokument('rama', {}, undefined), slup: nowyDokument('slup', {}, undefined), stopa: nowyDokument('stopa', {}, undefined), 'belka stalowa': nowyDokument('belka_stalowa', { rozpietosc: 6 }, undefined) } as const satisfies Record<string, Tresc>;

const zId = z.object({ id: z.string() });

const zZagniezdzone = z.record(z.string(), zJson);

function ponazywane(v: Json): Json {
  if (jestLista(v)) return Object.fromEntries(v.map((q, i) => [zId.safeParse(q).data?.id ?? String(i), ponazywane(q)]));
  const pola = zZagniezdzone.safeParse(v);

  return pola.success ? Object.fromEntries(Object.entries(pola.data).map(([k, q]) => [k, ponazywane(q)])) : v;
}

describe.each(Object.entries(DOKUMENTY))('agent, %s', (_, dokument) => {
  it('liczby spoza granic nie da się zapisać, a po każdej próbie dokument zostaje taki, jaki był', async () => {
    const r = losowe(7);
    const { dane } = await rozmowa(dokument).wolaj('stan');
    const pola = new Set([jakoJson(JSON.stringify(dane)), ponazywane(jakoJson(JSON.stringify(dokument)))].flatMap((d) => liczbyDokumentu(d)).map(({ sciezka }) => sciezka.join('.')));

    expect(pola.size).toBeGreaterThan(3);

    for (const gdzie of pola) {
      const k = rozmowa(dokument);
      const { okno } = k;
      await k.zmien({ co: 'ustaw', gdzie, wartosc: r.z(NIEDORZECZNE) }).catch(() => null);

      expect(() => wczytajTresc(okno.tresc()), gdzie).not.toThrow();
    }
  });
});

it('współczynniki, które dawały „spełnione” bez obliczeń, agent odrzuca i mówi, co wpisać', async () => {
  for (const [klucz, wartosc, zdanie] of [['ugiecieGraniczne', 1, 'od 50 do 2'], ['wMax', 100, 'od 0,05 do 1'], ['gammaC', 0.01, 'od 1 do 3'], ['gammaS', 0.01, 'od 1 do 3'], ['gammaQ', 0, 'od 1 do 3']] as const) {
    await expect(rozmowa(DOKUMENTY.belka).zmien({ co: 'ustaw', gdzie: `parametry.${klucz}`, wartosc }), klucz).rejects.toThrow(zdanie);
  }
});
