/**
 * Układ podstawowy do ręki. Każda więź jest różowa: klik ją zdejmuje, a w jej miejscu staje X. Koniec konstrukcji odchodzi od podpory
 * i idzie za ręką jeden do jednego, aż szczelina się zamknie. Zdjęta więź konieczna puszcza układ w ruch.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Policzony, UkladZmienny, WiezUkladu } from '@strzemie/uklady';
import { kluczWiezi, nalozenie, odPrzyczyn, przyczynaObciazenia, szczeliny, wiezi, wspolczynnik, type MetodaSil } from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { TELEFON } from '../stan/widok.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { KOLYSANIE_MS, useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import { dana, zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { PodpisyPretow } from './Podpisy.tsx';
import { Powiekszenie } from './Powiekszenie.tsx';
import {
  dobierzPowiekszenie, lamana, Nazwy, Obciazenia, Odksztalcona, Podpis, Podpory, pretNaEkranie, przesuniecieWezla, Schemat, Wymiary, wysokoscPieter, type Punkt, type Rzut,
} from './rysunek/index.ts';
import { przelaczWiez, ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

/** Szczelina na początku ma na ekranie tyle, a zamyka się sama, gdy zostaje z niej tyle, px. */
const SZCZELINA = 72;
const ZAPADKA = 3;
/** Kąt między końcami prętów pokazuje się na takim ramieniu, px. */
const RAMIE = 70;

/** Gdzie więź jest i w którą stronę działa X = 1, na ekranie. */
interface Miejsce {
  w: WiezUkladu;
  wezel: string;
  punkt: Punkt;
  /** null = moment albo przegub. */
  kierunek: Punkt | null;
  nazwa: string;
}

function miejsceWiezi(uklad: MetodaSil['uklad'], w: WiezUkladu, rzut: Rzut): Miejsce {
  if (w.co === 'koniec') {
    const nr = uklad.prety.findIndex((p) => p.id === w.pret);
    const p = uklad.prety[nr]!;
    const q = pretNaEkranie(uklad, nr, rzut);
    const wezel = w.koniec === 'od' ? p.od : p.do;
    if (w.ruch === 'wzdluz') return { w, wezel, punkt: [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2], kierunek: q.wzdluz, nazwa: `Przetnij pręt ${p.id}` };
    const [k, s] = w.koniec === 'od' ? [q.a, 1] as const : [q.b, -1] as const;
    const wezlowe = uklad.prety.filter((r) => r.od === wezel || r.do === wezel).length;
    // Przegub jednego z kilku prętów stoi na nim, a nie w węźle.
    const odsun = wezlowe > 2 ? 22 : 0;
    return { w, wezel, punkt: [k[0] + s * q.wzdluz[0] * odsun, k[1] + s * q.wzdluz[1] * odsun], kierunek: null, nazwa: `Wstaw przegub w ${wezel}${wezlowe > 2 ? `, pręt ${p.id}` : ''}` };
  }
  const id = w.co === 'podpora' ? w.wezel : '';
  const v = uklad.wezly.find((q) => q.id === id)!;
  const kat = ((v.podpora?.obrot?.z ?? 0) * Math.PI) / 180;
  const [c, s] = [Math.cos(kat), Math.sin(kat)];
  const kierunek: Punkt | null = w.ruch === 'x' ? [c, -s] : w.ruch === 'y' ? [-s, -c] : null;
  const co = { x: 'więź poziomą', y: 'więź pionową', wokolZ: 'więź, która trzyma obrót,' }[w.ruch as 'x' | 'y' | 'wokolZ'];
  return { w, wezel: id, punkt: rzut.px(v.x, v.y), kierunek, nazwa: `Zdejmij ${co} w ${id}` };
}

/** Gdzie stoi różowy znak więzi przy podporze: pod nią, obok niej albo nad nią, żeby trzy się nie przykrywały. */
function odsuniecie(m: Miejsce, uklad: MetodaSil['uklad']): Punkt {
  if (m.w.co === 'koniec') return [0, 0];
  const srodekX = uklad.wezly.reduce((s, w) => s + w.x, 0) / uklad.wezly.length;
  const wezel = uklad.wezly.find((w) => w.id === m.wezel)!;
  const bok = wezel.x <= srodekX ? -40 : 40;
  return m.kierunek === null ? [bok, -30] : m.w.ruch === 'x' ? [bok, 4] : [0, 44];
}

interface Props {
  podstawa: Podstawa;
  wynik: Policzony;
  metoda: MetodaSil | null;
  mechanizm: UkladZmienny | null;
  X: readonly number[];
  najwyzej: number;
}

export function RysunekSil({ podstawa, wynik, metoda, mechanizm, X, najwyzej }: Props) {
  const { uklad, przyczyny, kratownica } = podstawa;
  const mnoznik = usePrzemieszczenia((s) => s.powiekszenie);
  const zdjete = usePrzemieszczenia((s) => s.zdjete);
  const wszystkie = useMemo(() => wiezi(wynik), [wynik]);
  const klucze = new Set(zdjete.map(kluczWiezi));
  const belka = jestBelka(uklad);
  const telefon = useZapytanie(TELEFON);
  // Napis przy X potrzebuje miejsca za konstrukcją, a na telefonie staje po tej stronie, po której się mieści.
  const boki = telefon ? 62 : belka ? 90 : 132;
  const margines = { gora: (telefon ? 108 : 84) + wysokoscPieter(uklad.obciazenia), prawo: telefon || belka ? boki : 168, dol: belka ? 158 : 150, lewo: telefon || !belka ? boki : 70 };
  const czynna = metoda && metoda.zdjete.length > 0 ? metoda : null;
  // Skala rysunku zależy od szczeliny, z którą się zaczęło, więc podczas ciągnięcia stoi.
  const naStart = useMemo(() => (czynna ? odPrzyczyn(czynna.podstawowy, przyczyny) : odPrzyczyn(wynik, przyczyny)), [czynna, wynik, przyczyny]);
  const teraz = useMemo(() => (czynna ? nalozenie(czynna, przyczyny, X) : naStart), [czynna, przyczyny, X, naStart]);
  const puszczone = new Set(zdjete.flatMap((w) => (w.co === 'podpora' ? [w.wezel] : [])));
  const nakladki = (rzut: Rzut) => dobierzPowiekszenie(teraz.wynik, naStart.stan, rzut, SZCZELINA) * mnoznik;

  return (
    <Plotno uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Układ podstawowy" poczatkowa={900} nad={(rzut) => (mechanizm ? null : <Powiekszenie razy={nakladki(rzut)} />)} svg={{ className: css.glowny }}>
      {(rzut, { szer }) => {
        const powiekszenie = nakladki(rzut);
        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien />
            <Podpory uklad={uklad} rzut={rzut} puszczone={puszczone} />
            {mechanizm ? <Ruch uklad={uklad} mechanizm={mechanizm} rzut={rzut} /> : (
              <>
                <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />
                <Odksztalcona wynik={teraz.wynik} stan={teraz.stan} rzut={rzut} powiekszenie={powiekszenie} />
              </>
            )}
            <PodpisyPretow podstawa={podstawa} rzut={rzut} /><Nazwy uklad={uklad} rzut={rzut} />
            {kratownica ? null : <Wymiary {...(telefon ? { bezWysokosci: true } : {})} uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 146 : 84, prawo: telefon ? 34 : 136 }} zapis={dana} />}
            {wszystkie.map((w) => {
              const m = miejsceWiezi(uklad, w, rzut);
              return <ZnakWiezi key={kluczWiezi(w)} m={m} odsun={odsuniecie(m, uklad)} zdjeta={klucze.has(kluczWiezi(w))} />;
            })}
            {czynna ? zdjete.map((w, i) => <SilaX key={kluczWiezi(w)} i={i} metoda={czynna} podstawa={podstawa} X={X} rzut={rzut} szer={szer} powiekszenie={powiekszenie} stan={teraz.stan} m={miejsceWiezi(uklad, w, rzut)} />) : null}
          </>
        );
      }}
    </Plotno>
  );
}

// ---------------------------------------------------------------- więzi

/** Przycisk na rysunku. Wciśnięty znaczy, że więzi już nie ma. */
function ZnakWiezi({ m, odsun: [dx, dy], zdjeta }: { m: Miejsce; odsun: Punkt; zdjeta: boolean }) {
  const [x, y] = [m.punkt[0] + dx, m.punkt[1] + dy];
  const klawisz = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    przelaczWiez(m.w);
  };
  const strzalka = (): { linia: string; grot: string } => {
    // Przegub to puste kółko, więc nie ma w nim nic. Obrót to łuk, a przesunięcie strzałka.
    if (m.w.co === 'koniec' && m.kierunek === null) return { linia: '', grot: '' };
    if (m.kierunek === null) return luk(x, y, 5, 5, 170, 390, 6);
    const [ux, uy] = m.kierunek;
    if (m.w.co === 'koniec') return { linia: `M${x - uy * 5} ${y + ux * 5}L${x + uy * 5} ${y - ux * 5}`, grot: '' };
    return { linia: `M${x - ux * 5} ${y - uy * 5}L${x + ux * 2} ${y + uy * 2}`, grot: grot(x + ux * 6, y + uy * 6, ux, uy, 6) };
  };
  const znak = strzalka();
  return (
    <g role="button" tabIndex={0} aria-pressed={zdjeta} aria-label={m.nazwa} className={css.wiez} data-zdjeta={zdjeta || undefined} onClick={() => przelaczWiez(m.w)} onKeyDown={klawisz}>
      <title>{zdjeta ? 'Wstaw więź z powrotem' : m.nazwa}</title>
      <circle className={css.poleChwytu} cx={x} cy={y} r={16} />
      <circle className={css.kolkoWiezi} cx={x} cy={y} r={m.w.co === 'koniec' ? 7 : 10} />
      <path className={css.znakWiezi} d={znak.linia} /><path className={css.grotWiezi} d={znak.grot} />
    </g>
  );
}

// ---------------------------------------------------------------- X i szczelina

function SilaX({ i, metoda, podstawa, X, rzut, szer, powiekszenie, stan, m }: {
  i: number; metoda: MetodaSil; podstawa: Podstawa; X: readonly number[]; rzut: Rzut; szer: number; powiekszenie: number; stan: ReturnType<typeof nalozenie>['stan']; m: Miejsce;
}) {
  const { przyczyny } = podstawa;
  const luka = szczeliny(metoda, przyczyny, X)[i]!;
  const naJednostke = wspolczynnik(metoda, i, i);
  const [trzymany, ustawTrzymany] = useState(false);
  const start = useRef<{ x: number; y: number; X: number } | null>(null);
  const obrot = m.kierunek === null;
  const pxNa = powiekszenie * (obrot ? RAMIE : rzut.skala);
  const dalekie = przesuniecieWezla(stan, metoda.podstawowy.model.numerWezla.get(m.wezel)!, rzut, powiekszenie);
  const koniec: Punkt = m.w.co === 'koniec' && m.w.ruch === 'wzdluz' ? m.punkt : [m.punkt[0] + dalekie[0], m.punkt[1] + dalekie[1]];
  /** Bez tej siły szczelina jest zamknięta przy takim X, gdy pozostałe zostają. */
  const zamyka = X[i]! - luka / naJednostke;
  // Moment ciągnie się w pionie, a w górę zawsze znaczy: w stronę zamknięcia.
  const os: Punkt = obrot ? [0, -(Math.sign(zamyka) || 1)] : m.kierunek!;

  const nadaj = (x: number) => {
    const z = Math.abs((x - zamyka) * naJednostke * pxNa) < ZAPADKA ? zamyka : x;
    flushSync(() => ustaw((s) => ({ X: s.X.map((v, k) => (k === i ? z : v)) })));
  };
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    start.current = { x: e.clientX, y: e.clientY, X: X[i]! };
    ustawTrzymany(true);
  };
  const prowadz = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const px = (e.clientX - s.x) * os[0] + (e.clientY - s.y) * os[1];
    nadaj(s.X + px / (naJednostke * pxNa));
  };
  const pusc = () => { start.current = null; ustawTrzymany(false); };
  // Ostatni ruch palca bywa dostarczony dopiero razem z puszczeniem.
  const odloz = (e: PointerEvent) => { prowadz(e); pusc(); };
  const klawisz = (e: KeyboardEvent) => {
    const krok = (e.shiftKey ? 10 : 1) / (naJednostke * pxNa);
    const wGore = Math.abs(os[1]) >= Math.abs(os[0]) ? -Math.sign(os[1]) : Math.sign(os[0]);
    const nowe = { ArrowUp: X[i]! + krok * wGore, ArrowRight: X[i]! + krok * wGore, ArrowDown: X[i]! - krok * wGore, ArrowLeft: X[i]! - krok * wGore, Home: 0, End: zamyka }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    nadaj(nowe);
  };

  const jednostka = obrot ? 'kNm' : 'kN';
  const tekst = `X${'₁₂₃₄₅₆₇₈₉'[i] ?? i + 1} = ${zJednostka(X[i]!, jednostka)}`;
  const zamknieta = Math.abs(luka * pxNa) < 0.5;
  const [ux, uy] = m.kierunek ?? [0, -1];
  const D = 52;
  /** Uchwyt momentu stoi nad obciążeniem, żeby dało się go złapać. */
  const NAD = 62;
  const uchwyt: Punkt = obrot ? [koniec[0], koniec[1] - NAD] : [koniec[0] - ux * D, koniec[1] - uy * D];
  // Moment nadliczbowy przy podporze to jeden łuk, a w przegubie para: po jednym na każdy koniec.
  const luki = !obrot ? [] : m.w.co === 'koniec' ? [luk(koniec[0], koniec[1], 24, 24, 200, 120, 9), luk(koniec[0], koniec[1], 24, 24, -20, 60, 9)] : [luk(koniec[0], koniec[1], 24, 24, 60, -200, 10)];
  const linia = obrot ? `${lamana([[koniec[0], koniec[1] - 26], uchwyt])}${luki.map((l) => l.linia).join('')}` : lamana([uchwyt, [koniec[0] - ux * 15, koniec[1] - uy * 15]]);
  const groty = obrot ? luki.map((l) => l.grot).join('') : grot(koniec[0] - ux * 6, koniec[1] - uy * 6, ux, uy, 12);
  // Szczelina liczy się od miejsca podpory, które przy osiadaniu też się przesunęło.
  const prawa = przyczyny.includes('osiadanie') ? metoda.prawa[i]! : 0;
  const podpora: Punkt = [m.punkt[0] + ux * prawa * pxNa, m.punkt[1] + uy * prawa * pxNa];
  const brzeg: Punkt = [podpora[0] + ux * luka * pxNa, podpora[1] + uy * luka * pxNa];
  const bok: Punkt = [-uy, ux];
  const O = 20;
  const brakuje = zamknieta ? 'szczelina zamknięta' : `${obrot ? 'kąt' : 'szczelina'} ${zJednostka(Math.abs(1000 * luka), obrot ? 'mrad' : 'mm')}`;
  // Napis stoi za strzałką: przy pionowej z prawej, a przy poziomej na jej przedłużeniu.
  const miejsca = 18 + szerokoscTekstu(brakuje, PISMO);
  const zLewej = uchwyt[0] - miejsca > 0 && (ux > 0.5 || uchwyt[0] + miejsca > szer);
  // Przy poziomej strzałce bez miejsca za nią oba wiersze stają nad nią.
  const nad = Math.abs(ux) > 0.5 && zLewej !== ux > 0.5;
  const napis = nad ? { x: Math.max(uchwyt[0] - 8, 2), kotwica: 'start' as const } : { x: uchwyt[0] + (zLewej ? -14 : 14), kotwica: zLewej ? 'end' as const : 'start' as const };
  return (
    <g>
      {!obrot && !zamknieta && m.w.co === 'podpora' ? (
        <g pointerEvents="none" className={css.szczelina}>
          <path d={[podpora, brzeg].map((q) => lamana([[q[0] + bok[0] * 4, q[1] + bok[1] * 4], [q[0] + bok[0] * (O + 5), q[1] + bok[1] * (O + 5)]])).join('')} />
          <path d={lamana([[podpora[0] + bok[0] * O, podpora[1] + bok[1] * O], [brzeg[0] + bok[0] * O, brzeg[1] + bok[1] * O]])} />
        </g>
      ) : null}
      {zamknieta ? <circle className={css.zamknieta} cx={koniec[0]} cy={koniec[1]} r={7} pointerEvents="none" /> : null}
      <g
        role="slider" tabIndex={0} aria-label={`Siła X${i + 1} w miejscu zdjętej więzi w ${m.wezel}`} aria-valuemin={-1e6} aria-valuemax={1e6} aria-valuenow={Math.round(X[i]! * 1000) / 1000}
        aria-valuetext={`${tekst}, ${brakuje}`} className={css.silaX} data-trzymany={trzymany || undefined}
        onPointerDown={chwyc} onPointerMove={prowadz} onPointerUp={odloz} onPointerCancel={pusc} onKeyDown={klawisz}
      >
        <path className={css.trzonX} d={linia} />
        <path className={css.grotX} d={groty} />
        <circle className={css.poleChwytu} cx={koniec[0]} cy={koniec[1]} r={obrot ? 0 : 22} />
        <circle className={css.poleChwytu} cx={uchwyt[0]} cy={uchwyt[1]} r={22} />
        <circle className={css.uchwyt} cx={uchwyt[0]} cy={uchwyt[1]} r={8} />
      </g>
      <g className={css.nazwaX}><Podpis {...napis} y={uchwyt[1] - (nad ? 29 : 2)} tekst={tekst} mocny /></g>
      <Podpis {...napis} y={uchwyt[1] + (nad ? -14 : 13)} tekst={brakuje} />
    </g>
  );
}

// ---------------------------------------------------------------- mechanizm

const NAJDALEJ = 34;

/** Układ bez więzi koniecznej kołysze się tak, jak pozwalają podpory. */
function Ruch({ uklad, mechanizm, rzut }: { uklad: MetodaSil['uklad']; mechanizm: UkladZmienny; rzut: Rzut }) {
  const gra = useKolysanie((s) => s.gra);
  const sciezka = useRef<SVGPathElement>(null);
  const [poczatek] = useState(() => performance.now());
  useEffect(() => {
    const ruch = new Map(mechanizm.ruch.prety.map((p) => [p.id, p]));
    const narysuj = (u: number) => sciezka.current?.setAttribute('d', uklad.prety.map((p, nr) => {
      const q = pretNaEkranie(uklad, nr, rzut);
      const r = ruch.get(p.id);
      const k = u * NAJDALEJ;
      return r ? lamana([[q.a[0] + k * r.od[0], q.a[1] - k * r.od[1]], [q.b[0] + k * r.do[0], q.b[1] - k * r.do[1]]]) : lamana([q.a, q.b]);
    }).join(''));
    if (!gra) { narysuj(1); return; }
    let id = 0;
    const klatka = (t: number) => { narysuj(wychylenie((t - poczatek) % KOLYSANIE_MS)); id = requestAnimationFrame(klatka); };
    id = requestAnimationFrame(klatka);
    return () => cancelAnimationFrame(id);
  }, [gra, mechanizm, rzut, uklad, poczatek]);
  return <path ref={sciezka} className={css.mechanizm} data-mechanizm="" pointerEvents="none" />;
}

/** Zamyka wszystkie szczeliny płynnym ruchem, który chwycona siła przerywa. */
export function useZamykanie(): (cel: readonly number[]) => void {
  const id = useRef(0);
  useEffect(() => {
    const przerwij = () => cancelAnimationFrame(id.current);
    window.addEventListener('pointerdown', przerwij, true);
    return () => { przerwij(); window.removeEventListener('pointerdown', przerwij, true); };
  }, []);
  return (cel) => {
    cancelAnimationFrame(id.current);
    if (!useKolysanie.getState().gra) { ustaw({ X: [...cel] }); return; }
    const od = usePrzemieszczenia.getState().X;
    const start = performance.now();
    const klatka = (t: number) => {
      const u = Math.min(Math.max(t - start, 0) / 600, 1);
      // Ta sama krzywa co --ease-out, w przybliżeniu.
      const e = 1 - (1 - u) ** 4;
      ustaw({ X: cel.map((v, i) => (u === 1 ? v : od[i]! + (v - od[i]!) * e)) });
      if (u < 1) id.current = requestAnimationFrame(klatka);
    };
    id.current = requestAnimationFrame(klatka);
  };
}
