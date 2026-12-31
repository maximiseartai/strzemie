import type { Tresc } from '@strzemie/dokumenty';
import { odkoduj } from '@strzemie/edycja/kod';
import { belkaZRobota, ciagiPretow, czytajStr, dzialanieZNazwy, PRZYKLADY } from '@strzemie/silnik';
import { zJson } from '@strzemie/edycja/json';
import { z } from 'zod';
import { cel } from '../cel.ts';
import { wczytanaTresc } from '../czytnik.ts';
import { czytaj, ZMIENIL_TUZ_PO, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu, type Polecenie } from '../okno.ts';
import { nowyDokument, RODZAJE_NOWEGO } from '../nowy.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { werdykt, zWerdykt } from '../wspolne.ts';
import { zdanie, zUwag } from '../zdanie.ts';

const LINK = /#([a-z]+)(?:=|%3D)([\w-]+)/i;

const PRZYKLAD = z.enum(PRZYKLADY.map((p) => p.id) as [string, ...string[]]);

const nazwa = z.string().trim().min(1).max(120);

function zRobota(tekst: string): { tresc: Tresc; uwagi: string[] } | null {
  const model = czytajStr(tekst);
  const [ciag] = model ? ciagiPretow(model) : [];

  if (!model || !ciag) return null;

  const dzialania = new Map(model.przypadki.flatMap((c) => {
    const d = dzialanieZNazwy(c.nazwa);

    return d ? [[c.nr, d] as const] : [];
  }));

  const w = belkaZRobota(model, ciag, dzialania, 'Belka z Robota');

  if (!w.ok) throw new BladNarzedzia(zUwag(w.uwagi));
  const pominiete = model.przypadki.filter((c) => !dzialania.has(c.nr)).map((c) => `Przypadku „${c.nazwa}” nie rozpoznano i pominięto.`);

  return { tresc: w.wartosc, uwagi: [...w.uwagi.map((u) => u.tresc), ...pominiete] };
}

async function zTresci(tekst: string): Promise<{ tresc: Tresc; uwagi: readonly string[] }> {
  const [, rodzaj, kod] = LINK.exec(tekst) ?? [];

  if (kod !== undefined) {
    if (rodzaj?.toLowerCase() === 'zadanie') throw new BladNarzedzia(zdanie`To link do zadania od prowadzącego. Agent go nie otwiera ani nie rozwiązuje. Otworzy go sam użytkownik.`);

    return wczytanaTresc(await odkoduj(kod).catch(() => { throw new BladNarzedzia(zdanie`Link jest niepełny albo uszkodzony.`); }));
  }

  const json = z.string().transform((t, ctx) => {
    try {
      return zJson.parse(JSON.parse(t));
    } catch {
      ctx.addIssue({ code: 'custom', message: 'To nie jest JSON.' });

      return z.NEVER;
    }
  }).safeParse(tekst);

  if (json.success) return wczytanaTresc(json.data);
  const robot = zRobota(tekst);

  if (!robot) throw new BladNarzedzia(zdanie`To nie jest link Strzemienia, jego JSON ani plik .str z Robota.`);

  return robot;
}

export const dokument = narzedzie({
  nazwa: 'dokument',
  tytul: 'Otwórz inny dokument',
  dostep: 'otwarcie',
  opis: [
    'Otwiera w oknie inny dokument: nowy, zapisany, przykład, z linku albo z treści pliku. Zapisuje kopię pod nową nazwą.',
    'Poprzedni dokument zostaje na liście, a użytkownik wraca do niego przyciskiem. Listę zapisanych daje stan z zapisane.',
    'Usunięcie z listy musi potwierdzić użytkownik w oknie. Nie czyta ścieżek z dysku: treść pliku trzeba podać.',
  ].join(' '),
  wejscie: z.object({
    wersja: zWersjaArgumentu,
    zrob: z.discriminatedUnion('co', [
      z.object({ co: z.literal('nowy'), rodzaj: z.enum(RODZAJE_NOWEGO), wymiary: z.record(z.string(), z.union([z.number(), z.string()])).optional().describe('np. dlugosc i szerokosc stropu w m; nazwy podaje opis z czego: nowy'), nazwa: nazwa.optional() }),
      z.object({ co: z.enum(['zapisany', 'usun']), id: z.string().max(80) }),
      z.object({ co: z.literal('przyklad'), id: PRZYKLAD }),
      z.object({ co: z.literal('z_tresci'), tresc: z.string().max(400_000).describe('link, JSON albo .str z Robota') }),
      z.object({ co: z.literal('kopia'), nazwa }),
    ]),
  }),
  wynik: z.object({ wersja: z.string(), rodzaj: z.string(), nazwa: z.string(), werdykt: zWerdykt, uwagi: z.array(z.string()) }),
  wykonaj: async ({ wersja, zrob }, otoczenie) => {
    const { okno } = otoczenie;
    const otworz = async (tresc: Tresc, opis: string): Promise<Polecenie & { co: 'otworz' }> => ({ co: 'otworz', wersja, tresc, opis });
    const uwagi: string[] = [];

    const polecenie = await (async (): Promise<Extract<Polecenie, { co: 'otworz' | 'otworzZapisany' | 'zapiszKopie' | 'usunZapisany' }>> => {
      switch (zrob.co) {
        case 'nowy': return otworz(nowyDokument(zrob.rodzaj, zrob.wymiary ?? {}, zrob.nazwa), `utworzono: ${zrob.rodzaj}`);
        case 'przyklad': return otworz(PRZYKLADY.find((p) => p.id === zrob.id)!.projekt, `otwarto przykład ${zrob.id}`);
        case 'z_tresci': {
          const w = await zTresci(zrob.tresc);
          uwagi.push(...w.uwagi);

          return otworz(w.tresc, 'otwarto z podanej treści');
        }

        case 'zapisany': return { co: 'otworzZapisany', wersja, id: zrob.id };
        case 'usun': return { co: 'usunZapisany', wersja, id: zrob.id };
        case 'kopia': return { co: 'zapiszKopie', wersja, nazwa: zrob.nazwa };
        default: return zrob satisfies never;
      }
    })();

    const nowa = zrobione(await okno.wykonaj(polecenie, otoczenie));
    const m = await czytaj(otoczenie, { wersja, takzeBelkaStartowa: true, takzePusty: true });

    if (m.wersja !== nowa) uwagi.push(ZMIENIL_TUZ_PO);

    return { wersja: nowa, rodzaj: m.cel.rodzaj, nazwa: m.tresc.nazwa, werdykt: werdykt(cel(m.tresc).rachunek()), uwagi };
  },
});
