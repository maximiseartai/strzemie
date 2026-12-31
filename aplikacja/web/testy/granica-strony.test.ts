import { nowyProjekt } from '@strzemie/silnik';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serwer } from '../src/api/klient.ts';

const WPIS = { id: 'a', nazwa: 'Belka', rewizja: 1, zmieniono: '2026-12-31T00:00:00.000Z' };

const serwerMowi = (tresc: string, status = 200): void => { vi.stubGlobal('fetch', async () => new Response(tresc, { status })); };

afterEach(() => { vi.unstubAllGlobals(); });

describe('strona sprawdza to, co przysłał serwer', () => {
  it('pośrednik bez JSON to brak serwera, a nie pusta lista', async () => {
    serwerMowi('<h1>504</h1>');
    expect(await serwer.lista()).toEqual({ stan: 'brakZapisu', powod: 'serwer' });
  });
  it.each([
    ['lista bez numeru wersji', () => serwer.lista(), 200, [{ ...WPIS, rewizja: undefined }]],
    ['belka z inną budową', () => serwer.odczytaj('a'), 200, { ...WPIS, projekt: { rodzaj: 'z przyszłości' } }],
    ['konflikt bez nowszej belki', () => serwer.zapisz('a', 1, nowyProjekt()), 409, {}],
  ] as const)('%s: strona każe się odświeżyć, zamiast otworzyć coś, czego nie rozumie', async (_, zapytaj, status, tresc) => {
    serwerMowi(JSON.stringify(tresc), status);
    expect(await zapytaj()).toEqual({ stan: 'odmowa', tresc: 'Strona i serwer Strzemienia są w różnych wersjach. Odśwież stronę.' });
  });
  it('usunięcie bez treści jest dobrą odpowiedzią', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }));
    expect(await serwer.usun('a')).toEqual({ stan: 'ok', dane: undefined });
  });
});
