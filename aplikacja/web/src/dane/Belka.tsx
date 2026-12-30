import { memo } from 'react';
import { Plus } from 'lucide-react';
import type { Podpora } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import { LIMITY, dodaj, dodajPodpore, edytuj, zmienDlugosc, zmienPodpore, zmienRaz } from './edycja.ts';
import { IkonaPodpory } from './ikony.tsx';
import { Element, Liczba, Pole, PoleWyboru, Zaznacznik, useZaznaczony } from './pola.tsx';
import css from './dane.module.css';

const RODZAJE = [
  { wartosc: 'przegubowa', etykieta: 'Przegubowa' },
  { wartosc: 'utwierdzenie', etykieta: 'Utwierdzenie' },
] as const;

export default function Belka() {
  const { dlugosc, podpory } = useProjekt((s) => s.projekt.belka);
  const zaznaczony = useZaznaczony('podpora');
  return (
    <>
      <Pole
        nazwa="Długość" jednostka="m" wartosc={dlugosc} miejsca={2} krok={0.1} krokDuzy={1} min={0.5} max={LIMITY.dlugosc}
        uwagi="belka.dlugosc" onZmiana={(v) => edytuj('dlugosc', (p) => zmienDlugosc(p, v))}
      />
      <div className={css.podtytul}>
        <h3>Podpory</h3>
        {podpory.length < LIMITY.podpory ? (
          <Przycisk wariant="cichy" onClick={() => dodaj('podpora', dodajPodpore)}><Plus size={14} aria-hidden />Dodaj podporę</Przycisk>
        ) : null}
      </div>
      <ul className={css.lista} aria-label="Podpory">
        {podpory.map((s, i) => (
          <WierszPodpory key={s.id} s={s} nr={i} L={dlugosc} zaznaczony={s.id === zaznaczony} jedyna={podpory.length === 1} />
        ))}
      </ul>
    </>
  );
}

const WierszPodpory = memo(function WierszPodpory({ s, nr, L, zaznaczony, jedyna }: {
  s: Podpora; nr: number; L: number; zaznaczony: boolean; jedyna: boolean;
}) {
  const zmien = (pole: string, z: Partial<Podpora>) => edytuj(`podpora:${s.id}:${pole}`, zmienPodpore(s.id, z));
  return (
    <Element
      zaznaczenie={{ rodzaj: 'podpora', id: s.id }}
      zaznaczony={zaznaczony}
      miejsce={`belka.podpory.${nr}`}
      ikona={<IkonaPodpory rodzaj={s.rodzaj} />}
      nazwa={`Podpora ${s.id}`}
      opis={`Podpora ${s.id}, ${s.rodzaj}`}
      pola={<Liczba nazwa={`Położenie podpory ${s.id}`} jednostka="m" wartosc={s.x} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={L} onZmiana={(x) => zmien('x', { x })} />}
      usunNazwa={jedyna ? null : 'Usuń podporę'}
    >
      <PoleWyboru nazwa="Rodzaj" wartosc={s.rodzaj} opcje={RODZAJE} onZmiana={(rodzaj) => zmienRaz(zmienPodpore(s.id, { rodzaj }))} />
      <Pole nazwa="Szerokość oparcia" jednostka="mm" wartosc={s.szerokosc} miejsca={0} krok={10} min={0} max={2000} onZmiana={(szerokosc) => zmien('szerokosc', { szerokosc })} />
      <Pole nazwa="Osiadanie" jednostka="mm" wartosc={s.osiadanie} miejsca={1} krok={1} min={-200} max={200} onZmiana={(osiadanie) => zmien('osiadanie', { osiadanie })} />
      <Zaznacznik nazwa="Blokuje obrót przy skręcaniu" wartosc={s.blokujeSkrecanie} onZmiana={(blokujeSkrecanie) => zmienRaz(zmienPodpore(s.id, { blokujeSkrecanie }))} />
    </Element>
  );
});
