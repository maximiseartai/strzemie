/** Podgląd i druk: kartka z danymi dla każdego numeru, a osobno klucz. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { wielkosciZadania, type Wariant, type Zadanie } from '@strzemie/zadania';
import { useKrojeWczytane } from '../druk/gotowosc.ts';
import { A4_PION, A4_POZIOM, PodgladDruku, PrzyciskDruku } from '../druk/Podglad.tsx';
import { odmiana } from '../dane/opisy.ts';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { TabelaKlucza } from './Klucz.tsx';
import { symbolWielkosci } from './opis.ts';
import { BelkaZDanymi } from './Rozwiazywanie.tsx';
import css from './kartki.module.css';
import { zapisKrotko } from '@strzemie/silnik/zapis';

interface Props {
  zadanie: Zadanie;
  warianty: readonly Wariant[];
  /** Student drukuje samą swoją kartkę, bez klucza. */
  dlaStudenta?: boolean;
  onZamknij: () => void;
}

/** Szerokość treści i kartki, px przy 96 na cal. */
const TRESC = 657;
const KARTKA = { kartki: 794, klucz: 1123 } as const;
type Co = keyof typeof KARTKA;

export function Kartki(props: Props) {
  const okno = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) props.onZamknij(); }}>
      <Dialog.Portal><Dialog.Popup ref={okno} initialFocus={okno} className={css.okno}><Zawartosc {...props} /></Dialog.Popup></Dialog.Portal>
    </Dialog.Root>
  );
}

function Zawartosc({ zadanie, warianty, dlaStudenta = false }: Props) {
  const [co, ustawCo] = useState<Co>('kartki');
  const stol = useRef<HTMLDivElement>(null);
  const [miejsce, ustawMiejsce] = useState(1200);
  useLayoutEffect(() => {
    const el = stol.current!;
    const obserwator = new ResizeObserver(() => {
      const styl = getComputedStyle(el);
      ustawMiejsce(el.clientWidth - parseFloat(styl.paddingLeft) - parseFloat(styl.paddingRight));
    });
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>{dlaStudenta ? `Numer ${warianty[0]!.numer}` : `${warianty.length} ${odmiana(warianty.length, 'kartka', 'kartki', 'kartek')} i klucz`}</Dialog.Title>
        {dlaStudenta ? null : <div className={css.wybor}><Segmenty nazwa="Co drukować" wartosc={co} opcje={[{ wartosc: 'kartki', etykieta: 'Kartki' }, { wartosc: 'klucz', etykieta: 'Klucz' }]} onZmiana={ustawCo} /></div>}
        <PrzyciskDruku>Drukuj {co}</PrzyciskDruku>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <PodgladDruku ref={stol} nazwa="Podgląd kartek" kartka={co === 'klucz' ? A4_POZIOM : A4_PION} skala={Math.min(miejsce / KARTKA[co], 1)} gotowy={useKrojeWczytane()} klasaStolu={css.stol} klasaKartek={css.kartki}>
          {co === 'kartki' ? warianty.map((w) => <Kartka key={w.numer} zadanie={zadanie} w={w} />) : <StronyKlucza zadanie={zadanie} warianty={warianty} />}
      </PodgladDruku>
    </>
  );
}

function Kartka({ zadanie, w }: { zadanie: Zadanie; w: Wariant }) {
  const wielkosci = useMemo(() => new Map(wielkosciZadania(zadanie).map((q) => [q.id, q])), [zadanie]);
  return (
    <article className={css.kartka} aria-label={`Kartka numer ${w.numer}`}>
      <header><h1>{zadanie.tytul}</h1><b>Numer {w.numer}</b></header>
      <p className={css.podpis}>Imię i nazwisko</p>
      <BelkaZDanymi zadanie={zadanie} w={w} szerokosc={TRESC} />
      <table className={css.pytania} data-dwie={zadanie.pytania.length > 12 || undefined}>
        <tbody>
          {zadanie.pytania.map(({ wielkosc, punkty }) => {
            const q = wielkosci.get(wielkosc)!;
            return <tr key={wielkosc}><th scope="row"><Symbol>{symbolWielkosci(q, zadanie)}</Symbol></th><td>{q.nazwa}</td><td className={css.miejsce} /><td>{q.jednostka}</td><td>{punkty > 0 ? `${zapisKrotko(punkty, 3)} pkt` : ''}</td></tr>;
          })}
        </tbody>
      </table>
      <footer>Swoje liczby sprawdzisz w programie Strzemię. Ocenę rozstrzyga rozmowa.</footer>
    </article>
  );
}

/** Tyle osób ma zwykle grupa i tyle wierszy mieści leżąca kartka. */
const WIERSZY = 30;
const KOLUMN = 17;

/** Klucz na leżącej kartce. Gdy wyników jest więcej, niż się mieści, dalsze idą na następne strony, zawsze razem z danymi. */
function StronyKlucza({ zadanie, warianty }: { zadanie: Zadanie; warianty: readonly Wariant[] }) {
  const naraz = Math.max(KOLUMN - 1 - Object.keys(zadanie.parametry).length, 4);
  const czesci = <T,>(lista: readonly T[], ile: number) => Array.from({ length: Math.ceil(lista.length / ile) }, (_, i) => lista.slice(i * ile, (i + 1) * ile));
  const strony = czesci(zadanie.pytania.map((p) => p.wielkosc), naraz).flatMap((wielkosci) => czesci(warianty, WIERSZY).map((wiersze) => ({ wielkosci, wiersze })));
  return strony.map(({ wielkosci, wiersze }, i) => (
    <article key={i} className={css.kartka} data-lezaca="" aria-label={`Klucz, strona ${i + 1} z ${strony.length}`}>
      <header><h1>{zadanie.tytul}, klucz</h1><b>Numery {wiersze[0]!.numer} do {wiersze.at(-1)!.numer}</b></header>
      <TabelaKlucza zadanie={zadanie} warianty={wiersze} wielkosci={wielkosci} />
      <footer>Strona {i + 1} z {strony.length}</footer>
    </article>
  ));
}
