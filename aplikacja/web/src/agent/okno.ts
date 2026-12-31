import type { Json } from '@strzemie/edycja/json';
import {
  CZEKAJ_NA_GEST_MS, KOMUNIKATY, niepewna, odmowa, ZAPAS_NA_ODPOWIEDZ_MS, type Niepewna, type Odpowiedz, type Polecenie, type PowodKonfliktu,
} from '@strzemie/narzedzia/okno';
import { cudze, cytat, nic, type NicSieNieStalo } from '@strzemie/narzedzia/zdanie';
import { zachowajWspolne, zDotychczasowymSladem, zeSladem } from '@strzemie/edycja/slad';
import { zadanieZDanych, type Zadanie } from '@strzemie/zadania';
import { sprawdzNowaTresc } from '../api/klient.ts';
import { powiedzOZmianie } from '../api/dymek-cofania.ts';
import { powiadom, zapytaj } from '../api/powiadomienia.tsx';
import { odswiezListe, otworzOdAgenta, otworzPraceAgenta, otworzZapisanyOdAgenta, pobierzPlik, usunZListy, useZapis, zapiszJako, type Kopia, type Usuniecie } from '../api/zapis.ts';
import {
  cofnijNaEkranie, dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, moznaKrok, naZmianeDokumentu, ponowNaEkranie, zakoncz, type Tresc,
} from '../stan/dokument.ts';
import { zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { zmienProjekt } from '../stan/projekt.ts';
import { slowa } from '@strzemie/edycja/slowa';
import { zmienTeczke } from '../stan/teczka.ts';
import { zmienUklad } from '../stan/uklad.ts';
import type { Kierunek } from '../stan/kroki.ts';
import { wydruk } from '../stan/wydruk.ts';
import { useWidok } from '../stan/widok.ts';
import { otworzWczytane, useZadania, zmienZadanie } from '../zadania/stan.ts';
import { useWReku, zajete } from '../gest/w-reku.ts';
import { ekranTeraz, ustawEkran, zrobZrzut } from './ekran.ts';

export interface Zlecenie {
  kto: string;
  wazneDo: number;
  polecenie: Polecenie;
}

let idOkna = 'okno';

let licznik = 1;

let ostatnia = dokument().tresc;

let ostatniaZmiana: PowodKonfliktu = 'otwarto dokument';

let zmieniaAgent: PowodKonfliktu | null = null;

export function ustawIdOkna(id: string): void {
  idOkna = id;
  licznik = 1;
}

naZmianeDokumentu(() => {
  const { tresc } = dokument();

  if (tresc === ostatnia) return;
  ostatniaZmiana = zmieniaAgent ?? (tresc.nazwa === ostatnia.nazwa ? 'użytkownik zmienił dokument' : 'na ekranie jest inny dokument');
  ostatnia = tresc;
  licznik++;
});

const widzianeZadanie = (): Zadanie | null => {
  const { tryb, ukladane } = useZadania.getState();

  return tryb === 'uklada' && ukladane && useWidok.getState().strona === 'zadania' ? ukladane.zadanie : null;
};

let zadanieZWersji = widzianeZadanie();

function pilnujZadania(): void {
  const zadanie = widzianeZadanie();

  if (zadanie === null || zadanie === zadanieZWersji) return;
  zadanieZWersji = zadanie;
  ostatniaZmiana = zmieniaAgent ?? 'użytkownik zmienił układane zadanie';
  licznik++;
}

useZadania.subscribe(pilnujZadania);

useWidok.subscribe(pilnujZadania);

const wersja = (): string => `${idOkna}.${licznik}`;

const zrobiono = (naWersji: string): Odpowiedz => ({ stan: 'zrobiono', wersja: naWersji });

const konflikt = (): Odpowiedz => ({ stan: 'konflikt', wersja: wersja(), zmieniono: ostatniaZmiana });

const trwaGest = (): boolean => zajete() || dokument().gest !== null;

function koniecGestu(doKiedy: number): Promise<boolean> {
  return new Promise((gotowe) => {
    const oddaj = (tak: boolean) => {
      clearTimeout(zegar);
      przestan();
      gotowe(tak);
    };

    const zegar = setTimeout(() => oddaj(false), doKiedy - Date.now());
    const sprawdz = (): void => { if (!trwaGest()) oddaj(true); };

    const slucha = [naZmianeDokumentu(sprawdz), useWReku.subscribe(sprawdz)];
    const przestan = (): void => slucha.forEach((koniec) => koniec());
  });
}

function wstaw(tresc: Tresc): void {
  if (jestPowierzchnia(tresc)) zmienPowierzchnie(() => tresc);
  else if (jestTeczka(tresc)) zmienTeczke(() => tresc);
  else if (jestUkladem(tresc)) zmienUklad(() => tresc);
  else zmienProjekt(() => tresc);
}

const tenSamRodzaj = (a: Tresc, b: Tresc): boolean => [jestBelka, jestUkladem, jestTeczka].every((f) => f(a) === f(b)) && (!jestPowierzchnia(a) || !jestPowierzchnia(b) || a.praca === b.praca);

function jakoAgent(opis: PowodKonfliktu, zmiana: () => void): Odpowiedz {
  zmieniaAgent = opis;

  try {
    zmiana();
  } finally {
    zmieniaAgent = null;
  }

  return zrobiono(wersja());
}

function zapiszZmiane(surowa: Json, opis: string, kto: string): Odpowiedz {
  const nowa = sprawdzNowaTresc(surowa);

  if (!nowa.ok) return odmowa(nic`Nic nie zmieniono. ${cytat(nowa.powod)}`);
  const { tresc: przed } = dokument();

  if (!tenSamRodzaj(przed, nowa.tresc)) return odmowa(nic`Nic nie zmieniono. Na ekranie jest ${cudze(slowa(przed).mianownik)}, a zmiana dotyczy czegoś innego.`);
  const po = zachowajWspolne(przed, { ...nowa.tresc, agent: przed.agent });

  if (po === przed) return { stan: 'nic' };
  zakoncz();
  const wynik = jakoAgent('agent zmienił dokument', () => wstaw(zeSladem(przed, po, { kto, kiedy: new Date().toISOString(), co: opis })));

  if (useWidok.getState().strona === 'nowa') useWidok.setState({ strona: 'belka' });
  powiedzOZmianie(`Agent: ${opis}`);

  return wynik;
}

const HISTORIA = {
  cofnij: { krok: cofnijNaEkranie, zmiana: 'agent cofnął zmianę' },
  ponow: { krok: ponowNaEkranie, zmiana: 'agent ponowił zmianę' },
} as const satisfies Record<Kierunek, { readonly krok: () => void; readonly zmiana: PowodKonfliktu }>;

function wHistorii(co: Kierunek): Odpowiedz {
  const { krok, zmiana } = HISTORIA[co];

  return moznaKrok(co) ? jakoAgent(zmiana, krok) : { stan: 'nic' };
}

async function poOtwarciu(otwieranie: ReturnType<typeof otworzOdAgenta>, naWersji: string): Promise<Odpowiedz> {
  const stan = await otwieranie;

  switch (stan) {
    case 'zamieniono': return zrobiono(wersja());
    case 'zmienił człowiek': return zajalCzlowiek(naWersji);
    case 'czeka konflikt': return odmowa(CZEKA_KONFLIKT);
    case 'nie zapisano poprzedniego': return odmowa(nic`Niczego nie otwarto. Dokumentu, który jest teraz w oknie, nie udało się zapisać, a otwarcie innego by go zgubiło. Powiedz o tym użytkownikowi.`);
    case 'nie ma czego otworzyć': return odmowa(nic`Nie otwarto tego projektu. Id podaje stan z zapisane.`);
    default: return stan satisfies never;
  }
}

async function otworzTresc({ tresc: surowa, opis, praca, wersja: naWersji }: Extract<Polecenie, { co: 'otworz' }>, kto: string, wolno: () => boolean): Promise<Odpowiedz> {
  const nowa = sprawdzNowaTresc(surowa);

  if (!nowa.ok) return odmowa(nic`Niczego nie otwarto. ${cytat(nowa.powod)}`);
  const tresc = zDotychczasowymSladem(nowa.tresc, { kto, kiedy: new Date().toISOString(), co: opis });

  const popraw = (poprawiona: Tresc): void => {
    zakoncz();
    jakoAgent('agent zmienił dokument', () => wstaw(poprawiona));
    powiedzOZmianie(`Agent: ${opis}`);
  };

  return poOtwarciu(praca === undefined ? otworzOdAgenta(tresc, wolno) : otworzPraceAgenta(praca, tresc, { wolno, popraw }), naWersji);
}

const CZEKA_KONFLIKT = nic`Niczego nie otwarto. W oknie Strzemienia czeka pytanie, którą wersję dokumentu zostawić. Musi na nie odpowiedzieć użytkownik.`;

async function zapisane(): Promise<Odpowiedz> {
  await odswiezListe();
  const { lista, brak } = useZapis.getState();

  if (lista === null || brak) return odmowa(nic`Lista zapisanych projektów jest teraz niedostępna.`);

  return { stan: 'zapisane', lista: lista.map(({ id, nazwa, zmieniono }) => ({ id, nazwa, zmieniono })) };
}

type PoWyniku<Wynik extends string> = { readonly [W in Wynik]: (naWersji: string) => W extends 'nie wiadomo' ? Niepewna : Odpowiedz };

const PO_USUNIECIU: PoWyniku<Usuniecie> = {
  'usunięto': zrobiono,
  'usunięto otwarty': () => zrobiono(wersja()),
  'nie usunięto': () => odmowa(nic`Serwer nie usunął projektu. Powód jest w oknie Strzemienia.`),
  'nie wiadomo': () => niepewna(KOMUNIKATY.nieWiadomoCzyUsunieto),
};

const PO_KOPII: PoWyniku<Kopia> = {
  'kopia na ekranie': () => zrobiono(wersja()),
  'zapisano, a na ekranie co innego': zrobiono,
  'zmienił człowiek': zajalCzlowiek,
  'nie zapisano': () => odmowa(nic`Nie zapisano kopii. Powód jest w oknie Strzemienia.`),
  'nie wiadomo': () => niepewna(KOMUNIKATY.nieWiadomoCzySkopiowano),
};

async function usunZapisany(id: string, naWersji: string, wazneDo: number): Promise<Odpowiedz> {
  await odswiezListe();
  const wpis = useZapis.getState().lista?.find((w) => w.id === id);

  if (!wpis) return odmowa(nic`Nie ma takiego zapisanego projektu. Id podaje stan z zapisane.`);

  const zgoda = await zapytaj({ tytul: `Agent chce usunąć „${wpis.nazwa}”`, opis: 'Projekt zniknie z listy.', przycisk: 'Usuń', doKiedy: wazneDo - ZAPAS_NA_ODPOWIEDZ_MS });

  if (zgoda === 'po czasie') powiadom({ tytul: `Nie usunięto „${wpis.nazwa}”`, opis: 'Agent nie czekał już na odpowiedź.' });

  return zgoda === 'tak' ? PO_USUNIECIU[await usunZListy(wpis)](naWersji) : odmowa(KOMUNIKATY.czlowiekNieOdpowiedzial);
}

function migawka(): Odpowiedz {
  const { tresc } = dokument();
  const zadanie = widzianeZadanie();

  return {
    stan: 'migawka', wersja: wersja(), tresc, ekran: ekranTeraz(),
    historia: dokument().mozna,
    ...(zadanie && { zadanie }),
  };
}

function zakazZadania(): NicSieNieStalo | null {
  if (useZadania.getState().tryb === 'rozwiazuje') return KOMUNIKATY.zadanieStudenta;
  const { tresc } = dokument();

  return jestBelka(tresc) && tresc.zadanieOdProwadzacego ? KOMUNIKATY.belkaZZadania : null;
}

const otwartoZadanie = (): boolean => zakazZadania() !== null;

function zajalCzlowiek(naWersji: string): Odpowiedz {
  const zakaz = zakazZadania();

  if (zakaz) return odmowa(zakaz);

  return naWersji === wersja() ? { stan: 'zajete' } : konflikt();
}

export async function wykonaj({ kto, wazneDo, polecenie: p }: Zlecenie): Promise<Odpowiedz> {
  const naPoczatku = zakazZadania();

  if (naPoczatku) return odmowa(naPoczatku);

  if (p.co === 'migawka') return migawka();

  if (p.co === 'zapisane') return zapisane();

  if (p.wersja !== wersja()) return konflikt();

  const doKiedy = Date.now() + CZEKAJ_NA_GEST_MS;

  while (trwaGest()) {
    if (!(await koniecGestu(doKiedy))) return { stan: 'zajete' };
  }

  const poCzekaniu = zakazZadania();

  if (poCzekaniu) return odmowa(poCzekaniu);

  if (p.wersja !== wersja()) return konflikt();

  if (Date.now() > wazneDo) return niepewna(KOMUNIKATY.nieOdpowiada);

  const wolno = (): boolean => p.wersja === wersja() && !trwaGest() && !otwartoZadanie();

  switch (p.co) {
    case 'zapisz': return zapiszZmiane(p.tresc, p.opis, kto);
    case 'cofnij':
    case 'ponow': return wHistorii(p.co);
    case 'otworz': return otworzTresc(p, kto, wolno);
    case 'otworzZapisany': return poOtwarciu(otworzZapisanyOdAgenta(p.id, wolno), p.wersja);
    case 'zapiszKopie': return PO_KOPII[await zapiszJako(p.nazwa, wolno)](p.wersja);
    case 'usunZapisany': return usunZapisany(p.id, p.wersja, wazneDo);
    case 'ekran': {
      const blad = await ustawEkran(p.zmiana, otwartoZadanie);

      if (blad) return blad;
      const zrzut = p.zrzut ? await zrobZrzut() : null;

      if (otwartoZadanie()) return niepewna(KOMUNIKATY.zadanieWTrakcie);

      return { stan: 'ekran', wersja: p.wersja, ekran: ekranTeraz(), ...(zrzut && { zrzut }) };
    }

    case 'pobierz':
      pobierzPlik(Uint8Array.from(atob(p.plik.base64), (z) => z.charCodeAt(0)), p.plik.typ, p.plik.nazwa);

      return zrobiono(p.wersja);
    case 'notka': {
      if (wydruk() === null) return odmowa(nic`Rysunek jest pusty, więc nie ma czego drukować.`);
      useWidok.setState({ strona: 'belka', notka: true });

      return zrobiono(p.wersja);
    }

    case 'uloz': {
      const w = zadanieZDanych(p.zadanie);

      if (!w.ok) return odmowa(nic`Nie ułożono zadania. ${cytat(w.powod)}`);
      const { student: _, ...zadanie } = w.zadanie;

      return jakoAgent('agent ułożył zadanie', () => {
        if (widzianeZadanie()) zmienZadanie(() => zadanie);
        else void otworzWczytane(zadanie);
      });
    }

    default: return p satisfies never;
  }
}
