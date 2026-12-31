import { useMemo } from 'react';
import { katSkrecenia, type PrzekrojKlockow } from '@strzemie/silnik';
import { Tok } from '../obliczenia/Slad.tsx';
import { zapiszWynik } from '../obliczenia/zapis.ts';
import { PoleLiczbowe } from '../ui/index.tsx';
import { useKlocki, zakonczGest, zmien } from './stan.ts';
import css from './klocki.module.css';

const DLUGOSC_NA_POCZATEK_M = 1;

export function KatSkreceniaPreta({ p }: { p: PrzekrojKlockow }) {
  const { sily: { Ms = 0 }, material: { E, nu }, dlugoscSkrecanaM } = useKlocki((s) => s.przekroj);
  const dlugoscPreta = useKlocki((s) => s.pret?.dlugoscM);
  const l = dlugoscSkrecanaM ?? dlugoscPreta ?? DLUGOSC_NA_POCZATEK_M;
  const kat = useMemo(() => (Ms === 0 ? null : katSkrecenia(p, Ms, { E, nu }, l)), [p, Ms, E, nu, l]);

  if (!kat) return null;

  return (
    <section className={css.cienkie} aria-label="Kąt skręcenia">
      <h3>Koniec pręta obróci się o {zapiszWynik(kat.calyRad, 'rad')}</h3>
      <div className={css.grupa}>
        <PoleLiczbowe etykieta="Długość pręta" jednostka="m" wartosc={l} krok={0.1} min={0.01} max={1000} miejsca={3} onKoniec={zakonczGest} onZmiana={(v) => zmien((q) => ({ ...q, dlugoscSkrecanaM: v }), 'dlugoscSkrecana')} />
      </div>
      <Tok kroki={kat.kroki} nauka={false} />
    </section>
  );
}
