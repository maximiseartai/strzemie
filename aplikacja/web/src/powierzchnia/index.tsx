/** Ekran ściany i płyty: rysunek na całym oknie, a w pasku odpowiedź, narzędzia i dane. */
import { useEffect, useLayoutEffect } from 'react';
import { Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useZasloniete } from '../powloka/uklad.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { useKlawisze } from './klawisze.ts';
import { Odpowiedz, Rysowanie } from './Kolumna.tsx';
import { ObliczeniaPowierzchni } from './Obliczenia.tsx';
import { Plotno } from './Plotno.tsx';
import { odNowa } from './stan.ts';
import WidokPowierzchni from './Widok.tsx';
import { pokazCalosc, widokStartowy } from './widok.ts';
import { WykresPowierzchni } from './Wykresy.tsx';
import { useLiczenie } from './wynik.ts';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokPowierzchni }];

/** Otwarta ściana nie dziedziczy narzędzia ani zaznaczenia po poprzedniej. */
let sesja = -1;

export default function EkranPowierzchni() {
  const { sesja: teraz, powierzchnia: p } = usePowierzchnia();
  const telefon = useUkladOkna() === 'telefon';
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  useKlawisze();
  useLiczenie();
  // Przekrój i norma należą do belki, a próba do tego, co silnik umie zniszczyć.
  useEffect(() => { if (panel !== null && panel !== 'widok') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => { if (widok === 'proba') useWidok.setState({ widok: '3d' }); }, [widok]);
  useLayoutEffect(() => {
    if (sesja === teraz || !p) return;
    sesja = teraz;
    const pustaKartka = p.obrys.length === 0;
    odNowa({
      pokaz: p.praca === 'tarcza' ? (p.kratownica ? 'kratownica' : 'nitki') : 'ugiecie', widok: widokStartowy(p.praca, pustaKartka), podpora: p.praca === 'tarcza' ? 'nieprzesuwna' : 'podparta', ...(pustaKartka && { narzedzie: 'obrys' }),
      kreska: p.praca === 'tarcza' ? [{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }] : [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }],
    });
    pokazCalosc(true);
  }, [teraz, p]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!p) return null;
  const dokument = widok === 'wykresy' || widok === 'obliczenia';
  return (
    <ZPaskami srodek={dokument ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} odpowiedz={<Odpowiedz p={p} telefon={telefon} />} dane={<Rysowanie p={p} telefon={telefon} />}>
      <Granica>{widok === 'wykresy' ? <WykresPowierzchni telefon={telefon} /> : widok === 'obliczenia' ? <ObliczeniaPowierzchni /> : <Rysunek telefon={telefon} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Rysunek = ({ telefon }: { telefon: boolean }) => <Plotno {...useZasloniete()} telefon={telefon} />;
