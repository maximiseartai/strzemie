import { Dymek } from '../ui/index.tsx';
import { useRysowanie } from './stan.ts';
import { otworzMiejsce } from './wpisy.ts';
import { naEkranieWspolrzedne } from './wspolrzedne.ts';
import css from './wspolrzedne.module.css';

const OBOK_ZNACZNIKA_PX = { komputer: 152, telefon: 72 } as const;

export function Wspolrzedne({ lewo, dol, telefon }: { lewo: number; dol: number; telefon: boolean }) {
  const zPiorem = useRysowanie((s) => s.narzedzie === 'pret');
  const miejsce = useRysowanie((s) => s.cel ?? s.od);
  const wpisuje = useRysowanie((s) => s.wpis !== null);

  if (!zPiorem || wpisuje) return null;

  const tekst = miejsce ? `${naEkranieWspolrzedne(miejsce)}\u00a0m` : 'X  Y  Z';

  return (
    <div className={css.miejsce} style={{ left: lewo + OBOK_ZNACZNIKA_PX[telefon ? 'telefon' : 'komputer'], bottom: dol }}>
      <Dymek tresc="Wpisz współrzędne, Enter">
        <button type="button" className={css.wspolrzedne} aria-label={`${tekst}, wpisz współrzędne`} aria-keyshortcuts="Enter" onPointerDown={(e) => e.stopPropagation()} onClick={otworzMiejsce} data-wspolrzedne="">
          <span>{tekst}</span>
        </button>
      </Dymek>
    </div>
  );
}
