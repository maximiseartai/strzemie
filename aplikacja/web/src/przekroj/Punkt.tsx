/** Jeden punkt przekroju z bliska: chwyta się go na betonie, a naprężenia główne, kostka, linia rysy i koło Mohra idą za nim w tej samej klatce. */
import { useId, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  geometriaPrzekroju, poleWMiejscu, stacjaPrzy,
  type Geometria, type OsZerowa, type Przekroj, type Punkt as PunktBetonu, type StanPrzekroju, type StrefaStrzemion, type WynikAnalizy,
} from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';
import { useAnaliza, usePrzekroj } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { PoleLiczbowe, Przyciski, Pusto } from '../ui/index.tsx';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import { WyborMaterialu, type ZCzego } from './Material.tsx';
import { strefaStrzemion, wierszePretow, type Wiersz } from './odczyt.ts';
import {
  koloMohra, liniaRysy, opisPunktu, osObojetna, punktNaStart, punktZEkranu, stanKostki, wBeton, zakresBetonu,
  type OdcinekRysy, type Pole, type StanKostki,
} from './punkt.ts';
import { Strefy } from './Rdzen.tsx';
import { useSzerokosc } from './szerokosc.ts';
import { Uchwyt } from './Uchwyt.tsx';
import { obrysBetonu, utworzUklad, type Kolumna, type Uklad } from './uklad.ts';
import type { Sposob } from '../druk/zapis.ts';
import { ZapisRysunku } from './ZapisRysunku.tsx';
import css from './przekroj.module.css';
import rdzen from './rdzen.module.css';
import wlasne from './punkt.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props extends ZCzego {
  uchwyt: UchwytDymkow;
  onZapisz: (svg: SVGSVGElement, sposob: Sposob) => void;
}

export default function Punkt(props: Props) {
  const wynik = useAnaliza();
  const przekroj = usePrzekroj();
  return wynik.ok && przekroj ? <WBelce {...props} wynik={wynik} przekroj={przekroj} /> : <Pusto>Tej belki nie da się policzyć, więc nie ma w niej naprężeń.</Pusto>;
}

function WBelce({ uchwyt, onZapisz, material, onMaterial, wynik, przekroj }: Props & { wynik: Extract<WynikAnalizy, { ok: true }>; przekroj: StanPrzekroju }) {
  const projekt = useProjekt((s) => s.projekt);
  const stan = useWidok((s) => s.stan);
  const geometria = useMemo(() => geometriaPrzekroju(projekt.przekroj), [projekt.przekroj]);
  const [wybrany, wybierz] = useState<PunktBetonu | null>(null);
  const [ramka, szerokosc] = useSzerokosc(312);
  const rysunek = useRef<SVGSVGElement>(null);
  const samBeton = material === 'beton';
  const pole = useMemo(() => poleWMiejscu(wynik.model, wynik.analiza, stan, przekroj.x, samBeton), [wynik, stan, przekroj.x, samBeton]);

  const punkt = wBeton(geometria, wybrany ?? punktNaStart(geometria, przekroj.M < 0));
  const kostka = stanKostki(pole(punkt));
  const fct = wynik.model.beton.fctm;
  const zarysowany = !samBeton && wynik.analiza.stany[stan].zarysowany[stacjaPrzy(wynik.model.x, przekroj.x)] !== 0;
  const zdanie = opisPunktu(kostka, fct, zarysowany);
  // W bok coś się zmienia dopiero wtedy, gdy belkę skręca albo coś na nią działa w bok.
  const wBok = przekroj.tau.skrecanie.length > 0 || Boolean(przekroj.Mbok) || Boolean(przekroj.tau.bok?.najwieksze.tau);
  return (
    <>
      <div ref={ramka} className={`${css.czescRysunku} ${rdzen.czesc}`}>
        <RysunekPunktu
          ref={rysunek} ksztalt={projekt.przekroj} geometria={geometria} pole={pole} punkt={punkt} kostka={kostka} fct={fct} szerokosc={szerokosc} uchwyt={uchwyt} onPrzesun={wybierz} zapamietaj={() => () => wybierz(wybrany)}
          prety={samBeton ? [] : wierszePretow(projekt, przekroj, przekroj.x)} strefa={samBeton ? null : strefaStrzemion(projekt, przekroj.x)} skrecany={przekroj.tau.skrecanie.length > 0}
        />
        <p className={rdzen.zdanie} role="status">{zdanie}</p>
        <div className={rdzen.pola}>
          <WyborMaterialu material={material} onMaterial={onMaterial} />
          <PoleLiczbowe etykieta="Punkt nad spodem" jednostka="mm" wartosc={punkt.y} onZmiana={(y) => wybierz({ ...punkt, y })} krok={10} krokMaly={1} krokDuzy={50} min={0} max={geometria.h} miejsca={0} />
          {wBok ? <PoleLiczbowe etykieta="Punkt w prawo od osi" jednostka="mm" wartosc={-punkt.z || 0} onZmiana={(w) => wybierz({ ...punkt, z: -w })} krok={10} krokMaly={1} krokDuzy={50} miejsca={0} /> : null}
        </div>
      </div>
      <Przyciski><ZapisRysunku onZapisz={(sposob) => onZapisz(wymagane(rysunek.current, 'rysunek'), sposob)} /></Przyciski>
    </>
  );
}

/** Miejsce między przekrojem a kołem, promień koła i odstęp wierszy z liczbami, px. */
const PRZERWA = 52;
const PROMIEN = 44;
const WIERSZ = 21;

interface PropsRysunku {
  ref: Ref<SVGSVGElement>;
  ksztalt: Przekroj;
  geometria: Geometria;
  pole: Pole;
  punkt: PunktBetonu;
  kostka: StanKostki;
  fct: number;
  szerokosc: number;
  uchwyt: UchwytDymkow;
  onPrzesun: (p: PunktBetonu) => void;
  zapamietaj: () => () => void;
  prety: readonly Wiersz[];
  strefa: StrefaStrzemion | null;
  skrecany: boolean;
}

function RysunekPunktu({ ref, ksztalt, geometria, pole, punkt, kostka, fct, szerokosc, uchwyt, onPrzesun, zapamietaj, prety, strefa, skrecany }: PropsRysunku) {
  const id = useId();
  const u = utworzUklad(ksztalt, szerokosc, 'naprezenia');
  const bok: Kolumna = { od: u.sigma.od, do: szerokosc - 1 };
  const obrys = obrysBetonu(ksztalt, u);
  const [x, y] = [u.z(punkt.z), u.y(punkt.y)];
  const os = osObojetna(pole, geometria.h, punkt.z);
  const cy = u.dol + PRZERWA + PROMIEN;
  const wysokosc = cy + PROMIEN + 22;
  const { sigma, tau, s1, s2, kat, widok } = kostka;
  return (
    <svg
      ref={ref} className={css.rysunek} width={szerokosc} height={wysokosc} role="group"
      aria-label={`Naprężenia w punkcie ${zJednostka(punkt.y, 'wymiar')} nad spodem. σ ${zapis(sigma, 2)}, τ ${zapis(tau, 2)}, σ₁ ${zapis(s1, 2)}, σ₂ ${zapis(s2, 2)} MPa, kąt ${zapis(Math.abs(kat), 0)}°.`}
    >
      <defs><clipPath id={id}><path d={obrys} /></clipPath></defs>
      <Strefy stan={rozkladSigma(pole, geometria)} pole={{ ...u, szerokosc: u.przekroj.do, wysokosc: u.dol }} obrys={obrys} wycinek={id} />
      <path d={obrys} className={css.obrys} />
      <ZBoku u={u} kolumna={bok} geometria={geometria} pole={pole} punkt={punkt} kostka={kostka} fct={fct} prety={prety} strefa={strefa} os={os} uchwyt={uchwyt} />
      <Uchwyt x={x} y={y} co="punkt" zapamietaj={zapamietaj} onPrzesun={(px, py, dokladnie) => onPrzesun(punktZEkranu(geometria, pole, u, px, py, dokladnie))}>
        <circle r="2" className={wlasne.srodek} />
      </Uchwyt>
      {skrecany || widok === 'gory' ? <KierunekTau x={x} y={y} tau={pole(punkt).tau} /> : null}
      <Liczby kostka={kostka} skrecany={skrecany} x={Math.max((u.przekroj.do - 104) / 2, 0)} y={cy - 2 * WIERSZ + 4} uchwyt={uchwyt} />
      <Kolo kostka={kostka} fct={fct} kolumna={bok} cy={cy} uchwyt={uchwyt} />
    </svg>
  );
}

/** Znak σ w całym przekroju, do pokolorowania betonu. σ jest płaszczyzną, więc wystarczą trzy punkty i naroża. */
function rozkladSigma(pole: Pole, { obrys, yc, zc }: Geometria) {
  const w = (y: number, z: number) => pole({ y, z }).sigma;
  const srodek = w(yc, zc);
  const [ky, kz] = [w(yc + 1, zc) - srodek, w(yc, zc + 1) - srodek];
  const k2 = ky * ky + kz * kz;
  const naroza = obrys.map((p) => ({ ...p, sigma: pole(p).sigma }));
  const os: OsZerowa | null = k2 > 1e-18
    ? { punkt: { y: yc - (srodek * ky) / k2, z: zc - (srodek * kz) / k2 }, kat: ky === 0 ? 90 : (Math.atan(-kz / ky) * 180) / Math.PI } : null;
  return { os, naroza, min: Math.min(...naroza.map((n) => n.sigma)), max: Math.max(...naroza.map((n) => n.sigma)) };
}

/** Kawałek belki na tej samej wysokości co przekrój: linia rysy, zbrojenie, które ją przecina, i kostka obrócona o kąt główny. */
function ZBoku({ u, kolumna, geometria, pole, punkt, kostka, fct, prety, strefa, os, uchwyt }: {
  u: Uklad; kolumna: Kolumna; geometria: Geometria; pole: Pole; punkt: PunktBetonu; kostka: StanKostki; fct: number;
  prety: readonly Wiersz[]; strefa: StrefaStrzemion | null; os: number | null; uchwyt: UchwytDymkow;
}) {
  const id = useId();
  const x0 = (kolumna.od + kolumna.do) / 2;
  // Przy zginaniu w dwóch kierunkach oś jest pochylona, więc na wysokości punktu wolno ją pokazać dopiero od niego.
  const pochylona = os !== null && Math.abs(pole({ y: os, z: punkt.z + 1 }).sigma) > 1e-9;
  const xOsi = pochylona ? u.z(punkt.z) : u.z(0) - u.polSrodnika - 4;
  const polowa = (kolumna.do - kolumna.od) / 2;
  const zBoku = kostka.widok === 'boku';
  const srodekWysokosci = (u.gora + u.dol) / 2;
  const y0 = zBoku ? u.y(punkt.y) : srodekWysokosci;
  /** Z góry kostka stoi w środku, a beton przesuwa się pod nią. Dodatnie z jest bliżej patrzącego, czyli niżej. */
  const naRysunku = (w: number) => (zBoku ? u.y(w) : y0 + (w - punkt.z) * u.skala);
  const linia = useMemo(
    () => (kostka.s1 < 0.005 ? [] : liniaRysy(pole, punkt, kostka.widok, zakresBetonu(geometria, punkt, kostka.widok), { skala: u.skala, polowa, fct })),
    [pole, punkt, kostka.widok, kostka.s1, geometria, u.skala, polowa, fct],
  );
  const sciezka = (czesc: readonly OdcinekRysy[]) => (czesc.length < 2 ? '' : `M${czesc.map((p) => `${zKropka(x0 + p.x)} ${zKropka(naRysunku(p.w))}`).join('L')}`);
  const krok = strefa ? strefa.rozstaw * u.skala : 0;
  const strzemiona = strefa && zBoku ? Array.from({ length: Math.floor((2 * polowa) / krok + 1) }, (_, i, t = Math.floor(polowa / krok + 0.5)) => x0 + (i - t + 0.5) * krok).filter((v) => v > kolumna.od + 3 && v < kolumna.do - 3) : [];
  // Rysa zaczyna się tam, gdzie rozciąganie jest większe. Tam stoi jej nazwa, a nazwa strzemienia po drugiej stronie belki.
  const odDolu = pole({ y: 0, z: punkt.z }).sigma >= pole({ y: geometria.h, z: punkt.z }).sigma;
  const poczatek = odDolu ? linia[0] : linia.at(-1);
  const yNazwy = odDolu || !zBoku ? u.dol + 15 : u.gora - 7;
  // Kostka tuż przy krawędzi zasłania początek rysy, więc nazwa odsuwa się w bok, od strony, w którą rysa się nie pochyla.
  const xNazwy = poczatek && Math.abs(yNazwy - y0) < 52 && Math.abs(poczatek.x) < 34 ? x0 + (kostka.kat > 0 ? 44 : -44) : x0 + (poczatek?.x ?? 0);
  const wKolumnie = (v: number, zapas: number) => Math.min(Math.max(v, kolumna.od + zapas), kolumna.do - zapas);
  const strzemie = strzemiona.reduce<number | null>((a, b) => (a === null || (poczatek && Math.abs(b - x0 - poczatek.x) > Math.abs(a - x0 - poczatek.x)) ? b : a), null);
  return (
    <>
      <Pojecie uchwyt={uchwyt} tytul="Kostka obrócona o kąt główny" tresc="W tym położeniu nic jej nie ścina: w jednym kierunku jest tylko rozciągana, a w drugim tylko ściskana.">
        <text x={x0} y="12" className={css.objasniony} textAnchor="middle">{zBoku ? 'z boku belki' : 'z góry belki'}</text>
      </Pojecie>
      <defs><clipPath id={id}><rect x={kolumna.od} y={u.gora} width={2 * polowa} height={u.dol - u.gora} /></clipPath></defs>
      <rect x={kolumna.od} y={u.gora} width={2 * polowa} height={u.dol - u.gora} className={css.beton} />
      <path d={`M${kolumna.od} ${u.gora}H${kolumna.do}M${kolumna.od} ${u.dol}H${kolumna.do}`} className={css.obrys} />
      <g clipPath={`url(#${id})`}>
        {zBoku ? prety.map((w) => <line key={w.klucz} x1={kolumna.od} x2={kolumna.do} y1={u.y(w.y)} y2={u.y(w.y)} className={wlasne.zbrojenie} strokeWidth={Math.max(w.srednica * u.skala, 1.5)} />) : null}
      </g>
      {strzemiona.length > 0 && strzemie !== null ? (
        <Pojecie uchwyt={uchwyt} tytul="Strzemię" tresc="Przecina ukośną rysę i trzyma jej brzegi razem, czego poziome pręty same nie zrobią.">
          {strzemiona.map((v) => <line key={v} x1={v} x2={v} y1={u.gora + 6} y2={u.dol - 6} className={css.pole} stroke="transparent" strokeWidth="12" data-pomocnicze="" />)}
          {strzemiona.map((v) => <line key={v} x1={v} x2={v} y1={u.gora + 6} y2={u.dol - 6} className={wlasne.zbrojenie} strokeWidth={Math.max(wymagane(strefa, 'strefa strzemion').srednica * u.skala, 1.5)} />)}
          <text x={wKolumnie(strzemie, 26)} y={odDolu ? u.gora - 7 : u.dol + 15} className={css.objasniony} textAnchor="middle">strzemię</text>
        </Pojecie>
      ) : null}
      {os !== null && zBoku ? (
        <Pojecie uchwyt={uchwyt} nazwa="oś obojętna" tytul="Oś obojętna" tresc="Tu zginanie nie daje naprężeń, więc zostaje samo ścinanie, a ono rozciąga beton pod kątem 45°.">
          <line x1={xOsi} x2={kolumna.do} y1={u.y(os)} y2={u.y(os)} className={css.pole} stroke="transparent" strokeWidth="10" data-pomocnicze="" />
          <line x1={xOsi} x2={kolumna.do} y1={u.y(os)} y2={u.y(os)} className={css.os} />
        </Pojecie>
      ) : null}
      {linia.length > 1 && poczatek ? (
        <Pojecie uchwyt={uchwyt} tytul="Którędy idzie rysa" tresc="W poprzek rozciągania σ₁, więc przy samym zginaniu pionowo, a im większe ścinanie, tym bardziej ukośnie.">
          <path d={sciezka(linia)} className={css.pole} fill="none" stroke="transparent" strokeWidth="12" data-pomocnicze="" />
          <path d={sciezka(linia)} className={wlasne.rysa} />
          {pekniete(linia).map((c, i) => <path key={i} d={sciezka(c)} className={wlasne.pekniecie} />)}
          <text x={wKolumnie(xNazwy, 14)} y={yNazwy} className={css.objasniony} textAnchor="middle">rysa</text>
        </Pojecie>
      ) : null}
      <Kostka x={x0} y={y0} kostka={kostka} kolumna={kolumna} uchwyt={uchwyt} />
    </>
  );
}

/** Kawałki linii, na których beton nie wytrzymuje. */
function pekniete(linia: readonly OdcinekRysy[]): OdcinekRysy[][] {
  const czesci: OdcinekRysy[][] = [];
  linia.forEach((p, i) => {
    if (!p.peka) return;
    if (linia[i - 1]?.peka) wymagane(czesci.at(-1), 'część').push(p);
    else czesci.push([p]);
  });
  return czesci;
}

const BOK = 12;
/** Promień łuku α i odległość litery od środka kostki, px. */
const LUK = 30;

/** Strzałka rośnie z naprężeniem, a najdłuższa z obu ma zawsze tę samą długość. Poniżej setnej części większego nie ma jej wcale. */
function Kostka({ x, y, kostka: { s1, s2, kat }, kolumna, uchwyt }: { x: number; y: number; kostka: StanKostki; kolumna: Kolumna; uchwyt: UchwytDymkow }) {
  const wieksze = Math.max(s1, -s2);
  const dlugosc = (s: number) => (wieksze < 0.005 || s < 0.01 * wieksze ? 0 : 7 + 11 * (s / wieksze));
  const [ciagnie, sciska] = [dlugosc(s1), dlugosc(-s2)];
  /** Kierunek od osi belki, w lewo ku górze rysunku. */
  const wKierunku = (stopnie: number, r: number) => ({ x: x + r * Math.cos((stopnie * Math.PI) / 180), y: y - r * Math.sin((stopnie * Math.PI) / 180) });
  // Litera staje przy tym końcu, który leży wyżej, bo niżej są pręty i nazwa rysy.
  const przyGornym = (stopnie: number, dl: number) => {
    const p = wKierunku(Math.sin((stopnie * Math.PI) / 180) >= -1e-9 ? stopnie : stopnie + 180, BOK + dl + 13);
    return { x: Math.min(Math.max(p.x, kolumna.od + 9), kolumna.do - 9), y: p.y + 4 };
  };
  const [m1, m2] = [przyGornym(kat, ciagnie), przyGornym(kat + 90, sciska)];
  // Kąt mierzymy po drugiej stronie kostki niż litera σ₁. Bardzo małego nie widać.
  const odZera = Math.sin((kat * Math.PI) / 180) >= -1e-9 ? 180 : 0;
  const [a, b, srodek] = [wKierunku(odZera, LUK), wKierunku(odZera + kat, LUK), wKierunku(odZera + kat / 2, LUK + 11)];
  return (
    <>
      <rect x={x - BOK} y={y - BOK} width={2 * BOK} height={2 * BOK} className={wlasne.przedObrotem} />
      <g transform={`translate(${x} ${y}) rotate(${-kat})`}>
        <rect x={-BOK} y={-BOK} width={2 * BOK} height={2 * BOK} className={wlasne.kostka} />
        {ciagnie > 0 ? <path d={strzalka(BOK + 2, BOK + 2 + ciagnie) + strzalka(-BOK - 2, -BOK - 2 - ciagnie)} className={css.silaStali} /> : null}
        {sciska > 0 ? <path d={strzalka(BOK + 2 + sciska, BOK + 2) + strzalka(-BOK - 2 - sciska, -BOK - 2)} transform="rotate(90)" className={css.silaBetonu} /> : null}
      </g>
      {Math.abs(kat) > 8 && Math.abs(kat) < 82 ? (
        <>
          <path d={`M${x + (odZera ? -BOK : BOK)} ${y}L${a.x + (odZera ? -6 : 6)} ${y}M${a.x} ${a.y}A${LUK} ${LUK} 0 0 ${kat > 0 ? 0 : 1} ${b.x} ${b.y}`} className={wlasne.luk} />
          <Litera uchwyt={uchwyt} ktora="alfa" x={srodek.x} y={srodek.y + 4} />
        </>
      ) : null}
      {ciagnie > 0 ? <Litera uchwyt={uchwyt} ktora="s1" {...m1} /> : null}
      {sciska > 0 ? <Litera uchwyt={uchwyt} ktora="s2" {...m2} /> : null}
    </>
  );
}

const Indeks = ({ litera, indeks }: { litera: string; indeks: string }) => <>{litera}<tspan dy="2.5" className="indeks">{indeks}</tspan></>;

const strzalka = (od: number, dokad: number): string => {
  const k = Math.sign(dokad - od) * 5;
  return `M${od} 0H${dokad}M${dokad - k} -3.5L${dokad} 0L${dokad - k} 3.5`;
};

/** Zwrot τ w przekroju. Bez skręcania i siły bocznej jest zawsze pionowy, więc nie ma czego pokazywać. */
function KierunekTau({ x, y, tau }: { x: number; y: number; tau: { y: number; z: number } }) {
  const dl = Math.hypot(tau.y, tau.z);
  if (dl < 0.005) return null;
  const kat = (Math.atan2(-tau.y, -tau.z) * 180) / Math.PI;
  return <path d={strzalka(11, 28)} transform={`translate(${x} ${y}) rotate(${kat})`} className={wlasne.kierunekTau} />;
}

const LITERY = {
  sigma: { znak: 'σ', tytul: 'Naprężenie normalne σ', tresc: 'Rozciąga albo ściska beton wzdłuż belki i wynika z momentu, dopóki beton jest cały.' },
  tau: { znak: 'τ', tytul: 'Naprężenie styczne τ', tresc: 'Próbuje przesunąć warstwy betonu po sobie, a jego wzór VS/(Ib) jest ważny, dopóki beton jest cały.' },
  tauZeSkrecaniem: { znak: 'τ', tytul: 'Naprężenie styczne τ', tresc: 'Od siły poprzecznej, ze wzoru VS/(Ib), i od skręcania, które w całym betonie jest największe w połowie boku, a w środku znika.' },
  s1: { znak: <Indeks litera="σ" indeks="1" />, tytul: 'Większe naprężenie główne σ₁', tresc: 'Najmocniejsze rozciąganie w tym punkcie, a beton pęka w poprzek niego.' },
  s2: { znak: <Indeks litera="σ" indeks="2" />, tytul: 'Mniejsze naprężenie główne σ₂', tresc: 'Najmocniejsze ściskanie w tym punkcie, zawsze prostopadłe do σ₁.' },
  alfa: { znak: 'α', tytul: 'Kąt główny α', tresc: 'O tyle rozciąganie σ₁ odchyla się od osi belki.' },
  dwaAlfa: { znak: '2α', tytul: 'Kąt 2α', tresc: 'Na kole kąt jest dwa razy większy niż na kostce i obraca się w tę samą stronę.' },
} as const satisfies Record<string, { znak: ReactNode; tytul: string; tresc: string }>;

/** Litera na rysunku. Objaśnienie jest to samo co na liście liczb, więc klawiatura zatrzymuje się tylko na liście. */
function Litera({ uchwyt, ktora, x, y, kotwica = 'middle' }: { uchwyt: UchwytDymkow; ktora: keyof typeof LITERY; x: number; y: number; kotwica?: 'start' | 'middle' | 'end' }) {
  const { znak, tytul, tresc } = LITERY[ktora];
  return <Pojecie powtorzone uchwyt={uchwyt} tytul={tytul} tresc={tresc}><text x={x} y={y} className={css.podpis} textAnchor={kotwica}>{znak}</text></Pojecie>;
}

export function Liczby({ kostka: { sigma, tau, s1, s2, kat }, skrecany, x, y, uchwyt }: { kostka: StanKostki; skrecany: boolean; x: number; y: number; uchwyt: UchwytDymkow }) {
  const wiersze = [
    { ...LITERY.sigma, wartosc: zapis(sigma, 2), jednostka: 'MPa' },
    { ...(skrecany ? LITERY.tauZeSkrecaniem : LITERY.tau), wartosc: zapis(tau, 2), jednostka: 'MPa' },
    { ...LITERY.s1, wartosc: zapis(s1, 2), jednostka: 'MPa' },
    { ...LITERY.s2, wartosc: zapis(s2, 2), jednostka: 'MPa' },
    { ...LITERY.alfa, wartosc: zapis(Math.abs(kat), 1), jednostka: '°' },
  ];
  return (
    <>
      {wiersze.map(({ znak, tytul, tresc, wartosc, jednostka }, i) => (
        <g key={tytul} transform={`translate(${x} ${y + i * WIERSZ})`}>
          <Pojecie uchwyt={uchwyt} tytul={tytul} tresc={tresc}>
            <rect x="-4" y="-15" width="24" height={WIERSZ} className={css.pole} data-pomocnicze="" />
            <text x="0" y="0" className={css.objasniony}>{znak}</text>
          </Pojecie>
          <text x="72" y="0" className={css.wartosc} textAnchor="end">{wartosc}</text>
          <text x={jednostka === '°' ? 73 : 77} y="0" className={css.podpis}>{jednostka}</text>
        </g>
      ))}
    </>
  );
}

export function Kolo({ kostka, fct, kolumna, cy, uchwyt }: { kostka: StanKostki; fct: number; kolumna: Kolumna; cy: number; uchwyt: UchwytDymkow }) {
  const id = useId();
  const k = koloMohra(kostka, { fct, od: kolumna.od, do: kolumna.do, cy, r: Math.min(PROMIEN, (kolumna.do - kolumna.od) / 2 - 22) });
  const srodek = (kolumna.od + kolumna.do) / 2;
  const zero = k?.zero ?? srodek;
  const [gora, dol] = [cy - PROMIEN - 8, cy + PROMIEN + 8];
  const osie = (
    <>
      <path d={`M${kolumna.od} ${cy}H${kolumna.do}M${zero} ${gora}V${dol}`} className={css.zero} />
      <Litera uchwyt={uchwyt} ktora="sigma" x={kolumna.do} y={cy - 6} kotwica="end" />
      <Litera uchwyt={uchwyt} ktora="tau" x={zero - 6} y={dol} kotwica="end" />
    </>
  );
  if (!k) return <>{osie}<circle cx={srodek} cy={cy} r="3" className={css.punktObciazenia} /></>;
  const { cx, r, scianka, naprzeciw } = k;
  const obrot = (2 * kostka.kat * Math.PI) / 180;
  // Łuk od ścianki do σ₁. Kąt 2α jest zawsze najwyżej półpełny.
  const luk = Math.abs(obrot) < 0.05 ? '' : `M${cx + 14 * Math.cos(obrot)} ${cy + 14 * Math.sin(obrot)}A14 14 0 0 ${kostka.kat > 0 ? 0 : 1} ${cx + 14} ${cy}`;
  const przyLuku = { x: cx + 25 * Math.cos(obrot / 2), y: cy + 25 * Math.sin(obrot / 2) };
  return (
    <>
      <defs><clipPath id={id}><rect x={k.fct ?? kolumna.do} y={cy - r - 1} width={kolumna.do + r} height={2 * r + 2} /></clipPath></defs>
      <Pojecie uchwyt={uchwyt} nazwa="koło Mohra" tytul="Koło Mohra" tresc="Każdy jego punkt to naprężenia na ściance ustawionej pod innym kątem, a na przecięciach z osią σ ścianki nic nie ścina.">
        <circle cx={cx} cy={cy} r={r} className={wlasne.kolo} />
        {k.fct === null ? null : <circle cx={cx} cy={cy} r={r} className={wlasne.zaDuzo} clipPath={`url(#${id})`} />}
      </Pojecie>
      {osie}
      {k.fct === null ? null : (
        <Pojecie uchwyt={uchwyt} tytul="Wytrzymałość betonu na rozciąganie" tresc={`Średnio ${zapis(fct, 1)} MPa, a gdy koło wyjdzie za tę linię, beton pęka.`}>
          <line x1={k.fct} x2={k.fct} y1={gora} y2={dol} className={wlasne.granica} />
          <text x={Math.min(k.fct, kolumna.do - 14)} y={gora - 4} className={css.objasniony} textAnchor="middle"><Indeks litera="f" indeks="ctm" /></text>
        </Pojecie>
      )}
      <path d={`M${naprzeciw.x} ${naprzeciw.y}L${scianka.x} ${scianka.y}`} className={wlasne.srednica} />
      <path d={luk} className={wlasne.luk} />
      <circle cx={naprzeciw.x} cy={naprzeciw.y} r="3" className={wlasne.pusty} />
      <circle cx={scianka.x} cy={scianka.y} r="3" className={wlasne.pelny} />
      <circle cx={cx + r} cy={cy} r="3.5" className={wlasne.rozciaganie} />
      <circle cx={cx - r} cy={cy} r="3.5" className={wlasne.sciskanie} />
      <Litera uchwyt={uchwyt} ktora="s1" x={cx + r + 6} y={cy + 15} kotwica="start" />
      <Litera uchwyt={uchwyt} ktora="s2" x={cx - r - 6} y={cy + 15} kotwica="end" />
      {luk ? <Litera uchwyt={uchwyt} ktora="dwaAlfa" x={przyLuku.x} y={przyLuku.y + 4} /> : null}
    </>
  );
}
