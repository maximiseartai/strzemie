import { DziesiecBelek } from './DziesiecBelek.tsx';
import type { MozliwaPomylka } from './licz.ts';
import css from './pomylka.module.css';
import { useZPokazu } from './useWspolnyPokaz.ts';
import type { WspolnyPokaz } from './wspolny-pokaz.ts';

export function Wynik({ pokaz, czynna }: { pokaz: WspolnyPokaz | null; czynna: MozliwaPomylka }) {
  const pekla = useZPokazu(pokaz, (p) => p.pekla(p.belki[1]), false);

  return (
    <div className={css.wynik} role="status">
      {pekla || pokaz === null ? (
        <>
          <p className={css.skutek}>{czynna.skutek}</p>
          {czynna.werdykt === 'bezOstrzezenia' ? <DziesiecBelek bezOstrzezenia={czynna.bezOstrzezenia.po} /> : null}
          <p>{czynna.liczba}</p>
        </>
      ) : null}
    </div>
  );
}
