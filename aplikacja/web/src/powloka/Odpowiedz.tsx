/** Jedno zdanie: czy belka wytrzyma, a pod nim jeden następny krok. Po kliknięciu w zdanie lista warunków. */
import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, HardHat, Pencil, Play, SkipForward, Weight } from 'lucide-react';
import type { Analiza, Obwiednia, Projekt, Sprawdzenie, UkladZmienny, Uwaga, WynikAnalizy, Zapas } from '@strzemie/silnik';
import { pokazPole, poprawBlad } from '../dane/cel.ts';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { odmiana, zmienioneParametry } from '../dane/opisy.ts';
import { Poprawki } from '../dane/Poprawki.tsx';
import { Skrot } from '../dane/skrot.tsx';
import { grupaPola } from '../dane/uwagi.ts';
import { stanWykorzystania } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useAnaliza, useZapas } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useDokument } from '../stan/dokument.ts';
import { useUklad, wrocDoStropu, zamknijPret } from '../stan/uklad.ts';
import { PrzyciskPropozycji } from '../prety/Propozycje.tsx';
import { otworz, pokazObliczenia, pokazPanel, useWidok, wskazX } from '../stan/widok.ts';
import { mowiZeNiesie } from '../stan/pekanie.ts';
import { daSieZbadac, obejrzyjOdPoczatku, odpowiedzNaPytanie, useCoWiadomoO, zdanieOPeknieciu } from '../stan/zniszczenie.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { NAZWA_SKUTKU } from '../wykresy/serie.ts';
import { PanelElementu } from './Ostrzezenia.tsx';
import { coZmienic, przyczyna } from './dzialania.ts';
import { przyjeteZdecydowalo } from './przyjete.ts';
import { jestPytaniem, krotko, odpowiedz, opisZapasu, warunkiBelki, wymagaZdania, oPrecie } from './werdykt.ts';
import { WierszWarunku } from './WierszWarunku.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import css from './odpowiedz.module.css';

export default function Odpowiedz() {
  const wynik = useAnaliza();
  return (
    <PanelElementu>
      <PowrotDoKonstrukcji />
      {wynik.ok ? <Wynik wynik={wynik} /> : <Blad uwagi={wynik.uwagi} mechanizm={wynik.mechanizm} />}
    </PanelElementu>
  );
}

/** Pręt albo element stropu otwarty na własnym ekranie: skąd jest i jak tam wrócić. Esc robi to samo. */
export function PowrotDoKonstrukcji() {
  const nazwa = useDokument((d) => d.tresc.nazwa);
  const [pret, zeStropu] = [useUklad((s) => s.pret !== null), useUklad((s) => s.zeStropu !== null)];
  return !pret && !zeStropu ? null : <div className={css.powrot}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={pret ? zamknijPret : wrocDoStropu}>{nazwa}</Przycisk></div>;
}
/** O pręcie konstrukcji mówimy jego nazwą z rysunku. */
const useNazwanyPret = (): ((zdanie: string) => string) => {
  const nazwa = useUklad((s) => s.pret?.nazwa);
  return (zdanie) => (nazwa ? oPrecie(zdanie, nazwa) : zdanie);
};

type Policzone = Extract<WynikAnalizy, { ok: true }>;

function useWerdykt(wynik: Policzone) {
  const zapas = useZapas(wynik);
  const wiadomo = useCoWiadomoO(useProjekt((s) => s.projekt));
  const oPeknieciu = zdanieOPeknieciu(wynik.model, wiadomo);
  const bezZapasu = useWidok((s) => s.widok === 'proba');
  const { zdanie, przekroczony } = odpowiedz({ sprawdzenia: wynik.analiza.sprawdzenia, zapas, niePeka: mowiZeNiesie(wiadomo), bezZapasu });
  const nazwany = useNazwanyPret();
  return { zapas, wiadomo, peka: oPeknieciu !== null, przekroczony, tresc: nazwany(oPeknieciu ?? zdanie), zle: oPeknieciu !== null || przekroczony !== null };
}

/** Odpowiedź na górze ekranu, gdy lewy pasek jest schowany. */
export function KrotkaOdpowiedz({ children }: { children: (tekst: string, zle: boolean) => ReactNode }) {
  const wynik = useAnaliza();
  const { stan } = useCoWiadomoO(useProjekt((s) => s.projekt));
  if (stan === 'pytanie') return children('Pęknie. Gdzie?', true);
  return wynik.ok ? <KrotkiWynik wynik={wynik}>{children}</KrotkiWynik> : children('Nie da się policzyć', true);
}

function KrotkiWynik({ wynik, children }: { wynik: Policzone; children: (tekst: string, zle: boolean) => ReactNode }) {
  const { tresc, zle } = useWerdykt(wynik);
  return children(krotko(tresc), zle);
}

function Wynik({ wynik }: { wynik: Policzone }) {
  const { analiza } = wynik;
  const { zapas, wiadomo, peka, przekroczony, tresc, zle } = useWerdykt(wynik);
  const otwarte = useWidok((s) => s.otwarte === 'warunki');
  const projekt = useProjekt((s) => s.projekt);
  const naBryle = useWidok((s) => s.widok === '3d');
  const pret = useUklad((s) => s.pret);
  const nazwany = useNazwanyPret();
  if (wiadomo.stan === 'pytanie') {
    return (
      <>
        <h1 className={css.zdanie} data-zle>{nazwany('Belka pęknie. Gdzie?')}</h1>
        <Ogloszenie tekst={nazwany('Belka pęknie. Wskaż miejsce na belce.')} />
        <div className={css.krok} data-pytanie="" data-miejsce="belka"><Przycisk znak={SkipForward} onClick={() => odpowiedzNaPytanie(null)}>Pokaż od razu</Przycisk></div>
      </>
    );
  }
  return (
    <Zwijane.Calosc open={otwarte} onOpenChange={(o) => otworz(o ? 'warunki' : null)}>
      <h1 className={css.zdanie} data-zle={zle || undefined}>
        <Zwijane.Naglowek>{tresc}<ChevronDown size={20} aria-label="Pokaż warunki" /></Zwijane.Naglowek>
      </h1>
      <Ogloszenie tekst={przekroczony ? `${tresc}. ${przyczyna(przekroczony, projekt)}.` : `${tresc}.`} />
      <div className={css.krok} data-krok="" data-miejsce="belka">
        {przekroczony ? <Powod s={przekroczony} projekt={projekt} /> : null}
        <Przyciski>
          {przekroczony ? <><Popraw s={przekroczony} projekt={projekt} analiza={analiza} wariant="glowny" />{pret?.czym === 'pasmo' ? null : <PrzyciskPropozycji />}</>
            : peka || pret ? null : (
              <>
                <Przycisk znak={Weight} onClick={() => useWidok.setState({ strona: 'uniesie' })}>Ile jeszcze uniesie</Przycisk>
                {moznaSiePomylic(wynik) ? <Przycisk znak={HardHat} onClick={() => useWidok.setState({ strona: 'pomylka' })}>Błąd na budowie</Przycisk> : null}
              </>
            )}
          {/* Wynik dotyczy zbrojenia, którego nikt jeszcze nie wybrał, więc to jest następny krok. */}
          {pret?.przyklad(projekt) ? <Przycisk znak={ZNAK_GRUPY.zbrojenie} onClick={() => otworz('zbrojenie')}>Zmień przykładowe zbrojenie</Przycisk> : null}
          {wiadomo.stan === 'film' && !naBryle ? <Przycisk znak={Play} onClick={() => obejrzyjOdPoczatku(wiadomo.pokaz)}>Obejrzyj od początku</Przycisk> : null}
        </Przyciski>
      </div>
      <UwagaZRamy />
      <Zastrzezenie uwagi={analiza.uwagi} />
      <Zwijane.Tresc>
        <Warunki analiza={analiza} projekt={projekt} zapas={zapas} />
      </Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

const nieSkreca = ({ Tmin, Tmax }: Obwiednia): boolean => [Tmin, Tmax].every((t) => t.every((v) => Math.abs(v) < 1e-6));

const moznaSiePomylic = ({ model, analiza }: Policzone): boolean => model.przestrzen === null && nieSkreca(analiza.sgn) && daSieZbadac(model.projekt);

/** Czego program przy tym pręcie jeszcze nie sprawdza. */
function UwagaZRamy() {
  const uwaga = useUklad((s) => s.pret?.uwaga);
  return uwaga ? <p className={css.zRamy} data-krok="">{uwaga}</p> : null;
}

/** Przyczyna i miejsce, a gdy zdecydowała wartość przyjęta przez program, także ona. */
function Powod({ s, projekt }: { s: Sprawdzenie; projekt: Projekt }) {
  const zalozenie = przyjeteZdecydowalo(s, projekt);
  return (
    <div>
      <p><Tekst>{przyczyna(s, projekt)}</Tekst></p>
      {zalozenie ? <p className={css.zalozenie}>{zalozenie.tekst}</p> : null}
    </div>
  );
}

/** Prowadzi do pola, które trzeba zmienić. */
function Popraw({ s, projekt, analiza, wariant }: { s: Sprawdzenie; projekt: Projekt; analiza: Analiza; wariant: 'glowny' | 'zwykly' }) {
  const zmiana = coZmienic(s, projekt, analiza);
  return <Przycisk znak={ZNAK_GRUPY[zmiana.grupa]} wariant={wariant} onClick={() => pokazPole(zmiana)}>{zmiana.etykieta}</Przycisk>;
}

const otworzNorme = (): void => pokazPanel('norma');

/** Zmiany zrobione w zakładce Norma widać przy odpowiedzi, bo zmieniają jej sens albo to, co pokazują rysunki. */
function Zastrzezenie({ uwagi }: { uwagi: readonly Uwaga[] }) {
  const zmienione = useProjekt((s) => zmienioneParametry(s.projekt.parametry).length);
  // Na Wykresach mówi o tym przełącznik przy tytule.
  const stan = useWidok((s) => (s.strona === 'belka' && s.widok === 'wykresy' && s.stan === 'sgn' ? 'teraz' : s.stan));
  const doSprawdzenia = uwagi.some((u) => u.poziom !== 'informacja' && grupaPola(u.pole) === 'zalozenia');
  const inneRysunki = stan !== 'teraz';

  if (!doSprawdzenia && zmienione === 0 && !inneRysunki) return null;

  return (
    <div className={css.krok} data-krok="">
      {doSprawdzenia ? <Przyciski><Przycisk znak={BookOpen} onClick={otworzNorme}>Sprawdź założenia</Przycisk></Przyciski> : null}
      {!doSprawdzenia && zmienione > 0 ? <p>Policzone przy {zmienione} {odmiana(zmienione, 'zmienionym założeniu', 'zmienionych założeniach', 'zmienionych założeniach')}. <Odnosnik onClick={otworzNorme}>Zobacz założenia</Odnosnik></p> : null}
      {inneRysunki ? <p>Rysunki pokazują obciążenia {NAZWA_SKUTKU[stan]}. <Odnosnik onClick={otworzNorme}>Pokaż inne</Odnosnik></p> : null}
    </div>
  );
}

/** Pierwsze zatrzymanie wskaźnika, a nie samo przejechanie nad listą. */
const NAMYSL_MS = 90;

/**
 * Nazwy i procenty, nic więcej. Powód i rzecz do zmiany stoją w obliczeniach, do których prowadzi każdy wiersz. Zdanie ma tylko warunek,
 * który bez niego wprowadzałby w błąd: czeka na odpowiedź albo jest spełniony dopiero po zmianie na rysunku.
 */
function Warunki({ analiza, projekt, zapas }: { analiza: Analiza; projekt: Projekt; zapas: Zapas }) {
  const zegar = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pokaz = (x: number | null) => {
    clearTimeout(zegar.current);
    if (x !== null) zegar.current = setTimeout(() => wskazX(x), NAMYSL_MS);
  };
  const schowaj = () => {
    clearTimeout(zegar.current);
    wskazX(null);
  };
  const oZapasie = opisZapasu(zapas, projekt, analiza.sprawdzenia);
  return (
    <>
    {oZapasie ? <p className={css.zapas}>{oZapasie}</p> : null}
    <ul className={css.lista}>
      {warunkiBelki(analiza.sprawdzenia).map((s) => {
        const stan = s.status === 'przekroczone' ? 'zle' : s.status === 'blisko' || jestPytaniem(s) ? 'blisko' : stanWykorzystania(s.wytezenie);
        return (
          <li key={s.id}>
            <WierszWarunku
              s={s} stan={stan}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') pokaz(s.x); }} onPointerLeave={schowaj}
              onClick={() => { clearTimeout(zegar.current); pokazObliczenia(s.id); }}
            />
            {wymagaZdania(s) && s.status !== 'przekroczone' ? (
              <div className={css.szczegoly}>
                <p><Tekst>{s.opis}</Tekst></p>
                <Popraw s={s} projekt={projekt} analiza={analiza} wariant="zwykly" />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
    </>
  );
}

/** Czytnik ekranu słyszy wynik dopiero po zakończeniu ruchu, nie w każdej klatce. */
function Ogloszenie({ tekst }: { tekst: string }) {
  const wRuchu = useProjekt((s) => s.gest !== null);
  const [ogloszony, oglos] = useState(tekst);
  if (!wRuchu && ogloszony !== tekst) oglos(tekst);
  return <p role="status" className="tylko-czytnik">{ogloszony}</p>;
}

function Blad({ uwagi, mechanizm }: { uwagi: readonly Uwaga[]; mechanizm: UkladZmienny | null }) {
  const otwarte = useWidok((s) => s.otwarte);
  // Otwarta grupa pokazuje to samo zdanie przy polu, które trzeba zmienić.
  const bledy = uwagi.filter((u) => u.poziom === 'blad' && (otwarte === null || grupaPola(u.pole) !== otwarte));
  const nieznany = !uwagi.some((u) => u.poziom === 'blad');
  return (
    <>
      <h1 className={css.zdanie} data-zle>Nie da się policzyć</h1>
      <div role="alert">
        <ul className={css.bledy}>
          {nieznany ? <li>Sprawdź podpory i wymiary belki.</li> : bledy.map((u) => <TrescBledu key={u.pole + u.tresc} u={u} mechanizm={mechanizm} />)}
        </ul>
      </div>
    </>
  );
}

/** Belka, która nie stoi, dostaje od razu zmiany, które wystarczą. Przy innych błędach przycisk prowadzi do pola. */
const TrescBledu = ({ u, mechanizm }: { u: Uwaga; mechanizm: UkladZmienny | null }) => (
  <li><p>{mechanizm ? <Skrot tresc={u.tresc} /> : <Tekst>{u.tresc}</Tekst>}</p>{mechanizm?.poprawki.length ? <Poprawki mechanizm={mechanizm} /> : grupaPola(u.pole) ? <Przycisk znak={Pencil} wariant="glowny" onClick={() => poprawBlad(u)}>Popraw</Przycisk> : null}</li>
);
