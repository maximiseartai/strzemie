/** Ekran konstrukcji z prętów: rysunek na całym oknie, a w pasku odpowiedź, narzędzia i dane. */
import { useEffect } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ArkuszKlimatu } from '../klimat/Arkusz.tsx';
import { DaneKlimatu, OdpowiedzKlimatu } from '../klimat/Kolumna.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useZasloniete } from '../powloka/uklad.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { useKlawisze } from './klawisze.ts';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { wspolnyProfil } from '@strzemie/edycja/profil-stalowy';
import { Rysowanie } from './Narzedzia.tsx';
import { Odpowiedz } from './Odpowiedz.tsx';
import NormaRamy from './Norma.tsx';
import { ObliczeniaRamy } from './Obliczenia.tsx';
import { Plotno } from './Plotno.tsx';
import { odNowa, rysowanie, Z_OBWIEDNIA } from './stan.ts';
import WidokKonstrukcji from './Widok.tsx';
import { pokazCalosc } from './widok.ts';
import { WykresyKonstrukcji } from './Wykresy.tsx';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokKonstrukcji }];
/** Relacje i przechył ma tylko rama z obwiednią. */
const Z_NORMA: readonly ZakladkaPaska[] = [...SZCZEGOLY, { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: NormaRamy }];

/** Otwarta konstrukcja nie dziedziczy narzędzia ani zaznaczenia po poprzedniej. */
let sesja = -1;

export default function EkranKonstrukcji() {
  const { sesja: teraz, uklad } = useUklad();
  const telefon = useUkladOkna() === 'telefon';
  const widok = useWidok((s) => s.widok);
  const zObwiednia = uklad?.obwiednia !== undefined;
  const panel = useWidok((s) => s.panel);
  useKlawisze();
  // Przekrój należy do belki, a norma do ramy dopiero wtedy, gdy ma ona kombinacje.
  useEffect(() => { if (panel !== null && panel !== 'widok' && !(panel === 'norma' && zObwiednia)) useWidok.setState({ panel: 'widok' }); }, [panel, zObwiednia]);
  // Cofnięcie obwiedni zabiera też jej zestawienia.
  useEffect(() => { if (widok === 'obliczenia' && !zObwiednia) useWidok.setState({ widok: '3d' }); }, [widok, zObwiednia]);
  useEffect(() => {
    if (sesja === teraz || !uklad) return;
    sesja = teraz;
    // Ekran startowy ustawił już narzędzie i pola tej konstrukcji.
    if (rysowanie().zaczatek?.uklad === uklad) return;
    odNowa({ ...(uklad.prety.length === 0 && { narzedzie: 'pret' }), ...(uklad.obwiednia && Z_OBWIEDNIA), ...(jestKratownica(uklad) && { kolory: 'N', kratownica: true }), profil: wspolnyProfil(uklad), ...(uklad.wezly.some((w) => Math.abs(w.z - uklad.wezly[0]!.z) > 1e-3) && { widok: 'start' }) });
    pokazCalosc(true);
  }, [teraz, uklad]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!uklad) return null;
  const naKlimacie = widok === 'klimat';
  const Dokument = naKlimacie ? ArkuszKlimatu : widok === 'wykresy' ? WykresyKonstrukcji : widok === 'obliczenia' && zObwiednia ? ObliczeniaRamy : null;
  return (
    <ZPaskami srodek={Dokument ? 'dokument' : 'bryla'} szczegoly={zObwiednia ? Z_NORMA : SZCZEGOLY} odpowiedz={naKlimacie ? <OdpowiedzKlimatu /> : <Odpowiedz telefon={telefon} />} dane={naKlimacie ? <DaneKlimatu /> : <Rysowanie telefon={telefon} />}>
      <Granica>{Dokument ? <Dokument telefon={telefon} /> : <Rysunek telefon={telefon} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Rysunek = ({ telefon }: { telefon: boolean }) => <Plotno {...useZasloniete()} telefon={telefon} />;
