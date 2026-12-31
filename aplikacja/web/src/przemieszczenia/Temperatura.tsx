import { useState, type ReactNode } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Uklad } from '@strzemie/uklady';
import { obciazeniaOd } from '@strzemie/metody';
import { Dodaj, PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import type { Zmien } from './Dane.tsx';
import { dana } from './liczby.ts';
import { PolaObciazen } from './PolaObciazen.tsx';
import { useSymbole, zakonczZmiane } from './stan.ts';
import { bezTemperatury, temperaturyPreta, zPomiarami, type Temperatury } from './zadania.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NA_START: Temperatury = { naZewnatrz: 25, wSrodku: -5, montaz: 5 };

const WSZYSTKIE = '';

export function Temperatura({ pomiary, uklad, zmien }: { pomiary: Temperatury | null; uklad: Uklad; zmien: Zmien }): ReactNode {
  if (pomiary !== null) return <Pomiary t={pomiary} uklad={uklad} zmien={zmien} />;

  const zadane = obciazeniaOd(uklad, 'temperatura');

  const dodaj = () => zmien((z) => zPomiarami(z, NA_START));

  if (zadane.length === 0) return <Przyciski><Przycisk znak={Plus} onClick={dodaj}><span><Dodaj />Temperatura</span></Przycisk></Przyciski>;

  return (
    <>
      <PolaObciazen obciazenia={zadane} uklad={uklad} zmien={zmien} />
      <Przyciski>
        <Przycisk znak={RotateCcw} onClick={dodaj}>Wpisz temperatury po obu stronach</Przycisk>
        <Przycisk znak={Trash2} onClick={() => zmien(bezTemperatury)}>Bez temperatury</Przycisk>
      </Przyciski>
    </>
  );
}

const xWezla = (uklad: Uklad, id: string): number => wymagane(uklad.wezly.find((w) => w.id === id), 'węzeł').x;

function Pomiary({ t, uklad, zmien }: { t: Temperatury; uklad: Uklad; zmien: Zmien }) {
  const [wybrany, wybierz] = useState(WSZYSTKIE);
  const { ogrzanie } = useSymbole();
  const belka = uklad.wezly.every((w) => w.y === wymagane(uklad.wezly[0], 'węzeł').y);
  const pret = uklad.prety.find((q) => q.id === wybrany);

  const zmienPomiary = (zmiana: Partial<Temperatury>, gest?: string) => zmien((z) => ({ ...z, temperatury: { ...t, ...zmiana } }), gest);

  const pole = (nazwa: string, wartosc: number, klucz: string, zmiana: (v: number) => Partial<Temperatury>) => (
    <PoleLiczbowe key={klucz} etykieta={nazwa} jednostka="°C" wartosc={wartosc} krok={1} miejsca={1} onZmiana={(v) => zmienPomiary(zmiana(v), `t-${klucz}`)} onKoniec={zakonczZmiane} />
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
      <p>Różnica <i>Δt</i> = {dana(Math.abs(gora - dol), '°C')}, ogrzanie <i>{ogrzanie.napis}</i> = {dana((gora + dol) / 2 - t.montaz, '°C')}</p>
      <Przyciski>
        {wlasna ? <Przycisk znak={RotateCcw} onClick={() => zmienPomiary({ prety: Object.fromEntries(Object.entries(t.prety ?? {}).filter(([id]) => id !== pret.id)) })}>Jak przy reszcie</Przycisk> : null}
        {pret ? null : <Przycisk znak={Trash2} onClick={() => zmien(bezTemperatury)}>Bez temperatury</Przycisk>}
      </Przyciski>
    </>
  );
}
