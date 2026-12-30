/** Przekrój z rdzeniem i jego charakterystyki, tak jak oddaje się je w projekcie z wytrzymałości materiałów. */
import { useState } from 'react';
import { geometriaPrzekroju, przekrojSprezysty, rdzenPrzekroju, type Przekroj } from '@strzemie/silnik';
import { utworzUchwyt } from '../przekroj/Dymki.tsx';
import { RysunekRdzenia, TabeleCharakterystyk } from '../przekroj/Rdzen.tsx';
import { wspolrzedneRdzenia } from '../przekroj/rdzen.ts';
import { Kawalki } from './Strony.tsx';
import css from './notka.module.css';

export function Rdzen({ przekroj }: { przekroj: Przekroj }) {
  const [uchwyt] = useState(utworzUchwyt);
  const geometria = geometriaPrzekroju(przekroj);
  const p = przekrojSprezysty(geometria);
  const rdzen = rdzenPrzekroju(p);
  return (
    <Kawalki>
      {/* Jedna część, żeby współrzędne nie zostały same na następnej kartce. */}
      <div>
        <div className={css.rdzen}>
          {/* Na papierze pojęcia na rysunku nie otwierają dymków, więc nie mogą też przyjmować fokusu. */}
          <div inert>
            <RysunekRdzenia
              geometria={geometria} p={p} rdzen={rdzen} proba={null} szerokosc={260} najwyzej={120} uchwyt={uchwyt} prety={null} osie
              opis="Przekrój z rdzeniem, osiami głównymi i elipsą bezwładności"
            />
          </div>
          <div><TabeleCharakterystyk p={p} S={geometria.S(geometria.yc)} uchwyt={null} className={css.tabela} /></div>
        </div>
        <p className={css.dopisek}>Bez prętów. Wierzchołki rdzenia od środka ciężkości, w prawo i w górę, cm: {wspolrzedneRdzenia(p, rdzen)}.</p>
      </div>
    </Kawalki>
  );
}
