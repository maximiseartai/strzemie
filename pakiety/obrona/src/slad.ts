import { analizuj, krokiStopy, Liczba, NORMY, sladObliczen, wymiarujZginanie, type Krok, type Sprawdzenie } from '@strzemie/silnik';
import { miejscaDlaCyfr, zapis, zapisKrotko } from '@strzemie/silnik/zapis';
import { klimatRamy } from '@strzemie/klimat';
import { krokiSlupaUkladu, policzSlupUkladu, policzStopeUkladu, type Uklad } from '@strzemie/uklady';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { DZIAL_WYMIAROWANIA, miejscaZbrojeniaRygla, type MiejsceZSilami } from '@strzemie/edycja/wymiarowanie-rygla';
import { zSlupem } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { nazwaPreta, pret } from '@strzemie/edycja/uklad';

export type RodzajElementu = 'rygiel' | 'slup' | 'stopa' | 'snieg';

export interface Miejsce {
  readonly element: RodzajElementu;
  readonly idElementu: string;
  readonly nazwaElementu: string;
  readonly dzial: string;
  readonly tytul: string;
  readonly symbol: string;
  readonly wObliczeniach: string | null;
}

interface Dzial {
  readonly id: string;
  readonly wObliczeniach: string | null;
  readonly tytul: string;
  readonly kroki: () => readonly Krok[];
  readonly warunek: Sprawdzenie | null;
}

const BEZ_KROKOW = (): readonly Krok[] => [];

function dopieroGdyTrzeba(policz: () => readonly Krok[]): () => readonly Krok[] {
  let gotowe: readonly Krok[] | null = null;

  return () => (gotowe ??= policz());
}

const BEZ_ZMIAN = 0.005;

const NA_PROCENTY = 100;

export const CYFR = 3;

export const NAJWIECEJ_MIEJSC = 4;

export const liczbaSlownie = (v: number, jednostka: string): string => `${zapisKrotko(v, miejscaDlaCyfr(v, CYFR, NAJWIECEJ_MIEJSC))}${jednostka === '' ? '' : `\u202f${jednostka}`}`;

const NAZWA_NORMY = /^(?:EC\d|(?:PN-)?EN [\d-]+)[, ]+/;

const SKAD_BEZ_NORMY = { mechanika: 'z mechaniki', wlasne: 'przyjęcie programu', literatura: 'z literatury', nieznane: 'źródło nieznane' } as const;

export class LiczbaZMiejscem<K extends Krok | null = Krok | null> {
  readonly #liczba: Liczba;
  readonly #opisana: Krok | Sprawdzenie;
  readonly #krok: K;
  readonly #miejsce: Miejsce;

  private constructor(liczba: Liczba, opisana: Krok | Sprawdzenie, krok: K, miejsce: Miejsce) {
    this.#liczba = liczba;
    this.#opisana = opisana;
    this.#krok = krok;
    this.#miejsce = miejsce;
  }

  static zeSladu(slad: Slad, dzial: string, symbol: string): LiczbaZMiejscem<Krok> | null {
    const d = slad.dzial(dzial);
    const krok = d?.kroki().find((k) => k.symbol === symbol);

    return d && krok ? new LiczbaZMiejscem(Liczba.zKroku(krok), krok, krok, slad.miejsce(d, symbol)) : null;
  }

  static zRozdzialu(slad: Slad, rozdzial: string, symbol: string, ktory: 'pierwszy' | 'ostatni' = 'pierwszy'): LiczbaZMiejscem<Krok> | null {
    const pasujace = slad.dzialyRozdzialu(rozdzial).filter((d) => d.kroki().some((k) => k.symbol === symbol));
    const d = ktory === 'pierwszy' ? pasujace[0] : pasujace.at(-1);

    return d ? LiczbaZMiejscem.zeSladu(slad, d.id, symbol) : null;
  }

  static zWarunku(slad: Slad, dzial: string, co: 'wartosc' | 'granica' | 'x'): LiczbaZMiejscem<null> | null {
    const d = slad.dzial(dzial);
    const w = d?.warunek;
    const ile = w?.[co];

    if (!d || !w || ile === null || ile === undefined) return null;

    return new LiczbaZMiejscem(Liczba.bezZrodla(w.nazwa, ile, co === 'x' ? 'm' : w.jednostka), w, null, slad.miejsce(d, ''));
  }

  get liczba(): Liczba { return this.#liczba; }

  get wartosc(): number { return this.#liczba.wartosc; }

  get jednostka(): string { return this.#liczba.jednostka; }

  get tekst(): string { return liczbaSlownie(this.wartosc, this.jednostka); }

  zMiejscami(miejsca: number): string { return `${zapis(this.wartosc, miejsca)}${this.jednostka === '' ? '' : `\u202f${this.jednostka}`}`; }

  wzgledem(inna: LiczbaZMiejscem): string {
    const zmiana = Math.abs(this.wartosc) / Math.abs(inna.wartosc) - 1;

    return Math.abs(zmiana) < BEZ_ZMIAN ? 'bez zmian' : `${zmiana > 0 ? '+' : '−'}${zapis(Math.abs(zmiana) * NA_PROCENTY, 0)}%`;
  }

  get nazwa(): string { return this.#opisana.nazwa ?? this.#miejsce.tytul; }

  get opis(): string { return this.#opisana.opis; }

  get krok(): K { return this.#krok; }

  get miejsce(): Miejsce { return this.#miejsce; }

  get zrodlo(): string {
    const o = this.#opisana;

    return o.norma === null ? SKAD_BEZ_NORMY[o.skad] : `${NORMY[o.norma].znak}, ${o.punkt.replace(NAZWA_NORMY, '')}`;
  }
}

export type LiczbaZWzorem = LiczbaZMiejscem<Krok>;

const pamiec = new WeakMap<Uklad, Map<string, Slad | null>>();

function zPamieci(u: Uklad, klucz: string, policz: () => Slad | null): Slad | null {
  const wedlug = pamiec.get(u) ?? new Map<string, Slad | null>();
  const jest = wedlug.get(klucz);
  pamiec.set(u, wedlug);

  if (jest !== undefined) return jest;
  const nowy = policz();
  wedlug.set(klucz, nowy);

  return nowy;
}

export class Slad {
  readonly element: RodzajElementu;
  readonly id: string;
  readonly nazwa: string;
  readonly #dzialy: ReadonlyMap<string, Dzial>;

  private constructor(element: RodzajElementu, id: string, nazwa: string, dzialy: readonly Dzial[]) {
    this.element = element;
    this.id = id;
    this.nazwa = nazwa;
    this.#dzialy = new Map(dzialy.map((d) => [d.id, d]));
  }

  miejsce({ id, tytul, wObliczeniach }: Dzial, symbol: string): Miejsce {
    return { element: this.element, idElementu: this.id, nazwaElementu: this.nazwa, dzial: id, tytul, symbol, wObliczeniach };
  }

  dzial(id: string): Dzial | null { return this.#dzialy.get(id) ?? null; }

  dzialyRozdzialu(id: string): readonly Dzial[] { return [...this.#dzialy.values()].filter((d) => d.id.startsWith(`${id}/`)); }

  static rygla(u: Uklad, id: string): Slad | null {
    return zPamieci(u, `rygiel ${id}`, () => {
      const r = rygielRamy(u, id);
      const sily = r.sily(r.poczatek);

      if (!sily) return null;
      const wynik = r.popraw(analizuj(r.poczatek, undefined, sily));

      if (!wynik.ok) return null;

      return new Slad('rygiel', id, r.nazwa, [
        ...wynik.analiza.sprawdzenia.map((s): Dzial => ({ id: s.id, wObliczeniach: s.id, tytul: s.nazwa, kroki: dopieroGdyTrzeba(() => sladObliczen(wynik, s.id)), warunek: s })), ...potrzebneZbrojenie(u, id, wynik),
      ]);
    });
  }

  static slupa(u0: Uklad, id: string): Slad | null {
    return zPamieci(u0, `slup ${id}`, () => {
      const { u, e } = zSlupem(u0, id);
      const s = policzSlupUkladu(u, e.id);

      if (!s.ok) return null;

      return new Slad('slup', id, nazwaPreta(u, pret(u, id)), [
        ...krokiSlupaUkladu(s).flatMap((r) => r.czesci.map((c, i): Dzial => ({ id: `${r.id}/${i}`, wObliczeniach: r.id, tytul: `${r.tytul}, ${zMalej(c.nazwa)}`, kroki: () => c.kroki, warunek: null }))),
        ...s.wynik.sprawdzenia.map((q): Dzial => ({ id: q.id, wObliczeniach: q.id, tytul: q.nazwa, kroki: BEZ_KROKOW, warunek: q })),
      ]);
    });
  }

  static stopy(u0: Uklad, wezel: string): Slad | null {
    return zPamieci(u0, `stopa ${wezel}`, () => {
      const u = zeStopaRamy(u0, wezel);
      const e = u.elementy?.find((q) => q.rodzaj === 'stopa' && q.wezel === wezel);
      const s = e && policzStopeUkladu(u, e.id);

      if (!s?.ok) return null;

      return new Slad('stopa', wezel, `Stopa ${wezel}`, [
        ...krokiStopy(s.dane, s.wynik).flatMap((r) => r.czesci.map((c, i): Dzial => ({ id: `${r.id}/${i}`, wObliczeniach: r.id, tytul: `${r.tytul}, ${zMalej(c.nazwa)}`, kroki: () => c.kroki, warunek: null }))),
        ...s.wynik.sprawdzenia.map((q): Dzial => ({ id: q.id, wObliczeniach: q.id, tytul: q.nazwa, kroki: BEZ_KROKOW, warunek: q })),
      ]);
    });
  }

  static sniegu(u: Uklad): Slad | null {
    return zPamieci(u, 'snieg', () => {
      const k = u.klimat && klimatRamy(u, u.klimat);

      if (!k?.ok || !k.snieg.ok) return null;

      return new Slad('snieg', '', 'Śnieg', k.snieg.rozdzialy.map((r, i): Dzial => ({ id: `snieg/${i}`, wObliczeniach: 'klimat', tytul: r.tytul, kroki: () => r.kroki, warunek: null })));
    });
  }
}

const zMalej = (tekst: string): string => `${tekst.charAt(0).toLowerCase()}${tekst.slice(1)}`;

type Policzona = Extract<ReturnType<typeof analizuj>, { ok: true }>;

export const NAD_KONCEM = { od: 'zbrojenie/od', do: 'zbrojenie/do' } as const;

function potrzebneZbrojenie(u: Uklad, id: string, { model, analiza }: Policzona): Dzial[] {
  const [lewa, , prawa] = miejscaZbrojeniaRygla(u, id) ?? [];

  const nad = (dzial: string, m: MiejsceZSilami | undefined): Dzial[] => {
    const wynik = m && wymiarujZginanie(model, analiza, m.strona, m, m.sily);

    return wynik ? [{ id: dzial, wObliczeniach: DZIAL_WYMIAROWANIA, tytul: `Potrzebne pręty górne, ${zMalej(m.nazwa)}`, kroki: () => wynik.kroki, warunek: null }] : [];
  };

  return [...nad(NAD_KONCEM.od, lewa), ...nad(NAD_KONCEM.do, prawa)];
}
