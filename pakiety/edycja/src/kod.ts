import { odczytajJson, pewne } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { zJson, type Json } from './json.ts';

const NAJWIECEJ_BAJTOW_JAK_SERWER = 1024 * 1024;

const zKawalek = z.instanceof(Uint8Array);

export async function koduj(dane: Json): Promise<string> {
  const bajty = new Uint8Array(await (await przepusc(new TextEncoder().encode(JSON.stringify(dane)), new CompressionStream('deflate'))).arrayBuffer());

  return btoa(Array.from(bajty, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function odkoduj(kod: string): Promise<Json> {
  const bajty = Uint8Array.from(atob(kod.replaceAll('-', '+').replaceAll('_', '/')), (znak) => znak.charCodeAt(0));

  return pewne(odczytajJson(zJson, await (await przepusc(bajty, new DecompressionStream('deflate'))).text()));
}

async function przepusc(bajty: Uint8Array<ArrayBuffer>, przez: CompressionStream | DecompressionStream): Promise<Blob> {
  const czytnik = new Blob([bajty]).stream().pipeThrough(przez).getReader();
  const czesci: Uint8Array<ArrayBuffer>[] = [];
  let razem = 0;

  for (let k = await czytnik.read(); !k.done; k = await czytnik.read()) {
    const kawalek = zKawalek.parse(k.value);
    razem += kawalek.length;

    if (razem > NAJWIECEJ_BAJTOW_JAK_SERWER) {
      await czytnik.cancel();
      throw new Error('Dane w linku są za duże.');
    }

    czesci.push(new Uint8Array(kawalek));
  }

  return new Blob(czesci);
}
