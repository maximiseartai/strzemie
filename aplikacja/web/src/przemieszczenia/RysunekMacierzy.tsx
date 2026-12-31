/**
 * Konstrukcja i jej macierz obok siebie. Klik w pręt zapala pola, do których dokłada, a wskazane pole kᵢⱼ przesuwa węzeł o 1 w kierunku j
 * i pokazuje reakcję w kierunku i, bo tym ta liczba jest.
 */
import { najechanie } from '../gest/najechanie.ts';
import { useMemo, type KeyboardEvent } from 'react';
import { bezResztek, type Uklad } from '@strzemie/uklady';
import { przyczynaObciazenia, stanPrzyQ, wszystkiePrzemieszczenia, zredukowany, type KoniecElementu, type MetodaMacierzowa } from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { Powiekszenie } from './Powiekszenie.tsx';
import {
  dobierzPowiekszenie, lamana, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, przesuniecieWezla, Przeguby, Schemat, wysokoscPieter, type Punkt, type Rzut,
} from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { zapisMacierzy } from './zapis-macierzy.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJDALEJ = 46;

export const wybierzElement = (nr: number): void => ustaw((s) => ({ element: s.element === nr ? null : nr, pole: null }));
/** Które pręty dokładają coś do pola. */
export const wPolu = (m: MetodaMacierzowa, i: number, j: number) => m.elementy.flatMap((e) => { const [a, b] = [e.numery.indexOf(i), e.numery.indexOf(j)]; return a < 0 || b < 0 ? [] : [{ e, ile: wymagane(e.K[a]?.[b], 'wyraz macierzy sztywności') }]; });

export function RysunekMacierzy({ podstawa, metoda: m, najwyzej }: { podstawa: Podstawa; metoda: MetodaMacierzowa; najwyzej: number }) {
  return (
    <div className={css.zMacierza}>
      <Konstrukcja podstawa={podstawa} m={m} najwyzej={najwyzej} />
      <Mapa m={m} litery={podstawa.litery} />
    </div>
  );
}

function Konstrukcja({ podstawa: { uklad, przyczyny }, m, najwyzej }: { podstawa: Podstawa; m: MetodaMacierzowa; najwyzej: number }) {
  const { element, pole, etap, mnoznik } = { ...usePrzemieszczenia(), mnoznik: usePrzemieszczenia((s) => s.powiekszenie) };
  const belka = jestBelka(uklad);
  const margines = { gora: 78 + wysokoscPieter(uklad), prawo: 64, dol: belka ? 84 : 64, lewo: 64 };
  const wynik = useMemo(() => stanPrzyQ(m, przyczyny, wszystkiePrzemieszczenia(m, przyczyny, zredukowany(m, przyczyny).q)), [m, przyczyny]);
  const jednostkowy = useMemo(() => (pole && !wymagane(m.przemieszczenia[pole[1]], 'przemieszczenie').wPrzegubie ? stanPrzyQ(m, [], m.przemieszczenia.map((_, k) => Number(k === pole[1]))) : null), [m, pole]);
  const widoczny = jednostkowy ?? (etap === 'rozwiazana' ? wynik : null);
  const razy = (rzut: Rzut) => (widoczny ? dobierzPowiekszenie(widoczny.wynik, widoczny.stan, rzut, NAJDALEJ) * (jednostkowy ? 1 : mnoznik) : 1);
  const czynny = m.elementy.find((e) => e.nr === element) ?? null;
  const zapalone = new Set(pole ?? czynny?.numery ?? []);
  return (
    <Plotno uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Konstrukcja z numerami przemieszczeń" poczatkowa={620} nad={(rzut) => (widoczny && !jednostkowy ? <Powiekszenie razy={razy(rzut)} /> : null)}>
      {(rzut) => {
        const k = razy(rzut);
        return (
          <>
            {czynny ? <Zaznaczony uklad={uklad} nr={czynny.nr} rzut={rzut} /> : null}
            <Schemat uklad={uklad} rzut={rzut} cien={widoczny !== null} /><Podpory uklad={uklad} rzut={rzut} />
            {jednostkowy ? null : <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />}
            {widoczny ? <Odksztalcona wynik={widoczny.wynik} stan={widoczny.stan} rzut={rzut} powiekszenie={k} /> : <Przeguby uklad={uklad} rzut={rzut} />}
            {/* Łuk obrotu zajmuje miejsce, w którym zwykle stoi nazwa węzła, więc tutaj jest ona zawsze z lewej pod węzłem. */}
            {uklad.wezly.map((w) => { const [x, y] = rzut.px(w.x, w.y); return <text key={w.id} className={css.nazwaWezla} pointerEvents="none" x={x - 18} y={y + 21} textAnchor="middle">{w.id}</text>; })}
            {m.przemieszczenia.map((_, i) => {
              const { nr } = wymagane(m.przemieszczenia[i], 'przemieszczenie');
              const d: Punkt = jednostkowy && pole?.[1] === i ? przesuniecieWezla(jednostkowy.stan, nr, rzut, k) : [0, 0];
              return <Strzalka key={i} m={m} i={i} rzut={rzut} przesuniecie={d} zapalona={zapalone.has(i)} skreslona={etap !== 'calosc' && !m.wolne.includes(i)} />;
            })}
            {m.elementy.map((e) => <Numer key={e.id} uklad={uklad} nr={e.nr} nazwa={e.id} rzut={rzut} wybrany={e.nr === element} />)}
          </>
        );
      }}
    </Plotno>
  );
}

const Zaznaczony = ({ uklad, nr, rzut }: { uklad: Uklad; nr: number; rzut: Rzut }) => { const { a, b } = pretNaEkranie(uklad, nr, rzut); return <path className={css.wybranyPret} pointerEvents="none" d={lamana([a, b])} />; };

/** Numer elementu na pręcie. Razem z całym prętem jest przyciskiem. */
function Numer({ uklad, nr, nazwa, rzut, wybrany }: { uklad: Uklad; nr: number; nazwa: string; rzut: Rzut; wybrany: boolean }) {
  const { a, b } = pretNaEkranie(uklad, nr, rzut);
  // Bliżej początku niż środek, bo tam stoi zwykle obciążenie.
  const [x, y] = [a[0] + (b[0] - a[0]) * 0.42, a[1] + (b[1] - a[1]) * 0.42];
  const klawisz = (e: KeyboardEvent) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); wybierzElement(nr); };
  return (
    <g role="button" tabIndex={0} aria-pressed={wybrany} aria-label={`Element ${nr + 1}, pręt ${nazwa}`} className={css.wiez} data-wybrany={wybrany || undefined} onClick={() => wybierzElement(nr)} onKeyDown={klawisz}>
      <path className={css.polePreta} d={lamana([a, b])} />
      <circle className={css.kolkoWiezi} cx={x} cy={y} r={10} /><text className={css.numerPreta} x={x} y={y + 4.5} textAnchor="middle">{nr + 1}</text>
    </g>
  );
}

const OD_PRZEGUBU = 26;

function naPrecie({ uklad }: MetodaMacierzowa, { pret, koniec }: KoniecElementu, rzut: Rzut): Punkt {
  const { a, b } = pretNaEkranie(uklad, uklad.prety.findIndex((p) => p.id === pret), rzut);
  const [stad, dokad] = koniec === 'od' ? [a, b] : [b, a];
  const L = Math.hypot(dokad[0] - stad[0], dokad[1] - stad[1]);
  const t = Math.min(OD_PRZEGUBU / L, 0.4);

  return [stad[0] + t * (dokad[0] - stad[0]), stad[1] + t * (dokad[1] - stad[1])];
}

/** Dodatni kierunek przemieszczenia i jego numer. */
function Strzalka({ m, i, rzut, przesuniecie: [px, py], zapalona, skreslona }: { m: MetodaMacierzowa; i: number; rzut: Rzut; przesuniecie: Punkt; zapalona: boolean; skreslona: boolean }) {
  const { nr, kierunek, wPrzegubie } = wymagane(m.przemieszczenia[i], 'przemieszczenie');
  const w = wymagane(m.uklad.wezly[nr], 'węzeł');
  const [x0, y0] = wPrzegubie ? naPrecie(m, wPrzegubie, rzut) : rzut.px(w.x, w.y);
  const [x, y] = [x0 + px, y0 + py];
  const znak = (): { linia: string; grot: string; napis: Punkt } => {
    if (!kierunek) { const l = luk(x, y, 17, 17, 195, 285, 7); return { ...l, napis: [x - 21, y - 14] }; }
    const [dx, dy] = kierunek;
    // Strzałka stoi obok osi pręta, żeby nie leżała ani na nim, ani na podporze.
    const [sx, sy] = Math.abs(dx) > Math.abs(dy) ? [x + dx * 10, y - 11] : [x + 15, y + dy * 6];
    return { linia: lamana([[sx, sy], [sx + dx * 16, sy + dy * 16]]), grot: grot(sx + dx * 23, sy + dy * 23, dx, dy, 8), napis: [sx + dx * 32 + (Math.abs(dy) > 0.5 ? 8 : 0), sy + dy * 22 + 4] };
  };
  const s = znak();
  return (
    <g pointerEvents="none" className={css.strzalkaQ} data-zapalona={zapalona || undefined} data-skreslona={skreslona || undefined}>
      <path d={s.linia} /><path d={s.grot} /><text x={s.napis[0]} y={s.napis[1]} textAnchor="middle">{i + 1}</text>
    </g>
  );
}

// ---------------------------------------------------------------- mapa macierzy

const [MAPA, NAJWIEKSZE, NAJMNIEJSZE, OPIS] = [290, 32, 12, 18];

/** Cała macierz naraz: gdzie coś jest, gdzie spotykają się dwa pręty i co znika razem z podporami. Liczby stoją w kroku z agregacją. */
function Mapa({ m, litery }: { m: MetodaMacierzowa; litery: string }) {
  const { element, pole, etap } = usePrzemieszczenia();
  const n = m.przemieszczenia.length;
  const bok = Math.max(Math.min(Math.floor(MAPA / n), NAJWIEKSZE), NAJMNIEJSZE);
  const czynny = m.elementy.find((e) => e.nr === element);
  const wolne = new Set(m.wolne);
  const rozmiar = OPIS + n * bok + 2;
  const wskaz = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [i, j] = [Math.floor((e.clientY - r.top - OPIS) / bok), Math.floor((e.clientX - r.left - OPIS) / bok)];
    const wewnatrz = i >= 0 && j >= 0 && i < n && j < n;
    if (wewnatrz ? pole?.[0] !== i || pole[1] !== j : pole !== null) ustaw({ pole: wewnatrz ? [i, j] : null });
  };
  return (
    <figure className={css.mapa}>
      <svg width={rozmiar} height={rozmiar} role="img" aria-label={`Macierz K, ${n} na ${n}. ${czynny ? `Zapalone pola pręta ${czynny.id}: przemieszczenia ${czynny.numery.map((q) => q + 1).join(', ')}.` : ''}`} {...najechanie(wskaz, () => ustaw({ pole: null }))} onPointerDown={wskaz}>
        {m.przemieszczenia.map((_, i) => (bok >= 14 ? (
          <g key={i} className={css.opisMapy} data-czynny={(pole ? pole.includes(i) : czynny?.numery.includes(i)) || undefined}>
            <text x={OPIS + (i + 0.5) * bok} y={12} textAnchor="middle">{i + 1}</text><text x={OPIS - 5} y={OPIS + (i + 0.5) * bok + 4} textAnchor="end">{i + 1}</text>
          </g>
        ) : null))}
        {m.przemieszczenia.flatMap((_, i) => m.przemieszczenia.map((_q, j) => {
          const ile = wPolu(m, i, j).filter((q) => bezResztek(q.ile, m.porownawcza) !== 0).length;
          const zapalone = czynny !== undefined && czynny.numery.includes(i) && czynny.numery.includes(j);
          return <rect key={`${i}-${j}`} className={css.polek} data-ile={Math.min(ile, 2)} data-zapalone={zapalone || undefined} data-wskazane={(pole?.[0] === i && pole[1] === j) || undefined} data-skreslone={(etap !== 'calosc' && !(wolne.has(i) && wolne.has(j))) || undefined} x={OPIS + j * bok + 1} y={OPIS + i * bok + 1} width={bok - 2} height={bok - 2} rx={2} />;
        }))}
      </svg>
      <figcaption aria-live="polite"><OpisPola m={m} litery={litery} /></figcaption>
    </figure>
  );
}

function OpisPola({ m, litery }: { m: MetodaMacierzowa; litery: string }) {
  const { element, pole, liczbyMacierzy } = usePrzemieszczenia();
  const { wyraz, jednostka } = zapisMacierzy(m, liczbyMacierzy, litery);
  if (pole) {
    const [i, j] = pole;
    const skladniki = wPolu(m, i, j);
    const podpora = i === j ? wymagane(m.przemieszczenia[i], 'przemieszczenie').podpora : null;
    const liczby = [...skladniki.map((q) => W4(wyraz(q.ile))), ...(typeof podpora === 'number' ? [`${W4(wyraz(podpora))} ze sprężyny`] : [])];
    return (
      <>
        <b>k<sub>{i + 1},{j + 1}</sub> = {W4(wyraz(wymagane(m.K[i]?.[j], 'wyraz macierzy sztywności')))} {jednostka}</b>
        <span>{liczby.length > 1 ? `${liczby.join(' + ').replaceAll('+ \u2212', '\u2212 ')}, pręty ${skladniki.map((q) => q.e.nr + 1).join(' i ')}` : skladniki.length === 1 ? `${bezResztek(wymagane(m.K[i]?.[j], 'wyraz macierzy sztywności'), m.porownawcza) === 0 ? 'zero ' : ''}z pręta ${wymagane(skladniki[0], 'składnik').e.nr + 1}` : 'tych węzłów nie łączy żaden pręt'}</span>
      </>
    );
  }
  const e = m.elementy.find((q) => q.nr === element);
  return e ? <><b>Pręt {e.id}</b><span>dokłada do przemieszczeń {e.numery.map((q) => q + 1).join(', ')}</span></> : <><b>Macierz K</b><span>ciemniejsze pola to suma z dwóch prętów</span></>;
}
