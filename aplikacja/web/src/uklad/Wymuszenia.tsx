import { zGranic } from '@strzemie/silnik';
import { useState } from 'react';
import { Compass, TriangleAlert } from 'lucide-react';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { pret, wezel, zmienObciazenie } from '@strzemie/edycja/uklad';
import { RUCHY_PODPORY, trzymaneRuchy, type Osiadanie } from '@strzemie/edycja/osiadanie';
import { PoleUkladu } from './Pola.tsx';
import { useWidziany } from './useWidziany.ts';
import { cieplejszaStrona, rozszerzaSie, saSlupy, zginaSie, type Temperatura } from '@strzemie/edycja/wymuszenia';
import { jestObliczona } from './wynik.ts';
import css from './pasek.module.css';
import cssSchematow from './schematy.module.css';

const ZAKRES_STOPNI = { ...zGranic('temperatura'), krok: 5, miejsca: 1 } as const;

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

const ZAKRES_RUCHU = { mm: zGranic('ruchPodpory'), mrad: zGranic('ruchPodpory') } as const;

const PO_ILE_NARAZ = 3;

export function PolaOsiadania({ u, o }: { u: Uklad; o: Osiadanie }) {
  const [wszystkie, pokazWszystkie] = useState(false);
  const { podpora } = wezel(u, o.wezel);
  const ruchy = trzymaneRuchy(u, podpora);
  const widoczne = wszystkie || ruchy.length <= PO_ILE_NARAZ ? ruchy : ruchy.filter((r, i) => i === 0 || o.ruch[r]);
  const obrocona = (podpora?.obrot?.z ?? 0) !== 0;

  return (
    <>
      {widoczne.map((r) => {
        const { nazwa, przyObroconej = nazwa, znak, jednostka } = RUCHY_PODPORY[r];

        return (
          <PoleUkladu
            key={r} nazwa={obrocona ? przyObroconej : nazwa} jednostka={jednostka} krok={1} miejsca={1} {...ZAKRES_RUCHU[jednostka]} wartosc={znak * (o.ruch[r] ?? 0) + 0}
            zmien={(s, v) => zmienObciazenie(s, o.id, (q) => (q.rodzaj === 'osiadanie' ? { ...q, ruch: { ...q.ruch, [r]: znak * v } } : q))}
          />
        );
      })}
      {widoczne.length < ruchy.length ? <Przyciski><Przycisk znak={Compass} onClick={() => pokazWszystkie(true)}>Inne kierunki i obroty</Przycisk></Przyciski> : null}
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
