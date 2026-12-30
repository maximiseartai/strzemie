/** Dane zadania w tych grupach, w których podaje je formularz: siły, temperatura, osiadania i sztywności. Na raz otwarta jest jedna. */
import { memo, useMemo, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ArrowDownToLine, ChevronDown, Plus, RotateCcw, Thermometer, Trash2, WandSparkles } from 'lucide-react';
import { trzyma } from '@strzemie/silnik';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { naprezenie, odPrzyczyn, PROFILE, przyczynaObciazenia, SIGMA_DOP, wedlugPrzyczyn, zProfilem, type Profil } from '@strzemie/metody';
import { policzUklad } from '@strzemie/uklady';
import { Dodaj, KRESKA, PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakPrzekroju, type Znak } from '../ui/znaki.tsx';
import { dana, W4 } from './liczby.ts';
import { useMoje, type Podstawa } from './obliczenia.ts';
import { ustaw, usePrzemieszczenia, zakonczZmiane, zmienZadanie } from './stan.ts';
import type { Zadanie } from './zadania.ts';
import css from './przemieszczenia.module.css';

type Zmien = (zmiana: (z: Zadanie) => Zadanie, gest?: string) => void;

export const Dane = memo(function Dane({ podstawa }: { podstawa: Podstawa }) {
  const [otwarta, otworz] = useState<string | null>(null);
  const moje = useMoje();
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  const kopia = usePrzemieszczenia((s) => s.kopia !== null && (s.zrodlo !== 'moja' || s.zBelki === moje));
  const { zadanie, uklad, kratownica, EI, litery } = podstawa;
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
      {grupa('temperatura', Thermometer, 'Temperatura', t ? `${dana(t.naZewnatrz)} i ${dana(t.wSrodku, '°C')}` : 'brak', <Temperatura t={t} belka={uklad.wezly.every((w) => w.y === uklad.wezly[0]!.y)} zmien={zmien} />)}
      {grupa('osiadania', ArrowDownToLine, 'Osiadanie podpór', osiadania.length === 0 ? 'brak' : String(osiadania.length), <Osiadania uklad={zadanie.uklad} zmien={zmien} />)}
      {grupa('sztywnosci', ZnakPrzekroju, 'Sztywność prętów', `${W4(EI)}\u202f${litery === 'EI' ? 'kNm²' : 'kN'}`, <Sztywnosci podstawa={podstawa} zmien={zmien} kratownica={kratownica} />)}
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

function Temperatura({ t, belka, zmien }: { t: Zadanie['temperatury']; belka: boolean; zmien: Zmien }) {
  if (!t) return <Przyciski><Przycisk znak={Plus} onClick={() => zmien((z) => ({ ...z, temperatury: NA_START }))}><span><Dodaj />Temperatura</span></Przycisk></Przyciski>;
  const pole = (nazwa: string, klucz: keyof typeof t) => (
    <PoleLiczbowe key={klucz} etykieta={nazwa} jednostka="°C" wartosc={t[klucz]} krok={1} miejsca={1} onZmiana={(v) => zmien((z) => ({ ...z, temperatury: { ...z.temperatury!, [klucz]: v } }), `t-${klucz}`)} onKoniec={zakonczZmiane} />
  );
  const [roznica, srednia] = [t.naZewnatrz - t.wSrodku, (t.naZewnatrz + t.wSrodku) / 2 - t.montaz];
  return (
    <>
      {pole(belka ? 'Nad belką' : 'Na zewnątrz', 'naZewnatrz')}{pole(belka ? 'Pod belką' : 'W środku', 'wSrodku')}{pole('Przy montażu', 'montaz')}
      <p>Różnica <i>Δt</i> = {dana(Math.abs(roznica), '°C')}, ogrzanie <i>t</i><sub>0</sub> = {dana(srednia, '°C')}</p>
      <Przyciski><Przycisk znak={Trash2} onClick={() => zmien((z) => ({ ...z, temperatury: null }))}>Bez temperatury</Przycisk></Przyciski>
    </>
  );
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

const RODZINY = [{ wartosc: 'IPE', etykieta: 'IPE' }, { wartosc: 'HEA', etykieta: 'HEA' }, { wartosc: 'HEB', etykieta: 'HEB' }, { wartosc: 'IN', etykieta: 'IN' }, { wartosc: 'RK', etykieta: 'Rura kwadratowa' }] as const;

/** Najlżejszy profil, w którym największe naprężenie od sił nie przekracza 200 MPa. W układzie niewyznaczalnym siły zależą od profilu, więc liczy się każdy od nowa. */
function dobierz(uklad: Uklad, rodzina: Profil['rodzina']): Profil | null {
  return PROFILE.filter((p) => p.rodzina === rodzina).find((p) => sprawdz(uklad, p) <= SIGMA_DOP) ?? null;
}
function sprawdz(uklad: Uklad, p: Profil): number {
  const wynik = policzUklad(wedlugPrzyczyn(zProfilem(uklad, p)));
  return wynik.ok ? naprezenie(odPrzyczyn(wynik, ['sily']), p).sigma : Infinity;
}

function Sztywnosci({ podstawa: { zadanie, wynik, EI, litery }, zmien, kratownica }: { podstawa: Podstawa; zmien: Zmien; kratownica: boolean }) {
  const { uklad } = zadanie;
  const profil = PROFILE.find((p) => uklad.przekroje.length === 1 && uklad.przekroje[0]!.id === p.nazwa) ?? null;
  const [rodzina, wybierzRodzine] = useState<Profil['rodzina']>(profil?.rodzina ?? (kratownica ? 'RK' : 'IPE'));
  const sigma = useMemo(() => (profil ? sprawdz(uklad, profil) : null), [uklad, profil]);
  const [brak, ustawBrak] = useState(false);
  const krotnosci = wynik.ok ? wynik.model.prety.map((p) => (kratownica ? p.cechy.EA : p.cechy.E * p.cechy.I) / EI) : [];
  const nadajKrotnosc = (nr: number, k: number) => zmien((z) => {
    const id = `typ-${z.uklad.prety[nr]!.id}`;
    const stary = z.uklad.przekroje.find((p) => p.id === z.uklad.prety[nr]!.przekroj)!;
    const h = 'h' in stary ? stary.h : stary.rodzaj === 'ksztalt' && 'h' in stary.ksztalt ? stary.ksztalt.h : undefined;
    return { ...z, uklad: {
      ...z.uklad, przekroje: [...z.uklad.przekroje.filter((p) => p.id !== id), { id, rodzaj: 'sztywnosc', ...(kratownica ? { EA: k * EI } : { EI: k * EI }), ...(h !== undefined && { h }) }],
      prety: z.uklad.prety.map((p, i) => (i === nr ? { ...p, przekroj: id } : p)), zapis: kratownica ? undefined : { EI },
    } as Uklad };
  }, `krotnosc-${nr}`);
  const nadajEI = (v: number) => zmien((z) => ({ ...z, uklad: {
    ...z.uklad, zapis: kratownica ? undefined : { EI: v },
    przekroje: z.uklad.przekroje.map((p) => (p.rodzaj !== 'sztywnosc' ? p : { ...p, ...(p.EI !== undefined && { EI: (p.EI * v) / EI }), ...(p.EA !== undefined && { EA: (p.EA * v) / EI }) })),
    wezly: z.uklad.wezly.map((w) => (w.podpora ? { ...w, podpora: { ...w.podpora, wiezy: Object.fromEntries(Object.entries(w.podpora.wiezy).map(([r, k]) => [r, typeof k === 'object' ? { sztywnosc: (k.sztywnosc * v) / EI } : k])) } } : w)),
  } as Uklad }), 'EI');
  const wprost = uklad.przekroje.every((p) => p.rodzaj === 'sztywnosc');
  return (
    <>
      {wprost ? <PoleLiczbowe etykieta={litery} jednostka={litery === 'EI' ? 'kNm²' : 'kN'} wartosc={EI} krok={100} min={1} miejsca={0} onZmiana={nadajEI} onKoniec={zakonczZmiane} /> : null}
      {profil || kratownica ? null : uklad.prety.map((p, nr) => (
        <PoleLiczbowe key={p.id} etykieta={`Pręt ${p.id}`} jednostka={`· ${litery}`} wartosc={Math.round((krotnosci[nr] ?? 1) * 1e4) / 1e4} krok={0.1} min={0.05} max={50} miejsca={3} onZmiana={(k) => nadajKrotnosc(nr, k)} onKoniec={zakonczZmiane} />
      ))}
      <div className={css.profil}>
        <Wybor nazwa="Rodzina profili" wartosc={rodzina} opcje={RODZINY} onZmiana={(r) => { wybierzRodzine(r); ustawBrak(false); }} />
        <Przycisk znak={WandSparkles} onClick={() => { const p = dobierz(uklad, rodzina); ustawBrak(!p); if (p) zmien((z) => ({ ...z, uklad: zProfilem(z.uklad, p) })); }}>Dobierz profil</Przycisk>
      </div>
      {brak ? <p>Żaden profil z tej rodziny nie utrzyma naprężeń do {SIGMA_DOP} MPa. Wybierz inną.</p> : null}
      {profil && sigma !== null ? <p>{profil.nazwa} we wszystkich prętach, <i>I</i> = {dana(Number(profil.I.toPrecision(4)), 'cm⁴')}. Największe naprężenie {W4(sigma)}{'\u202f'}MPa przy dopuszczalnych {SIGMA_DOP}.{kratownica ? ' Wyboczenia ściskanych prętów to zadanie nie obejmuje.' : ''}</p> : null}
    </>
  );
}
