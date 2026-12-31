/** Dane zadania w tych grupach, w których podaje je formularz: siły, temperatura, osiadania i sztywności. Na raz otwarta jest jedna. */
import { memo, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ArrowDownToLine, ChevronDown, RotateCcw, Thermometer } from 'lucide-react';
import { trzyma } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { obciazeniaOd } from '@strzemie/metody';
import { KRESKA, PoleLiczbowe, Przycisk, Wybor } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakPrzekroju, type Znak } from '../ui/znaki.tsx';
import { dana, W4 } from './liczby.ts';
import { useMoje, type Podstawa } from './obliczenia.ts';
import { ruchPodporyZadania, streszczenieObciazen } from './pola-obciazenia.ts';
import { PolaObciazen } from './PolaObciazen.tsx';
import { Sztywnosci } from './Sztywnosci.tsx';
import { ustaw, usePrzemieszczenia, zakonczZmiane, zmienZadanie } from './stan.ts';
import { Temperatura } from './Temperatura.tsx';
import { temperaturyPreta, zRuchemPodpory, type RuchPodpory, type Temperatury, type Zadanie } from './zadania.ts';
import css from './przemieszczenia.module.css';

export type Zmien = (zmiana: (z: Zadanie) => Zadanie, gest?: string) => void;

export const Dane = memo(function Dane({ podstawa }: { podstawa: Podstawa }) {
  const [otwarta, otworz] = useState<string | null>(null);
  const moje = useMoje();
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  const kopia = usePrzemieszczenia((s) => s.kopia !== null && (s.zrodlo !== 'moja' || s.zBelki === moje));
  const { zadanie, uklad, EI, litery } = podstawa;
  const zmien: Zmien = (zmiana, gest) => zmienZadanie(zadanie, zmiana, gest ?? null, zrodlo === 'moja' ? moje : null);
  const { temperatury: pomiary } = zadanie;
  const sily = obciazeniaOd(uklad, 'sily');
  const grupa = (id: string, znak: Znak, nazwa: string, streszczenie: string, tresc: ReactNode) => (
    <Grupa key={id} znak={znak} nazwa={nazwa} streszczenie={streszczenie} otwarta={otwarta === id} onZmiana={(tak) => otworz(tak ? id : null)}>{tresc}</Grupa>
  );
  return (
    <section className={css.dane} aria-label="Dane zadania">
      {grupa('sily', ZnakObciazenia, 'Siły', streszczenieObciazen(uklad, 'sily'), sily.length === 0 ? <p>Bez sił konstrukcję poruszy tylko temperatura albo podpora.</p> : <PolaObciazen obciazenia={sily} uklad={uklad} zmien={zmien} />)}
      {grupa('temperatura', Thermometer, 'Temperatura', pomiary ? rozneTemperatury(uklad, pomiary) : streszczenieObciazen(uklad, 'temperatura'), <Temperatura pomiary={pomiary} uklad={uklad} zmien={zmien} />)}
      {grupa('osiadania', ArrowDownToLine, 'Osiadanie podpór', streszczenieObciazen(uklad, 'osiadanie'), <Osiadania uklad={uklad} zmien={zmien} />)}
      {grupa('sztywnosci', ZnakPrzekroju, 'Sztywność prętów', zadanie.profile ? [...new Set(zadanie.profile.grupy.map((g) => g.profil.nazwa))].join(' i ') : `${W4(EI)}\u202f${litery === 'EA' ? 'kN' : 'kNm²'}`, <Sztywnosci podstawa={podstawa} zmien={zmien} />)}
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

function rozneTemperatury(uklad: Uklad, t: Temperatury): string {
  const rozne = [...new Set(uklad.prety.flatMap((q) => temperaturyPreta(uklad, q, t)))].toSorted((a, b) => b - a);

  return rozne.length === 1 ? dana(rozne[0]!, '°C') : `${rozne.slice(0, -1).map((v) => dana(v)).join(', ')} i ${dana(rozne.at(-1)!, '°C')}`;
}

const RUCHY = [{ ruch: 'x', nazwa: 'W prawo', jednostka: 'mm', znak: 1 }, { ruch: 'y', nazwa: 'W dół', jednostka: 'mm', znak: -1 }, { ruch: 'wokolZ', nazwa: 'Obrót zgodnie z zegarem', jednostka: 'mrad', znak: -1 }] as const;

/** Podpora może się przesunąć i obrócić tylko tam, gdzie coś trzyma. W pozostałych kierunkach jej ruch niczego nie zmienia. */
function Osiadania({ uklad, zmien }: { uklad: Uklad; zmien: Zmien }) {
  const podparte = uklad.wezly.filter((w) => w.podpora && RUCHY.some((r) => trzyma(w.podpora!.wiezy[r.ruch])));
  const [wybrana, wybierz] = useState(podparte[0]?.id ?? '');
  const w = podparte.find((q) => q.id === wybrana) ?? podparte[0];
  if (!w) return null;
  const ruch = ruchPodporyZadania(uklad, w.id);
  const nadaj = (r: keyof RuchPodpory, v: number) => zmien((z) => zRuchemPodpory(z, w.id, { ...ruch, [r]: v }), `osiadanie-${w.id}-${r}`);

  return (
    <>
      <Wybor nazwa="Podpora" wartosc={w.id} opcje={podparte.map((q) => ({ wartosc: q.id, etykieta: `Podpora ${q.id}` }))} onZmiana={wybierz} />
      {RUCHY.filter((r) => trzyma(w.podpora!.wiezy[r.ruch])).map((r) => (
        <PoleLiczbowe key={`${w.id}-${r.ruch}`} etykieta={r.nazwa} jednostka={r.jednostka} wartosc={r.znak * ruch[r.ruch] || 0} krok={1} miejsca={2} onZmiana={(v) => nadaj(r.ruch, r.znak * v || 0)} onKoniec={zakonczZmiane} />
      ))}
    </>
  );
}
