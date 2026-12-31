import { useMemo, type ReactNode } from 'react';
import { liczbyZmiany, type Pytanie, type Zmiana } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { RysunekRamy, type Warstwa, type Wskazany } from '../opis/rama/Rysunek.tsx';
import { useRozmiar, type Rozmiar } from '../ui/rozmiar.ts';
import { RysunekFigury } from './Figura.tsx';
import { figury, PODPIS_PX, rozlozFigury } from './figury.ts';
import { zWielkiej } from './slowa.ts';
import css from './obrona.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWYZSZA_RAMA_PX = 420;

const ODSTEP_PX = 16;

const BEZ_NAZW: ReadonlyMap<string, string> = new Map();

function wskazany({ element, idElementu }: Pytanie['krok']['miejsce']): Wskazany | undefined {
  if (element === 'snieg') return undefined;

  return element === 'stopa' ? { wezel: idElementu } : { pret: idElementu };
}

function plan(p: Pytanie): Warstwa {
  const gdzie = wskazany(p.krok.miejsce);

  return { co: 'plan', nazwyPretow: BEZ_NAZW, ...(gdzie && { wskazany: gdzie }) };
}

function Podpisany({ nazwa, liczba, children }: { nazwa: string; liczba: string | null; children: ReactNode }) {
  return (
    <figure className={css.podpisany}>
      <figcaption style={{ height: PODPIS_PX }}><span>{nazwa}</span>{liczba === null ? null : <strong>{liczba}</strong>}</figcaption>
      {children}
    </figure>
  );
}

function PrzedIPo({ p, zmiana, odkryte, rozmiar }: { p: Pytanie; zmiana: Zmiana; odkryte: boolean; rozmiar: Rozmiar }) {
  const { widok, przed, warianty } = zmiana;
  const { idElementu } = p.krok.miejsce;
  const narysowane = useMemo(() => (widok === 'rama' ? [] : figury(widok, [przed, ...warianty.map((q) => q.u)], idElementu)), [widok, przed, warianty, idElementu]);
  const liczby = liczbyZmiany(p);
  const podpisy = [{ nazwa: 'Teraz', u: przed }, ...warianty.map((q) => ({ nazwa: zWielkiej(q.nazwa.tekst), u: q.u }))];
  const liczba = (i: number): string | null => (odkryte ? liczby[i]?.tekst ?? null : null);

  if (widok === 'rama') {
    const najwyzej = (rozmiar.wys - ODSTEP_PX) / podpisy.length - PODPIS_PX;

    return podpisy.map(({ nazwa, u }, i) => <Podpisany key={nazwa} nazwa={nazwa} liczba={liczba(i)}><RysunekRamy u={u} warstwa={plan(p)} szer={rozmiar.szer} najwyzej={najwyzej} opis={`Rama: ${nazwa}`} /></Podpisany>);
  }

  if (narysowane.length === 0) return null;
  const { kolumny, skala } = rozlozFigury(narysowane, rozmiar, ODSTEP_PX);

  return (
    <div className={css.obok} style={{ gridTemplateColumns: `repeat(${kolumny}, minmax(0, 1fr))` }}>
      {narysowane.map((f, i) => <Podpisany key={wymagane(podpisy[i], 'podpis').nazwa} nazwa={wymagane(podpisy[i], 'podpis').nazwa} liczba={liczba(i)}><RysunekFigury f={f} skala={skala} opis={wymagane(podpisy[i], 'podpis').nazwa} /></Podpisany>)}
    </div>
  );
}

export function Rysunki({ u, p, odkryte }: { u: Uklad; p: Pytanie; odkryte: boolean }) {
  const [podlacz, rozmiar] = useRozmiar();

  return (
    <div ref={podlacz} className={css.rysunki}>
      {rozmiar.szer === 0 ? null : p.zmiana ? <PrzedIPo p={p} zmiana={p.zmiana} odkryte={odkryte} rozmiar={rozmiar} />
        : <RysunekRamy u={u} warstwa={plan(p)} szer={rozmiar.szer} najwyzej={Math.min(rozmiar.wys, NAJWYZSZA_RAMA_PX)} opis={`Rama, ${p.krok.miejsce.nazwaElementu}`} />}
    </div>
  );
}
