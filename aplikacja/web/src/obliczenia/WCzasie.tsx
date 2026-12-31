/** Ugięcie jednej części belki od chwili obciążenia do 50 lat. Prawdziwej belki nikt nie zna dokładnie, więc rysujemy zakres, a nie samą linię. */
import { useState } from 'react';
import type { CzescWCzasie } from '@strzemie/silnik';
import { Info } from 'lucide-react';
import { zapis } from '../format.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import suwakCss from '../scena/odtwarzacz.module.css';
import { useProjekt } from '../stan/projekt.ts';
import { PISMO } from '../ui/etykiety.ts';
import { Przycisk } from '../ui/index.tsx';
import { usePraca } from '../uniesie/usePraca.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import { poPorazce } from '../stan/porazka.ts';
import { miejsceNaOsi, najblizszaChwila, PODZIALKI_CZASU, poCzasie, wMilimetrach, zdanieChwili } from './w-czasie.ts';
import { Tekst } from './Tekst.tsx';
import css from './w-czasie.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

const LEWY = 40;
const PRAWY = 12;
const GORA = 8;
const DOL = 24;
const WYSOKOSC = 200;
/** Połowa gałki suwaka, px. O tyle suwak wystaje poza oś, żeby środek gałki stał dokładnie nad swoją chwilą. */
const GALKA = 8;
/** Dalsza granica nic już nie mówi, a spłaszczyłaby zakres do kreski. Zostaje po niej sam podpis. */
const NAJDALEJ = 2.5;

/** `numer` jak w `sgu-ugiecie-1`. */
export function WCzasie({ numer }: { numer: number }) {
  const projekt = useProjekt((s) => s.projekt);
  const gotowe = usePraca('wCzasie', projekt);
  const [ref, szerokosc] = useSzerokosc(600);
  const [zalozenia, pokazZalozenia] = useState(false);
  const czesc = gotowe?.wynik?.czesci.find((c) => c.numer === numer);
  return (
    <div ref={ref} className={css.wCzasie} style={{ minHeight: WYSOKOSC }}>
      {gotowe?.wynik && czesc ? (
        <>
          <Przebieg czasy={gotowe.wynik.czasy} czesc={czesc} szerokosc={szerokosc} />
          <p className={css.dopisek}>Po roku rachunek jest blisko pomiarów, a zaraz po obciążeniu podaje średnio o połowę za dużo.</p>
          <Przycisk znak={Info} aria-expanded={zalozenia} onClick={() => pokazZalozenia(!zalozenia)}>Jak to liczymy</Przycisk>
          {zalozenia ? <ul className={css.zalozenia}>{gotowe.wynik.zalozenia.map((z) => <li key={z}><Tekst>{z}</Tekst></li>)}</ul> : null}
        </>
      ) : gotowe ? <p>{gotowe.nieudane ? `Nie udało się policzyć ugięcia w czasie. ${poPorazce(gotowe.nieudane, 'Każda zmiana belki liczy je od nowa.')}` : 'Tego ugięcia nie da się policzyć.'}</p> : null}
    </div>
  );
}

function Przebieg({ czasy, czesc, szerokosc }: { czasy: readonly number[]; czesc: CzescWCzasie; szerokosc: number }) {
  // Na końcu stoi ta sama liczba, którą porównuje z granicą warunek powyżej.
  const [wybrana, wybierz] = useState(czasy.length - 1);
  const { granica } = czesc;
  const w = Math.max(szerokosc - LEWY - PRAWY, 10);
  const h = WYSOKOSC - GORA - DOL;
  const najwieksze = Math.max(...czesc.do);
  const widacGranice = granica <= NAJDALEJ * najwieksze;
  const zakres = ladnyZakres(Math.min(...czesc.od), Math.max(najwieksze, widacGranice ? granica : 0), 3);
  const px = (dni: number) => LEWY + miejsceNaOsi(dni) * w;
  // Ugięcie rośnie w dół, tak jak ugina się belka i jak na wykresie wzdłuż niej.
  const py = (mm: number) => GORA + ((mm - zakres.min) / (zakres.max - zakres.min)) * h;
  const punkty = (t: readonly number[]) => t.map((v, i) => `${zKropka(px(czasy[i]!))},${zKropka(py(v))}`);
  const zdanie = zdanieChwili(czasy, czesc, wybrana);
  const n = czasy.length - 1;
  return (
    <>
      <p data-zle={czesc.w[wybrana]! > granica || undefined}>{zdanie}</p>
      <div className={suwakCss.suwak} style={{ marginLeft: LEWY - GALKA, marginRight: PRAWY - GALKA }}>
        <input
          type="range" min={0} max={1000} step={1} value={Math.round(1000 * miejsceNaOsi(czasy[wybrana]!))} aria-label="Czas od obciążenia" aria-valuetext={zdanie}
          onChange={(e) => wybierz(najblizszaChwila(czasy, Number(e.target.value) / 1000))}
          onKeyDown={(e) => {
            const kierunek = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
            if (!kierunek) return;
            e.preventDefault();
            wybierz((i) => Math.min(Math.max(i + kierunek, 0), n));
          }}
        />
      </div>
      <svg
        width={szerokosc} height={WYSOKOSC} role="img" className={css.wykres}
        aria-label={`Ugięcie w czasie. ${zdanieChwili(czasy, czesc, 0)}. ${zdanieChwili(czasy, czesc, n)}. Granica ${wMilimetrach(granica)}\u202fmm.`}
      >
        <polygon className={css.zakres} points={[...punkty(czesc.od), ...punkty(czesc.do).reverse()].join(' ')} />
        {podzialki(zakres).map((v) => (
          <g key={v}>
            <line className={v === 0 ? css.zero : css.siatka} x1={LEWY} x2={LEWY + w} y1={py(v)} y2={py(v)} />
            <text x={LEWY - 8} y={py(v) + PISMO / 3} textAnchor="end">{zapis(v, v % 1 ? 1 : 0)}{v === 0 ? '\u202fmm' : ''}</text>
          </g>
        ))}
        {PODZIALKI_CZASU.filter((p) => w >= 420 || p.zawsze).map(({ dni, nazwa }) => (
          <text key={dni} x={px(dni)} y={WYSOKOSC - 6} textAnchor={dni === 0 ? 'start' : dni === czasy[n] ? 'end' : 'middle'}>{nazwa}</text>
        ))}
        <polyline className={css.linia} points={punkty(czesc.w).join(' ')} />
        {widacGranice ? <line className={css.granica} x1={LEWY} x2={LEWY + w} y1={py(granica)} y2={py(granica)} /> : null}
        <text x={LEWY + 4} y={widacGranice ? py(granica) - 5 : GORA + h - 6}>granica {wMilimetrach(granica)}{'\u202f'}mm{widacGranice ? '' : ', dużo niżej'}</text>
        <line className={css.teraz} x1={px(czasy[wybrana]!)} x2={px(czasy[wybrana]!)} y1={GORA} y2={GORA + h} />
        <circle className={css.punkt} cx={px(czasy[wybrana]!)} cy={py(czesc.w[wybrana]!)} r={4}><title>{poCzasie(czasy[wybrana]!)}</title></circle>
      </svg>
    </>
  );
}
