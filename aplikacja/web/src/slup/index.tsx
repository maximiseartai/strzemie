/** Ekran słupa: ten sam układ co belka. W pasku odpowiedź i dane, na środku słup, a obok niego krzywa nośności. */
import { Suspense, useEffect } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { Granica } from '../powloka/Granica.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { WIDOKI_SLUPA } from '../powloka/widoki.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Pusto } from '../ui/index.tsx';
import { Dane } from './Dane.tsx';
import { useKlawisze } from './klawisze.ts';
import { Norma } from './Norma.tsx';
import { Odpowiedz } from './Odpowiedz.tsx';
import { Slup3D } from './Slup3D.tsx';
import { NosnoscSlupa } from './Nosnosc.tsx';
import { odNowa, otworzGrupe, useStanSlupa } from './stan.ts';
import { useSlup } from './useSlup.ts';
import { WidokSlupa } from './Widok.tsx';
import css from './slup.module.css';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: WidokSlupa }, { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: Norma }];

/** Otwarty słup nie dziedziczy wybranego zestawu ani grupy po poprzednim. */
let otwarty = '';

export default function EkranSlupa() {
  const sesja = useUklad((s) => s.sesja);
  const slup = useSlup();
  const widok = useWidok((s) => s.widok);
  const panel = useWidok((s) => s.panel);
  const otwarte = useStanSlupa((s) => s.otwarte);
  const telefon = slup?.telefon ?? false;
  const klucz = `${sesja}/${slup?.idPreta}`;
  if (slup && otwarty !== klucz) {
    otwarty = klucz;
    queueMicrotask(odNowa);
  }
  useKlawisze();
  // Przekrój stoi na środku, obok krzywej, więc jego zakładki tu nie ma.
  useEffect(() => { if (panel === 'przekroj') useWidok.setState({ panel: 'widok' }); }, [panel]);
  // Na telefonie pod słupem jest jedno miejsce: otwarta grupa albo szczegóły.
  useEffect(() => { if (telefon && otwarte !== null) useWidok.setState({ panel: null }); }, [otwarte, telefon]);
  // Wykresy i obliczenia potrzebują na telefonie całego ekranu, a grupa danych wróci razem ze słupem.
  useEffect(() => { if (telefon && widok !== '3d') otworzGrupe(null); }, [widok, telefon]);
  if (!slup) return null;
  const { idPreta, wynik: w, nr, widok: wspolne } = slup;
  const daneWidoczne = !telefon || (panel === null && (widok === '3d' || otwarte !== null));
  const Inny = widok === '3d' || widok === 'rzut' || widok === 'klimat' ? null : WIDOKI_SLUPA[widok];
  return (
    <ZPaskami srodek="dokument" szczegoly={SZCZEGOLY} kolumna={<Granica><Odpowiedz w={w} idPreta={idPreta} />{daneWidoczne ? <Dane w={w} idPreta={idPreta} nr={nr} telefon={telefon} /> : null}</Granica>}>
      <Granica>
        <div className={css.obszar}>
          {!wspolne ? <Pusto>Najpierw popraw słup.</Pusto> : Inny ? <Suspense fallback={null}><Inny /></Suspense> : <div className={css.trojwymiar}><Slup3D {...wspolne} /><NosnoscSlupa {...wspolne} /></div>}
        </div>
      </Granica>
    </ZPaskami>
  );
}
