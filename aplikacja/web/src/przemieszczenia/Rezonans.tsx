import { STREFA_REZONANSU, tex4, ZRODLA_STREFY, type OcenaPostaci, type OcenaRezonansu, type Odpowiedz, type PolozenieWobecRezonansu } from '@strzemie/metody';
import { doCyfr } from '@strzemie/silnik/zapis';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { W4 } from './liczby.ts';
import css from './przemieszczenia.module.css';

const NAGLOWEK: Record<PolozenieWobecRezonansu, string | null> = {
  'w strefie': 'Rezonans',
  'na granicy': 'Blisko rezonansu',
  'poza strefą': null,
};

export const naglowekRezonansu = (o: Odpowiedz | null, ocena: OcenaPostaci): string | null => (o ? NAGLOWEK[ocena.polozenie] : 'Rezonans');

const trzyCyfry = (v: number): string => W4(doCyfr(v, 3));

const zakres = (od: number, do_: number): string => `od ${W4(od)} do ${W4(do_)}`;

export function OpisRezonansu({ o, ocena }: { o: Odpowiedz | null; ocena: OcenaPostaci }) {
  if (!o) return <p>Siła trafia dokładnie w częstość własną. Bez tłumienia amplituda rośnie bez końca.</p>;

  return (
    <>
      <p>{trzyCyfry(o.wzmocnienie)} razy tyle, co od tej samej siły bez drgań.</p>
      <p>
        p/ω<sub>{ocena.numer}</sub> = {trzyCyfry(ocena.stosunek)}, a strefa rezonansu sięga {zakres(STREFA_REZONANSU.od, STREFA_REZONANSU.do)}.
      </p>
    </>
  );
}

export function TabelaRezonansu({ ocena }: { ocena: OcenaRezonansu }) {
  return (
    <>
      <table className={css.skladniki}>
        <thead>
          <tr>
            <th scope="col">Częstość</th>
            <th scope="col">Strefa, rad/s</th>
            <th scope="col">p/ω</th>
          </tr>
        </thead>
        <tbody>
          {ocena.postacie.map((q) => (
            <tr key={q.numer}>
              <th scope="row"><Wzor tex={`\\omega_{${q.numer}} = ${tex4(q.omegaRadNaS)}`} /></th>
              <td>{W4(q.strefaRadNaS.od)} do {W4(q.strefaRadNaS.do)}</td>
              <td>{trzyCyfry(q.stosunek)}, {q.polozenie === 'poza strefą' ? q.polozenie : <b className={css.wStrefie}>{q.polozenie}</b>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Strefa sięga {zakres(STREFA_REZONANSU.od, STREFA_REZONANSU.do)} ω. Źródła podają różne granice, a program bierze najszersze. „Na granicy” znaczy, że p leży w szerszej strefie, a w węższej już nie.</p>
      <ul>
        {ZRODLA_STREFY.map((z) => (
          <li key={z.zrodlo}>{zakres(z.od, z.do)}: {z.url ? <a className={css.odnosnik} href={z.url} target="_blank" rel="noreferrer">{z.zrodlo}</a> : z.zrodlo}</li>
        ))}
      </ul>
    </>
  );
}
