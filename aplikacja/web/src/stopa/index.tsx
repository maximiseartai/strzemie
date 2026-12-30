/** Ekran stopy: bryła na całym oknie, a w pasku odpowiedź i dane. */
import { useEffect } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useZasloniete } from '../powloka/uklad.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Kolumna } from './Kolumna.tsx';
import { useKlawisze } from './klawisze.ts';
import NormaStopy from './Norma.tsx';
import { Obliczenia } from './Obliczenia.tsx';
import { Rysunek } from './Rysunek.tsx';
import { odNowa, stanStopy } from './stan.ts';
import WidokStopy from './Widok.tsx';
import { WykresyStopy } from './Wykresy.tsx';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokStopy }, { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: NormaStopy }];

/** Otwarta stopa nie dziedziczy kombinacji ani obwodu po poprzedniej. */
let sesja = -1;

export default function EkranStopy() {
  const { sesja: teraz, uklad } = useUklad();
  const telefon = useUkladOkna() === 'telefon';
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  useKlawisze();
  // Przekrój należy do belki, a próby stopa nie ma.
  useEffect(() => { if (panel === 'przekroj') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => { if (widok === 'proba') useWidok.setState({ widok: '3d' }); }, [widok]);
  useEffect(() => {
    if (sesja === teraz) return;
    sesja = teraz;
    const { powrot } = stanStopy();
    odNowa({ powrot: powrot?.sesja === teraz ? powrot : null });
  }, [teraz]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!uklad?.elementy?.some((e) => e.rodzaj === 'stopa')) return null;
  const Dokument = widok === 'wykresy' ? WykresyStopy : widok === 'obliczenia' ? Obliczenia : null;
  return (
    <ZPaskami srodek={Dokument ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} kolumna={<Granica><Kolumna telefon={telefon} /></Granica>}>
      <Granica>{Dokument ? <Dokument /> : <Bryla telefon={telefon} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Bryla = ({ telefon }: { telefon: boolean }) => <Rysunek {...useZasloniete()} telefon={telefon} />;
