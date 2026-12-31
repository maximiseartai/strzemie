import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import type { Tresc } from '@strzemie/dokumenty';
import { createElement, useEffect, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import { wykonaj } from '../../src/agent/okno.ts';
import { useSkroty } from '../../src/powloka/skroty.ts';
import { dokument, otworzTresc, useDokument } from '../../src/stan/dokument.ts';
import { useUklad } from '../../src/stan/uklad.ts';
import { useWidok } from '../../src/stan/widok.ts';
import { trzymaCos } from '../../src/gest/w-reku.ts';
import { odejdzDoInnegoOkna, powiedzOZnikniecu, ustawSzerokosc, znajdzWszystkie } from './atrapa-dom.ts';
import { NIC_NIE_STANELO, nieMa, type Ekran, type Ile, type NaRysunku, type Trzyma } from './ekran.ts';
import { cofnij, klawisz, mysz, wpiszWPole, zAltem, zCtrl } from './mysz.ts';

export interface Widac extends NaRysunku {
  readonly rysunek: boolean;
  readonly stanelo: string;
  readonly agent: boolean;
  readonly tresc: number;
  readonly zmienia: boolean;
  readonly trzyma: boolean;
}

const INNY_DOKUMENT = new Set(['AgentOtwieraInny', 'InnyDokumentWGescie']);

const krokow = (): number => useUklad.getState().przeszlosc.length;

const [PIERWSZY, DRUGI, PO_AGENCIE] = ['Pierwszy', 'Drugi', ', po agencie'];

const lista = new Map<string, { readonly id: string; readonly rewizja: number; readonly nazwa: string; readonly zmieniono: string }>();

vi.stubGlobal('fetch', async (_: string, { method = 'GET' }: RequestInit = {}): Promise<Response> => {
  if (method === 'GET') return Response.json([...lista.values()]);
  const zapisany = { id: `p${lista.size + 1}`, rewizja: 1, nazwa: dokument().tresc.nazwa, zmieniono: '2026-12-31T00:00:00Z' };
  lista.set(zapisany.id, zapisany);

  return Response.json({ ...zapisany, projekt: dokument().tresc });
});

const zlec = (polecenie: Polecenie): Promise<Odpowiedz> => wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie });

let narysowana: Tresc | null = null;

async function agent(zlecenie: (wersja: string, tresc: Tresc) => Polecenie): Promise<Odpowiedz['stan']> {
  const migawka = await zlec({ co: 'migawka' });

  if (migawka.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');
  const { stan } = await zlec(zlecenie(migawka.wersja, dokument().tresc));

  while (narysowana !== dokument().tresc) await new Promise(setImmediate);

  return stan;
}

export function zamontuj(co: ReactElement): () => void {
  const pudelko = document.createElement('div');
  document.body.appendChild(pudelko);

  const korzen = createRoot(pudelko, {
    onUncaughtError: (blad) => { throw blad; },
  });

  flushSync(() => korzen.render(co));

  return () => flushSync(() => korzen.unmount());
}

export class Czlowiek {
  private trzyma: Trzyma = 'nic';
  private stanelo = 'nic';
  private staneloPrzedGestem = 'nic';
  private krokowPrzedGestem = 0;
  private zmienia = false;
  private readonly zdejmij: () => void;
  private readonly ekran: Ekran;

  constructor(ekran: Ekran) {
    this.ekran = ekran;
    mysz.zapomnij();
    ustawSzerokosc(ekran.szerokoscPx);
    lista.clear();
    useWidok.setState({ strona: 'belka', widok: ekran.wZakladce, panel: null, otwarte: null, zaznaczenie: null });
    otworzTresc(ekran.nowy(PIERWSZY), null);
    this.zdejmij = zamontuj(createElement(Okno, { ekran }));
    ekran.poOtwarciu(true);
    flushSync(() => undefined);
  }

  odejdz(): void {
    this.zdejmij();
  }

  widac(): Widac {
    const { nazwa } = dokument().tresc;

    return { ...this.ekran.widac(), rysunek: useWidok.getState().widok === this.ekran.wZakladce, stanelo: this.stanelo, agent: nazwa.endsWith(PO_AGENCIE), tresc: nazwa.startsWith(DRUGI) ? 2 : 1, zmienia: this.zmienia, trzyma: trzymaCos() };
  }

  async zrob(zdarzenie: string, co: string): Promise<Odpowiedz['stan'] | void> {
    const coSieRusza = this.ekran.coSieRusza ?? (() => dokument().tresc);
    const [przed, ile, { powielone }] = [coSieRusza(), this.ekran.ile(), this.ekran.widac()];
    const odpowiedz = await this.wykonaj(zdarzenie, co);
    powiedzOZnikniecu();
    this.zmienia = zdarzenie === 'Ruszasz' && coSieRusza() !== przed;
    const doszlaKopia = this.ekran.widac().powielone && !powielone;
    this.stanelo = INNY_DOKUMENT.has(zdarzenie) ? 'nic' : (doszlaKopia ? null : coStanelo(ile, this.ekran.ile(), this.staneloPrzedGestem)) ?? this.stanelo;

    return odpowiedz;
  }

  private plotno() {
    return znajdzWszystkie(this.ekran.slucha);
  }

  private wykonaj(zdarzenie: string, co: string): Promise<Odpowiedz['stan']> | void {
    const { ekran, trzyma } = this;
    const [plotno = null] = this.plotno();

    switch (zdarzenie) {
      case 'WybieraszNarzedzie': return ekran.wybierz(co);
      case 'Wciskasz': {
        const chwyta = ekran.coChwyci(co);
        this.staneloPrzedGestem = this.stanelo;
        this.krokowPrzedGestem = krokow();
        ekran.wcisnij(chwyta, co);
        this.trzyma = chwyta;

        return;
      }

      case 'Ruszasz': return ekran.rusz(trzyma);
      case 'Puszczasz':
        return plotno === null ? mysz.pusc(null) : ekran.pusc();
      case 'WychodziszZOkna': return flushSync(odejdzDoInnegoOkna);
      case 'PuszczenieGinie': return mysz.zgub();
      case 'SystemPrzerywaGest': return mysz.przerwij(plotno ?? nieMa());
      case 'UsuwaszTrzymana':
        klawisz('Delete');

        if (krokow() !== this.krokowPrzedGestem + 1) throw new Error(`Usunięcie trzymanej rzeczy zostawiło ${krokow() - this.krokowPrzedGestem} kroków cofania.`);

        return;
      case 'BierzeszKopie': return zCtrl('d');
      case 'OdkladaszKopie': return cofnij();
      case 'WciskaszEsc': return klawisz('Escape');
      case 'OtwieraszPole': return ekran.otworzPole();
      case 'WpisujeszLiczbe': return ekran.wpisz();
      case 'WpisujeszDlugosc':
        klawisz('2');

        return wpiszWPole('0,4');
      case 'WciskaszEnter': return ekran.enter();
      case 'EscWPolu': return ekran.escWPolu();
      case 'ZmieniaszZakladke': return zAltem(ekran.innaZakladka);
      case 'RysunekZnika': return flushSync(() => useWidok.setState({ widok: ekran.wZakladce === '3d' ? 'wykresy' : '3d' }));
      case 'InnyDokumentWGescie': return flushSync(() => otworzTresc(ekran.nowy(DRUGI), null));
      case 'WracaszNaRysunek': return zAltem(ekran.tensamRysunek);
      case 'CofaszWTrakcieGestu': return cofnij();
      case 'AgentZmienia': return agent((wersja, tresc) => ({ co: 'zapisz', wersja, tresc: { ...tresc, nazwa: `${tresc.nazwa}${PO_AGENCIE}` }, opis: 'dopisek' }));
      case 'AgentOtwieraInny': return agent((wersja) => ({ co: 'otworz', wersja, tresc: ekran.nowy(DRUGI), opis: 'inny dokument' }));
      default: throw new Error(`Nie wiem, jak zrobić ${zdarzenie}.`);
    }
  }
}

function Okno({ ekran }: { readonly ekran: Ekran }) {
  const widok = useWidok((s) => s.widok);
  const tresc = useDokument((d) => d.tresc);
  const drugi = tresc.nazwa.startsWith(DRUGI);
  ekran.useKlawisze();
  useSkroty();
  useEffect(() => { if (drugi) ekran.poOtwarciu(false); }, [drugi, ekran]);
  useEffect(() => { narysowana = tresc; }, [tresc]);

  return widok === ekran.wZakladce ? createElement(ekran.Rysunek) : null;
}

function coStanelo(przed: Ile, po: Ile, przedGestem: string): string | null {
  if (po.podpory < przed.podpory || po.przeguby < przed.przeguby) return przedGestem;

  if (po.podpory > przed.podpory) return 'podpora';

  if (po.przeguby > przed.przeguby) return 'przegub';

  const nowe = po.obciazenia.find((o) => !przed.obciazenia.some((q) => q.id === o.id));

  if (nowe) return nowe.rodzaj;

  return po.obciazenia.some((o) => przed.obciazenia.some((q) => q.id === o.id && q.wartosc !== o.wartosc)) ? 'liczba' : null;
}

export { NIC_NIE_STANELO };
