import type { Json } from '@strzemie/edycja/json';
import {
  CZEKAJ_NA_GEST_MS, KOMUNIKATY, niepewna, odmowa, ZAPAS_NA_ODPOWIEDZ_MS, type Niepewna, type Odpowiedz, type Polecenie, type PowodKonfliktu,
} from '@strzemie/narzedzia/okno';
import { cudze, cytat, nic } from '@strzemie/narzedzia/zdanie';
import { zachowajWspolne, zDotychczasowymSladem, zeSladem } from '@strzemie/edycja/slad';
import { zadanieZDanych, type Zadanie } from '@strzemie/zadania';
import { sprawdzTresc } from '../api/klient.ts';
import { powiadom, zapytaj } from '../api/powiadomienia.tsx';
import { odswiezListe, otworzOdAgenta, otworzPraceAgenta, otworzZapisanyOdAgenta, pobierzPlik, usunZListy, useZapis, zapiszJako, type Kopia, type Usuniecie } from '../api/zapis.ts';
import {
  cofnijNaEkranie, dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, moznaKrok, naZmianeDokumentu, zakoncz, zrobKrok, type Tresc,
} from '../stan/dokument.ts';
import { usePowierzchnia, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { useProjekt, zmienProjekt } from '../stan/projekt.ts';
import { slowa } from '@strzemie/edycja/slowa';
import { useTeczka, zmienTeczke } from '../stan/teczka.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { zmienPodElementem } from '../stan/w-elemencie.ts';
import { wydruk } from '../stan/wydruk.ts';
import { useWidok } from '../stan/widok.ts';
import { otworzWczytane, useZadania, zmienZadanie } from '../zadania/stan.ts';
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

const trwaGest = (): boolean => {
  const { pret, zeStropu, gest } = useUklad.getState();

  if (pret) return useProjekt.getState().gest !== null;

  if (zeStropu) return gest !== null;

  return [gest, useProjekt.getState().gest, useTeczka.getState().gest, usePowierzchnia.getState().gest].some((g) => g !== null);
};

function koniecGestu(): Promise<boolean> {
  if (!trwaGest()) return Promise.resolve(true);

  return new Promise((gotowe) => {
    const oddaj = (tak: boolean) => {
      clearTimeout(zegar);
      przestan();
      gotowe(tak);
    };

    const zegar = setTimeout(() => oddaj(false), CZEKAJ_NA_GEST_MS);
    const przestan = naZmianeDokumentu(() => { if (!trwaGest()) oddaj(true); });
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

function powiedzOZmianie(opis: string): void {
  const { tresc: po } = dokument();
  const { bezPrzycisku } = powiadom({ tytul: `Agent: ${opis}`, przycisk: 'Cofnij', onPrzycisk: cofnijNaEkranie, onZamknij: () => przestan() });

  const przestan = naZmianeDokumentu(() => {
    if (dokument().tresc === po) return;
    przestan();
    bezPrzycisku();
  });
}

function zapiszZmiane(surowa: Json, opis: string, kto: string): Odpowiedz {
  const nowa = sprawdzTresc(surowa);

  if (!nowa.ok) return odmowa(nic`Nic nie zmieniono. ${cytat(nowa.powod)}`);
  const { tresc: przed } = dokument();

  if (!tenSamRodzaj(przed, nowa.tresc)) return odmowa(nic`Nic nie zmieniono. Na ekranie jest ${cudze(slowa(przed).mianownik)}, a zmiana dotyczy czegoś innego.`);
  const po = zachowajWspolne(przed, { ...nowa.tresc, agent: przed.agent });

  if (po === przed) return { stan: 'nic' };
  zakoncz();
  const wynik = jakoAgent('agent zmienił dokument', () => zmienPodElementem(() => wstaw(zeSladem(przed, po, { kto, kiedy: new Date().toISOString(), co: opis }))));

  if (useWidok.getState().strona === 'nowa') useWidok.setState({ strona: 'belka' });
  powiedzOZmianie(opis);

  return wynik;
}

function wHistorii(co: 'cofnij' | 'ponow'): Odpowiedz {
  const kierunek = co === 'cofnij' ? 'przeszlosc' : 'przyszlosc';

  return moznaKrok(kierunek) ? jakoAgent(co === 'cofnij' ? 'agent cofnął zmianę' : 'agent ponowił zmianę', () => zrobKrok(kierunek)) : { stan: 'nic' };
}

async function poOtwarciu(otwieranie: ReturnType<typeof otworzOdAgenta>): Promise<Odpowiedz> {
  const stan = await otwieranie;

  switch (stan) {
    case 'zamieniono': return zrobiono(wersja());
    case 'zmienił człowiek': return konflikt();
    case 'czeka konflikt': return odmowa(CZEKA_KONFLIKT);
    case 'nie zapisano poprzedniego': return odmowa(nic`Niczego nie otwarto. Dokumentu, który jest teraz w oknie, nie udało się zapisać, a otwarcie innego by go zgubiło. Powiedz o tym użytkownikowi.`);
    case 'nie ma czego otworzyć': return odmowa(nic`Nie otwarto tego projektu. Id podaje stan z zapisane.`);
    default: return stan satisfies never;
  }
}

async function otworzTresc({ tresc: surowa, opis, praca }: Extract<Polecenie, { co: 'otworz' }>, kto: string, wolno: () => boolean): Promise<Odpowiedz> {
  const nowa = sprawdzTresc(surowa);

  if (!nowa.ok) return odmowa(nic`Niczego nie otwarto. ${cytat(nowa.powod)}`);
  const tresc = zDotychczasowymSladem(nowa.tresc, { kto, kiedy: new Date().toISOString(), co: opis });

  const popraw = (poprawiona: Tresc): void => {
    zakoncz();
    jakoAgent('agent zmienił dokument', () => zmienPodElementem(() => wstaw(poprawiona)));
    powiedzOZmianie(opis);
  };

  return poOtwarciu(praca === undefined ? otworzOdAgenta(tresc, wolno) : otworzPraceAgenta(praca, tresc, { wolno, popraw }));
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
  'zmienił człowiek': konflikt,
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
    historia: { cofnij: moznaKrok('przeszlosc'), ponow: moznaKrok('przyszlosc') },
    ...(zadanie && { zadanie }),
  };
}

export async function wykonaj({ kto, wazneDo, polecenie: p }: Zlecenie): Promise<Odpowiedz> {
  if (useZadania.getState().tryb === 'rozwiazuje') return odmowa(KOMUNIKATY.zadanieStudenta);

  if (p.co === 'migawka') return migawka();

  if (p.co === 'zapisane') return zapisane();

  if (p.wersja !== wersja()) return konflikt();

  if (!(await koniecGestu())) return { stan: 'zajete' };

  if (p.wersja !== wersja()) return konflikt();

  if (Date.now() > wazneDo) return niepewna(KOMUNIKATY.nieOdpowiada);

  const wolno = (): boolean => p.wersja === wersja() && !trwaGest();

  switch (p.co) {
    case 'zapisz': return zapiszZmiane(p.tresc, p.opis, kto);
    case 'cofnij':
    case 'ponow': return wHistorii(p.co);
    case 'otworz': return otworzTresc(p, kto, wolno);
    case 'otworzZapisany': return poOtwarciu(otworzZapisanyOdAgenta(p.id, wolno));
    case 'zapiszKopie': return PO_KOPII[await zapiszJako(p.nazwa, wolno)](p.wersja);
    case 'usunZapisany': return usunZapisany(p.id, p.wersja, wazneDo);
    case 'ekran': {
      const blad = await ustawEkran(p.zmiana);

      if (blad) return blad;
      const zrzut = p.zrzut ? await zrobZrzut() : null;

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
