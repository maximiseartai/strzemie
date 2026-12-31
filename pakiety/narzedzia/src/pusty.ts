import { nicNieNarysowano } from '@strzemie/edycja/pusty-rysunek';
import type { Json } from '@strzemie/edycja/json';
import type { Tresc } from '@strzemie/dokumenty';
import { zPowierzchnia } from '@strzemie/powierzchnie';
import { zUklad } from '@strzemie/uklady';
import { z } from 'zod';
import { zdanie, type Zdanie } from './zdanie.ts';

const nic = z.tuple([]);

const [tarcza, plyta] = zPowierzchnia.options;

const zPusty = z.union([
  z.object({ ...zUklad.shape, wezly: nic, przekroje: nic, prety: nic }), z.object({ ...tarcza.shape, obrys: nic }), z.object({ ...plyta.shape, obrys: nic }),
]);

export const pustyRysunek = (t: Json): Tresc | null => zPusty.safeParse(t).data ?? null;

const CO_ZROBIC = {
  uklad: zdanie`Rysunek konstrukcji jest pusty, więc nie ma czego liczyć. Dodaj pierwszy pręt przez zmien (co: dodaj, rodzaj: pret) albo otwórz gotowy układ przez dokument.`,
  teczka: zdanie`Strop nie ma żadnego elementu, więc nie ma czego liczyć. Dodaj element przez zmien albo otwórz gotowy strop przez dokument.`,
  powierzchnia: zdanie`Rysunek jest pusty, więc nie ma czego liczyć. Obrys rysuje użytkownik. Możesz też otworzyć gotową ścianę albo płytę przez dokument i zmienić jej wymiary.`,
} as const satisfies Record<Extract<Tresc, { rodzaj: string }>['rodzaj'], Zdanie>;

export const czemuPusto = (t: Tresc): Zdanie | null => ('rodzaj' in t && nicNieNarysowano(t) ? CO_ZROBIC[t.rodzaj] : null);
