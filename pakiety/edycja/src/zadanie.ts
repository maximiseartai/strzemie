/** Zmiany zadania wykonywane z ekranu. Każda zwraca zadanie, które da się zapisać i policzyć. */
import type { Projekt } from '@strzemie/silnik';
import {
  daneZWyboru, gotoweBledy, pola, wielkosciZadania, wyborZDanych, LIMITY, type Parametr, type Pole, type Pytanie, type Wielkosc, type Wybor, type Zadanie,
} from '@strzemie/zadania';

/** Pytania na start: od momentu do prętów, a gdy przekroju nie wymiaruje się wzorami z zajęć, same siły. */
const PYTANIA = ['M_Ed', 'M_Ed_podpora', 'ksi', 'A_s1', 'A_s1_podpora'] as const;

const SAME_SILY = ['M_Ed', 'M_Ed_podpora', 'V_Ed'] as const;

/** Wynik, który powstaje w kilku krokach, zbiera więcej zaokrągleń. */
export const tolerancja = ({ grupa, id }: Pick<Wielkosc, 'grupa' | 'id'>): number => (id === 'w_k' || id === 'u' ? 0.05 : grupa === 'Wymiarowanie na zginanie' && !id.startsWith('d') ? 0.03 : 0.02);

export const nowePytanie = (w: Wielkosc): Pytanie => ({ wielkosc: w.id, tolerancja: tolerancja(w), punkty: 1 });

/** Dane, z których powstało obciążenie ze stropu, nie pasowałyby już do zmienionej wartości. */
const bezStropu = (p: Projekt): Projekt => ({
  ...p, obciazenia: p.obciazenia.map((o) => {
    if (o.rodzaj !== 'liniowe' || !o.zeStropu) return o;
    const { zeStropu: _, ...reszta } = o;

    return reszta;
  }),
});

export function noweZadanie(projekt: Projekt, ziarno: number): Zadanie {
  const wzor = bezStropu(projekt);
  const dostepne = wielkosciZadania({ element: 'belka', wzor });
  const wybrane = dostepne.some((w) => w.id.startsWith('A_s1')) ? PYTANIA : SAME_SILY;

  return {
    format: 'strzemie-zadanie', wersja: 1, tytul: projekt.nazwa, element: 'belka', wzor, parametry: {}, dane: {}, dopuszczalne: {},
    pytania: dostepne.filter((w) => (wybrane as readonly string[]).includes(w.id)).map(nowePytanie),
    // Pierwsze są najczęstsze. Reszta czeka na liście.
    typoweBledy: gotoweBledy(wzor, {}).slice(0, 4), zapis: { poprzeczna: 'V', cyfry: 4 }, ziarno,
  };
}

// ---------------------------------------------------------------- co się zmienia

export interface Zmienne {
  pola: Pole[];
  wybor: Wybor;
  /** Pola projektu, które dostają wzór napisany ręcznie w pliku. */
  wlasne: Zadanie['dane'];
}

export const zmienne = (z: Zadanie): Zmienne => ({ pola: pola(z.wzor), ...wyborZDanych(z.wzor, z.dane, z.parametry) });

function wolnySymbol(proponowany: string, zajete: Readonly<Record<string, unknown>>): string {
  if (!Object.hasOwn(zajete, proponowany)) return proponowany;

  for (let nr = 2; ; nr++) if (!Object.hasOwn(zajete, `${proponowany}${nr}`)) return `${proponowany}${nr}`;
}

/** Wzory na nowo, a parametry tylko te, których coś jeszcze używa. */
function zlozone(z: Zadanie, wybor: Wybor, parametry: Zadanie['parametry'], wlasne: Zadanie['dane']): Zadanie {
  const dane = { ...wlasne, ...daneZWyboru(z.wzor, wybor) };
  const zapisy = Object.values(dane).join(' ');
  const uzywane = Object.fromEntries(Object.entries(parametry).filter(([s]) => new RegExp(`(?<![A-Za-z0-9_])${s}(?![A-Za-z0-9_])`).test(zapisy)));

  return { ...z, dane, parametry: uzywane, typoweBledy: przepiszBledy(z, dane) };
}

/** Gotowy błąd opiera się na wzorach danych, więc zmienia się razem z nimi. Dopisany ręcznie zostaje. */
function przepiszBledy(z: Zadanie, dane: Zadanie['dane']): Zadanie['typoweBledy'] {
  const nowe = new Map(gotoweBledy(z.wzor, dane).map((b) => [b.nazwa, b]));

  return z.typoweBledy.map((b) => nowe.get(b.nazwa) ?? b);
}

export const mozeDojsc = (z: Zadanie): boolean => Object.keys(z.parametry).length < LIMITY.parametrow;

/** Kliknięta liczba zaczyna się zmieniać w proponowanym zakresie. */
export function zacznijZmieniac(z: Zadanie, pole: Pole): Zadanie {
  const { wybor, wlasne } = zmienne(z);
  const symbol = wolnySymbol(pole.symbol, z.parametry);
  const parametr: Parametr = { nazwa: pole.nazwa, ...(pole.jednostka && { jednostka: pole.jednostka }), ...pole.propozycja };

  return zlozone(z, { ...wybor, [pole.id]: symbol }, { ...z.parametry, [symbol]: parametr }, bezPol(wlasne, pole));
}

/** Ta liczba bierze wartość tej samej zmiennej co inna, na przykład dwa równe przęsła. */
export function takSamoJak(z: Zadanie, pole: Pole, symbol: string): Zadanie {
  const { wybor, wlasne } = zmienne(z);

  return zlozone(z, { ...wybor, [pole.id]: symbol }, z.parametry, bezPol(wlasne, pole));
}

export function zostawStala(z: Zadanie, pole: Pole): Zadanie {
  const { wybor, wlasne } = zmienne(z);
  const { [pole.id]: _, ...reszta } = wybor;

  return zlozone(z, reszta, z.parametry, bezPol(wlasne, pole));
}

const bezPol = (wlasne: Zadanie['dane'], pole: Pole): Zadanie['dane'] => Object.fromEntries(Object.entries(wlasne).filter(([s]) => !pole.sciezki.includes(s)));

export const zmienParametr = (symbol: string, zmiana: Partial<Parametr>) => (z: Zadanie): Zadanie => ({ ...z, parametry: { ...z.parametry, [symbol]: { ...z.parametry[symbol]!, ...zmiana } } });

/** Dlaczego takiego zakresu nie można użyć. null = można. */
export function bladZakresu({ od, do: dokad, co }: { od: number; do: number; co: number }): string | null {
  if (co <= 0) return 'Krok musi być większy od zera.';

  if (dokad < od) return 'Koniec zakresu leży przed początkiem.';

  if ((dokad - od) / co >= LIMITY.wartosci) return `To ponad ${LIMITY.wartosci} wartości. Zwiększ krok.`;

  return null;
}

// ---------------------------------------------------------------- nowa belka w tym samym zadaniu

/** Zakresy zostają przy tych liczbach, które nowa belka też ma. */
export function zmienWzor(z: Zadanie, projekt: Projekt): Zadanie {
  const wzor = bezStropu(projekt);
  const { wybor, wlasne } = zmienne(z);
  const [stare, nowe] = [pola(z.wzor), pola(wzor)];

  // Numer obciążenia na liście zmienia się po usunięciu innego, a nazwa pola i jego obciążenie nie.
  const tenSam = (id: string) => {
    const p = stare.find((q) => q.id === id)!;

    return nowe.find((q) => q.nazwa === p.nazwa && q.symbol[0] === p.symbol[0] && q.obciazenie === p.obciazenie) ?? nowe.find((q) => q.id === id && !q.obciazenie);
  };

  const przeniesiony: Wybor = Object.fromEntries(Object.entries(wybor).flatMap(([id, s]) => {
    const p = tenSam(id);

    return p ? [[p.id, s]] : [];
  }));

  const pasujace = Object.fromEntries(Object.entries(wlasne).filter(([s]) => !s.startsWith('obciazenia.') || z.wzor.obciazenia.length === wzor.obciazenia.length));
  const zlozony = zlozone({ ...z, wzor }, przeniesiony, z.parametry, pasujace);
  const znane = new Set(wielkosciZadania(zlozony).map((w) => w.id));
  const bledy = new Map(gotoweBledy(wzor, zlozony.dane).map((b) => [b.nazwa, b]));

  return {
    ...zlozony, pytania: z.pytania.filter((p) => znane.has(p.wielkosc)), dopuszczalne: Object.fromEntries(Object.entries(z.dopuszczalne).filter(([w]) => znane.has(w))),
    typoweBledy: zlozony.typoweBledy.filter((b) => bledy.has(b.nazwa) || Object.keys(b.zmiana).every((s) => s.startsWith('parametry.'))),
  };
}
