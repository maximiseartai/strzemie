import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { ostrzezenia, pominieteWRamie, ramaWKombinacjach, type ZUwagami } from '@strzemie/uklady';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useUklad } from '../stan/uklad.ts';
import cssOdpowiedzi from './odpowiedz.module.css';
import css from './ostrzezenia.module.css';

export function Ostrzezenia({ z }: { z: readonly ZUwagami[] }) {
  const lista = ostrzezenia(...z);

  if (lista.length === 0) return null;

  return (
    <ul className={css.ostrzezenia} aria-label="Ostrzeżenia">
      {lista.map(({ tresc }) => (
        <li key={tresc}>
          <TriangleAlert size={14} aria-hidden />
          <span><Tekst>{tresc}</Tekst></span>
        </li>
      ))}
    </ul>
  );
}

function OstrzezeniaKonstrukcji() {
  const uklad = useUklad((s) => s.uklad);
  const rama = uklad && ramaWKombinacjach(uklad);

  return rama?.ok ? <Ostrzezenia z={[rama, { uwagi: pominieteWRamie(rama) }]} /> : null;
}

export function PanelElementu({ children }: { children: ReactNode }) {
  return (
    <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
      {children}
      <OstrzezeniaKonstrukcji />
    </section>
  );
}
