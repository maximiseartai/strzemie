import { randomBytes } from 'node:crypto';
import { chmodSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const zPlikAgenta = z.object({ token: z.string().regex(/^[\w-]{40,100}$/), adres: z.url().nullable(), wersja: z.string() });
export type PlikAgenta = z.infer<typeof zPlikAgenta>;

export const sciezkaPlikuAgenta = (katalog: string): string => resolve(katalog, 'agent.json');
export const nowyToken = (): string => randomBytes(32).toString('base64url');

export function odczytajPlik(sciezka: string): PlikAgenta | null {
  try {
    return zPlikAgenta.parse(JSON.parse(readFileSync(sciezka, 'utf8')));
  } catch {
    return null;
  }
}

export function zapiszPlik(sciezka: string, dane: PlikAgenta): void {
  const tymczasowy = `${sciezka}.${process.pid}`;
  writeFileSync(tymczasowy, JSON.stringify(dane), { mode: 0o600 });
  chmodSync(tymczasowy, 0o600);
  renameSync(tymczasowy, sciezka);
}

export const usunPlik = (sciezka: string): void => rmSync(sciezka, { force: true });
