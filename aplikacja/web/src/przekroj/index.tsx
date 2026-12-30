/** Przekrój belki w miejscu wspólnego kursora: rysunek, siły obok nośności i naprężenia w prętach. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pin, PinOff } from 'lucide-react';
import type { Projekt, StanPrzekroju, Tablica, Uwaga } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { useAnaliza, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { przypnijX, useWidok, zaznacz } from '../stan/widok.ts';
import { PoleLiczbowe, Przycisk } from '../ui/index.tsx';
import { Dymki, utworzUchwyt } from './Dymki.tsx';
import { czytnik, maMoment, silyWMiejscu, strefaStrzemion, wierszePretow, wytrzymalosci as policzWytrzymalosci } from './odczyt.ts';
import Rysunek from './Rysunek.tsx';
import { TabelaPretow, TabelaSil } from './Tabele.tsx';
import { zapiszRysunek, type Format } from './zapisz.ts';
import css from './przekroj.module.css';

export default function Przekroj() {
  const wynik = useAnaliza();
  const przekroj = usePrzekroj();
  const x = useXPrzekroju();
  const projekt = useProjekt((s) => s.projekt);
  const stan = useWidok((s) => s.stan);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const [wskazany, ustawWskazany] = useState<string | null>(null);
  const [uchwyt] = useState(utworzUchwyt);
  const [ramka, szerokosc] = useSzerokosc(308);
  const rysunek = useRef<SVGSVGElement>(null);

  const wytrzymalosci = useMemo(() => policzWytrzymalosci(projekt, stan), [projekt, stan]);
  const krzywizna = wynik.ok ? wynik.analiza.stany[stan].krzywizna : null;
  const krzywiznaMax = useMemo(() => najwiekszaBezwzgledna(krzywizna), [krzywizna]);
  const wiersze = wierszePretow(projekt, przekroj, x);
  const strefa = strefaStrzemion(projekt, x);
  const zaznaczonaGrupa = zaznaczenie?.rodzaj === 'prety' ? zaznaczenie.id : null;

  const zapisz = (format: Format) => {
    const podpis = `${opisKsztaltu(projekt)}, x = ${zJednostka(x, 'polozenie')}${przekroj ? `, M = ${zJednostka(przekroj.M, 'moment')}` : ''}`;
    void zapiszRysunek(rysunek.current!, podpis, `przekroj-x-${x.toFixed(2).replace('.', ',')}-m`, format);
  };

  return (
    <div className={css.ramka}><div className={css.panel}>
      <h2 className="tylko-czytnik">Przekrój</h2>
      <Sterowanie x={x} L={projekt.belka.dlugosc} policzona={wynik.ok} />
      <div className={css.czescRysunku}>
        <div ref={ramka}>
          <Rysunek
            ref={rysunek}
            szerokosc={szerokosc}
            opis={`Rysunek przekroju. ${opisKsztaltu(projekt)}, x = ${zJednostka(x, 'polozenie')}`}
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
          />
        </div>
        {przekroj ? <StanBetonu przekroj={przekroj} /> : null}
      </div>
      {wynik.ok ? (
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
        </div>
      ) : <BrakWyniku uwagi={wynik.uwagi} />}
      <div className={css.zapis}>
        <span>Zapisz rysunek</span>
        <Przycisk wariant="cichy" onClick={() => zapisz('svg')}>SVG</Przycisk>
        <Przycisk wariant="cichy" onClick={() => zapisz('png')}>PNG</Przycisk>
      </div>
      <Dymki uchwyt={uchwyt} />
    </div></div>
  );
}

const zaznaczPrety = (id: string): void => zaznacz({ rodzaj: 'prety', id });
const zaznaczStrzemiona = (id: string): void => zaznacz({ rodzaj: 'strzemiona', id });

function Sterowanie({ x, L, policzona }: { x: number; L: number; policzona: boolean }) {
  const przypiety = useWidok((s) => s.xPrzypiety !== null);
  const podglad = useWidok((s) => s.x !== null);
  return (
    <div className={css.sterowanie}>
      <PoleLiczbowe
        etykieta="Przekrój w x"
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
      <Przycisk
        ikona={przypiety ? 'Odepnij przekrój' : 'Przypnij przekrój w tym miejscu'}
        wariant={przypiety ? 'glowny' : 'zwykly'}
        aria-pressed={przypiety}
        onClick={() => przypnijX(przypiety ? null : x)}
      >
        {przypiety ? <PinOff size={15} aria-hidden /> : <Pin size={15} aria-hidden />}
      </Przycisk>
      <p className={css.skad}>
        {podglad ? 'Miejsce pod kursorem' : przypiety ? 'Przypięty, nie rusza się przy zmianie obciążeń' : policzona ? 'Najbardziej wytężone miejsce belki' : 'Środek belki'}
      </p>
    </div>
  );
}

function StanBetonu({ przekroj }: { przekroj: StanPrzekroju }) {
  const { zarysowany, M } = przekroj;
  if (!maMoment(przekroj)) {
    return <p className={css.stanBetonu}><strong>Bez zginania.</strong> Moment jest tu zerowy, więc ani beton, ani pręty podłużne nie pracują.</p>;
  }
  return (
    <p className={css.stanBetonu}>
      <strong>{zarysowany ? 'Zarysowany.' : 'Niezarysowany.'}</strong>{' '}
      {zarysowany
        ? `Beton ${M < 0 ? 'powyżej' : 'poniżej'} osi obojętnej popękał i nie pracuje. Ciągną tylko pręty.`
        : 'Beton jeszcze nie pękł. Pracuje cały, także po stronie rozciąganej.'}
    </p>
  );
}

function BrakWyniku({ uwagi }: { uwagi: Uwaga[] }) {
  return (
    <div className={css.brakWyniku} role="status">
      <h3>Tej belki nie da się policzyć</h3>
      {uwagi.length > 0 ? <ul>{uwagi.map((u) => <li key={u.pole + u.tresc}>{u.tresc}</li>)}</ul> : <p>Sprawdź podpory i obciążenia.</p>}
    </div>
  );
}

const opisKsztaltu = ({ przekroj: p }: Projekt): string =>
  p.ksztalt === 'prostokat'
    ? `Przekrój ${liczba(p.b, 'wymiar')} × ${zJednostka(p.h, 'wymiar')}`
    : `Przekrój teowy ${liczba(p.bw, 'wymiar')} × ${zJednostka(p.h, 'wymiar')}, półka ${liczba(p.bf, 'wymiar')} × ${zJednostka(p.hf, 'wymiar')}`;

const najwiekszaBezwzgledna = (t: Tablica | null): number =>
  t?.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0) ?? 0;

function useSzerokosc(poczatkowa: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [szerokosc, ustaw] = useState(poczatkowa);
  useLayoutEffect(() => {
    const el = ref.current!;
    // Ukryty panel ma szerokość zero. Zostajemy wtedy przy ostatniej prawdziwej.
    const zmierz = () => ustaw((poprzednia) => el.clientWidth || poprzednia);
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return [ref, szerokosc] as const;
}
