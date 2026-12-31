import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { odczytaj, odczytajJson } from '../src/granica.ts';

const zUstawienia = z.object({ rozstaw: z.number().positive(), widac: z.boolean() });

describe('granica danych', () => {
  it('oddaje dane, gdy pasują do schematu', () => {
    expect(odczytaj(zUstawienia, { rozstaw: 0.5, widac: true })).toEqual({ ok: true, dane: { rozstaw: 0.5, widac: true } });
    expect(odczytajJson(zUstawienia, '{"rozstaw":0.5,"widac":true}')).toEqual({ ok: true, dane: { rozstaw: 0.5, widac: true } });
  });

  it('mówi, które pole jest złe', () => {
    expect(odczytaj(zUstawienia, { rozstaw: -1, widac: true })).toMatchObject({ ok: false, powod: expect.stringContaining('rozstaw') });
  });

  it.each(['', '{', 'undefined'])('zły zapis „%s” to powód, a nie wyjątek', (tekst) => {
    expect(odczytajJson(zUstawienia, tekst)).toMatchObject({ ok: false });
  });
});
