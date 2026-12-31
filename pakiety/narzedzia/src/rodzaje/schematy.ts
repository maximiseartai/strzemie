import type { PolaJson } from '@strzemie/edycja/json';
import { GRANICE, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, zGrupaPretow, zObciazenie, zPodpora, zProjekt, zPrzekroj, zStrefaStrzemion, zProfilGruntu, zZestawSilStopy, ODDZIALYWANIA } from '@strzemie/silnik';
import { klucze, wymagane } from '@strzemie/silnik/krotki';
import { NAZWA_NOWEGO } from '@strzemie/edycja/polaczenia';
import { PODPARCIA } from '@strzemie/edycja/slup';
import { KIERUNKI, OSIE } from '@strzemie/edycja/uklad';
import { zTeczka } from '@strzemie/strop';
import { zElementBelkaStalowa, zElementSlup, zElementStopa, zObciazenieUkladu, zUklad, zUstawieniaKlimatu } from '@strzemie/uklady';
import { z } from 'zod';

const PODPORY = klucze(RODZAJE_PODPOR);

const m = (co?: string) => (co === undefined ? z.number() : z.number().describe(co));

const dzialanie = z.enum(ODDZIALYWANIA).optional().describe('bez tego użytkowe A');

const kierunek = z.enum(klucze(KIERUNKI)).optional().describe('bez tego w dół');

const schemat = z.string().optional().describe('w ramie z obwiednią id schematu z dane.schematy; nowy = kolejny układ śniegu albo wiatru');

const bezId = { id: true } as const;

const punkt = z.strictObject({ x: m(), y: m(), z: m().optional() });

const przesuniecie = z.strictObject({ x: z.number().optional(), y: z.number().optional(), z: z.number().optional().describe('w głąb to minus') });

const kopiowane = z.array(z.string()).min(1).optional().describe('bez tego pola cała konstrukcja');

const razy = z.number().int().min(GRANICE.ileKopii.zakres[0]).max(GRANICE.ileKopii.zakres[1]).optional();

const koniecPreta = z.union([z.string(), punkt]).describe('id węzła albo punkt');

const wezelAlboPret = { wezel: z.string().optional(), pret: z.string().optional(), x: m('od początku pręta; bez tego w połowie').optional() };

const sztuka = { element: z.string(), nr: z.number().int().nonnegative().optional().describe('która sztuka, od 0') };

const [sila, liniowe, moment, skrecajacy, skrecajaceLiniowe, pojazd, temperatura] = zObciazenie.options;

const czesciowe = (o: z.ZodObject) => o.omit(bezId).partial().required({ rodzaj: true }).strict();

const zObciazenieBelki = z.union([czesciowe(sila), czesciowe(liniowe), czesciowe(moment), czesciowe(skrecajacy), czesciowe(skrecajaceLiniowe), czesciowe(pojazd), czesciowe(temperatura)]);

const dodawaneDoBelki = {
  obciazenie: zObciazenieBelki,
  prety: zGrupaPretow.omit(bezId).partial().strict(),
  strzemiona: zStrefaStrzemion.omit(bezId).partial().strict(),
  podpora: zPodpora.omit({ id: true, wiezy: true }).partial().extend({ rodzaj: z.enum(PODPORY).optional() }).strict(),
  przegub: z.strictObject({ x: m('od lewego końca').optional(), rodzaj: z.enum(klucze(RODZAJE_PRZEGUBOW)).optional() }),
};

const silyZestawu = {
  N: z.number().optional().describe('ściskanie dodatnie'), H: z.number().optional().describe('na głowicy'), Hbok: z.number().optional(),
  gora: z.number().optional(), dol: z.number().optional(), goraBok: z.number().optional(), dolBok: z.number().optional(),
};

const otwor = z.strictObject({ x: m('lewy dolny róg'), y: m('lewy dolny róg'), b: m(), h: m() });

const obciazeniePowierzchni = z.union([
  z.strictObject({ P: z.number().describe('w dół'), x: m(), y: m('w ścianie na krawędzi'), dzialanie }),
  z.strictObject({ q: z.number().describe('kN/m na krawędzi ściany, kN/m² na płycie'), x: m('na krawędzi albo w płycie'), y: m(), obszar: z.array(z.strictObject({ x: z.number(), y: z.number() })).min(3).optional().describe('część płyty'), dzialanie }),
]);

const { miejscowosc, wysokoscNpm, snieg, wiatr, hala } = zUstawieniaKlimatu.shape;

const zKlimat = z.strictObject({
  miejscowosc: miejscowosc.describe('ustawia strefy i wysokość; dla innej podaj je same'), wysokoscNpm: wysokoscNpm.optional(), snieg: snieg.partial().strict().optional(), wiatr: wiatr.partial().strict().optional(), hala: hala.partial().strict().optional(),
}).describe('śnieg i wiatr na ramę hali: słupy i dach; pominięte pola są takie jak na ekranie');

const zWarstwyGruntu = zProfilGruntu.shape.warstwy.element.partial().required({ rodzaj: true, strop: true }).strict().describe('pierwsza ma strop 0 i zastępuje dotychczasowy grunt; ciężar, kąt, spójność i moduły pominięte program bierze z tablic dla rodzaju i stanu; od modułów zależy osiadanie');

export const zStropRygla = liniowe.shape.zeStropu.unwrap().shape.strop;

export const zWarstwyPodlogi = zStropRygla.shape.warstwy;

const [, linioweRamy] = zObciazenieUkladu.options;

const bezStropuWObciazeniu = [linioweRamy.omit({ zeStropu: true }), ...zObciazenieUkladu.options.filter((o) => o !== linioweRamy)];

const poleStropu = { ...zStropRygla.omit({ id: true }).shape, uzytkowanie: zStropRygla.shape.uzytkowanie.describe('ustawia też q z normy') };

const polaStropu = Object.fromEntries(Object.entries(poleStropu).map(([k, v]) => [`stropy.<id>.${k}`, v]));

const { rozklad: _, ...poleStropuBelki } = poleStropu;

const zNowyStrop = zStropRygla.omit({ id: true, rozklad: true }).partial().extend({ rygle: z.array(z.string()).min(1).describe('na których leży'), szerokosc: z.number().positive().optional().describe('pasma, z którego rygiel zbiera, czyli zwykle rozstaw ram') }).strict().describe('warstwy w kN/m² dają obciążenie rygla w kN/m; czego nie podasz, jest takie jak na ekranie');

const { roznica, roznicaBok, rownomierna } = temperatura.shape;

const zRuch = wymagane(zObciazenieUkladu.options.flatMap((o) => ('ruch' in o.shape ? [o.shape.ruch] : [])).at(0), 'schemat osiadania podpory');

const zWlasnyMaterial = z.strictObject({ E: z.number().positive().optional().describe('samo E zmienia też G w tym samym stosunku'), G: z.number().positive().optional(), alfaT: z.number().nonnegative().optional(), ciezar: z.number().nonnegative().optional() });

export const RODZAJE_OPISU = ['belka', 'belka stalowa', 'konstrukcja', 'słup', 'stopa', 'strop', 'ściana', 'płyta'] as const;

export type RodzajOpisu = (typeof RODZAJE_OPISU)[number];

interface OpisRodzaju {
  schemat: z.ZodType;
  wlasnePola: z.ZodObject;
  dodawane: Record<string, z.ZodType>;
  przyklady: readonly PolaJson[];
}

export const OPISY: Record<RodzajOpisu, OpisRodzaju> = {
  belka: {
    schemat: zProjekt.omit({ wersja: true, agent: true, zadanieOdProwadzacego: true, przekroj: true, obciazenia: true }),
    wlasnePola: z.object({ dlugosc: m('przenosi też podpory, obciążenia i strefy prętów'), 'belka.podpory.<id>.x': m('między sąsiednimi'), 'belka.podpory.<id>.rodzaj': z.enum(PODPORY), przekroj: zPrzekroj.describe('cały kształt jako obiekt'), 'obciazenia.<id>.<pole>': z.unknown().describe('pola jak w dodaj: obciazenie') }),
    dodawane: dodawaneDoBelki,
    przyklady: [
      { co: 'ustaw', gdzie: 'przekroj.h', wartosc: 600 },
      { co: 'dodaj', rodzaj: 'obciazenie', dane: { rodzaj: 'liniowe', nazwa: 'Użytkowe', dzialanie: 'A', q1: 4, q2: 4 } },
      { co: 'dodaj', rodzaj: 'prety', dane: { polozenie: 'dol', liczba: 3, srednica: 20 } },
    ],
  },
  'belka stalowa': {
    schemat: zElementBelkaStalowa.pick({ gatunek: true, obciazenieNa: true, metoda: true, ugiecieGraniczne: true }),
    wlasnePola: z.object({
      rozpietosc: m('od 1 do 30'), profil: z.string().describe('IPE, HEA albo HEB, np. IPE 300; najlżejszy podaje dobierz'),
      'gornyPas.trzyma': z.enum(['nikt', 'belki', 'plyta']).describe('co nie daje mu uciec w bok; belki = jedna w środku'), 'gornyPas.gdzie': z.union([z.array(z.number()), z.number().int()]).describe('miejsca belek poprzecznych od lewej podpory albo ich liczba, wtedy stoją równo'),
      'strop.rozstaw': m('z tego pasa belka zbiera obciążenie'), ...Object.fromEntries(Object.entries(poleStropuBelki).map(([k, v]) => [`strop.${k}`, v])),
    }),
    dodawane: {},
    przyklady: [{ co: 'ustaw', gdzie: 'rozpietosc', wartosc: 7.5 }, { co: 'ustaw', gdzie: 'gornyPas.gdzie', wartosc: [2.5, 5] }, { co: 'ustaw', gdzie: 'strop.rozstaw', wartosc: 3 }],
  },
  konstrukcja: {
    schemat: z.object({ materialy: zUklad.shape.materialy, obciazenia: z.array(z.union(bezStropuWObciazeniu)) }),
    wlasnePola: z.object({
      'prety.<id>.dlugosc': m('rozsuwa konstrukcję'), 'prety.<id>.przekroj': zPrzekroj.describe('cały kształt albo jego pole'), 'prety.<id>.profil': z.string().nullable().describe('np. HEB 200, IPE 300, RK 100x100x5; null = z powrotem beton'), 'prety.<id>.material': zWlasnyMaterial.nullable().describe('null = zwykły beton albo stal'), 'wezly.<id>.x': m(), 'wezly.<id>.y': m(), 'wezly.<id>.z': m(), 'wezly.<id>.podpora': z.enum(PODPORY).nullable().describe('null = bez podpory'),
      ciezarWlasny: z.boolean(), kratownica: z.boolean(), ...polaStropu, 'klimat.<pole>': z.unknown().describe('pola jak w dodaj: klimat; null zdejmuje'),
    }),
    dodawane: {
      klimat: zKlimat,
      strop: zNowyStrop,
      pret: z.strictObject({ od: koniecPreta, do: koniecPreta, kratownica: z.boolean().optional(), profil: z.string().optional().describe('stalowy, np. HEB 200') }),
      kopia: z.union([
        z.strictObject({ prety: kopiowane, przesun: przesuniecie.describe('m, o ile dalej stoi każda następna'), razy, polacz: z.boolean().optional().describe('rygle między kopiami; bez tego pola łączą się tylko kopie w głąb, czyli wzdłuż z') }),
        z.strictObject({ prety: kopiowane, lustro: z.strictObject({ os: z.enum(OSIE), miejsce: m('gdzie na tej osi stoi lustro') }) }),
        z.strictObject({ prety: kopiowane, obrot: z.strictObject({ wokol: z.enum(OSIE), srodek: koniecPreta, stopnie: z.number() }), razy }),
      ]).describe('podpory i obciążenia idą razem z prętami, a wspólne węzły sklejają się w jeden'),
      podpora: z.strictObject({ wezel: z.string(), rodzaj: z.enum(PODPORY).optional(), kat: z.number().optional() }),
      przegub: z.union([z.strictObject({ wezel: z.string() }), z.strictObject({ pret: z.string(), koniec: z.enum(['od', 'do']) })]),
      stopa: z.strictObject({ wezel: z.string().describe('dół słupa; rama dostaje wtedy obwiednię') }),
      obciazenie: z.union([
        z.strictObject({ pret: z.string(), q: z.number().describe('kN/m, na całej długości, chyba że podasz x1 i x2; w dół i w górę na pręcie skośnym to kN na metr rzutu poziomego'), kierunek, dzialanie, schemat, x1: m().optional(), x2: m().optional(), nazwa: z.string().max(80).optional() }),
        z.strictObject({ ...wezelAlboPret, P: z.number(), kierunek, dzialanie, schemat }),
        z.strictObject({ ...wezelAlboPret, M: z.number().describe('zgodnie z zegarem'), dzialanie, schemat }),
        z.strictObject({ prety: z.array(z.string()).min(1).describe('ogrzane albo oziębione'), rownomierna, roznica: roznica.optional(), roznicaBok, schemat }),
        z.strictObject({ wezel: z.string().describe('z podporą'), ruch: zRuch.describe('tylko w kierunkach, w których podpora trzyma; w dół to ujemne y'), schemat }),
      ]),
    },
    przyklady: [{ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'BC', q: 12 } }, { co: 'ustaw', gdzie: 'prety.BC.dlugosc', wartosc: 7 }, { co: 'ustaw', element: 'BC', gdzie: 'zbrojenie.prety.dol-1.srednica', wartosc: 25 }, { co: 'dodaj', rodzaj: 'kopia', dane: { przesun: { z: -6 }, razy: 5 } }, { co: 'dodaj', rodzaj: 'klimat', dane: { miejscowosc: 'Kraków', hala: { dlugosc: 48, rozstaw: 6 } } }],
  },
  słup: {
    schemat: zElementSlup.omit({ id: true, rodzaj: true, prety: true }),
    wlasnePola: z.object({ wysokosc: m('tylko słup samodzielny'), przekroj: z.unknown().describe('{ksztalt: prostokat, b, h} albo {ksztalt: kolo, srednica}, mm'), beton: z.string(), podparcie: z.enum(klucze(PODPARCIA)).describe(Object.entries(PODPARCIA).map(([k, v]) => `${k} = ${v.podpis}`).join(', ')), ...Object.fromEntries(Object.entries(silyZestawu).map(([k, v]) => [`zestawy.<nr>.${k}`, v])) }),
    dodawane: { zestaw: z.strictObject({ nazwa: z.string().max(80).optional(), ...silyZestawu }) },
    przyklady: [{ co: 'ustaw', gdzie: 'zestawy.0.N', wartosc: 1200 }, { co: 'dodaj', rodzaj: 'zestaw', dane: { nazwa: 'Wiatr', N: 700, gora: 60, dol: 30 } }],
  },
  stopa: {
    schemat: zElementStopa.omit({ id: true, rodzaj: true, wezel: true, stopa: true }),
    wlasnePola: z.object({ ksztalt: z.enum(['plaska', 'schodkowa', 'lawa']), L: m('wzdłuż x'), B: m('w poprzek'), wysokosc: m('cała'), glebokosc: m(), 'przesuniecie.L': m(), 'przesuniecie.B': m(), 'slup.L': z.number(), 'slup.B': z.number(), zbrojenie: zElementStopa.shape.stopa.shape.zbrojenie }),
    dodawane: { zestaw: zZestawSilStopy.omit(bezId).partial().strict(), warstwa: zWarstwyGruntu },
    przyklady: [{ co: 'ustaw', gdzie: 'L', wartosc: 2.4 }, { co: 'ustaw', gdzie: 'grunt.q', wartosc: 220 }, { co: 'dodaj', rodzaj: 'warstwa', dane: { rodzaj: 'piasekDrobny', strop: 0, stan: 0.6 } }],
  },
  strop: {
    schemat: zTeczka.pick({ nazwa: true, ustawienia: true, polaczenia: true }),
    wlasnePola: z.object({
      'rzut.dlugosc': m(), 'rzut.szerokosc': m(), 'rzut.slupy': z.number().int(), 'rzut.podciagi': z.number().int(), 'rzut.zebra': z.number().int(),
      obciazenieStale: z.number().describe('bez ciężaru stropu; zastępuje warstwyPodlogi jedną liczbą'), warstwyPodlogi: zWarstwyPodlogi.describe('bez płyty, bo jej ciężar liczy się z grubości; suma daje obciazenieStale'), obciazenieZmienne: z.number(), 'elementy.<id>.plyta.grubosc': z.number().describe('zmienia też półki belek'),
    }),
    dodawane: {
      element: z.strictObject({ rodzaj: z.enum(klucze(NAZWA_NOWEGO)) }),
      polaczenie: z.strictObject({ z: z.strictObject({ ...sztuka, podpora: z.string().describe('id podpory, w słupie podstawa') }), do: z.strictObject({ ...sztuka, x: m('na belce').optional() }) }),
    },
    przyklady: [{ co: 'ustaw', gdzie: 'rzut.dlugosc', wartosc: 20 }, { co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 }, { co: 'ustaw', element: 'zebro', gdzie: 'przekroj.h', wartosc: 500 }],
  },
  ściana: {
    schemat: z.unknown(),
    wlasnePola: z.object({ grubosc: z.number(), 'otwory.<id>.x': m('od lewego dolnego rogu ściany'), 'otwory.<id>.y': m(), 'otwory.<id>.b': m(), 'otwory.<id>.h': m(), 'obrys.<naroże>.x': m(), 'obrys.<naroże>.y': m(), ciezarWlasny: z.boolean(), 'obciazenia.<id>.q': z.number().describe('kN/m'), 'obciazenia.<id>.dzialanie': z.enum(ODDZIALYWANIA), 'materialy.beton': z.string(), 'zbrojenie.srednica': z.number() }),
    dodawane: { otwor, podpora: z.strictObject({ x: m(), y: m(), rodzaj: z.enum(['nieprzesuwna', 'przesuwna', 'krawedz']) }), obciazenie: obciazeniePowierzchni, pret: z.strictObject({ od: koniecPreta, do: koniecPreta }).describe('pręt kratownicy') },
    przyklady: [{ co: 'ustaw', gdzie: 'otwory.O1.x', wartosc: 1.8 }, { co: 'ustaw', gdzie: 'grubosc', wartosc: 300 }],
  },
  płyta: {
    schemat: z.unknown(),
    wlasnePola: z.object({ grubosc: z.number(), narozaMogaSieUniesc: z.boolean(), ciezarWlasny: z.boolean(), 'obciazenia.<id>.q': z.number().describe('kN/m²'), 'obciazenia.<id>.dzialanie': z.enum(ODDZIALYWANIA), 'obrys.<naroże>.x': m(), 'obrys.<naroże>.y': m(), 'materialy.beton': z.string(), 'zbrojenie.srednica': z.number(), 'srodowisko.ekspozycja': z.string().describe('klasa ekspozycji, od niej zależy dopuszczalna rysa'), 'srodowisko.wilgotnosc': z.number().describe('%') }),
    dodawane: { otwor, podpora: z.strictObject({ x: m(), y: m(), rodzaj: z.enum(['podparta', 'utwierdzona', 'slup']) }), obciazenie: obciazeniePowierzchni },
    przyklady: [{ co: 'ustaw', gdzie: 'grubosc', wartosc: 200 }, { co: 'dodaj', rodzaj: 'podpora', dane: { x: 3, y: 3, rodzaj: 'slup' } }],
  },
};
