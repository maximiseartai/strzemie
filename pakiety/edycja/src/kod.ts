/** Dane jako krótki tekst, który wolno wstawić do adresu: JSON, `deflate` i base64url. Suma kontrolna w `deflate` wykrywa kod ucięty i zmieniony. */

/** Tyle samo, ile przyjmuje serwer. Bez granicy kilka kilobajtów z obcego linku mogłoby rozwinąć się w gigabajty. */
const NAJWIECEJ_BAJTOW = 1024 * 1024;

export async function koduj(dane: unknown): Promise<string> {
  const bajty = new Uint8Array(await (await przepusc(new TextEncoder().encode(JSON.stringify(dane)), new CompressionStream('deflate'))).arrayBuffer());

  return btoa(Array.from(bajty, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Odrzuca obietnicę, gdy kodu nie da się odczytać. Wynik pochodzi od obcej osoby, więc jego kształt sprawdza ten, kto go bierze. */
export async function odkoduj(kod: string): Promise<unknown> {
  const bajty = Uint8Array.from(atob(kod.replaceAll('-', '+').replaceAll('_', '/')), (z) => z.charCodeAt(0));

  return JSON.parse(await (await przepusc(bajty, new DecompressionStream('deflate'))).text());
}

async function przepusc(bajty: Uint8Array<ArrayBuffer>, przez: CompressionStream | DecompressionStream): Promise<Blob> {
  const czytnik = new Blob([bajty]).stream().pipeThrough(przez).getReader();
  const czesci: Uint8Array<ArrayBuffer>[] = [];
  let razem = 0;

  for (let k = await czytnik.read(); !k.done; k = await czytnik.read()) {
    razem += k.value.length;

    if (razem > NAJWIECEJ_BAJTOW) {
      await czytnik.cancel();
      throw new Error('Dane w linku są za duże.');
    }

    czesci.push(k.value);
  }

  return new Blob(czesci);
}
