import type { WiezUkladu } from '@strzemie/uklady';
import { przygotujPrzemieszczenie, tex4, twierdzenieRedukcyjne, type Kierunek, type TwierdzenieRedukcyjne, type ZadaniePrzemieszczenia } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import type { Podstawa } from './obliczenia.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Dane {
  podstawa: Podstawa;
  naPodstawowym: ZadaniePrzemieszczenia;
  zdjete: readonly WiezUkladu[];
  kierunek: Kierunek;
  co: string;
}

export function krokRedukcyjny({ podstawa: { uklad, EI, litery, kratownica }, naPodstawowym, zdjete, kierunek, co }: Dane): KrokMetody[] {
  const naPelnym = przygotujPrzemieszczenie(uklad, naPodstawowym.punkt);
  const t = naPelnym.ok ? twierdzenieRedukcyjne(naPelnym, naPodstawowym, zdjete, kierunek) : null;

  return t ? [{ id: 'redukcyjne', tytul: 'Skąd wzór: twierdzenie redukcyjne', tresc: <Wyprowadzenie t={t} EI={EI} litery={litery} M={kratownica ? 'N' : 'M'} co={co} /> }] : [];
}

function Wyprowadzenie({ t, EI, litery, M, co }: { t: TwierdzenieRedukcyjne; EI: number; litery: string; M: 'M' | 'N'; co: string }) {
  const n = t.nadliczboweOdJedynki.map((_, i) => i + 1);
  const calka = (a: string): string => (M === 'N' ? `\\sum \\frac{N^{(n)}\\,${a}\\,l}{EA}` : `\\sum\\!\\int \\frac{M^{(n)}\\,${a}}{${litery}}\\,dx`);
  const nadEI = (v: number): string => `\\frac{${tex4(v * EI)}}{${litery}}`;
  const zero = (v: number): string => (v === 0 ? '0' : nadEI(v));

  return (
    <>
      <p>Siła 1 stoi najpierw na prawdziwym, niewyznaczalnym układzie. Tak mówi równanie pracy.</p>
      <Wzor tex={`${co} = ${calka(`\\bar{${M}}^{(n)}`)} = ${nadEI(t.zPelnegoWykresu)}`} />
      <p>Jej wykres składa się metodą sił z układu podstawowego: z wykresu od siły 1 i z wykresów od X = 1.</p>
      <Wzor tex={`\\bar{${M}}^{(n)} = \\bar{${M}}^{(0)} + ${n.map((i) => `\\bar{X}_{${i}}\\,${M}_{${i}}`).join(' + ')},\\qquad ${n.map((i) => `\\bar{X}_{${i}} = ${tex4(wymagane(t.nadliczboweOdJedynki[i - 1], 'siły od jedynki'))}`).join(',\\; ')}`} />
      <p>Po wstawieniu przy każdym X̄ stoi całka z prawdziwego wykresu i wykresu od X = 1. To przemieszczenie w miejscu zdjętej więzi, a tam prawdziwy układ się nie rusza.</p>
      <div className={css.uklad}>{n.map((i) => <Wzor key={i} tex={`${calka(`${M}_{${i}}`)} = ${zero(wymagane(t.ruchZdjetychWiezi[i - 1], 'ruch zdjętej więzi'))}`} />)}</div>
      <p>Zostaje tylko wykres od siły 1 na układzie podstawowym, i to dowolnym.</p>
      <Wzor tex={`${co} = ${calka(`\\bar{${M}}^{(0)}`)} = ${nadEI(t.zPodstawowego)}`} />
    </>
  );
}
