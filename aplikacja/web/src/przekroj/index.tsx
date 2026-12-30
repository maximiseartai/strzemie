/** Przekrój belki w miejscu wspólnego kursora: naprężenia, a w pożarze temperatura. Najpierw sam rysunek, tabele i zapis pod „Szczegóły”. */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Projekt, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import PrzekrojWPozarze from '../pozar/index.tsx';
import { useOgien } from '../pozar/stan.ts';
import { useAnaliza, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzElement, useWidok } from '../stan/widok.ts';
import { wytrzymalosciStanu } from '../stan/wytrzymalosci.ts';
import { PoleLiczbowe, Przycisk, Segmenty } from '../ui/index.tsx';
import { Dymki, utworzUchwyt, type UchwytDymkow } from './Dymki.tsx';
import { coIstotne, czytnik, maMoment, silyWMiejscu, strefaStrzemion, strefaWMiejscu, udzialV, zginanyUkosnie, wierszePretow } from './odczyt.ts';
import Rdzen from './Rdzen.tsx';
import Rysunek from './Rysunek.tsx';
import Skrecanie from './Skrecanie.tsx';
import { TabelaPretow, TabelaSil, TabelaStrefy } from './Tabele.tsx';
import { nazwaKsztaltu, wymiaryZewnetrzne } from './nazwa.ts';
import { useSzerokosc } from './szerokosc.ts';
import { KrzywaNosnosci, nosnoscUkosna } from './Ukosnie.tsx';
import { zapiszRysunek, type Format } from './zapisz.ts';
import css from './przekroj.module.css';

export default function Przekroj() {
  const wynik = useAnaliza();
  const ogien = useOgien();
  const x = useXPrzekroju();
  const projekt = useProjekt((s) => s.projekt);
  const L = projekt.belka.dlugosc;
  const [rdzen, pokazRdzen] = useState(false);
  const [uchwyt] = useState(utworzUchwyt);
  const pozar = wynik.ok ? wynik.analiza.pozar : null;
  return (
    <div className={css.ramka}><div className={css.panel}>
      <h2 className="tylko-czytnik">Przekrój</h2>
      <Sterowanie x={x} L={L}>
        {pozar ? (
          <Segmenty
            nazwa="Co pokazuje przekrój" wartosc={ogien ? 'pozar' : 'naprezenia'} opcje={[{ wartosc: 'naprezenia', etykieta: 'Naprężenia' }, { wartosc: 'pozar', etykieta: 'Pożar' }]}
            onZmiana={(v) => useWidok.setState(v === 'pozar' ? { mapa: 'temperatura', ciecie: true } : { mapa: 'wytezenie' })}
          />
        ) : null}
      </Sterowanie>
      {wynik.ok && ogien ? <PrzekrojWPozarze model={wynik.model} pozar={ogien} x={x} ciecie={<Ciecie />} />
        : rdzen ? <Rdzen uchwyt={uchwyt} onZamknij={() => pokazRdzen(false)} onZapisz={(svg, format) => void zapiszRysunek(svg, `${opisKsztaltu(projekt)}, rdzeń`, 'rdzen-przekroju', format)} />
          : <Naprezenia uchwyt={uchwyt} onRdzen={() => pokazRdzen(true)} />}
      <Dymki uchwyt={uchwyt} />
    </div></div>
  );
}

function Naprezenia({ uchwyt, onRdzen }: { uchwyt: UchwytDymkow; onRdzen: () => void }) {
  const wynik = useAnaliza();
  const przekroj = usePrzekroj();
  const x = useXPrzekroju();
  const projekt = useProjekt((s) => s.projekt);
  const stan = useWidok((s) => s.stan);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const [szczegoly, pokazSzczegoly] = useState(false);
  const [wskazany, ustawWskazany] = useState<string | null>(null);
  const [ramka, szerokosc] = useSzerokosc(312);
  const rysunek = useRef<SVGSVGElement>(null);

  const wytrzymalosci = useMemo(() => (wynik.ok ? wytrzymalosciStanu(wynik.model, stan, wynik.analiza.sytuacjaSgn) : null), [wynik, stan]);
  const krzywizna = wynik.ok ? wynik.analiza.stany[stan].krzywizna : null;
  const krzywiznaMax = useMemo(() => najwiekszaBezwzgledna(krzywizna), [krzywizna]);
  const wiersze = wierszePretow(projekt, przekroj, x);
  const strefa = strefaStrzemion(projekt, x);
  const istotne = wynik.ok ? coIstotne(wynik.analiza, x) : null;
  const skrecany = wynik.ok && przekroj !== null && przekroj.tau.skrecanie.length > 0 && (szczegoly || istotne!.skrecanie);
  const krzywa = wynik.ok && szczegoly && zginanyUkosnie(przekroj) ? nosnoscUkosna(wynik.analiza, wynik.model.sekcjaStacji, x, wynik.analiza.wytezenia.zginanie) : null;
  const sciskana = useMemo(() => (wynik.ok && szczegoly ? strefaWMiejscu(wynik.model, wynik.analiza, przekroj, x) : null), [wynik, szczegoly, przekroj, x]);
  const zaznaczonaGrupa = zaznaczenie?.rodzaj === 'prety' ? zaznaczenie.id : null;

  const zapisz = (format: Format) => {
    const podpis = `${opisKsztaltu(projekt)}, x = ${zJednostka(x, 'polozenie')}${przekroj ? `, M = ${zJednostka(przekroj.M, 'moment')}` : ''}`;
    void zapiszRysunek(rysunek.current!, podpis, `przekroj-x-${x.toFixed(2).replace('.', ',')}-m`, format);
  };

  return (
    <>
      <div ref={ramka} className={css.czescRysunku}>
        <Rysunek
          ref={rysunek}
          szerokosc={szerokosc}
          opis={`Rysunek przekroju. ${opisKsztaltu(projekt)}, x = ${zJednostka(x, 'polozenie')}${przekroj ? `, ${stanBetonu(przekroj)}` : ''}`}
          projekt={projekt}
          przekroj={przekroj}
          wiersze={wiersze}
          strefa={strefa}
          wytrzymalosci={wytrzymalosci}
          krzywiznaMax={krzywiznaMax}
          uchwyt={uchwyt}
          wskazany={wskazany}
          zaznaczonaGrupa={zaznaczonaGrupa}
          onWskaz={ustawWskazany}
          onZaznacz={zaznaczPrety}
          szczegoly={szczegoly}
          styczne={wynik.ok && (szczegoly || istotne!.scinanie) ? udzialV(wynik.analiza, stan, x) : null}
        />
        {skrecany ? <Skrecanie szerokosc={szerokosc} projekt={projekt} tau={przekroj.tau} x={x} stacje={wynik.analiza.x} kat={wynik.analiza.stany[stan].katSkrecenia} uchwyt={uchwyt} /> : null}
        {krzywa ? <KrzywaNosnosci dane={krzywa} szerokosc={szerokosc} uchwyt={uchwyt} /> : null}
      </div>
      <div className={css.przyciski}>
        <Ciecie />
        {wynik.ok ? <Przycisk aria-expanded={szczegoly} onClick={() => pokazSzczegoly(!szczegoly)}>{szczegoly ? 'Mniej' : 'Szczegóły'}</Przycisk> : null}
        <Przycisk onClick={onRdzen}>Rdzeń</Przycisk>
      </div>
      {wynik.ok && wytrzymalosci && szczegoly ? (
        <div className={css.tabele}>
          <TabelaSil sily={silyWMiejscu(wynik.analiza, stan, x)} stan={stan} uchwyt={uchwyt} />
          <TabelaPretow
            wiersze={wiersze}
            strefa={strefa}
            sigmaStrzemion={czytnik(wynik.analiza.x, x, wynik.analiza.wytezenia.scinanie)(wynik.analiza.stany[stan].sigmaStrzemion)}
            wytrzymalosci={wytrzymalosci}
            stan={stan}
            uchwyt={uchwyt}
            wskazany={wskazany}
            zaznaczonaGrupa={zaznaczonaGrupa}
            zaznaczonaStrefa={zaznaczenie?.rodzaj === 'strzemiona' ? zaznaczenie.id : null}
            onWskaz={ustawWskazany}
            onZaznacz={zaznaczPrety}
            onZaznaczStrefe={zaznaczStrzemiona}
          />
          {sciskana ? <TabelaStrefy strefa={sciskana} uchwyt={uchwyt} /> : null}
        </div>
      ) : null}
      {szczegoly ? (
        <div className={css.przyciski}>
          <Przycisk onClick={() => zapisz('svg')}>Zapisz SVG</Przycisk>
          <Przycisk onClick={() => zapisz('png')}>Zapisz PNG</Przycisk>
        </div>
      ) : null}
    </>
  );
}

const zaznaczPrety = (id: string): void => otworzElement({ rodzaj: 'prety', id });
const zaznaczStrzemiona = (id: string): void => otworzElement({ rodzaj: 'strzemiona', id });

/** Pokazuje naprężenia wewnątrz bryły. Ma sens tylko tam, gdzie bryłę widać. */
function Ciecie() {
  const ciecie = useWidok((s) => s.ciecie);
  const naBryle = useWidok((s) => s.widok === '3d');
  if (!naBryle) return null;
  return <Przycisk aria-pressed={ciecie} onClick={() => useWidok.setState({ ciecie: !ciecie })}>{ciecie ? 'Złóż belkę' : 'Przetnij belkę'}</Przycisk>;
}

function Sterowanie({ x, L, children }: { x: number; L: number; children: ReactNode }) {
  return (
    <div className={css.sterowanie}>
      <PoleLiczbowe
        etykieta="Przekrój w"
        jednostka="m"
        wartosc={x}
        onZmiana={(v) => useWidok.setState({ x: null, xPrzypiety: v })}
        krok={0.05}
        krokMaly={0.01}
        krokDuzy={0.5}
        min={0}
        max={L}
        miejsca={2}
        stale
      />
      {children}
    </div>
  );
}

const stanBetonu = (p: StanPrzekroju): string => (!maMoment(p) ? 'bez zginania' : p.zarysowany ? 'zarysowany' : 'niezarysowany');

const opisKsztaltu = ({ przekroj: p }: Projekt): string =>
  p.ksztalt === 'prostokat'
    ? `Przekrój ${liczba(p.b, 'wymiar')} × ${zJednostka(p.h, 'wymiar')}`
    : p.ksztalt === 'teowy'
      ? `Przekrój teowy ${liczba(p.bw, 'wymiar')} × ${zJednostka(p.h, 'wymiar')}, półka ${liczba(p.bf, 'wymiar')} × ${zJednostka(p.hf, 'wymiar')}`
      : `Przekrój ${nazwaKsztaltu(p)} ${wymiaryZewnetrzne(p)}`;

const najwiekszaBezwzgledna = (t: Tablica | null): number =>
  t?.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0) ?? 0;
