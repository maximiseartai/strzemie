import { expect, type Locator } from '@playwright/test';

async function ileJest(lista: Locator, najmniej: number): Promise<number> {
  let jest = 0;

  await expect.poll(async () => {
    jest = await lista.count();

    return jest;
  }, `czekam, aż na ekranie będzie co najmniej ${najmniej}: ${lista.toString()}`).toBeGreaterThanOrEqual(najmniej);

  return jest;
}

export const ile = (lista: Locator, najmniej = 1): Promise<number> => ileJest(lista, najmniej);

export async function teksty(lista: Locator, najmniej = 1): Promise<string[]> {
  await ileJest(lista, najmniej);

  return lista.allTextContents();
}

export async function kazdy(lista: Locator, najmniej = 1): Promise<Locator[]> {
  await ileJest(lista, najmniej);

  return lista.all();
}

export async function odczytaj<W>(lista: Locator, czytaj: (elementy: (HTMLElement | SVGElement)[]) => W, najmniej = 1): Promise<W> {
  await ileJest(lista, najmniej);

  return lista.evaluateAll(czytaj);
}

export async function jestObok(stojacy: Locator, szukany: Locator): Promise<boolean> {
  await expect(stojacy.first()).toBeVisible();

  return (await szukany.count()) > 0;
}
