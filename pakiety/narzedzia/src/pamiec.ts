import { NAJWIECEJ_PRZODKOW, type Tresc } from '@strzemie/dokumenty';
import { zachowajWspolne, zDotychczasowymSladem, zeSladem } from '@strzemie/edycja/slad';
import { projektStartowy } from '@strzemie/silnik';
import { wczytanaTresc } from './czytnik.ts';
import { KOMUNIKATY, odmowa, oknoPolecenia, type Odpowiedz, type Okno, type Polecenie, type PowodKonfliktu, type PracaBezOkna } from './okno.ts';
import { nic } from './zdanie.ts';

const BRAK_OKNA = nic`To działa tylko w oknie Strzemienia, a żadne nie jest otwarte. Poproś użytkownika, żeby uruchomił i otworzył Strzemię.`;

interface PracaZTrescia {
  readonly praca: PracaBezOkna;
  readonly tresc: Tresc;
}

const nowaPraca = (): PracaBezOkna => ({ id: crypto.randomUUID(), odmiana: crypto.randomUUID(), przodkowie: [] });

const nastepnaWersja = ({ id, odmiana, przodkowie }: PracaBezOkna): PracaBezOkna => ({ id, odmiana: crypto.randomUUID(), przodkowie: [...przodkowie, odmiana].slice(-NAJWIECEJ_PRZODKOW) });

export interface OknoWPamieci extends Okno {
  tresc(): Tresc;
  prace(): readonly PracaZTrescia[];
  krokow(): number;
  zmienJakCzlowiek(tresc: Tresc): void;
}

export function oknoWPamieci(poczatek: Tresc = projektStartowy(), id = 'pamiec', bezOkna = true): OknoWPamieci {
  let teraz = poczatek;
  let praca = nowaPraca();
  let odlozone: readonly PracaZTrescia[] = [];
  let licznik = 1;
  let ostatnio: PowodKonfliktu = 'otwarto dokument';
  let przeszlosc: Tresc[] = [];
  let przyszlosc: Tresc[] = [];
  const wersja = (): string => `${id}.${licznik}`;

  const wstaw = (t: Tresc, co: PowodKonfliktu): Odpowiedz => {
    teraz = t;
    praca = nastepnaWersja(praca);
    ostatnio = co;
    licznik++;

    return { stan: 'zrobiono', wersja: wersja() };
  };

  const zmien = (t: Tresc, co: PowodKonfliktu): Odpowiedz => {
    przeszlosc = [...przeszlosc, teraz];
    przyszlosc = [];

    return wstaw(t, co);
  };

  const prace = (): readonly PracaZTrescia[] => (teraz === poczatek ? odlozone : [...odlozone, { praca, tresc: teraz }]);

  const wykonaj = (p: Polecenie, kto: string): Odpowiedz => {
    if ((oknoPolecenia(p) ?? id) !== id) return odmowa(KOMUNIKATY.nieMaTegoOkna);

    if (p.co === 'migawka') {
      return {
        stan: 'migawka', wersja: wersja(), tresc: structuredClone(teraz), ekran: { strona: 'dokument', widok: '3d', otwartyElement: null, zaznaczone: null, widoczne: true }, historia: { cofnij: przeszlosc.length > 0, ponow: przyszlosc.length > 0 },
        ...(bezOkna && { bezOkna: { adres: null, nietkniete: prace().length === 0 } }),
      };
    }

    if (p.co === 'zapisane') return odmowa(BRAK_OKNA);

    if (p.wersja !== wersja()) return { stan: 'konflikt', wersja: wersja(), zmieniono: ostatnio };
    const kiedy = new Date().toISOString();

    switch (p.co) {
      case 'zapisz': {
        const po = wczytanaTresc(p.tresc).tresc;

        if (zachowajWspolne(teraz, { ...po, agent: teraz.agent }) === teraz) return { stan: 'nic' };

        return zmien(zeSladem(teraz, po, { kto, kiedy, co: p.opis }), 'agent zmienił dokument');
      }

      case 'cofnij': {
        const poprzedni = przeszlosc.at(-1);

        if (!poprzedni) return { stan: 'nic' };
        [przeszlosc, przyszlosc] = [przeszlosc.slice(0, -1), [teraz, ...przyszlosc]];

        return wstaw(poprzedni, 'agent cofnął zmianę');
      }

      case 'ponow': {
        const [nastepny, ...reszta] = przyszlosc;

        if (!nastepny) return { stan: 'nic' };
        [przeszlosc, przyszlosc] = [[...przeszlosc, teraz], reszta];

        return wstaw(nastepny, 'agent ponowił zmianę');
      }

      case 'otworz':
        [odlozone, przeszlosc, przyszlosc, praca] = [prace(), [], [], nowaPraca()];

        return wstaw(zDotychczasowymSladem(wczytanaTresc(p.tresc).tresc, { kto, kiedy, co: p.opis }), 'otwarto dokument');
      case 'otworzZapisany':
      case 'zapiszKopie':
      case 'usunZapisany':
      case 'ekran':
      case 'pobierz':
      case 'notka':
      case 'uloz': return odmowa(BRAK_OKNA);
      default: return p satisfies never;
    }
  };

  return { wykonaj: async (p, { kto }) => wykonaj(p, kto), tresc: () => teraz, prace, krokow: () => przeszlosc.length, zmienJakCzlowiek: (t) => { zmien(t, 'użytkownik zmienił dokument'); } };
}
