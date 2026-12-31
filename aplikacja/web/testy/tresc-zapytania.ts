import { z } from 'zod';

const zTekst = z.string();

export const zNazwany = z.object({ nazwa: z.string().default('') });

export const trescZapytania = (body: RequestInit['body']): string => zTekst.parse(body);
