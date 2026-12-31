import { Input } from '@base-ui/react/input';
import { Popover } from '@base-ui/react/popover';
import { UserPen } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { NAKLADKA, POLE, Przycisk } from '../ui/index.tsx';
import { ustawDate, ustawPole, type DaneTytulowe, type PoleTytulowe } from './tytulowa.ts';
import css from './tytulowa.module.css';

interface Props {
  readonly nazwa: 'Strona tytułowa' | 'Podpis w tabliczce';
  readonly projekt: string;
  readonly dane: DaneTytulowe;
  readonly data: string;
}

const POLA = { 'Strona tytułowa': [['temat', 'Temat'], ['autor', 'Autor'], ['grupa', 'Grupa'], ['prowadzacy', 'Prowadzący']], 'Podpis w tabliczce': [['autor', 'Wykonał'], ['prowadzacy', 'Sprawdził']] } as const satisfies Record<Props['nazwa'], readonly (readonly [PoleTytulowe, string])[]>;

const NA_PASKU = { 'Strona tytułowa': 'Strona tytułowa', 'Podpis w tabliczce': 'Podpis' } as const satisfies Record<Props['nazwa'], string>;

function Pole({ podpis, wartosc, onZmiana }: { podpis: string; wartosc: string; onZmiana: (v: string) => void }) {
  return <label><span>{podpis}</span><span className={POLE.ramka}><Input className={POLE.wejscie} value={wartosc} autoComplete="off" spellCheck={false} onValueChange={onZmiana} /></span></label>;
}

export function PolaTytulowej({ nazwa, projekt, dane, data }: Props) {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Przycisk znak={UserPen} rozwija aria-label={nazwa}>{NA_PASKU[nazwa]}</Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${notka.nakladka}`} align="end" sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okno}`} aria-label={nazwa}>
            {POLA[nazwa].map(([pole, podpis]) => <Pole key={pole} podpis={podpis} wartosc={dane[pole]} onZmiana={(v) => ustawPole(projekt, pole, v)} />)}
            <Pole podpis="Data" wartosc={data} onZmiana={ustawDate} />
            <p>Program pamięta to tylko na tym komputerze. Nie ma tego w pliku projektu ani w linku. Puste pola się nie drukują.</p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
