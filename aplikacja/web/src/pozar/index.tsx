/** Panel przekroju w pożarze: mapa temperatury, suwak minut i spadek nośności. Reszta pod „Nośność w ogniu”. */
import { useState, type ReactNode } from 'react';
import type { AnalizaPozarowa, Model } from '@strzemie/silnik';
import { Table2 } from 'lucide-react';
import { TrescUwagi } from '../dane/pola.tsx';
import daneCss from '../dane/dane.module.css';
import przekrojCss from '../przekroj/przekroj.module.css';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Mapa } from './Mapa.tsx';
import { Przebieg } from './Przebieg.tsx';
import { poczatkowaMinuta, useSuwak } from './stan.ts';
import { Szczegoly } from './Szczegoly.tsx';
import css from './pozar.module.css';

interface Props {
  model: Model;
  pozar: AnalizaPozarowa;
  /** Miejsce przekroju, m. Temperatura jest wszędzie ta sama, ale pręty nie. */
  x: number;
  /** Przycisk cięcia bryły, wspólny z panelem naprężeń. */
  ciecie: ReactNode;
}

export default function PrzekrojWPozarze({ model, pozar, x, ciecie }: Props) {
  const minuta = useSuwak((s) => s.minuta) ?? poczatkowaMinuta(model.projekt, pozar);
  const [szczegoly, pokazSzczegoly] = useState(false);
  // Otwarty wiersz „Pożar” w danych mówi to samo.
  const uwagiObok = useWidok((s) => s.otwarte === 'pozar');
  const uwagi = uwagiObok ? [] : pozar.uwagi.filter((u) => u.pole === 'pozar' && u.poziom !== 'informacja');
  const [ramkaMapy, szerokoscMapy] = useSzerokosc(312);
  const [ramkaWykresu, szerokoscWykresu] = useSzerokosc(312);
  return (
    <>
      <div ref={ramkaMapy} className={przekrojCss.czescRysunku}>
        <Mapa model={model} pozar={pozar} x={x} minuta={minuta} szerokosc={szerokoscMapy} zGranica={szczegoly} />
        {szczegoly ? <p className={css.dopisek}>Biała linia to 500°C</p> : null}
      </div>
      <div ref={ramkaWykresu}>
        <Przebieg pozar={pozar} wymagana={model.projekt.pozar?.wymagana ?? null} minuta={minuta} szerokosc={szerokoscWykresu} />
        {uwagi.length > 0 ? <ul className={daneCss.uwagi}>{uwagi.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul> : null}
        <Przyciski>
          {ciecie}
          <Przycisk znak={Table2} aria-expanded={szczegoly} onClick={() => pokazSzczegoly(!szczegoly)}>Nośność w ogniu</Przycisk>
        </Przyciski>
      </div>
      {szczegoly ? <Szczegoly model={model} pozar={pozar} x={x} minuta={minuta} /> : null}
    </>
  );
}
