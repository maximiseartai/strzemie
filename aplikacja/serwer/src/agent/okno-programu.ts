import { KOMUNIKATY, odmowa, oknoWersji, oknoWPamieci, zOdpowiedz, type Odpowiedz, type Okno, type Polecenie } from '@strzemie/narzedzia';
import { z } from 'zod';
import { odczytajPlik } from './plik.ts';

const zOdProgramu = z.object({ wersja: z.string(), odpowiedz: zOdpowiedz.nullable() });

type OdProgramu = { stan: 'nieDziala' } | { stan: 'odpowiedz'; odpowiedz: Odpowiedz };

const inneWersje = (program: string, nasza: string): string => `Strzemię ma wersję ${program}, a agent uruchomił wersję ${nasza}. Poproś użytkownika, żeby uruchomił agenta jeszcze raz.`;

const ID_PAMIECI = 'pamiec';

const dotyczyPamieci = (p: Polecenie): boolean => ('wersja' in p ? oknoWersji(p.wersja) : p.okno) === ID_PAMIECI;

export interface OknoProgramu extends Okno {
  przedstaw(kto: string): Promise<void>;
}

export function oknoProgramu(plik: string, wersja: string): OknoProgramu {
  const pamiec = oknoWPamieci(undefined, ID_PAMIECI);
  let doPrzeniesienia = false;
  let byloOkno = false;

  const bezOkna = (o: OdProgramu): { adres: string | null } | null => {
    if (o.stan === 'nieDziala') return { adres: null };

    return o.odpowiedz.stan === 'brakOkna' && !byloOkno ? { adres: o.odpowiedz.adres } : null;
  };

  const wyslij = async (kto: string, polecenie: Polecenie | null, przerwij?: AbortSignal): Promise<OdProgramu> => {
    const dane = odczytajPlik(plik);

    if (!dane) return { stan: 'odpowiedz', odpowiedz: odmowa(KOMUNIKATY.wylaczony) };

    if (!dane.adres) return { stan: 'nieDziala' };

    const odp = await fetch(`${dane.adres}/okno`, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dane.token}` }, body: JSON.stringify({ kto, polecenie }), ...(przerwij && { signal: przerwij }),
    }).catch((cause: unknown) => {
      if (przerwij?.aborted) throw cause;

      return null;
    });

    if (!odp || odp.status === 404) return { stan: 'nieDziala' };

    if (!odp.ok) return { stan: 'odpowiedz', odpowiedz: odmowa(await odp.text()) };
    const w = zOdProgramu.safeParse(await odp.json());

    if (!w.success || w.data.wersja !== wersja) return { stan: 'odpowiedz', odpowiedz: odmowa(inneWersje(w.success ? w.data.wersja : 'inną', wersja)) };
    const { odpowiedz } = w.data;
    byloOkno ||= odpowiedz?.stan === 'migawka';

    return { stan: 'odpowiedz', odpowiedz: odpowiedz ?? { stan: 'nic' } };
  };

  const przenies = async (kto: string, przerwij: AbortSignal): Promise<Odpowiedz | null> => {
    const teraz = await wyslij(kto, { co: 'migawka' }, przerwij);

    if (teraz.stan === 'nieDziala' || bezOkna(teraz)) return null;

    if (teraz.odpowiedz.stan !== 'migawka') return teraz.odpowiedz;
    const po = await wyslij(kto, { co: 'otworz', wersja: teraz.odpowiedz.wersja, tresc: pamiec.tresc(), opis: 'projekt z pracy bez okna' }, przerwij);

    if (po.stan === 'nieDziala') return null;

    if (po.odpowiedz.stan !== 'zrobiono') return po.odpowiedz;
    doPrzeniesienia = false;

    return { stan: 'zrobiono', wersja: po.odpowiedz.wersja };
  };

  return {
    wykonaj: async (polecenie, zlecajacy) => {
      const { kto, przerwij } = zlecajacy;

      if (doPrzeniesienia) {
        const przeniesione = await przenies(kto, przerwij);

        if (przeniesione && przeniesione.stan !== 'zrobiono') return przeniesione;

        if (przeniesione && dotyczyPamieci(polecenie)) return odmowa(`Strzemię już działa i ten projekt jest teraz otwarty w jego oknie, w wersji ${przeniesione.wersja}. Nic więcej nie zmieniono. Powtórz to z tą wersją.`);
      }

      const o = await wyslij(kto, polecenie, przerwij);
      const brak = bezOkna(o);

      if (o.stan === 'odpowiedz' && !brak) return o.odpowiedz;
      const wynik = await pamiec.wykonaj(polecenie, zlecajacy);

      if (wynik.stan === 'zrobiono') doPrzeniesienia = true;

      return wynik.stan === 'migawka' && brak ? { ...wynik, bezOkna: brak } : wynik;
    },
    przedstaw: async (kto) => { await wyslij(kto, null); },
  };
}
