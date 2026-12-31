/** Wspólny układ każdej metody: z lewej pytanie, odpowiedź i dane, w środku konstrukcja, a pod nią kroki. */
import type { ReactNode } from 'react';
import type { Uwaga } from '@strzemie/silnik';
import { OZNACZENIA } from '@strzemie/metody';
import { Ostrzezenia } from '../powloka/Ostrzezenia.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import { Segmenty, Wybor } from '../ui/index.tsx';
import { Dane } from './Dane.tsx';
import type { Podstawa } from './obliczenia.ts';
import { usePrzemieszczenia, wybierzOznaczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { klucze } from '@strzemie/silnik/krotki';

export type Policzona = Extract<Podstawa['wynik'], { ok: true }>;

export interface GoraUkladu { readonly nadArkuszemUkladu: ReactNode }

export interface GoraWlasnychDanych { readonly nadWlasnymiDanymi: ReactNode }

interface PropsArkusza {
  podstawa: Podstawa;
  uwagi: readonly Uwaga[];
  gora: GoraUkladu;
  odpowiedz: ReactNode;
  dane?: ReactNode;
  children?: ReactNode;
}

export interface PropsMetody { podstawa: Podstawa; wynik: Policzona; gora: GoraUkladu; najwyzej: number }

export interface PropsWlasnychDanych { gora: GoraWlasnychDanych }

const UCZELNIE = klucze(OZNACZENIA).map((id) => ({ wartosc: id, etykieta: OZNACZENIA[id].nazwa }));

/** @param dane grupy danych, które ma tylko ta metoda */
export function Arkusz({ podstawa, uwagi, gora, odpowiedz, dane, children }: PropsArkusza) {
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  return (
    <ZPaskami strona srodek="dokument" kolumna={<><div className={css.gora}>{gora.nadArkuszemUkladu}{odpowiedz}<Ostrzezenia z={[podstawa, { uwagi }]} /></div>{dane}<Dane key={zrodlo} podstawa={podstawa} /><Zapis /></>}>
      <div className={css.arkusz}>{children}</div>
    </ZPaskami>
  );
}

export function ArkuszWlasnychDanych({ gora, odpowiedz, dane, children }: PropsWlasnychDanych & { odpowiedz: ReactNode; dane: ReactNode; children: ReactNode }) {
  return (
    <ZPaskami strona srodek="dokument" kolumna={<><div className={css.gora}>{gora.nadWlasnymiDanymi}{odpowiedz}</div>{dane}</>}>
      <div className={css.arkusz}>{children}</div>
    </ZPaskami>
  );
}

/** Litery z zajęć. Każda uczelnia pisze to samo inaczej, a prowadzący czyta swoje. */
function Zapis() {
  const o = usePrzemieszczenia((s) => s.oznaczenia);
  return (
    <section className={css.zapis} aria-label="Oznaczenia">
      <h2>Oznaczenia</h2>
      <Wybor nazwa="Oznaczenia z uczelni" wartosc={o.uczelnia} opcje={UCZELNIE} onZmiana={(uczelnia) => wybierzOznaczenia({ uczelnia, poprzeczna: OZNACZENIA[uczelnia].poprzeczna })} />
      <Segmenty nazwa="Litera siły poprzecznej" wartosc={o.poprzeczna} opcje={[{ wartosc: 'T', etykieta: 'T' }, { wartosc: 'V', etykieta: 'V' }]} onZmiana={(poprzeczna) => wybierzOznaczenia({ ...o, poprzeczna })} />
    </section>
  );
}
