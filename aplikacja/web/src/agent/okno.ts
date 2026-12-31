import type { Json } from '@strzemie/edycja/json';
import {
  CZEKAJ_NA_CZLOWIEKA_MS, CZEKAJ_NA_GEST_MS, KOMUNIKATY, odmowa, type Odpowiedz, type Polecenie, type PowodKonfliktu,
} from '@strzemie/narzedzia/okno';
import { cudze, cytat, zdanie, type Zdanie } from '@strzemie/narzedzia/zdanie';
import { zachowajWspolne, zDotychczasowymSladem, zeSladem } from '@strzemie/edycja/slad';
import { zadanieZDanych } from '@strzemie/zadania';
import { sprawdzNowaTresc } from '../api/klient.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import { odswiezListe, otworzOdAgenta, otworzZapisanyOdAgenta, pobierzPlik, usunZListy, jestZapisany, useZapis, zapiszJako } from '../api/zapis.ts';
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
import { otworzWczytane, useZadania } from '../zadania/stan.ts';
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
  const nowa = sprawdzNowaTresc(surowa);

  if (!nowa.ok) return odmowa(zdanie`Nic nie zmieniono. ${cytat(nowa.powod)}`);
  const { tresc: przed } = dokument();

  if (!tenSamRodzaj(przed, nowa.tresc)) return odmowa(zdanie`Nic nie zmieniono. Na ekranie jest ${cudze(slowa(przed).mianownik)}, a zmiana dotyczy czegoś innego.`);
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
    case 'zmienił człowiek': return zmienilCzlowiek();
    case 'czeka konflikt': return odmowa(CZEKA_KONFLIKT);
    case 'nie zapisano poprzedniego': return odmowa(zdanie`Niczego nie otwarto. Dokumentu, który jest teraz w oknie, nie udało się zapisać, a otwarcie innego by go zgubiło. Powiedz o tym użytkownikowi.`);
    case 'nie ma czego otworzyć': return odmowa(zdanie`Nie otwarto tego projektu. Id podaje stan z zapisane.`);
    default: return stan satisfies never;
  }
}

async function otworzTresc(surowa: Json, opis: string, kto: string, wolno: () => boolean): Promise<Odpowiedz> {
  const nowa = sprawdzNowaTresc(surowa);

  if (!nowa.ok) return odmowa(zdanie`Niczego nie otwarto. ${cytat(nowa.powod)}`);

  return poOtwarciu(otworzOdAgenta(zDotychczasowymSladem(nowa.tresc, { kto, kiedy: new Date().toISOString(), co: opis }), wolno));
}

const CZEKA_KONFLIKT = zdanie`Niczego nie otwarto. W oknie Strzemienia czeka pytanie, którą wersję dokumentu zostawić. Musi na nie odpowiedzieć użytkownik.`;

async function zapisane(): Promise<Odpowiedz> {
  await odswiezListe();
  const { lista, brak } = useZapis.getState();

  if (lista === null || brak) return odmowa(zdanie`Lista zapisanych projektów jest teraz niedostępna.`);

  return { stan: 'zapisane', lista: lista.map(({ id, nazwa, zmieniono }) => ({ id, nazwa, zmieniono })) };
}

async function usunZapisany(id: string, naWersji: string): Promise<Odpowiedz> {
  await odswiezListe();
  const wpis = useZapis.getState().lista?.find((w) => w.id === id);

  if (!wpis) return odmowa(zdanie`Nie ma takiego zapisanego projektu. Id podaje stan z zapisane.`);

  const zgoda = await new Promise<boolean>((gotowe) => powiadom({
    tytul: `Agent chce usunąć „${wpis.nazwa}”`, opis: 'Projekt zniknie z listy.', czas: CZEKAJ_NA_CZLOWIEKA_MS - 2000, przycisk: 'Usuń', onPrzycisk: () => gotowe(true), onZamknij: () => gotowe(false),
  }));

  if (!zgoda) return odmowa(KOMUNIKATY.czlowiekNieOdpowiedzial);

  return zrobiono((await usunZListy(wpis)) ? wersja() : naWersji);
}

function migawka(): Odpowiedz {
  const { tresc } = dokument();
  const { tryb, ukladane } = useZadania.getState();

  return {
    stan: 'migawka', wersja: wersja(), tresc, ekran: ekranTeraz(),
    historia: { cofnij: moznaKrok('przeszlosc'), ponow: moznaKrok('przyszlosc') },
    ...(tryb === 'uklada' && ukladane && useWidok.getState().strona === 'zadania' && { zadanie: ukladane.zadanie }),
  };
}

function zakazZadania(): Zdanie | null {
  if (useZadania.getState().tryb === 'rozwiazuje') return KOMUNIKATY.zadanieStudenta;
  const { tresc } = dokument();

  return jestBelka(tresc) && tresc.zadanieOdProwadzacego ? KOMUNIKATY.belkaZZadania : null;
}

const otwartoZadanie = (): boolean => zakazZadania() !== null;

function zmienilCzlowiek(): Odpowiedz {
  const zakaz = zakazZadania();

  return zakaz ? odmowa(zakaz) : konflikt();
}

export async function wykonaj({ kto, wazneDo, polecenie: p }: Zlecenie): Promise<Odpowiedz> {
  const naPoczatku = zakazZadania();

  if (naPoczatku) return odmowa(naPoczatku);

  if (p.co === 'migawka') return migawka();

  if (p.co === 'zapisane') return zapisane();

  if (p.wersja !== wersja()) return konflikt();

  if (!(await koniecGestu())) return { stan: 'zajete' };
  const poCzekaniu = zakazZadania();

  if (poCzekaniu) return odmowa(poCzekaniu);

  if (p.wersja !== wersja()) return konflikt();

  if (Date.now() > wazneDo) return odmowa(KOMUNIKATY.nieOdpowiada);

  const wolno = (): boolean => p.wersja === wersja() && !trwaGest() && !otwartoZadanie();

  switch (p.co) {
    case 'zapisz': return zapiszZmiane(p.tresc, p.opis, kto);
    case 'cofnij':
    case 'ponow': return wHistorii(p.co);
    case 'otworz': return otworzTresc(p.tresc, p.opis, kto, wolno);
    case 'otworzZapisany': return poOtwarciu(otworzZapisanyOdAgenta(p.id, wolno));
    case 'zapiszKopie': {
      if (!(await zapiszJako(p.nazwa))) return odmowa(zdanie`Nie zapisano kopii. Powód jest w oknie Strzemienia.`);

      return zrobiono(jestZapisany(dokument()) ? wersja() : p.wersja);
    }

    case 'usunZapisany': return usunZapisany(p.id, p.wersja);
    case 'ekran': {
      const blad = await ustawEkran(p.zmiana, otwartoZadanie);

      if (blad) return odmowa(blad);
      const zrzut = p.zrzut ? await zrobZrzut() : null;

      if (otwartoZadanie()) return odmowa(KOMUNIKATY.zadanieWTrakcie);

      return { stan: 'ekran', wersja: p.wersja, ekran: ekranTeraz(), ...(zrzut && { zrzut }) };
    }

    case 'pobierz':
      pobierzPlik(Uint8Array.from(atob(p.plik.base64), (z) => z.charCodeAt(0)), p.plik.typ, p.plik.nazwa);

      return zrobiono(p.wersja);
    case 'notka': {
      if (wydruk() === null) return odmowa(zdanie`Rysunek jest pusty, więc nie ma czego drukować.`);
      useWidok.setState({ strona: 'belka', notka: true });

      return zrobiono(p.wersja);
    }

    case 'uloz': {
      const w = zadanieZDanych(p.zadanie);

      if (!w.ok) return odmowa(zdanie`Nie ułożono zadania. ${cytat(w.powod)}`);
      const { student: _, ...zadanie } = w.zadanie;

      if (useZadania.getState().tryb === 'uklada' && useWidok.getState().strona === 'zadania') useZadania.setState((s) => (s.ukladane ? { ukladane: { ...s.ukladane, zadanie, zmieniono: new Date().toISOString() } } : s));
      else await otworzWczytane(zadanie);

      return zrobiono(p.wersja);
    }

    default: return p satisfies never;
  }
}
