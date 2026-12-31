import { useDeferredValue, useState } from 'react';
import { ChevronDown, Replace } from 'lucide-react';
import type { Sprawdzenie } from '@strzemie/silnik';
import { elementStalowy, najlzejszyProfil, NAJWIECEJ_STEZEN, rozstawStezeniaRowno, ustawKtoTrzyma, ustawProfilBelki, type PoliczonaStal } from '@strzemie/edycja/belka-stalowa';
import { ZASTRZEZENIE_BELKI_STALOWEJ } from '@strzemie/edycja/zastrzezenia';
import { opisPretaStalowego, type BelkaStalowaUkladu, type Uklad, type WynikBelkiStropowej } from '@strzemie/uklady';
import { stanWykorzystania, zapis } from '../format.ts';
import { PanelElementu } from '../powloka/Ostrzezenia.tsx';
import { WierszWarunku } from '../powloka/WierszWarunku.tsx';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import { PoleUkladu } from '../uklad/Pola.tsx';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import { DaneBelki } from './Dane.tsx';
import { otworzGrupe } from './klawisze.ts';
import { masaNaMetr, odpowiedzStali, odpowiedzZeSkrotu } from './slowa.ts';
import { useStal } from './stan.ts';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';
import css from './stal.module.css';

const KTO_TRZYMA = [{ wartosc: 'nikt', etykieta: 'Nic' }, { wartosc: 'belki', etykieta: 'Belki' }, { wartosc: 'plyta', etykieta: 'Płyta' }] as const;

interface BelkaNaEkranie {
  u: Uklad;
  w: WynikBelkiStropowej;
}

export function Odpowiedz({ u, w }: BelkaNaEkranie) {
  return (
    <PanelElementu>
      {w.ok ? <ZdanieZWarunkami b={w} /> : <BezOdpowiedzi powod={w.uwagi.map((q) => q.tresc).join(' ')} />}
      <KtoTrzyma u={u} />
    </PanelElementu>
  );
}

export function Dane({ u, w }: BelkaNaEkranie) {
  return (
    <section className={cssPaska.pasek} aria-label="Dane belki">
      {w.ok ? <Dobor b={w} /> : null}
      <DaneBelki u={u} />
    </section>
  );
}

function BezOdpowiedzi({ powod }: { powod: string }) {
  return (
    <>
      <h1 className={cssOdpowiedzi.zdanie}>Belka czeka na obciążenie</h1>
      <p className={cssPaska.podZdaniem} role="status">{powod}</p>
    </>
  );
}

export function ZdanieZWarunkami({ b, nazwa = opisPretaStalowego(b).przekroj.nazwa }: { b: PoliczonaStal; nazwa?: string }) {
  const { zdanie, przekroczony } = odpowiedzZeSkrotu(b, nazwa);
  const otwarte = useStal((s) => s.otwarte === 'warunki');
  const wRuchu = useUklad((s) => s.gest !== null);
  const [ogloszone, oglos] = useState(zdanie);

  if (!wRuchu && ogloszone !== zdanie) oglos(zdanie);

  return (
    <Zwijane.Calosc open={otwarte} onOpenChange={(tak) => otworzGrupe(tak ? 'warunki' : null)}>
      <h1 className={cssOdpowiedzi.zdanie} data-zle={przekroczony !== null || undefined}>
        <Zwijane.Naglowek>{zdanie}<ChevronDown size={20} aria-label="Pokaż warunki" /></Zwijane.Naglowek>
      </h1>
      <p role="status" className="tylko-czytnik">{ogloszone}</p>
      <Zwijane.Tresc>
        <Warunki sprawdzenia={b.sprawdzenia} />
        <p className={css.zakres}>{ZASTRZEZENIE_BELKI_STALOWEJ}</p>
      </Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

function Warunki({ sprawdzenia }: { sprawdzenia: readonly Sprawdzenie[] }) {
  const odNajgorszego = sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && (s.grupa !== 'konstrukcja' || s.status === 'przekroczone')).toSorted((a, b) => b.wytezenie - a.wytezenie);

  return (
    <ul className={cssOdpowiedzi.lista}>
      {odNajgorszego.map((s) => (
        <li key={s.id}><WierszWarunku s={s} stan={s.status === 'przekroczone' ? 'zle' : stanWykorzystania(s.wytezenie)} onClick={() => { otworzGrupe(null); pokazObliczenia(s.id); }} /></li>
      ))}
    </ul>
  );
}

function KtoTrzyma({ u }: { u: Uklad }) {
  const pas = elementStalowy(u).gornyPas;

  return (
    <div className={css.pytanie}>
      <h2>Kto trzyma górny pas?</h2>
      <Segmenty nazwa="Kto trzyma górny pas" wartosc={pas.trzyma} opcje={KTO_TRZYMA} onZmiana={(kto) => zmienUklad((q) => ustawKtoTrzyma(q, kto))} />
      <div className={css.trzyma}>
        {pas.trzyma === 'belki' ? <PoleUkladu nazwa="Ile belek" jednostka="" krok={1} miejsca={0} min={1} max={NAJWIECEJ_STEZEN} wartosc={pas.czescDlugosci.length} zmien={rozstawStezeniaRowno} /> : <p>{pas.trzyma === 'nikt' ? 'Strop tylko leży na belce, więc pas może uciec w bok.' : 'Płyta jest przytwierdzona do pasa, więc nie ma dokąd uciec.'}</p>}
      </div>
    </div>
  );
}

function Dobor({ b }: { b: BelkaStalowaUkladu }) {
  const { wybrany } = najlzejszyProfil(useDeferredValue(b));
  const teraz = b.belka.przekroj;

  if (!wybrany) return <div className={css.krok}><p>Nie wystarczy żaden profil IPE, HEA ani HEB.</p></div>;
  const { przekroj } = wybrany;

  if (przekroj.nazwa === teraz.nazwa) return <div className={css.krok}><p>Lżejszy profil nie wystarczy.</p></div>;

  return (
    <div className={css.krok} data-krok="">
      <Przycisk znak={Replace} wariant={odpowiedzStali(b).przekroczony ? 'glowny' : 'zwykly'} onClick={() => zmienUklad((q) => ustawProfilBelki(q, przekroj.nazwa))}>{`Weź ${przekroj.nazwa}`}</Przycisk>
      <p>{zapis(masaNaMetr(przekroj), 0)} zamiast {zapis(masaNaMetr(teraz), 0)}{'\u202f'}kg/m</p>
    </div>
  );
}
