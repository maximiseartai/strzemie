/** Wyjątek przy rysowaniu zatrzymuje się na jednej części ekranu. Bez tego wymazałby cały program, także po ponownym otwarciu, bo belka jest zapamiętana. */
import { Component, type ReactNode } from 'react';
import { nowaBelka, zapiszDoPliku } from '../api/zapis.ts';
import { cofnij, useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import css from './granica.module.css';

interface Wlasciwosci {
  /** Po zmianie którejkolwiek z tych rzeczy próbujemy narysować od nowa. */
  zalezyOd: readonly unknown[];
  children: ReactNode;
}
interface Stan {
  zepsute: boolean;
  zalezyOd: readonly unknown[];
}

class Zapora extends Component<Wlasciwosci, Stan> {
  override state: Stan = { zepsute: false, zalezyOd: this.props.zalezyOd };

  static getDerivedStateFromError(): Partial<Stan> {
    return { zepsute: true };
  }

  static getDerivedStateFromProps({ zalezyOd }: Wlasciwosci, stan: Stan): Stan | null {
    return zalezyOd.every((v, i) => v === stan.zalezyOd[i]) ? null : { zepsute: false, zalezyOd };
  }

  override render(): ReactNode {
    return this.state.zepsute ? <Zepsute /> : this.props.children;
  }
}

export function Granica({ children }: { children: ReactNode }) {
  const projekt = useProjekt((s) => s.projekt);
  const { widok, strona, panel } = useWidok();
  return <Zapora zalezyOd={[projekt, widok, strona, panel]}>{children}</Zapora>;
}

function Zepsute() {
  const moznaCofnac = useProjekt((s) => s.przeszlosc.length > 0);
  return (
    <div className={css.zepsute} role="alert">
      <p>Tego nie udało się narysować.</p>
      <div className={css.przyciski}>
        {moznaCofnac ? <Przycisk wariant="glowny" onClick={cofnij}>Cofnij ostatnią zmianę</Przycisk> : null}
        <Przycisk onClick={zapiszDoPliku}>Zapisz do pliku</Przycisk>
        <Przycisk onClick={() => void nowaBelka()}>Nowa belka</Przycisk>
      </div>
    </div>
  );
}
