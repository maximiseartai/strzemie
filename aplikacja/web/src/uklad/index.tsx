/** Ekran konstrukcji z prętów: rysunek na całym oknie, a w pasku odpowiedź, narzędzia i dane. */
import { useEffect } from 'react';
import { Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useZasloniete } from '../powloka/uklad.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { useKlawisze } from './klawisze.ts';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { Kolumna } from './Narzedzia.tsx';
import { Plotno } from './Plotno.tsx';
import { odNowa, rysowanie } from './stan.ts';
import WidokKonstrukcji from './Widok.tsx';
import { pokazCalosc } from './widok.ts';
import { WykresyKonstrukcji } from './Wykresy.tsx';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokKonstrukcji }];

/** Otwarta konstrukcja nie dziedziczy narzędzia ani zaznaczenia po poprzedniej. */
let sesja = -1;

export default function EkranKonstrukcji() {
  const { sesja: teraz, uklad } = useUklad();
  const telefon = useUkladOkna() === 'telefon';
  const wykresy = useWidok((s) => s.widok === 'wykresy');
  const panel = useWidok((s) => s.panel);
  useKlawisze();
  // Przekrój i norma należą do belki.
  useEffect(() => { if (panel !== null && panel !== 'widok') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => {
    if (sesja === teraz || !uklad) return;
    sesja = teraz;
    // Ekran startowy ustawił już narzędzie i pola tej konstrukcji.
    if (rysowanie().zaczatek?.uklad === uklad) return;
    odNowa({ ...(uklad.prety.length === 0 && { narzedzie: 'pret' }), ...(jestKratownica(uklad) && { kolory: 'N', kratownica: true }), ...(uklad.wezly.some((w) => Math.abs(w.z - uklad.wezly[0]!.z) > 1e-3) && { widok: 'start' }) });
    pokazCalosc(true);
  }, [teraz, uklad]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!uklad) return null;
  return (
    <ZPaskami srodek={wykresy ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} kolumna={<Granica><Kolumna telefon={telefon} /></Granica>}>
      <Granica>{wykresy ? <WykresyKonstrukcji telefon={telefon} /> : <Rysunek telefon={telefon} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Rysunek = ({ telefon }: { telefon: boolean }) => <Plotno {...useZasloniete()} telefon={telefon} />;
