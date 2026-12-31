/** Wybrana belka: wymiary, pręty, cena i zdanie silnika. Jeden ciemny przycisk wstawia ją do programu. */
import { useEffect, useState, type ReactNode } from 'react';
import { Check, CircleCheck, FilterX } from 'lucide-react';
import type { Projekt } from '@strzemie/silnik';
import { wykorzystanie, zapis } from '../format.ts';
import { zastosuj } from '../prety/zastosuj.ts';
import { poPorazce } from '../stan/porazka.ts';
import { useWidok } from '../stan/widok.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import { KRESKA, Przycisk } from '../ui/index.tsx';
import { ocenaWariantu, type Ustalone } from './praca.ts';
import { naProjekt } from '@strzemie/edycja/znajdz/projekt';
import { klasa, wymiary, zbrojenie } from './slowa.ts';
import { BEZ_OGRANICZEN, useZnajdz, type Kryterium } from './stan.ts';
import { wymien } from '@strzemie/edycja/znajdz/z-belki';
import type { Punkt } from '@strzemie/edycja/znajdz/wybor';
import css from './znajdz.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const PIERWSZA: Record<Kryterium, string> = { koszt: 'Najtańsza belka', stal: 'Najmniej stali', wysokosc: 'Najniższa belka' };

const NIEUDANE = { przeglad: 'Przegląd belek się nie udał.', silnik: 'Silnik nie sprawdził tych belek.' } as const;

interface Props {
  ustalone: Ustalone | null;
  nieudane: { readonly co: keyof typeof NIEUDANE; readonly powod: PowodPorazki } | null;
  /** Czy ta odpowiedź dotyczy liczb, które stoją teraz w polach. Przez ułamek sekundy po zmianie jeszcze nie. */
  aktualna: boolean;
  /** Najniższa belka, która wystarcza, także spoza ograniczeń, mm. null = żadna. */
  najnizsza: number | null;
}

export default function Odpowiedz({ ustalone, nieudane, aktualna, najnizsza }: Props) {
  if (nieudane) return <Odpowiada tekst="Nie udało się znaleźć belki" zle tytul="Nie udało się znaleźć belki"><p>{NIEUDANE[nieudane.co]} {poPorazce(nieudane.powod, 'Zmień którąś wartość, a program spróbuje jeszcze raz.')}</p></Odpowiada>;

  if (!ustalone) return <section className={css.odpowiedz} aria-label="Odpowiedź" />;
  const { wybrana, wskazany, kryterium, przeglad: { zlecenie } } = ustalone;
  if (!wybrana) return <Zadna najnizsza={najnizsza} L={zlecenie.zadanie.L / 1000} />;
  const { przekroczone, najblizej, koszt, stal } = wymagane(ocenaWariantu(wybrana.wariant), 'ocena wariantu');
  const dobra = przekroczone.length === 0;
  const naglowek = `${!dobra ? 'Silnik odrzuca' : wskazany ? 'Wybrana belka' : PIERWSZA[kryterium]} ${wymiary(wybrana)}`;
  return (
    <Odpowiada tekst={naglowek} zle={!dobra} tytul={<>{naglowek.slice(0, -wymiary(wybrana).length)}<span className={css.liczba}>{wymiary(wybrana)}</span></>}>
      {dobra ? <p className={css.koszt}>{zapis(koszt, 0)} zł, {zapis(stal, 0)} kg stali</p> : null}
      <p>{klasa(wybrana.fck)}, {zbrojenie(wybrana.wariant)}</p>
      {dobra ? (
        <>
          <p className={css.potwierdza}><CircleCheck size={20} strokeWidth={KRESKA} aria-hidden /><span>Silnik potwierdza. {najblizej.nazwa.split(',')[0]} {wykorzystanie(najblizej.wytezenie)}.</span></p>
          <Wez aktualna={aktualna} onWez={() => wez(naProjekt(zlecenie, wybrana.wariant), wybrana)} />
        </>
      ) : <p>Nie spełnia: {wymien(przekroczone.map((n) => n.charAt(0).toLocaleLowerCase('pl') + n.slice(1)))}.</p>}
    </Odpowiada>
  );
}

/** Kliknięcie zaraz po zmianie liczby czeka na belkę dla tej liczby, a nie bierze poprzedniej. */
function Wez({ aktualna, onWez }: { aktualna: boolean; onWez: () => void }) {
  const [czeka, czekaj] = useState(false);
  useEffect(() => { if (czeka && aktualna) onWez(); }, [czeka, aktualna]);
  return <Przycisk znak={Check} wariant="glowny" onClick={() => czekaj(true)}>Weź tę belkę</Przycisk>;
}

function Zadna({ najnizsza, L }: { najnizsza: number | null; L: number }) {
  return (
    <Odpowiada tekst="Żadna belka nie wystarcza" zle tytul="Żadna belka nie wystarcza">
      {najnizsza === null ? <p>Nawet {wymiary(BEZ_OGRANICZEN)} nie uniesie tego na {zapis(L, 2)} m.</p> : (
        <>
          <p>Najniższa, która wystarcza bez ograniczeń, ma {najnizsza} mm wysokości.</p>
          <Przycisk znak={FilterX} onClick={() => useZnajdz.setState({ ograniczenia: BEZ_OGRANICZEN })}>Zdejmij ograniczenia</Przycisk>
        </>
      )}
    </Odpowiada>
  );
}

/** Podczas ciągnięcia belka zmienia się kilka razy na sekundę. Czytnik ekranu dostaje dopiero tę, na której ktoś się zatrzymał. */
const ZATRZYMANIE_MS = 600;

function Odpowiada({ tekst, tytul, zle, children }: { tekst: string; tytul: ReactNode; zle: boolean; children: ReactNode }) {
  const [ogloszony, oglos] = useState('');
  useEffect(() => {
    const zegar = setTimeout(() => oglos(tekst), ZATRZYMANIE_MS);
    return () => clearTimeout(zegar);
  }, [tekst]);
  return (
    <section className={css.odpowiedz} aria-label="Odpowiedź">
      <p role="status" className="tylko-czytnik">{ogloszony}</p>
      <h1 className={css.zdanie} data-zle={zle || undefined}>{tytul}</h1>
      <div className={css.powod}>{children}</div>
    </section>
  );
}

/** Belka trafia do programu jako jedna zmiana, więc cofnięcie przywraca poprzednią. */
function wez(projekt: Projekt, p: Punkt): void {
  zastosuj(() => projekt, `Wstawiono belkę ${wymiary(p)}`);
  useWidok.setState({ strona: 'belka', widok: '3d', zaznaczenie: null, x: null, xPrzypiety: null });
}
