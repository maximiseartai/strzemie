/** Ekran stopy: bryła na całym oknie, a w pasku odpowiedź i dane. */
import { useEffect } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useZasloniete } from '../powloka/uklad.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dane, Odpowiedz } from './Kolumna.tsx';
import { useKlawisze } from './klawisze.ts';
import NormaStopy from './Norma.tsx';
import { Obliczenia } from './Obliczenia.tsx';
import { Rysunek } from './Rysunek.tsx';
import { odNowa, stanStopy, useStopa } from './stan.ts';
import WidokStopy from './Widok.tsx';
import { WykresyStopy } from './Wykresy.tsx';
import css from '../powloka/uklad.module.css';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokStopy }, { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: NormaStopy }];

/** Otwarta stopa nie dziedziczy kombinacji ani obwodu po poprzedniej. */
let sesja: string | null = null;

export default function EkranStopy() {
  const { sesja: numer, uklad, stopa } = useUklad();
  const teraz = `${numer}/${stopa}`;
  const telefon = useUkladOkna() === 'telefon';
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  const otwarte = useStopa((s) => s.otwarte);
  useKlawisze();
  // Przekrój należy do belki, a próby stopa nie ma.
  useEffect(() => { if (panel === 'przekroj') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => { if (widok === 'proba') useWidok.setState({ widok: '3d' }); }, [widok]);
  useEffect(() => {
    if (sesja === teraz) return;
    sesja = teraz;
    // Stopę z ramy ustawiło już wejście, razem z kombinacją.
    if (stopa !== null) return;
    const { powrot } = stanStopy();
    odNowa({ powrot: powrot?.sesja === numer ? powrot : null });
  }, [teraz, numer, stopa]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!uklad?.elementy?.some((e) => e.rodzaj === 'stopa')) return null;
  const Dokument = widok === 'wykresy' ? WykresyStopy : widok === 'obliczenia' ? Obliczenia : null;
  return (
    <ZPaskami srodek={Dokument ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} otwarte={otwarte} odpowiedz={<Odpowiedz u={uklad} />} dane={<Dane u={uklad} telefon={telefon} />}>
      <Granica>{Dokument ? <div className={css.widok}><Dokument /></div> : <Bryla telefon={telefon} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Bryla = ({ telefon }: { telefon: boolean }) => <Rysunek {...useZasloniete()} telefon={telefon} />;
