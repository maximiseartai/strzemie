import { useMemo, useState } from 'react';
import { Sigma } from 'lucide-react';
import { wyprowadzenieMomentuStatycznego, type Krok, type PrzekrojKlockow } from '@strzemie/silnik';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Tok } from '../obliczenia/Slad.tsx';
import { Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { useKlocki } from './stan.ts';
import { nazwaKlocka } from './uklad.ts';
import css from './klocki.module.css';

export function Wyprowadzenie({ tytul, kroki }: { tytul: string; kroki: readonly Krok[] }) {
  const [otwarte, otworz] = useState(false);

  return (
    <>
      <Przyciski><Przycisk znak={Sigma} aria-expanded={otwarte} onClick={() => otworz(!otwarte)}><Tekst>{tytul}</Tekst></Przycisk></Przyciski>
      {otwarte ? <Tok kroki={kroki} nauka={false} /> : null}
    </>
  );
}

export function MomentZDefinicji({ p }: { p: PrzekrojKlockow }) {
  const zaznaczony = useKlocki((s) => s.zaznaczony);
  const [wybrana, wybierz] = useState<string | null>(null);

  const figury = useMemo(() => {
    const zCalka = p.klocki.flatMap(({ id, ksztalt }) => {
      const kroki = wyprowadzenieMomentuStatycznego(ksztalt);

      return kroki ? [{ id, nazwa: nazwaKlocka(ksztalt), kroki }] : [];
    });

    return zCalka.filter((q, i) => zCalka.findIndex((r) => r.nazwa === q.nazwa) === i);
  }, [p]);

  const figura = figury.find((q) => q.nazwa === wybrana) ?? figury.find((q) => q.id === zaznaczony) ?? figury[0];

  if (!figura) return null;

  return (
    <section className={css.cienkie} aria-label="Moment statyczny z definicji">
      <h3>Moment statyczny z definicji</h3>
      <p>Jedna figura względem osi, która idzie wzdłuż jej podstawy.</p>
      {figury.length > 1 ? <div className={css.grupa}><Wybor nazwa="Figura" wartosc={figura.nazwa} opcje={figury.map((q) => ({ wartosc: q.nazwa, etykieta: q.nazwa }))} onZmiana={wybierz} /></div> : null}
      <Tok kroki={figura.kroki} nauka={false} />
    </section>
  );
}
