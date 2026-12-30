/** Notka obliczeniowa: podgląd kartek A4 i druk. Dalsze strony i pliki z danymi są pod jednym przyciskiem. */
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { ChevronDown, FileJson, FileSpreadsheet, Printer, X } from 'lucide-react';
import type { Projekt, Sprawdzenie, WynikAnalizy } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik, zapiszDoPliku } from '../api/zapis.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { NAZWA_SKUTKU } from '../wykresy/serie.ts';
import { csvBelki, type Odmiana } from './csv.ts';
import { Podsumowanie } from './Podsumowanie.tsx';
import { Sily } from './Sily.tsx';
import { Miara, Strony, usePodzial, type Sekcja } from './Strony.tsx';
import { miarodajne, skrotWarunkow } from './tresc.ts';
import { WszystkieWarunki } from './Warunki.tsx';
import { Zalacznik } from './Zalacznik.tsx';
import { NieSprawdzane, Norma, Obciazenia, Wspolczynniki } from './Zalozenia.tsx';
import { Znaki } from './Znaki.tsx';
import css from './notka.module.css';

/** Szerokość treści i całej kartki w pikselach CSS: 174 mm i 210 mm przy 96 pikselach na cal. */
const SZER_TRESCI = 657;
const SZER_KARTKI = 794;

const formatDaty = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

/** Ile notki pokazać i wydrukować. Domyślnie sama pierwsza strona. */
type Zakres = 'podsumowanie' | 'calosc' | 'obliczenia';

export default function Notka({ onZamknij }: { onZamknij: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onZamknij(); }}>
      <Dialog.Portal>
        <Dialog.Popup className={css.notka}><Zawartosc /></Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Osobny komponent, bo okno wstawia treść do strony później niż siebie, a kartki trzeba zmierzyć. */
function Zawartosc() {
  const projekt = useProjekt((s) => s.projekt);
  const wynik = useAnaliza();
  // Jedyna rzecz w notce, która nie wynika z projektu: dzień, w którym ją otwarto.
  const [data] = useState(() => formatDaty.format(new Date()));
  const [zakres, ustawZakres] = useState<Zakres>('podsumowanie');
  const [wybrane, ustawWybrane] = useState<readonly string[]>(() => (wynik.ok ? miarodajne(wynik.analiza.sprawdzenia) : []));
  const sekcje = useMemo(() => zlozSekcje(projekt, wynik, zakres, wybrane), [projekt, wynik, zakres, wybrane]);
  const { miara, strony } = usePodzial(sekcje);
  const [stol, skala] = useSkala();
  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>Notka</Dialog.Title>
        <Popover.Root>
          <Popover.Trigger render={<Przycisk wariant="cichy">Więcej stron i dane<ChevronDown size={14} aria-hidden /></Przycisk>} />
          <Popover.Portal>
            <Popover.Positioner className={css.warstwa} align="end" sideOffset={6} collisionPadding={8}>
              <Popover.Popup className={css.wiecej} aria-label="Więcej stron i dane">
                <WyborZakresu zakres={zakres} onZmiana={ustawZakres} />
                {wynik.ok && zakres === 'obliczenia' ? <WyborObliczen sprawdzenia={wynik.analiza.sprawdzenia} wybrane={wybrane} onZmiana={ustawWybrane} /> : null}
                <Pliki projekt={projekt} wynik={wynik} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Przycisk wariant="glowny" onClick={() => window.print()}><Printer size={15} aria-hidden />Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk wariant="cichy" aria-label="Zamknij notkę"><X size={18} aria-hidden /></Przycisk>} />
      </header>
      <div ref={stol} className={css.stol} tabIndex={0} role="region" aria-label="Podgląd notki">
        <div className={css.kartki} style={{ zoom: skala }}>
          <Strony sekcje={sekcje} strony={strony} projekt={projekt.nazwa} data={data} />
        </div>
      </div>
      <Miara ref={miara} sekcje={sekcje} />
    </>
  );
}

function zlozSekcje(projekt: Projekt, wynik: WynikAnalizy, zakres: Zakres, zalaczniki: readonly string[]): Sekcja[] {
  const podsumowanie: Sekcja = { klucz: 'podsumowanie', tytul: null, tresc: <Podsumowanie projekt={projekt} wynik={wynik} szerokosc={SZER_TRESCI} /> };
  if (zakres === 'podsumowanie') return [podsumowanie];
  const zalozenia: Sekcja[] = [
    { klucz: 'obciazenia', tytul: 'Obciążenia i kombinacje', odNowejStrony: true, tresc: <Obciazenia projekt={projekt} /> },
    { klucz: 'wspolczynniki', tytul: 'Założenia i współczynniki', tresc: <Wspolczynniki projekt={projekt} /> },
  ];
  const koniec: Sekcja[] = [
    { klucz: 'nieSprawdzane', tytul: 'Czego program nie sprawdza', tresc: <NieSprawdzane /> },
    { klucz: 'znaki', tytul: 'Umowa znaków', tresc: <Znaki /> },
    { klucz: 'norma', tytul: 'Norma i sposób obliczeń', tresc: <Norma /> },
  ];
  if (!wynik.ok) return [podsumowanie, ...zalozenia, ...koniec];
  const { analiza } = wynik;
  const wybrane = zakres === 'obliczenia' ? analiza.sprawdzenia.filter((s) => zalaczniki.includes(s.id)) : [];
  return [
    podsumowanie,
    { klucz: 'sily', tytul: 'Siły i ugięcie', odNowejStrony: true, tresc: <Sily projekt={projekt} analiza={analiza} szerokosc={SZER_TRESCI} /> },
    ...zalozenia,
    ...(skrotWarunkow(analiza.sprawdzenia).niepelny
      ? [{ klucz: 'warunki', tytul: 'Wszystkie warunki', tresc: <WszystkieWarunki sprawdzenia={analiza.sprawdzenia} /> }] : []),
    ...koniec,
    ...wybrane.map((s, i): Sekcja => ({
      klucz: `zalacznik:${s.id}`, tytul: `Załącznik ${i + 1}. ${s.nazwa}`, odNowejStrony: i === 0, tresc: <Zalacznik s={s} />,
    })),
  ];
}

/** Kartka mieści się w oknie na szerokość, ale nigdy nie jest większa niż na papierze. */
function useSkala(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [skala, ustaw] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => {
      const styl = getComputedStyle(el);
      ustaw(Math.min((el.clientWidth - parseFloat(styl.paddingLeft) - parseFloat(styl.paddingRight)) / SZER_KARTKI, 1));
    };
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return [ref, skala];
}

const ZAKRESY: readonly { wartosc: Zakres; nazwa: string }[] = [
  { wartosc: 'podsumowanie', nazwa: 'Podsumowanie' },
  { wartosc: 'calosc', nazwa: 'Wykresy i założenia' },
  { wartosc: 'obliczenia', nazwa: 'Pełny tok obliczeń' },
];

/** Każdy kolejny zakres zawiera poprzedni. */
function WyborZakresu({ zakres, onZmiana }: { zakres: Zakres; onZmiana: (z: Zakres) => void }) {
  return (
    <fieldset className={css.zakres}>
      <legend className="tylko-czytnik">Co ma być w notce</legend>
      {ZAKRESY.map((z) => (
        <label key={z.wartosc}><input type="radio" name="zakres" checked={z.wartosc === zakres} onChange={() => onZmiana(z.wartosc)} />{z.nazwa}</label>
      ))}
    </fieldset>
  );
}

type Zestaw = 'miarodajne' | 'wszystkie' | 'wlasny';

function WyborObliczen({ sprawdzenia, wybrane, onZmiana }: { sprawdzenia: readonly Sprawdzenie[]; wybrane: readonly string[]; onZmiana: (id: readonly string[]) => void }) {
  const dostepne = sprawdzenia.filter((s) => s.status !== 'nieDotyczy');
  const zestawy = { miarodajne: miarodajne(sprawdzenia), wszystkie: dostepne.map((s) => s.id) };
  const taki = (z: readonly string[]) => z.length === wybrane.length && z.every((id) => wybrane.includes(id));
  const zestaw: Zestaw = taki(zestawy.miarodajne) ? 'miarodajne' : taki(zestawy.wszystkie) ? 'wszystkie' : 'wlasny';
  return (
    <div className={css.obliczenia}>
      <Segmenty
        nazwa="Które obliczenia dołączyć" wartosc={zestaw}
        opcje={[{ wartosc: 'miarodajne', etykieta: 'Miarodajne' }, { wartosc: 'wszystkie', etykieta: 'Wszystkie' }, { wartosc: 'wlasny', etykieta: 'Wybrane' }]}
        onZmiana={(z) => onZmiana(z === 'wlasny' ? [] : zestawy[z])}
      />
      {zestaw === 'wlasny' ? (
        <ul>
          {dostepne.map((s) => (
            <li key={s.id}>
              <label>
                <input
                  type="checkbox" checked={wybrane.includes(s.id)}
                  onChange={(e) => onZmiana(e.target.checked ? [...wybrane, s.id] : wybrane.filter((id) => id !== s.id))}
                />
                {s.nazwa}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Tabela ma siły i naprężenia dla tych obciążeń, które użytkownik ogląda na ekranie. Nagłówki kolumn i nazwa pliku mówią, których. */
function Pliki({ projekt, wynik }: { projekt: Projekt; wynik: WynikAnalizy }) {
  const stan = useWidok((s) => s.stan);
  const zapiszCsv = (odmiana: Odmiana) => {
    if (wynik.ok) pobierzPlik(csvBelki(projekt, wynik.analiza, stan, odmiana), 'text/csv;charset=utf-8', nazwaPliku(`${projekt.nazwa}, ${NAZWA_SKUTKU[stan]}${odmiana === 'kropka' ? ', kropka' : ''}`, 'csv'));
  };
  return (
    <div className={css.pliki}>
      {wynik.ok ? (
        <>
          <Przycisk wariant="cichy" onClick={() => zapiszCsv('excel')}><FileSpreadsheet size={15} aria-hidden />Tabela do polskiego Excela</Przycisk>
          <Przycisk wariant="cichy" onClick={() => zapiszCsv('kropka')}><FileSpreadsheet size={15} aria-hidden />Tabela CSV z kropką</Przycisk>
        </>
      ) : null}
      <Przycisk wariant="cichy" onClick={zapiszDoPliku}><FileJson size={15} aria-hidden />Projekt JSON</Przycisk>
    </div>
  );
}
