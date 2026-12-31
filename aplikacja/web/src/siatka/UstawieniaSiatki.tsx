import { Check, Grid3x3, ZoomIn } from 'lucide-react';
import { Dymek, KRESKA, PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { KLAWISZ_SIATKI } from './Siatka.tsx';
import { pokazSiatke, ustawRozstaw, useSiatka, widacSiatke } from './stan.ts';
import css from '../scena/widok.module.css';

export function UstawieniaSiatki() {
  const widac = useSiatka(widacSiatke);
  const { rozstaw, krokNaEkranie } = useSiatka();

  return (
    <fieldset className={css.czesc}>
      <legend>Tło rysunku</legend>
      <Dymek tresc={`Klawisz ${KLAWISZ_SIATKI}`}>
        <label className={css.pozycja}>
          <input type="checkbox" className="tylko-czytnik" aria-keyshortcuts={KLAWISZ_SIATKI} checked={widac} onChange={(e) => pokazSiatke(e.target.checked)} />
          <Grid3x3 strokeWidth={KRESKA} /><span>Siatka</span>{widac ? <Check size={16} /> : null}
        </label>
      </Dymek>
      {widac ? <PoleLiczbowe etykieta="Rozstaw" jednostka="m" krok={0.1} miejsca={2} min={0.01} max={100} wartosc={rozstaw ?? krokNaEkranie} onZmiana={ustawRozstaw} /> : null}
      {widac && rozstaw !== null ? <Przyciski><Przycisk znak={ZoomIn} onClick={() => ustawRozstaw(null)}>Dobieraj do przybliżenia</Przycisk></Przyciski> : null}
    </fieldset>
  );
}
