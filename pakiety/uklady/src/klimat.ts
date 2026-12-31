import { z } from 'zod';

const dodatnia = z.number().positive();

export const TERENY_SNIEGU = ['wystawiony', 'normalny', 'osloniety'] as const;

export type TerenSniegu = (typeof TERENY_SNIEGU)[number];

export const TERENY_WIATRU = ['0', 'I', 'II', 'III', 'IV'] as const;

export type TerenWiatru = (typeof TERENY_WIATRU)[number];

export const STREFY_SNIEGU = [1, 2, 3, 4, 5] as const;

export const STREFY_WIATRU = [1, 2, 3] as const;

export const zUstawieniaKlimatu = z.object({
  miejscowosc: z.string().max(80).optional(),
  wysokoscNpm: z.number().min(-10).max(2500),
  snieg: z.object({
    strefa: z.literal(STREFY_SNIEGU),
    teren: z.enum(TERENY_SNIEGU),
    cieplyDach: z.object({ U: dodatnia, temperatura: z.number() }).optional(),
    wlasneSk: dodatnia.max(20).optional(),
  }),
  wiatr: z.object({
    strefa: z.literal(STREFY_WIATRU),
    teren: z.enum(TERENY_WIATRU),
    cisnienie: z.enum(['tablica', 'wzor']).optional(),
    kierunkowy: z.number().min(0.7).max(1).optional(),
    wewnetrzne: z.array(z.number().min(-1.5).max(1)).min(1).max(4).optional(),
    brakKorelacji: z.boolean().optional(),
    wlasneQp: dodatnia.max(10).optional(),
  }),
  hala: z.object({
    dlugosc: dodatnia.max(1000),
    rozstaw: dodatnia.max(100),
    attyka: dodatnia.max(10).optional(),
    odSzczytu: z.number().nonnegative().optional(),
  }),
  pominiete: z.array(z.string().max(40)).max(60).optional(),
});

export type UstawieniaKlimatu = z.infer<typeof zUstawieniaKlimatu>;
