import type { Tresc } from '@strzemie/dokumenty';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import { wykonaj } from '../src/agent/okno.ts';
import { cofnijNaEkranie, dokument, moznaKrok, ponowNaEkranie } from '../src/stan/dokument.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { useUklad, wrocDoStropu, zamknijPret } from '../src/stan/uklad.ts';
import { moznaPodElementem, type Kierunek } from '../src/stan/w-elemencie.ts';
import { cel } from '../../../pakiety/narzedzia/src/cel.ts';
import { ELEMENTY, type Otwarty } from './otwarte-elementy.ts';
import { losowe } from './symulacja/swiat.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 8);

const OD_ZIARNA = Number(process.env.STRZEMIE_OD_ZIARNA ?? 1);

const RUCHOW = 24;

const WYSOKOSCI = [520, 560, 600] as const;

const SZEROKOSCI = [420, 450] as const;

const zlec = (polecenie: Polecenie): Promise<Odpowiedz> => wykonaj({ kto: 'Próba', wazneDo: Date.now() + 15_000, polecenie });

async function agent(zlecenie: (wersja: string, tresc: Tresc) => Polecenie): Promise<Odpowiedz['stan']> {
  const m = await zlec({ co: 'migawka' });

  if (m.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');

  return (await zlec(zlecenie(m.wersja, m.tresc as Tresc))).stan;
}

const teraz = (): string => JSON.stringify({ ...dokument().tresc, agent: dokument().tresc.agent?.map(({ co }) => co) });

const otwarty = () => useUklad.getState().pret ?? useUklad.getState().zeStropu;

const zamknij = (): void => (useUklad.getState().pret ? zamknijPret() : wrocDoStropu());

const przyciskAktywny = (kierunek: Kierunek): boolean => moznaPodElementem(kierunek) || (useUklad.getState().pret ? useProjekt : useUklad).getState()[kierunek].length > 0;

beforeAll(() => {
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Nie ma serwera.')));
});

afterAll(() => vi.unstubAllGlobals());

class Historia {
  readonly slad: string[] = [];
  private readonly kroki: Record<Kierunek, string[]> = { przeszlosc: [], przyszlosc: [] };
  private stan = teraz();

  zmieniono(co: string): void {
    this.slad.push(co);
    const po = teraz();

    if (po === this.stan) return;
    this.kroki.przeszlosc.push(this.stan);
    this.kroki.przyszlosc = [];
    this.stan = po;
  }

  mozna(kierunek: Kierunek): boolean {
    return this.kroki[kierunek].length > 0;
  }

  krok(kierunek: Kierunek, co: string): void {
    this.slad.push(co);
    this.kroki[kierunek === 'przeszlosc' ? 'przyszlosc' : 'przeszlosc'].push(this.stan);
    this.stan = this.kroki[kierunek].pop()!;
    expect(teraz() === this.stan, `${this.slad.join(' > ')}: dokument jest inny niż w spisanej historii`).toBe(true);
  }
}

const POLECENIE = { przeszlosc: 'cofnij', przyszlosc: 'ponow' } as const satisfies Record<Kierunek, string>;

const krokAgenta = (kierunek: Kierunek): Promise<Odpowiedz['stan']> => agent((wersja) => ({ co: POLECENIE[kierunek], wersja }));

const NA_EKRANIE = { przeszlosc: cofnijNaEkranie, przyszlosc: ponowNaEkranie } as const satisfies Record<Kierunek, () => void>;

const ruchyZmian = (e: Otwarty, los: () => number) => {
  const jeden = (z: readonly number[]): number => z[Math.floor(los() * z.length)]!;

  return {
    czlowiek: (h: Historia) => {
      const v = jeden(WYSOKOSCI);

      if (e.naEkranie().h !== v) e.czlowiek(v);
      h.zmieniono(`człowiek h=${v}`);
    },
    agent: async (h: Historia) => {
      const v = jeden(SZEROKOSCI);
      await agent((wersja, t) => ({ co: 'zapisz', wersja, tresc: cel(t, e.id).ustaw(e.szerokosc, v), opis: 'szerokość' }));
      h.zmieniono(`agent b=${v}`);
    },
  };
};

async function doKonca(kierunek: Kierunek): Promise<string[]> {
  const widziane = [teraz()];

  for (; moznaKrok(kierunek) && widziane.length <= 2 * RUCHOW; widziane.push(teraz())) await krokAgenta(kierunek);

  return widziane;
}

describe.each(Object.entries(ELEMENTY))('%s', (nazwa, e) => {
  const ziarna = Array.from({ length: ZIAREN }, (_, i) => OD_ZIARNA + i);

  it.each(ziarna)('ziarno %i: element otwarty, a każde cofnięcie i ponowienie człowieka albo agenta to dokładnie jeden krok', async (ziarno) => {
    const los = losowe(ziarno * 101 + nazwa.length);
    e.tresc();
    await otworzNaEkranie(e.id);
    const h = new Historia();
    const { czlowiek, agent: zmianaAgenta } = ruchyZmian(e, los);

    for (let i = 0; i < RUCHOW; i++) {
      const co = los();
      const kierunek: Kierunek = co < 0.8 ? 'przeszlosc' : 'przyszlosc';
      const kto = los() < 0.5 ? 'agent' : 'człowiek';

      if (co < 0.3) czlowiek(h);
      else if (co < 0.5) await zmianaAgenta(h);
      else {
        expect([moznaKrok(kierunek), przyciskAktywny(kierunek)], `${h.slad.join(' > ')}: czy można ${POLECENIE[kierunek]}`).toEqual([h.mozna(kierunek), h.mozna(kierunek)]);

        if (h.mozna(kierunek)) {
          if (kto === 'agent') expect(await krokAgenta(kierunek)).toBe('zrobiono');
          else NA_EKRANIE[kierunek]();
          h.krok(kierunek, `${kto} ${POLECENIE[kierunek]}`);
        } else if (kto === 'agent') {
          const przed = teraz();
          expect(await krokAgenta(kierunek), h.slad.join(' > ')).toBe('nic');
          expect(teraz()).toBe(przed);
          h.slad.push(`agent ${POLECENIE[kierunek]} na pusto`);
        }
      }
    }

    expect(otwarty()?.element.id).toBe(e.id);
  });

  it.each(ziarna)('ziarno %i: po zamykaniu i otwieraniu n cofnięć i n ponowień przechodzi przez te same dokumenty', async (ziarno) => {
    const los = losowe(ziarno * 733 + nazwa.length);
    e.tresc();
    const poczatek = teraz();
    await otworzNaEkranie(e.id);
    const h = new Historia();
    const { czlowiek, agent: zmianaAgenta } = ruchyZmian(e, los);

    for (let i = 0; i < RUCHOW; i++) {
      const co = los();

      if (co < 0.35 && otwarty()) czlowiek(h);
      else if (co < 0.55) await zmianaAgenta(h);
      else if (co < 0.7) {
        h.slad.push(otwarty() ? 'zamyka' : 'otwiera');

        if (otwarty()) zamknij();
        else await otworzNaEkranie(e.id);
      } else {
        const kierunek: Kierunek = co < 0.88 ? 'przeszlosc' : 'przyszlosc';
        h.slad.push(POLECENIE[kierunek]);
        NA_EKRANIE[kierunek]();
      }
    }

    await doKonca('przyszlosc');
    const wstecz = await doKonca('przeszlosc');
    expect(wstecz.at(-1) === poczatek, `${h.slad.join(' > ')}: na końcu cofania nie ma początku`).toBe(true);
    expect(wstecz.filter((d, i) => d === wstecz[i - 1]), `${h.slad.join(' > ')}: cofnięcie, które niczego nie zmieniło`).toEqual([]);
    const naprzod = await doKonca('przyszlosc');
    expect(naprzod.length, h.slad.join(' > ')).toBe(wstecz.length);
    expect(naprzod.every((d, i) => d === wstecz.at(-1 - i)), `${h.slad.join(' > ')}: ponawianie idzie inną drogą`).toBe(true);
  });
});
