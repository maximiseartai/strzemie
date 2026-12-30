/** Wszystkie sprawdzenia, które dotyczą tej belki, każde z pełnym tokiem obliczeń. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { ChevronDown } from 'lucide-react';
import { czyPozar, geometriaPrzekroju, sladPrzekroju, type Analiza, type Projekt, type Przekroj, type Sprawdzenie } from '@strzemie/silnik';
import { pokazPole } from '../dane/cel.ts';
import { wykorzystanie, zapis, zJednostka } from '../format.ts';
import { coZmienic } from '../powloka/dzialania.ts';
import { przyjete, przyjeteZdecydowalo } from '../powloka/przyjete.ts';
import { nazwaOceny, podwazaReszte, widoczny, wymagaZdania } from '../powloka/werdykt.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzPrzekroj, otworzSpecjaliste, useWidok } from '../stan/widok.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import { NORMA, NORMA_POZARU, STATUS_NORMY } from './norma.ts';
import { Kroki, Slad } from './Slad.tsx';
import { Tekst } from './Tekst.tsx';
import { WCzasie } from './WCzasie.tsx';
import { bezZapasu, relacja, zapiszPare } from './zapis.ts';
import css from './obliczenia.module.css';

/** Silnik liczy pożar do nośności, a na liście to osobne pytanie z własną normą. */
type Grupa = Sprawdzenie['grupa'] | 'pozar';
const grupaSprawdzenia = (s: Sprawdzenie): Grupa => (czyPozar(s.id) ? 'pozar' : s.grupa);

/** Kolejność grup. Nowa grupa w silniku wymaga tu nazwy, a pokazuje się dopiero wtedy, gdy dotyczy belki. */
const NAZWA_GRUPY: Record<Grupa, string> = { nosnosc: 'Nośność', pozar: 'Pożar', uzytkowalnosc: 'Użytkowanie', konstrukcja: 'Warunki konstrukcyjne' };
const GRUPY = Object.keys(NAZWA_GRUPY) as Grupa[];

export default function Obliczenia() {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const [nauka, ustawNauke] = useState(false);
  const { otwarte, zmienOtwarte, lista } = useOtwarte();

  if (!wynik.ok) {
    return <Pusto>Najpierw popraw belkę.</Pusto>;
  }
  const { analiza } = wynik;
  const dotycza = analiza.sprawdzenia.filter(widoczny).sort((a, b) => Number(podwazaReszte(b)) - Number(podwazaReszte(a)));
  return (
    <div className={css.arkusz} ref={lista}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <Accordion.Root multiple value={otwarte} onValueChange={zmienOtwarte}>
        {GRUPY.map((g) => {
          const wGrupie = dotycza.filter((s) => grupaSprawdzenia(s) === g);
          if (wGrupie.length === 0) return null;
          const pozycje = wGrupie.map((s) => <Pozycja key={s.id} s={s} projekt={projekt} analiza={analiza} nauka={nauka} onNauka={ustawNauke} />);
          if (g === 'konstrukcja') {
            const pokaz = wGrupie.some((s) => wymagaZdania(s) || otwarte.includes(s.id));
            return <Zwiniete key={g} nazwa={NAZWA_GRUPY[g]} pokaz={pokaz}>{pozycje}</Zwiniete>;
          }
          return <section key={g} className={css.grupa}><h3 className={css.tytulGrupy}>{NAZWA_GRUPY[g]}</h3>{pozycje}</section>;
        })}
      </Accordion.Root>
      <Zwiniete nazwa="Przekrój i rdzeń" pokaz={false}><KrokiPrzekroju przekroj={projekt.przekroj} /></Zwiniete>
      <div className={css.norma}>
        <p>{NORMA}, {STATUS_NORMY}{analiza.pozar ? <>. <span className={css.nielamane}>Pożar: {NORMA_POZARU}</span></> : null}</p>
        <Przycisk onClick={otworzSpecjaliste}><span><span className="tylko-czytnik">Założenia, </span>γ<sub>C</sub> = {zapis(projekt.parametry.gammaC, Number.isInteger(projekt.parametry.gammaC * 10) ? 1 : 2)}</span></Przycisk>
      </div>
    </div>
  );
}

/** Od wymiarów przekroju do rdzenia. To nie warunek, więc nie ma ani granicy, ani procentu. */
function KrokiPrzekroju({ przekroj }: { przekroj: Przekroj }) {
  const kroki = useMemo(() => sladPrzekroju(geometriaPrzekroju(przekroj)), [przekroj]);
  return <Kroki kroki={kroki} odsloniete={kroki.length} />;
}

/** Przepisy dla specjalisty. Same otwierają się tylko wtedy, gdy jest w nich coś do poprawienia albo gdy ktoś o nie zapytał. */
function Zwiniete({ nazwa, pokaz, children }: { nazwa: string; pokaz: boolean; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  const otwarte = chce ?? pokaz;
  return (
    <section className={css.grupa}>
      <h3 className={css.tytulGrupy}>
        <Przycisk wariant="rozwija" aria-expanded={otwarte} onClick={() => ustaw(!otwarte)}>{nazwa}<ChevronDown size={16} className={css.strzalka} aria-hidden /></Przycisk>
      </h3>
      {otwarte ? children : null}
    </section>
  );
}

interface PropsPozycji {
  s: Sprawdzenie;
  projekt: Projekt;
  analiza: Analiza;
  nauka: boolean;
  onNauka: (tak: boolean) => void;
}

function Pozycja({ s, projekt, analiza, nauka, onNauka }: PropsPozycji) {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  // Gdy trzeba coś zmienić, opis mówi co, więc widać go bez otwierania.
  const naWierzchu = wymagaZdania(s);
  const zmiana = naWierzchu ? coZmienic(s, projekt, analiza) : null;
  const zdecydowalo = przyjeteZdecydowalo(s, projekt);
  const [wCzasie, pokazWCzasie] = useState(false);
  const ugiecie = /^sgu-ugiecie-(\d+)$/.exec(s.id);
  return (
    <Accordion.Item value={s.id} className={css.pozycja} data-status={s.status} data-sprawdzenie={s.id}>
      <Accordion.Header render={<h4 />}>
        <Accordion.Trigger className={css.naglowek}>
          <span className={css.nazwa}>{s.nazwa}</span>
          {naWierzchu ? <span className={css.opis}><Tekst>{s.opis}</Tekst> <span className={css.punkt}>{s.punkt}</span></span> : null}
          <span className={css.porownanie}>{para.wartosc} <i>{relacja(s.wartosc, s.granica, s.warunek)}</i> {para.granica}</span>
          <span className={css.wykorzystanie}>
            <span className="tylko-czytnik">{nazwaOceny(s)}, </span>
            {wykorzystanie(s.wytezenie)}
            <span className={css.miernik}><span style={{ transform: `scaleX(${Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0})` }} /></span>
          </span>
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Accordion.Trigger>
      </Accordion.Header>
      {zmiana ? (
        <div className={css.zmiana}>
          {zdecydowalo ? <p>{zdecydowalo.tekst}</p> : null}
          <Przycisk onClick={() => pokazPole(zmiana)}>{zmiana.etykieta}</Przycisk>
        </div>
      ) : null}
      <Accordion.Panel className={css.rozwiniecie}>
        <div className={css.tresc}>
          {naWierzchu ? null : <p className={css.podstawa}><Tekst>{bezZapasu(s.opis)}</Tekst> <span className={css.punkt}>{s.punkt}</span></p>}
          {przyjete(s, projekt).filter((q) => q.pole !== zdecydowalo?.pole).map((q) => <p key={q.pole} className={css.zalozenie}>{q.tekst} <Przycisk onClick={() => pokazPole(q)}>{q.etykieta}</Przycisk></p>)}
          <div className={css.przyciski}>
            {s.x === null ? null : <Przycisk onClick={() => pokazNaBelce(s.x!)}>Pokaż na belce, x = {zJednostka(s.x, 'polozenie')}</Przycisk>}
            {ugiecie ? <Przycisk aria-expanded={wCzasie} onClick={() => pokazWCzasie(!wCzasie)}>Ugięcie w czasie</Przycisk> : null}
            <Przycisk aria-pressed={nauka} onClick={() => onNauka(!nauka)}>{nauka ? 'Wszystkie kroki' : 'Krok po kroku'}</Przycisk>
          </div>
          {ugiecie && wCzasie ? <WCzasie numer={Number(ugiecie[1])} /> : null}
          <Slad id={s.id} nauka={nauka} />
        </div>
      </Accordion.Panel>
    </Accordion.Item>
  );
}

function pokazNaBelce(x: number): void {
  useWidok.setState({ widok: '3d' });
  otworzPrzekroj(x);
}

/** Na początku lista jest zwinięta. Otwarte jest tylko to sprawdzenie, o które ktoś zapytał. */
function useOtwarte() {
  const [otwarte, ustaw] = useState<string[]>(() => {
    const id = useWidok.getState().sprawdzenie;
    return id === null ? [] : [id];
  });
  const lista = useRef<HTMLDivElement>(null);
  const wskazane = useWidok((s) => s.sprawdzenie);
  // Identyfikator, który ten widok sam wpisał do stanu. Tylko wskazanie z zewnątrz ma przewijać listę.
  const wlasne = useRef<string | null>(null);

  useEffect(() => {
    if (wskazane === null || wskazane === wlasne.current) return;
    ustaw((o) => (o.includes(wskazane) ? o : [...o, wskazane]));
    lista.current?.querySelector(`[data-sprawdzenie="${CSS.escape(wskazane)}"]`)?.scrollIntoView({ block: 'start' });
  }, [wskazane]);

  const zmienOtwarte = (nowe: string[]) => {
    const dodane = nowe.find((id) => !otwarte.includes(id)) ?? nowe.at(-1) ?? null;
    wlasne.current = dodane;
    ustaw(nowe);
    useWidok.setState({ sprawdzenie: dodane });
  };
  return { otwarte, zmienOtwarte, lista };
}
