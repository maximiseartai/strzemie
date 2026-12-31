import { LocateFixed, RotateCcw } from 'lucide-react';
import type { SilyKlockow } from '@strzemie/silnik';
import { PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { useKlocki, zakonczGest } from './stan.ts';
import css from './klocki.module.css';

const KLUCZE = ['N', 'M', 'Mbok', 'V', 'Vbok', 'Ms'] as const satisfies readonly (keyof SilyKlockow)[];

const teSame = (a: SilyKlockow, b: SilyKlockow): boolean => KLUCZE.every((k) => (a[k] ?? 0) === (b[k] ?? 0));

export function ZPreta() {
  const pret = useKlocki((s) => s.pret);
  const sily = useKlocki((s) => s.przekroj.sily);

  if (!pret) return null;
  const { nazwa, od, dlugoscM, xM, skad, jestNajgorsze, wMiejscu } = pret;
  const zmienione = !teSame(sily, pret.sily);

  return (
    <fieldset className={css.grupa}>
      <legend>{nazwa}</legend>
      <PoleLiczbowe etykieta={`Od węzła ${od}`} jednostka="m" wartosc={xM} krok={0.1} miejsca={3} min={0} max={dlugoscM} onKoniec={zakonczGest} onZmiana={wMiejscu} />
      <p>{zmienione ? 'Siły zmienione ręcznie, inne niż w pręcie.' : `${jestNajgorsze ? 'Tu naprężenie jest w tym pręcie największe. ' : ''}${skad}`}</p>
      <p>To same naprężenia, bez wyboczenia i zwichrzenia.</p>
      {jestNajgorsze && !zmienione ? null : (
        <Przyciski>
          {zmienione ? <Przycisk znak={RotateCcw} onClick={() => wMiejscu(jestNajgorsze ? null : xM)}>Siły z pręta</Przycisk> : null}
          {jestNajgorsze ? null : <Przycisk znak={LocateFixed} onClick={() => wMiejscu(null)}>Największe naprężenie</Przycisk>}
        </Przyciski>
      )}
    </fieldset>
  );
}
