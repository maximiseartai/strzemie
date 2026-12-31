/** Dane zadania w tych grupach, w których podaje je formularz: siły, temperatura, osiadania i sztywności. Na raz otwarta jest jedna. */
import { memo, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ArrowDownToLine, ChevronDown, Plus, RotateCcw, Thermometer, Trash2 } from 'lucide-react';
import { trzyma } from '@strzemie/silnik';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { przyczynaObciazenia } from '@strzemie/metody';
import { Dodaj, KRESKA, PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakPrzekroju, type Znak } from '../ui/znaki.tsx';
import { dana, W4 } from './liczby.ts';
import { useMoje, type Podstawa } from './obliczenia.ts';
import { Sztywnosci } from './Sztywnosci.tsx';
import { ustaw, usePrzemieszczenia, zakonczZmiane, zmienZadanie } from './stan.ts';
import { temperaturyPreta, type Temperatury, type Zadanie } from './zadania.ts';
import css from './przemieszczenia.module.css';

export type Zmien = (zmiana: (z: Zadanie) => Zadanie, gest?: string) => void;

export const Dane = memo(function Dane({ podstawa }: { podstawa: Podstawa }) {
  const [otwarta, otworz] = useState<string | null>(null);
  const moje = useMoje();
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  const kopia = usePrzemieszczenia((s) => s.kopia !== null && (s.zrodlo !== 'moja' || s.zBelki === moje));
  const { zadanie, uklad, EI, litery } = podstawa;
  const zmien: Zmien = (zmiana, gest) => zmienZadanie(zadanie, zmiana, gest ?? null, zrodlo === 'moja' ? moje : null);
  const sily = zadanie.uklad.obciazenia.filter((o) => przyczynaObciazenia(o) === 'sily');
  const osiadania = zadanie.uklad.obciazenia.filter((o) => o.rodzaj === 'osiadanie');
  const t = zadanie.temperatury;
  const grupa = (id: string, znak: Znak, nazwa: string, streszczenie: string, tresc: ReactNode) => (
    <Grupa key={id} znak={znak} nazwa={nazwa} streszczenie={streszczenie} otwarta={otwarta === id} onZmiana={(tak) => otworz(tak ? id : null)}>{tresc}</Grupa>
  );
  return (
    <section className={css.dane} aria-label="Dane zadania">
      {grupa('sily', ZnakObciazenia, 'Siły', sily.length === 0 ? 'brak' : String(sily.length), <Sily sily={sily} uklad={zadanie.uklad} zmien={zmien} />)}
      {grupa('temperatura', Thermometer, 'Temperatura', t ? rozneTemperatury(uklad, t) : 'brak', <Temperatura t={t} uklad={uklad} zmien={zmien} />)}
      {grupa('osiadania', ArrowDownToLine, 'Osiadanie podpór', osiadania.length === 0 ? 'brak' : String(osiadania.length), <Osiadania uklad={zadanie.uklad} zmien={zmien} />)}
      {grupa('sztywnosci', ZnakPrzekroju, 'Sztywność prętów', zadanie.profile ? [...new Set(zadanie.profile.grupy.map((g) => g.profil.nazwa))].join(' i ') : `${W4(EI)}\u202f${litery === 'EI' ? 'kNm²' : 'kN'}`, <Sztywnosci podstawa={podstawa} zmien={zmien} />)}
      {kopia ? <div className={css.powrot}><Przycisk znak={RotateCcw} onClick={() => ustaw((s) => ({ kopia: null, przeszlosc: [...s.przeszlosc, s.kopia], przyszlosc: [], gest: null }))}>Przywróć dane</Przycisk></div> : null}
    </section>
  );
});

/** @param otwarta brak = grupa otwiera się sama, bo nie należy do harmonijki danych zadania */
export function Grupa({ znak: ZnakGrupy, nazwa, streszczenie, otwarta, onZmiana, children }: { znak: Znak; nazwa: string; streszczenie: string; otwarta?: boolean; onZmiana?: (tak: boolean) => void; children: ReactNode }) {
  return (
    <Collapsible.Root className={css.grupa} {...(otwarta !== undefined && { open: otwarta })} {...(onZmiana && { onOpenChange: onZmiana })}>
      <h2><Collapsible.Trigger><ZnakGrupy strokeWidth={KRESKA} aria-hidden /><span>{nazwa}</span><span className={css.streszczenie}>{streszczenie}</span><ChevronDown size={16} className={css.strzalka} aria-hidden /></Collapsible.Trigger></h2>
      <Collapsible.Panel className={css.rozwiniecie}><div className={css.trescGrupy}>{children}</div></Collapsible.Panel>
    </Collapsible.Root>
  );
}

const zmienObciazenie = (z: Zadanie, id: string, zmiana: (o: ObciazenieUkladu) => ObciazenieUkladu): Zadanie => ({ ...z, uklad: { ...z.uklad, obciazenia: z.uklad.obciazenia.map((o) => (o.id === id ? zmiana(o) : o)) } });

function Sily({ sily, uklad, zmien }: { sily: readonly ObciazenieUkladu[]; uklad: Uklad; zmien: Zmien }) {
  if (sily.length === 0) return <p>Bez sił konstrukcję poruszy tylko temperatura albo podpora.</p>;
  const gdzie = (o: ObciazenieUkladu) => ('prety' in o ? (o.prety.length === uklad.prety.length && uklad.prety.length > 1 ? 'na całości' : o.prety.length > 1 ? `od ${o.prety[0]} do ${o.prety.at(-1)}` : `na ${o.prety[0]}`) : `w ${o.wezel}`);
  return sily.map((o) => {
    const pole = (nazwa: string, klucz: string, wartosc: number, jednostka: string) => (
      <PoleLiczbowe
        key={`${o.id}-${klucz}`} etykieta={`${nazwa} ${gdzie(o)}`} jednostka={jednostka} wartosc={wartosc} krok={1} miejsca={3}
        onZmiana={(v) => zmien((z) => zmienObciazenie(z, o.id, (q) => ({ ...q, [klucz]: v, ...(klucz === 'q1' && 'q2' in q && q.q1 === q.q2 ? { q2: v } : {}) }) as ObciazenieUkladu), `${o.id}-${klucz}`)} onKoniec={zakonczZmiane}
      />
    );
    switch (o.rodzaj) {
      case 'silaWezla': case 'sila': return pole(o.nazwa || 'Siła', 'P', o.P, 'kN');
      case 'momentWezla': case 'moment': return pole(o.nazwa || 'Moment', 'M', o.M, 'kNm');
      case 'liniowe': return o.q1 === o.q2 ? pole(o.nazwa || 'Obciążenie', 'q1', o.q1, 'kN/m') : [pole('Początek obciążenia', 'q1', o.q1, 'kN/m'), pole('Koniec obciążenia', 'q2', o.q2, 'kN/m')];
      default: return null;
    }
  });
}

const NA_START = { naZewnatrz: 25, wSrodku: -5, montaz: 5 };
const WSZYSTKIE = '';

/** Zwykle wystarczą dwie strony całej konstrukcji. Pręt, obok którego jest inaczej, wybiera się z listy i dostaje własną parę. */
function Temperatura({ t, uklad, zmien }: { t: Zadanie['temperatury']; uklad: Uklad; zmien: Zmien }) {
  const [wybrany, wybierz] = useState(WSZYSTKIE);
  if (!t) return <Przyciski><Przycisk znak={Plus} onClick={() => zmien((z) => ({ ...z, temperatury: NA_START }))}><span><Dodaj />Temperatura</span></Przycisk></Przyciski>;
  const belka = uklad.wezly.every((w) => w.y === uklad.wezly[0]!.y);
  const pret = uklad.prety.find((q) => q.id === wybrany);
  const zT = (zmiana: Partial<Temperatury>, gest?: string) => zmien((z) => ({ ...z, temperatury: { ...z.temperatury!, ...zmiana } }), gest);
  const pole = (nazwa: string, wartosc: number, klucz: string, zmiana: (v: number) => Partial<Temperatury>) => (
    <PoleLiczbowe key={klucz} etykieta={nazwa} jednostka="°C" wartosc={wartosc} krok={1} miejsca={1} onZmiana={(v) => zT(zmiana(v), `t-${klucz}`)} onKoniec={zakonczZmiane} />
  );
  const [gora, dol] = pret ? temperaturyPreta(uklad, pret, t) : [t.naZewnatrz, t.wSrodku];
  const pionowy = pret !== undefined && Math.abs(xWezla(uklad, pret.od) - xWezla(uklad, pret.do)) < 1e-3;
  const wlasna = pret !== undefined && t.prety?.[pret.id] !== undefined;
  return (
    <>
      {uklad.prety.length > 1 ? <Wybor nazwa="Pręt do temperatury" wartosc={pret?.id ?? WSZYSTKIE} opcje={[{ wartosc: WSZYSTKIE, etykieta: 'Wszystkie pręty' }, ...uklad.prety.map((q) => ({ wartosc: q.id, etykieta: `Pręt ${q.id}`, ...(t.prety?.[q.id] && { opis: 'inaczej' }) }))]} onZmiana={wybierz} /> : null}
      {pret ? (
        <>
          {pole(pionowy ? 'Z lewej' : 'Nad prętem', gora, `${pret.id}-gora`, (v) => ({ prety: { ...t.prety, [pret.id]: [v, dol] } }))}
          {pole(pionowy ? 'Z prawej' : 'Pod prętem', dol, `${pret.id}-dol`, (v) => ({ prety: { ...t.prety, [pret.id]: [gora, v] } }))}
        </>
      ) : <>{pole(belka ? 'Nad belką' : 'Na zewnątrz', t.naZewnatrz, 'naZewnatrz', (v) => ({ naZewnatrz: v }))}{pole(belka ? 'Pod belką' : 'W środku', t.wSrodku, 'wSrodku', (v) => ({ wSrodku: v }))}</>}
      {pole('Przy montażu', t.montaz, 'montaz', (v) => ({ montaz: v }))}
      <p>Różnica <i>Δt</i> = {dana(Math.abs(gora - dol), '°C')}, ogrzanie <i>t</i><sub>0</sub> = {dana((gora + dol) / 2 - t.montaz, '°C')}</p>
      <Przyciski>
        {wlasna ? <Przycisk znak={RotateCcw} onClick={() => { const { [pret.id]: _bez, ...prety } = t.prety!; zT({ prety }); }}>Jak przy reszcie</Przycisk> : null}
        {pret ? null : <Przycisk znak={Trash2} onClick={() => zmien((z) => ({ ...z, temperatury: null }))}>Bez temperatury</Przycisk>}
      </Przyciski>
    </>
  );
}
const xWezla = (uklad: Uklad, id: string): number => uklad.wezly.find((w) => w.id === id)!.x;

/** Różne temperatury z rysunku, od najwyższej, na przykład 40, 25 i −5 °C. */
function rozneTemperatury(uklad: Uklad, t: Temperatury): string {
  const rozne = [...new Set(uklad.prety.flatMap((q) => temperaturyPreta(uklad, q, t)))].sort((a, b) => b - a);
  return rozne.length === 1 ? dana(rozne[0]!, '°C') : `${rozne.slice(0, -1).map((v) => dana(v)).join(', ')} i ${dana(rozne.at(-1)!, '°C')}`;
}

const RUCHY = [{ ruch: 'x', nazwa: 'W prawo', jednostka: 'mm', znak: 1 }, { ruch: 'y', nazwa: 'W dół', jednostka: 'mm', znak: -1 }, { ruch: 'wokolZ', nazwa: 'Obrót zgodnie z zegarem', jednostka: 'mrad', znak: -1 }] as const;

/** Podpora może się przesunąć i obrócić tylko tam, gdzie coś trzyma. W pozostałych kierunkach jej ruch niczego nie zmienia. */
function Osiadania({ uklad, zmien }: { uklad: Uklad; zmien: Zmien }) {
  const podparte = uklad.wezly.filter((w) => w.podpora && RUCHY.some((r) => trzyma(w.podpora!.wiezy[r.ruch])));
  const [wybrana, wybierz] = useState(podparte[0]?.id ?? '');
  const w = podparte.find((q) => q.id === wybrana) ?? podparte[0];
  if (!w) return null;
  const o = uklad.obciazenia.find((q) => q.rodzaj === 'osiadanie' && q.wezel === w.id);
  const ruch = o?.rodzaj === 'osiadanie' ? o.ruch : {};
  const nadaj = (r: 'x' | 'y' | 'wokolZ', v: number) => zmien((z) => {
    const nowy = { ...ruch, [r]: v };
    const puste = Object.values(nowy).every((q) => q === 0);
    const reszta = z.uklad.obciazenia.filter((q) => !(q.rodzaj === 'osiadanie' && q.wezel === w.id));
    return { ...z, uklad: { ...z.uklad, obciazenia: puste ? reszta : [...reszta, { id: `osiadanie-${w.id}`, przypadek: z.uklad.przypadki[0]!.id, rodzaj: 'osiadanie', wezel: w.id, ruch: nowy }] } };
  }, `osiadanie-${w.id}-${r}`);
  return (
    <>
      <Wybor nazwa="Podpora" wartosc={w.id} opcje={podparte.map((q) => ({ wartosc: q.id, etykieta: `Podpora ${q.id}` }))} onZmiana={wybierz} />
      {RUCHY.filter((r) => trzyma(w.podpora!.wiezy[r.ruch])).map((r) => (
        <PoleLiczbowe key={`${w.id}-${r.ruch}`} etykieta={r.nazwa} jednostka={r.jednostka} wartosc={r.znak * (ruch[r.ruch] ?? 0) || 0} krok={1} miejsca={2} onZmiana={(v) => nadaj(r.ruch, r.znak * v || 0)} onKoniec={zakonczZmiane} />
      ))}
    </>
  );
}
