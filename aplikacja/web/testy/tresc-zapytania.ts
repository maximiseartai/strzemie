import { z } from 'zod';

const zTekst = z.string();

export const trescZapytania = (body: RequestInit['body']): string => zTekst.parse(body);
