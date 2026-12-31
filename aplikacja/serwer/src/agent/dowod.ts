import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const SCIEZKA_DOWODU = '/okno/dowod';

export const zPytanieODowod = z.strictObject({ liczba: z.string().regex(/^[\w-]{43}$/) });

export const zDowod = z.object({ dowod: z.string() });

export interface Wyzwanie {
  readonly token: string;
  readonly port: number;
  readonly liczba: string;
}

const skrot = (tekst: string): Buffer => createHash('sha256').update(tekst).digest();

export const takieSame = (jeden: string, drugi: string): boolean => timingSafeEqual(skrot(jeden), skrot(drugi));

export const nowaLiczba = (): string => randomBytes(32).toString('base64url');

export const dowodZnajomosciTokenu = ({ token, port, liczba }: Wyzwanie): string => createHmac('sha256', token).update(`strzemie-serwer\n${port}\n${liczba}`).digest('base64url');
