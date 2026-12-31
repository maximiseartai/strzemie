/** Lewy pasek stopy: jedno zdanie, lista warunków, dobór i dane. */
import { useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ArrowLeft, ChevronDown, ScanSearch } from 'lucide-react';
import type { Sprawdzenie } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { stanWykorzystania, wykorzystanie } from '../format.ts';
import { PowrotDoKonstrukcji } from '../powloka/Odpowiedz.tsx';
import { PanelElementu } from '../powloka/Ostrzezenia.tsx';
import { nazwaOceny } from '../powloka/werdykt.ts';
import { useUklad, useZeStropu, zmienUklad } from '../stan/uklad.ts';
import { pokazObliczenia, useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { DaneStopy } from './Dane.tsx';
import { dobierz } from './dobor.ts';
import { otworzGrupe } from './klawisze.ts';
import { policzona, stopaZ, zmienElement } from './model.ts';
import { wymiary } from './opis.ts';
import { wroc } from './otworz.ts';
import { naLiscie, odpowiedz, przekroczone } from './slowa.ts';
import { useStopa } from './stan.ts';
import { Ostrzezenia } from './Uwagi.tsx';
import css from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';

export function Kolumna({ telefon }: { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const otwarte = useStopa((s) => s.otwarte);
  const naBryle = useWidok((s) => s.widok === '3d');
  // Na telefonie pod rysunkiem jest jedno miejsce. Zajmuje je lista warunków albo dane, a przy dokumencie dane czekają, aż ktoś je otworzy.
  const bezDanych = telefon && (otwarte === 'warunki' || (!naBryle && otwarte === null));
  return (
    <>
      <Odpowiedz u={u} />
      {bezDanych ? null : (
        <section className={cssPaska.pasek} aria-label="Dane stopy">
          {telefon && otwarte !== null ? null : <Dobor u={u} />}
          <DaneStopy u={u} />
        </section>
      )}
    </>
  );
}

function Odpowiedz({ u }: { u: Uklad }) {
  const r = policzona(u);
  const { zdanie, pod, zle, blad } = odpowiedz(r);
  const otwarte = useStopa((s) => s.otwarte === 'warunki');
  const zRamy = useUklad((s) => (s.stopa !== null ? s.uklad!.nazwa : null));
  const powrot = useStopa((s) => s.powrot?.nazwa) ?? zRamy;
  const zeStropu = useZeStropu();
  // Czytnik słyszy wynik po zakończeniu ruchu, a nie w każdej klatce.
  const wRuchu = useUklad((s) => s.gest !== null);
  const [ogloszone, oglos] = useState(zdanie);
  if (!wRuchu && ogloszone !== zdanie) oglos(zdanie);
  return (
    <PanelElementu>
      <PowrotDoKonstrukcji />
      {powrot ? <div className={css.powrot}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={() => void wroc()}>{powrot}</Przycisk></div> : null}
      <Collapsible.Root open={otwarte && !blad} onOpenChange={(o) => otworzGrupe(o ? 'warunki' : null)}>
        <div className={cssPaska.zdania}>
          <h1 className={css.zdanie} data-zle={zle !== null || blad || undefined}>
            {blad ? zdanie : <Collapsible.Trigger>{zdanie}<ChevronDown size={20} aria-label="Pokaż warunki" /></Collapsible.Trigger>}
          </h1>
          <p className={cssPaska.podZdaniem}>{[pod, zeStropu?.uwaga, zeStropu?.przyklad(u) ? 'Pręty są przykładowe.' : ''].filter(Boolean).join(' ')}</p>
        </div>
        <p role="status" className="tylko-czytnik">{ogloszone}</p>
        {r.ok ? <Ostrzezenia uwagi={r.wynik.uwagi} /> : null}
        {r.ok ? <Collapsible.Panel className={css.warunki}><Warunki sprawdzenia={r.wynik.sprawdzenia} /></Collapsible.Panel> : null}
      </Collapsible.Root>
    </PanelElementu>
  );
}

function Warunki({ sprawdzenia }: { sprawdzenia: readonly Sprawdzenie[] }) {
  const zle = przekroczone(sprawdzenia);
  return (
    <ul className={css.lista}>
      {[...zle, ...naLiscie(sprawdzenia).filter((s) => !zle.includes(s))].map((s) => (
        <li key={s.id}>
          <button type="button" data-stan={s.status === 'przekroczone' ? 'zle' : stanWykorzystania(s.wytezenie)} onClick={() => { otworzGrupe(null); pokazObliczenia(s.id); }}>
            <span>{s.nazwa}</span>
            <span className={css.procent}>{wykorzystanie(s.wytezenie)}<span className="tylko-czytnik">, {nazwaOceny(s)}</span></span>
            <span className={css.miara}><span style={{ transform: `scaleX(${Math.min(Math.max(Number.isFinite(s.wytezenie) ? s.wytezenie : 1, 0), 1)})` }} /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Jeden następny krok. Ciemny jest wtedy, gdy stopa czegoś nie spełnia. */
function Dobor({ u }: { u: Uklad }) {
  const r = policzona(u);
  const [szuka, ustawSzuka] = useState(false);
  const [zdanie, ustawZdanie] = useState<{ u: Uklad; tekst: string } | null>(null);
  const zeStropu = useZeStropu();
  if (!r.ok) return null;
  const szukaj = async () => {
    ustawSzuka(true);
    const w = await dobierz(r.dane);
    ustawSzuka(false);
    // Kto w tym czasie coś zmienił, pyta już o inną stopę.
    if (useUklad.getState().uklad !== u) return;
    if (!w.ok) return ustawZdanie({ u, tekst: w.powod });
    const { slup: _, ...bryla } = w.stopa;
    const nowa = { ...stopaZ(u).stopa, ...bryla };
    const taSama = JSON.stringify(nowa) === JSON.stringify(stopaZ(u).stopa);
    // Kto dobrał, ten wybrał, także wtedy, gdy wyszło dokładnie to, co stało tu na początek.
    if (!taSama || zeStropu?.przyklad(u)) zmienUklad((q) => zmienElement(q, { stopa: nowa }));
    ustawZdanie({ u: useUklad.getState().uklad!, tekst: taSama ? 'Mniejsza nie spełni warunków.' : `Było ${wymiary(stopaZ(u).stopa)}.` });
  };
  return (
    <div className={cssPaska.krok} data-krok="">
      <Przycisk znak={ScanSearch} wariant={przekroczone(r.wynik.sprawdzenia).length > 0 ? 'glowny' : 'zwykly'} disabled={szuka} onClick={() => void szukaj()}>Dobierz najmniejszą</Przycisk>
      <p role="status" className={zdanie?.u === u ? cssPaska.dopisek : 'tylko-czytnik'}>{zdanie?.u === u ? zdanie.tekst : ''}</p>
    </div>
  );
}
