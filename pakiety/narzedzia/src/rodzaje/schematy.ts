import { RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, zGrupaPretow, zObciazenie, zPodpora, zProjekt, zPrzekroj, zStrefaStrzemion, zZestawSilStopy, ODDZIALYWANIA, type IdRodzajuPodpory, type IdRodzajuPrzegubu } from '@strzemie/silnik';
import { NAZWA_NOWEGO, type NowyElement } from '@strzemie/edycja/polaczenia';
import { PODPARCIA, type IdPodparcia } from '@strzemie/edycja/slup';
import { KIERUNKI, type IdKierunku } from '@strzemie/edycja/uklad';
import { zTeczka } from '@strzemie/strop';
import { zElementSlup, zElementStopa, zUklad } from '@strzemie/uklady';
import { z } from 'zod';

const klucze = <T extends string>(o: Record<T, unknown>): [T, ...T[]] => Object.keys(o) as [T, ...T[]];
const PODPORY = klucze<IdRodzajuPodpory>(RODZAJE_PODPOR);
const m = (co: string) => z.number().describe(`m, ${co}`);
const dzialanie = z.enum(ODDZIALYWANIA).optional().describe('pochodzenie; bez tego użytkowe A');
const kierunek = z.enum(klucze<IdKierunku>(KIERUNKI)).optional().describe('bez tego w dół');
const bezId = { id: true } as const;
const punkt = z.strictObject({ x: m('w prawo'), y: m('w górę'), z: m('ku patrzącemu').optional() });
const koniecPreta = z.union([z.string(), punkt]).describe('id węzła albo punkt');
const wezelAlboPret = { wezel: z.string().optional(), pret: z.string().optional(), x: m('od początku pręta; bez tego w połowie').optional() };
const sztuka = { element: z.string(), nr: z.number().int().nonnegative().optional().describe('która sztuka, od 0') };

const [sila, liniowe, moment, skrecajacy, skrecajaceLiniowe, pojazd, temperatura] = zObciazenie.options;
const czesciowe = <S extends z.ZodRawShape>(o: z.ZodObject<S>) => o.omit(bezId as never).partial().required({ rodzaj: true } as never).strict();
const zObciazenieBelki = z.union([czesciowe(sila), czesciowe(liniowe), czesciowe(moment), czesciowe(skrecajacy), czesciowe(skrecajaceLiniowe), czesciowe(pojazd), czesciowe(temperatura)]);

const dodawaneDoBelki = {
  obciazenie: zObciazenieBelki,
  prety: zGrupaPretow.omit(bezId).partial().strict(),
  strzemiona: zStrefaStrzemion.omit(bezId).partial().strict(),
  podpora: zPodpora.omit({ id: true, wiezy: true }).partial().extend({ rodzaj: z.enum(PODPORY).optional() }).strict(),
  przegub: z.strictObject({ x: m('od lewego końca').optional(), rodzaj: z.enum(klucze<IdRodzajuPrzegubu>(RODZAJE_PRZEGUBOW)).optional() }),
};
const silyZestawu = {
  N: z.number().optional().describe('kN, ściskanie dodatnie'), H: z.number().optional().describe('kN, pozioma na głowicy'), Hbok: z.number().optional().describe('kN'),
  gora: z.number().optional().describe('kNm, moment u góry'), dol: z.number().optional().describe('kNm, moment u dołu'), goraBok: z.number().optional().describe('kNm'), dolBok: z.number().optional().describe('kNm'),
};
const otwor = z.strictObject({ x: m('lewy dolny róg'), y: m('lewy dolny róg'), b: m('szerokość'), h: m('wysokość') });
const obciazeniePowierzchni = z.union([
  z.strictObject({ P: z.number().describe('kN, w dół'), x: m('miejsce'), y: m('miejsce, w ścianie na krawędzi'), dzialanie }),
  z.strictObject({ q: z.number().describe('kN/m na krawędzi ściany, kN/m² na płycie'), x: m('miejsce na krawędzi albo w płycie'), y: m('miejsce'), obszar: z.array(z.strictObject({ x: z.number(), y: z.number() })).min(3).optional().describe('część płyty'), dzialanie }),
]);

export const RODZAJE_OPISU = ['belka', 'konstrukcja', 'słup', 'stopa', 'strop', 'ściana', 'płyta'] as const;
export type RodzajOpisu = (typeof RODZAJE_OPISU)[number];

interface OpisRodzaju {
  schemat: z.ZodType;
  wlasnePola: z.ZodObject;
  dodawane: Record<string, z.ZodType>;
  przyklady: readonly unknown[];
}

export const OPISY: Record<RodzajOpisu, OpisRodzaju> = {
  belka: {
    schemat: zProjekt.omit({ wersja: true, agent: true }),
    wlasnePola: z.object({ dlugosc: m('przenosi też podpory, obciążenia i strefy prętów'), 'belka.podpory.<id>.x': m('między sąsiednimi'), 'belka.podpory.<id>.rodzaj': z.enum(PODPORY), przekroj: zPrzekroj.describe('cały kształt jako obiekt') }),
    dodawane: dodawaneDoBelki,
    przyklady: [
      { co: 'ustaw', gdzie: 'przekroj.h', wartosc: 600 },
      { co: 'dodaj', rodzaj: 'obciazenie', dane: { rodzaj: 'liniowe', nazwa: 'Użytkowe', dzialanie: 'A', q1: 4, q2: 4 } },
      { co: 'dodaj', rodzaj: 'prety', dane: { polozenie: 'dol', liczba: 3, srednica: 20 } },
    ],
  },
  konstrukcja: {
    schemat: z.object({ materialy: zUklad.shape.materialy, obciazenia: zUklad.shape.obciazenia }),
    wlasnePola: z.object({
      'prety.<id>.dlugosc': m('rozsuwa konstrukcję'), 'prety.<id>.przekroj': zPrzekroj.describe('cały kształt albo jego pole'), 'wezly.<id>.x': m('także y i z'), 'wezly.<id>.podpora': z.enum(PODPORY).nullable().describe('null = bez podpory'),
      ciezarWlasny: z.boolean(), kratownica: z.boolean(),
    }),
    dodawane: {
      pret: z.strictObject({ od: koniecPreta, do: koniecPreta, kratownica: z.boolean().optional() }),
      podpora: z.strictObject({ wezel: z.string(), rodzaj: z.enum(PODPORY).optional(), kat: z.number().optional().describe('stopnie') }),
      przegub: z.union([z.strictObject({ wezel: z.string() }), z.strictObject({ pret: z.string(), koniec: z.enum(['od', 'do']) })]),
      obciazenie: z.union([
        z.strictObject({ pret: z.string(), q: z.number().describe('kN/m'), kierunek, dzialanie, x1: m('początek').optional(), x2: m('koniec').optional(), nazwa: z.string().max(80).optional() }),
        z.strictObject({ ...wezelAlboPret, P: z.number().describe('kN'), kierunek, dzialanie }),
        z.strictObject({ ...wezelAlboPret, M: z.number().describe('kNm, zgodnie z zegarem'), dzialanie }),
      ]),
    },
    przyklady: [{ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'BC', q: 12 } }, { co: 'ustaw', gdzie: 'prety.BC.dlugosc', wartosc: 7 }, { co: 'ustaw', element: 'BC', gdzie: 'zbrojenie.prety.dol-1.srednica', wartosc: 25 }],
  },
  słup: {
    schemat: zElementSlup.omit({ id: true, rodzaj: true, prety: true }),
    wlasnePola: z.object({ wysokosc: m('słup samodzielny'), przekroj: z.unknown().describe('{ksztalt: prostokat, b, h} albo {ksztalt: kolo, srednica}, mm'), beton: z.string().describe('klasa'), podparcie: z.enum(klucze<IdPodparcia>(PODPARCIA)).describe(Object.entries(PODPARCIA).map(([k, v]) => `${k} = ${v.podpis}`).join(', ')), 'zestawy.<nr>.N': silyZestawu.N }),
    dodawane: { zestaw: z.strictObject({ nazwa: z.string().max(80).optional(), ...silyZestawu }) },
    przyklady: [{ co: 'ustaw', gdzie: 'zestawy.0.N', wartosc: 1200 }, { co: 'dodaj', rodzaj: 'zestaw', dane: { nazwa: 'Wiatr', N: 700, gora: 60, dol: 30 } }],
  },
  stopa: {
    schemat: zElementStopa.omit({ id: true, rodzaj: true, wezel: true, stopa: true }),
    wlasnePola: z.object({ ksztalt: z.enum(['plaska', 'schodkowa', 'lawa']), L: m('bok wzdłuż x'), B: m('bok w poprzek'), wysokosc: m('cała'), glebokosc: m('posadowienie'), 'przesuniecie.L': m('słup poza środkiem'), 'slup.L': z.number().describe('mm, także slup.B'), zbrojenie: zElementStopa.shape.stopa.shape.zbrojenie }),
    dodawane: { zestaw: zZestawSilStopy.omit(bezId).partial().strict() },
    przyklady: [{ co: 'ustaw', gdzie: 'L', wartosc: 2.4 }, { co: 'ustaw', gdzie: 'grunt.q', wartosc: 220 }],
  },
  strop: {
    schemat: zTeczka.pick({ nazwa: true, ustawienia: true, polaczenia: true }),
    wlasnePola: z.object({
      'rzut.dlugosc': m('dłuższy bok hali'), 'rzut.szerokosc': m('krótszy bok'), 'rzut.slupy': z.number().int().describe('liczba osi słupów w środku'), 'rzut.podciagi': z.number().int().describe('liczba podciągów'), 'rzut.zebra': z.number().int().describe('liczba żeber między słupami'),
      obciazenieStale: z.number().describe('kN/m², bez ciężaru stropu'), obciazenieZmienne: z.number().describe('kN/m²'), 'elementy.<id>.plyta.grubosc': z.number().describe('mm, zmienia też półki belek'),
    }),
    dodawane: {
      element: z.strictObject({ rodzaj: z.enum(klucze<NowyElement>(NAZWA_NOWEGO)) }),
      polaczenie: z.strictObject({ z: z.strictObject({ ...sztuka, podpora: z.string().describe('id podpory, w słupie podstawa') }), do: z.strictObject({ ...sztuka, x: m('miejsce na belce').optional() }) }),
    },
    przyklady: [{ co: 'ustaw', gdzie: 'rzut.dlugosc', wartosc: 20 }, { co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 }, { co: 'ustaw', element: 'zebro', gdzie: 'przekroj.h', wartosc: 500 }],
  },
  ściana: {
    schemat: z.unknown(),
    wlasnePola: z.object({ grubosc: z.number().describe('mm'), 'otwory.<id>.x': m('od lewego dolnego rogu ściany; także y, b, h'), 'obrys.<naroże>.x': m('także y'), ciezarWlasny: z.boolean(), 'obciazenia.<id>.q': z.number().describe('kN/m'), 'obciazenia.<id>.dzialanie': z.enum(ODDZIALYWANIA), 'materialy.beton': z.string(), 'zbrojenie.srednica': z.number().describe('mm') }),
    dodawane: { otwor, podpora: z.strictObject({ x: m('miejsce'), y: m('miejsce'), rodzaj: z.enum(['nieprzesuwna', 'przesuwna', 'krawedz']) }), obciazenie: obciazeniePowierzchni, pret: z.strictObject({ od: koniecPreta, do: koniecPreta }).describe('pręt kratownicy') },
    przyklady: [{ co: 'ustaw', gdzie: 'otwory.O1.x', wartosc: 1.8 }, { co: 'ustaw', gdzie: 'grubosc', wartosc: 300 }],
  },
  płyta: {
    schemat: z.unknown(),
    wlasnePola: z.object({ grubosc: z.number().describe('mm'), narozaMogaSieUniesc: z.boolean(), ciezarWlasny: z.boolean(), 'obciazenia.<id>.q': z.number().describe('kN/m²'), 'obciazenia.<id>.dzialanie': z.enum(ODDZIALYWANIA), 'obrys.<naroże>.x': m('także y'), 'materialy.beton': z.string(), 'zbrojenie.srednica': z.number().describe('mm') }),
    dodawane: { otwor, podpora: z.strictObject({ x: m('miejsce'), y: m('miejsce'), rodzaj: z.enum(['podparta', 'utwierdzona', 'slup']) }), obciazenie: obciazeniePowierzchni },
    przyklady: [{ co: 'ustaw', gdzie: 'grubosc', wartosc: 200 }, { co: 'dodaj', rodzaj: 'podpora', dane: { x: 3, y: 3, rodzaj: 'slup' } }],
  },
};
