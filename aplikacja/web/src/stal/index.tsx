import { useEffect } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { wynikBelkiStalowej } from '@strzemie/edycja/belka-stalowa';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { useDroga, zamknijDroge } from '../droga/stan.ts';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { useZasloniete } from '../powloka/uklad.ts';
import { pretStalowyNaEkranie, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Pusto } from '../ui/index.tsx';
import { DrogaStali } from './Droga.tsx';
import { Dane, Odpowiedz } from './Kolumna.tsx';
import { useKlawisze } from './klawisze.ts';
import NormaStali from './Norma.tsx';
import { Obliczenia } from './Obliczenia.tsx';
import { Rysunek } from './Rysunek.tsx';
import { EkranPreta } from './Pret.tsx';
import { odNowa } from './stan.ts';
import WidokStali from './Widok.tsx';
import css from '../powloka/uklad.module.css';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokStali }, { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: NormaStali }];

let otwarta: string | null = null;

function useOdNowaPrzyOtwarciu(stal: string | null): void {
  const teraz = `${useUklad((s) => s.sesja)}/${stal ?? ''}`;

  useEffect(() => {
    if (otwarta === teraz) return;
    otwarta = teraz;
    odNowa();
    zamknijDroge();
  }, [teraz]);
}

export default function EkranStali() {
  const uklad = useUklad((s) => s.uklad);
  const stal = useUklad(pretStalowyNaEkranie);
  useKlawisze();
  useOdNowaPrzyOtwarciu(stal);

  return uklad && stal !== null ? <EkranPreta u={uklad} id={stal} /> : <EkranBelki />;
}

function EkranBelki() {
  const uklad = useUklad((s) => s.uklad);
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  const droga = useDroga((s) => s.otwarta !== null);
  useEffect(() => { if (panel === 'przekroj') useWidok.setState({ panel: 'widok' }); }, [panel]);
  useEffect(() => { if (widok !== '3d' && widok !== 'obliczenia') useWidok.setState({ widok: '3d' }); }, [widok]);

  if (!uklad?.elementy?.some((e) => e.rodzaj === 'belkaStalowa')) return null;
  const w = wynikBelkiStalowej(uklad);
  const dokument = widok === 'obliczenia';

  return (
    <ZPaskami srodek={dokument ? 'dokument' : 'bryla'} szczegoly={SZCZEGOLY} odpowiedz={<Odpowiedz u={uklad} w={w} />} dane={droga && w.ok ? <DrogaStali u={uklad} b={w} /> : <Dane u={uklad} w={w} />}>
      <Granica>{w.ok ? <Srodek u={uklad} b={w} dokument={dokument} /> : <Pusto>{w.uwagi.map((q) => q.tresc).join(' ')}</Pusto>}</Granica>
    </ZPaskami>
  );
}

const Srodek = ({ u, b, dokument }: { u: Uklad; b: BelkaStalowaUkladu; dokument: boolean }) => (dokument ? <div className={css.widok}><Obliczenia b={b} /></div> : <Bryla u={u} b={b} />);

const Bryla = (co: { u: Uklad; b: BelkaStalowaUkladu }) => <Rysunek {...useZasloniete()} {...co} />;
