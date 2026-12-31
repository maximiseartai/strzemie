import type { ReactNode } from 'react';
import { Sigma, Zap } from 'lucide-react';
import { elementStalowy, wynikBelkiStalowej, zmienElementStalowy, type ZmianaStali } from '@strzemie/edycja/belka-stalowa';
import { zGranic } from '@strzemie/silnik';
import { OPARCIE_BEZ_DANYCH, zwichrzenieUproszczone, type BelkaStalowa } from '@strzemie/stal';
import { GRANICE_BELKI_STALOWEJ, UGIECIE_BELKI_STROPOWEJ, zalozeniaBelki, type BelkaStalowaUkladu, type ElementBelkaStalowa, type Uklad } from '@strzemie/uklady';
import { ZPowrotem } from '../dane/pola.tsx';
import { zJednostka } from '../format.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import { PoleUkladu, PoleWyboruUkladu } from '../uklad/Pola.tsx';
import { WierszPrzejscia } from '../ui/przejscia.tsx';
import css from '../powloka/norma.module.css';

const METODY: readonly { wartosc: BelkaStalowa['metoda']; etykieta: string; opis: string }[] = [
  { wartosc: 'walcowane', etykieta: 'Walcowane', opis: '6.3.2.3, mniej ostrożna' }, { wartosc: 'ogolna', etykieta: 'Ogólna', opis: '6.3.2.2' },
];

const NA_CZYM: readonly { wartosc: BelkaStalowa['obciazenieNa']; etykieta: string; opis: string }[] = [
  { wartosc: 'gornyPas', etykieta: 'Górny pas', opis: 'pomaga uciec w bok' }, { wartosc: 'os', etykieta: 'Oś belki', opis: 'nie pomaga' },
];

const PODPARCIE = [{ wartosc: 'bez', etykieta: 'Bez żebra', opis: 'niesie sam środnik' }, { wartosc: 'zebra', etykieta: 'Z żebrem', opis: 'żebro przejmuje nacisk' }] as const;

const [odL, doL] = GRANICE_BELKI_STALOWEJ.ugiecieGraniczne;

interface PolaZginanego {
  readonly element: ElementBelkaStalowa;
  readonly wpisz: (zmiana: ZmianaStali) => void;
  readonly zmien: (u: Uklad, zmiana: ZmianaStali) => Uklad;
  readonly coLezy: string;
  readonly dwieDrogi: ReactNode;
}

function PolaZginanego({ element, wpisz, zmien, coLezy, dwieDrogi }: PolaZginanego) {
  const e = zalozeniaBelki(element);

  return (
    <>
      <h3>Zwichrzenie</h3>
      <PoleWyboruUkladu nazwa="Metoda" wartosc={e.metoda} opcje={METODY} onZmiana={(metoda) => wpisz({ metoda })} />
      <PoleWyboruUkladu nazwa={coLezy} wartosc={e.obciazenieNa} opcje={NA_CZYM} onZmiana={(obciazenieNa) => wpisz({ obciazenieNa })} />
      {dwieDrogi}
      <h3>Podpory</h3>
      <PoleWyboruUkladu nazwa="Środnik nad podporą" wartosc={element.zebra ? 'zebra' : 'bez'} opcje={PODPARCIE} onZmiana={(jak) => wpisz({ zebra: jak === 'zebra' ? true : undefined })} />
      {element.zebra ? null : (
        <ZPowrotem zmienione={element.oparcie !== undefined} domyslna={`${OPARCIE_BEZ_DANYCH.szerokoscMm} mm`} onPowrot={() => wpisz({ oparcie: undefined })}>
          <PoleUkladu nazwa="Szerokość oparcia" jednostka="mm" krok={10} miejsca={0} {...zGranic('oparcie')} wartosc={element.oparcie ?? OPARCIE_BEZ_DANYCH.szerokoscMm} zmien={(q, oparcie) => zmien(q, { oparcie })} />
        </ZPowrotem>
      )}
    </>
  );
}

interface PolaNormyStali {
  readonly element: ElementBelkaStalowa;
  readonly zmien: (u: Uklad, zmiana: ZmianaStali) => Uklad;
  readonly zginanie: Pick<PolaZginanego, 'coLezy' | 'dwieDrogi'> | null;
}

export function PolaNormy({ element, zmien, zginanie }: PolaNormyStali) {
  const e = zalozeniaBelki(element);
  const wpisz = (zmiana: ZmianaStali): void => zmienUklad((q) => zmien(q, zmiana));

  return (
    <div className={css.norma}>
      {zginanie ? <PolaZginanego element={element} wpisz={wpisz} zmien={zmien} {...zginanie} /> : null}
      <h3>Ugięcie</h3>
      <ZPowrotem zmienione={e.ugiecieGraniczne !== UGIECIE_BELKI_STROPOWEJ} domyslna={`L/${UGIECIE_BELKI_STROPOWEJ}`} onPowrot={() => wpisz({ ugiecieGraniczne: UGIECIE_BELKI_STROPOWEJ })}>
        <PoleUkladu nazwa="Ugięcie do L /" jednostka="" krok={50} miejsca={0} min={odL} max={doL} wartosc={e.ugiecieGraniczne} zmien={(q, ugiecieGraniczne) => zmien(q, { ugiecieGraniczne })} />
      </ZPowrotem>
    </div>
  );
}

export default function NormaStali() {
  const u = useUklad((s) => s.uklad);

  if (!u) return null;
  const w = wynikBelkiStalowej(u);

  return <PolaNormy element={elementStalowy(u)} zmien={zmienElementStalowy} zginanie={{ coLezy: 'Strop leży na', dwieDrogi: w.ok ? <DwieDrogi b={w} /> : null }} />;
}

function DwieDrogi({ b }: { b: BelkaStalowaUkladu }) {
  const uproszczona = zwichrzenieUproszczone(b.belka, b.wynik);

  if (!uproszczona || !b.wynik.zwichrzenie) return null;

  return (
    <>
      <h3>Nośność na zwichrzenie</h3>
      <div className={css.przejscie}>
        <WierszPrzejscia znak={Sigma} nazwa="Dokładnie" stan={zJednostka(b.wynik.MbRdKNm, 'moment')} onClick={() => pokazObliczenia('stal-zwichrzenie')} />
        <WierszPrzejscia znak={Zap} nazwa="W uproszczeniu, 6.3.2.4" stan={zJednostka(uproszczona.MbRdKNm, 'moment')} onClick={() => pokazObliczenia('zwichrzenie-uproszczone')} />
      </div>
    </>
  );
}
