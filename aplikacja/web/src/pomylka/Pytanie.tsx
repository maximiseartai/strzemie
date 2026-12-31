import { useId } from 'react';
import { SkipForward } from 'lucide-react';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPekniecia, ZnakRys, type Znak } from '../ui/znaki.tsx';
import type { MozliwaPomylka } from './licz.ts';
import css from './pomylka.module.css';
import { NAZWY_ODPOWIEDZI } from './slowa.ts';
import { odpowiedz, pominPytania, type Odpowiedz } from './stan.ts';
import type { WspolnyPokaz } from './wspolny-pokaz.ts';

const ZNAK: Record<Odpowiedz, Znak> = { ostrzeze: ZnakRys, nagle: ZnakPekniecia };

export function Pytanie({ pokaz, czynna }: { pokaz: WspolnyPokaz; czynna: MozliwaPomylka }) {
  const id = useId();

  const dalej = (): void => {
    if (!mniejRuchu()) pokaz.graj();
  };

  const wybierz = (co: Odpowiedz): void => {
    odpowiedz(czynna, co);
    dalej();
  };

  const pomin = (): void => {
    pominPytania();
    dalej();
  };

  return (
    <div className={css.zgadywanie} role="group" aria-labelledby={id}>
      <p id={id}>Czy belka z pomyłką ostrzeże, zanim pęknie?</p>
      <Przyciski>
        {(['ostrzeze', 'nagle'] as const).map((co) => <Przycisk key={co} znak={ZNAK[co]} onClick={() => wybierz(co)}>{NAZWY_ODPOWIEDZI[co]}</Przycisk>)}
        <Przycisk znak={SkipForward} wariant="cichy" onClick={pomin}>Pokaż od razu</Przycisk>
      </Przyciski>
    </div>
  );
}
