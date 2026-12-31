import { useState } from 'react';
import { opisaneWarstwy, warstwyObciazenia, type ObciazeniePodlogi } from '@strzemie/strop';
import type { Warstwa } from '@strzemie/silnik';
import { naM2, Warstwy } from './Pola.tsx';
import { uwagiPodlogi } from './uwagi.ts';

interface PropsPodlogi {
  readonly obciazenie: ObciazeniePodlogi;
  readonly wpisz: (nr: number, warstwy: readonly Warstwa[]) => void;
  readonly wybierz: (warstwy: readonly Warstwa[]) => void;
  readonly onKoniec: () => void;
}

export function WarstwyPodlogi({ obciazenie, wpisz, wybierz, onKoniec }: PropsPodlogi) {
  const [otwarte, ustawOtwarte] = useState(false);
  const warstwy = warstwyObciazenia(obciazenie);

  return (
    <Warstwy
      nazwa="Warstwy podłogi" razem={naM2(obciazenie.q1)} naPlycie warstwy={warstwy} uwagi={opisaneWarstwy(obciazenie) ? uwagiPodlogi(warstwy) : []}
      otwarte={otwarte} onOtwarte={ustawOtwarte} onWpisz={wpisz} onWybierz={wybierz} onKoniec={onKoniec}
    />
  );
}
