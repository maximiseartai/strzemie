/** Jedno zdanie, czy słup wytrzyma, a pod nim dobór prętów. Po kliknięciu w zdanie lista warunków, tak jak w belce. */
import { useEffect, useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ArrowLeft, ChevronDown, Lightbulb } from 'lucide-react';
import type { PropozycjaSlupa, Sprawdzenie } from '@strzemie/silnik';
import { dobierzZbrojenieSlupa } from '@strzemie/uklady';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { liczba, stanWykorzystania, wykorzystanie } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { krotko, nazwaOceny, odpowiedz, oPrecie, warunkiBelki, wymagaZdania } from '../powloka/werdykt.ts';
import { useKrotka } from '../stan/krotka.ts';
import { PowrotDoKonstrukcji } from '../powloka/Odpowiedz.tsx';
import { PanelElementu } from '../powloka/Ostrzezenia.tsx';
import { jestSamymSlupem, useUklad, useZeStropu, zmienUklad } from '../stan/uklad.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import { nazwaPreta, pret } from '../uklad/model.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { opisPretow, zmienZbrojenie } from './model.ts';
import { usePowrot, wrocDoRamy } from './otworz.ts';
import { otworzGrupe, ustawStan, useStanSlupa, type GrupaSlupa } from './stan.ts';
import type { PoliczonySlup, WynikEkranu } from './wynik.ts';
import css from '../powloka/odpowiedz.module.css';
import cssSlupa from './odpowiedz.module.css';

export function nazwaSlupa(u: PoliczonySlup['u'], idPreta: string): string {
  return useUklad.getState().zeStropu?.nazwa ?? (jestSamymSlupem(u) ? 'Słup' : nazwaPreta(u, pret(u, idPreta)));
}

export function Odpowiedz({ w, idPreta }: { w: WynikEkranu; idPreta: string }) {
  return (
    <PanelElementu>
      <PowrotDoKonstrukcji /><Powrot />
      {w.ok ? <Wynik w={w} idPreta={idPreta} /> : (
        <><h1 className={css.zdanie} data-zle>Nie da się policzyć</h1><div role="alert"><ul className={css.bledy}>{w.uwagi.map((q) => <li key={q.tresc}><p><Tekst>{q.tresc}</Tekst></p></li>)}</ul></div></>
      )}
    </PanelElementu>
  );
}

function Powrot() {
  const rama = useUklad((s) => (s.uklad && !jestSamymSlupem(s.uklad) ? s.uklad.nazwa : null));
  const sesja = useUklad((s) => s.sesja);
  const { sesja: czyja, powrot } = usePowrot();
  const skad = czyja === sesja ? powrot : null;
  const nazwa = skad?.nazwa ?? rama;
  return nazwa === null ? null : (
    <div className={css.powrot}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={() => (skad ? skad.wroc(useUklad.getState().uklad!) : wrocDoRamy())}>{nazwa}</Przycisk></div>
  );
}

/** Co zmienić, gdy warunku nie rozwiążą same pręty. */
const DO_ZMIANY: readonly [RegExp, GrupaSlupa, string][] = [[/^slupCzySciana$/, 'ksztalt', 'Zmień kształt'], [/^(otulina|rozstaw|srednicaStrzemion|odcinek|pretyTrzymane)/, 'zbrojenie', 'Zmień strzemiona i otulinę'], [/^scinanie/, 'zbrojenie', 'Zagęść strzemiona']];

/** Czego program w słupie nie sprawdza. */
const nieSprawdzamy = (zPozarem: boolean): string => `Bez rys${zPozarem ? '' : ', pożaru'} i zakotwienia w stopie.`;

function Wynik({ w, idPreta }: { w: PoliczonySlup; idPreta: string }) {
  const { sprawdzenia } = w.s.wynik;
  const nazwa = nazwaSlupa(w.u, idPreta);
  const uwaga = useZeStropu()?.uwaga;
  const { zdanie, przekroczony } = odpowiedz({ sprawdzenia, zapas: w.zapas });
  const tresc = oPrecie(zdanie, nazwa);
  const zle = przekroczony !== null;
  const otwarte = useStanSlupa((s) => s.otwarte === 'warunki');
  const wReku = useUklad((s) => s.gest !== null);
  const [ogloszone, oglos] = useState(tresc);
  if (!wReku && ogloszone !== tresc) oglos(tresc);
  useEffect(() => { useKrotka.setState({ tekst: krotko(tresc.replace(nazwa, 'Belka')), zle }); }, [tresc, nazwa, zle]);
  useEffect(() => () => useKrotka.setState({ tekst: null }), []);
  const inna = przekroczony ? DO_ZMIANY.find(([id]) => id.test(przekroczony.id)) : undefined;
  return (
    <Collapsible.Root open={otwarte} onOpenChange={(o) => otworzGrupe(o ? 'warunki' : null)}>
      <h1 className={css.zdanie} data-zle={zle || undefined}><Collapsible.Trigger>{bezLamania(tresc)}<ChevronDown size={20} aria-label="Pokaż warunki" /></Collapsible.Trigger></h1>
      <p role="status" className="tylko-czytnik">{ogloszone}</p>
      <div className={css.krok} data-krok="">
        {przekroczony ? <p><Tekst>{powod(przekroczony)}</Tekst></p> : null}
        <Przyciski>
          {inna ? <Przycisk znak={ZNAK_GRUPY[inna[1] === 'ksztalt' ? 'przekroj' : 'zbrojenie']} wariant="glowny" onClick={() => otworzGrupe(inna[1])}>{inna[2]}</Przycisk> : null}
          <Przycisk znak={Lightbulb} wariant={zle && !inna ? 'glowny' : 'zwykly'} onClick={() => dobierz(w, idPreta)}>Dobierz pręty</Przycisk>
        </Przyciski>
        <Dobor idPreta={idPreta} />
      </div>
      <p className={css.zRamy} data-krok="">{uwaga ? `${uwaga} ` : ''}{w.przyklad ? 'Pręty są przykładowe. ' : ''}{nieSprawdzamy(w.e.odpornosc !== undefined)}</p>
      <Collapsible.Panel className={css.warunki}><Warunki sprawdzenia={sprawdzenia} zapas={w.zapas.mnoznik} /></Collapsible.Panel>
    </Collapsible.Root>
  );
}
/** „15-krotny” nie dzieli się na dwa wiersze. */
const bezLamania = (t: string): string => t.replace('-krotny', '\u2060-\u2060krotny');
/** Pierwsze zdanie silnika mówi, co jest nie tak. Rada stoi na przycisku. */
const powod = (s: Sprawdzenie): string => `${s.opis.split('. ')[0]!.replace(/\.$/, '')}.`;

function dobierz(w: PoliczonySlup, idPreta: string): void {
  const { propozycje, uwaga } = dobierzZbrojenieSlupa(w.s);
  if (propozycje.length === 0) return ustawStan({ dobor: { po: useUklad.getState().uklad!, uwaga: uwaga ?? 'Nic nie pasuje.' } });
  wez(propozycje, 0, idPreta);
}
function wez(propozycje: readonly PropozycjaSlupa[], ktora: number, idPreta: string): void {
  zmienUklad((u) => zmienZbrojenie(u, idPreta, () => propozycje[ktora]!.zbrojenie));
  ustawStan({ dobor: { po: useUklad.getState().uklad!, propozycje, wzieta: ktora } });
}

const POWOD = { najmniejStali: 'najmniej stali', najmniejPretow: 'najmniej prętów' } as const;
/** Co dobór wstawił i co jeszcze można wziąć. Znika po pierwszej zmianie słupa, bo wtedy dotyczyłoby innego. */
function Dobor({ idPreta }: { idPreta: string }) {
  const dobor = useStanSlupa((s) => s.dobor);
  const uklad = useUklad((s) => s.uklad);
  if (!dobor || dobor.po !== uklad) return null;
  if ('uwaga' in dobor) return <p>{dobor.uwaga}</p>;
  if (dobor.propozycje.length === 1) return <p>Wstawione {opis(dobor.propozycje[0]!)}, {POWOD.najmniejStali}.</p>;
  return (
    <div className={cssSlupa.dobor} role="group" aria-label="Zbrojenie do wyboru">
      {dobor.propozycje.map((p, i) => <button key={p.powod} type="button" aria-pressed={i === dobor.wzieta} onClick={() => wez(dobor.propozycje, i, idPreta)}><b>{opis(p)}</b><small>{POWOD[p.powod]}, {liczba(p.As / 100, 'pole')} cm²</small></button>)}
    </div>
  );
}
const opis = (p: PropozycjaSlupa): string => opisPretow(p.zbrojenie.prety);

function Warunki({ sprawdzenia, zapas }: { sprawdzenia: readonly Sprawdzenie[]; zapas: number }) {
  return (
    <>
      {zapas >= 1 && Number.isFinite(zapas) ? <p className={css.zapas}>Wszystkie siły mogą naraz wzrosnąć o {wykorzystanie(zapas - 1)}. Imperfekcja i drugi rząd rosną wtedy razem z nimi.</p> : null}
      <ul className={css.lista}>
        {warunkiBelki(sprawdzenia).map((s) => (
          <li key={s.id}>
            <button type="button" data-stan={s.status === 'przekroczone' ? 'zle' : stanWykorzystania(s.wytezenie)} onClick={() => pokazObliczenia(s.id)}>
              <span>{s.nazwa}</span>
              <span className={css.procent}>{wykorzystanie(s.wytezenie)}<span className="tylko-czytnik">, {nazwaOceny(s)}</span></span>
              <span className={css.miara}><span style={{ transform: `scaleX(${Math.min(Math.max(s.wytezenie, 0), 1)})` }} /></span>
            </button>
            {wymagaZdania(s) && s.status !== 'przekroczone' ? <div className={css.szczegoly}><p><Tekst>{s.opis}</Tekst></p></div> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
