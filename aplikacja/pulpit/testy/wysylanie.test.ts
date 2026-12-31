import { setTimeout as czekaj } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { kawalkami, noweWysylanie } from '../src/wysylanie.ts';

const KB = 1024;

const bajty = (ile: number): Uint8Array => Uint8Array.from({ length: ile }, (_, i) => (i * 31) % 251);

const wyszlo = async (w: Pick<ReturnType<typeof noweWysylanie>, 'wszystkoWyszlo'>): Promise<boolean> => Promise.race([w.wszystkoWyszlo().then(() => true), czekaj(20).then(() => false)]);

it.each([0, 1, 64 * KB - 1, 64 * KB, 64 * KB + 1, 300 * KB])('plik o długości %i dochodzi bajt w bajt, w kawałkach do 64 KB', async (ile) => {
  const tresc = bajty(ile);
  const kawalki: Uint8Array[] = [];

  for await (const k of kawalkami(tresc)) kawalki.push(k);
  expect(kawalki.every((k) => k.length > 0 && k.length <= 64 * KB)).toBe(true);
  expect(Buffer.concat(kawalki).equals(tresc)).toBe(true);
});

it('odpowiedź zachowuje kod i nagłówki, a bez treści przechodzi bez zmian', async () => {
  const w = noweWysylanie();
  const o = w.sledzona(new Response(kawalkami(bajty(3)), { status: 201, headers: { 'content-type': 'font/woff2' } }));
  expect([o.status, o.headers.get('content-type'), (await o.arrayBuffer()).byteLength]).toEqual([201, 'font/woff2', 3]);
  const pusta = new Response(null, { status: 404 });
  expect(w.sledzona(pusta)).toBe(pusta);
  expect(await wyszlo(w)).toBe(true);
});

it('koniec czeka, aż strona odbierze ostatni kawałek każdej odpowiedzi', async () => {
  const w = noweWysylanie();
  const czytniki = [bajty(200 * KB), bajty(10)].map((t) => w.sledzona(new Response(kawalkami(t))).body!.getReader());

  for (const c of czytniki) {
    expect(await wyszlo(w)).toBe(false);

    while (!(await c.read()).done);
  }

  expect(await wyszlo(w)).toBe(true);
});

it('okno zamknięte w połowie pliku albo strumienia bez końca nie zatrzymuje programu', async () => {
  const w = noweWysylanie();
  let odwolany = false;
  const bezKonca = new ReadableStream<Uint8Array>({ start: (s) => s.enqueue(bajty(5)), cancel: () => { odwolany = true; } });
  const czytniki = [kawalkami(bajty(200 * KB)), bezKonca].map((t) => w.sledzona(new Response(t)).body!.getReader());

  for (const c of czytniki) await c.read();
  expect(await wyszlo(w)).toBe(false);

  for (const c of czytniki) await c.cancel();
  expect(await wyszlo(w)).toBe(true);
  expect(odwolany).toBe(true);
});

it('odpowiedź, która zerwała się w środku, też się kończy', async () => {
  const w = noweWysylanie();
  const zerwana = w.sledzona(new Response(new ReadableStream<Uint8Array>({ pull: (s) => s.error(new Error('serwer padł')) })));
  await expect(zerwana.text()).rejects.toThrow('serwer padł');
  expect(await wyszlo(w)).toBe(true);
});
