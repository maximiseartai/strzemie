import type { ReactNode } from 'react';
import { FolderOpen } from 'lucide-react';
import cssDanych from '../dane/dane.module.css';
import { odmiana } from '../dane/opisy.ts';
import { TrescUwagi } from '../dane/pola.tsx';
import { RysunekRamy } from '../opis/rama/Rysunek.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Przycisk } from '../ui/index.tsx';
import { otworzRame, type RamaZPliku } from './rama.ts';
import css from './roznica.module.css';

const NAJWYZEJ_PX = 520;

export const opisRamy = ({ uklad: { wezly, prety } }: Pick<RamaZPliku, 'uklad'>): string =>
  `Konstrukcja: ${wezly.length} ${odmiana(wezly.length, 'węzeł', 'węzły', 'węzłów')}, ${prety.length} ${odmiana(prety.length, 'pręt', 'pręty', 'prętów')}`;

export function UwagiRamy({ rama }: { rama: RamaZPliku }) {
  return rama.uwagi.length === 0 ? null : <ul className={cssDanych.uwagi} aria-label="Uwagi do pliku">{rama.uwagi.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul>;
}

export function SamaRama({ rama, wybierzPlik }: { rama: RamaZPliku; wybierzPlik: ReactNode }) {
  const [ramka, szerokosc] = useSzerokosc(900);

  return (
    <ZPaskami
      strona srodek="dokument"
      kolumna={(
        <section className={css.odpowiedz} aria-label="Odpowiedź">
          <h1 className={css.zdanie}>{opisRamy(rama)}</h1>
          <p>{rama.nazwa}</p>
          <div className={css.przyciski}>
            <Przycisk znak={FolderOpen} wariant="glowny" onClick={() => void otworzRame(rama)}>Otwórz konstrukcję</Przycisk>
            {wybierzPlik}
          </div>
          <UwagiRamy rama={rama} />
        </section>
      )}
    >
      <div ref={ramka}><RysunekRamy u={rama.uklad} warstwa={{ co: 'plan', nazwyPretow: new Map(rama.uklad.prety.map((p) => [p.id, p.id])) }} szer={szerokosc} najwyzej={NAJWYZEJ_PX} opis={opisRamy(rama)} /></div>
    </ZPaskami>
  );
}
