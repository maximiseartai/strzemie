/** Wyjątek przy rysowaniu zatrzymuje się na jednej części ekranu. Bez tego wymazałby cały program, także po ponownym otwarciu, bo belka jest zapamiętana. */
import { Component, type ReactNode } from 'react';
import { Download, Plus, Undo2 } from 'lucide-react';
import { nowaBelka, zapiszDoPliku } from '../api/zapis.ts';
import { cofnijNaEkranie, useDokument, useMoznaCofnac } from '../stan/dokument.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';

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
  const tresc = useDokument((d) => d.tresc);
  const { widok, strona, panel } = useWidok();
  return <Zapora zalezyOd={[projekt, tresc, widok, strona, panel]}>{children}</Zapora>;
}

function Zepsute() {
  const moznaCofnac = useMoznaCofnac();
  return (
    <Pusto
      przyciski={(
        <>
          {moznaCofnac ? <Przycisk znak={Undo2} wariant="glowny" onClick={cofnijNaEkranie}>Cofnij ostatnią zmianę</Przycisk> : null}
          <Przycisk znak={Download} onClick={zapiszDoPliku}>Zapisz do pliku</Przycisk>
          <Przycisk znak={Plus} onClick={() => void nowaBelka()}>Nowa belka</Przycisk>
        </>
      )}
    >
      Tego nie udało się narysować.
    </Pusto>
  );
}
