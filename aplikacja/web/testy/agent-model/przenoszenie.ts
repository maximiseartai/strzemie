import { KOMUNIKATY, odmowa, oknoWPamieci, zPolecenie, type Odpowiedz, type Polecenie } from '@strzemie/narzedzia';
import { nowyProjekt } from '@strzemie/silnik';
import { z } from 'zod';
import { dowodZnajomosciTokenu, SCIEZKA_DOWODU, zPytanieODowod } from '../../../serwer/src/agent/dowod.ts';
import { oknoProgramu } from '../../../serwer/src/agent/okno-programu.ts';
import { trescZapytania } from '../tresc-zapytania.ts';
import { jsonZ, rozdziel } from './drogi.ts';
import { poKolei } from './program.ts';

const ADRES = 'http://localhost:4310';

const TOKEN = 'token-z-modelu';

const WERSJA = 'z modelu';

const PRACE = ['Praca 1', 'Praca 2'];

const zZlecenie = z.object({ kto: z.string(), polecenie: zPolecenie });

interface Rozmowa {
  pytanie: { readonly polecenie: Polecenie; oddaj(o: Odpowiedz): void } | null;
  wDrodze: Odpowiedz | null;
  wynik: Odpowiedz | null;
}

interface Kroki {
  readonly [akcja: string]: (r: Rozmowa, nr: string) => void | Promise<void>;
}

const nowa = (): Rozmowa => ({ pytanie: null, wDrodze: null, wynik: null });

export class Przenoszenie {
  readonly okno = oknoWPamieci({ ...nowyProjekt(), nazwa: 'Moja' }, 'okno', false);
  private readonly rozmowy = new Map<string, Rozmowa>([['1', nowa()], ['2', nowa()]]);
  private dziala = false;
  private zmian = 0;
  readonly stdio = oknoProgramu({ plik: () => ({ token: TOKEN, adres: this.dziala ? ADRES : null, wersja: WERSJA }), wyslij: (adres, o) => this.odAgenta(adres, o) }, WERSJA);

  private readonly kroki: Kroki = {
    PrzenoszeniePytaOkno: (r, nr) => {
      r.wynik = null;
      void this.stdio.wykonaj({ co: 'migawka' }, { kto: nr, przerwij: new AbortController().signal }).then((o) => { r.wynik = o; });
    },
    OknoPodajeStan: (r) => this.wOknie(r),
    OknoOtwieraPrace: (r) => this.wOknie(r),
    StanWrocil: (r) => this.wraca(r),
    OtwarcieWrocilo: (r) => this.wraca(r),
    KonfliktWrocil: (r) => this.wraca(r),
    PrzenoszenieBezOdpowiedzi: (r) => {
      r.wDrodze = odmowa(KOMUNIKATY.nieOdpowiada);

      return this.wraca(r);
    },
    ZmieniaszWCzasiePrzenoszenia: () => {
      const tresc = this.okno.tresc();
      this.okno.zmienJakCzlowiek({ ...tresc, nazwa: `${tresc.nazwa} po zmianie ${++this.zmian}` });
    },
  };

  async otworz(): Promise<void> {
    const zlecajacy = { kto: 'Agent', przerwij: new AbortController().signal };

    for (const nazwa of PRACE) {
      const m = await this.stdio.wykonaj({ co: 'migawka' }, zlecajacy);

      if (m.stan !== 'migawka') throw new Error('Praca bez okna nie ruszyła.');
      await this.stdio.wykonaj({ co: 'otworz', wersja: m.wersja, tresc: { ...nowyProjekt(), nazwa }, opis: 'praca bez okna' }, zlecajacy);
    }

    this.dziala = true;
  }

  async krok(akcja: string, nr: string): Promise<void> {
    const zrob = this.kroki[akcja];
    const rozmowa = this.rozmowy.get(nr === '' ? '1' : nr);

    if (!zrob || !rozmowa) throw new Error(`Stanowisko nie zna kroku ${akcja} ${nr}.`);
    await zrob(rozmowa, nr);
    await poKolei();
  }

  odpowiedz(nr: string): Odpowiedz {
    return this.rozmowy.get(nr)?.wynik ?? { stan: 'nic' };
  }

  otwarte(nazwa: string): number {
    return this.okno.prace().filter((t) => t.nazwa.startsWith(nazwa)).length;
  }

  obraz(): string {
    return [...[...this.rozmowy].map(([nr, r]) => `rozmowa ${nr} ${Przenoszenie.krokRozmowy(r)}`), `w pamięci ${this.stdio.wPamieci().length}`, `otwarte ${PRACE.map((p) => this.otwarte(p)).join(' i ')}`].join(', ');
  }

  private static krokRozmowy({ pytanie, wDrodze, wynik }: Rozmowa): string {
    if (wynik) return wynik.stan === 'migawka' ? 'przeniesiono' : wynik.stan === 'odmowa' ? 'nieWiadomo' : wynik.stan;

    if (!pytanie) return 'wolna';

    if (pytanie.polecenie.co === 'migawka') return wDrodze ? 'maStan' : 'pyta';

    return wDrodze ? (wDrodze.stan === 'zrobiono' ? 'otwarte' : wDrodze.stan) : 'otwiera';
  }

  private async wOknie(r: Rozmowa): Promise<void> {
    if (!r.pytanie) throw new Error('Proces agenta o nic nie pyta.');
    r.wDrodze = await this.okno.wykonaj(r.pytanie.polecenie, { kto: 'Agent', przerwij: new AbortController().signal });
  }

  private async wraca(r: Rozmowa): Promise<void> {
    const { pytanie, wDrodze } = r;

    if (!pytanie || !wDrodze) throw new Error('Nie ma odpowiedzi w drodze.');
    Object.assign(r, { pytanie: null, wDrodze: null });
    pytanie.oddaj(wDrodze);
    await poKolei();

    if (this.czekaNaWlasnyOdczyt(r, pytanie.polecenie)) {
      await this.wOknie(r);
      await this.wraca(r);
    }
  }

  private readonly czekaNaWlasnyOdczyt = (r: Rozmowa, poprzednie: Polecenie): boolean => r.pytanie?.polecenie.co === 'migawka' && (poprzednie.co === 'otworz' || poprzednie.co === 'migawka');

  private async odAgenta(adres: string, { body }: RequestInit): Promise<Response> {
    const tresc = jsonZ(trescZapytania(body));

    if (adres.endsWith(SCIEZKA_DOWODU)) return Response.json({ dowod: dowodZnajomosciTokenu({ token: TOKEN, port: 4310, liczba: zPytanieODowod.parse(tresc).liczba }) });
    const { kto, polecenie } = zZlecenie.parse(tresc);
    const rozmowa = this.rozmowy.get(kto);

    if (!rozmowa) throw new Error(`Nie ma rozmowy ${kto}.`);

    return new Promise((ok) => { rozmowa.pytanie = { polecenie, oddaj: (odpowiedz) => ok(Response.json({ wersja: WERSJA, odpowiedz })) }; });
  }
}

export async function przenies(p: Przenoszenie, kroki: readonly string[]): Promise<string | null> {
  await p.otworz();
  const zrobione: string[] = [];

  for (const krok of kroki) {
    const { akcja, dopisek, obraz } = rozdziel(krok);
    zrobione.push(`${akcja} ${dopisek}`.trim());
    const program = await p.krok(akcja, dopisek).then(() => p.obraz()).catch(String);

    if (program !== obraz) return `${zrobione.join(', ')}\n  model:   ${obraz}\n  program: ${program}`;
  }

  return null;
}
