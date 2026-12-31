import {
  NAJSZERSZA_STREFA,
  tex4,
  ZRODLA_STREFY,
  type IdStrefy,
  type OcenaPostaci,
  type OcenaRezonansu,
  type Odpowiedz,
  type PolozenieWobecRezonansu,
  type ZrodloStrefy,
} from '@strzemie/metody';
import { doCyfr } from '@strzemie/silnik/zapis';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Wybor } from '../ui/index.tsx';
import { W4 } from './liczby.ts';
import { ustaw } from './stan.ts';
import css from './przemieszczenia.module.css';
import { klucze } from '@strzemie/silnik/krotki';

const NAGLOWEK: Record<PolozenieWobecRezonansu, string | null> = {
  'w strefie': 'Rezonans',
  'na granicy': 'Blisko rezonansu',
  'poza strefą': null,
};

export const naglowekRezonansu = (o: Odpowiedz | null, ocena: OcenaPostaci): string | null => (o ? NAGLOWEK[ocena.polozenie] : 'Rezonans');

const trzyCyfry = (v: number): string => W4(doCyfr(v, 3));

const zakres = ({ od, do: dokad }: { od: number; do: number }): string => `od ${W4(od)} do ${W4(dokad)}`;

const wedlugZrodla = ({ stosunek }: OcenaPostaci, { iloraz }: ZrodloStrefy): number => (iloraz === 'p/ω' ? stosunek : 1 / stosunek);

function Iloraz({ numer, zrodlo: { iloraz } }: { numer: number; zrodlo: ZrodloStrefy }) {
  return iloraz === 'p/ω' ? <>p/ω<sub>{numer}</sub></> : <>ω<sub>{numer}</sub>/p</>;
}

export function OpisRezonansu({ o, ocena, strefa }: { o: Odpowiedz | null; ocena: OcenaPostaci; strefa: IdStrefy }) {
  if (!o) return <p>Siła trafia dokładnie w częstość własną. Bez tłumienia amplituda rośnie bez końca.</p>;

  const zrodlo = ZRODLA_STREFY[strefa];

  return (
    <>
      <p>{trzyCyfry(o.wzmocnienie)} razy tyle, co od tej samej siły bez drgań.</p>
      <p>
        <Iloraz numer={ocena.numer} zrodlo={zrodlo} /> = {trzyCyfry(wedlugZrodla(ocena, zrodlo))}, a strefa rezonansu sięga {zakres(zrodlo.granice)}.
        {ocena.polozenie === 'na granicy' ? ` Szersza, p/ω ${zakres(NAJSZERSZA_STREFA)}, już tę siłę obejmuje.` : null}
      </p>
    </>
  );
}

const STREFY = klucze(ZRODLA_STREFY).map((id) => ({
  wartosc: id,
  etykieta: `${ZRODLA_STREFY[id].iloraz} ${zakres(ZRODLA_STREFY[id].granice)}`,
}));

export function TabelaRezonansu({ ocena, strefa }: { ocena: OcenaRezonansu; strefa: IdStrefy }) {
  const wybrana = ZRODLA_STREFY[strefa];

  return (
    <>
      <div className={css.wyborStrefy}>
        <Wybor nazwa="Strefa rezonansu" wartosc={strefa} opcje={STREFY} onZmiana={(id) => ustaw({ strefa: id })} />
      </div>
      <table className={css.skladniki}>
        <thead>
          <tr>
            <th scope="col">Częstość</th>
            <th scope="col">Strefa, rad/s</th>
            <th scope="col">{wybrana.iloraz}</th>
          </tr>
        </thead>
        <tbody>
          {ocena.postacie.map((q) => (
            <tr key={q.numer}>
              <th scope="row"><Wzor tex={`\\omega_{${q.numer}} = ${tex4(q.omegaRadNaS)}`} /></th>
              <td>{W4(q.strefaRadNaS.od)} do {W4(q.strefaRadNaS.do)}</td>
              <td>{trzyCyfry(wedlugZrodla(q, wybrana))}, {q.polozenie === 'poza strefą' ? q.polozenie : <b className={css.wStrefie}>{q.polozenie}</b>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Takie granice podają {wybrana.url ? <a className={css.odnosnik} href={wybrana.url} target="_blank" rel="noreferrer">{wybrana.zrodlo}</a> : wybrana.zrodlo}. „Na granicy” znaczy, że siła leży poza wybraną strefą, ale w najszerszej z tych trzech już jest.</p>
    </>
  );
}
