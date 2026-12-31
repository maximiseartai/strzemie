import type { Tresc } from '@strzemie/dokumenty';
import { KOMUNIKATY, NIE_POWTARZAJ, niepewna, odmowa, oknoPolecenia, oknoWPamieci, tylkoCzyta, zOdpowiedz, type Odpowiedz, type Okno, type Polecenie, type Zlecajacy } from '@strzemie/narzedzia';
import { cytat, idy, nic, nieWiadomo, zdanie, type NicSieNieStalo, type Zdanie } from '@strzemie/narzedzia/zdanie';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { dowodZnajomosciTokenu, nowaLiczba, SCIEZKA_DOWODU, takieSame, zDowod } from './dowod.ts';
import type { PlikAgenta } from './plik.ts';

const zOdProgramu = z.object({ wersja: z.string(), odpowiedz: zOdpowiedz.nullable() });

const zOdrzuconePolaczenie = z.object({ cause: z.object({ code: z.literal('ECONNREFUSED') }) });

type Kto = 'Strzemię' | 'inna wersja' | 'ktoś inny';

const NAJDLUZEJ_NA_DOWOD_MS = 5000;

type OdProgramu = { stan: 'nieDziala' } | { stan: 'zerwane' } | { stan: 'odpowiedz'; odpowiedz: Odpowiedz };

const inneWersje = (program: string, nasza: string): NicSieNieStalo => nic`Strzemię ma wersję ${idy([program])}, a agent uruchomił wersję ${idy([nasza])}. Poproś użytkownika, żeby uruchomił agenta jeszcze raz.`;

const inneWersjePoWyslaniu = (program: string, nasza: string): Zdanie => zdanie`Strzemię ma wersję ${idy([program])}, a agent uruchomił wersję ${idy([nasza])}, więc nie wiadomo, czy zmiana doszła. Poproś użytkownika, żeby uruchomił agenta jeszcze raz.`;

const BLAD_SERWERA = 500;

const ID_PAMIECI = 'pamiec';

const NAJWIECEJ_PROB_PRZENIESIENIA = 3;

export interface OknoProgramu extends Okno {
  przedstaw(kto: string): Promise<void>;
  wPamieci(): readonly Tresc[];
}

export interface Polaczenie {
  plik(): PlikAgenta | null;
  wyslij(adres: string, o: RequestInit): Promise<Pick<Response, 'ok' | 'status' | 'text' | 'json'>>;
}

function bezOkna(o: OdProgramu): { adres: string | null } | null {
  if (o.stan !== 'odpowiedz') return { adres: null };

  return o.odpowiedz.stan === 'brakOkna' ? { adres: o.odpowiedz.adres } : null;
}

export function oknoProgramu({ plik, wyslij: zapytaj }: Polaczenie, wersja: string): OknoProgramu {
  const pamiec = oknoWPamieci(undefined, ID_PAMIECI);
  const numery = new WeakMap<Tresc, string>();
  const przeniesione = new Set<string>();
  let byloOkno = false;
  let poprzednie: Promise<unknown> = Promise.resolve();

  const poKolei = <T>(praca: () => Promise<T>): Promise<T> => {
    const wynik = poprzednie.then(praca);
    poprzednie = wynik.catch(() => undefined);

    return wynik;
  };

  const numerTresci = (tresc: Tresc): string => {
    const numer = numery.get(tresc) ?? randomUUID();
    numery.set(tresc, numer);

    return numer;
  };

  const ktoOdpowiada = async ({ token, wersja: zPliku }: PlikAgenta, adres: string, przerwij: AbortSignal | undefined): Promise<Kto> => {
    const liczba = nowaLiczba();
    const zaDlugo = AbortSignal.timeout(NAJDLUZEJ_NA_DOWOD_MS);

    const odp = await zapytaj(`${adres}${SCIEZKA_DOWODU}`, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liczba }), signal: przerwij ? AbortSignal.any([przerwij, zaDlugo]) : zaDlugo,
    }).then(async (o) => ({ status: o.status, dowod: o.ok ? odczytaj(zDowod, await o.json()) : null })).catch((cause: unknown) => {
      if (przerwij?.aborted) throw cause;

      return null;
    });

    if (odp?.dowod?.ok && takieSame(odp.dowod.dane.dowod, dowodZnajomosciTokenu({ token, port: Number(new URL(adres).port), liczba }))) return 'Strzemię';

    return odp?.status === 404 && zPliku !== wersja ? 'inna wersja' : 'ktoś inny';
  };

  const wyslij = async (kto: string, polecenie: Polecenie | null, przerwij?: AbortSignal): Promise<OdProgramu> => {
    const dane = plik();

    if (!dane) return { stan: 'odpowiedz', odpowiedz: odmowa(KOMUNIKATY.wylaczony) };

    if (!dane.adres) return { stan: 'nieDziala' };
    const odpowiada = await ktoOdpowiada(dane, dane.adres, przerwij);

    if (odpowiada === 'inna wersja') return { stan: 'odpowiedz', odpowiedz: odmowa(inneWersje(dane.wersja, wersja)) };

    if (odpowiada === 'ktoś inny') return { stan: 'nieDziala' };

    const odp = await zapytaj(`${dane.adres}/okno`, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dane.token}` }, body: JSON.stringify({ kto, polecenie }), ...(przerwij && { signal: przerwij }),
    }).then(async (o) => ({ ok: o.ok, status: o.status, tresc: await o.text() })).catch((cause: unknown) => {
      if (przerwij?.aborted) throw cause;

      return zOdrzuconePolaczenie.safeParse(cause).success ? 'nieDziala' : 'zerwane';
    });

    if (odp === 'nieDziala' || odp === 'zerwane') return { stan: odp };

    if (odp.status === 404) return { stan: 'nieDziala' };

    if (odp.status >= BLAD_SERWERA) return { stan: 'odpowiedz', odpowiedz: polecenie && !tylkoCzyta(polecenie) ? niepewna(nieWiadomo(zdanie`Strzemię przerwało polecenie. ${NIE_POWTARZAJ}`)) : odmowa(nic`Strzemię nie odpowiedziało na pytanie.`) };

    if (!odp.ok) return { stan: 'odpowiedz', odpowiedz: odmowa(nic`Strzemię nie przyjęło polecenia: ${cytat(odp.tresc)}`) };
    const w = odczytajJson(zOdProgramu, odp.tresc);

    if (!w.ok || w.dane.wersja !== wersja) return { stan: 'odpowiedz', odpowiedz: niepewna(nieWiadomo(inneWersjePoWyslaniu(w.ok ? w.dane.wersja : 'inną', wersja))) };

    return { stan: 'odpowiedz', odpowiedz: w.dane.odpowiedz ?? { stan: 'nic' } };
  };

  const oknoJuzJest = (): boolean => byloOkno;

  const doPrzeniesienia = (): readonly Tresc[] => pamiec.prace().filter((tresc) => !przeniesione.has(numerTresci(tresc)));

  const otworzKolejne = async (kto: string, wersjaOkna: string, przerwij: AbortSignal): Promise<Odpowiedz | null> => {
    let naEkranie = wersjaOkna;

    for (const tresc of doPrzeniesienia()) {
      const idPracy = numerTresci(tresc);
      const po = await wyslij(kto, { co: 'otworz', wersja: naEkranie, tresc, opis: 'projekt z pracy bez okna', idPracy }, przerwij);

      if (po.stan !== 'odpowiedz') return null;

      if (po.odpowiedz.stan !== 'zrobiono') return po.odpowiedz;
      przeniesione.add(idPracy);
      naEkranie = po.odpowiedz.wersja;
    }

    byloOkno = true;

    return { stan: 'zrobiono', wersja: naEkranie };
  };

  const przenies = async (kto: string, przerwij: AbortSignal): Promise<Odpowiedz | null> => {
    const wczesniej = przeniesione.size;

    for (let proba = 1; ; proba++) {
      const teraz = await wyslij(kto, { co: 'migawka' }, przerwij);

      if (teraz.stan !== 'odpowiedz' || bezOkna(teraz)) return null;
      const po = teraz.odpowiedz.stan === 'migawka' ? await otworzKolejne(kto, teraz.odpowiedz.wersja, przerwij) : teraz.odpowiedz;

      if (po?.stan === 'konflikt' && proba < NAJWIECEJ_PROB_PRZENIESIENIA) continue;

      return po === null || po.stan === 'zrobiono' || przeniesione.size === wczesniej ? po : niepewna(KOMUNIKATY.czescPrzeniesiona);
    }
  };

  const wPamieci = async (polecenie: Polecenie, zlecajacy: Zlecajacy, brak: { adres: string | null } | null): Promise<Odpowiedz> => {
    const wynik = await pamiec.wykonaj(polecenie, zlecajacy);
    const strona = plik()?.strona;

    return wynik.stan === 'migawka' && wynik.bezOkna && brak ? { ...wynik, bezOkna: { ...wynik.bezOkna, ...brak, ...(strona !== undefined && { strona }) } } : wynik;
  };

  const wykonaj = async (polecenie: Polecenie, zlecajacy: Zlecajacy): Promise<Odpowiedz> => {
    const { kto, przerwij } = zlecajacy;

    const wOknie = await poKolei(async () => (doPrzeniesienia().length > 0 ? przenies(kto, przerwij) : null));

    if (wOknie && wOknie.stan !== 'zrobiono') return wOknie;

    if (wOknie && oknoPolecenia(polecenie) === ID_PAMIECI) return odmowa(nic`Strzemię już działa i ten projekt jest teraz otwarty w jego oknie, w wersji ${idy([wOknie.wersja])}. Nic więcej nie zmieniono. Powtórz to z tą wersją.`);

    const o = await wyslij(kto, polecenie, przerwij);
    const brak = bezOkna(o);

    if (o.stan === 'odpowiedz' && !brak) {
      byloOkno ||= o.odpowiedz.stan !== 'odmowa';

      return o.odpowiedz;
    }

    if (o.stan === 'zerwane' && !tylkoCzyta(polecenie) && oknoPolecenia(polecenie) !== ID_PAMIECI) return niepewna(KOMUNIKATY.zamknietoWTrakcie);

    if (byloOkno) return o.stan === 'odpowiedz' ? o.odpowiedz : odmowa(KOMUNIKATY.programZamkniety);

    const zPamieci = await poKolei(async () => (oknoJuzJest() ? null : wPamieci(polecenie, zlecajacy, brak)));

    return zPamieci ?? wykonaj(polecenie, zlecajacy);
  };

  return {
    wykonaj,
    przedstaw: async (kto) => { await wyslij(kto, null); },
    wPamieci: doPrzeniesienia,
  };
}
