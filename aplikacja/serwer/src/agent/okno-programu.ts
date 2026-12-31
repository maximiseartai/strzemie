import type { Tresc } from '@strzemie/dokumenty';
import { KOMUNIKATY, niepewna, odmowa, oknoPolecenia, oknoWPamieci, tylkoCzyta, zOdpowiedz, type Odpowiedz, type Okno, type Polecenie } from '@strzemie/narzedzia';
import { cytat, idy, nic, nieWiadomo, zdanie, type NicSieNieStalo, type Zdanie } from '@strzemie/narzedzia/zdanie';
import { z } from 'zod';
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
  let przeniesione = 0;
  let byloOkno = false;

  const ktoOdpowiada = async ({ token, wersja: zPliku }: PlikAgenta, adres: string, przerwij: AbortSignal | undefined): Promise<Kto> => {
    const liczba = nowaLiczba();
    const zaDlugo = AbortSignal.timeout(NAJDLUZEJ_NA_DOWOD_MS);

    const odp = await zapytaj(`${adres}${SCIEZKA_DOWODU}`, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liczba }), signal: przerwij ? AbortSignal.any([przerwij, zaDlugo]) : zaDlugo,
    }).then(async (o) => ({ status: o.status, tresc: o.ok ? zDowod.safeParse(await o.json()).data : undefined })).catch((cause: unknown) => {
      if (przerwij?.aborted) throw cause;

      return null;
    });

    if (odp?.tresc && takieSame(odp.tresc.dowod, dowodZnajomosciTokenu({ token, port: Number(new URL(adres).port), liczba }))) return 'Strzemię';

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

    if (odp.status >= BLAD_SERWERA) return { stan: 'zerwane' };

    if (!odp.ok) return { stan: 'odpowiedz', odpowiedz: odmowa(nic`Strzemię nie przyjęło polecenia: ${cytat(odp.tresc)}`) };
    const w = zOdProgramu.safeParse(JSON.parse(odp.tresc));

    if (!w.success || w.data.wersja !== wersja) return { stan: 'odpowiedz', odpowiedz: niepewna(nieWiadomo(inneWersjePoWyslaniu(w.success ? w.data.wersja : 'inną', wersja))) };

    return { stan: 'odpowiedz', odpowiedz: w.data.odpowiedz ?? { stan: 'nic' } };
  };

  const doPrzeniesienia = (): readonly Tresc[] => pamiec.prace().slice(przeniesione);

  const przenies = async (kto: string, przerwij: AbortSignal): Promise<Odpowiedz | null> => {
    const teraz = await wyslij(kto, { co: 'migawka' }, przerwij);

    if (teraz.stan !== 'odpowiedz' || bezOkna(teraz)) return null;

    if (teraz.odpowiedz.stan !== 'migawka') return teraz.odpowiedz;
    let { wersja: naEkranie } = teraz.odpowiedz;

    for (const tresc of doPrzeniesienia()) {
      const po = await wyslij(kto, { co: 'otworz', wersja: naEkranie, tresc, opis: 'projekt z pracy bez okna' }, przerwij);

      if (po.stan !== 'odpowiedz') return null;

      if (po.odpowiedz.stan !== 'zrobiono') return po.odpowiedz;
      przeniesione++;
      naEkranie = po.odpowiedz.wersja;
    }

    byloOkno = true;

    return { stan: 'zrobiono', wersja: naEkranie };
  };

  return {
    wykonaj: async (polecenie, zlecajacy) => {
      const { kto, przerwij } = zlecajacy;

      if (doPrzeniesienia().length > 0) {
        const wOknie = await przenies(kto, przerwij);

        if (wOknie && wOknie.stan !== 'zrobiono') return wOknie;

        if (wOknie && oknoPolecenia(polecenie) === ID_PAMIECI) return odmowa(nic`Strzemię już działa i ten projekt jest teraz otwarty w jego oknie, w wersji ${idy([wOknie.wersja])}. Nic więcej nie zmieniono. Powtórz to z tą wersją.`);
      }

      const o = await wyslij(kto, polecenie, przerwij);
      const brak = bezOkna(o);

      if (o.stan === 'odpowiedz' && !brak) {
        byloOkno ||= o.odpowiedz.stan !== 'odmowa';

        return o.odpowiedz;
      }

      if (byloOkno) {
        if (o.stan === 'odpowiedz') return o.odpowiedz;

        return o.stan === 'zerwane' && !tylkoCzyta(polecenie) ? niepewna(KOMUNIKATY.zamknietoWTrakcie) : odmowa(KOMUNIKATY.programZamkniety);
      }

      const wynik = await pamiec.wykonaj(polecenie, zlecajacy);

      const strona = plik()?.strona;

      return wynik.stan === 'migawka' && wynik.bezOkna && brak ? { ...wynik, bezOkna: { ...wynik.bezOkna, ...brak, ...(strona !== undefined && { strona }) } } : wynik;
    },
    przedstaw: async (kto) => { await wyslij(kto, null); },
    wPamieci: doPrzeniesienia,
  };
}
