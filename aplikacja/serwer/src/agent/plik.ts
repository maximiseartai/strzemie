import { randomBytes } from 'node:crypto';
import { chmodSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { odczytajPlikJson } from '../plik-json.ts';

const zPlikAgenta = z.object({ token: z.string().regex(/^[\w-]{40,100}$/), adres: z.url().nullable(), wersja: z.string(), port: z.number().int().positive().optional(), strona: z.string().optional() });

export type PlikAgenta = z.infer<typeof zPlikAgenta>;

export const sciezkaPlikuAgenta = (katalog: string): string => resolve(katalog, 'agent.json');

export const sciezkaTokenu = (katalog: string): string => resolve(katalog, 'agent-token.txt');

export const nowyToken = (): string => randomBytes(32).toString('base64url');

export const odczytajPlik = (sciezka: string): PlikAgenta | null => odczytajPlikJson(zPlikAgenta, sciezka);

export const ostatniPort = (katalog: string): number | null => odczytajPlik(sciezkaPlikuAgenta(katalog))?.port ?? null;

function zapiszTajny(sciezka: string, tresc: string): void {
  const tymczasowy = `${sciezka}.${process.pid}`;
  writeFileSync(tymczasowy, tresc, { mode: 0o600 });
  chmodSync(tymczasowy, 0o600);
  renameSync(tymczasowy, sciezka);
}

export function zapiszPliki(katalog: string, dane: PlikAgenta): void {
  zapiszTajny(sciezkaTokenu(katalog), dane.token);
  zapiszTajny(sciezkaPlikuAgenta(katalog), JSON.stringify(dane));
}

export const usunPliki = (katalog: string): void => { for (const s of [sciezkaPlikuAgenta(katalog), sciezkaTokenu(katalog)]) rmSync(s, { force: true }); };
