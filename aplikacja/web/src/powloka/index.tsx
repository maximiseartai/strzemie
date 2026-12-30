/** Układ całej aplikacji: obok bryły odpowiedź i dane, reszta otwiera się na życzenie. */
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { Konflikt } from '../api/Konflikt.tsx';
import { Powiadomienia } from '../api/powiadomienia.tsx';
import { Projekty } from '../api/Projekty.tsx';
import { uruchomZapis } from '../api/zapis.ts';
import Dane from '../dane/index.tsx';
import { CZESCI_BELKI } from '../dane/opisy.ts';
import Porownanie from '../porownanie/index.tsx';
import Przekroj from '../przekroj/index.tsx';
import { CECHA_POZARU } from '../pozar/slowa.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, zamknijPanel } from '../stan/widok.ts';
import { DostawcaDymkow, Przycisk } from '../ui/index.tsx';
import { Granica } from './Granica.tsx';
import Naglowek, { Zakladki } from './Naglowek.tsx';
import Odpowiedz from './Odpowiedz.tsx';
import Specjalista from './Specjalista.tsx';
import { useSkroty } from './skroty.ts';
import { PANEL, useUklad, type Uklad } from './uklad.ts';
import { STRONY, WIDOKI } from './widoki.ts';
import css from './uklad.module.css';

const Scena = lazy(() => import('../scena/index.tsx'));
const Notka = lazy(() => import('../notka/index.tsx'));

uruchomZapis();

const CECHY = [...CZESCI_BELKI, CECHA_POZARU];

export default function Powloka() {
  const strona = useWidok((s) => s.strona);
  const nazwa = useProjekt((s) => s.projekt.nazwa);
  const [notka, ustawNotke] = useState(false);
  const telefon = useUklad() === 'telefon';
  const Dodatkowa = STRONY.find((s) => s.id === strona)?.Widok;
  useSkroty();
  useEffect(() => { document.title = `${nazwa}, Strzemię`; }, [nazwa]);
  return (
    <DostawcaDymkow delay={500}>
      <div className={css.aplikacja}>
        <Naglowek onNotka={() => ustawNotke(true)} />
        {Dodatkowa ? <main className={css.strona}><Granica><Suspense fallback={<Wczytywanie />}><Dodatkowa /></Suspense></Granica></main> : <Belka />}
        {telefon ? <Zakladki /> : null}
      </div>
      {notka ? <Granica><Suspense fallback={null}><Notka onZamknij={() => ustawNotke(false)} /></Suspense></Granica> : null}
      <Projekty />
      <Konflikt cechy={CECHY} />
      <Porownanie cechy={CZESCI_BELKI} />
      <Powiadomienia />
    </DostawcaDymkow>
  );
}

const WYMIARY_PANELU = { '--szer-panelu': `${PANEL.szerokosc}px`, '--wys-panelu': `${PANEL.wysokosc}px` } as CSSProperties;

function Belka() {
  const uklad = useUklad();
  const widok = useWidok((s) => s.widok);
  const daneWidoczne = useWidok((s) => {
    if (uklad !== 'telefon') return true;
    if (s.panel !== null || s.otwarte === 'warunki') return false;
    return s.widok === '3d' || s.otwarte !== null;
  });
  const Widok = WIDOKI.find((w) => w.id === widok)?.Widok;
  return (
    <main className={css.belka} style={WYMIARY_PANELU}>
      <div className={css.kolumna}>
        <Granica>
          <Odpowiedz />
          {daneWidoczne ? <Dane /> : null}
        </Granica>
      </div>
      <div className={css.scena}>
        <Granica><Suspense fallback={<Wczytywanie />}>{Widok ? <div className={css.widok}><Widok /></div> : <Bryla uklad={uklad} />}</Suspense></Granica>
        {uklad === 'telefon' ? null : <Panel telefon={false} />}
      </div>
      {uklad === 'telefon' ? <Panel telefon /> : null}
    </main>
  );
}

function Bryla({ uklad }: { uklad: Uklad }) {
  const zPanelem = useWidok((s) => s.panel !== null);
  return (
    <Scena
      zaslonietePrawo={zPanelem && uklad === 'szeroki' ? PANEL.szerokosc : 0}
      zaslonietyDol={zPanelem && uklad === 'sredni' ? PANEL.wysokosc : 0}
    />
  );
}

/** Zostaje na stronie także zamknięty, dzięki czemu wraca tą samą drogą i daje się zawrócić w połowie. */
function Panel({ telefon }: { telefon: boolean }) {
  const panel = useWidok((s) => s.panel);
  const [tresc, ustawTresc] = useState(panel);
  if (panel !== null && panel !== tresc) ustawTresc(panel);
  if (telefon && panel === null) return null;
  return (
    <aside
      className={css.panel} aria-label={tresc === 'specjalista' ? 'Dla specjalisty' : 'Przekrój'}
      data-otwarty={panel !== null || undefined} inert={panel === null}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && panel === null) ustawTresc(null); }}
    >
      <div className={css.trescPanelu}>
        <Granica>
          {tresc === 'przekroj' ? <Przekroj /> : null}
          {tresc === 'specjalista' ? <Specjalista /> : null}
        </Granica>
      </div>
      <Przycisk ikona="Zamknij" onClick={zamknijPanel}><X size={16} aria-hidden /></Przycisk>
    </aside>
  );
}

const Wczytywanie = () => <p className={css.wczytywanie}>Wczytuję widok</p>;
