/** Rdzeń przekroju z klocków: siła do przesuwania i dwie drogi, którymi wyznacza się go na zajęciach. */
import { useMemo, useState, type ReactNode, type Ref } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';
import { krokiRdzenia, obrysObszaru, ramkaCalosci, rdzenPrzekroju, stanBezRozciagania, stanOdSily, type Kontur, type KrokRdzenia, type StanBezRozciagania, type PrzekrojKlockow, type PrzekrojSprezysty, type XY } from '@strzemie/silnik';
import { zapis } from '@strzemie/silnik/zapis';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { UchwytDymkow } from '../przekroj/Dymki.tsx';
import { RysunekRdzenia, type KsztaltRysunku } from '../przekroj/Rdzen.tsx';
import { mimosrodNaStart, opisMimosrodu, opisNaprezen, prostaWPolu, punktSilyNaPrzekroju, silaNaStart, type PoleRysunku } from '../przekroj/rdzen.ts';
import { PoleLiczbowe, Przycisk, Segmenty } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { cm } from './liczby.ts';
import { rzut, sciezka } from './rzut.ts';
import { useKlocki, zakonczGest, zmien } from './stan.ts';
import tabele from '../przekroj/przekroj.module.css';
import css from './klocki.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Przekrój postawiony spodem na zerze, bo tak rysuje go wspólny rysunek rdzenia. */
export function naZerze(p: PrzekrojKlockow): { ksztalt: KsztaltRysunku; sprezysty: PrzekrojSprezysty; kontury: Kontur[] } {
  const { x0, x1 } = ramkaCalosci(p.klocki);
  const ys = p.sprezysty.otoczka.map((q) => q.y);
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const obrys = obrysObszaru(p.obszar);

  return {
    kontury: obrys.map((k) => k.map((bok) => ({ a: { x: bok.a.x, y: bok.a.y - y0 }, b: { x: bok.b.x, y: bok.b.y - y0 }, ...(bok.luk && { luk: { ...bok.luk, s: { x: bok.luk.s.x, y: bok.luk.s.y - y0 } } }) }))),
    ksztalt: {
      h: y1 - y0, szerokoscCalkowita: { od: -x1, do: -x0 },
      sciezka: (r) => sciezka(obrys, rzut({ skala: r.skala, x0: r.z(0), y0: r.y(-y0), szer: 0, wys: 0 })),
    },
    sprezysty: { ...p.sprezysty, yc: p.y - y0, otoczka: p.sprezysty.otoczka.map((q) => ({ y: q.y - y0, z: q.z })) },
  };
}

/** Siła, którą ktoś ustawił, a zanim to zrobi, taka, która stoi w rdzeniu. */
function useProba(p: PrzekrojKlockow) {
  const proba = useKlocki((s) => s.przekroj.proba);
  const { ksztalt, sprezysty, kontury } = useMemo(() => naZerze(p), [p]);
  const rdzen = useMemo(() => rdzenPrzekroju(sprezysty), [sprezysty]);
  const { P, wBok, wGore } = proba ?? { P: silaNaStart(p.A), ...mimosrodNaStart(sprezysty, rdzen) };
  const e = { wBok, wGore };
  const punkt = punktSilyNaPrzekroju(sprezysty, e);
  const tylkoSciskanie = proba?.tylkoSciskanie ?? false;
  const sprezyscie = stanOdSily(sprezysty, -P * 1e3, punkt);

  if (!tylkoSciskanie) return { ksztalt, sprezysty, rdzen, P, e, tylkoSciskanie, stan: sprezyscie, zdanie: opisNaprezen(sprezyscie, Infinity) };

  const wynik = stanBezRozciagania(sprezysty, kontury, P * 1e3, punkt);

  return { ksztalt, sprezysty, rdzen, P, e, tylkoSciskanie, stan: wynik?.stan ?? { ...sprezyscie, sigma: () => 0, os: null, naroza: [], min: 0, max: 0 }, zdanie: opisDocisku(wynik) };
}

function opisDocisku(wynik: StanBezRozciagania | null): string {
  if (!wynik) return 'Siła wychodzi poza przekrój, więc nic jej nie zrównoważy.';

  const { stan, udzial } = wynik;
  const najwieksze = `Największe ściskanie to ${zapis(-stan.min, 2)} MPa.`;

  return udzial === 1 ? `Dociska cały przekrój. ${najwieksze}` : `Dociska ${zapis(100 * udzial, 1)}% przekroju, reszta się odrywa. ${najwieksze}`;
}

const PRACA = [{ wartosc: 'oba', etykieta: 'Ściskanie i rozciąganie' }, { wartosc: 'sciskanie', etykieta: 'Tylko ściskanie' }] as const;

const ustaw = (proba: { P: number; wBok: number; wGore: number; tylkoSciskanie: boolean }, gest: string | null) => zmien((p) => ({ ...p, proba }), gest);

export function SilaRdzenia({ p }: { p: PrzekrojKlockow }) {
  const { P, e, zdanie, tylkoSciskanie } = useProba(p);
  const pole = (nazwa: string, klucz: 'wBok' | 'wGore') => (
    <PoleLiczbowe etykieta={nazwa} jednostka="mm" wartosc={e[klucz]} onZmiana={(v) => ustaw({ P, ...e, tylkoSciskanie, [klucz]: v }, `proba:${klucz}`)} onKoniec={zakonczGest} krok={5} krokMaly={1} krokDuzy={50} miejsca={1} />
  );
  return (
    <div className={css.panel}>
      <p role="status">{zdanie}</p>
      <Segmenty nazwa="Co przenosi przekrój" wartosc={tylkoSciskanie ? 'sciskanie' : 'oba'} opcje={PRACA} onZmiana={(v) => ustaw({ P, ...e, tylkoSciskanie: v === 'sciskanie' }, null)} />
      <PoleLiczbowe etykieta="Siła ściskająca" jednostka="kN" wartosc={P} onZmiana={(v) => ustaw({ P: v, ...e, tylkoSciskanie }, 'proba:P')} onKoniec={zakonczGest} krok={50} min={0} miejsca={1} />
      {pole('Mimośród w górę', 'wGore')}
      {pole('Mimośród w bok', 'wBok')}
    </div>
  );
}

export type SposobRdzenia = 'naroza' | 'boki';
export interface KrokNaRysunku {
  sposob: SposobRdzenia;
  kroki: KrokRdzenia[];
  /** Ile kroków już widać. 0 = rysunek z siłą do przesuwania. */
  ile: number;
}

export function PlanszaRdzenia({ ref, p, szerokosc, wysokosc, uchwyt, krok }: { ref: Ref<SVGSVGElement>; p: PrzekrojKlockow; szerokosc: number; wysokosc: number; uchwyt: UchwytDymkow; krok: KrokNaRysunku }) {
  const { ksztalt, sprezysty, rdzen, P, e, stan, zdanie, tylkoSciskanie } = useProba(p);
  return (
    <div onPointerUp={zakonczGest}>
      <RysunekRdzenia
        ref={ref} geometria={ksztalt} p={sprezysty} rdzen={rdzen} szerokosc={szerokosc} najwyzej={wysokosc - 64} uchwyt={uchwyt} prety={null} osie
        proba={krok.ile > 0 ? null : { stan, e, rozciaga: false, tylkoSciskanie, onPrzesun: (nowy) => ustaw({ P, ...nowy, tylkoSciskanie }, 'proba:ruch') }}
        opis={krok.ile > 0 ? 'Rdzeń przekroju, kolejne kroki' : `Rdzeń przekroju. Siła ${opisMimosrodu(e)}. ${zdanie}`}
      >
        {krok.ile > 0 ? (pole) => <Kroki pole={pole} p={sprezysty} {...krok} /> : undefined}
      </RysunekRdzenia>
    </div>
  );
}

/** Osie obojętne z kroków, które już były, i ta z bieżącego. Przy sile w narożach same wycinają rdzeń. */
function Kroki({ pole, p, sposob, kroki, ile }: { pole: PoleRysunku; p: PrzekrojSprezysty } & KrokNaRysunku) {
  const [x0, y0] = [pole.z(p.zc), pole.y(p.yc)];
  const na = (q: XY) => ({ x: x0 + q.x * pole.skala, y: y0 - q.y * pole.skala });
  const os = ({ odcinki: { y, z } }: KrokRdzenia) => {
    // Punkt osi najbliższy środka i jej kierunek z odcinków na osiach.
    const [a, b] = [1 / y, 1 / z];
    const n2 = a * a + b * b;
    return n2 === 0 ? null : prostaWPolu(na({ x: a / n2, y: b / n2 }), (Math.atan2(a, b) * 180) / Math.PI, pole);
  };
  return (
    <g>
      {kroki.slice(0, ile).map((k, i) => {
        const teraz = i === ile - 1;
        const linia = os(k);
        const punkty = k.punkty.map(na);
        const [pierwszy, drugi] = punkty;

        return (
          <g key={i} className={teraz ? css.krokTeraz : css.krokBylo}>
            {linia ? <line x1={linia[0]} y1={linia[1]} x2={linia[2]} y2={linia[3]} /> : null}
            {teraz && sposob === 'boki' && punkty.length === 2 && pierwszy && drugi ? <path d={`M${pierwszy.x} ${pierwszy.y}L${drugi.x} ${drugi.y}`} className={css.bokTeraz} /> : null}
            {teraz && sposob === 'naroza' && pierwszy ? <circle cx={pierwszy.x} cy={pierwszy.y} r="6" className={css.srodek} /> : null}
            {k.wierzcholek ? <circle cx={na(k.wierzcholek).x} cy={na(k.wierzcholek).y} r={teraz ? 5 : 3} className={css.srodek} /> : null}
          </g>
        );
      })}
    </g>
  );
}

const SPOSOBY = [{ wartosc: 'naroza', etykieta: 'Siła w narożach' }, { wartosc: 'boki', etykieta: 'Oś wzdłuż boków' }] as const;
const OPISY: Record<SposobRdzenia, string> = {
  naroza: 'Siła staje po kolei w każdym narożu otoczki. Jej oś obojętna to jeden bok rdzenia.',
  boki: 'Oś obojętna leży po kolei wzdłuż każdego boku otoczki. Siła, która ją daje, stoi w wierzchołku rdzenia.',
};

/** Wzory w dowolnych osiach środkowych. Gdy przekrój ma oś symetrii, zostają te z podręcznika. */
function wzory(sposob: SposobRdzenia, ukosny: boolean): string {
  if (!ukosny) return sposob === 'naroza' ? String.raw`a_y = -\frac{i_z^2}{e_y},\quad a_z = -\frac{i_y^2}{e_z}` : String.raw`e_y = -\frac{i_z^2}{a_y},\quad e_z = -\frac{i_y^2}{a_z}`;
  return sposob === 'naroza'
    ? String.raw`a_y = -\frac{I_y I_z - I_{yz}^2}{A\,(I_y e_y - I_{yz} e_z)},\quad a_z = -\frac{I_y I_z - I_{yz}^2}{A\,(I_z e_z - I_{yz} e_y)}`
    : String.raw`e_y = -\frac{1}{A}\left(\frac{I_z}{a_y} + \frac{I_{yz}}{a_z}\right),\quad e_z = -\frac{1}{A}\left(\frac{I_{yz}}{a_y} + \frac{I_y}{a_z}\right)`;
}


const para = (q: XY): string => `(${cm(q.x)}; ${cm(q.y)})`;

/** Tabela kroków, taka jak w projekcie: współrzędne odcinkowe każdej osi i to, co z niej wynika. Wiersz pokazuje swój krok na rysunku. */
export function DrogaRdzenia({ p, krok, onSposob, onKrok }: { p: PrzekrojKlockow; krok: KrokNaRysunku; onSposob: (s: SposobRdzenia) => void; onKrok: (ile: number) => void }) {
  const { sposob, kroki, ile } = krok;
  const [naroza, luki] = [sposob === 'naroza', kroki.some((k) => k.luk)];
  const wiersz = (k: KrokRdzenia): ReactNode[] => [
    k.luk ? `łuk, środek ${para(wymagane(k.punkty[0], 'środek łuku'))}` : k.punkty.map(para).join(' do '), cm(k.odcinki.y), cm(k.odcinki.z), ...(k.wierzcholek ? [para(k.wierzcholek)] : []),
  ];
  return (
    <section className={css.wklad}>
      <h2>Rdzeń krok po kroku</h2>
      <div className={css.sposob}>
        <Segmenty nazwa="Sposób wyznaczania rdzenia" wartosc={sposob} opcje={SPOSOBY} onZmiana={onSposob} />
        <Przycisk znak={ile >= kroki.length ? RotateCcw : StepForward} onClick={() => onKrok(ile >= kroki.length ? 0 : ile + 1)}>{ile === 0 ? 'Pokaż pierwszy krok' : ile >= kroki.length ? 'Wróć do siły' : 'Następny krok'}</Przycisk>
      </div>
      <p>{OPISY[sposob]}{luki ? ' Na łuku kroków jest nieskończenie wiele, więc rdzeń ma tam krzywy brzeg.' : ''}</p>
      <Wzor tex={wzory(sposob, p.Ixy !== 0)} />
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Kroki wyznaczania rdzenia">
        <table className={tabele.tabela}>
          <thead>
            <tr>
              <th scope="col" className={css.lewa}>{naroza ? <>Siła w (e<sub>y</sub>; e<sub>z</sub>), cm</> : 'Bok od i do, cm'}</th>
              <th scope="col">a<sub>y</sub>, cm</th><th scope="col">a<sub>z</sub>, cm</th>{naroza ? null : <th scope="col">Wierzchołek (e<sub>y</sub>; e<sub>z</sub>), cm</th>}
            </tr>
          </thead>
          <tbody>
            {kroki.map((k, i) => {
              const [pierwsza, ...reszta] = wiersz(k);
              return (
                <tr key={i} className={tabele.wiersz} data-wskazany={i === ile - 1 || undefined} onClick={() => onKrok(i + 1)}>
                  <th scope="row"><Odnosnik aria-pressed={i === ile - 1}>{i + 1}. {pierwsza}</Odnosnik></th>
                  {reszta.map((t, j) => <td key={j}>{t}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Który krok widać. Zmiana przekroju zaczyna od nowa. */
export function useKroki(p: PrzekrojKlockow | null): { krok: KrokNaRysunku; onSposob: (s: SposobRdzenia) => void; onKrok: (ile: number) => void } {
  const [{ dla, sposob, ile }, ustawStan] = useState<{ dla: PrzekrojKlockow | null; sposob: SposobRdzenia; ile: number }>({ dla: p, sposob: 'naroza', ile: 0 });
  const kroki = useMemo(() => (p ? krokiRdzenia(p, sposob) : []), [p, sposob]);
  return {
    krok: { sposob, kroki, ile: dla === p ? Math.min(ile, kroki.length) : 0 },
    onSposob: (s) => ustawStan({ dla: p, sposob: s, ile: 0 }), onKrok: (n) => ustawStan({ dla: p, sposob, ile: n }),
  };
}
