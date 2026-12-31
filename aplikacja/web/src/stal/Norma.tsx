import { elementStalowy, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import type { BelkaStalowa } from '@strzemie/stal';
import { UGIECIE_BELKI_STROPOWEJ, zalozeniaBelki } from '@strzemie/uklady';
import { ZPowrotem } from '../dane/pola.tsx';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { PoleUkladu, PoleWyboruUkladu } from '../uklad/Pola.tsx';
import css from '../powloka/norma.module.css';

const METODY: readonly { wartosc: BelkaStalowa['metoda']; etykieta: string; opis: string }[] = [
  { wartosc: 'walcowane', etykieta: 'Dla walcowanych', opis: '6.3.2.3, mniej ostrożna' }, { wartosc: 'ogolna', etykieta: 'Ogólna', opis: '6.3.2.2' },
];

const NA_CZYM: readonly { wartosc: BelkaStalowa['obciazenieNa']; etykieta: string; opis: string }[] = [
  { wartosc: 'gornyPas', etykieta: 'Górny pas', opis: 'pomaga uciec w bok' }, { wartosc: 'os', etykieta: 'Oś belki', opis: 'nie pomaga' },
];

export default function NormaStali() {
  const u = useUklad((s) => s.uklad);

  if (!u) return null;
  const e = zalozeniaBelki(elementStalowy(u));

  return (
    <div className={css.norma}>
      <h3>Zwichrzenie</h3>
      <PoleWyboruUkladu nazwa="Metoda" wartosc={e.metoda} opcje={METODY} onZmiana={(metoda) => zmienUklad((q) => zmienElementStalowy(q, { metoda }))} />
      <PoleWyboruUkladu nazwa="Strop leży na" wartosc={e.obciazenieNa} opcje={NA_CZYM} onZmiana={(obciazenieNa) => zmienUklad((q) => zmienElementStalowy(q, { obciazenieNa }))} />
      <h3>Ugięcie</h3>
      <ZPowrotem zmienione={e.ugiecieGraniczne !== UGIECIE_BELKI_STROPOWEJ} domyslna={`L/${UGIECIE_BELKI_STROPOWEJ}`} onPowrot={() => zmienUklad((q) => zmienElementStalowy(q, { ugiecieGraniczne: UGIECIE_BELKI_STROPOWEJ }))}>
        <PoleUkladu nazwa="Najwyżej L podzielone przez" jednostka="" krok={50} miejsca={0} min={100} max={1000} wartosc={e.ugiecieGraniczne} zmien={(q, ugiecieGraniczne) => zmienElementStalowy(q, { ugiecieGraniczne })} />
      </ZPowrotem>
    </div>
  );
}
