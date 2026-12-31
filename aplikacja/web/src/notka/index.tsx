/** Notka obliczeniowa: podgląd kartek A4 i druk. Dalsze strony są pod jednym przyciskiem. */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Files, Printer, X } from 'lucide-react';
import type { Projekt, Sprawdzenie, WynikAnalizy } from '@strzemie/silnik';
import { zdanieAgenta } from '@strzemie/edycja/slad';
import { dokument } from '../stan/dokument.ts';
import { widoczny } from '../powloka/werdykt.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { maBok, maSilePodluzna } from '@strzemie/edycja/kierunki';
import { useProjekt } from '../stan/projekt.ts';
import { NAKLADKA, Przycisk, Segmenty } from '../ui/index.tsx';
import { Podsumowanie, ZWIEZLOSC } from './Podsumowanie.tsx';
import { Pozar } from './Pozar.tsx';
import { Rdzen } from './Rdzen.tsx';
import { Sily } from './Sily.tsx';
import { Miara, MiaraWariantow, Strony, usePierwszyPasujacy, usePodzial, type Sekcja } from './Strony.tsx';
import { miarodajne, skrotWarunkow } from './tresc.ts';
import { WszystkieWarunki } from './Warunki.tsx';
import { Zalacznik } from './Zalacznik.tsx';
import { DanePrzyjete, Norma, Obciazenia, UwagiProgramu, Wspolczynniki, Zakres as ZakresObliczen } from './Zalozenia.tsx';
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
  const warianty = useMemo(() => ZWIEZLOSC.map((z, i) => <Podsumowanie key={i} projekt={projekt} wynik={wynik} szerokosc={SZER_TRESCI} zwiezlosc={z} />), [projekt, wynik]);
  const { miara: miaraWariantow, wybrany } = usePierwszyPasujacy(warianty);
  const sekcje = useMemo(() => zlozSekcje(projekt, wynik, zakres, wybrane, warianty[wybrany]), [projekt, wynik, zakres, wybrane, warianty, wybrany]);
  const { miara, strony } = usePodzial(sekcje);
  const [stol, skala] = useSkala();
  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>Notka</Dialog.Title>
        <Popover.Root>
          <Popover.Trigger render={<Przycisk znak={Files} rozwija>Więcej stron</Przycisk>} />
          <Popover.Portal>
            <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.nakladka}`} align="end" sideOffset={6} collisionPadding={8}>
              <Popover.Popup className={`${NAKLADKA.menu} ${css.wiecej}`} aria-label="Więcej stron">
                <WyborZakresu zakres={zakres} onZmiana={ustawZakres} />
                {wynik.ok && zakres === 'obliczenia' ? <WyborObliczen sprawdzenia={wynik.analiza.sprawdzenia} wybrane={wybrane} onZmiana={ustawWybrane} /> : null}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij notkę" />} />
      </header>
      <div ref={stol} className={css.stol} tabIndex={0} role="region" aria-label="Podgląd notki">
        <div className={css.kartki} data-rysunek="" style={{ zoom: skala }}>
          <Strony sekcje={sekcje} strony={strony} projekt={projekt.nazwa} data={data} />
        </div>
      </div>
      <Miara ref={miara} sekcje={sekcje} />
      <MiaraWariantow ref={miaraWariantow}>{warianty}</MiaraWariantow>
    </>
  );
}

function zlozSekcje(projekt: Projekt, wynik: WynikAnalizy, zakres: Zakres, zalaczniki: readonly string[], pierwszaStrona: ReactNode): Sekcja[] {
  const zdanie = zdanieAgenta(dokument().tresc.agent);
  const podsumowanie: Sekcja[] = [{ klucz: 'podsumowanie', tytul: null, tresc: pierwszaStrona }, ...(zdanie ? [{ klucz: 'agent', tytul: 'Użycie sztucznej inteligencji', tresc: <p>{zdanie}</p> }] : [])];
  if (zakres === 'podsumowanie') return podsumowanie;
  const zalozenia: Sekcja[] = [
    { klucz: 'obciazenia', tytul: 'Obciążenia i kombinacje', odNowejStrony: true, tresc: <Obciazenia projekt={projekt} /> },
    { klucz: 'wspolczynniki', tytul: 'Założenia i współczynniki', tresc: <Wspolczynniki projekt={projekt} /> },
    { klucz: 'przyjete', tytul: 'Dane podane i przyjęte przez program', tresc: <DanePrzyjete projekt={projekt} /> },
  ];
  const koniec: Sekcja[] = [
    { klucz: 'zakres', tytul: 'Zakres obliczeń', tresc: <ZakresObliczen projekt={projekt} sprawdzenia={wynik.ok ? wynik.analiza.sprawdzenia : []} /> },
    { klucz: 'znaki', tytul: 'Umowa znaków', tresc: <Znaki wBok={wynik.ok && maBok(wynik.analiza)} podluzna={wynik.ok && maSilePodluzna(wynik.analiza)} /> },
    { klucz: 'norma', tytul: 'Norma i sposób obliczeń', tresc: <Norma /> },
  ];
  if (!wynik.ok) return [...podsumowanie, ...zalozenia, ...koniec];
  const { analiza } = wynik;
  const wybrane = zakres === 'obliczenia' ? analiza.sprawdzenia.filter((s) => zalaczniki.includes(s.id)) : [];
  return [
    ...podsumowanie,
    { klucz: 'sily', tytul: 'Siły i ugięcie', odNowejStrony: true, tresc: <Sily projekt={projekt} analiza={analiza} szerokosc={SZER_TRESCI} /> },
    { klucz: 'rdzen', tytul: 'Przekrój i rdzeń', tresc: <Rdzen przekroj={projekt.przekroj} /> },
    ...(analiza.pozar ? [{ klucz: 'pozar', tytul: 'Pożar', tresc: <Pozar projekt={projekt} pozar={analiza.pozar} /> }] : []),
    ...zalozenia,
    ...(skrotWarunkow(analiza.sprawdzenia).niepelny
      ? [{ klucz: 'warunki', tytul: 'Wszystkie warunki', tresc: <WszystkieWarunki sprawdzenia={analiza.sprawdzenia} /> }] : []),
    ...(analiza.uwagi.length > 0 ? [{ klucz: 'uwagi', tytul: 'Uwagi', tresc: <UwagiProgramu uwagi={analiza.uwagi} /> }] : []),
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
  const dostepne = sprawdzenia.filter(widoczny);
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
