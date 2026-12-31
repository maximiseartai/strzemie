import { z } from 'zod';

export const zKluczSzuflady = z.tuple([z.string(), z.string()]).transform(([, klucz]) => klucz);
