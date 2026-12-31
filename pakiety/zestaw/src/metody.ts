/** Metody do oceny: kod od LLM, linie bazowe, wzór potęgowy i dokładny silnik. Cały kod przechodzi tę samą kontrolę i ten sam pomiar. */
import { analizuj } from '@strzemie/silnik';
import { modelBelki, nosnosciPrzekroju, rekordNaProjekt, UPROSZCZENIA_ZESTAWU } from './belka.ts';
import { LINIE_BAZOWE } from './bazowe.ts';
import { LIMITY, sprawdzKod } from './kontrola.ts';
import { percentyl } from './miary.ts';
import type { Czas, Metoda, MetodaDoOceny, Szacunki } from './ocena.ts';
import { kodPotegowy } from './potegowy.ts';
import type { Zestaw } from './rekord.ts';
import { losowe32 } from './sobol.ts';
import { NAZWY_JAWNE, wejscieRekordu, WIELKOSCI, type Nazwy, type Wielkosc } from './umowa.ts';
import { wykonaj } from './wykonaj.ts';

const POWTORZENIA = 25;

interface KodDoOceny {
  id: string;
  nazwa: string;
  rodzaj: Metoda['rodzaj'];
  zrodlo: string;
  nazwy: Nazwy;
  wielkosci: readonly Wielkosc[];
  /** Linie bazowe są zwolnione z limitów złożoności i z próby na skrajnych belkach, bo to wymagania z polecenia dla LLM. */
  zasady: 'zPolecenia' | 'zwolniony';
}

export type WynikPrzygotowania = { ok: true; metoda: MetodaDoOceny } | { ok: false; bledy: string[] };

/**
 * Kod gotowy do oceny albo lista błędów dla jego autora.
 * @param czasNa belki, na których mierzymy czas. null = bez pomiaru
 */
export function metodaZKodu({ zrodlo, nazwy, zasady, ...opis }: KodDoOceny, czasNa: Zestaw | null): WynikPrzygotowania {
  const kontrola = sprawdzKod(zrodlo, { nazwy, limity: zasady === 'zPolecenia' ? LIMITY : null });
  if (!kontrola.ok) return kontrola;
  const { kod, zlozonosc } = kontrola;
  if (zasady === 'zPolecenia') {
    const odpornosc = wykonaj({ kod, nazwy, wiersze: punktyOdpornosci() });
    if (!odpornosc.ok) return { ok: false, bledy: odpornosc.bledy.map((b) => `Próba na skrajnych belkach. ${b}`) };
  }
  const uruchom = (zestaw: Zestaw, powtorzenia = 0) => {
    const w = wykonaj({ kod, nazwy, wiersze: zestaw.rekordy.map(wejscieRekordu), powtorzenia });
    if (!w.ok) throw new Error(`${opis.nazwa}: ${w.bledy.join(' ')}`);
    return w;
  };
  const pomiar = czasNa && uruchom(czasNa, POWTORZENIA).czas!;
  return {
    ok: true,
    metoda: {
      opis: { ...opis, wielkosci: [...opis.wielkosci], zlozonosc, czas: pomiar && { ...opiszCzas(pomiar.oblicz), narzut: opiszCzas(pomiar.narzut).mediana } },
      szacuj: (zestaw) => uruchom(zestaw).wyniki,
    },
  };
}

function opiszCzas(ns: readonly number[]): Czas {
  const t = [...ns].sort((a, b) => a - b);
  return { mediana: percentyl(t, 50), minimum: t[0]!, rozrzut: percentyl(t, 75) - percentyl(t, 25), narzut: null, powtorzenia: t.length };
}

/** Wzory klasyczne i wzór potęgowy z tych samych belek, które widzi LLM. */
export function metodyBazowe(pokazowy: Zestaw, czasNa: Zestaw | null): MetodaDoOceny[] {
  const kody: KodDoOceny[] = [
    ...LINIE_BAZOWE.map(({ id, nazwa, wielkosc, oblicz }): KodDoOceny => ({
      id, nazwa, rodzaj: 'wzor', wielkosci: [wielkosc], zrodlo: `export ${oblicz.toString()}`, nazwy: { ...NAZWY_JAWNE, wyjscia: [wielkosc] }, zasady: 'zwolniony',
    })),
    {
      id: 'potegowy', nazwa: `wzór potęgowy z ${pokazowy.rekordy.length} belek`, rodzaj: 'potegowy', wielkosci: WIELKOSCI,
      zrodlo: kodPotegowy(pokazowy.rekordy), nazwy: NAZWY_JAWNE, zasady: 'zwolniony',
    },
  ];
  return kody.map((k) => {
    const w = metodaZKodu(k, czasNa);
    if (!w.ok) throw new Error(`${k.id}: ${w.bledy.join(' ')}`);
    return w.metoda;
  });
}

/** Dokładny silnik jako wzorzec: raz cała belka, czyli to, co liczy aplikacja, a raz same trzy nośności przekroju. */
export function metodyWzorcowe(czasNa: Zestaw): MetodaDoOceny[] {
  const belki = czasNa.rekordy.slice(0, 10);
  const projekty = belki.map((r) => rekordNaProjekt(r));
  const modele = belki.map(modelBelki);
  const wzorzec = (id: string, nazwa: string, wielkosci: Wielkosc[], przebieg: () => number): MetodaDoOceny => ({
    opis: { id, nazwa, rodzaj: 'wzorzec', wielkosci, zlozonosc: null, czas: zmierzWTymProcesie(przebieg, belki.length) },
    szacuj: ({ rekordy }) => rekordy.map((r) => wielkosci.map((w) => r[w])),
  });
  return [
    wzorzec('silnik', 'dokładny silnik, cała belka', [...WIELKOSCI], () => projekty.reduce((s, p) => s + Number(analizuj(p, UPROSZCZENIA_ZESTAWU).ok), 0)),
    wzorzec('silnik-przekroj', 'dokładny silnik, same nośności przekroju', ['m_rd_knm', 'v_rd_kn', 't_rd_knm'],
      () => modele.reduce((s, m) => s + nosnosciPrzekroju(m), 0)),
  ];
}

function zmierzWTymProcesie(przebieg: () => number, belek: number): Czas {
  let suma = 0;
  const ns = (n: number): number => {
    const od = process.hrtime.bigint();
    for (let i = 0; i < n; i++) suma += przebieg();
    return Number(process.hrtime.bigint() - od);
  };
  let n = 1;
  while (Math.min(ns(n), ns(n), ns(n)) < 2e6) n *= 2;
  const wyniki = Array.from({ length: POWTORZENIA }, () => ns(n) / (n * belek));
  if (!(suma > 0)) throw new Error('Pomiar silnika nie policzył niczego.');
  return opiszCzas(wyniki);
}

/** Szacunki policzone poza programem, np. przez GBR w Pythonie. */
export const metodaZPliku = (opis: Pick<Metoda, 'id' | 'nazwa' | 'rodzaj'>, szacunki: (zestaw: Zestaw) => Szacunki): MetodaDoOceny => ({
  opis: { ...opis, wielkosci: [...WIELKOSCI], zlozonosc: null, czas: null }, szacuj: szacunki,
});

/**
 * Belki możliwe geometrycznie, ale daleko poza każdym zakresem zestawu. Kod ma dla nich zwracać skończone liczby nieujemne.
 * Dokładność się tu nie liczy, więc nie ma też wyników silnika.
 */
export function punktyOdpornosci(): number[][] {
  const losuj = losowe32(1);
  const od = (min: number, max: number): number => min * (max / min) ** (losuj() / 2 ** 32);
  return Array.from({ length: 2000 }, () => {
    const [b, h, c] = [od(150, 1000), od(200, 2000), od(15, 60)];
    const [fi, fiGora, fiStrz, s, ciecia] = [od(8, 40), od(6, 32), od(5, 16), od(50, 500), Math.round(od(2, 6))];
    const pole = (n: number, srednica: number): number => (Math.round(n) * Math.PI * srednica ** 2) / 4;
    const d = h - c - fiStrz - fi / 2;
    return [b, h, d, c + fiStrz + fiGora / 2, od(12, 90), pole(od(1, 12), fi), pole(od(1, 8), fiGora),
      (pole(ciecia, fiStrz) * 1000) / s, ciecia, fi, fiStrz, s, c, d * od(3, 40), od(0.1, 5000)];
  });
}
