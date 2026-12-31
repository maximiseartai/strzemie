/** Na jaką belkę i z jakimi ograniczeniami. Wartości startowe są z bieżącej belki. */
import { useState, type ReactNode } from 'react';
import { Coins, Ellipsis, RotateCcw } from 'lucide-react';
import { TABELA_ODDZIALYWAN, type IdOddzialywania } from '@strzemie/silnik';
import { OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { Pole, PoleWyboru } from '../dane/pola.tsx';
import { zJednostka } from '../format.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import { NAJSZERSZA, NAJWYZSZA, SZEROKOSCI, WYSOKOSCI } from '@strzemie/edycja/znajdz/siatka';
import { klasa } from './slowa.ts';
import { CENY_PRZYKLADOWE, ogranicz, useZnajdz, type Ograniczenia } from './stan.ts';
import { ROZPIETOSC_M, wymien, type ZBelki } from '@strzemie/edycja/znajdz/z-belki';
import type { Szukane } from '@strzemie/edycja/znajdz/zlecenie';
import css from './znajdz.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const zmien = useZnajdz.setState;
const NAJWIEKSZE_OBCIAZENIE = 300;
const DOWOLNY = 'dowolny';
const ZMIENNE = OPCJE_POCHODZENIA.filter((o) => TABELA_ODDZIALYWAN[o.wartosc].psi !== null && o.wartosc !== 'temperatura');

export function Pytanie({ szukane: { L, g, q }, zBelki }: { szukane: Szukane; zBelki: ZBelki }) {
  const wpisaneG = useZnajdz((s) => s.g !== null);
  const wpisaneQ = useZnajdz((s) => s.q !== null);
  const obciazenie = (nazwa: string, wartosc: number, onZmiana: (v: number) => void) => (
    <Pole nazwa={nazwa} jednostka="kN/m" wartosc={wartosc} miejsca={2} krok={1} min={0} max={NAJWIEKSZE_OBCIAZENIE} onZmiana={onZmiana} />
  );
  return (
    <section className={css.pytanie} aria-label="Czego szukasz">
      <div>
        <Pole nazwa="Rozpiętość" jednostka="m" wartosc={L} miejsca={2} krok={0.1} krokDuzy={1} min={ROZPIETOSC_M.od} max={ROZPIETOSC_M.do} onZmiana={(v) => zmien({ L: v })} />
        <div className={css.suwak}>
          <input
            type="range" aria-label="Rozpiętość, suwak" min={ROZPIETOSC_M.od} max={ROZPIETOSC_M.do} step={0.1} value={L} aria-valuetext={zJednostka(L, 'polozenie')}
            onChange={(e) => zmien({ L: Number(e.target.value) })}
          />
        </div>
      </div>
      {obciazenie('Stałe bez ciężaru belki', g, (v) => zmien({ g: v }))}
      {obciazenie('Zmienne', q, (v) => zmien({ q: v }))}
      <Uwaga zBelki={zBelki} zmienione={wpisaneG || wpisaneQ || L !== zBelki.L} zamienione={[...(wpisaneG ? [] : zBelki.zamienione.g), ...(wpisaneQ ? [] : zBelki.zamienione.q)]} />
    </section>
  );
}

interface PropsOgraniczen {
  szukane: Szukane;
  /** f_ck betonów, z których wybiera przegląd. */
  betony: readonly number[];
  ograniczenia: Ograniczenia;
}

/** To, co ktoś narzuca, a pod przyciskami ceny i rzadziej zmieniane dane. */
export function Narzucone({ szukane: { kategoria, otulina }, betony, ograniczenia }: PropsOgraniczen) {
  return (
    <section className={css.narzucone} aria-label="Ograniczenia">
      <Pole nazwa="Nie wyższa niż" jednostka="mm" wartosc={ograniczenia.h} miejsca={0} krok={50} min={wymagane(WYSOKOSCI[0], 'wysokość')} max={NAJWYZSZA} onZmiana={(h) => ogranicz({ h })} />
      <Pole nazwa="Nie szersza niż" jednostka="mm" wartosc={ograniczenia.b} miejsca={0} krok={50} min={wymagane(SZEROKOSCI[0], 'szerokość')} max={NAJSZERSZA} onZmiana={(b) => ogranicz({ b })} />
      <PoleWyboru
        nazwa="Beton" wartosc={ograniczenia.beton === null ? DOWOLNY : String(ograniczenia.beton)}
        opcje={[{ wartosc: DOWOLNY, etykieta: 'Dowolny' }, ...betony.map((fck) => ({ wartosc: String(fck), etykieta: klasa(fck) }))]}
        onZmiana={(v) => ogranicz({ beton: v === DOWOLNY ? null : Number(v) })}
      />
      <Dodatkowe kategoria={kategoria} otulina={otulina} betony={ograniczenia.beton === null ? betony : [ograniczenia.beton]} />
    </section>
  );
}

/** Jedno zdanie o tym, co w bieżącej belce jest inne niż w belkach z przeglądu. */
function Uwaga({ zBelki: { pomija, zostaje }, zmienione, zamienione }: { zBelki: ZBelki; zmienione: boolean; zamienione: readonly string[] }) {
  if (pomija) return <p>{pomija}</p>;
  if (zamienione.length === 0) return null;
  const co = wymien(zamienione);
  return <p>{zostaje && !zmienione ? `Algorytm liczy ${co} jak obciążenie równomierne, a silnik tam, gdzie stoi.` : `Obciążenia wyżej obejmują już ${co}.`}</p>;
}

/** Rzadziej zmieniane dane i ceny, każde pod swoim przyciskiem. */
function Dodatkowe({ kategoria, otulina, betony }: { kategoria: IdOddzialywania; otulina: number; betony: readonly number[] }) {
  const [otwarte, ustaw] = useState<'wiecej' | 'ceny' | null>(null);
  const ceny = useZnajdz((s) => s.ceny);
  const cena = (nazwa: string, jednostka: string, wartosc: number, krok: number, onZmiana: (v: number) => void): ReactNode => (
    <Pole key={nazwa} nazwa={nazwa} jednostka={jednostka} wartosc={wartosc} miejsca={2} krok={krok} min={0} max={10_000} onZmiana={onZmiana} />
  );
  const przelacz = (co: 'wiecej' | 'ceny') => () => ustaw(otwarte === co ? null : co);
  return (
    <div className={css.dodatkowe}>
      <Przyciski>
        <Przycisk znak={Coins} aria-expanded={otwarte === 'ceny'} onClick={przelacz('ceny')}>{ceny === CENY_PRZYKLADOWE ? 'Ceny przykładowe' : 'Ceny własne'}</Przycisk>
        <Przycisk znak={Ellipsis} aria-expanded={otwarte === 'wiecej'} onClick={przelacz('wiecej')}>Zmienne i otulina</Przycisk>
      </Przyciski>
      <Rozwiniete otwarte={otwarte === 'ceny'}>
        {cena('Stal', 'zł/kg', ceny.stal, 0.5, (stal) => zmien({ ceny: { ...ceny, stal } }))}
        {cena('Deskowanie', 'zł/m²', ceny.deskowanie, 5, (deskowanie) => zmien({ ceny: { ...ceny, deskowanie } }))}
        {betony.map((fck) => cena(`Beton ${klasa(fck)}`, 'zł/m³', wymagane(ceny.beton[fck], 'beton'), 10, (v) => zmien({ ceny: { ...ceny, beton: { ...ceny.beton, [fck]: v } } })))}
        {ceny === CENY_PRZYKLADOWE ? null : <Przycisk znak={RotateCcw} onClick={() => zmien({ ceny: CENY_PRZYKLADOWE })}>Wróć do przykładowych</Przycisk>}
      </Rozwiniete>
      <Rozwiniete otwarte={otwarte === 'wiecej'}>
        <PoleWyboru nazwa="Skąd zmienne" wartosc={kategoria} opcje={ZMIENNE} onZmiana={(v) => zmien({ kategoria: v })} />
        <Pole nazwa="Otulina" jednostka="mm" wartosc={otulina} miejsca={0} krok={5} min={15} max={60} onZmiana={(v) => zmien({ otulina: v })} />
      </Rozwiniete>
    </div>
  );
}

const Rozwiniete = ({ otwarte, children }: { otwarte: boolean; children: ReactNode }) => (
  <Zwijane.Calosc open={otwarte}><Zwijane.Tresc><div className={css.pola}>{children}</div></Zwijane.Tresc></Zwijane.Calosc>
);
