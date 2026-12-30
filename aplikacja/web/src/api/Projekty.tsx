/** Okno projektów: lista z serwera, zapis i pliki. */
import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { FileDown, FolderOpen, Library, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { Galeria } from '../przyklady/index.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import type { WpisListy } from './klient.ts';
import {
  jestZapisany, nowaBelka, odswiezListe, otworzPlik, otworzPrzyklad, otworzPrzyklady, otworzZapisany, useZapis, usunZListy, zamknijOkno, zapisz, zapiszDoPliku,
  zapiszJako,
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
  return (
    <Dialog.Popup className={css.okno} data-szerokie={przyklady || undefined}>
      <div className={css.naglowek}>
        <Dialog.Title className={css.tytul}>{przyklady ? 'Przykładowe belki' : 'Projekty'}</Dialog.Title>
        <Dialog.Close render={<Przycisk wariant="cichy" aria-label="Zamknij"><X size={16} aria-hidden /></Przycisk>} />
      </div>
      {przyklady ? (
        <>
          <Dialog.Description className={css.wstep}>Wybierz belkę, żeby otworzyć jej kopię. Do poprzedniej wrócisz jednym przyciskiem.</Dialog.Description>
          <Galeria otwarty={projekt} onWybierz={otworzPrzyklad} />
        </>
      ) : <><Biezacy /><Lista /><Pliki /></>}
    </Dialog.Popup>
  );
}

function Biezacy() {
  const nazwa = useProjekt((s) => s.projekt.nazwa);
  const zapisany = useProjekt(jestZapisany);
  const zapisuje = useZapis((s) => s.zapisuje);
  const [nowaNazwa, ustawNowa] = useState<string | null>(null);

  const zapiszKopie = async (e: FormEvent) => {
    e.preventDefault();
    const n = nowaNazwa?.trim();
    if (!n) return;
    await zapiszJako(n);
    ustawNowa(null);
  };

  if (nowaNazwa !== null) {
    return (
      <form className={css.biezacy} onSubmit={zapiszKopie}>
        <input
          className={css.pole} aria-label="Nazwa kopii" value={nowaNazwa} maxLength={120} autoFocus autoComplete="off"
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => ustawNowa(e.target.value)}
        />
        <Przycisk type="submit" wariant="glowny" disabled={zapisuje || nowaNazwa.trim() === ''}>Zapisz kopię</Przycisk>
        <Przycisk wariant="cichy" onClick={() => ustawNowa(null)}>Anuluj</Przycisk>
      </form>
    );
  }
  return (
    <div className={css.biezacy}>
      <div className={css.teraz}>
        <strong title={nazwa}>{nazwa}</strong>
        <span>{zapisany ? 'Zapisany na serwerze' : 'Ma niezapisane zmiany'}</span>
      </div>
      <Przycisk wariant={zapisany ? 'zwykly' : 'glowny'} disabled={zapisany || zapisuje} onClick={() => void zapisz()}>Zapisz</Przycisk>
      <Przycisk onClick={() => ustawNowa(`${nazwa.slice(0, 110)} (kopia)`)}>Zapisz jako</Przycisk>
    </div>
  );
}

function Lista() {
  const lista = useZapis((s) => s.lista);
  const brakSerwera = useZapis((s) => s.brakSerwera);
  const otwarty = useProjekt((s) => s.zrodlo?.id);
  if (brakSerwera) {
    return (
      <div className={css.pusto}>
        <p>Serwer nie odpowiada, więc lista jest niedostępna. Bieżąca belka zostaje w tej przeglądarce, możesz też zapisać ją do pliku.</p>
        <Przycisk onClick={() => void odswiezListe()}><RefreshCw size={14} aria-hidden />Sprawdź ponownie</Przycisk>
      </div>
    );
  }
  if (lista === null) return <div className={css.pusto} aria-busy="true" />;
  if (lista.length === 0) {
    return <div className={css.pusto}><p>Nie masz jeszcze zapisanych projektów. Zapisz bieżącą belkę, a pojawi się tutaj.</p></div>;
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
      <Przycisk wariant="cichy" ikona={`Usuń „${w.nazwa}”`} onClick={() => void usunZListy(w)}><Trash2 size={14} aria-hidden /></Przycisk>
    </li>
  );
}

function Pliki() {
  const wejscie = useRef<HTMLInputElement>(null);
  return (
    <div className={css.stopka}>
      <Przycisk onClick={nowaBelka}><Plus size={14} aria-hidden />Nowa belka</Przycisk>
      <Przycisk onClick={otworzPrzyklady}><Library size={14} aria-hidden />Przykłady</Przycisk>
      <Przycisk onClick={() => wejscie.current!.click()}><FolderOpen size={14} aria-hidden />Otwórz z pliku</Przycisk>
      <Przycisk onClick={zapiszDoPliku}><FileDown size={14} aria-hidden />Zapisz do pliku</Przycisk>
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
