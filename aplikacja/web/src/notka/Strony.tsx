/** Kartki A4. Treść jest najpierw ułożona w ukryciu i zmierzona, potem każda kartka pokazuje swój fragment. */
import { Children, createContext, use, useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { krojeWczytane, sledzKroje } from '../druk/gotowosc.ts';
import { LUZ, razemZPodwierszem, rozlozNaStrony, type Fragment } from './strony.ts';
import { mierzTerazIPoZmianie } from '../ui/rozmiar.ts';
import css from './notka.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Sekcja {
  klucz: string;
  tytul: string | null;
  rozdzial?: string;
  odNowejStrony?: boolean;
  wCalosci?: boolean;
  /** Element, który swoją treść oddaje przez `Kawalki`. */
  tresc: ReactNode;
}

const Widoczne = createContext<Omit<Fragment, 'klucz'> | null>(null);

export interface ZakresWierszy {
  od: number;
  do: number | undefined;
}

const WSZYSTKIE_WIERSZE: ZakresWierszy = { od: 0, do: undefined };

const WidoczneWiersze = createContext(WSZYSTKIE_WIERSZE);

export const useWidoczneWiersze = (): ZakresWierszy => use(WidoczneWiersze);

function wierszeKawalka(zakres: Omit<Fragment, 'klucz'> | null, kawalek: number): ZakresWierszy {
  if (!zakres) return WSZYSTKIE_WIERSZE;

  return { od: kawalek === zakres.od ? (zakres.odWiersza ?? 0) : 0, do: kawalek === zakres.do - 1 ? zakres.doWiersza : undefined };
}

/** Każde dziecko to część, której nie wolno przełamać. Na kartce widać tylko te, które na nią przypadły. */
export function Kawalki({ children }: { children: ReactNode }) {
  const zakres = use(Widoczne);
  const wszystkie = Children.toArray(children);
  const pierwszy = zakres?.od ?? 0;

  return (zakres ? wszystkie.slice(zakres.od, zakres.do) : wszystkie).map((c, i) => (
    <div key={pierwszy + i} className={css.kawalek} data-kawalek=""><WidoczneWiersze value={wierszeKawalka(zakres, pierwszy + i)}>{c}</WidoczneWiersze></div>
  ));
}

const wysokosc = (e: Element | null): number => e?.getBoundingClientRect().height ?? 0;

function wierszeTabel(kawalki: readonly Element[]): Map<number, number[]> {
  return new Map(kawalki.flatMap((kawalek, i) => {
    const wiersze = razemZPodwierszem([...kawalek.querySelectorAll('table[data-dzielona] > tbody > tr')].map((w) => ({ wysokosc: wysokosc(w), podWierszem: w.hasAttribute('data-pod-wierszem') })));

    return wiersze.length > 0 ? [[i, wiersze] as const] : [];
  }));
}

function usePomiar(miara: RefObject<HTMLDivElement | null>, zmierz: (el: HTMLDivElement) => void): void {
  useLayoutEffect(() => {
    let zKrojami = false;

    // W druku ukrytego układu nie ma. Pomiar w tej chwili dałby same zera i zepsuł gotowy podział.
    const jezeliWidac = (): void => {
      const el = miara.current;

      if (!el || el.clientHeight === 0) return;
      zmierz(el);
      zKrojami = krojeWczytane();
    };

    const odRazuNaKartkach = (): void => flushSync(jezeliWidac);

    const przestan = mierzTerazIPoZmianie(wymagane(miara.current, 'miara kartki').children, jezeliWidac, odRazuNaKartkach);
    const koniec = sledzKroje(() => { if (!zKrojami && krojeWczytane()) odRazuNaKartkach(); });

    return () => {
      przestan();
      koniec();
    };
  }, [miara, zmierz]);
}

const takieSame = (a: readonly Fragment[][], b: readonly Fragment[][]): boolean => JSON.stringify(a) === JSON.stringify(b);

interface Podzial {
  readonly sekcje: readonly Sekcja[] | null;
  readonly strony: Fragment[][];
  readonly zKrojami: boolean;
}

export function usePodzial(sekcje: readonly Sekcja[]): { miara: RefObject<HTMLDivElement | null>; strony: Fragment[][]; gotowy: boolean } {
  const miara = useRef<HTMLDivElement>(null);
  const [podzial, ustaw] = useState<Podzial>({ sekcje: null, strony: [], zKrojami: false });

  const zmierz = useCallback((el: HTMLDivElement) => {
    const strony = rozlozNaStrony(sekcje.map((s, i) => {
      const sekcja = wymagane(el.children[i], 'element strony');
      const kawalki = [...sekcja.querySelectorAll(':scope > [data-kawalek]')];

      return {
        klucz: s.klucz,
        tytul: wysokosc(sekcja.querySelector(':scope > h2')),
        kawalki: kawalki.map(wysokosc),
        wierszeTabel: wierszeTabel(kawalki),
        odNowejStrony: s.odNowejStrony ?? false,
        wCalosci: s.wCalosci ?? false,
      };
    }), wysokosc(el));

    const zKrojami = krojeWczytane();

    ustaw((stary) => {
      const teSame = takieSame(stary.strony, strony);

      return teSame && stary.sekcje === sekcje && stary.zKrojami === zKrojami ? stary : { sekcje, strony: teSame ? stary.strony : strony, zKrojami };
    });
  }, [sekcje]);

  usePomiar(miara, zmierz);

  return { miara, strony: podzial.strony, gotowy: podzial.zKrojami && podzial.sekcje === sekcje };
}

interface Wariant {
  readonly warianty: readonly ReactNode[] | null;
  readonly nr: number;
}

/** Pierwszy wariant, który mieści się na jednej kartce, a gdy żaden się nie mieści, ostatni. Mierzy je ułożone obok siebie w ukryciu. */
export function usePierwszyPasujacy(warianty: readonly ReactNode[]): { miara: RefObject<HTMLDivElement | null>; wybrany: number; gotowy: boolean } {
  const miara = useRef<HTMLDivElement>(null);
  const [wariant, ustaw] = useState<Wariant>({ warianty: null, nr: 0 });

  const zmierz = useCallback((el: HTMLDivElement) => {
    const pasuje = [...el.children].findIndex((e) => e.getBoundingClientRect().height <= el.clientHeight + LUZ);
    const nr = pasuje < 0 ? warianty.length - 1 : pasuje;
    ustaw((stary) => (stary.warianty === warianty && stary.nr === nr ? stary : { warianty, nr }));
  }, [warianty]);

  usePomiar(miara, zmierz);

  return { miara, wybrany: wariant.nr, gotowy: wariant.warianty === warianty };
}

export function MiaraWariantow({ ref, children }: { ref: RefObject<HTMLDivElement | null>; children: readonly ReactNode[] }) {
  return <div ref={ref} className={css.miara} data-rysunek="" aria-hidden inert>{children.map((c, i) => <section key={i}>{c}</section>)}</div>;
}

export function Miara({ ref, sekcje }: { ref: RefObject<HTMLDivElement | null>; sekcje: readonly Sekcja[] }) {
  return (
    <div ref={ref} className={css.miara} data-rysunek="" aria-hidden inert>
      {sekcje.map((s) => (
        <section key={s.klucz}>
          {s.tytul === null ? null : <h2 className={css.tytulSekcji}>{s.tytul}</h2>}
          {s.tresc}
        </section>
      ))}
    </div>
  );
}

export function Strony({ sekcje, strony, projekt, data, norma }: { sekcje: readonly Sekcja[]; strony: readonly Fragment[][]; projekt: string; data: string; norma: string }) {
  const wgKlucza = new Map(sekcje.map((s) => [s.klucz, s]));
  const rozdzial = ([pierwszy]: readonly Fragment[]) => (pierwszy ? wgKlucza.get(pierwszy.klucz)?.rozdzial : undefined);

  return strony.map((fragmenty, nr) => (
    // Kartki nie mają własnej tożsamości poza kolejnością.
    <article key={nr} className={css.strona} aria-label={`Strona ${nr + 1} z ${strony.length}`}>
      <header className={css.naglowekStrony}><span>{projekt}</span>{rozdzial(fragmenty) ? <span>{rozdzial(fragmenty)}</span> : null}<time>{data}</time></header>
      <div>
        {fragmenty.map(({ klucz, ...zakres }) => {
          const s = wgKlucza.get(klucz);

          return s ? (
            <section key={klucz}>
              {s.tytul === null ? null : <h2 className={css.tytulSekcji}>{s.tytul}{zakres.od > 0 || zakres.odWiersza ? <span>, ciąg dalszy</span> : null}</h2>}
              <Widoczne value={zakres}>{s.tresc}</Widoczne>
            </section>
          ) : null;
        })}
      </div>
      <footer className={css.stopkaStrony}><span>{norma}</span><span>Strona {nr + 1} z {strony.length}</span></footer>
    </article>
  ));
}
