import { rozmiarZnacznika } from '../kamera/miejsce-znacznika.ts';
import type { Okno } from '../kamera/prawo.ts';
import { Dymek } from '../ui/index.tsx';
import { useRysowanie } from './stan.ts';
import { otworzMiejsce } from './wpisy.ts';
import { naEkranieWspolrzedne } from './wspolrzedne.ts';
import css from './wspolrzedne.module.css';

const OBOK_ZNACZNIKA_PX = { duzy: 152, maly: 72 } as const;

export function Wspolrzedne({ okno }: { okno: Okno }) {
  const zPiorem = useRysowanie((s) => s.narzedzie === 'pret');
  const miejsce = useRysowanie((s) => s.cel ?? s.od);
  const wpisuje = useRysowanie((s) => s.wpis !== null);

  if (!zPiorem || wpisuje) return null;
  const tekst = miejsce ? `${naEkranieWspolrzedne(miejsce)}\u00a0m` : 'Wpisz X, Y, Z';

  const styl = { left: okno.lewo + OBOK_ZNACZNIKA_PX[rozmiarZnacznika(okno)], bottom: okno.dol };

  return (
    <div className={css.miejsce} style={styl}>
      <Dymek tresc="Wpisz współrzędne, Enter">
        <button type="button" className={css.wspolrzedne} aria-label={miejsce ? `${tekst}, wpisz współrzędne` : undefined} aria-keyshortcuts="Enter" onPointerDown={(e) => e.stopPropagation()} onClick={otworzMiejsce} data-wspolrzedne="">
          <span className={css.odczyt}>{tekst}</span>
        </button>
      </Dymek>
    </div>
  );
}
