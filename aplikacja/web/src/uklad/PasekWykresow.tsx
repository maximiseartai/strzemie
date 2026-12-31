import type { ReactNode } from 'react';
import { Table2 } from 'lucide-react';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ustaw, type ZamiastWykresow } from './stan.ts';
import css from './wykresy.module.css';

type CoPokazac = 'sily' | Exclude<ZamiastWykresow, 'tabela'>;

const OPCJE = [{ wartosc: 'sily', etykieta: 'Siły' }, { wartosc: 'wyboczenie', etykieta: 'Wyboczenie' }, { wartosc: 'nosnosc', etykieta: 'Nośność graniczna' }] as const satisfies readonly { wartosc: CoPokazac; etykieta: string }[];

const wybierz = (co: CoPokazac): void => ustaw({ zamiastWykresow: co === 'sily' ? null : co });

export function PasekWykresow({ teraz, children }: { teraz: ZamiastWykresow | null; children?: ReactNode }) {
  const tabela = teraz === 'tabela';
  const saSily = teraz === null || tabela;

  return (
    <header className={css.pasek}>
      <Segmenty nazwa="Co pokazać" wartosc={saSily ? 'sily' : teraz} opcje={OPCJE} onZmiana={wybierz} />
      {saSily ? <Przyciski>{children}<Przycisk znak={Table2} aria-pressed={tabela} onClick={() => ustaw({ zamiastWykresow: tabela ? null : 'tabela' })}>Tabela</Przycisk></Przyciski> : null}
    </header>
  );
}
