import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import type { Tresc } from '@strzemie/dokumenty';
import { createElement, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';
import { wykonaj } from '../../src/agent/okno.ts';
import { useSkroty } from '../../src/powloka/skroty.ts';
import { dokument, otworzTresc, useDokument } from '../../src/stan/dokument.ts';
import { useWidok } from '../../src/stan/widok.ts';
import { ustawSzerokosc, znajdzWszystkie } from './atrapa-dom.ts';
import { NIC_NIE_STANELO, nieMa, type Ekran, type Ile, type NaRysunku, type Trzyma } from './ekran.ts';
import { cofnij, klawisz, mysz, zAltem } from './mysz.ts';

export interface Widac extends NaRysunku {
  readonly rysunek: boolean;
  readonly stanelo: string;
  readonly agent: boolean;
  readonly tresc: number;
  readonly zmienia: boolean;
}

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

export class Czlowiek {
  private trzyma: Trzyma = 'nic';
  private stanelo = 'nic';
  private zmienia = false;
  private readonly korzen: Root;
  private readonly ekran: Ekran;

  constructor(ekran: Ekran) {
    this.ekran = ekran;
    mysz.zapomnij();
    ustawSzerokosc(ekran.szerokoscPx);
    lista.clear();
    useWidok.setState({ strona: 'belka', widok: ekran.wZakladce, panel: null, otwarte: null, zaznaczenie: null });
    otworzTresc(ekran.nowy(PIERWSZY), null);
    const pudelko = document.createElement('div');
    document.body.appendChild(pudelko);

    this.korzen = createRoot(pudelko, {
      onUncaughtError: (blad) => { throw blad; },
    });

    flushSync(() => this.korzen.render(createElement(Okno, { ekran })));
    ekran.poOtwarciu(true);
    flushSync(() => undefined);
    const [plotno] = this.plotno();

    if (plotno) mysz.przerwij(plotno);
  }

  odejdz(): void {
    flushSync(() => this.korzen.unmount());
  }

  widac(): Widac {
    const { nazwa } = dokument().tresc;

    return { ...this.ekran.widac(), rysunek: useWidok.getState().widok === this.ekran.wZakladce, stanelo: this.stanelo, agent: nazwa.endsWith(PO_AGENCIE), tresc: nazwa.startsWith(DRUGI) ? 2 : 1, zmienia: this.zmienia };
  }

  async zrob(zdarzenie: string, co: string): Promise<void> {
    const [przed, ile] = [dokument().tresc, this.ekran.ile()];
    await this.wykonaj(zdarzenie, co);
    this.zmienia = zdarzenie === 'Ruszasz' && dokument().tresc !== przed;
    this.stanelo = zdarzenie === 'AgentOtwieraInny' ? 'nic' : coStanelo(ile, this.ekran.ile()) ?? this.stanelo;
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
        ekran.wcisnij(chwyta, trzyma === 'nic');
        this.trzyma = chwyta;

        return;
      }

      case 'Ruszasz': return ekran.rusz(trzyma);
      case 'Puszczasz':
        if (plotno === null) return mysz.pusc(null);
        ekran.pusc(co, trzyma);
        this.trzyma = 'nic';

        return;
      case 'PuszczaszWInnymOknie': return mysz.pusc(null);
      case 'SystemPrzerywaGest':
        this.trzyma = 'nic';

        return mysz.przerwij(plotno ?? nieMa());
      case 'WciskaszEsc': return klawisz('Escape');
      case 'OtwieraszPole': return ekran.otworzPole();
      case 'WpisujeszLiczbe': return ekran.wpisz(trzyma);
      case 'WciskaszEnter': return ekran.enter();
      case 'EscWPolu': return ekran.escWPolu();
      case 'ZmieniaszZakladke': return zAltem(ekran.innaZakladka);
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

function coStanelo(przed: Ile, po: Ile): string | null {
  if (po.podpory > przed.podpory) return 'podpora';

  if (po.przeguby > przed.przeguby) return 'przegub';

  const nowe = po.obciazenia.find((o) => !przed.obciazenia.some((q) => q.id === o.id));

  if (nowe) return nowe.rodzaj;

  return po.obciazenia.some((o) => przed.obciazenia.some((q) => q.id === o.id && q.wartosc !== o.wartosc)) ? 'liczba' : null;
}

export { NIC_NIE_STANELO };
