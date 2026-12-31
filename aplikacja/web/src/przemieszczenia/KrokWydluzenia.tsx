import { useState } from 'react';
import type { Rachunek, Uklad } from '@strzemie/uklady';
import { tex4, wPunkcie, wydluzeniePretaOkraglego } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { PoleLiczbowe, Wybor } from '../ui/index.tsx';
import type { KrokMetody } from './Krok.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const PRET_NA_POCZATEK = { srednicaMm: 12, EGPa: 205 };

export const krokWydluzenia = (uklad: Uklad, rachunek: Rachunek): KrokMetody => ({ id: 'wydluzenie', tytul: 'Naprężenie i wydłużenie pręta', tresc: <Wydluzenie uklad={uklad} rachunek={rachunek} /> });

function Wydluzenie({ uklad, rachunek }: { uklad: Uklad; rachunek: Rachunek }) {
  const wybrany = usePrzemieszczenia((s) => s.pretRittera);
  const [{ srednicaMm, EGPa }, ustawPret] = useState(PRET_NA_POCZATEK);
  const sily = uklad.prety.map((_, nr) => wPunkcie(rachunek, nr, 'N', 0));
  const najmocniejszy = sily.reduce((naj, N, i) => (Math.abs(N) > Math.abs(wymagane(sily[naj], 'siły pręta')) + 1e-9 ? i : naj), 0);
  const wskazany = uklad.prety.findIndex((p) => p.id === wybrany);
  const nr = wskazany === -1 ? najmocniejszy : wskazany;
  const [NkN, dlugoscM] = [wymagane(sily[nr], 'siły pręta'), wymagane(rachunek.wynik.model.prety[nr], 'pręt').L];
  const { poleCm2, naprezenieMPa, wydluzenieMm } = wydluzeniePretaOkraglego({ NkN, dlugoscM, srednicaMm, EGPa });

  return (
    <>
      <div className={css.danePreta}>
        <Wybor nazwa="Pręt do wydłużenia" wartosc={wymagane(uklad.prety[nr], 'pręt').id} opcje={uklad.prety.map((p) => ({ wartosc: p.id, etykieta: `Pręt ${p.id}` }))} onZmiana={(pretRittera) => ustaw({ pretRittera })} />
        <PoleLiczbowe etykieta="Średnica pręta" jednostka="mm" krok={1} min={1} max={1000} miejsca={1} wartosc={srednicaMm} onZmiana={(v) => ustawPret({ srednicaMm: v, EGPa })} />
        <PoleLiczbowe etykieta="Sprężystość E" jednostka="GPa" krok={5} min={0.1} max={10_000} miejsca={2} wartosc={EGPa} onZmiana={(v) => ustawPret({ srednicaMm, EGPa: v })} />
      </div>
      <Wzor tex={`A = \\frac{\\pi d^2}{4} = \\frac{\\pi \\cdot ${tex4(srednicaMm / 10)}^2}{4} = ${tex4(poleCm2)}\\;\\text{cm}^2`} />
      <Wzor tex={`\\sigma = \\frac{N}{A} = 10 \\cdot \\frac{${tex4(NkN)}}{${tex4(poleCm2)}} = ${tex4(naprezenieMPa)}\\;\\text{MPa}`} />
      <Wzor tex={`\\Delta l = \\frac{N\\,l}{E A} = \\frac{\\sigma\\,l}{E} = \\frac{${tex4(naprezenieMPa)} \\cdot ${tex4(dlugoscM)}}{${tex4(EGPa)}} = ${tex4(wydluzenieMm)}\\;\\text{mm}`} />
      <p>{NkN < 0 ? 'Minus oznacza ściskanie: pręt się skraca, a przy smukłym pręcie trzeba jeszcze sprawdzić wyboczenie.' : 'Plus oznacza rozciąganie, czyli pręt się wydłuża.'} Pręt jest pełny i okrągły.</p>
    </>
  );
}
