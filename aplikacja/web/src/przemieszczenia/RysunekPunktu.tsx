/** Konstrukcja, która przemieszcza się naprawdę, z punktem do prowadzenia po prętach. Przy punkcie stoi, o ile się przesunął i obrócił. */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { osOdksztalcona, przedzialyPreta, wartosc, type Policzony } from '@strzemie/uklady';
import { kierunkiPunktu, odPrzyczyn, przyczynaObciazenia, type Kierunek, type Punkt } from '@strzemie/metody';
import { TELEFON } from '../stan/widok.ts';
import { PROG_RUCHU, useZapytanie } from '../ui/kursor.tsx';
import { dana, LITERA_TEKST, NAZWA_KIERUNKU, ruch, ruchSlowami } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { PodpisyPretow } from './Podpisy.tsx';
import { Powiekszenie } from './Powiekszenie.tsx';
import { dobierzPowiekszenie, najblizszyPunkt, Nazwy, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, punktPreta, Schemat, Wymiary, wysokoscPieter, type Rzut } from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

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
  return { wezel: prety.at(-1)!.dane.do };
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
  const m = miejscePunktu(wynik, punkt);
  const calosc = wynik.model.prety.reduce((s, p) => s + p.L, 0);
  const obracany = kratownica && 'pret' in punkt;
  const srodek = obracany ? wynik.model.prety[m.nr]!.L / 2 : m.x;
  const przesuniecie = useMemo(() => {
    const p = wynik.model.prety[m.nr]!;
    // Oś pręta w stu równych odstępach trafia w punkt co najmniej tak dokładnie, jak go widać.
    const t = osOdksztalcona(wynik, stan, m.nr, 100);
    const i = Math.min(Math.round((100 * srodek) / p.L), 100);
    return [t[3 * i]! / 1000, t[3 * i + 1]! / 1000] as const;
  }, [wynik, stan, m.nr, srodek]);
  const kat = useMemo(() => obrotW(wynik, stan, m.nr, srodek), [wynik, stan, m.nr, srodek]);
  const wartosci: Record<Kierunek, number> = { poziomo: przesuniecie[0], pionowo: -przesuniecie[1], obrot: kat };

  const chwyt = useRef<SVGGElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [trzymany, ustawTrzymany] = useState(false);
  const belka = jestBelka(uklad);
  const telefon = useZapytanie(TELEFON);
  const pietra = wysokoscPieter(uklad.obciazenia);
  const margines = { gora: (belka ? 84 : 72) + pietra + (telefon ? 26 : 0), prawo: belka ? 40 : telefon ? 66 : 112, dol: belka ? 158 : 84, lewo: belka ? 40 : telefon ? 66 : 84 };

  const wskaz = (e: PointerEvent<SVGElement>, rzut: Rzut) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const q = najblizszyPunkt(uklad, rzut, [e.clientX - r.left, e.clientY - r.top]);
    const p = wynik.model.prety[q.pret]!;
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
      przesun({ wezel: wezly[(i + wezly.length) % wezly.length]!.id });
      return;
    }
    const s = { ArrowLeft: m.droga - krok, ArrowRight: m.droga + krok, Home: 0, End: calosc }[e.key];
    if (s === undefined) return;
    e.preventDefault();
    przesun(naDrodze(wynik, Math.min(Math.max(s, 0), calosc)));
  };
  const nazwa = 'wezel' in punkt ? `węzeł ${punkt.wezel}` : obracany ? `pręt ${punkt.pret}` : `pręt ${punkt.pret}, ${dana(punkt.x, 'm')} od ${wynik.model.prety[m.nr]!.dane.od}`;

  return (
    <Plotno
      uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Konstrukcja po przemieszczeniu" poczatkowa={900}
      nad={(rzut) => {
        const skala = mnoznik * dobierzPowiekszenie(wynik, stan, rzut, 64);
        const [x, y] = punktPreta(pretNaEkranie(uklad, m.nr, rzut), srodek);
        const [px, py] = [x + przesuniecie[0] * skala * rzut.skala, y - przesuniecie[1] * skala * rzut.skala];
        return (
          <>
            <Odczyt x={px} y={py} wartosci={wartosci} kierunek={kierunek} mozliwe={kierunkiPunktu(uklad, punkt).filter((q) => q !== 'poziomo' || q === kierunek || !belka || Math.abs(wartosci.poziomo) > 1e-9)} />
            <Powiekszenie razy={skala} />
          </>
        );
      }}
      svg={{ 'data-trzymany': trzymany || undefined, className: css.glowny } as React.SVGProps<SVGSVGElement>}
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
            {kratownica ? null : <Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 144 : 70, prawo: telefon ? 38 : 84 }} zapis={dana} />}
            {obracany ? <path className={css.wybranyPret} d={(() => { const q = pretNaEkranie(uklad, m.nr, rzut); return `M${q.a[0]} ${q.a[1]}L${q.b[0]} ${q.b[1]}`; })()} /> : null}
            <line className={css.droga} x1={x} y1={y} x2={px} y2={py} />
            <circle className={css.poPrzesunieciu} cx={px} cy={py} r={5} />
            <g
              ref={chwyt} role="slider" tabIndex={0} aria-label="Punkt na konstrukcji" aria-valuemin={0} aria-valuemax={Math.round(calosc * 100) / 100} aria-valuenow={Math.round(m.droga * 100) / 100}
              aria-valuetext={`${nazwa}, ${NAZWA_KIERUNKU[kierunek]} ${ruch(wartosci[kierunek], kierunek)}`} className={css.punkt} data-trzymany={trzymany || undefined} onKeyDown={klawisz}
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

/** Obrót przekroju, dodatni zgodnie z zegarem. W pręcie kratownicy to obrót całego pręta. */
function obrotW(wynik: Policzony, stan: Parameters<typeof osOdksztalcona>[1], nr: number, x: number): number {
  const p = wynik.model.prety[nr]!;
  // Pochodna ugięcia w dół. Pręt poziomy narysowany w prawo opada przy obrocie zgodnym z zegarem.
  const q = przedzialyPreta(wynik, stan, nr, 'w').findLast((r) => r.od <= x + 1e-9)!;
  const pochodna = Float64Array.from({ length: q.a.length - 1 }, (_, k) => (k + 1) * q.a[k + 1]!);
  const znak = Math.sign(p.osie[0]! * p.osie[4]! - p.osie[1]! * p.osie[3]!);
  return wartosc(pochodna, Math.min(x, q.do) - q.od) * znak;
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
        return <circle key={w.id} className={css.przegub} cx={x + k * stan.ruch[6 * nr]!} cy={y - k * stan.ruch[6 * nr + 1]!} r={4} />;
      })}
    </g>
  );
}

/** Trzy składowe przy przesuniętym punkcie. Klik w jedną rozpisuje ją w krokach poniżej. */
function Odczyt({ x, y, wartosci, kierunek, mozliwe }: { x: number; y: number; wartosci: Record<Kierunek, number>; kierunek: Kierunek; mozliwe: readonly Kierunek[] }) {
  return (
    <div className={css.odczyt} style={{ '--x': `${x}px`, '--y': `${y}px` } as React.CSSProperties} role="group" aria-label="Przemieszczenie punktu">
      {mozliwe.map((k) => {
        const { liczba, strona } = ruchSlowami(wartosci[k], k);
        return (
          <button key={k} type="button" aria-pressed={k === kierunek} onClick={() => ustaw({ kierunek: k, ciecia: [], odsloniete: 0 })}>
            <i>{LITERA_TEKST[k]}</i> <b>{liczba}</b> <span>{strona}</span>
          </button>
        );
      })}
    </div>
  );
}
