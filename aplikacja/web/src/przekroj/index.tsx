/** Przekrój belki w miejscu wspólnego kursora. Lista nad rysunkiem wybiera, na co patrzymy: naprężenia, jeden punkt, obie fazy, rdzeń albo pożar. */
import { useMemo, useRef, useState } from 'react';
import { Crosshair, Flame, Scissors, Table2 } from 'lucide-react';
import { przekrojW, type MaterialPrzekroju, type Projekt, type StanPrzekroju, type Tablica } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import PrzekrojWPozarze from '../pozar/index.tsx';
import { useOgien } from '../pozar/stan.ts';
import { useAnaliza, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzElement, useWidok } from '../stan/widok.ts';
import { wytrzymalosciStanu } from '../stan/wytrzymalosci.ts';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor, type OpcjaWyboru } from '../ui/index.tsx';
import { ZnakPrzekroju, ZnakRdzenia, ZnakRys } from '../ui/znaki.tsx';
import { Dymki, utworzUchwyt, type UchwytDymkow } from './Dymki.tsx';
import { coIstotne, czytnik, maMoment, silyWMiejscu, strefaStrzemion, strefaWMiejscu, udzialV, zginanyUkosnie, wierszePretow } from './odczyt.ts';
import Fazy from './Fazy.tsx';
import { WyborMaterialu, type ZCzego } from './Material.tsx';
import Punkt from './Punkt.tsx';
import Rdzen from './Rdzen.tsx';
import Rysunek from './Rysunek.tsx';
import Skrecanie from './Skrecanie.tsx';
import { TabelaPretow, TabelaSil, TabelaStrefy } from './Tabele.tsx';
import { nazwaKsztaltu, wymiaryZewnetrzne } from './nazwa.ts';
import { useSzerokosc } from './szerokosc.ts';
import { KrzywaNosnosci, nosnoscUkosna } from './Ukosnie.tsx';
import { oddajRysunek, type Sposob } from '../druk/zapis.ts';
import { ZapisRysunku } from './ZapisRysunku.tsx';
import css from './przekroj.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export default function Przekroj() {
  const wynik = useAnaliza();
  const ogien = useOgien();
  const x = useXPrzekroju();
  const projekt = useProjekt((s) => s.projekt);
  const L = projekt.belka.dlugosc;
  const [wybrany, wybierz] = useState<Exclude<Widok, 'pozar'>>('naprezenia');
  const [uchwyt] = useState(utworzUchwyt);
  const [material, wybierzMaterial] = useState<MaterialPrzekroju>('zelbet');
  const zCzego = { material, onMaterial: wybierzMaterial };
  const pozar = wynik.ok ? wynik.analiza.pozar : null;
  const zmien = (co: Widok) => {
    if (co !== 'pozar') wybierz(co);
    useWidok.setState((s) => (co === 'pozar' ? { mapa: 'temperatura', ciecie: true } : { mapa: s.mapa === 'temperatura' ? 'wytezenie' : s.mapa }));
  };
  const zapisz = (co: string) => (svg: SVGSVGElement, sposob: Sposob) => void oddajRysunek({ svg, naglowek: `${opisKsztaltu(projekt)}, ${co}`, plik: `${projekt.nazwa}, ${co}` }, sposob);
  return (
    <div className={css.ramka}><div className={css.panel}>
      <h2 className="tylko-czytnik">Przekrój</h2>
      <div className={css.sterowanie}>
        <Wybor<Widok> nazwa="Co pokazuje przekrój" wartosc={ogien ? 'pozar' : wybrany} opcje={pozar ? [...WIDOKI, POZAR] : WIDOKI} onZmiana={zmien} opisyPod />
        <PoleLiczbowe
          etykieta="Miejsce od lewej" jednostka="m" wartosc={x} onZmiana={(v) => useWidok.setState({ x: null, xPrzypiety: v })}
          krok={0.05} krokMaly={0.01} krokDuzy={0.5} min={0} max={L} miejsca={2} stale
        />
      </div>
      {wynik.ok && ogien ? <PrzekrojWPozarze model={wynik.model} pozar={ogien} x={x} ciecie={<Ciecie />} />
        : wybrany === 'naprezenia' ? <Naprezenia uchwyt={uchwyt} {...zCzego} />
          : wybrany === 'rdzen' ? <Rdzen uchwyt={uchwyt} onZapisz={zapisz('rdzeń przekroju')} />
            : wybrany === 'punkt' ? <Punkt uchwyt={uchwyt} {...zCzego} onZapisz={zapisz(`naprężenia główne, x = ${zJednostka(x, 'polozenie')}`)} />
              : <Fazy uchwyt={uchwyt} onZapisz={zapisz(`faza I i II, x = ${zJednostka(x, 'polozenie')}`)} />}
      <Dymki uchwyt={uchwyt} />
    </div></div>
  );
}

/** To, co można zobaczyć w przekroju, przełącza się zawsze w tym samym miejscu, nad rysunkiem. */
type Widok = 'naprezenia' | 'punkt' | 'fazy' | 'rdzen' | 'pozar';
const WIDOKI: readonly OpcjaWyboru<Widok>[] = [
  { wartosc: 'naprezenia', etykieta: 'Naprężenia', opis: 'W całym przekroju, takim, jaki jest teraz', znak: ZnakPrzekroju },
  { wartosc: 'punkt', etykieta: 'Naprężenia w punkcie', opis: 'Koło Mohra i to, którędy pójdzie rysa', znak: Crosshair },
  { wartosc: 'fazy', etykieta: 'Faza I i II', opis: 'Ten sam moment przed rysą i po niej', znak: ZnakRys },
  { wartosc: 'rdzen', etykieta: 'Rdzeń', opis: 'Gdzie siła ściska cały przekrój', znak: ZnakRdzenia },
];
const POZAR: OpcjaWyboru<Widok> = { wartosc: 'pozar', etykieta: 'Pożar', opis: 'Temperatura i nośność w ogniu', znak: Flame };

function Naprezenia({ uchwyt, material, onMaterial }: { uchwyt: UchwytDymkow } & ZCzego) {
  const wynik = useAnaliza();
  const zPretami = usePrzekroj();
  const x = useXPrzekroju();
  const projekt = useProjekt((s) => s.projekt);
  const stan = useWidok((s) => s.stan);
  const samBeton = material === 'beton';
  const przekroj = useMemo(() => (samBeton && wynik.ok ? przekrojW(wynik, stan, x, 'beton') : zPretami), [samBeton, wynik, stan, x, zPretami]);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const [szczegoly, pokazSzczegoly] = useState(false);
  const [wskazany, ustawWskazany] = useState<string | null>(null);
  const [ramka, szerokosc] = useSzerokosc(312);
  const rysunek = useRef<SVGSVGElement>(null);

  const wytrzymalosci = useMemo(() => (wynik.ok ? wytrzymalosciStanu(wynik.model, stan, wynik.analiza.sytuacjaSgn) : null), [wynik, stan]);
  const krzywizna = wynik.ok ? wynik.analiza.stany[stan].krzywizna : null;
  const krzywiznaMax = useMemo(() => najwiekszaBezwzgledna(krzywizna), [krzywizna]);
  const wiersze = wierszePretow(projekt, przekroj, x);
  const strefa = samBeton ? null : strefaStrzemion(projekt, x);
  const istotne = wynik.ok ? coIstotne(wynik.analiza, x) : null;
  const skrecany = wynik.ok && przekroj !== null && przekroj.tau.skrecanie.length > 0 && (szczegoly || istotne?.skrecanie === true);
  const krzywa = wynik.ok && szczegoly && zginanyUkosnie(przekroj) ? nosnoscUkosna(wynik.analiza, wynik.model.sekcjaStacji, x, wynik.analiza.wytezenia.zginanie) : null;
  const sciskana = useMemo(() => (wynik.ok && szczegoly && !samBeton ? strefaWMiejscu(wynik.model, wynik.analiza, przekroj, x) : null), [wynik, szczegoly, samBeton, przekroj, x]);
  const zaznaczonaGrupa = zaznaczenie?.rodzaj === 'prety' ? zaznaczenie.id : null;

  const zapisz = (sposob: Sposob) => {
    const miejsce = `x = ${zJednostka(x, 'polozenie')}`;
    void oddajRysunek({ svg: wymagane(rysunek.current, 'rysunek'), naglowek: `${opisKsztaltu(projekt)}, ${miejsce}${przekroj ? `, M = ${zJednostka(przekroj.M, 'moment')}` : ''}`, plik: `${projekt.nazwa}, przekrój w ${miejsce}` }, sposob);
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
          styczne={wynik.ok && (szczegoly || istotne?.scinanie === true) ? udzialV(wynik.analiza, stan, x) : null}
        />
        {skrecany ? <Skrecanie szerokosc={szerokosc} projekt={projekt} tau={przekroj.tau} x={x} stacje={wynik.analiza.x} kat={wynik.analiza.stany[stan].katSkrecenia} uchwyt={uchwyt} /> : null}
        {krzywa ? <KrzywaNosnosci dane={krzywa} szerokosc={szerokosc} uchwyt={uchwyt} /> : null}
      </div>
      <Przyciski>
        <Ciecie />
        {wynik.ok ? <Przycisk znak={Table2} aria-expanded={szczegoly} onClick={() => pokazSzczegoly(!szczegoly)}>Siły i pręty</Przycisk> : null}
        {szczegoly ? <ZapisRysunku onZapisz={zapisz} /> : null}
      </Przyciski>
      {wynik.ok && wytrzymalosci && szczegoly ? (
        <div className={css.tabele}>
          <WyborMaterialu material={material} onMaterial={onMaterial} />
          <TabelaSil sily={silyWMiejscu(wynik.analiza, stan, x)} stan={stan} uchwyt={uchwyt} />
          {samBeton ? null : <TabelaPretow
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
          />}
          {sciskana ? <TabelaStrefy strefa={sciskana} uchwyt={uchwyt} /> : null}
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
  return <Przycisk znak={Scissors} onClick={() => useWidok.setState({ ciecie: !ciecie })}>{ciecie ? 'Złóż belkę' : 'Przetnij belkę'}</Przycisk>;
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
