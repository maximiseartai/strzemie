/**
 * Dwa wykresy i ich iloczyn. Wykres od obciążenia jest podzielony na figury z numerami, a każdy numer ma swój wiersz: pole razy rzędna
 * wykresu jednostkowego pod środkiem ciężkości. Wskazana figura zapala się na obu rysunkach naraz.
 */
import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Scissors } from 'lucide-react';
import { wartosc, type Policzony, type Rachunek, type Uklad } from '@strzemie/uklady';
import { doCyfr, linijkaMnozenia, type Ciecie, type Figura, type Mnozenie as Iloczyn, type Odcinek, type Praca, type LiterySztywnosci } from '@strzemie/metody';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { wKolorze, type ZnakStanu } from './kolory-stanow.ts';
import { Linijka } from './Linijka.tsx';
import { dana, W4 } from './liczby.ts';
import { glownyIloczyn } from './Skladniki.tsx';
import { jestBelka, Plotno } from './Plotno.tsx';
import {
  lamana, Nazwy, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, SilyWPretach, skalaWykresu, Wykres, type Punkt, type PretNaEkranie, type Rzut, type WielkoscWykresu,
} from './rysunek/index.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

interface Props {
  rzeczywisty: Rachunek;
  jednostkowy: Rachunek;
  praca: Praca;
  EI: number;
  litery: LiterySztywnosci;
  /** LaTeX: wykres od obciążenia, wykres jednostkowy i wielkość, która z nich wychodzi. */
  nazwy: { rzeczywisty: string; jednostkowy: string; wynik: string };
  stany?: { rzeczywisty: ZnakStanu; jednostkowy: ZnakStanu } | undefined;
  /** Rysowane na wykresie jednostkowym, na przykład siła 1. */
  naJednostkowym?: ((rzut: Rzut) => ReactNode) | undefined;
  /** Podział na figury do przesuwania. Brak = nie ma czego dzielić, bo rysunek jest tylko do obejrzenia. */
  podzial?: { ciecia: readonly Ciecie[]; onZmiana: (c: Ciecie[]) => void };
  jednostki: { rzeczywisty: string; jednostkowy: string };
  /** Zakryte iloczyny, do odgadnięcia. */
  zakryte?: boolean;
}

const NAZWA_FIGURY: Record<Figura['rodzaj'], string> = { prostokat: 'prostokąt', trojkat: 'trójkąt', parabola: 'parabola', szescienna: 'parabola sześcienna' };

export function Mnozenie({ rzeczywisty, jednostkowy, praca, EI, litery, nazwy, stany, naJednostkowym, podzial, jednostki, zakryte = false }: Props) {
  const [wskazana, wskaz] = useState<number | null>(null);
  const iloczyn = glownyIloczyn(praca);
  const wielkosc: WielkoscWykresu = iloczyn?.wielkosc === 'N' ? 'N' : 'M';
  const { uklad } = rzeczywisty.wynik.model;
  const belka = jestBelka(uklad);
  const figury = iloczyn?.figury ?? [];
  const czynna = wskazana !== null && wskazana < figury.length ? wskazana : null;
  if (litery === 'EA') return <MnozenieSil {...{ rzeczywisty, jednostkowy, EI, nazwy, jednostki, zakryte }} iloczyn={iloczyn} naJednostkowym={naJednostkowym} />;
  return (
    <div className={css.mnozenie} data-belka={belka || undefined}>
      <div className={css.dwaWykresy}>
        <figure data-stan={stany?.rzeczywisty}>
          <figcaption><Wzor tex={`${wKolorze(nazwy.rzeczywisty, stany?.rzeczywisty)}\\;[\\text{${jednostki.rzeczywisty}}]`} /></figcaption>
          <WykresZFigurami rachunek={rzeczywisty} wielkosc={wielkosc} iloczyn={iloczyn} czynna={czynna} onWskaz={wskaz} podzial={podzial} belka={belka} opis="Wykres od obciążenia, podzielony na figury" />
        </figure>
        <figure data-stan={stany?.jednostkowy}>
          <figcaption><Wzor tex={`${wKolorze(nazwy.jednostkowy, stany?.jednostkowy)}\\;[\\text{${jednostki.jednostkowy}}]`} /></figcaption>
          <WykresZRzedna rachunek={jednostkowy} wielkosc={wielkosc} iloczyn={iloczyn} czynna={czynna} belka={belka} nad={naJednostkowym} />
        </figure>
      </div>
      {!iloczyn || figury.length === 0 ? (
        <p>{Math.abs(praca.razem) < 1e-12 ? 'Wykresy nie mają wspólnego odcinka, na którym oba są różne od zera. Iloczyn jest zerem.' : 'Tutaj nie ma czego mnożyć. Całe przemieszczenie bierze się z pozostałych składników.'}</p>
      ) : (
        <TabelaFigur iloczyn={iloczyn} EI={EI} litery={litery} nazwy={nazwy} czynna={czynna} onWskaz={wskaz} prety={(o) => nazwaOdcinka(uklad, o)} zakryte={zakryte} />
      )}
      {iloczyn && figury.length > 0 && !zakryte ? <Linijka zapis={linijkaMnozenia(iloczyn, EI, litery, nazwy.wynik)} /> : null}
      {iloczyn && podzial && wielkosc === 'M' && figury.length > 0 ? <Podzial iloczyn={iloczyn} {...podzial} /> : null}
    </div>
  );
}

const nazwaOdcinka = (uklad: Uklad, o: Odcinek): string => o.prety.map((nr) => wymagane(uklad.prety[nr], 'pręt').id).join(', ');

const MARGINES = { gora: 58, prawo: 92, dol: 48, lewo: 72 };
const MARGINES_BELKI = { gora: 60, prawo: 40, dol: 66, lewo: 40 };
const NAJWYZSZA_RZEDNA = 40;

// ---------------------------------------------------------------- kratownica

/** W kratownicy siła jest na całym pręcie ta sama, więc zamiast figur jest tabela prętów: N razy N̄ razy długość. */
function MnozenieSil({ rzeczywisty, jednostkowy, iloczyn, EI, nazwy, jednostki, naJednostkowym, zakryte }: Omit<Props, 'praca' | 'litery' | 'podzial' | 'zakryte'> & { iloczyn: Iloczyn | undefined; zakryte: boolean }) {
  const [czynny, wskaz] = useState<number | null>(null);
  const { uklad } = rzeczywisty.wynik.model;
  const rysunek = (r: Rachunek, opis: string, nad?: Props['naJednostkowym']) => (
    <Plotno uklad={uklad} margines={{ gora: 60, prawo: 40, dol: 44, lewo: 40 }} najwyzej={280} opis={opis} poczatkowa={420}>
      {(rzut) => <><SilyWPretach wynik={r.wynik} stan={r.stan} rzut={rzut} zapis={W4} czynny={czynny} onWskaz={wskaz} /><Podpory uklad={r.wynik.model.uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />{nad?.(rzut)}</>}
    </Plotno>
  );
  const figury = iloczyn?.figury ?? [];
  const krotnosci = iloczyn?.odcinki.some((o) => Math.abs(o.sztywnosc / EI - 1) > 1e-6);
  return (
    <div className={css.mnozenie}>
      <div className={css.dwaWykresy}>
        <figure><figcaption><Wzor tex={`${nazwy.rzeczywisty}\\;[\\text{${jednostki.rzeczywisty}}]`} /></figcaption>{rysunek(rzeczywisty, 'Siły w prętach od obciążenia')}</figure>
        <figure><figcaption><Wzor tex={`${nazwy.jednostkowy}\\;[\\text{${jednostki.jednostkowy}}]`} /></figcaption>{rysunek(jednostkowy, 'Siły w prętach od siły 1', naJednostkowym)}</figure>
      </div>
      {!iloczyn || figury.length === 0 ? <p>Żaden pręt nie pracuje w obu stanach naraz. Iloczyn jest zerem.</p> : (
        <table className={css.figury} data-zakryte={zakryte || undefined}>
          <thead><tr><th scope="col">Pręt</th><th scope="col"><Wzor tex={'l\\;[\\text{m}]'} /></th><th scope="col"><Wzor tex={nazwy.rzeczywisty} /></th><th scope="col"><Wzor tex={nazwy.jednostkowy} /></th>{krotnosci ? <th scope="col">Przez</th> : null}<th scope="col">Iloczyn</th></tr></thead>
          <tbody>
            {figury.map((f, i) => {
              const o = wymagane(iloczyn.odcinki[f.odcinek], 'odcinek wykresu');

              return (
                <tr key={i} data-czynna={o.pret === czynny || undefined} onPointerEnter={() => wskaz(o.pret)} onPointerLeave={() => wskaz(null)}>
                  <th scope="row">{wymagane(uklad.prety[o.pret], 'pręt').id}</th><td>{W4(o.h)}</td><td>{W4(f.wysokosc)}</td><td>{W4(f.rzedna)}</td>{krotnosci ? <td>{W4(o.sztywnosc / EI)} EA</td> : null}<td><b>{W4(f.wklad * EI)}</b></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={krotnosci ? 5 : 4}><span className="tylko-czytnik">Razem </span><Wzor tex={`${nazwy.wynik}\\cdot EA`} /></th><td><b>{W4(iloczyn.suma * EI)}</b></td></tr></tfoot>
        </table>
      )}
      {iloczyn && figury.length > 0 && !zakryte ? <Linijka zapis={linijkaMnozenia(iloczyn, EI, 'EA', nazwy.wynik)} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- figury na rysunku

/** Miejsce na odcinku, m od jego początku, odsunięte o wartość wykresu. */
function naOdcinku(p: PretNaEkranie, o: Odcinek, t: number, px: number): Punkt {
  return punktPreta(p, o.od + t, px);
}

/** Obrys figury. Druga połowa trapezu leży na przekątnej, tak jak dzieli się go na kartce. */
export function obrysFigury(p: PretNaEkranie, o: Odcinek, f: Figura, px: number): Punkt[] {
  const [a, b] = [wymagane(o.rzeczywisty[0], 'wykres rzeczywisty'), wartosc(o.rzeczywisty, o.h)];
  const pkt = (t: number, v: number) => naOdcinku(p, o, t, v * px);
  switch (f.rodzaj) {
    case 'prostokat': return [pkt(0, 0), pkt(0, f.wysokosc), pkt(o.h, f.wysokosc), pkt(o.h, 0)];
    case 'trojkat':
      if (f.wierzcholek === 'od') return [pkt(0, 0), pkt(0, a), pkt(o.h, 0)];
      return a * b > 0 ? [pkt(0, a), pkt(o.h, b), pkt(o.h, 0)] : [pkt(0, 0), pkt(o.h, b), pkt(o.h, 0)];
    case 'parabola':
    case 'szescienna': {
      const prosta = (t: number) => a + ((b - a) * t) / o.h;
      const parabola = (t: number) => (f.rodzaj === 'parabola' ? (4 * f.wysokosc * t * (o.h - t)) / o.h ** 2 : wartosc(o.rzeczywisty, t) - prosta(t));
      const ile = 16;
      const tam = Array.from({ length: ile + 1 }, (_, i) => pkt((o.h * i) / ile, prosta((o.h * i) / ile) + parabola((o.h * i) / ile)));
      return [...tam, pkt(o.h, b), pkt(0, a)];
    }
    default: return f.rodzaj satisfies never;
  }
}

/** Środek ciężkości figury na ekranie, do postawienia numeru. */
function srodekObrysu(punkty: readonly Punkt[]): Punkt {
  let [A, x, y] = [0, 0, 0];
  punkty.forEach(([x1, y1], i) => {
    const [x2, y2] = wymagane(punkty[(i + 1) % punkty.length], 'punkt wykresu');
    const c = x1 * y2 - x2 * y1;
    A += c / 2;
    x += ((x1 + x2) * c) / 6;
    y += ((y1 + y2) * c) / 6;
  });
  return Math.abs(A) < 1e-6 ? wymagane(punkty[0], 'punkt wykresu') : [x / A, y / A];
}

function WykresZFigurami({ rachunek: r, wielkosc, iloczyn, czynna, onWskaz, podzial, belka, opis }: {
  rachunek: Rachunek; wielkosc: WielkoscWykresu; iloczyn: Iloczyn | undefined; czynna: number | null; onWskaz: (nr: number | null) => void; podzial: Props['podzial']; belka: boolean; opis: string;
}) {
  const { wynik, stan } = r;
  const { uklad } = wynik.model;
  const skala = useMemo(() => skalaWykresu(wynik, stan, wielkosc, NAJWYZSZA_RZEDNA), [wynik, stan, wielkosc]);
  const px = wielkosc === 'M' ? skala : -skala;
  return (
    <Plotno uklad={uklad} margines={belka ? MARGINES_BELKI : MARGINES} najwyzej={300} opis={opis} poczatkowa={420}>
      {(rzut) => {
        const figury = iloczyn?.figury.map((f) => {
          const o = wymagane(iloczyn.odcinki[f.odcinek], 'odcinek wykresu');
          const obrys = obrysFigury(pretNaEkranie(uklad, o.pret, rzut), o, f, px);
          return { obrys, srodek: srodekObrysu(obrys) };
        }) ?? [];
        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
            <Wykres wynik={wynik} stan={stan} wielkosc={wielkosc} rzut={rzut} skala={skala} zapis={W4} kolka={figury.map((f) => f.srodek)} />
            {figury.map(({ obrys }, i) => (
              <path key={i} className={css.figura} data-czynna={i === czynna || undefined} d={`${lamana(obrys)}Z`} onPointerEnter={() => onWskaz(i)} onPointerLeave={() => onWskaz(null)} onPointerDown={() => onWskaz(i)} />
            ))}
            {figury.map(({ srodek: [x, y] }, i) => (
              <g key={i} pointerEvents="none" className={css.numer} data-czynna={i === czynna || undefined}><circle cx={x} cy={y} r={8} /><text x={x} y={y + 4.5} textAnchor="middle">{i + 1}</text></g>
            ))}
            {belka ? <Nazwy uklad={uklad} rzut={rzut} /> : null}
            {podzial?.ciecia.map((c, i) => <Uchwyt key={i} c={c} wynik={wynik} rzut={rzut} onZmiana={(nowe) => podzial.onZmiana(podzial.ciecia.map((q, k) => (k === i ? nowe : q)))} />)}
          </>
        );
      }}
    </Plotno>
  );
}

function WykresZRzedna({ rachunek: { wynik, stan }, wielkosc, iloczyn, czynna, belka, nad }: {
  rachunek: Rachunek; wielkosc: WielkoscWykresu; iloczyn: Iloczyn | undefined; czynna: number | null; belka: boolean; nad: Props['naJednostkowym'];
}) {
  const { uklad } = wynik.model;
  const skala = useMemo(() => skalaWykresu(wynik, stan, wielkosc, NAJWYZSZA_RZEDNA), [wynik, stan, wielkosc]);
  const px = wielkosc === 'M' ? skala : -skala;
  return (
    <Plotno uklad={uklad} margines={belka ? MARGINES_BELKI : MARGINES} najwyzej={300} opis="Wykres jednostkowy" poczatkowa={420}>
      {(rzut) => {
        const f = czynna === null ? null : wymagane(iloczyn?.figury[czynna], 'figura');
        const o = f && wymagane(iloczyn?.odcinki[f.odcinek], 'odcinek wykresu');
        const p = o && pretNaEkranie(uklad, o.pret, rzut);
        const [od, dokad] = p ? [naOdcinku(p, o, f.srodek, 0), naOdcinku(p, o, f.srodek, f.rzedna * px)] : [null, null];
        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
            <Wykres wynik={wynik} stan={stan} wielkosc={wielkosc} rzut={rzut} skala={skala} zapis={W4} />
            {nad?.(rzut)}
            {f && od ? (
              <g pointerEvents="none" className={css.rzedna}>
                <line x1={od[0]} y1={od[1]} x2={dokad[0]} y2={dokad[1]} />
                <circle cx={dokad[0]} cy={dokad[1]} r={4} />
                <text x={dokad[0] + 8} y={dokad[1] + (dokad[1] >= od[1] ? 14 : -5)}>{W4(Math.abs(f.rzedna))}</text>
              </g>
            ) : null}
          </>
        );
      }}
    </Plotno>
  );
}

// ---------------------------------------------------------------- podział na figury

/** Różowa kreska w poprzek pręta: dzieli wykres w tym miejscu i jeździ po całym pręcie. */
function Uchwyt({ c, wynik, rzut, onZmiana }: { c: Ciecie; wynik: Policzony; rzut: Rzut; onZmiana: (c: Ciecie) => void }) {
  const [trzymany, ustawTrzymany] = useState(false);
  const p = pretNaEkranie(wynik.model.uklad, c.pret, rzut);
  const [g, d] = [punktPreta(p, c.x, -NAJWYZSZA_RZEDNA - 8), punktPreta(p, c.x, NAJWYZSZA_RZEDNA + 8)];
  const x = (v: number) => onZmiana({ ...c, x: Math.min(Math.max(Math.round(v * 100) / 100, 0.05), p.L - 0.05) });
  const prowadz = (e: PointerEvent<SVGGElement>) => {
    const r = ramkaRysunku(e);
    const t = ((e.clientX - r.left - p.a[0]) * p.wzdluz[0] + (e.clientY - r.top - p.a[1]) * p.wzdluz[1]) / rzut.skala;
    flushSync(() => x(t));
  };
  return (
    <g
      role="slider" tabIndex={0} aria-label="Miejsce podziału na figury" aria-valuemin={0} aria-valuemax={doCyfr(p.L, 4)} aria-valuenow={c.x} aria-valuetext={dana(c.x, 'm')} className={css.punkt} data-trzymany={trzymany || undefined}
      onKeyDown={(e: KeyboardEvent) => {
        const krok = { ArrowLeft: -0.05, ArrowRight: 0.05, ArrowUp: -0.05, ArrowDown: 0.05 }[e.key];
        if (krok === undefined) return;
        e.preventDefault();
        x(c.x + krok * (e.shiftKey ? 10 : 1));
      }}
      onPointerDown={(e) => { if (e.button === 0 && e.isPrimary) { e.currentTarget.setPointerCapture(e.pointerId); ustawTrzymany(true); } }}
      onPointerMove={(e) => { if (trzymany) prowadz(e); }} onPointerUp={(e) => { if (trzymany) prowadz(e); ustawTrzymany(false); }} onPointerCancel={() => ustawTrzymany(false)}
    >
      <line className={css.poleKreski} x1={g[0]} y1={g[1]} x2={d[0]} y2={d[1]} />
      <line className={css.kreskaPodzialu} x1={g[0]} y1={g[1]} x2={d[0]} y2={d[1]} />
      <circle className={css.uchwyt} cx={g[0]} cy={g[1]} r={7} />
    </g>
  );
}

function Podzial({ iloczyn, ciecia, onZmiana }: { iloczyn: Iloczyn } & NonNullable<Props['podzial']>) {
  const najdluzszy = iloczyn.odcinki.reduce((a, b) => (b.h > a.h ? b : a));
  return (
    <Przyciski>
      <Przycisk
        znak={Scissors} aria-pressed={ciecia.length > 0}
        onClick={() => onZmiana(ciecia.length > 0 ? [] : [{ pret: najdluzszy.pret, x: Math.round((najdluzszy.od + Math.min(najdluzszy.h, 1e9) / 3) * 100) / 100 }])}
      >Podziel inaczej</Przycisk>
    </Przyciski>
  );
}

// ---------------------------------------------------------------- iloczyny

function TabelaFigur({ iloczyn, EI, litery, nazwy, czynna, onWskaz, prety, zakryte }: {
  iloczyn: Iloczyn; EI: number; litery: LiterySztywnosci; nazwy: Props['nazwy']; czynna: number | null; onWskaz: (nr: number | null) => void; prety: (o: Odcinek) => string; zakryte: boolean;
}) {
  const krotnosci = iloczyn.odcinki.some((o) => Math.abs(o.sztywnosc / EI - 1) > 1e-6);
  const ulamek = (f: Figura) => (f.rodzaj === 'prostokat' ? '' : f.rodzaj === 'trojkat' ? '½ · ' : f.rodzaj === 'parabola' ? '⅔ · ' : '¼ · ');
  return (
    <table className={css.figury} data-zakryte={zakryte || undefined}>
      <thead>
        <tr>
          <th scope="col">Figura</th><th scope="col">Pole</th>
          <th scope="col"><Pojecie tytul="Rzędna" tresc="Wartość wykresu jednostkowego w miejscu, w którym leży środek ciężkości figury.">Rzędna</Pojecie></th>
          {krotnosci ? <th scope="col">Przez</th> : null}<th scope="col">Iloczyn</th>
        </tr>
      </thead>
      <tbody>
        {iloczyn.figury.map((f, i) => {
          const o = wymagane(iloczyn.odcinki[f.odcinek], 'odcinek wykresu');
          // Moment na rysunku nie ma znaku, bo mówi o nim strona. Iloczyn jest ujemny, gdy oba wykresy leżą po przeciwnych stronach.
          const [wys, rz] = [Math.abs(f.wysokosc), Math.abs(f.rzedna)];
          return (
            <tr key={i} data-czynna={i === czynna || undefined} onPointerEnter={() => onWskaz(i)} onPointerLeave={() => onWskaz(null)}>
              <th scope="row"><button type="button" onFocus={() => onWskaz(i)} onBlur={() => onWskaz(null)} onClick={() => onWskaz(i)}><i className="tylko-czytnik">Figura </i><span>{i + 1}</span><b>{NAZWA_FIGURY[f.rodzaj]}</b> <small><i className="tylko-czytnik">pręt </i>{prety(o)}</small></button></th>
              <td>{ulamek(f)}{W4(wys)} · {W4(f.podstawa)}</td><td>{W4(rz)}</td>
              {krotnosci ? <td>{Math.abs(o.sztywnosc / EI - 1) < 1e-6 ? litery : `${W4(o.sztywnosc / EI)} ${litery}`}</td> : null}
              <td><b>{W4(f.wklad * EI)}</b></td>
            </tr>
          );
        })}
      </tbody>
      <tfoot><tr><th scope="row" colSpan={krotnosci ? 4 : 3}><span className="tylko-czytnik">Razem </span><Wzor tex={`${nazwy.wynik}\\cdot ${litery}`} /></th><td><b>{W4(iloczyn.suma * EI)}</b></td></tr></tfoot>
    </table>
  );
}
