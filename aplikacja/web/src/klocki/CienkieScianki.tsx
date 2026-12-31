import { useMemo } from 'react';
import { najwiekszeCienkoscienneMPa, wSciancePodMomentemMPa, wzorCienkoscienny, type WzorCienkoscienny } from '@strzemie/silnik';
import { tex } from '@strzemie/silnik/zapis';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { mpa } from './liczby.ts';
import { useKlocki } from './stan.ts';
import css from './klocki.module.css';

const wCm = (mm: number): string => tex(mm / 10, 2);

const MOMENT_W_KNCM = 100;

function Zamkniety({ w, Ms }: { w: Extract<WzorCienkoscienny, { rodzaj: 'zamkniety' }>; Ms: number }) {
  return (
    <>
      <p>Wzór Bredta. Ω to pole ograniczone osiami ścianek, a τ jest stałe w poprzek ścianki.</p>
      {w.scianki.map((s) => <Wzor key={s.nazwa} tex={`\\tau_{\\text{${s.nazwa}}} = \\frac{M_s}{2\\,\\Omega\\,g} = \\frac{${tex(MOMENT_W_KNCM * Math.abs(Ms), 1)}}{2 \\cdot ${tex(w.poleMm2 / 100, 2)} \\cdot ${wCm(s.gruboscMm)}} \\cdot 10 = ${tex(wSciancePodMomentemMPa(w.poleMm2, s.gruboscMm, Ms), 2)}\\;\\text{MPa}`} />)}
    </>
  );
}

function Otwarty({ w, Ms }: { w: Extract<WzorCienkoscienny, { rodzaj: 'otwarty' }>; Ms: number }) {
  return (
    <>
      <p>Wzór na przekrój otwarty z cienkich ścianek. Największe τ jest w najgrubszej.</p>
      <Wzor tex={`I_s = \\frac13\\sum h_i\\,g_i^3 = \\frac13\\left(${w.scianki.map((s) => `${wCm(s.dlugoscMm)} \\cdot ${wCm(s.gruboscMm)}^3`).join(' + ')}\\right) = ${tex(w.JMm4 / 1e4, 3)}\\;\\text{cm}^4`} />
      <Wzor tex={`\\tau = \\frac{M_s}{I_s}\\,g_{max} = \\frac{${tex(MOMENT_W_KNCM * Math.abs(Ms), 1)}}{${tex(w.JMm4 / 1e4, 3)}} \\cdot ${wCm(w.najgrubszaMm)} \\cdot 10 = ${tex(najwiekszeCienkoscienneMPa(w, Ms), 2)}\\;\\text{MPa}`} />
    </>
  );
}

export function CienkieScianki() {
  const klocki = useKlocki((s) => s.przekroj.klocki);
  const Ms = useKlocki((s) => s.przekroj.sily.Ms ?? 0);
  const w = useMemo(() => wzorCienkoscienny(klocki), [klocki]);

  if (Ms === 0 || !w) return null;

  return (
    <section className={css.cienkie} aria-label="Skręcanie ze wzoru dla cienkich ścianek">
      <h3>Skręcanie tak jak na zajęciach: {mpa(najwiekszeCienkoscienneMPa(w, Ms))} MPa</h3>
      {w.rodzaj === 'zamkniety' ? <Zamkniety w={w} Ms={Ms} /> : <Otwarty w={w} Ms={Ms} />}
      <p>To przybliżenie. Tabela obok liczy dokładnie, więc na brzegu ścianki i przy narożu daje inną liczbę.</p>
    </section>
  );
}
