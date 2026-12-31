/** Okno projektów: lista, zapis i pliki. */
import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { ArrowRight, Copy, Download, FolderInput, RotateCw, Trash2, X } from 'lucide-react';
import { Galeria } from '../przyklady/index.tsx';
import { dokument, useDokument } from '../stan/dokument.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import type { WpisListy } from './klient.ts';
import {
  BRAK, jestKopia, odswiezListe, otworzPlik, otworzPrzyklad, otworzZapisany, useZapis, usunZListy, W_PRZEGLADARCE, zamknijOkno, zapiszDoPliku, zapiszJako,
} from './zapis.ts';
import css from './okno.module.css';
import { zaznaczPoKliku } from '../ui/zaznacz.ts';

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
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij" />} />
      </div>
      {przyklady ? <Galeria otwarty={projekt} onWybierz={(p) => void otworzPrzyklad(p)} /> : <><Lista /><Pliki /></>}
    </Dialog.Popup>
  );
}

/** Kopia pod nową nazwą. Zwykły zapis dzieje się sam. */
function Kopia({ onKoniec }: { onKoniec: () => void }) {
  const [nazwa, ustaw] = useState(() => `${dokument().tresc.nazwa.slice(0, 110)} (kopia)`);
  const zapisz = async (e: FormEvent) => {
    e.preventDefault();
    if (nazwa.trim() === '') return;
    if (!jestKopia(await zapiszJako(nazwa.trim()))) return;
    void odswiezListe();
    onKoniec();
  };
  return (
    <form className={css.kopia} onSubmit={zapisz}>
      <input
        className={css.pole} aria-label="Nazwa kopii" value={nazwa} maxLength={120} autoFocus autoComplete="off"
        {...zaznaczPoKliku} onChange={(e) => ustaw(e.target.value)}
      />
      <Przycisk znak={Copy} type="submit" wariant="glowny" disabled={nazwa.trim() === ''}>Zapisz kopię</Przycisk>
      <Przycisk znak={X} onClick={onKoniec}>Anuluj</Przycisk>
    </form>
  );
}

function Lista() {
  const lista = useZapis((s) => s.lista);
  const brak = useZapis((s) => s.brak);
  const otwarty = useDokument((d) => d.zrodlo?.id);
  // Pełna pamięć nadal oddaje listę, a usunięcie z niej belki robi miejsce.
  if (brak && brak !== 'miejsce') {
    return (
      <div className={css.pusto}>
        <Pusto przyciski={<Przycisk znak={RotateCw} onClick={() => void odswiezListe()}>Sprawdź ponownie</Przycisk>}>
          {BRAK[brak]} {brak === 'serwer' ? 'Ta belka zostaje w przeglądarce, możesz też zapisać ją do pliku.' : 'Tę belkę możesz zapisać do pliku.'}
        </Pusto>
      </div>
    );
  }
  if (lista === null) return <div className={css.pusto} aria-busy="true" />;
  if (lista.length === 0) {
    return <div className={css.pusto}><Pusto>{brak ? 'Nie ma tu żadnej belki.' : 'Belka zapisze się tu sama po pierwszej zmianie.'}</Pusto></div>;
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
        <ArrowRight size={16} aria-hidden />
      </button>
      <Przycisk znak={Trash2} ikona={`Usuń „${w.nazwa}”`} onClick={() => void usunZListy(w)} />
    </li>
  );
}

function Pliki() {
  const wejscie = useRef<HTMLInputElement>(null);
  const [kopia, ustawKopie] = useState(false);
  const pelna = useZapis((s) => s.brak === 'miejsce');
  if (kopia) return <Kopia onKoniec={() => ustawKopie(false)} />;
  return (
    <div className={css.stopka}>
      {W_PRZEGLADARCE ? (
        <p className={css.gdzie}>
          {pelna
            ? `${BRAK.miejsce} Zapisz tę belkę do pliku albo usuń niepotrzebne.`
            : 'Belki są tylko w tej przeglądarce. Po dłuższej przerwie może je usunąć, więc ważne zapisz do pliku.'}
        </p>
      ) : null}
      <Przycisk znak={Copy} onClick={() => ustawKopie(true)}>Zapisz kopię</Przycisk>
      <Przycisk znak={Download} onClick={zapiszDoPliku}>Zapisz do pliku</Przycisk>
      <Przycisk znak={FolderInput} onClick={() => wejscie.current?.click()}>Otwórz z pliku</Przycisk>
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
