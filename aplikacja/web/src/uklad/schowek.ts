import { odczytajJson } from '@strzemie/silnik/granica';
import { wczytajDokument, type Uklad } from '@strzemie/uklady';
import { z } from 'zod';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { wPolu } from '../ui/w-polu.ts';
import { wezDoReki, zaznaczonyKawalek } from './kopia.ts';

const KAWALEK_KONSTRUKCJI = 'application/x-strzemie+json';

function rysunekMaKlawiature(e: ClipboardEvent): boolean {
  const { uklad, pret } = useUklad.getState();

  return uklad !== null && !pret && !wPolu(e.target) && useWidok.getState().widok === '3d';
}

export function kopiuj(e: ClipboardEvent): void {
  if (!e.clipboardData || !rysunekMaKlawiature(e) || (document.getSelection()?.toString() ?? '') !== '') return;
  const kawalek = zaznaczonyKawalek();

  if (!kawalek) return;
  e.clipboardData.setData(KAWALEK_KONSTRUKCJI, JSON.stringify(kawalek));
  e.preventDefault();
}

function kawalekZeSchowka(tekst: string): Uklad | null {
  const surowy = odczytajJson(z.unknown(), tekst);

  if (!surowy.ok) return null;

  try {
    const d = wczytajDokument(surowy.dane);

    return d.rodzaj === 'uklad' && d.uklad.prety.length > 0 ? d.uklad : null;
  } catch {
    return null;
  }
}

export function wklej(e: ClipboardEvent): void {
  if (!rysunekMaKlawiature(e)) return;
  const kawalek = kawalekZeSchowka(e.clipboardData?.getData(KAWALEK_KONSTRUKCJI) ?? '');

  if (!kawalek) return;
  wezDoReki(kawalek);
  e.preventDefault();
}
