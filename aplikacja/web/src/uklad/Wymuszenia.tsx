import { TriangleAlert } from 'lucide-react';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { pret, zmienObciazenie } from './model.ts';
import { PoleUkladu } from './Pola.tsx';
import { useWidziany } from './useWidziany.ts';
import { cieplejszaStrona, rozszerzaSie, saSlupy, zginaSie, type Temperatura } from './wymuszenia.ts';
import { jestObliczona } from './wynik.ts';
import css from './pasek.module.css';
import cssSchematow from './schematy.module.css';

const ZAKRES_STOPNI = { min: -300, max: 300, krok: 5, miejsca: 1 } as const;

const NAZWA_ROZNICY = { gora: 'Góra cieplejsza o', lewa: 'Z lewej cieplej o' } as const satisfies Record<ReturnType<typeof cieplejszaStrona>, string>;

export function PolaTemperatury({ u, o }: { u: Uklad; o: Temperatura }) {
  const zmien = (nowa: (v: number) => Partial<Temperatura>) => (s: Uklad, v: number) => zmienObciazenie(s, o.id, (q) => ({ ...q, ...nowa(v) }) as ObciazenieUkladu);
  const strona = cieplejszaStrona(u, o);
  const zginane = o.prety.some((id) => zginaSie(pret(u, id)));

  return (
    <>
      {rozszerzaSie(u) ? <PoleUkladu nazwa="Cały cieplejszy o" jednostka="°C" {...ZAKRES_STOPNI} wartosc={o.rownomierna ?? 0} zmien={zmien((rownomierna) => ({ rownomierna }))} /> : null}
      {zginane ? <PoleUkladu nazwa={NAZWA_ROZNICY[strona]} jednostka="°C" {...ZAKRES_STOPNI} wartosc={o.roznica} zmien={zmien((roznica) => ({ roznica }))} /> : null}
      {zginane && strona === 'gora' && saSlupy(u, o) ? <p className={css.dopisek}>W słupie góra to lewa strona.</p> : null}
    </>
  );
}

export function UwagiObciazenia({ u, id }: { u: Uklad; id: string }) {
  const { wynik } = useWidziany(u);

  if (!jestObliczona(wynik)) return null;

  const pole = `obciazenia.${u.obciazenia.findIndex((o) => o.id === id)}`;
  const uwagi = wynik.uwagi.filter((q) => q.pole === pole);

  return uwagi.map((q) => <p key={q.tresc} className={cssSchematow.uwaga}><TriangleAlert size={16} aria-hidden /><span>{q.tresc}</span></p>);
}
