/** Belka z boku: obciążenia, podpory i zbrojenie na wspólnej osi x. Tu się chwyta, przesuwa i dodaje. */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Trash2 } from 'lucide-react';
import type { Podpora, Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { analizaProjektu } from '../stan/analiza.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { useWidok, wskazX, zaznacz } from '../stan/widok.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { Kursor, miejsceKursora, useWskazywanie, useWysokieOkno, useZapytanie } from '../ui/kursor.tsx';
import { Belka } from './Belka.tsx';
import { Dodawanie } from './Dodawanie.tsx';
import {
  dodajSile, literaPodpory, magnesy, podporyOdLewej, polozenie, punktyWymiarowania, ustawPolozenie, ustawWartosc,
  usunObciazenie, usunPodpore, wartosc, zakresPolozenia, zmienPodpore, type Cel,
} from './gest.ts';
import { LiniePodpisow, Obciazenia, opisPolozenia, Podpisy, type Akcje } from './Obciazenia.tsx';
import { Podpory, Reakcje, Strefy, Wymiary } from './Podpory.tsx';
import { PoleWartosci } from './PoleWartosci.tsx';
import { policzUklad, type Aktywne } from './uklad.ts';
import { useGesty, type AdresWartosci } from './useGesty.ts';
import css from './schemat.module.css';

/** Położenie kursora poza renderowaniem, takie samo jak w `useXPrzekroju`. */
function xKursora(): number {
  const { x, xPrzypiety } = useWidok.getState();
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  return Math.min(x ?? xPrzypiety ?? (wynik.ok ? wynik.analiza.zapas.x : projekt.belka.dlugosc / 2), projekt.belka.dlugosc);
}

const najwiekszyMoment = (): number | null => {
  const wynik = analizaProjektu(useProjekt.getState().projekt);
  if (!wynik.ok) return null;
  const { M } = wynik.analiza.stany[useWidok.getState().stan].sily;
  return wynik.analiza.x[M.reduce((naj, v, i) => (Math.abs(v) > Math.abs(M[naj]!) ? i : naj), 0)]!;
};

export default function Schemat() {
  const os = useOsX();
  const projekt = useProjekt((s) => s.projekt);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const wysokie = useWysokieOkno();
  const dotykowy = useZapytanie('(pointer: coarse)');
  const svg = useRef<SVGSVGElement>(null);
  const znacznik = useRef<HTMLDivElement>(null);
  const pudelko = useRef<HTMLDivElement>(null);
  const [edycja, ustawEdycje] = useState<AdresWartosci | null>(null);
  // Id zostaje po zamknięciu, żeby okno znikało razem z treścią.
  const [okno, ustawOkno] = useState({ id: '', otwarte: false });
  const [doFokusu, ustawDoFokusu] = useState<string | null>(null);
  const { ruch, chwyc, trwa, naSvg } = useGesty(os, svg);

  const aktywne = useMemo((): Aktywne | null => {
    if (ruch?.rodzaj === 'wartosc') return { ...ruch.adres, dopisek: '' };
    if (ruch?.rodzaj !== 'polozenie' || ruch.cel.co !== 'obciazenie') return null;
    const { cel } = ruch;
    const o = projekt.obciazenia.find((v) => v.id === cel.id);
    if (!o) return null;
    const jedna = !('x1' in o) || wartosc(o, 'poczatek') === wartosc(o, 'koniec');
    const magnes = ruch.magnes ? `, ${ruch.magnes.opis}` : '';
    return { id: o.id, ktora: jedna ? 'cala' : cel.czesc === 'koniec' ? 'koniec' : 'poczatek', dopisek: opisPolozenia(o, cel) + magnes };
  }, [ruch, projekt]);
  const uklad = useMemo(() => policzUklad(projekt, os, wysokie, aktywne), [projekt, os, wysokie, aktywne]);
  const miejscaKursora = useMemo(() => magnesy(projekt, null).map((m) => m.x), [projekt]);
  const wskazywanie = useWskazywanie(os, svg, miejscaKursora, znacznik);

  const element = (klucz: string) => svg.current?.querySelector<SVGElement>(`[data-klucz="${CSS.escape(klucz)}"]`) ?? null;
  useEffect(() => {
    if (!doFokusu) return;
    element(doFokusu)?.focus({ preventScroll: true });
    ustawDoFokusu(null);
  }, [doFokusu]);

  const dodaj = useCallback((x: number) => {
    const { projekt: nowy, id } = dodajSile(useProjekt.getState().projekt, x);
    if (nowy.obciazenia.length > 40) return;
    zmienProjekt(() => nowy);
    ustawDoFokusu(`${id}:calosc`);
  }, []);

  const usun = (zmiana: (p: Projekt) => Projekt) => {
    zmienProjekt(zmiana);
    zaznacz(null);
    znacznik.current?.focus({ preventScroll: true });
  };

  const akcje: Akcje = {
    chwyc,
    zaznacz: (id) => zaznacz({ rodzaj: 'obciazenie', id }),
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
      else if ((e.key === 'Delete' || e.key === 'Backspace') && cel.co !== 'granica') {
        usun((stary) => (cel.co === 'podpora' ? usunPodpore(stary, cel.id) : usunObciazenie(stary, cel.id)));
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
    klawiszWartosci(e, adres) {
      const krok = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      const zmien = (d: number) => zmienProjekt((p) => {
        const o = p.obciazenia.find((v) => v.id === adres.id);
        return o ? ustawWartosc(p, adres.id, adres.ktora, wartosc(o, adres.ktora) + d) : p;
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
  const zaznaczoneObciazenie = zaznaczenie?.rodzaj === 'obciazenie' ? zaznaczenie.id : null;
  const wspolne = { projekt, os, uklad, zaznaczone: zaznaczoneObciazenie, edycja, akcje };
  const edytowane = edycja && {
    o: projekt.obciazenia.find((o) => o.id === edycja.id),
    podpis: uklad.podpisy.find((p) => p.id === edycja.id && p.ktora === edycja.ktora) ?? uklad.podpisy.find((p) => p.id === edycja.id),
  };
  const wymiary = ruch?.rodzaj === 'polozenie' ? punktyWymiarowania(projekt, ruch.cel) : null;
  const celRuchu = ruch?.rodzaj === 'polozenie' ? polozenie(projekt, ruch.cel) : null;
  const { yGora, yDol, wysokosc } = uklad;

  return (
    <div
      ref={pudelko}
      className={css.schemat}
      style={{ height: wysokosc }}
      data-ruch={ruch?.rodzaj}
      // Przeglądarka pokazuje obrys także po fokusie ustawionym z kodu, a przy chwytaniu myszą ma zostać sam kolor chwytu.
      onPointerDownCapture={() => { pudelko.current!.dataset.mysz = ''; }}
      onKeyDownCapture={() => { delete pudelko.current!.dataset.mysz; }}
      onKeyDown={(e: KeyboardEvent) => {
        if ((e.key !== 'n' && e.key !== 'N') || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
        e.preventDefault();
        dodaj(xKursora());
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
          <Belka przekroj={projekt.przekroj} zbrojenie={projekt.zbrojenie} projekt={projekt} os={os} yGora={yGora} yDol={yDol} zaznaczone={zaznaczoneId} />
          <WysokoscBelki h={projekt.przekroj.h} wSkali={uklad.wSkali} x={os.lewy - (os.lewy < 50 ? 9 : 14)} y={(yGora + yDol) / 2} />
          <Reakcje projekt={projekt} os={os} yDol={yDol} />
          {celRuchu === null ? null : (
            <line className={css.prowadnica} x1={os.doPx(celRuchu)} x2={os.doPx(celRuchu)} y1={yGora} y2={yDol + 14} data-magnes={(ruch?.rodzaj === 'polozenie' && ruch.magnes !== null) || undefined} />
          )}
          <LiniePodpisow podpisy={uklad.podpisy} />
          {projekt.obciazenia.length ? null : (
            <text className={css.zacheta} x={(os.doPx(0) + os.doPx(os.L)) / 2} y={yGora / 2 + 6} textAnchor="middle">
              {dotykowy ? 'Dotknij' : 'Kliknij'} nad belką, żeby dodać siłę
            </text>
          )}
        </g>
        <Obciazenia {...wspolne} pole={dotykowy ? 44 : 24} />
        <Podpisy {...wspolne} pole={dotykowy ? 32 : 18} />
        <Strefy
          projekt={projekt} os={os} yDol={yDol} pole={dotykowy ? 32 : 16} akcje={akcje} zPodpisami={!wymiary}
          onZaznacz={(id) => zaznacz({ rodzaj: 'strzemiona', id })}
        />
        <Podpory
          projekt={projekt} os={os} yGora={yGora} yDol={yDol} pole={dotykowy ? 44 : 28} akcje={akcje}
          zaznaczone={zaznaczenie?.rodzaj === 'podpora' ? zaznaczenie.id : null}
          onZaznacz={(id) => zaznacz({ rodzaj: 'podpora', id })} onOtworz={(id) => ustawOkno({ id, otwarte: true })}
        />
        {wymiary ? <g pointerEvents="none"><Wymiary punkty={wymiary} os={os} y={yDol + 9} /></g> : null}
      </svg>
      {ruch ? null : <Kursor os={os} znacznik={znacznik} opis={(x) => zJednostka(x, 'polozenie')} maksimum={najwiekszyMoment} />}
      {edycja && edytowane?.o && edytowane.podpis ? (
        <PoleWartosci
          key={`${edycja.id}:${edycja.ktora}`} o={edytowane.o} adres={edycja} podpis={edytowane.podpis} szerokosc={os.szerokosc}
          onKoniec={(oddajFokus) => {
            ustawEdycje(null);
            if (oddajFokus) ustawDoFokusu(`${edycja.id}:${edycja.ktora}:wartosc`);
          }}
        />
      ) : null}
      <OknoPodpory
        otwarte={okno.otwarte}
        podpora={projekt.belka.podpory.find((p) => p.id === okno.id) ?? null}
        litera={literaPodpory(podporyOdLewej(projekt).findIndex((p) => p.id === okno.id))}
        mozeUsunac={projekt.belka.podpory.length > 1}
        kotwica={() => element(`podpora:${okno.id}`)}
        onZamknij={() => {
          ustawOkno({ ...okno, otwarte: false });
          ustawDoFokusu(`podpora:${okno.id}`);
        }}
        onUsun={(id) => {
          ustawOkno({ id, otwarte: false });
          usun((p) => usunPodpore(p, id));
        }}
      />
    </div>
  );
}

function ktoraDlaCelu(p: Projekt, cel: Cel & { co: 'obciazenie' }): AdresWartosci['ktora'] {
  const o = p.obciazenia.find((v) => v.id === cel.id);
  if (!o || !('x1' in o) || wartosc(o, 'poczatek') === wartosc(o, 'koniec')) return 'cala';
  return cel.czesc === 'koniec' ? 'koniec' : 'poczatek';
}

function WysokoscBelki({ h, wSkali, x, y }: { h: number; wSkali: boolean; x: number; y: number }) {
  return (
    <text className={css.wysokosc} x={x} textAnchor="end" y={wSkali ? y + 4 : y - 7}>
      <tspan>h {liczba(h, 'wymiar')}</tspan>
      {wSkali ? null : <><tspan x={x} dy={12}>nie w</tspan><tspan x={x} dy={11}>skali</tspan></>}
    </text>
  );
}

interface PropsOkna {
  otwarte: boolean;
  podpora: Podpora | null;
  litera: string;
  mozeUsunac: boolean;
  kotwica: () => Element | null;
  onZamknij: () => void;
  onUsun: (id: string) => void;
}

function OknoPodpory({ otwarte, podpora, litera, mozeUsunac, kotwica, onZamknij, onUsun }: PropsOkna) {
  const okno = useRef<HTMLDivElement>(null);
  return (
    <Popover.Root open={otwarte && podpora !== null} onOpenChange={(nowe) => !nowe && onZamknij()}>
      <Popover.Portal>
        <Popover.Positioner className={css.warstwaOkna} anchor={kotwica} sideOffset={8} collisionPadding={8}>
          <Popover.Popup ref={okno} className={css.okno} initialFocus={okno} finalFocus={false}>
            <Popover.Title className={css.tytulOkna}>Podpora {litera}</Popover.Title>
            {podpora ? (
              <div className={css.trescOkna}>
                <Segmenty
                  nazwa="Rodzaj podpory" wartosc={podpora.rodzaj}
                  opcje={[{ wartosc: 'przegubowa', etykieta: 'Przegub' }, { wartosc: 'utwierdzenie', etykieta: 'Utwierdzenie' }]}
                  onZmiana={(rodzaj) => zmienProjekt((p) => zmienPodpore(p, podpora.id, rodzaj))}
                />
                {mozeUsunac ? <Przycisk ikona="Usuń podporę" wariant="cichy" onClick={() => onUsun(podpora.id)}><Trash2 size={15} aria-hidden /></Przycisk> : null}
              </div>
            ) : null}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
