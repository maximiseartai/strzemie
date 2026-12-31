/** Prawy pasek stropu: skąd na niego patrzymy. Kierunki i klawisze są takie jak przy belce. */
import type { IdWidoku } from '../scena/kadr.ts';
import { useWidok } from '../stan/widok.ts';
import { useStrop } from './stan.ts';
import { patrz } from './widok.ts';
import { UstawieniaSiatki } from '../siatka/UstawieniaSiatki.tsx';
import css from '../scena/widok.module.css';


/** Z rzutu kierunek prowadzi do 3D, bo na rzucie patrzy się tylko z góry. */
export function patrzNaStrop(id: IdWidoku): void {
  useStrop.setState({ kamera: id });
  if (useWidok.getState().widok === '3d') patrz(id);
  else useWidok.setState({ widok: '3d' });
}

export default function WidokStropu() {
  return (
    <div className={css.widok}>
      <UstawieniaSiatki />
    </div>
  );
}
