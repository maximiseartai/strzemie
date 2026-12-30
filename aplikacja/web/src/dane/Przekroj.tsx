import type { ReactNode } from 'react';
import type { Projekt, Przekroj as TPrzekroj } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { Segmenty } from '../ui/index.tsx';
import { edytuj, zmienKsztalt, zmienRaz } from './edycja.ts';
import { Pole } from './pola.tsx';
import css from './dane.module.css';

const KSZTALTY = [{ wartosc: 'prostokat', etykieta: 'Prostokąt' }, { wartosc: 'teowy', etykieta: 'Teowy' }] as const;
const POLKI = [{ wartosc: 'gora', etykieta: 'Półka górą' }, { wartosc: 'dol', etykieta: 'Półka dołem' }] as const;

const zPrzekrojem = (przekroj: TPrzekroj) => (p: Projekt): Projekt => ({ ...p, przekroj });

export default function Przekroj() {
  const s = useProjekt((st) => st.projekt.przekroj);
  const pole = (nazwa: ReactNode, klucz: string, wartosc: number, min: number, max: number, zmiana: (v: number) => TPrzekroj) => (
    <Pole
      key={klucz} nazwa={nazwa} jednostka="mm" wartosc={wartosc} miejsca={0} krok={10} min={min} max={max}
      uwagi={`przekroj.${klucz}`} onZmiana={(v) => edytuj(`przekroj:${klucz}`, zPrzekrojem(zmiana(v)))}
    />
  );
  return (
    <>
      <div className={css.segmenty}>
        <Segmenty nazwa="Kształt przekroju" wartosc={s.ksztalt as (typeof KSZTALTY)[number]['wartosc']} opcje={KSZTALTY} onZmiana={(k) => zmienRaz((p) => ({ ...p, przekroj: zmienKsztalt(p.przekroj, k) }))} />
      </div>
      {s.ksztalt === 'prostokat' ? (
        <>
          {pole(<>Szerokość <i>b</i></>, 'b', s.b, 100, 3000, (b) => ({ ...s, b }))}
          {pole(<>Wysokość <i>h</i></>, 'h', s.h, 100, 3000, (h) => ({ ...s, h }))}
        </>
      ) : s.ksztalt === 'teowy' ? (
        <>
          <div className={css.segmenty}>
            <Segmenty nazwa="Położenie półki" wartosc={s.polka} opcje={POLKI} onZmiana={(polka) => zmienRaz(zPrzekrojem({ ...s, polka }))} />
          </div>
          {pole(<>Środnik <i>b</i><sub>w</sub></>, 'bw', s.bw, 100, 3000, (bw) => ({ ...s, bw, bf: Math.max(s.bf, bw) }))}
          {pole(<>Wysokość <i>h</i></>, 'h', s.h, 100, 3000, (h) => ({ ...s, h, hf: Math.min(s.hf, h - 50) }))}
          {pole(<>Półka <i>b</i><sub>eff</sub></>, 'bf', s.bf, s.bw, 6000, (bf) => ({ ...s, bf }))}
          {pole(<>Grubość <i>h</i><sub>f</sub></>, 'hf', s.hf, 40, s.h - 50, (hf) => ({ ...s, hf }))}
        </>
      ) : null}
    </>
  );
}
