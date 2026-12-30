/**
 * Po co jest szybki algorytm: ile wariantów na sekundę, jak często silnik potwierdza wybór i ile kosztuje wybrana belka.
 * Zadania losuje ziarno z zamrożenia. Liczy w czterech wątkach, wynik nie zależy od ich liczby.
 *   node eksperyment/wersja-2/po-co.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { analizuj, dobierzZbrojenie, wykazStali, type Projekt } from '@strzemie/silnik';
import { podziel, polacz, potwierdzenia, przeszukaj, skutki, type WynikSzukania, type Zadanie } from './po-co-pomoc.ts';
import { kosztBelki, potwierdz, wariantNaProjekt } from '@strzemie/zestaw';
import { losowe32 } from '../../pakiety/zestaw/src/sobol.ts';
import { KATALOG } from './miernik.ts';

const LICZBA_ZADAN = 60;
/**
 * Na zadaniach od 0 do 59 poprawialiśmy przegląd: pierwszą belkę z listy silnik potwierdzał w 55 zadaniach na 60, a po dołożeniu docisku
 * nad podporą, prętów bocznych i rysy od pełnego obciążenia w 60. Pomiar jest na następnych, których wtedy nikt nie liczył.
 */
const PIERWSZE_ZADANIE = 1000;
const WATKI = 4;
/** Przykładowe ceny robót, nie z cennika. Wynik podajemy też dla stali dwa razy droższej i dla deskowania dwa razy tańszego. */
const CENY = { beton: { 20: 415, 25: 430, 30: 450, 35: 475, 40: 500, 45: 525, 50: 550 }, stal: 6, deskowanie: 90 };
const co = (od: number, do_: number, krok: number): number[] => Array.from({ length: Math.round((do_ - od) / krok) + 1 }, (_, i) => od + i * krok);
const ziarno = Number.parseInt(readFileSync(join(KATALOG, 'zamrozenie.sha256'), 'utf8').slice(0, 8), 16);

function zadanie(nr: number): Zadanie {
  const los = losowe32((ziarno + nr) >>> 0);
  const od = (a: number, b: number, krok: number): number => a + krok * Math.floor((los() / 2 ** 32) * (Math.round((b - a) / krok) + 1));
  return {
    L: od(4000, 9000, 100), g: od(5, 30, 1), q: od(3, 25, 1), psi0: 0.7, psi2: 0.3, betony: [25, 30, 35], otulina: 25,
    szerokosci: co(200, 500, 50), wysokosci: co(300, 1000, 50), podpora: 250, wMax: 0.3, ugiecie: 250, ceny: CENY,
  };
}

/** Belka, jaką rysuje się z pamięci: h = L/12, b = h/2, pręty φ20 z M/(0,9·d·f_yd), górą 2φ12, strzemiona φ8 co 200. */
function naOko(z: Zadanie): Projekt {
  const w50 = (v: number): number => Math.ceil(v / 50 - 1e-9) * 50;
  const h = Math.max(300, w50(z.L / 12));
  const b = Math.max(200, w50(h / 2));
  const As = (skutki(z, b, h).MEd * 1e6) / (0.9 * (h - 25 - 8 - 10) * (500 / 1.15));
  const nDol = Math.max(2, Math.ceil(As / ((Math.PI * 400) / 4)));
  return wariantNaProjekt(z, { belka: { b, h, bf: b, hf: 0, fck: 30, c: 25, nDol, fiDol: 20, nDol2: 0, nGora: 2, fiGora: 12, fiStrz: 8, ramiona: 2, rozstaw: 200, L: z.L, Mqp: 1, schemat: 'swobodna' } }, 'B');
}

export interface WynikZadania {
  nr: number; L: number; g: number; q: number;
  przejrzane: number; policzone: number; dobre: number; ms: number;
  /** Dla każdej listy: które z pierwszych dziesięciu potwierdził silnik i co przekroczyły pozostałe. */
  listy: Record<'najtansze' | 'najlzejsze' | 'najnizsze', { potwierdzone: boolean[]; powody: string[] }>;
  koszt: number; stal: number; h: number;
  /** Zysk wobec propozycji przy wysokości nie większej niż w niej. */
  kosztTejWysokosci: number | null;
  naOko: { koszt: number; stal: number; h: number; dobra: boolean };
  /** null = belka na oko była dobra albo żadna propozycja nie naprawia wszystkiego. */
  dobor: { koszt: number; stal: number; h: number; ms: number } | null;
  /** Koszty tych samych belek przy innych cenach. */
  inneCeny: { nazwa: string; przeglad: number; punktOdniesienia: number | null }[];
}

const INNE_CENY = [{ nazwa: 'stal dwa razy droższa', ceny: { ...CENY, stal: 12 } }, { nazwa: 'deskowanie dwa razy tańsze', ceny: { ...CENY, deskowanie: 45 } }] as const;

function policz(nr: number): WynikZadania {
  const z = zadanie(nr);
  const calosc = (t: Zadanie): WynikSzukania => polacz(podziel(t, 40).map((p) => przeszukaj(t, p)));
  const od = performance.now();
  const w = calosc(z);
  const ms = performance.now() - od;
  const listy = { najtansze: potwierdzenia(z, w.najtansze), najlzejsze: potwierdzenia(z, w.najlzejsze), najnizsze: potwierdzenia(z, w.najnizsze) };
  const pierwszy = (t: Zadanie, r: WynikSzukania) => r.najtansze.map((v) => potwierdz(t, v, 'B')).find((p) => p.przekroczone.length === 0) ?? null;
  const wybrana = pierwszy(z, w);
  if (!wybrana) throw new Error(`Zadanie ${nr}: silnik nie potwierdził żadnej belki.`);

  const oko = naOko(z);
  const wynikOka = analizuj(oko);
  if (!wynikOka.ok) throw new Error('Belki na oko nie da się policzyć.');
  const dobra = wynikOka.analiza.sprawdzenia.every((s) => s.status !== 'przekroczone');
  const stalOka = wykazStali(oko, wynikOka).masa;
  let dobor: (WynikZadania['dobor'] & { projekt: Projekt }) | null = null;
  if (!dobra) {
    const start = performance.now();
    const { propozycje } = dobierzZbrojenie(oko);
    const msDoboru = performance.now() - start;
    const gotowe = propozycje.filter((p) => p.pozostale.length === 0).map((p) => ({ koszt: kosztBelki(p.projekt, p.stal.po, z.ceny), stal: p.stal.po, h: p.projekt.przekroj.h, ms: msDoboru, projekt: p.projekt }));
    dobor = gotowe.sort((a, b) => a.koszt - b.koszt)[0] ?? null;
  }
  const odniesienie = dobra ? { projekt: oko, stal: stalOka, h: oko.przekroj.h } : dobor;
  const niska = odniesienie && { ...z, wysokosci: z.wysokosci.filter((h) => h <= odniesienie.h) };
  const { projekt: _projekt, ...dobrany } = dobor ?? {};
  return {
    nr, L: z.L, g: z.g, q: z.q, przejrzane: w.przejrzane, policzone: w.policzone, dobre: w.dobre, ms, listy,
    koszt: wybrana.koszt, stal: wybrana.stal, h: wybrana.projekt.przekroj.h,
    kosztTejWysokosci: niska && (pierwszy(niska, calosc(niska))?.koszt ?? null),
    naOko: { koszt: kosztBelki(oko, stalOka, z.ceny), stal: stalOka, h: oko.przekroj.h, dobra },
    dobor: dobor ? dobrany as WynikZadania['dobor'] : null,
    inneCeny: INNE_CENY.map(({ nazwa, ceny }) => {
      const t = { ...z, ceny };
      return { nazwa, przeglad: pierwszy(t, calosc(t))!.koszt, punktOdniesienia: odniesienie && kosztBelki(odniesienie.projekt, odniesienie.stal, ceny) };
    }),
  };
}

if (isMainThread) {
  const watek = (i: number): Promise<WynikZadania[]> => new Promise((ok, blad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { od: i } });
    w.on('message', ok);
    w.on('error', blad);
  });
  const zadania = (await Promise.all(Array.from({ length: WATKI }, (_, i) => watek(i)))).flat().sort((a, b) => a.nr - b.nr);

  // Szybkość mierzymy osobno, w jednym wątku, gdy inne już skończyły.
  const z = zadanie(0);
  let suma = { przejrzane: 0, policzone: 0, ms: 0 };
  for (let i = 0; i < 6; i++) {
    const od = performance.now();
    const w = polacz(podziel(zadanie(i), 40).map((p) => przeszukaj(zadanie(i), p)));
    // Pierwszy przebieg rozgrzewa kompilator.
    if (i > 0) suma = { przejrzane: suma.przejrzane + w.przejrzane, policzone: suma.policzone + w.policzone, ms: suma.ms + performance.now() - od };
  }
  const projekty = polacz(podziel(z, 40).map((p) => przeszukaj(z, p))).najtansze.map((v) => wariantNaProjekt(z, v, 'B'));
  for (const p of projekty) analizuj(p);
  const od = performance.now();
  for (let i = 0; i < 20; i++) for (const p of projekty) analizuj(p);
  const silnik = (20 * projekty.length) / ((performance.now() - od) / 1000);
  const szybkosc = { przejrzaneNaSekunde: (1000 * suma.przejrzane) / suma.ms, policzoneNaSekunde: (1000 * suma.policzone) / suma.ms, silnikNaSekunde: silnik };
  writeFileSync(join(KATALOG, 'wyniki', 'po-co.json'), `${JSON.stringify({ ziarno, ceny: CENY, szybkosc, zadania }, null, 1)}\n`);
  console.log(szybkosc);
} else {
  const { od } = workerData as { od: number };
  parentPort!.postMessage(Array.from({ length: LICZBA_ZADAN }, (_, i) => PIERWSZE_ZADANIE + i).filter((i) => i % WATKI === od).map(policz));
}
