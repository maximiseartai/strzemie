import { Popover } from '@base-ui/react/popover';
import { ListTodo } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import type { PunktyPozycji } from './koniec.tsx';
import css from './opis.module.css';

export function DoDopisania({ lista }: { lista: readonly PunktyPozycji[] }) {
  const ile = lista.reduce((s, d) => s + d.punkty.length, 0);

  if (ile === 0) return null;

  return (
    <Popover.Root>
      <Popover.Trigger render={<Przycisk znak={ListTodo} rozwija>Do dopisania, {ile}</Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${notka.nakladka}`} align="end" sideOffset={6} collisionPadding={8} collisionAvoidance={{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.doDopisania}`} aria-label="Do dopisania">
            {lista.map((d) => <section key={d.tytul}><h3>{d.tytul}</h3><ul>{d.punkty.map((q) => <li key={q}>{q}</li>)}</ul></section>)}
            <p>Tej listy nie ma w wydruku ani w pliku Worda.</p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
