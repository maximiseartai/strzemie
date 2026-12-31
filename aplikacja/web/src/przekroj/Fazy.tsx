/** Ten sam moment w przekroju bez rysy i z rysą: naprężenia na wspólnej skali, a pod nimi liczby. */
import { useId, useMemo, useRef, type Ref } from 'react';
import { fazyPrzekroju, geometriaPrzekroju, prawoStanu, silyWMiejscu, type Faza, type Fazy as ObieFazy, type Projekt, type StanPrzekroju } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { useAnaliza, usePrzekroj } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { wytrzymalosciStanu } from '../stan/wytrzymalosci.ts';
import { Przyciski, Pusto } from '../ui/index.tsx';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import { fazaTeraz, opisFazy, wierszeFaz, type NumerFazy } from './fazy.ts';
import { wierszePretow, zginanyUkosnie, type Wiersz } from './odczyt.ts';
import { useSzerokosc } from './szerokosc.ts';
import { obrysBetonu, poleWykresu, skalaWykresu, utworzUklad, type Kolumna, type Uklad } from './uklad.ts';
import type { Sposob } from '../druk/zapis.ts';
import { ZapisRysunku } from './ZapisRysunku.tsx';
import css from './przekroj.module.css';
import rdzen from './rdzen.module.css';
import wlasne from './fazy.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  uchwyt: UchwytDymkow;
  onZapisz: (svg: SVGSVGElement, sposob: Sposob) => void;
}

export default function Fazy(props: Props) {
  const wynik = useAnaliza();
  const przekroj = usePrzekroj();
  const stan = useWidok((s) => s.stan);
  const fazy = useMemo(() => {
    if (!wynik.ok || !przekroj) return null;
    const { model } = wynik;
    return fazyPrzekroju(model, silyWMiejscu(model, wynik.analiza.stany[stan], przekroj.x).sekcja, przekroj.M, prawoStanu(model, stan));
  }, [wynik, przekroj, stan]);
  if (!wynik.ok || !przekroj || !fazy) return <Pusto>Tej belki nie da się policzyć, więc nie ma w niej naprężeń.</Pusto>;
  if (zginanyUkosnie(przekroj) || Math.abs(przekroj.N ?? 0) >= 0.05) return <Pusto>Fazy porównujemy przy zginaniu w pionie, a na tę belkę działa w tym miejscu coś jeszcze.</Pusto>;
  if (!fazy.II) return <Pusto>Bez prętów nie ma fazy II, bo po pierwszej rysie belka od razu pęka.</Pusto>;

  const { fy } = wytrzymalosciStanu(wynik.model, stan, wynik.analiza.sytuacjaSgn);
  return <Porownanie {...props} przekroj={przekroj} fazy={fazy} faza2={fazy.II} teraz={fazaTeraz(fazy, przekroj.zarysowany, fy)} />;
}

function Porownanie({ uchwyt, onZapisz, przekroj, fazy, faza2, teraz }: Props & { przekroj: StanPrzekroju; fazy: ObieFazy; faza2: Faza; teraz: NumerFazy }) {
  const projekt = useProjekt((s) => s.projekt);
  const [ramka, szerokosc] = useSzerokosc(312);
  const rysunek = useRef<SVGSVGElement>(null);
  const { poczatek, koniec } = opisFazy(Math.abs(przekroj.M), fazy.Mcr, teraz);
  const wyrozniona = (numer: NumerFazy) => (numer === teraz ? wlasne.teraz : undefined);
  return (
    <>
      <div ref={ramka} className={css.czescRysunku}>
        <RysunekFaz ref={rysunek} projekt={projekt} fazy={fazy} faza2={faza2} prety={wierszePretow(projekt, przekroj, przekroj.x)} teraz={teraz} szerokosc={szerokosc} uchwyt={uchwyt} />
        <p className={rdzen.zdanie}>
          {poczatek}
          <span className={wlasne.razem}><Pojecie wTekscie uchwyt={uchwyt} tytul="Moment rysujący" tresc="Przy tym momencie rozciągany beton osiąga swoją wytrzymałość i pojawia się pierwsza rysa.">M<sub>cr</sub></Pojecie> = {zJednostka(fazy.Mcr, 'moment')}</span>{koniec}
        </p>
        <table className={`${css.tabela} ${rdzen.tabela}`}>
          <caption className="tylko-czytnik">Przekrój w fazie I i II</caption>
          <thead>
            <tr><th scope="col"><span className="tylko-czytnik">Wielkość</span></th><th scope="col" className={wyrozniona(1)}>faza I</th><th scope="col" className={wyrozniona(2)}>faza II</th></tr>
          </thead>
          <tbody>
            {wierszeFaz(fazy).map(({ nazwa, symbol: [litera, indeks], jednostka, opis, I, II }) => (
              <tr key={nazwa}>
                <th scope="row">{nazwa} <Pojecie wTekscie uchwyt={uchwyt} tytul={nazwa} tresc={opis}>{litera}{indeks ? <sub>{indeks}</sub> : null}</Pojecie>, <span className={css.cichy}>{jednostka}</span></th>
                <td className={wyrozniona(1)}>{I}</td>
                <td className={wyrozniona(2)}>{II}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Przyciski><ZapisRysunku onZapisz={(sposob) => onZapisz(wymagane(rysunek.current, 'rysunek'), sposob)} /></Przyciski>
    </>
  );
}

function RysunekFaz({ ref, projekt, fazy, faza2, prety, teraz, szerokosc, uchwyt }: {
  ref: Ref<SVGSVGElement>; projekt: Projekt; fazy: ObieFazy; faza2: Faza; prety: readonly Wiersz[]; teraz: NumerFazy; szerokosc: number; uchwyt: UchwytDymkow;
}) {
  const id = useId();
  const u = utworzUklad(projekt.przekroj, szerokosc, 'naprezenia');
  const { h } = useMemo(() => geometriaPrzekroju(projekt.przekroj), [projekt.przekroj]);
  const obrys = obrysBetonu(projekt.przekroj, u);
  const { I } = fazy;
  // Obie fazy mają jedną skalę dla betonu i jedną dla stali, więc widać, o ile rosną naprężenia.
  const beton = Math.max(-I.sigmaC, I.sigmaCt, -faza2.sigmaC);
  const stal = Math.max(...prety.flatMap((w) => [I, faza2].map((f) => Math.abs(f.stal(w.y)))));
  const lewa = u.z(0) - u.polSrodnika;
  const os = (f: Faza, k: Kolumna) => <line x1={lewa - 4} x2={k.do} y1={u.y(f.yOsi)} y2={u.y(f.yOsi)} className={css.os} />;
  const rozciaganaGora = fazy.rozciagana === 'gora';
  const [yI, yII] = [u.y(I.yOsi), u.y(faza2.yOsi)];
  // Przekrój wygląda tak, jak jest naprawdę: przed rysą pracuje cały, a po niej tylko beton za osią obojętną.
  const osTeraz = teraz === 1 ? yI : yII;
  const [nad, pod] = [{ y: u.gora, height: osTeraz - u.gora }, { y: osTeraz, height: u.dol - osTeraz }];
  const [sciskany, rozciagany] = rozciaganaGora ? [pod, nad] : [nad, pod];
  return (
    <svg ref={ref} className={css.rysunek} width={szerokosc} height={u.dol + 20} role="group" aria-label={`Faza I i II. Oś obojętna podnosi się z ${zJednostka(I.x, 'wymiar')} do ${zJednostka(faza2.x, 'wymiar')} od ściskanej krawędzi.`}>
      <defs>
        <clipPath id={`${id}-obrys`}><path d={obrys} /></clipPath>
        <pattern id={`${id}-kreski`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="5" className={css.kreska} /></pattern>
      </defs>
      <g clipPath={`url(#${id}-obrys)`}>
        <rect x="0" width={u.przekroj.do} {...sciskany} className={css.strefaSciskana} />
        <rect x="0" width={u.przekroj.do} {...rozciagany} className={teraz === 1 ? css.strefaRozciagana : css.betonPekniety} />
        {teraz === 1 ? null : <rect x="0" width={u.przekroj.do} {...rozciagany} fill={`url(#${id}-kreski)`} />}
      </g>
      <path d={obrys} className={css.obrys} />
      {prety.map((w) => w.prety.filter((p) => !u.urwana || Math.abs(p.z * u.skala) < u.polPolki)
        .map((p) => <circle key={`${w.klucz}:${p.z}`} cx={u.z(p.z)} cy={u.y(p.y)} r={Math.max((w.srednica * u.skala) / 2, 1.5)} className={css.pretTlo} />))}
      <Wykres u={u} k={u.sigma} faza={I} h={h} beton={beton} stal={stal} prety={prety} uchwyt={uchwyt} tytul="Faza I" naglowek="faza I" teraz={teraz === 1} tresc="Beton jest jeszcze cały, więc pracuje na całej wysokości razem z prętami." />
      <Wykres u={u} k={u.tau} faza={faza2} h={h} beton={beton} stal={stal} prety={prety} uchwyt={uchwyt} tytul="Faza II" naglowek="faza II" teraz={teraz === 2} tresc="Rozciągany beton pękł i nic nie przenosi, więc całe rozciąganie bierze stal." />
      <Pojecie uchwyt={uchwyt} nazwa="osie obojętne w obu fazach" tytul="Oś obojętna" tresc="Po rysie przesuwa się ku ściskanej krawędzi, bo z dołu ubywa betonu, który ciągnął.">
        <rect x={lewa - 16} width={u.tau.do - lewa + 16} y={Math.min(yI, yII) - 5} height={Math.abs(yI - yII) + 10} className={css.pole} data-pomocnicze="" />
        {os(I, u.sigma)}
        {os(faza2, u.tau)}
      </Pojecie>
      <text x={lewa - 7} y={yI + 4} className={css.podpis} textAnchor="end">I</text>
      <text x={lewa - 7} y={yII + 4} className={css.podpis} textAnchor="end">II</text>
    </svg>
  );
}

/** Pole to beton, a poziome linie to pręty, tak samo jak w Naprężeniach. */
function Wykres({ u, k, faza, h, beton, stal, prety, uchwyt, tytul, tresc, naglowek, teraz }: {
  u: Uklad; k: Kolumna; faza: Faza; h: number; beton: number; stal: number; prety: readonly Wiersz[]; uchwyt: UchwytDymkow; tytul: string; tresc: string; naglowek: string; teraz: boolean;
}) {
  const wysokosci = [...new Set([0, faza.yOsi, h])].sort((a, b) => a - b);
  const { zero, px } = skalaWykresu(k, { ulamekZera: 0.5, sciskanie: beton, rozciaganie: beton });
  const pxStali = skalaWykresu(k, { ulamekZera: 0.5, sciskanie: stal, rozciaganie: stal }).px;
  const punkty = wysokosci.map((y) => ({ y, v: faza.beton(y) }));
  return (
    <>
      <Pojecie uchwyt={uchwyt} tytul={tytul} tresc={tresc}>
        <rect x={k.od} width={k.do - k.od} y="0" height="18" className={css.pole} data-pomocnicze="" />
        <text x={(k.od + k.do) / 2} y="12" className={`${css.objasniony} ${teraz ? wlasne.teraz : ''}`} textAnchor="middle">{naglowek}</text>
      </Pojecie>
      <path d={poleWykresu(punkty, u, zero, px, -1)} className={css.poleSciskania} />
      <path d={poleWykresu(punkty, u, zero, px, 1)} className={css.poleRozciagania} />
      <line x1={zero} x2={zero} y1={u.gora} y2={u.dol} className={css.zero} />
      {prety.map((w) => {
        const sigma = faza.stal(w.y);
        return sigma === 0 ? null : <line key={w.klucz} x1={zero} x2={zero + sigma * pxStali} y1={u.y(w.y)} y2={u.y(w.y)} className={sigma < 0 ? css.stalSciskana : css.stalRozciagana} />;
      })}
    </>
  );
}
