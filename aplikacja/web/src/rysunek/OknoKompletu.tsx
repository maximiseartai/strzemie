import { useMemo, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Download, X } from 'lucide-react';
import { spakuj } from '@strzemie/wymiana';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import type { Format } from '../prety/arkusz.ts';
import { FORMATY, Kartki, OknoKartek, PodgladKartek } from '../prety/OknoKartek.tsx';
import wydruk from '../prety/wydruk.module.css';
import { useTeczka } from '../stan/teczka.ts';
import { useUklad } from '../stan/uklad.ts';
import { Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { OpcjePretow } from './index.tsx';
import { dxfElementu, kartkiKompletu } from './kartki-kompletu.ts';
import { kompletRamy, kompletStropu, type Komplet } from './komplet.ts';
import { useOpcjeSlupa } from './opcje.ts';
import css from './rysunek.module.css';

const TYTUL = 'Rysunki zbrojenia';

async function pobierzDxf({ obiekt, elementy }: Komplet): Promise<void> {
  pobierzPlik(await spakuj(elementy.map((e) => [nazwaPliku(`${e.nazwa} zbrojenie`, 'dxf'), dxfElementu(e)] as const)), 'application/zip', nazwaPliku(`${obiekt}, rysunki zbrojenia`, 'zip'));
}

function useKomplet(): Komplet | null {
  const teczka = useTeczka((s) => s.teczka);
  const uklad = useUklad((s) => s.uklad);
  const slupyIdaWyzej = useOpcjeSlupa((s) => s.wyzej);

  return useMemo(() => (teczka ? kompletStropu(teczka, { slupyIdaWyzej }) : uklad ? kompletRamy(uklad) : null), [teczka, uklad, slupyIdaWyzej]);
}

function Arkusze({ komplet, zeSlupemStropu }: { komplet: Komplet; zeSlupemStropu: boolean }) {
  const [format, ustawFormat] = useState<Format>('A3');
  const kartki = useMemo(() => kartkiKompletu(komplet, format), [komplet, format]);

  return (
    <PodgladKartek
      tytul={TYTUL} nazwa={komplet.obiekt} format={format}
      narzedzia={(
        <>
          {zeSlupemStropu ? <OpcjePretow zRyglem={false} /> : null}
          <div className={wydruk.formaty}><Segmenty nazwa="Kartka" wartosc={format} opcje={FORMATY} onZmiana={ustawFormat} /></div>
          <Przycisk znak={Download} aria-label="DXF, pobierz plik" onClick={() => void pobierzDxf(komplet)}>DXF</Przycisk>
        </>
      )}
    >
      <Kartki kartki={kartki} format={format} />
    </PodgladKartek>
  );
}

function Tresc() {
  const komplet = useKomplet();
  const strop = useTeczka((s) => s.teczka !== null);

  if (komplet && komplet.elementy.length > 0) return <Arkusze komplet={komplet} zeSlupemStropu={strop && komplet.elementy.some((e) => e.rodzaj === 'slup')} />;

  return (
    <>
      <header className={wydruk.pasek}><Dialog.Title className={wydruk.tytul}>{TYTUL}</Dialog.Title><Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} /></header>
      <div className={css.brak}><Pusto>Żaden element nie ma jeszcze prętów.</Pusto></div>
    </>
  );
}

export default function OknoKompletu({ onZamknij }: { onZamknij: () => void }) {
  return <OknoKartek onZamknij={onZamknij}><Tresc /></OknoKartek>;
}
