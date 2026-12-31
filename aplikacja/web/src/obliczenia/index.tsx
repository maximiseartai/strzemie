/** Wszystkie sprawdzenia, które dotyczą tej belki, każde z pełnym tokiem obliczeń. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { Collapsible } from '@base-ui/react/collapsible';
import { BookOpen, ChartSpline, ChevronDown, GraduationCap, ListChecks, PencilRuler, Scale } from 'lucide-react';
import { czyPozar, geometriaPrzekroju, sladPrzekroju, type Analiza, type Projekt, type Przekroj, type Sprawdzenie } from '@strzemie/silnik';
import { pokazPole } from '../dane/cel.ts';
import { wykorzystanie, zapis, zJednostka } from '../format.ts';
import { coZmienic } from '../powloka/dzialania.ts';
import { przyjete, przyjeteZdecydowalo } from '../powloka/przyjete.ts';
import { nazwaOceny, nazwaWarunku, podwazaReszte, widoczny, wymagaZdania } from '../powloka/werdykt.ts';
import { jestPlyta, useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzPrzekroj, pokazPanel, useWidok } from '../stan/widok.ts';
import { KRESKA, Przycisk, Przyciski, Pusto, Segmenty } from '../ui/index.tsx';
import { DwieDrogi } from './DwieDrogi.tsx';
import { NORMA, NORMA_POZARU, STATUS_NORMY } from './norma.ts';
import { ustawZapis, useZapis } from './oznaczenia.ts';
import { Rozpietosc } from './Rozpietosc.tsx';
import { Kroki, Slad } from './Slad.tsx';
import { ProjektowanieStrzemion } from './Strzemiona.tsx';
import { Przedzialy, Uklad } from './Studia.tsx';
import { WymiarowanieZginania } from './Wymiarowanie.tsx';
import { WymiaryWstepne } from './WymiaryWstepne.tsx';
import { Tekst } from './Tekst.tsx';
import { WCzasie } from './WCzasie.tsx';
import { bezZapasu, relacja, zapiszPare } from './zapis.ts';
import css from './obliczenia.module.css';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { ZnakKsztaltu, ZnakPrzedzialow, ZnakPrzekroju, ZnakRdzenia, ZnakRys, ZnakStrzemienia, type Znak } from '../ui/znaki.tsx';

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
            const dobre = wGrupie.filter((s) => s.status !== 'przekroczone').length;
            return <section key={g} className={css.grupa}><Zwiniete nazwa={NAZWA_GRUPY[g]} znak={ListChecks} wynik={`spełnione ${dobre} z ${wGrupie.length}`} pokaz={pokaz}>{pozycje}</Zwiniete></section>;
          }
          return <section key={g} className={css.grupa}><h3 className={css.tytulGrupy}>{NAZWA_GRUPY[g]}</h3>{pozycje}</section>;
        })}
      </Accordion.Root>
      <section className={css.grupa}>
        <div className={css.zapis}><h3 className={css.tytulGrupy}>Jak na studiach</h3><Oznaczenia /></div>
        <Zwiniete nazwa="Układ i reakcje" znak={Scale}><Rozpietosc projekt={projekt} /><Uklad wynik={wynik} nauka={nauka} onNauka={ustawNauke} /></Zwiniete>
        <Zwiniete nazwa="Siły w przedziałach" znak={ZnakPrzedzialow}><Przedzialy wynik={wynik} /></Zwiniete>
        {jestPlyta(wynik) ? null : <Zwiniete nazwa="Wymiary wstępne" znak={ZnakKsztaltu}><WymiaryWstepne wynik={wynik} nauka={nauka} onNauka={ustawNauke} /></Zwiniete>}
        <Zwiniete nazwa="Wymiarowanie na zginanie" znak={PencilRuler}><WymiarowanieZginania wynik={wynik} nauka={nauka} onNauka={ustawNauke} /></Zwiniete>
        {jestPlyta(wynik) ? null : <Zwiniete nazwa="Projektowanie strzemion" znak={ZnakStrzemienia}><ProjektowanieStrzemion wynik={wynik} nauka={nauka} onNauka={ustawNauke} /></Zwiniete>}
        {jestPlyta(wynik) ? null : <Zwiniete nazwa="Rysy i ugięcie dwiema drogami" znak={ZnakRys}><DwieDrogi wynik={wynik} nauka={nauka} onNauka={ustawNauke} /></Zwiniete>}
        <Zwiniete nazwa="Przekrój i rdzeń" znak={ZnakRdzenia}><KrokiPrzekroju przekroj={projekt.przekroj} /></Zwiniete>
      </section>
      <div className={css.norma}>
        <p>{NORMA}, {STATUS_NORMY}{analiza.pozar ? <>. <span className={css.nielamane}>Pożar: {NORMA_POZARU}</span></> : null}</p>
        <Przycisk znak={BookOpen} onClick={() => pokazPanel('norma')}><span><span className="tylko-czytnik">Założenia, </span>γ<sub>C</sub> = {zapis(projekt.parametry.gammaC, Number.isInteger(projekt.parametry.gammaC * 10) ? 1 : 2)}</span></Przycisk>
      </div>
    </div>
  );
}

/** Litery i kolejność kroków. Liczby są w obu zapisach te same, więc wybór nie należy do belki. */
const Oznaczenia = () => (
  <Segmenty
    nazwa="Oznaczenia w obliczeniach" wartosc={useZapis((s) => s.zapis)} onZmiana={ustawZapis}
    opcje={[
      { wartosc: 'mi', etykieta: <>μ, M<sub>lim</sub></>, dymek: 'Litery z większości podręczników' },
      { wartosc: 'a0', etykieta: <>A<sub>0</sub>, M<sub>Rd,lim</sub></>, dymek: 'Litery i kolejność z ćwiczeń w Poznaniu' },
    ]}
  />
);

/** Od wymiarów przekroju do rdzenia. To nie warunek, więc nie ma ani granicy, ani procentu. */
function KrokiPrzekroju({ przekroj }: { przekroj: Przekroj }) {
  const kroki = useMemo(() => sladPrzekroju(geometriaPrzekroju(przekroj)), [przekroj]);
  return <Kroki kroki={kroki} odsloniete={kroki.length} />;
}

/** Część, o którą trzeba zapytać: wiersz taki jak warunek nad nią. Przepisy same otwierają się tylko wtedy, gdy jest w nich coś do poprawienia albo gdy ktoś o nie zapytał. */
function Zwiniete({ nazwa, znak: ZnakCzesci, wynik, pokaz = false, children }: { nazwa: string; znak: Znak; wynik?: string; pokaz?: boolean; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  return (
    <Collapsible.Root className={css.pozycja} open={chce ?? pokaz} onOpenChange={ustaw}>
      <h4>
        <Collapsible.Trigger className={css.czesc}>
          <ZnakCzesci strokeWidth={KRESKA} /><span className={css.nazwa}>{nazwa}</span>
          {wynik ? <span className={css.porownanie}>{wynik}</span> : null}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Collapsible.Trigger>
      </h4>
      <Collapsible.Panel className={css.rozwiniecie}>{children}</Collapsible.Panel>
    </Collapsible.Root>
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
          <span className={css.nazwa}>{nazwaWarunku(s)}</span>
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
          <Przycisk znak={ZNAK_GRUPY[zmiana.grupa]} onClick={() => pokazPole(zmiana)}>{zmiana.etykieta}</Przycisk>
        </div>
      ) : null}
      <Accordion.Panel className={css.rozwiniecie}>
        <div className={css.tresc}>
          {naWierzchu ? null : <p className={css.podstawa}><Tekst>{bezZapasu(s.opis)}</Tekst> <span className={css.punkt}>{s.punkt}</span></p>}
          {przyjete(s, projekt).filter((q) => q.pole !== zdecydowalo?.pole).map((q) => (
            <div key={q.pole} className={css.zalozenie}><p>{q.tekst}</p><Przycisk znak={ZNAK_GRUPY[q.grupa]} onClick={() => pokazPole(q)}>{q.etykieta}</Przycisk></div>
          ))}
          <Przyciski>
            {s.x === null ? null : <Przycisk znak={ZnakPrzekroju} onClick={() => pokazNaBelce(s.x!)}>Pokaż na belce, x = {zJednostka(s.x, 'polozenie')}</Przycisk>}
            {ugiecie ? <Przycisk znak={ChartSpline} aria-expanded={wCzasie} onClick={() => pokazWCzasie(!wCzasie)}>Ugięcie w czasie</Przycisk> : null}
            <Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => onNauka(!nauka)}>Krok po kroku</Przycisk>
          </Przyciski>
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
