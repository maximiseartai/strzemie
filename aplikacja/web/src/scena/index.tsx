/** Belka 3D połączona ze stanem aplikacji: mapa kolorów, przecięcie, ugięcie, przeciąganie i pękanie. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { domyslnaPodloga, powiekszenieSkrecenia, zbudujModel, type PolaStanu, type Projekt } from '@strzemie/silnik';
import { dodaj, dodajPrzegub, LIMITY } from '../dane/edycja.ts';
import { useOgien } from '../pozar/stan.ts';
import { useAnaliza, useDwaKierunki, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { katObciazenia, maKierunek, ugiecieWypadkowe, zKatem } from '@strzemie/edycja/kierunki';
import { chwilePekania } from '../stan/pokaz.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { otworzElement, otworzPrzekroj, pokazPanel, TELEFON, useWidok, wskazX, zaznacz, type Zaznaczenie } from '../stan/widok.ts';
import { odpowiedzNaPytanie, useZniszczenie, zdanieChwili, zgadnij } from '../stan/zniszczenie.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { reakcjePodpor, stanReakcji } from '../wykresy/reakcje.ts';
import { Bryla } from './Bryla.tsx';
import type { IdWidoku } from './kadr.ts';
import { najwieksza, skalaUgiecia } from './mapy.ts';
import { wytrzymalosciStanu } from '../stan/wytrzymalosci.ts';
import { wysokoscPodpor } from './obciazenia.ts';
import { Odtwarzacz } from './Odtwarzacz.tsx';
import { przesunElement } from './przesuwanie.ts';
import { rodzajeRys, rysyBelki, rysySchematyczne } from './rysy.ts';

interface PropsSceny {
  /** Ile obrazu zasłaniają paski, px. */
  zaslonieteLewo?: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  /** Czy ktoś właśnie ciągnie krawędź paska. Obraz idzie wtedy za ręką, a chowanie i pokazywanie paska jest płynne. */
  krawedzWReku?: boolean;
  /** Od tej chwili widać bryłę. */
  onGotowa?: () => void;
}

export default function Scena({ zaslonieteLewo = 0, zaslonietePrawo, zaslonietyDol, krawedzWReku = false, onGotowa }: PropsSceny) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const xPrzekroju = useXPrzekroju();
  const przekroj = usePrzekroj();
  const ogien = useOgien();
  const wybranaMapa = useWidok((s) => s.mapa);
  const mapa = ogien || wybranaMapa !== 'temperatura' ? wybranaMapa : 'wytezenie';
  const stan = useWidok((s) => s.stan);
  const ciecie = useWidok((s) => s.ciecie);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const pytanie = useWidok((s) => s.pytanie);
  const { zbadana, wybor, pokaz: pekajaca } = useZniszczenie();
  const telefon = useZapytanie(TELEFON);
  const powiekszone = useWidok((s) => s.powiekszone);
  const patrz = useWidok((s) => s.patrz);

  // Belki bez rozwiązania też nie chowamy: użytkownik ma widzieć, co poprawić.
  const model = useMemo(() => (wynik.ok ? wynik.model : zbudujModel(projekt)), [wynik, projekt]);
  // Przecięcie pokazuje naprężenia w całej belce, więc na jego czas kawałki znikają.
  const pokaz = ciecie ? null : pekajaca;
  /** Od pytania do ostatniej klatki pod belką jest pasek. Pęknięcie widać zawsze w prawdziwej skali, więc powiększenie znika, zanim się zacznie. */
  const zPaskiem = pytanie !== null || pokaz !== null;
  const zaslonieta = useMemo(
    () => ({ lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol, pasek: zPaskiem, wReku: krawedzWReku }),
    [zaslonieteLewo, zaslonietePrawo, zaslonietyDol, zPaskiem, krawedzWReku],
  );
  const proba = zbadana?.projekt === projekt ? zbadana.proba : null;
  const pola = useMemo(() => {
    // W pytaniu belka stoi w ostatniej chwili, w której jeszcze niesie.
    if (pytanie && proba) return proba.kroki.at(-1)!.pola;
    return wynik.ok ? wynik.analiza.stany[stan] : polaZerowe(projekt, model.x.length);
  }, [pytanie !== null, proba, wynik, stan, projekt, model]);
  // Próba bada belkę zginaną w pionie. Gdy silnik jej tu nie robi, rysy stoją co tyle, co wychodzi z normy, a ich miejsca i tak są schematyczne.
  const przestrzenna = wynik.ok && model.przestrzen !== null;
  const sytuacja = wynik.ok ? wynik.analiza.sytuacjaSgn : undefined;
  const wytrzymalosci = useMemo(() => wytrzymalosciStanu(model, stan, sytuacja), [model, stan, sytuacja]);
  // Miejsca rys zależą od belki, a nie od obciążenia. Przy przeciąganiu liczymy je na nowo tylko wtedy, gdy pojawia się nowy ich rodzaj.
  const { belka, przekroj: ksztalt, zbrojenie, materialy } = projekt;
  const rodzaje = przestrzenna ? rodzajeRys(pola) : '';
  const rysy = useMemo(
    () => (przestrzenna ? rysyBelki(model, rysySchematyczne(model, pola), pola.sily) : rysyBelki(model, proba?.rysy ?? null, proba?.kroki.at(-1)!.pola.sily)),
    przestrzenna ? [belka, ksztalt, zbrojenie, materialy, rodzaje] : [model, proba, null, null, ''],
  );
  const reakcje = useMemo(() => (wynik.ok ? reakcjePodpor(projekt, wynik.analiza, stanReakcji(stan)) : []), [wynik, projekt, stan]);

  // Ugięcia w pożarze program nie liczy, a powiększone zwykłe wyglądałoby na skutek ognia.
  const wielkie = powiekszone && !ogien;
  const skala = zPaskiem ? 1 : skalaUgiecia(model, najwieksza(ugiecieWypadkowe(pola)), wielkie);
  // Kamera stoi, dopóki ktoś trzyma uchwyt. Dopiero po puszczeniu podnosi się, żeby było widać drugi kierunek.
  const wRuchu = useProjekt((s) => s.gest !== null);
  const dwaKierunki = useDwaKierunki();
  const [dwaWKadrze, ustawDwaWKadrze] = useState(dwaKierunki);
  if (!wRuchu && dwaWKadrze !== dwaKierunki) ustawDwaWKadrze(dwaKierunki);
  const wybranyWykres = useWidok((s) => s.wykresNaBelce);
  const wykres = !wynik.ok || ogien ? null : wybranyWykres === 'auto' ? (dwaKierunki ? 'M' : null) : wybranyWykres;
  const powiekszenieSkretu = useSkalaSkretu(pola);
  const skalaSkretu = wielkie && !zPaskiem ? (powiekszenieSkretu ?? 1) : 1;
  const podloga = proba && zPaskiem ? Math.max(wysokoscPodpor(model), domyslnaPodloga(model, proba)) : undefined;
  useEscape(pytanie !== null || pokaz !== null, () => {
    if (pytanie) odpowiedzNaPytanie(null);
    else if (pokaz?.gra) pokaz.ustaw(pokaz.przebieg.czas);
    else return false;
    return true;
  });

  // Na telefonie pręt jest cieńszy niż palec. Dotknięcie belki otwiera więc przekrój, a dopiero w nim wybiera się pręt.
  const klik = (z: Zaznaczenie | null) => {
    if (z && !(telefon && (z.rodzaj === 'prety' || z.rodzaj === 'strzemiona'))) otworzElement(z);
    else zaznacz(z);
  };
  const wybierz = (x: number | null, koniec: boolean) => {
    if (koniec) odpowiedzNaPytanie(x);
    else if (x !== null) useWidok.setState({ pytanie: { x } });
  };

  return (
    <Bryla
      model={model} pola={pola} mapa={wynik.ok ? mapa : 'brak'} ogien={ogien} wytezenie={wynik.ok ? wynik.analiza.wytezenia.miarodajne : null}
      skalaUgiecia={skala} skalaSkretu={skalaSkretu} rysy={rysy} pelny={zPaskiem} pokaz={pokaz} podloga={podloga}
      x={pytanie ? (pytanie.x ?? projekt.belka.dlugosc / 2) : pokaz ? (wybor ?? xPrzekroju) : xPrzekroju} zRamka={wynik.ok && (pokaz === null || wybor !== null)}
      przeciety={ciecie} przekroj={przekroj} wytrzymalosci={wytrzymalosci}
      {...(wynik.ok ? { reakcje, onX: otworzPrzekroj } : {})} onWybor={pytanie ? wybierz : undefined}
      zaznaczenie={zaznaczenie} onWskazX={pytanie ? (x) => wybierz(x, false) : wskazX} onZaznacz={klik} onFokus={zaznacz} onPrzesun={przesun} onPrzegub={nowyPrzegub} onKat={obroc} wykres={wykres} wRuchu={wRuchu} dwaKierunki={dwaWKadrze}
      zaslonieta={zaslonieta} mechanizm={wynik.ok ? null : wynik.mechanizm}
      pasek={pytanie ? <></> : pokaz ? (
        <Odtwarzacz pokaz={pokaz} nazwa="Chwila pęknięcia" zdanie={() => zdanieChwili(model, pokaz, wybor)} chwile={chwilePekania(pokaz.przebieg)} onZgadnij={wybor === null ? zgadnij : undefined} />
      ) : null}
      patrz={patrz} onSpojrzenie={spojrzano} onKierunek={zapamietajKierunek} onGotowa={onGotowa} onLegenda={otworzWidok}
    />
  );
}

const spojrzano = (): void => useWidok.setState({ patrz: null });
const zapamietajKierunek = (kierunek: IdWidoku | null): void => useWidok.setState({ kierunek });
const otworzWidok = (): void => pokazPanel('widok');

function nowyPrzegub(x: number): void {
  if ((useProjekt.getState().projekt.belka.przeguby?.length ?? 0) < LIMITY.przeguby) dodaj('przegub', (p) => dodajPrzegub(p, x));
}

function przesun(z: Zaznaczenie, x: number, koniec: boolean): void {
  zmienProjekt((p) => przesunElement(p, z, x), `przesun:${z.id}`);
  if (koniec) zakonczGest();
}

/** Belka sprzed obracania razem z historią, żeby Esc i powrót w to samo miejsce nie zostawiały pustego kroku cofania. */
let przedObrotem: Pick<ReturnType<typeof useProjekt.getState>, 'projekt' | 'przeszlosc' | 'przyszlosc'> | null = null;

function obroc(id: string, kat: number, koniec: 'nie' | 'tak' | 'odwolaj'): void {
  const klucz = `obroc:${id}`;
  if (koniec === 'nie') {
    const { projekt, przeszlosc, przyszlosc, gest } = useProjekt.getState();
    if (gest !== klucz) przedObrotem = { projekt, przeszlosc, przyszlosc };
    // Zawsze od belki sprzed ruchu, więc przejście przez pion nie gubi wysokości ani „działa w obie strony”.
    const baza = przedObrotem!.projekt;
    zmienProjekt((p) => {
      const teraz = p.obciazenia.find((o) => o.id === id);
      return teraz && katObciazenia(teraz) !== kat ? { ...baza, obciazenia: baza.obciazenia.map((o) => (o.id === id && maKierunek(o) ? zKatem(o, kat) : o)) } : p;
    }, klucz);
    return;
  }
  if (useProjekt.getState().gest !== klucz || !przedObrotem) return;
  const przed = przedObrotem.projekt.obciazenia.find((o) => o.id === id);
  if (koniec === 'odwolaj' || (przed && katObciazenia(przed) === kat)) useProjekt.setState({ ...przedObrotem, gest: null });
  else zakonczGest();
  przedObrotem = null;
}

/** Powiększenie zmienia się dopiero po puszczeniu, bo inaczej większe obciążenie mogłoby wyglądać na mniejsze skręcenie. null = nic belki nie skręca. */
function useSkalaSkretu(pola: PolaStanu): number | null {
  const wRuchu = useProjekt((s) => s.gest !== null);
  const poprzednia = useRef<number | null>(null);
  return useMemo(() => {
    const nowa = powiekszenieSkrecenia(pola.katSkrecenia);
    if (!wRuchu || poprzednia.current === null || nowa === null) poprzednia.current = nowa;
    return poprzednia.current;
  }, [pola, wRuchu]);
}

/** Escape w pytaniu i w trakcie filmu. `obsluz` mówi, czy klawisz zrobił swoje, bo inaczej zamyka panel albo grupę. */
function useEscape(wlaczony: boolean, obsluz: () => boolean): void {
  const biezace = useRef(obsluz);
  useEffect(() => {
    biezace.current = obsluz;
  });
  useEffect(() => {
    if (!wlaczony) return;
    const naKlawisz = (e: KeyboardEvent) => { if (e.key === 'Escape' && biezace.current()) e.preventDefault(); };
    window.addEventListener('keydown', naKlawisz, true);
    return () => window.removeEventListener('keydown', naKlawisz, true);
  }, [wlaczony]);
}

function polaZerowe(projekt: Projekt, n: number): PolaStanu {
  const zero = new Float64Array(n);
  return {
    sily: { M: zero, V: zero, T: zero }, krzywizna: zero, ugiecie: zero, zarysowany: new Uint8Array(n),
    sigmaBetonuGora: zero, sigmaBetonuDol: zero, sigmaPretow: projekt.zbrojenie.prety.map(() => zero),
    sigmaStrzemion: zero, rysa: zero, rozstawRys: zero, rysaSkosna: zero, rozstawRysSkosnych: zero, yOsi: zero.map(() => Number.NaN), katSkrecenia: zero,
  };
}
