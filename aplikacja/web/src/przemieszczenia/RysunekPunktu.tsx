/** Konstrukcja, która przemieszcza się naprawdę, z punktem do prowadzenia po prętach. Przy punkcie stoi, o ile się przesunął i obrócił. */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { bezResztek, osOdksztalcona, skalaRuchu, type Policzony, type SkalaRuchu } from '@strzemie/uklady';
import { kierunkiPunktu, obrotPrzekroju, obrotPrzyPrzegubie, odPrzyczyn, przyczynaObciazenia, stronaKierunku, type Kierunek, type Punkt } from '@strzemie/metody';
import { grot } from '../schemat/ksztalty.ts';
import { PROG_RUCHU } from '../ui/kursor.tsx';
import { otworzKrok } from './Krok.tsx';
import { dana, literaRuchu, nazwaKierunku, ruch, ruchSlowami } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { PodpisyPretow } from './Podpisy.tsx';
import { Powiekszenie } from './Powiekszenie.tsx';
import { dobierzPowiekszenie, najblizszyPunkt, Nazwy, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, punktPreta, Schemat, Wymiary, wysokoscPieter, type Rzut } from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { stopnie, wypadkowa, type Kierunkowa } from './Wypadkowa.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

/** Punkt trzyma się węzła, gdy jest od niego bliżej niż tyle, px. */
const MAGNES = 11;
const KROK = 0.05;

/** Punkt w odległości `s` od początku pierwszego pręta, licząc pręty po kolei. */
function naDrodze(wynik: Policzony, s: number): Punkt {
  let zostalo = Math.max(s, 0);
  const { prety } = wynik.model;
  for (const p of prety) {
    if (zostalo <= p.L + 1e-9) return zostalo < 1e-6 ? { wezel: p.dane.od } : zostalo > p.L - 1e-6 ? { wezel: p.dane.do } : { pret: p.dane.id, x: Math.round(zostalo * 1000) / 1000 };
    zostalo -= p.L;
  }
  return { wezel: wymagane(prety.at(-1), 'pręt').dane.do };
}

/** Pręt i miejsce na nim, także dla węzła. */
export function miejscePunktu(wynik: Policzony, punkt: Punkt): { nr: number; x: number; droga: number } {
  let droga = 0;
  for (const p of wynik.model.prety) {
    if ('pret' in punkt ? p.dane.id === punkt.pret : p.dane.od === punkt.wezel || p.dane.do === punkt.wezel) {
      const x = 'pret' in punkt ? punkt.x : p.dane.od === punkt.wezel ? 0 : p.L;
      return { nr: p.nr, x, droga: droga + x };
    }
    droga += p.L;
  }
  return { nr: 0, x: 0, droga: 0 };
}

export function RysunekPunktu({ podstawa, wynik, punkt, kierunek, najwyzej }: { podstawa: Podstawa; wynik: Policzony; punkt: Punkt; kierunek: Kierunek; najwyzej: number }) {
  const { uklad, przyczyny, kratownica } = podstawa;
  const mnoznik = usePrzemieszczenia((s) => s.powiekszenie);
  const { stan } = useMemo(() => odPrzyczyn(wynik, przyczyny), [wynik, przyczyny]);
  const najwiekszy = useMemo(() => skalaRuchu(wynik, stan), [wynik, stan]);
  const m = miejscePunktu(wynik, punkt);
  const calosc = wynik.model.prety.reduce((s, p) => s + p.L, 0);
  const obracany = kratownica && 'pret' in punkt;
  const srodek = obracany ? wymagane(wynik.model.prety[m.nr], 'pręt').L / 2 : m.x;
  const przesuniecie = useMemo(() => {
    const p = wymagane(wynik.model.prety[m.nr], 'pręt');
    // Oś pręta w stu równych odstępach trafia w punkt co najmniej tak dokładnie, jak go widać.
    const t = osOdksztalcona(wynik, stan, m.nr, 100);
    const i = Math.min(Math.round((100 * srodek) / p.L), 100);
    return [wymagane(t[3 * i], 'wartość') / 1000, wymagane(t[3 * i + 1], 'wartość') / 1000] as const;
  }, [wynik, stan, m.nr, srodek]);
  const wartosci = useMemo(() => new Map(kierunkiPunktu(uklad, punkt).map((k): [Kierunek, number] => [k,
    k === 'poziomo' ? przesuniecie[0] : k === 'pionowo' ? -przesuniecie[1] : stronaKierunku(k) !== null && 'wezel' in punkt ? obrotPrzyPrzegubie(wynik, stan, punkt.wezel, k) : obrotPrzekroju(wynik, stan, m.nr, srodek)])), [uklad, wynik, stan, punkt, przesuniecie, m.nr, srodek]);

  const chwyt = useRef<SVGGElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [trzymany, ustawTrzymany] = useState(false);
  const belka = jestBelka(uklad);
  const pietra = wysokoscPieter(uklad);
  const margines = { gora: (belka ? 84 : 72) + pietra + (0), prawo: belka ? 40 : 112, dol: belka ? 158 : 84, lewo: belka ? 40 : 84 };

  const wskaz = (e: PointerEvent<SVGElement>, rzut: Rzut) => {
    const r = ramkaRysunku(e);
    const q = najblizszyPunkt(uklad, rzut, [e.clientX - r.left, e.clientY - r.top]);
    const p = wymagane(wynik.model.prety[q.pret], 'pręt');
    const px = q.x * rzut.skala;
    const dl = p.L * rzut.skala;
    // W kratownicy środek pręta znaczy cały pręt, a reszta najbliższy węzeł.
    const prog = kratownica ? dl * 0.3 : MAGNES;
    const nowy: Punkt = px < prog ? { wezel: p.dane.od } : dl - px < prog ? { wezel: p.dane.do } : { pret: p.dane.id, x: kratownica ? 0 : Math.round(q.x / KROK) * KROK };
    return { nowy, odleglosc: q.odleglosc };
  };
  const przesun = (nowy: Punkt) => flushSync(() => ustaw({ punkt: nowy, ciecia: [] }));

  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : KROK;
    const wezly = wynik.model.uklad.wezly;
    if (kratownica && 'wezel' in punkt && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const i = wezly.findIndex((w) => w.id === punkt.wezel) + (e.key === 'ArrowRight' ? 1 : -1);
      przesun({ wezel: wymagane(wezly[(i + wezly.length) % wezly.length], 'węzeł').id });
      return;
    }
    const s = { ArrowLeft: m.droga - krok, ArrowRight: m.droga + krok, Home: 0, End: calosc }[e.key];
    if (s === undefined) return;
    e.preventDefault();
    // Mijany węzeł zatrzymuje punkt, bo o węzły pyta się najczęściej, a krok zwykle by w nie nie trafił.
    let wezel = 0;
    const wezlyNaDrodze = wynik.model.prety.map((p) => (wezel += p.L));
    const mijany = e.key === 'Home' || e.key === 'End' ? undefined : wezlyNaDrodze.find((v) => (v - m.droga) * (v - s) < 0 && Math.abs(v - m.droga) > 1e-6);
    przesun(naDrodze(wynik, mijany ?? Math.min(Math.max(s, 0), calosc)));
  };
  const nazwa = 'wezel' in punkt ? `węzeł ${punkt.wezel}` : obracany ? `pręt ${punkt.pret}` : `pręt ${punkt.pret}, ${dana(punkt.x, 'm')} od ${wymagane(wynik.model.prety[m.nr], 'pręt').dane.od}`;

  return (
    <Plotno
      uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Konstrukcja po przemieszczeniu" poczatkowa={900}
      nad={(rzut) => {
        const skala = mnoznik * dobierzPowiekszenie(wynik, stan, rzut, 64);
        const [x, y] = punktPreta(pretNaEkranie(uklad, m.nr, rzut), srodek);
        const [px, py] = [x + przesuniecie[0] * skala * rzut.skala, y - przesuniecie[1] * skala * rzut.skala];
        return (
          <>
            <Odczyt x={px} y={py} kierunek={kierunek} razem={wypadkowa(przesuniecie[0], -przesuniecie[1])} wartosci={[...wartosci].filter(([q, v]) => q !== 'poziomo' || q === kierunek || !belka || bezResztek(v, najwiekszy.przesuniecie) !== 0)} najwiekszy={najwiekszy} />
            <Powiekszenie razy={skala} />
          </>
        );
      }}
      svg={{ 'data-trzymany': trzymany || undefined }}
    >
      {(rzut, { szer, wys }) => {
        const powiekszenie = mnoznik * dobierzPowiekszenie(wynik, stan, rzut, 64);
        const [x, y] = punktPreta(pretNaEkranie(uklad, m.nr, rzut), srodek);
        const k = powiekszenie * rzut.skala;
        const [px, py] = [x + przesuniecie[0] * k, y - przesuniecie[1] * k];
        return (
          <g>
            <rect
              width={szer} height={wys} className={css.tlo}
              onPointerDown={(e) => {
                if (e.button !== 0 || !e.isPrimary) return;
                start.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                const s = start.current;
                start.current = null;
                // Klik w pręt albo tuż obok stawia tam punkt.
                if (!s || Math.hypot(e.clientX - s.x, e.clientY - s.y) > PROG_RUCHU * 2) return;
                const { nowy, odleglosc } = wskaz(e, rzut);
                if (odleglosc < 26) przesun(nowy);
              }}
            />
            <Schemat uklad={uklad} rzut={rzut} cien />
            <Podpory uklad={uklad} rzut={rzut} />
            <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />
            <Odksztalcona wynik={wynik} stan={stan} rzut={rzut} powiekszenie={powiekszenie} />
            <PrzegubyPo podstawa={podstawa} wynik={wynik} stan={stan} rzut={rzut} powiekszenie={powiekszenie} />
            <PodpisyPretow podstawa={podstawa} rzut={rzut} /><Nazwy uklad={uklad} rzut={rzut} />
            {kratownica ? null : <Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 144 : 70, prawo: 84 }} zapis={dana} />}
            {obracany ? <path className={css.wybranyPret} d={(() => { const q = pretNaEkranie(uklad, m.nr, rzut); return `M${q.a[0]} ${q.a[1]}L${q.b[0]} ${q.b[1]}`; })()} /> : null}
            <Droga od={[x, y]} do={[px, py]} />
            <g
              ref={chwyt} role="slider" tabIndex={0} aria-label="Punkt na konstrukcji" aria-valuemin={0} aria-valuemax={Math.round(calosc * 100) / 100} aria-valuenow={Math.round(m.droga * 100) / 100}
              aria-valuetext={`${nazwa}, ${nazwaKierunku(kierunek)} ${ruch(wartosci.get(kierunek) ?? 0, kierunek, najwiekszy)}`} className={css.punkt} data-trzymany={trzymany || undefined} onKeyDown={klawisz}
              onPointerDown={(e) => {
                if (e.button !== 0 || !e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                e.currentTarget.focus({ preventScroll: true });
                ustawTrzymany(true);
              }}
              onPointerMove={(e) => {
                if (!trzymany) return;
                przesun(wskaz(e, rzut).nowy);
              }}
              onPointerUp={(e) => { if (trzymany) przesun(wskaz(e, rzut).nowy); ustawTrzymany(false); }} onPointerCancel={() => ustawTrzymany(false)}
            >
              <circle className={css.poleChwytu} cx={x} cy={y} r={22} />
              <circle className={css.uchwyt} cx={x} cy={y} r={8} />
            </g>
          </g>
        );
      }}
    </Plotno>
  );
}

function PrzegubyPo({ podstawa: { uklad }, wynik, stan, rzut, powiekszenie }: { podstawa: Podstawa; wynik: Policzony; stan: Parameters<typeof osOdksztalcona>[1]; rzut: Rzut; powiekszenie: number }) {
  const k = powiekszenie * rzut.skala;
  return (
    <g pointerEvents="none">
      {uklad.wezly.map((w, i) => {
        const konce = uklad.prety.flatMap((p) => [...(p.od === w.id ? [p.praca === 'osiowa' || p.koniecOd?.obrot === 'wolny'] : []), ...(p.do === w.id ? [p.praca === 'osiowa' || p.koniecDo?.obrot === 'wolny'] : [])]);
        if (!konce.some(Boolean)) return null;
        const [x, y] = rzut.px(w.x, w.y);
        const nr = wynik.model.numerWezla.get(w.id) ?? i;
        return <circle key={w.id} className={css.przegub} cx={x + k * wymagane(stan.ruch[6 * nr], 'ruch')} cy={y - k * wymagane(stan.ruch[6 * nr + 1], 'ruch')} r={4} />;
      })}
    </g>
  );
}

/** Składowe przy przesuniętym punkcie, a w przegubie obrót każdej strony i wzajemny. Klik w jedną rozpisuje ją w krokach poniżej. */
function Odczyt({ x, y, wartosci, kierunek, razem, najwiekszy }: { najwiekszy: SkalaRuchu; x: number; y: number; wartosci: readonly (readonly [Kierunek, number])[]; kierunek: Kierunek; razem: Kierunkowa | null }) {
  return (
    <div className={css.odczyt} data-karta="" style={{ '--x': `${x}px`, '--y': `${y}px`, '--ile': wartosci.length + Number(razem !== null) }} role="group" aria-label="Przemieszczenie punktu">
      {wartosci.map(([k, v]) => {
        const { liczba, strona } = ruchSlowami(v, k, najwiekszy);
        return (
          <button key={k} type="button" aria-pressed={k === kierunek} onClick={() => ustaw({ kierunek: k, ciecia: [], odsloniete: 0 })}>
            <i>{literaRuchu(k)}</i>{stronaKierunku(k) ? <sub>{stronaKierunku(k)}</sub> : null} <b>{liczba}</b> <span>{strona}</span>
          </button>
        );
      })}
      {razem ? <button type="button" onClick={() => otworzKrok('wynik')}><i>δ</i> <b>{ruch(razem.dlugosc, 'poziomo', najwiekszy)}</b> <span>{stopnie(razem.kat)} do poziomu</span></button> : null}
    </div>
  );
}

/** Dokąd poszedł punkt. Strzałka kończy się w jego nowym miejscu, a gdy jest krótsza od grotu, zostaje samo kółko. */
function Droga({ od: [x, y], do: [px, py] }: { od: readonly [number, number]; do: readonly [number, number] }) {
  const d = Math.hypot(px - x, py - y);
  const [ux, uy] = d > 0 ? [(px - x) / d, (py - y) / d] : [0, 0];
  if (d < 24) return <><line className={css.droga} x1={x} y1={y} x2={px} y2={py} /><circle className={css.poPrzesunieciu} cx={px} cy={py} r={5} /></>;
  return <g pointerEvents="none"><path className={css.trzonDrogi} d={`M${x} ${y}L${px - ux * 9} ${py - uy * 9}`} /><path className={css.grotX} d={grot(px, py, ux, uy, 12)} /></g>;
}
