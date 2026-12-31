import { KOMUNIKATY, niepewna, zPolecenie, type Odpowiedz, type Polecenie, type Zlecajacy } from '@strzemie/narzedzia';
import type { Tresc } from '@strzemie/dokumenty';
import type { Json } from '@strzemie/edycja/json';
import { nowyProjekt, zProjekt, type Projekt } from '@strzemie/silnik';
import { vi } from 'vitest';
import { z } from 'zod';
import { dowodZnajomosciTokenu, SCIEZKA_DOWODU, zPytanieODowod } from '../../../serwer/src/agent/dowod.ts';
import { oknoProgramu } from '../../../serwer/src/agent/okno-programu.ts';
import { utworzApi } from '../../../serwer/src/api.ts';
import { otworzMagazyn } from '../../../serwer/src/baza.ts';
import { wykonaj } from '../../src/agent/okno.ts';
import { nowyNumerPoKazdejZmianie } from '../../src/api/praca.ts';
import { useZapis } from '../../src/api/zapis.ts';
import { dokument, jestBelka } from '../../src/stan/dokument.ts';
import { otworzProjekt, zakonczGest, zmienProjekt } from '../../src/stan/projekt.ts';
import { useZadania } from '../../src/zadania/stan.ts';
import { trescZapytania } from '../tresc-zapytania.ts';
import { jsonZ, rozdziel } from './drogi.ts';
import { poKolei } from './program.ts';

const ADRES = 'http://localhost:4310';

const TOKEN = 'token-z-modelu';

const WERSJA = 'z modelu';

const PRACE = ['Praca 1', 'Praca 2'];

const zZlecenie = z.object({ kto: z.string(), polecenie: zPolecenie });

interface Rozmowa {
  wola: boolean;
  pytanie: { readonly polecenie: Polecenie; oddaj(o: Odpowiedz): void } | null;
  wDrodze: Odpowiedz | null;
  wynik: Odpowiedz | null;
}

interface Kroki {
  readonly [akcja: string]: (r: Rozmowa, nr: string) => void | Promise<void>;
}

const nowa = (): Rozmowa => ({ wola: false, pytanie: null, wDrodze: null, wynik: null });

const POPRAWKA = 'poprawka-agenta';

const zlecajacy = (): Zlecajacy => ({ kto: 'Agent', przerwij: new AbortController().signal });

const zeZmiana = (p: Projekt, id: string): Projekt => ({ ...p, obciazenia: [...p.obciazenia, { id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x: 1, P: 1, mimosrod: 0 }] });

const zPoprawka = (surowa: Json): Json => zeZmiana(zProjekt.parse(surowa), POPRAWKA);

export class Przenoszenie {
  private readonly magazyn = otworzMagazyn(':memory:');
  private readonly api = utworzApi(this.magazyn);
  private readonly rozmowy = new Map<string, Rozmowa>([['1', nowa()], ['2', nowa()]]);
  private dziala = false;
  private zmian = 0;
  readonly stdio = oknoProgramu({ plik: () => ({ token: TOKEN, adres: this.dziala ? ADRES : null, wersja: WERSJA }), wyslij: (adres, o) => this.odAgenta(adres, o) }, WERSJA);

  private readonly kroki: Kroki = {
    AgentWola: (r, nr) => {
      r.wola = true;
      r.wynik = null;
      void this.stdio.wykonaj({ co: 'migawka' }, { kto: nr, przerwij: new AbortController().signal }).then((o) => { r.wynik = o; });
    },
    OknoPodajeStan: (r) => this.wOknie(r),
    OknoOtwieraPrace: (r) => this.wOknie(r),
    StanWrocil: (r) => this.wraca(r),
    OtwarcieWrocilo: (r) => this.wraca(r),
    KonfliktWrocil: (r) => this.wraca(r),
    PrzenoszenieBezOdpowiedzi: (r) => {
      r.wDrodze = niepewna(KOMUNIKATY.nieOdpowiada);

      return this.wraca(r);
    },
    ZmieniaszWCzasiePrzenoszenia: () => {
      zmienProjekt((p) => zeZmiana(p, `c-${++this.zmian}`));
      zakonczGest();
    },
    AgentPoprawiaBezOkna: async () => {
      this.dziala = false;
      const m = await this.stdio.wykonaj({ co: 'migawka' }, zlecajacy());

      if (m.stan !== 'migawka') throw new Error('Agent nie widzi swojej pracy.');
      await this.stdio.wykonaj({ co: 'zapisz', wersja: m.wersja, tresc: zPoprawka(m.tresc), opis: 'poprawka bez okna' }, zlecajacy());
      this.dziala = true;
    },
  };

  async otworz(): Promise<void> {
    vi.stubGlobal('document', { visibilityState: 'visible' });
    vi.stubGlobal('fetch', (adres: string, { method = 'GET', body }: RequestInit = {}) => this.api.fetch(new Request(`${ADRES}${adres.replace(/^\/api/, '')}`, { method, ...(body !== undefined && body !== null && { body, headers: { 'content-type': 'application/json' } }) })));
    useZapis.setState({ konflikt: null, brak: null, lista: null, okno: null });
    useZadania.setState({ tryb: 'start', ukladane: null, rozwiazywane: null });
    otworzProjekt({ ...nowyProjekt(), nazwa: 'Moja' }, null);

    for (const nazwa of PRACE) {
      const m = await this.stdio.wykonaj({ co: 'migawka' }, zlecajacy());

      if (m.stan !== 'migawka') throw new Error('Praca bez okna nie ruszyła.');
      await this.stdio.wykonaj({ co: 'otworz', wersja: m.wersja, tresc: { ...nowyProjekt(), nazwa }, opis: 'praca bez okna' }, zlecajacy());
    }

    this.dziala = true;
  }

  async krok(akcja: string, nr: string): Promise<void> {
    const zrob = this.kroki[akcja];
    const rozmowa = this.rozmowy.get(nr === '' ? '1' : nr);

    if (!zrob || !rozmowa) throw new Error(`Stanowisko nie zna kroku ${akcja} ${nr}.`);
    await zrob(rozmowa, nr);
    await poKolei();

    for (const r of this.rozmowy.values()) {
      if (this.stdio.wPamieci().length > 0 || r.pytanie?.polecenie.co !== 'migawka' || r.wDrodze) continue;
      await this.wOknie(r);
      await this.wraca(r);
    }
  }

  private wpisy(nazwa: string): string {
    const { tresc, zrodlo } = dokument();

    const naLiscie = this.magazyn.lista().flatMap(({ id }) => {
      const wpis = this.magazyn.odczytaj(id);

      return wpis ? [[id, wpis.projekt] as const] : [];
    });

    const wszystkie = new Map<string, Tresc>([...naLiscie, [zrodlo?.id ?? nowyNumerPoKazdejZmianie().id, tresc]]);
    const znaki = [...wszystkie.values()].flatMap((t) => (jestBelka(t) && t.nazwa.startsWith(nazwa) ? [t.obciazenia.map((o) => o.id)] : []));

    return ([['dawna', false], ['poprawiona', true]] as const).flatMap(([slowo, poprawiona]) => {
      const takie = znaki.filter((ids) => ids.includes(POPRAWKA) === poprawiona);

      return takie.length === 0 ? [] : [`${slowo}${takie.some((ids) => ids.some((id) => id.startsWith('c-'))) ? ' z Twoją zmianą' : ''}${takie.length > 1 ? ` razy ${takie.length}` : ''}`];
    }).join(' i ') || 'brak';
  }

  zamknij(): void {
    this.magazyn.zamknij();
  }

  obraz(): string {
    return [...[...this.rozmowy].map(([nr, r]) => `rozmowa ${nr} ${Przenoszenie.krokRozmowy(r)}`), `w pamięci ${this.stdio.wPamieci().length}`, ...PRACE.map((p, i) => `praca ${i + 1} ${this.wpisy(p)}`)].join(', ');
  }

  private static krokRozmowy({ wola, pytanie, wDrodze, wynik }: Rozmowa): string {
    if (wynik) return wynik.stan === 'migawka' ? 'przeniesiono' : wynik.stan;

    if (!pytanie) return wola ? 'czekaNaKolej' : 'wolna';

    if (pytanie.polecenie.co === 'migawka') return wDrodze ? 'maStan' : 'pyta';

    return wDrodze ? (wDrodze.stan === 'zrobiono' ? 'otwarte' : wDrodze.stan) : 'otwiera';
  }

  private async wOknie(r: Rozmowa): Promise<void> {
    if (!r.pytanie) throw new Error('Proces agenta o nic nie pyta.');
    r.wDrodze = await wykonaj({ kto: 'Agent', wazneDo: Number.POSITIVE_INFINITY, polecenie: r.pytanie.polecenie });
  }

  private async wraca(r: Rozmowa): Promise<void> {
    const { pytanie, wDrodze } = r;

    if (!pytanie || !wDrodze) throw new Error('Nie ma odpowiedzi w drodze.');
    Object.assign(r, { pytanie: null, wDrodze: null });
    pytanie.oddaj(wDrodze);
    await poKolei();
  }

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
