/** Rdzeń przekroju: próbną siłę przesuwa się po rysunku, a oś obojętna i naprężenia idą za nią. Póki siła jest w rdzeniu, nic nie jest rozciągane. */
import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import {
  charakterystyki, geometriaPrzekroju, poleKola, przekrojSprezysty, punktSily, rdzenPrzekroju, silaBezRozciagania, stanOdSily,
  type Geometria, type PrzekrojSprezysty, type Punkt, type StanOdSily,
} from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { useAnaliza, usePrzekroj } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { PoleLiczbowe, Przycisk, Segmenty } from '../ui/index.tsx';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import {
  miejscePodpisu, miejsceSily, mimosrodNaStart, mimosrodPunktu, mimosrodZEkranu, opisMimosrodu, opisNaprezen, osWPolu, prostaWPolu, punktSilyNaPrzekroju,
  ramkaTekstu, silaNaStart, utworzPole, wierszeCharakterystyk, type Mimosrod, type PoleRysunku, type Prostokat,
} from './rdzen.ts';
import { useSzerokosc } from './szerokosc.ts';
import { narozaDoPodpisu, osNaRysunku } from './Ukosnie.tsx';
import { obrysWSkali, wielokat } from './uklad.ts';
import type { Format } from './zapisz.ts';
import css from './przekroj.module.css';
import wlasne from './rdzen.module.css';

/** Siła, którą użytkownik ustawił. Nie należy do belki i nie zmienia projektu. */
interface Proba {
  /** kN, bez znaku. */
  P: number;
  e: Mimosrod;
}

export default function Rdzen({ uchwyt, onZamknij, onZapisz }: {
  uchwyt: UchwytDymkow; onZamknij: () => void; onZapisz: (svg: SVGSVGElement, format: Format) => void;
}) {
  const wynik = useAnaliza();
  const przekroj = usePrzekroj();
  const ksztalt = useProjekt((s) => s.projekt.przekroj);
  const geometria = useMemo(() => geometriaPrzekroju(ksztalt), [ksztalt]);
  const [proba, ustawProbe] = useState<Proba | null>(null);
  const [szczegoly, pokazSzczegoly] = useState(false);
  const [zPretami, liczPrety] = useState(false);
  const [ramka, szerokosc] = useSzerokosc(312);
  const rysunek = useRef<SVGSVGElement>(null);
  // Przycisk, który tu prowadzi, leży na telefonie pod rysunkiem. Bez tego rdzeń zostałby przewinięty pod nagłówek panelu.
  useLayoutEffect(() => { ramka.current?.scrollIntoView({ block: 'nearest' }); }, [ramka]);

  const model = wynik.ok ? wynik.model : null;
  const prety = przekroj && zPretami ? przekroj.prety : null;
  const p = useMemo(() => przekrojSprezysty(geometria, prety && model
    ? { prety: prety.map((q) => ({ y: q.y, z: q.z, As: poleKola(q.srednica) })), alfaE: model.stal.Es / model.beton.Ecm } : undefined), [geometria, prety, model]);
  const rdzen = useMemo(() => rdzenPrzekroju(p), [p]);

  // Belka z siłą podłużną ma własny punkt: siła i moment w tym miejscu działają jak jedna siła na mimośrodzie.
  const zBelki = useMemo((): (Proba & { rozciaga: boolean }) | null => {
    if (!przekroj?.N || Math.abs(przekroj.N) < 0.05) return null;
    const punkt = punktSily(p, { N: przekroj.N * 1e3, M: przekroj.M * 1e6, Mbok: (przekroj.Mbok ?? 0) * 1e6 })!;
    return { P: Math.abs(przekroj.N), e: mimosrodPunktu(p, punkt), rozciaga: przekroj.N > 0 };
  }, [przekroj, p]);
  const { P, e } = proba ?? zBelki ?? { P: silaNaStart(geometria.A), e: mimosrodNaStart(p, rdzen) };
  const rozciaga = zBelki?.rozciaga ?? false;
  const stan = stanOdSily(p, (rozciaga ? P : -P) * 1e3, punktSilyNaPrzekroju(p, e));
  const zdanie = opisNaprezen(stan, model?.beton.fctm ?? Infinity);
  const zmien = (czesc: Partial<Mimosrod>) => ustawProbe({ P, e: { ...e, ...czesc } });
  const bezRozciagania = przekroj && !zBelki ? silaBezRozciagania(p, przekroj.M * 1e6, (przekroj.Mbok ?? 0) * 1e6) / 1e3 : 0;

  return (
    <>
      <div ref={ramka} className={`${css.czescRysunku} ${wlasne.czesc}`}>
        <RysunekRdzenia
          ref={rysunek} geometria={geometria} p={p} rdzen={rdzen} szerokosc={szerokosc} uchwyt={uchwyt} prety={prety} osie={szczegoly}
          proba={{ stan, e, rozciaga, onPrzesun: (nowy) => ustawProbe({ P, e: nowy }) }} opis={`Rdzeń przekroju. Siła ${opisMimosrodu(e)}. ${zdanie}`}
        />
        <p className={wlasne.zdanie} role="status">{zdanie}</p>
        <div className={wlasne.pola}>
          <PoleLiczbowe etykieta={rozciaga ? 'Siła rozciągająca' : 'Siła ściskająca'} jednostka="kN" wartosc={P} onZmiana={(v) => ustawProbe({ P: v, e })} krok={50} min={0} miejsca={1} />
          <PoleLiczbowe etykieta="Mimośród w górę" jednostka="mm" wartosc={e.wGore} onZmiana={(wGore) => zmien({ wGore })} krok={5} krokMaly={1} krokDuzy={50} miejsca={0} />
          <PoleLiczbowe etykieta="Mimośród w bok" jednostka="mm" wartosc={e.wBok} onZmiana={(wBok) => zmien({ wBok })} krok={5} krokMaly={1} krokDuzy={50} miejsca={0} />
        </div>
      </div>
      <div className={css.przyciski}>
        <Przycisk onClick={onZamknij}>Naprężenia</Przycisk>
        <Przycisk aria-expanded={szczegoly} onClick={() => pokazSzczegoly(!szczegoly)}>{szczegoly ? 'Mniej' : 'Szczegóły'}</Przycisk>
        {zBelki && proba ? <Przycisk onClick={() => ustawProbe(null)}>Siła z tej belki</Przycisk> : null}
      </div>
      {szczegoly ? (
        <>
          <div className={css.tabele}>
            {przekroj ? (
              <Segmenty
                nazwa="Z czego liczyć przekrój" wartosc={zPretami ? 'prety' : 'beton'} opcje={[{ wartosc: 'beton', etykieta: 'Sam beton' }, { wartosc: 'prety', etykieta: 'Beton i pręty' }]}
                onZmiana={(v) => liczPrety(v === 'prety')}
              />
            ) : null}
            <TabeleCharakterystyk p={p} S={zPretami ? null : geometria.S(geometria.yc)} uchwyt={uchwyt} className={`${css.tabela} ${wlasne.tabela}`}>
              {bezRozciagania >= 0.05 ? (
                <tr>
                  <th scope="row">
                    <Pojecie
                      wTekscie uchwyt={uchwyt} tytul="Ściskanie, które usuwa rozciąganie"
                      tresc={`Belkę zgina tu ${zJednostka(Math.abs(przekroj!.M), 'moment')}. Od takiej siły w środku ciężkości żadna krawędź nie byłaby rozciągana. Tak działa sprężenie.`}
                    >
                      Bez rozciągania od
                    </Pojecie>, <span className={css.cichy}>kN</span>
                  </th>
                  <td>{liczba(bezRozciagania, 'sila')}</td>
                </tr>
              ) : null}
            </TabeleCharakterystyk>
          </div>
          <div className={css.przyciski}>
            <Przycisk onClick={() => onZapisz(rysunek.current!, 'svg')}>Zapisz SVG</Przycisk>
            <Przycisk onClick={() => onZapisz(rysunek.current!, 'png')}>Zapisz PNG</Przycisk>
          </div>
        </>
      ) : null}
    </>
  );
}

const OPIS_RDZENIA = 'Dopóki siła działa w tym obszarze, cały przekrój ma naprężenia jednego znaku. Beton słabo znosi rozciąganie, więc ściskaną część konstrukcji najlepiej obciążać właśnie tu.';

interface PropsRysunku {
  ref?: Ref<SVGSVGElement>;
  geometria: Geometria;
  p: PrzekrojSprezysty;
  rdzen: readonly Punkt[];
  /** Siła i to, co robi z przekrojem. null = sam kształt z rdzeniem, na papier. */
  proba: { stan: StanOdSily; e: Mimosrod; rozciaga: boolean; onPrzesun: (e: Mimosrod) => void } | null;
  szerokosc: number;
  /** Największa wysokość przekroju na rysunku, px. */
  najwyzej?: number;
  uchwyt: UchwytDymkow;
  opis: string;
  /** null = pręty nie wchodzą do przekroju, więc ich nie widać. */
  prety: readonly { y: number; z: number; srednica: number }[] | null;
  /** Osie główne i elipsa bezwładności. */
  osie: boolean;
}

export function RysunekRdzenia({ ref, geometria, p, rdzen, proba, szerokosc, najwyzej, uchwyt, opis, prety, osie }: PropsRysunku) {
  const id = useId();
  const pole = utworzPole(geometria, szerokosc, najwyzej);
  const obrys = obrysWSkali(geometria, pole);
  const [x0, y0] = [pole.z(p.zc), pole.y(p.yc)];
  const sila = proba ? miejsceSily(p, pole, proba.e) : null;
  const naRysunku = rdzen.map((q) => ({ x: pole.z(q.z), y: pole.y(q.y) }));
  // Nazwa stoi po przeciwnej stronie niż siła, żeby jej nie zasłoniła.
  const yNazwy = sila && sila.y > y0 + 1 ? Math.min(...naRysunku.map((q) => q.y)) - 7 : Math.max(...naRysunku.map((q) => q.y)) + 15;
  return (
    <svg ref={ref} className={css.rysunek} width={pole.szerokosc} height={pole.wysokosc} role="group" aria-label={opis}>
      <defs><clipPath id={id}><path d={obrys} clipRule="evenodd" /></clipPath></defs>
      {proba ? <Strefy stan={proba.stan} pole={pole} obrys={obrys} wycinek={id} /> : <path d={obrys} className={css.beton} />}
      <path d={obrys} className={css.obrys} />
      {prety?.map((q) => <circle key={`${q.y}:${q.z}`} cx={pole.z(q.z)} cy={pole.y(q.y)} r={Math.max((q.srednica * pole.skala) / 2, 1.5)} className={css.pretTlo} />)}
      <Pojecie uchwyt={uchwyt} tytul="Rdzeń przekroju" tresc={OPIS_RDZENIA}>
        <path d={wielokat(rdzen, pole)} className={wlasne.rdzen} />
        <text x={x0} y={yNazwy} className={css.objasniony} textAnchor="middle">rdzeń</text>
      </Pojecie>
      {osie ? <OsieGlowne p={p} pole={pole} uchwyt={uchwyt} /> : <path d={`M${x0 - 4} ${y0}h8M${x0} ${y0 - 4}v8`} className={css.wymiar} />}
      {proba && sila ? <Sila proba={proba} sila={sila} geometria={geometria} p={p} pole={pole} rdzen={naRysunku} yNazwy={yNazwy} uchwyt={uchwyt} /> : null}
    </svg>
  );
}

const zEpsilon = ({ naroza }: StanOdSily) => naroza.map((n) => ({ ...n, epsilon: n.sigma }));

function Strefy({ stan, pole, obrys, wycinek }: { stan: StanOdSily; pole: PoleRysunku; obrys: string; wycinek: string }) {
  const strefy = stan.os && stan.min !== stan.max
    ? osNaRysunku({ os: stan.os, naroza: zEpsilon(stan) }, { ...pole, gora: 0, dol: pole.wysokosc, przekroj: { od: 0, do: pole.szerokosc } }) : null;
  return (
    <g clipPath={`url(#${wycinek})`}>
      {strefy ? <><path className={css.strefaSciskana} d={strefy.sciskana} /><path className={css.strefaRozciagana} d={strefy.rozciagana} /></>
        : <path className={stan.max > 0 ? css.strefaRozciagana : stan.min < 0 ? css.strefaSciskana : css.beton} d={obrys} />}
    </g>
  );
}

/** Siła, jej mimośród, oś obojętna i liczby w narożach. */
function Sila({ proba: { stan, rozciaga, onPrzesun }, sila, geometria, p, pole, rdzen, yNazwy, uchwyt }: {
  proba: NonNullable<PropsRysunku['proba']>; sila: ReturnType<typeof miejsceSily>; geometria: Geometria; p: PrzekrojSprezysty; pole: PoleRysunku;
  rdzen: readonly { x: number; y: number }[]; yNazwy: number; uchwyt: UchwytDymkow;
}) {
  const [x0, y0] = [pole.z(p.zc), pole.y(p.yc)];
  const liczby = liczbyWNarozach(zEpsilon(stan), pole);
  const zajete: Prostokat[] = [
    ...liczby.map((n) => ramkaTekstu(n.tekst, n.x, n.y, n.kotwica)), ramkaTekstu('rdzeń', x0, yNazwy),
    { x0: sila.x - 10, y0: sila.y - 10, x1: sila.x + 10, y1: sila.y + 10 },
    { x0: Math.min(...rdzen.map((q) => q.x)), y0: Math.min(...rdzen.map((q) => q.y)), x1: Math.max(...rdzen.map((q) => q.x)), y1: Math.max(...rdzen.map((q) => q.y)) },
  ];
  const { od, do: dokad } = geometria.szerokoscCalkowita;
  return (
    <>
      <OsObojetna stan={stan} pole={pole} beton={{ x0: pole.z(dokad), y0: pole.y(geometria.h), x1: pole.z(od), y1: pole.y(0) }} zajete={zajete} uchwyt={uchwyt} />
      <Mimosrodowo x0={x0} y0={y0} sila={sila} uchwyt={uchwyt} />
      <Naroza liczby={liczby} uchwyt={uchwyt} />
      <Uchwyt sila={sila} rozciaga={rozciaga} onPrzesun={(x, y, dokladnie) => onPrzesun(mimosrodZEkranu(p, pole, x, y, dokladnie))} />
    </>
  );
}

const OS = 'oś obojętna';

function OsObojetna({ stan, pole, beton, zajete, uchwyt }: { stan: StanOdSily; pole: PoleRysunku; beton: Prostokat; zajete: readonly Prostokat[]; uchwyt: UchwytDymkow }) {
  const os = stan.os && stan.min !== stan.max ? osWPolu(stan.os, pole) : null;
  if (!os) return null;
  const [x1, y1, x2, y2] = os;
  const podpis = miejscePodpisu(OS, os, pole, beton, zajete);
  return (
    <Pojecie uchwyt={uchwyt} tytul="Oś obojętna" tresc="Na tej linii siła nie daje żadnego naprężenia. Gdy linia leży poza przekrojem, cały jest ściskany. Gdy go przetnie, część za nią jest rozciągana.">
      <line x1={x1} y1={y1} x2={x2} y2={y2} className={css.pole} stroke="transparent" strokeWidth="12" data-pomocnicze="" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} className={css.os} />
      <text x={podpis.x} y={podpis.y} className={css.objasniony} textAnchor="middle">{OS}</text>
    </Pojecie>
  );
}

/** Od środka ciężkości do siły. Krótkiego odcinka litera by nie opisała, tylko zasłoniła. */
function Mimosrodowo({ x0, y0, sila, uchwyt }: { x0: number; y0: number; sila: { x: number; y: number }; uchwyt: UchwytDymkow }) {
  const dl = Math.hypot(sila.x - x0, sila.y - y0);
  if (dl < 1) return null;
  // Litera stoi z boku odcinka, w połowie jego długości.
  const [nx, ny] = [-(sila.y - y0) / dl, (sila.x - x0) / dl];
  const strona = nx >= 0 ? 1 : -1;
  return (
    <Pojecie uchwyt={uchwyt} nazwa="mimośród e" tytul="Mimośród e" tresc="Odległość siły od środka ciężkości. Siła razy mimośród to moment, który dokłada się do ściskania.">
      <line x1={x0} y1={y0} x2={sila.x} y2={sila.y} className={css.pole} stroke="transparent" strokeWidth="12" data-pomocnicze="" />
      <line x1={x0} y1={y0} x2={sila.x} y2={sila.y} className={wlasne.mimosrod} />
      {dl > 34 ? <text x={(x0 + sila.x) / 2 + nx * strona * 10} y={(y0 + sila.y) / 2 + ny * strona * 10 + 4} className={css.objasniony} textAnchor="middle">e</text> : null}
    </Pojecie>
  );
}

/** Elipsa ma półosie równe promieniom bezwładności. Dłuższa leży w poprzek osi 1, bo w tamtą stronę beton jest bardziej rozłożony. */
function OsieGlowne({ p, pole, uchwyt }: { p: PrzekrojSprezysty; pole: PoleRysunku; uchwyt: UchwytDymkow }) {
  const c = charakterystyki(p);
  const srodek = { x: pole.z(p.zc), y: pole.y(p.yc) };
  const ukosny = Math.abs(c.kat) > 0.05 && Math.abs(Math.abs(c.kat) - 90) > 0.05;
  const [pierwsza, druga] = [prostaWPolu(srodek, c.kat, pole)!, prostaWPolu(srodek, c.kat + 90, pole)!];
  const lezy = Math.abs(c.kat) <= 45;
  const [pozioma, pionowa] = lezy ? [pierwsza, druga] : [druga, pierwsza];
  const [a, b] = ukosny ? (lezy ? ['1', '2'] : ['2', '1']) : ['y', 'z'];
  const [gx, gy] = pionowa[1] < pionowa[3] ? [pionowa[0], pionowa[1]] : [pionowa[2], pionowa[3]];
  return (
    <>
      <path d={`M${pierwsza[0]} ${pierwsza[1]}L${pierwsza[2]} ${pierwsza[3]}M${druga[0]} ${druga[1]}L${druga[2]} ${druga[3]}`} className={wlasne.osie} />
      <text x={pozioma[2] - 4} y={pozioma[3] - 5} className={css.podpis} textAnchor="end">{a}</text>
      <text x={gx + 6} y={gy + 10} className={css.podpis}>{b}</text>
      <Pojecie uchwyt={uchwyt} nazwa="elipsa bezwładności" tytul="Elipsa bezwładności" tresc="Jej półosie to promienie bezwładności. Im dłuższa w którąś stronę, tym trudniej wygiąć przekrój w tę stronę. Z niej wyznacza się rdzeń.">
        <ellipse cx={srodek.x} cy={srodek.y} rx={c.i2 * pole.skala} ry={c.i1 * pole.skala} transform={`rotate(${c.kat} ${srodek.x} ${srodek.y})`} className={wlasne.elipsa} />
      </Pojecie>
    </>
  );
}

interface LiczbaWNarozu {
  klucz: string;
  tekst: string;
  x: number;
  y: number;
  kotwica: 'start' | 'end';
}

/** Liczba stoi na zewnątrz: po lewej, gdy na tej wysokości nic nie wystaje dalej w lewo. Dodatnie z jest na rysunku po lewej. */
const liczbyWNarozach = (naroza: (Punkt & { epsilon: number; sigma: number })[], pole: PoleRysunku): LiczbaWNarozu[] => narozaDoPodpisu(naroza).map(({ y, z, sigma }) => {
  const lewa = naroza.every((n) => Math.abs(n.y - y) > 1 || n.z <= z);
  const tekst = liczba(sigma, 'sigmaBetonu');
  // Plus odróżnia rozciąganie także wtedy, gdy obok kończy się kreska osi.
  return { klucz: `${y}:${z}`, tekst: sigma >= 0.05 ? `+${tekst}` : tekst, x: pole.z(z) + (lewa ? -8 : 8), y: pole.y(y) + 4, kotwica: lewa ? 'end' : 'start' };
});

function Naroza({ liczby, uchwyt }: { liczby: readonly LiczbaWNarozu[]; uchwyt: UchwytDymkow }) {
  return (
    <Pojecie uchwyt={uchwyt} tytul="Naprężenie σ w narożach" tresc="W narożach naprężenie jest największe i najmniejsze, w MPa. Minus to ściskanie, plus to rozciąganie.">
      {liczby.map((n) => <text key={n.klucz} x={n.x} y={n.y} className={`${css.wartosc} ${wlasne.liczba}`} textAnchor={n.kotwica}>{n.tekst}</text>)}
    </Pojecie>
  );
}

/**
 * Siła widziana wzdłuż belki: krzyżyk to strzałka, która wchodzi w przekrój, kropka to grot, który z niego wychodzi.
 * Klawiatura ma te same wartości w polach pod rysunkiem.
 */
function Uchwyt({ sila: { x, y, poza }, rozciaga, onPrzesun }: { sila: { x: number; y: number; poza: boolean }; rozciaga: boolean; onPrzesun: (x: number, y: number, dokladnie: boolean) => void }) {
  /** O ile palec chwycił obok środka. Bez tego punkt skoczyłby pod palec. */
  const [chwyt, ustawChwyt] = useState<{ dx: number; dy: number } | null>(null);
  const grupa = useRef<SVGGElement>(null);
  // `touch-action` nie działa na częściach SVG i po kilkunastu pikselach przeglądarka przewijałaby panel zamiast przesuwać siłę. React słucha dotyku biernie.
  useLayoutEffect(() => {
    const el = grupa.current!;
    const zatrzymaj = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('touchstart', zatrzymaj, { passive: false });
    return () => el.removeEventListener('touchstart', zatrzymaj);
  }, []);
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Pole, w którym ktoś przed chwilą pisał, trzyma swój tekst, dopóki ma fokus, i nie szłoby za siłą.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    ustawChwyt({ dx: x - e.clientX, dy: y - e.clientY });
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    if (chwyt) flushSync(() => onPrzesun(e.clientX + chwyt.dx, e.clientY + chwyt.dy, e.altKey));
  };
  const pusc = (e: PointerEvent<SVGGElement>) => {
    // Przeglądarka łączy szybkie ruchy palca, więc ostatnie położenie bywa dopiero tutaj.
    ciagnij(e);
    ustawChwyt(null);
  };
  const k = 7 * Math.SQRT1_2;
  return (
    <g
      ref={grupa} className={wlasne.sila} data-chwycony={chwyt ? '' : undefined} data-poza={poza || undefined} data-sila="" aria-hidden transform={`translate(${x} ${y})`}
      onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={pusc} onPointerCancel={() => ustawChwyt(null)}
    >
      <circle r="16" className={wlasne.poleUchwytu} data-pomocnicze="" />
      <circle r="8" className={wlasne.uchwyt} />
      {rozciaga ? <circle r="2.5" className={wlasne.grot} /> : <path d={`M${-k} ${-k}L${k} ${k}M${k} ${-k}L${-k} ${k}`} className={wlasne.znak} />}
    </g>
  );
}

/** Wielkości, które mają jedną wartość, stoją osobno od tych, które mają inną w pionie i inną w bok. */
export function TabeleCharakterystyk({ p, S, uchwyt, className, children }: { p: PrzekrojSprezysty; S: number | null; uchwyt: UchwytDymkow | null; className: string | undefined; children?: ReactNode }) {
  const [jedna, dwie] = [1, 2].map((ile) => wierszeCharakterystyk(p, S).filter((w) => w.wartosci.length === ile).map(({ nazwa, symbole, opis, wartosci, jednostka }) => {
    const litery = symbole.map(([litera, indeks], i) => <span key={indeks}>{i > 0 ? ', ' : ''}{litera}{indeks ? <sub>{indeks}</sub> : null}</span>);
    return (
      <tr key={nazwa}>
        <th scope="row">{nazwa} {uchwyt ? <Pojecie wTekscie uchwyt={uchwyt} tytul={nazwa} tresc={opis}>{litery}</Pojecie> : litery}, <span className={css.cichy}>{jednostka}</span></th>
        {wartosci.map((v, i) => <td key={i}>{v}</td>)}
      </tr>
    );
  }));
  return (
    <>
      <table className={className}>
        <caption className="tylko-czytnik">Charakterystyki przekroju</caption>
        <tbody>{jedna}{children}</tbody>
      </table>
      <table className={className}>
        <caption className="tylko-czytnik">Charakterystyki przy zginaniu</caption>
        <thead>
          <tr><th scope="col"><span className="tylko-czytnik">Wielkość</span></th><th scope="col">w pionie</th><th scope="col">w bok</th></tr>
        </thead>
        <tbody>{dwie}</tbody>
      </table>
    </>
  );
}
