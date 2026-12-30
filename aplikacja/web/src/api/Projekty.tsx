/** Okno projektów: lista z serwera, zapis i pliki. */
import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Trash2, X } from 'lucide-react';
import { Galeria } from '../przyklady/index.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import type { WpisListy } from './klient.ts';
import {
  odswiezListe, otworzPlik, otworzPrzyklad, otworzZapisany, useZapis, usunZListy, zamknijOkno, zapiszDoPliku, zapiszJako,
} from './zapis.ts';
import css from './okno.module.css';

export function Projekty() {
  const okno = useZapis((s) => s.okno);
  return (
    <Dialog.Root open={okno !== null} onOpenChange={(o) => { if (!o) zamknijOkno(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Okno okno={okno} />
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Okno({ okno }: { okno: 'projekty' | 'przyklady' | null }) {
  // Podczas zamykania okno pokazuje to, co przed chwilą, zamiast na mgnienie zmienić treść.
  const [widoczne, zapamietaj] = useState(okno);
  if (okno !== null && okno !== widoczne) zapamietaj(okno);
  const przyklady = widoczne === 'przyklady';
  const projekt = useProjekt((s) => s.projekt);
  // Fokus na oknie, a nie na pierwszej rzeczy w nim, bo tam od razu wyskakiwałby jej dymek.
  const ramka = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Popup ref={ramka} initialFocus={ramka} className={css.okno} data-szerokie={przyklady || undefined}>
      <div className={css.naglowek}>
        <Dialog.Title>{przyklady ? 'Przykładowe belki' : 'Projekty'}</Dialog.Title>
        <Dialog.Close render={<Przycisk data-ikona="" aria-label="Zamknij"><X size={16} aria-hidden /></Przycisk>} />
      </div>
      {przyklady ? <Galeria otwarty={projekt} onWybierz={(p) => void otworzPrzyklad(p)} /> : <><Lista /><Pliki /></>}
    </Dialog.Popup>
  );
}

/** Kopia pod nową nazwą. Zwykły zapis dzieje się sam. */
function Kopia({ onKoniec }: { onKoniec: () => void }) {
  const [nazwa, ustaw] = useState(() => `${useProjekt.getState().projekt.nazwa.slice(0, 110)} (kopia)`);
  const zapisz = async (e: FormEvent) => {
    e.preventDefault();
    if (nazwa.trim() === '') return;
    if (!await zapiszJako(nazwa.trim())) return;
    void odswiezListe();
    onKoniec();
  };
  return (
    <form className={css.kopia} onSubmit={zapisz}>
      <input
        className={css.pole} aria-label="Nazwa kopii" value={nazwa} maxLength={120} autoFocus autoComplete="off"
        onFocus={(e) => e.currentTarget.select()} onChange={(e) => ustaw(e.target.value)}
      />
      <Przycisk type="submit" wariant="glowny" disabled={nazwa.trim() === ''}>Zapisz kopię</Przycisk>
      <Przycisk onClick={onKoniec}>Anuluj</Przycisk>
    </form>
  );
}

function Lista() {
  const lista = useZapis((s) => s.lista);
  const brakSerwera = useZapis((s) => s.brakSerwera);
  const otwarty = useProjekt((s) => s.zrodlo?.id);
  if (brakSerwera) {
    return (
      <div className={css.pusto}>
        <Pusto przyciski={<Przycisk onClick={() => void odswiezListe()}>Sprawdź ponownie</Przycisk>}>Serwer nie odpowiada. Ta belka zostaje w przeglądarce, możesz też zapisać ją do pliku.</Pusto>
      </div>
    );
  }
  if (lista === null) return <div className={css.pusto} aria-busy="true" />;
  if (lista.length === 0) {
    return <div className={css.pusto}><Pusto>Belka zapisze się tu sama po pierwszej zmianie.</Pusto></div>;
  }
  return (
    <ul className={css.lista}>
      {lista.map((w) => <Wiersz key={w.id} w={w} otwarty={w.id === otwarty} />)}
    </ul>
  );
}

function Wiersz({ w, otwarty }: { w: WpisListy; otwarty: boolean }) {
  return (
    <li className={css.wiersz} data-otwarty={otwarty || undefined}>
      <button type="button" className={css.projekt} title={w.nazwa} aria-current={otwarty || undefined} onClick={() => (otwarty ? zamknijOkno() : void otworzZapisany(w.id))}>
        <span className={css.nazwa}>{w.nazwa}</span>
        <span className={css.data}>{otwarty ? 'otwarty' : kiedy(w.zmieniono)}</span>
      </button>
      <Przycisk ikona={`Usuń „${w.nazwa}”`} onClick={() => void usunZListy(w)}><Trash2 size={16} aria-hidden /></Przycisk>
    </li>
  );
}

function Pliki() {
  const wejscie = useRef<HTMLInputElement>(null);
  const [kopia, ustawKopie] = useState(false);
  if (kopia) return <Kopia onKoniec={() => ustawKopie(false)} />;
  return (
    <div className={css.stopka}>
      <Przycisk onClick={() => ustawKopie(true)}>Zapisz kopię</Przycisk>
      <Przycisk onClick={zapiszDoPliku}>Zapisz do pliku</Przycisk>
      <Przycisk onClick={() => wejscie.current!.click()}>Otwórz z pliku</Przycisk>
      <input
        ref={wejscie} type="file" accept=".json,application/json" hidden
        onChange={(e) => {
          const plik = e.target.files?.[0];
          // Bez wyczyszczenia ponowny wybór tego samego pliku nie wywołałby zdarzenia.
          e.target.value = '';
          if (plik) void otworzPlik(plik);
        }}
      />
    </div>
  );
}

const godzina = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const dzien = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' });
const dzienRoku = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

export function kiedy(iso: string, teraz = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === teraz.toDateString()) return `dzisiaj, ${godzina.format(d)}`;
  return (d.getFullYear() === teraz.getFullYear() ? dzien : dzienRoku).format(d);
}
