/** Belka z boku: obciążenia, podpory i zbrojenie na wspólnej osi x. Tu się chwyta, przesuwa i dodaje, a kliknięcie otwiera edycję. */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Projekt } from '@strzemie/silnik';
import { dodajPrzegub, LIMITY } from '../dane/edycja.ts';
import { zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { analizaProjektu, useAnaliza, useRzut } from '../stan/analiza.ts';
import { rzutBelki, wRzucie, type Rzut } from '@strzemie/edycja/kierunki';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { otworzElement, otworzPrzekroj, useWidok, wskazX, zaznacz } from '../stan/widok.ts';
import { Kursor, miejsceKursora, useWskazywanie, useWysokieOkno, useZapytanie } from '../ui/kursor.tsx';
import { Belka } from './Belka.tsx';
import { Dodawanie } from './Dodawanie.tsx';
import {
  dodajSile, magnesy, polozenie, punktyWymiarowania, ustawPolozenie, ustawWartosc,
  usunObciazenie, usunZBelki, wartosc, zakresPolozenia, type Cel,
} from './gest.ts';
import { Obciazenia, opisPolozenia, Podpisy, type Akcje } from './Obciazenia.tsx';
import { RuchUkladu } from './RuchUkladu.tsx';
import { Podpory, Przeguby, Reakcje, Strefy, Wymiary } from './Podpory.tsx';
import { PoleWartosci } from './PoleWartosci.tsx';
import { policzUklad, type Aktywne, type NieruchomePodczasRuchu } from './uklad.ts';
import { useGesty, type AdresWartosci } from './useGesty.ts';
import css from './schemat.module.css';

/** Położenie kursora poza renderowaniem, takie samo jak w `useXPrzekroju`. */
function xKursora(): number {
  const { x, xPrzypiety } = useWidok.getState();
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);

  return Math.min(x ?? xPrzypiety ?? (wynik.ok ? wynik.analiza.zapas.x : projekt.belka.dlugosc / 2), projekt.belka.dlugosc);
}

const najwiekszyMoment = (rzut: Rzut) => (): number | null => {
  const wynik = analizaProjektu(useProjekt.getState().projekt);

  if (!wynik.ok) return null;
  const { sily } = wynik.analiza.stany[useWidok.getState().stan];
  const M = (rzut === 'gory' ? sily.bok?.M : null) ?? sily.M;

  return wynik.analiza.x[M.reduce((naj, v, i) => (Math.abs(v) > Math.abs(M[naj]!) ? i : naj), 0)]!;
};

export default function Schemat({ nieruchome }: { nieruchome: NieruchomePodczasRuchu }) {
  const os = useOsX();
  const projekt = useProjekt((s) => s.projekt);
  const rzut = useRzut();
  /** Belka widziana z tej strony. Rysunek bierze ją, a zmiany trafiają zawsze do prawdziwej. */
  const widziana = useMemo(() => rzutBelki(projekt, rzut), [projekt, rzut]);

  /** Liczba na ekranie to składowa, więc wpisana zmienia całą siłę w tej samej proporcji. */
  const calaWartosc = useCallback((p: Projekt, id: string, v: number) => {
    const o = p.obciazenia.find((q) => q.id === id);
    const czesc = o ? wRzucie(o, p, rzut).czesc : 1;

    return czesc === 0 ? v : v / czesc;
  }, [rzut]);

  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const wysokie = useWysokieOkno();
  const dotykowy = useZapytanie('(pointer: coarse)');
  const svg = useRef<SVGSVGElement>(null);
  const znacznik = useRef<HTMLDivElement>(null);
  const pudelko = useRef<HTMLDivElement>(null);
  const [edycja, ustawEdycje] = useState<AdresWartosci | null>(null);
  const [doFokusu, ustawDoFokusu] = useState<string | null>(null);
  const [wskazanaPodpora, wskazPodpore] = useState<string | null>(null);
  const { ruch, chwyc, trwa, naSvg } = useGesty(os, svg, rzut);

  const aktywne = useMemo((): Aktywne | null => {
    if (ruch?.rodzaj === 'wartosc') return { ...ruch.adres, dopisek: '' };

    if (ruch?.rodzaj !== 'polozenie' || ruch.cel.co !== 'obciazenie') return null;
    const { cel } = ruch;
    const o = widziana.obciazenia.find((v) => v.id === cel.id);

    if (!o) return null;
    const jedna = !('x1' in o) || wartosc(o, 'poczatek') === wartosc(o, 'koniec');
    const magnes = ruch.magnes ? `, ${ruch.magnes.opis}` : '';

    return { id: o.id, ktora: jedna ? 'cala' : cel.czesc === 'koniec' ? 'koniec' : 'poczatek', dopisek: opisPolozenia(o, cel) + magnes };
  }, [ruch, widziana]);

  const zaznaczoneObciazenie = zaznaczenie?.rodzaj === 'obciazenie' ? zaznaczenie.id : null;

  const uklad = useMemo(
    () => policzUklad(widziana, os, { wysokie, rzut, aktywne, zaznaczone: zaznaczoneObciazenie, nieruchome }),
    [widziana, os, wysokie, rzut, aktywne, zaznaczoneObciazenie, nieruchome],
  );

  const miejscaKursora = useMemo(() => magnesy(projekt, null).map((m) => m.x), [projekt]);
  const wynik = useAnaliza();
  const zmienny = wynik.ok ? null : wynik.mechanizm;
  const wskazywanie = useWskazywanie(os, svg, miejscaKursora, znacznik, otworzPrzekroj);

  const element = (klucz: string) => svg.current?.querySelector<SVGElement>(`[data-klucz="${CSS.escape(klucz)}"]`) ?? null;
  useEffect(() => {
    if (!doFokusu) return;
    element(doFokusu)?.focus({ preventScroll: true });
    ustawDoFokusu(null);
  }, [doFokusu]);

  const dodaj = useCallback((x: number) => {
    const { projekt: nowy, id } = dodajSile(useProjekt.getState().projekt, x, rzut);

    if (nowy.obciazenia.length > 40) return;
    zmienProjekt(() => nowy);
    ustawDoFokusu(`${id}:calosc`);
  }, [rzut]);

  const dodajTuPrzegub = (x: number) => {
    const { projekt: stary } = useProjekt.getState();

    if ((stary.belka.przeguby?.length ?? 0) >= LIMITY.przeguby) return;
    const { projekt: nowy, id } = dodajPrzegub(stary, x);
    zmienProjekt(() => nowy);
    zaznacz({ rodzaj: 'przegub', id });
    ustawDoFokusu(`przegub:${id}`);
  };

  const usun = (zmiana: (p: Projekt) => Projekt) => {
    zmienProjekt(zmiana);
    zaznacz(null);
    znacznik.current?.focus({ preventScroll: true });
  };

  const akcje: Akcje = {
    chwyc,
    zaznacz: (id) => zaznacz({ rodzaj: 'obciazenie', id }),
    otworz: (id) => otworzElement({ rodzaj: 'obciazenie', id }),
    edytuj: ustawEdycje,
    klawiszPolozenia(e, cel) {
      const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.05;
      const przesun = (x: number) => zmienProjekt((p) => ustawPolozenie(p, cel, x), 'klawisze');
      const { projekt: p } = useProjekt.getState();
      const x = polozenie(p, cel) ?? 0;
      const zakres = zakresPolozenia(p, cel);

      if (e.key === 'ArrowLeft') przesun(x - krok);
      else if (e.key === 'ArrowRight') przesun(x + krok);
      else if (e.key === 'Home') przesun(zakres.min);
      else if (e.key === 'End') przesun(zakres.max);
      else if (e.key === 'Enter' && cel.co === 'obciazenie') ustawEdycje({ id: cel.id, ktora: ktoraDlaCelu(p, cel) });
      else if ((e.key === 'Delete' || e.key === 'Backspace') && cel.co !== 'granica' && cel.co !== 'pret') {
        usun((stary) => (cel.co === 'obciazenie' ? usunObciazenie(stary, cel.id) : usunZBelki(stary, cel)));
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
    klawiszWartosci(e, adres) {
      const krok = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;

      const zmien = (d: number) => zmienProjekt((p) => {
        const o = rzutBelki(p, rzut).obciazenia.find((v) => v.id === adres.id);

        return o ? ustawWartosc(p, adres.id, adres.ktora, calaWartosc(p, adres.id, wartosc(o, adres.ktora) + d)) : p;
      }, 'klawisze');

      if (e.key === 'ArrowUp') zmien(krok);
      else if (e.key === 'ArrowDown') zmien(-krok);
      else if (e.key === 'Enter') ustawEdycje(adres);
      else if (e.key === 'Delete' || e.key === 'Backspace') usun((p) => usunObciazenie(p, adres.id));
      else return;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  const zaznaczoneId = zaznaczenie?.id ?? null;
  const wspolne = { projekt: widziana, os, uklad, zaznaczone: zaznaczoneObciazenie, edycja, akcje };

  const edytowane = edycja && {
    o: widziana.obciazenia.find((o) => o.id === edycja.id),
    podpis: uklad.podpisy.find((p) => p.id === edycja.id && p.ktora === edycja.ktora) ?? uklad.podpisy.find((p) => p.id === edycja.id),
  };

  const wymiary = ruch?.rodzaj === 'polozenie' ? punktyWymiarowania(projekt, ruch.cel) : null;
  const celRuchu = ruch?.rodzaj === 'polozenie' ? polozenie(projekt, ruch.cel) : null;
  const { yGora, yDol, wysokosc } = uklad;

  return (
    <div
      ref={pudelko}
      className={css.schemat}
      style={{ height: wysokosc, '--kursor-od': `${yGora}px` } as CSSProperties}
      data-ruch={ruch?.rodzaj}
      // Przeglądarka pokazuje obrys także po fokusie ustawionym z kodu, a przy chwytaniu myszą ma zostać sam kolor chwytu.
      onPointerDownCapture={() => { pudelko.current!.dataset.mysz = ''; }}
      onKeyDownCapture={() => { delete pudelko.current!.dataset.mysz; }}
      onKeyDown={(e: KeyboardEvent) => {
        const klawisz = e.key.toLowerCase();

        if ((klawisz !== 'n' && klawisz !== 'g') || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
        e.preventDefault();

        if (klawisz === 'n') dodaj(xKursora());
        else dodajTuPrzegub(xKursora());
      }}
      onKeyUp={() => {
        // Trzymana strzałka to jeden krok cofania, osobne naciśnięcia to osobne kroki.
        if (useProjekt.getState().gest === 'klawisze') zakonczGest();
      }}
    >
      <svg
        ref={svg} width={os.szerokosc} height={wysokosc} role="group" aria-label="Schemat belki"
        onMouseDown={(e) => e.preventDefault()}
        {...naSvg}
        onPointerMove={(e: PointerEvent) => {
          if (trwa()) naSvg.onPointerMove(e);
          else if (e.pointerType !== 'touch') {
            wskazX(miejsceKursora(os, e.clientX - svg.current!.getBoundingClientRect().left, miejscaKursora));
          }
        }}
        onPointerLeave={() => wskazX(null)}
      >
        <Dodawanie os={os} svg={svg} yGora={yGora} trwaGest={trwa} onDodaj={dodaj} />
        <rect
          className={css.podBelka} x={0} y={yGora} width={os.szerokosc} height={wysokosc - yGora}
          {...wskazywanie}
          onPointerMove={(e) => {
            if (trwa()) return;
            e.stopPropagation();
            wskazywanie.onPointerMove(e);
          }}
        />
        <g pointerEvents="none">
          <Belka przekroj={projekt.przekroj} zbrojenie={projekt.zbrojenie} projekt={projekt} os={os} yGora={yGora} yDol={yDol} zaznaczone={zaznaczoneId} rzut={rzut} />
          <Reakcje projekt={projekt} rzut={rzut} os={os} yDol={yDol} wskazana={wskazanaPodpora ?? (zaznaczenie?.rodzaj === 'podpora' ? zaznaczenie.id : null)} />
          {celRuchu === null ? null : (
            <line className={css.prowadnica} x1={os.doPx(celRuchu)} x2={os.doPx(celRuchu)} y1={yGora} y2={yDol + 14} data-magnes={(ruch?.rodzaj === 'polozenie' && ruch.magnes !== null) || undefined} />
          )}
          {zmienny ? <RuchUkladu uklad={zmienny} os={os} yGora={yGora} yDol={yDol} rusza={!ruch} /> : null}
          {widziana.obciazenia.length ? null : (
            <text className={css.zacheta} x={(os.doPx(0) + os.doPx(os.L)) / 2} y={yGora / 2 + 6} textAnchor="middle">
              {dotykowy ? 'Dotknij' : 'Kliknij'} nad belką, żeby dodać siłę
            </text>
          )}
        </g>
        <Obciazenia {...wspolne} pole={dotykowy ? 44 : 24} />
        <Podpisy {...wspolne} pole={dotykowy ? 32 : 18} />
        <Strefy
          projekt={projekt} os={os} yDol={yDol} pole={dotykowy ? 32 : 16} akcje={akcje}
          zaznaczona={zaznaczenie?.rodzaj === 'strzemiona' && !wymiary ? zaznaczenie.id : null}
          onZaznacz={(id) => zaznacz({ rodzaj: 'strzemiona', id })}
        />
        <Podpory
          projekt={widziana} os={os} yGora={yGora} yDol={yDol} pole={dotykowy ? 44 : 28} akcje={akcje}
          zaznaczone={zaznaczenie?.rodzaj === 'podpora' ? zaznaczenie.id : null}
          onZaznacz={(id) => zaznacz({ rodzaj: 'podpora', id })} onOtworz={(id) => otworzElement({ rodzaj: 'podpora', id })} onWskaz={wskazPodpore}
        />
        <Przeguby
          projekt={projekt} os={os} yGora={yGora} yDol={yDol} pole={dotykowy ? 44 : 24} akcje={akcje} zaznaczony={zaznaczenie?.rodzaj === 'przegub' ? zaznaczenie.id : null}
          onZaznacz={(id) => zaznacz({ rodzaj: 'przegub', id })} onOtworz={(id) => otworzElement({ rodzaj: 'przegub', id })}
        />
        {wymiary ? <g pointerEvents="none"><Wymiary punkty={wymiary} os={os} y={yDol + 9} /></g> : null}
      </svg>
      {ruch ? null : <Kursor os={os} znacznik={znacznik} opis={(x) => zJednostka(x, 'polozenie')} maksimum={najwiekszyMoment(rzut)} />}
      {edycja && edytowane?.o && edytowane.podpis ? (
        <PoleWartosci
          key={`${edycja.id}:${edycja.ktora}`} o={edytowane.o} adres={edycja} podpis={edytowane.podpis} szerokosc={os.szerokosc} calosc={calaWartosc}
          onKoniec={(oddajFokus) => {
            ustawEdycje(null);

            if (oddajFokus) ustawDoFokusu(`${edycja.id}:${edycja.ktora}:wartosc`);
          }}
        />
      ) : null}
    </div>
  );
}

function ktoraDlaCelu(p: Projekt, cel: Cel & { co: 'obciazenie' }): AdresWartosci['ktora'] {
  const o = p.obciazenia.find((v) => v.id === cel.id);

  if (!o || !('x1' in o) || wartosc(o, 'poczatek') === wartosc(o, 'koniec')) return 'cala';

  return cel.czesc === 'koniec' ? 'koniec' : 'poczatek';
}
