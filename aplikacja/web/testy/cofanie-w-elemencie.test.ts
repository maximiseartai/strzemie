import type { Tresc } from '@strzemie/dokumenty';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import { wykonaj } from '../src/agent/okno.ts';
import { cofnijNaEkranie, dokument, moznaKrok, ponowNaEkranie, zakoncz, zmienNazwe } from '../src/stan/dokument.ts';
import type { Kierunek } from '../src/stan/kroki.ts';
import { useUklad, zamknijElement } from '../src/stan/uklad.ts';
import { cel } from '../../../pakiety/narzedzia/src/cel.ts';
import { ELEMENTY } from './otwarte-elementy.ts';
import { losowe } from './symulacja/swiat.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 8);

const OD_ZIARNA = Number(process.env.STRZEMIE_OD_ZIARNA ?? 1);

const RUCHOW = 30;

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

beforeAll(() => {
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Nie ma serwera.')));
});

afterAll(() => vi.unstubAllGlobals());

class Historia {
  readonly slad: string[] = [];
  private readonly kroki: Record<Kierunek, string[]> = { cofnij: [], ponow: [] };
  private stan = teraz();

  zmieniono(co: string): void {
    this.slad.push(co);
    const po = teraz();

    if (po === this.stan) return;
    this.kroki.cofnij.push(this.stan);
    this.kroki.ponow = [];
    this.stan = po;
  }

  bezZmian(co: string): void {
    this.slad.push(co);
    expect(teraz() === this.stan, `${this.slad.join(' > ')}: dokument się zmienił`).toBe(true);
  }

  mozna(kierunek: Kierunek): boolean {
    return this.kroki[kierunek].length > 0;
  }

  krok(kierunek: Kierunek, co: string): void {
    this.slad.push(co);
    const dokad = this.kroki[kierunek].pop();

    if (dokad !== undefined) {
      this.kroki[kierunek === 'cofnij' ? 'ponow' : 'cofnij'].push(this.stan);
      this.stan = dokad;
    }

    expect(teraz() === this.stan, `${this.slad.join(' > ')}: dokument jest inny niż w spisanej historii`).toBe(true);
  }
}

const krokAgenta = (co: Kierunek): Promise<Odpowiedz['stan']> => agent((wersja) => ({ co, wersja }));

const NA_EKRANIE = { cofnij: cofnijNaEkranie, ponow: ponowNaEkranie } as const satisfies Record<Kierunek, () => void>;

describe.each(Object.entries(ELEMENTY))('%s', (nazwa, e) => {
  it.each(Array.from({ length: ZIAREN }, (_, i) => OD_ZIARNA + i))('ziarno %i: każde cofnięcie i ponowienie to dokładnie jedna zmiana, w elemencie, po powrocie i po zmianie nazwy', async (ziarno) => {
    const los = losowe(ziarno * 101 + nazwa.length);
    const jeden = (z: readonly number[]): number => z[Math.floor(los() * z.length)] ?? 0;
    e.tresc();
    const h = new Historia();

    const kroki: readonly (readonly [doIlu: number, zrob: () => void | Promise<void>])[] = [
      [0.12, async () => {
        if (otwarty()) zamknijElement();
        else await otworzNaEkranie(e.id);
        h.bezZmian(otwarty() ? 'otwiera' : 'wraca');
      }],
      [0.18, () => {
        const nazwaPo = `Nazwa ${jeden(WYSOKOSCI)}`;
        zmienNazwe(nazwaPo);
        zakoncz();
        h.zmieniono(nazwaPo);
      }],
      [0.42, () => {
        if (!otwarty()) return;
        const v = jeden(WYSOKOSCI);
        e.czlowiek(v);
        h.zmieniono(`człowiek h=${v}`);
      }],
      [0.55, async () => {
        const v = jeden(SZEROKOSCI);
        await agent((wersja, t) => ({ co: 'zapisz', wersja, tresc: cel(t, e.id).ustaw(e.szerokosc, v), opis: 'szerokość' }));
        h.zmieniono(`agent b=${v}`);
      }],
      [1, async () => {
        const kierunek: Kierunek = los() < 0.62 ? 'cofnij' : 'ponow';
        const mozna = h.mozna(kierunek);
        expect(moznaKrok(kierunek), `${h.slad.join(' > ')}: czy można: ${kierunek}`).toBe(mozna);

        if (los() < 0.5) NA_EKRANIE[kierunek]();
        else expect(await krokAgenta(kierunek)).toBe(mozna ? 'zrobiono' : 'nic');
        h.krok(kierunek, kierunek);
      }],
    ];

    for (let i = 0; i < RUCHOW; i++) {
      const co = los();
      await kroki.find(([doIlu]) => co < doIlu)?.[1]();
    }

    const widok = otwarty() ? e.naEkranie() : null;

    if (widok) {
      zamknijElement();
      await otworzNaEkranie(e.id);
      expect(e.naEkranie(), `${h.slad.join(' > ')}: ekran elementu różni się od dokumentu`).toEqual(widok);
    }
  });
});
