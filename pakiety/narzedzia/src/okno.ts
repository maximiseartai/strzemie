import { zIdProjektu, zPochodzenie } from '@strzemie/dokumenty';
import { zJson } from '@strzemie/edycja/json';
import { z } from 'zod';
import { adresStrony, nic, nieWiadomo, zdanie, zNicSieNieStalo, zNieWiadomo, type NicSieNieStalo, type NieWiadomo } from './zdanie.ts';

export const LIMIT_TRESCI = 1024 * 1024;

export const CZEKAJ_NA_OKNO_MS = 15_000;

export const CZEKAJ_NA_CZLOWIEKA_MS = 45_000;

export const CZEKAJ_NA_GEST_MS = 2_000;

export const ZAPAS_NA_ODPOWIEDZ_MS = 2_000;

export const zIdOkna = z.string().regex(/^[a-z0-9]{1,12}$/);

export const zWersja = z.string().regex(/^[a-z0-9]{1,12}\.\d{1,9}$/, 'To nie jest wersja z narzędzia stan.');

export const zWersjaArgumentu = z.string().max(24);

export const idStopy = (wezel: string): string => `stopa-${wezel}`;

export const oknoWersji = (wersja: string): string => wersja.slice(0, wersja.indexOf('.'));

const opis = z.string().min(1).max(300);

const idZapisu = z.string().min(1).max(80);

const nazwa = z.string().trim().min(1).max(120);

export const STRONY_EKRANU = ['dokument', 'znajdz', 'uniesie', 'prety', 'klocki', 'roznica', 'przemieszczenia', 'zadania'] as const;

export const WIDOKI_EKRANU = ['3d', 'wykresy', 'proba', 'obliczenia', 'rzut'] as const;

export const KOLORY = ['brak', 'wytezenie', 'ugiecie', 'betonNaprezenia', 'stalNaprezenia', 'rysy'] as const;

export const STANY_OBCIAZEN = ['teraz', 'sgn', 'charakterystyczna', 'quasiStala'] as const;

export const KAMERY = ['start', 'bok', 'przod', 'gora'] as const;

export const zZmianaEkranu = z.strictObject({
  strona: z.enum(STRONY_EKRANU).optional(),
  widok: z.enum(WIDOKI_EKRANU).optional(),
  otworz: z.string().max(40).optional(),
  zaznacz: z.string().max(40).optional(),
  kolory: z.enum(KOLORY).optional(),
  stanObciazen: z.enum(STANY_OBCIAZEN).optional(),
  x: z.number().nonnegative().optional(),
  kamera: z.enum(KAMERY).optional(),
});

export type ZmianaEkranu = z.infer<typeof zZmianaEkranu>;

export const zPracaBezOkna = zPochodzenie.extend({ id: zIdProjektu, odmiana: zIdProjektu });

export type PracaBezOkna = z.infer<typeof zPracaBezOkna>;

export const zPolecenie = z.discriminatedUnion('co', [
  z.strictObject({ co: z.literal('migawka'), okno: zIdOkna.optional() }),
  z.strictObject({ co: z.literal('zapisz'), wersja: zWersja, tresc: zJson, opis }),
  z.strictObject({ co: z.enum(['cofnij', 'ponow']), wersja: zWersja }),
  z.strictObject({ co: z.literal('otworz'), wersja: zWersja, tresc: zJson, opis, praca: zPracaBezOkna.optional() }),
  z.strictObject({ co: z.literal('otworzZapisany'), wersja: zWersja, id: idZapisu }),
  z.strictObject({ co: z.literal('zapiszKopie'), wersja: zWersja, nazwa }),
  z.strictObject({ co: z.literal('usunZapisany'), wersja: zWersja, id: idZapisu }),
  z.strictObject({ co: z.literal('zapisane'), okno: zIdOkna.optional() }),
  z.strictObject({ co: z.literal('ekran'), wersja: zWersja, zmiana: zZmianaEkranu, zrzut: z.boolean() }),
  z.strictObject({ co: z.literal('pobierz'), wersja: zWersja, plik: z.strictObject({ nazwa: z.string().min(1).max(160), typ: z.string().max(80), base64: z.string() }) }),
  z.strictObject({ co: z.literal('notka'), wersja: zWersja }),
  z.strictObject({ co: z.literal('uloz'), wersja: zWersja, zadanie: zJson }),
]);

export type Polecenie = z.infer<typeof zPolecenie>;

export const zZlecenieOkna = z.object({ nr: z.number(), kto: z.string(), wazneDo: z.number(), polecenie: zPolecenie });

export type ZlecenieOkna = z.infer<typeof zZlecenieOkna>;

export const zZdarzenieOkna = z.discriminatedUnion('co', [z.object({ co: z.literal('polecenie'), zlecenie: zZlecenieOkna }), z.object({ co: z.literal('odloz') }), z.object({ co: z.literal('koniec') })]);

export type ZdarzenieOkna = z.infer<typeof zZdarzenieOkna>;

export const zZgloszoneOkno = z.discriminatedUnion('wlaczony', [z.object({ wlaczony: z.literal(false) }), z.object({ wlaczony: z.literal(true), id: z.string(), klucz: z.string() })]);

export type ZgloszoneOkno = z.infer<typeof zZgloszoneOkno>;

export const zStanAgenta = z.object({
  wlaczony: z.boolean(),
  polaczenie: z.object({ kto: z.string(), kiedy: z.string(), droga: z.enum(['stdio', 'HTTP']) }).nullable(),
  polecenie: z.array(z.string()).nullable(),
  srodowisko: z.record(z.string(), z.string()),
  plikTokenu: z.string(),
  windows: z.boolean(),
  adres: z.string(),
  okna: z.number(),
});

export type StanAgenta = z.infer<typeof zStanAgenta>;

export const czekaNaCzlowieka = ({ co }: Pick<Polecenie, 'co'>): boolean => co === 'usunZapisany';

export const tylkoCzyta = ({ co }: Pick<Polecenie, 'co'>): boolean => co === 'migawka' || co === 'zapisane';

export const oknoPolecenia = (p: Polecenie): string | undefined => ('wersja' in p ? oknoWersji(p.wersja) : p.okno);

export const zEkran = z.object({
  strona: z.string(),
  widok: z.string(),
  otwartyElement: z.object({ id: z.string(), nr: z.number(), nazwa: z.string() }).nullable(),
  zaznaczone: z.string().nullable(),
  widoczne: z.boolean(),
});

export type Ekran = z.infer<typeof zEkran>;

const zZapisany = z.object({ id: z.string(), nazwa: z.string(), zmieniono: z.string() });

export type Zapisany = z.infer<typeof zZapisany>;

export const POWODY_KONFLIKTU = [
  'otwarto dokument', 'użytkownik zmienił dokument', 'na ekranie jest inny dokument', 'agent zmienił dokument', 'agent cofnął zmianę', 'agent ponowił zmianę', 'dokument zmienił się po tamtym odczycie', 'użytkownik zmienił układane zadanie', 'agent ułożył zadanie',
] as const;

export type PowodKonfliktu = (typeof POWODY_KONFLIKTU)[number];

export const zOdpowiedz = z.discriminatedUnion('stan', [
  z.object({
    stan: z.literal('migawka'),
    wersja: zWersja,
    tresc: zJson,
    ekran: zEkran,
    historia: z.object({ cofnij: z.boolean(), ponow: z.boolean() }),
    zadanie: zJson.optional(),
    adres: z.string().optional(),
    bezOkna: z.object({ adres: z.string().nullable(), nietkniete: z.boolean(), strona: z.string().optional() }).optional(),
    inneOkna: z.array(z.object({ okno: z.string(), nazwa: z.string() })).optional(),
  }),
  z.object({ stan: z.literal('zrobiono'), wersja: zWersja }),
  z.object({ stan: z.literal('konflikt'), wersja: zWersja, zmieniono: z.enum(POWODY_KONFLIKTU) }),
  z.object({ stan: z.literal('zajete') }),
  z.object({ stan: z.literal('nic') }),
  z.object({ stan: z.literal('odmowa'), powod: zNicSieNieStalo }),
  z.object({ stan: z.literal('nieWiadomo'), powod: zNieWiadomo }),
  z.object({ stan: z.literal('brakOkna'), adres: z.string() }),
  z.object({ stan: z.literal('zapisane'), lista: z.array(zZapisany) }),
  z.object({ stan: z.literal('ekran'), wersja: zWersja, ekran: zEkran, zrzut: z.object({ typ: z.string(), base64: z.string() }).optional() }),
]);

export type Odpowiedz = z.infer<typeof zOdpowiedz>;

export type Migawka = Extract<Odpowiedz, { stan: 'migawka' }>;

export interface Zlecajacy {
  kto: string;
  przerwij: AbortSignal;
}

export interface Okno {
  wykonaj(polecenie: Polecenie, zlecajacy: Zlecajacy): Promise<Odpowiedz>;
}

export type Odmowa = Extract<Odpowiedz, { stan: 'odmowa' }>;

export type Niepewna = Extract<Odpowiedz, { stan: 'nieWiadomo' }>;

export const odmowa = (powod: NicSieNieStalo): Odmowa => ({ stan: 'odmowa', powod });

export const niepewna = (powod: NieWiadomo): Niepewna => ({ stan: 'nieWiadomo', powod });

export const NIE_POWTARZAJ = zdanie`Nie wiadomo, czy zmiana doszła, więc jej nie powtarzaj.`;

export const KOMUNIKATY = {
  wylaczony: nic`Agent jest wyłączony w Strzemieniu. Poproś użytkownika, żeby go włączył: menu pod nazwą, Agent.`,
  brakOkna: (adres: string) => zdanie`Strzemię działa, ale żadne jego okno nie jest otwarte. Poproś użytkownika, żeby otworzył ${adresStrony(adres)}, i wywołaj stan jeszcze raz.`,
  nieMaTegoOkna: nic`Tego okna już nie ma: zamknięto je albo odświeżono. Nic nie zrobiono. Wywołaj stan i użyj nowej wersji.`,
  zamknietoWTrakcie: nieWiadomo(zdanie`Okno zamknięto albo odświeżono w trakcie. ${NIE_POWTARZAJ}`),
  nicNieOtwarto: (adres: string | null): NicSieNieStalo => nic`${adres === null ? zdanie`Strzemię nie jest uruchomione` : zdanie`Strzemię działa pod adresem ${adresStrony(adres)}, ale nikt go nie otworzył`}, więc nie wiadomo, nad czym pracuje użytkownik. Nic nie policzono. Poproś użytkownika, żeby otworzył Strzemię, albo zacznij nowy dokument przez dokument.`,
  programZamkniety: nic`Strzemię zostało zamknięte razem z dokumentem, na którym pracujesz. Nic nie policzono i nic nie zmieniono. Poproś użytkownika, żeby je uruchomił i otworzył jego okno, a potem wywołaj stan.`,
  nieOdpowiada: nieWiadomo(zdanie`Okno nie odpowiedziało na czas. ${NIE_POWTARZAJ}`),
  czlowiekNieOdpowiedzial: nic`Użytkownik nie potwierdził tego w oknie Strzemienia. Nic nie zrobiono.`,
  czlowiekMogl: nieWiadomo(zdanie`Użytkownik nie odpowiedział na czas albo usuwanie jeszcze trwa. ${NIE_POWTARZAJ}`),
  nieWiadomoCzySkopiowano: nieWiadomo(zdanie`Serwer Strzemienia nie potwierdził zapisu kopii. ${NIE_POWTARZAJ}`),
  nieWiadomoCzyUsunieto: nieWiadomo(zdanie`Serwer Strzemienia nie potwierdził usunięcia. ${NIE_POWTARZAJ}`),
  czescPrzeniesiona: nieWiadomo(zdanie`Część projektów z pracy bez okna jest już otwarta w oknie Strzemienia. Reszta przejdzie przy następnym wywołaniu, a tego polecenia nie wykonano.`),
  zajete: nic`Użytkownik właśnie coś przesuwa albo wpisuje. Nic nie zmieniono. Spróbuj za chwilę.`,
  zadanieStudenta: nic`W oknie jest otwarte zadanie od prowadzącego. Dopóki jest otwarte, agent nie liczy i nie pokazuje danych. Powiedz użytkownikowi, że to zadanie ma rozwiązać sam. Do innej pracy wystarczy, że je zamknie.`,
  belkaZZadania: nic`Na ekranie jest belka z zadania od prowadzącego, więc agent jej nie liczy i nie pokazuje danych. Powiedz użytkownikowi, że to zadanie ma rozwiązać sam. Do innej pracy wystarczy, że otworzy inną belkę.`,
  zadanieWTrakcie: nieWiadomo(zdanie`W trakcie tego polecenia użytkownik otworzył zadanie od prowadzącego. Ekran mógł się już zmienić, więc polecenia nie powtarzaj. Wywołaj stan i sprawdź.`),
} as const;
