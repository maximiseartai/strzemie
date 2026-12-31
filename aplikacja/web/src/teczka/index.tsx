/** Ekran stropu: rzut z liniami, strop w 3D z drogą siły i zestawienie sił. Płyta, żebro i podciąg otwierają się stąd jak belka. */
import { useEffect } from 'react';
import { Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useUklad as useUkladOkna, useWaskiRysunek, useZasloniete } from '../powloka/uklad.ts';
import { useTeczka } from '../stan/teczka.ts';
import { useWidok } from '../stan/widok.ts';
import { useKlawisze } from './klawisze.ts';
import { Elementy, Odpowiedz } from './Kolumna.tsx';
import { KolumnaRzutu, silaNaStart } from './KolumnaRzutu.tsx';
import { Obliczenia } from './Obliczenia.tsx';
import { Plotno } from './Plotno.tsx';
import { useSprawdzajStrop } from './sprawdzanie.ts';
import { odNowa, postawSile, strop } from './stan.ts';
import WidokStropu from './Widok.tsx';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokStropu }];

/** Otwarty strop nie dziedziczy siły ani zaznaczenia po poprzednim. */
let sesja = -1;

export default function EkranStropu() {
  const { sesja: teraz, teczka } = useTeczka();
  const telefon = useUkladOkna() === 'telefon';
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  useKlawisze();
  useSprawdzajStrop();
  // Przekrój i norma należą do belki, a Próba i Wykresy do jednego elementu.
  useEffect(() => { if (panel !== null && panel !== 'widok') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => { if (widok === 'wykresy' || widok === 'proba') useWidok.setState({ widok: '3d' }); }, [widok]);
  useEffect(() => {
    if (sesja === teraz) return;
    sesja = teraz;
    odNowa();
  }, [teraz]);
  // Droga siły to najważniejszy obraz tego ekranu, więc za pierwszym razem stoi od razu. Kto ją zdejmie, więcej jej nie dostanie bez kliknięcia.
  useEffect(() => {
    const { postawiona, sila, zaznaczona } = strop();
    if (widok !== '3d' || !teczka || sesja !== teraz || postawiona > 0 || sila || zaznaczona) return;
    const start = silaNaStart(teczka);
    if (start) postawSile(start);
  }, [widok, teraz]);
  // Zamykany ekran rysuje się jeszcze raz, zanim zniknie, a dokumentu już wtedy nie ma.
  if (!teczka) return null;
  return (
    <ZPaskami srodek={widok === 'obliczenia' ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} odpowiedz={widok === 'rzut' ? <KolumnaRzutu /> : <Odpowiedz t={teczka} />} dane={widok === 'rzut' ? null : <Elementy t={teczka} telefon={telefon} />}>
      <Granica>{widok === 'obliczenia' ? <Obliczenia /> : <Rysunek naRzucie={widok === 'rzut'} />}</Granica>
    </ZPaskami>
  );
}

/** Osobno, żeby ciągnięta krawędź paska odświeżała tylko rysunek. */
const Rysunek = ({ naRzucie }: { naRzucie: boolean }) => <Plotno {...useZasloniete()} telefon={useWaskiRysunek()} naRzucie={naRzucie} />;
