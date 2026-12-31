import { Tekst } from '../obliczenia/Tekst.tsx';
import { DziesiecBelek } from './DziesiecBelek.tsx';
import type { MozliwaPomylka } from './licz.ts';
import css from './pomylka.module.css';
import { zdanieWyboru } from './slowa.ts';
import { usePomylka } from './stan.ts';
import { useZPokazu } from './useWspolnyPokaz.ts';
import type { WspolnyPokaz } from './wspolny-pokaz.ts';

export function Wynik({ pokaz, czynna }: { pokaz: WspolnyPokaz | null; czynna: MozliwaPomylka }) {
  const wybor = usePomylka((s) => s.odpowiedzi.get(czynna));
  const pekla = useZPokazu(pokaz, (p) => p.pekla(p.belki[1]), false);

  return (
    <div className={css.wynik} role="status">
      {pekla || pokaz === null ? (
        <>
          <p className={css.skutek}><Tekst>{czynna.skutek}</Tekst></p>
          {czynna.werdykt === 'bezOstrzezenia' ? <DziesiecBelek bezOstrzezenia={czynna.bezOstrzezenia.po} /> : null}
          <p><Tekst>{czynna.liczba}</Tekst></p>
          {wybor ? <p>{zdanieWyboru(wybor, czynna.bezOstrzezenia.po)}</p> : null}
        </>
      ) : null}
    </div>
  );
}
