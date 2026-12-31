/** Środek ekranu i dwa paski, które na nim leżą. Bryła zostaje na całej szerokości, a dokument ustępuje paskom miejsca. */
import { Suspense, useState, type ReactNode } from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { ArrowLeft, BookOpen, Eye } from 'lucide-react';
import Przekroj from '../przekroj/index.tsx';
import { pokazPanel, useWidok, type Panel, type WidokBelki } from '../stan/widok.ts';
import { KRESKA, Przycisk } from '../ui/index.tsx';
import { ZnakPrzekroju, type Znak } from '../ui/znaki.tsx';
import { Granica } from './Granica.tsx';
import { Krawedz } from './Krawedz.tsx';
import Norma from './Norma.tsx';
import { useUklad, useWymiaryPaskow, useZasloniete, type Uklad } from './uklad.ts';
import { STRONY, WidokBryly } from './widoki.ts';
import css from './paski.module.css';

export const LEWY = 'lewy-pasek';
export const PRAWY = 'prawy-pasek';
/** Przyciski na górze, które chowają i przywracają paski. */
export const PRZYCISK_LEWEGO = 'przycisk-lewego-paska';
export const PRZYCISK_PRAWEGO = 'przycisk-prawego-paska';

interface NaSrodku {
  children: ReactNode;
  /** `bryla` leży pod paskami na całym oknie, `dokument` stoi między nimi. */
  srodek: 'bryla' | 'dokument';
  /** Zakładki prawego paska, gdy na środku nie stoi belka. */
  szczegoly?: readonly ZakladkaPaska[];
}

interface StronaZMenu extends NaSrodku {
  readonly strona: true;
  readonly kolumna: ReactNode;
}

interface Kolumna {
  readonly odpowiedz: ReactNode;
  readonly dane: ReactNode;
  readonly otwarte?: string | null | undefined;
}

interface EkranElementu extends NaSrodku, Kolumna {
  readonly strona?: never;
}

export interface ZakladkaPaska {
  id: Panel;
  nazwa: string;
  Znak: Znak;
  Tresc: () => ReactNode;
}

const RYSUNKI: ReadonlySet<WidokBelki> = new Set(['3d', 'rzut']);

function KolumnaElementu({ odpowiedz, dane, otwarte = null, telefon }: Kolumna & { readonly telefon: boolean }) {
  const naRysunku = useWidok((s) => RYSUNKI.has(s.widok));
  const jestMiejsceNaDane = !telefon || (otwarte !== 'warunki' && (naRysunku || otwarte !== null));

  return <Granica>{odpowiedz}{jestMiejsceNaDane ? dane : null}</Granica>;
}

export function ZPaskami(ekran: StronaZMenu | EkranElementu) {
  const { children, srodek, strona = false, szczegoly = ZAKLADKI } = ekran;
  const uklad = useUklad();
  const telefon = uklad === 'telefon';
  const schowany = useWidok((s) => s.lewySchowany) && !telefon;
  return (
    <main className={css.uklad} data-strona={strona || undefined}>
      <div className={css.tresc}>
        <Lewy schowany={schowany} telefon={telefon} strona={strona}>{ekran.strona ? ekran.kolumna : <KolumnaElementu odpowiedz={ekran.odpowiedz} dane={ekran.dane} otwarte={ekran.otwarte} telefon={telefon} />}</Lewy>
        <Srodek dokument={srodek === 'dokument'}>{children}</Srodek>
      </div>
      {telefon && strona ? null : <Prawy uklad={uklad} zakladki={szczegoly} />}
    </main>
  );
}

function Lewy({ schowany, telefon, strona, children }: { schowany: boolean; telefon: boolean; strona: boolean; children: ReactNode }) {
  const { lewy } = useWymiaryPaskow();
  return (
    <div id={LEWY} className={css.lewy} data-schowany={schowany || undefined} inert={schowany} style={telefon ? undefined : { width: lewy }}>
      {strona ? <NazwaStrony /> : null}
      <div className={css.przewin}>{children}</div>
      {telefon ? null : <Krawedz id="lewy" sterowany={LEWY} przycisk={PRZYCISK_LEWEGO} />}
    </div>
  );
}

const wroc = (): void => useWidok.setState({ strona: 'belka' });

/** Gdzie jestem i jak stąd wyjść, na każdej stronie z menu tak samo. Powrót prowadzi do widoku, z którego ktoś przyszedł. */
function NazwaStrony() {
  const strona = useWidok((s) => STRONY.find((q) => q.id === s.strona));

  if (strona?.zaczynaPytaniem) return <div className={css.nazwaStrony}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={wroc}>Wróć do belki</Przycisk></div>;

  return (
    <div className={css.nazwaStrony}>
      <Przycisk znak={ArrowLeft} ikona="Wróć do belki (Esc)" onClick={wroc} />
      <span aria-current="page">{strona?.nazwa}</span>
    </div>
  );
}

function Srodek({ dokument, children }: { dokument: boolean; children: ReactNode }) {
  const { zaslonieteLewo: left, zaslonietePrawo: right, zaslonietyDol: bottom } = useZasloniete();
  return <div className={css.srodek} data-dokument={dokument || undefined} style={dokument ? { left, right, bottom } : undefined}>{children}</div>;
}

const ZAKLADKI: readonly ZakladkaPaska[] = [
  { id: 'widok', nazwa: 'Widok', Znak: Eye, Tresc: () => <Suspense fallback={null}><WidokBryly /></Suspense> },
  { id: 'przekroj', nazwa: 'Przekrój', Znak: ZnakPrzekroju, Tresc: Przekroj },
  { id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: Norma },
];

/** Zostaje na stronie także schowany, dzięki czemu wraca tą samą drogą i daje się zawrócić w połowie. */
function Prawy({ uklad, zakladki }: { uklad: Uklad; zakladki: readonly ZakladkaPaska[] }) {
  const panel = useWidok((s) => s.panel);
  const { lewy, prawy, dol } = useWymiaryPaskow();
  const { zaslonieteLewo } = useZasloniete();
  const [tresc, ustawTresc] = useState(panel);
  if (panel !== null && panel !== tresc) ustawTresc(panel);
  if (uklad === 'telefon' && panel === null) return null;
  const dolny = uklad === 'sredni';
  return (
    <aside
      id={PRAWY} className={css.prawy} aria-label="Szczegóły" data-schowany={panel === null || undefined} inert={panel === null}
      style={uklad === 'telefon' ? undefined : dolny ? { height: dol, left: zaslonieteLewo && lewy } : { width: prawy }}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && panel === null) ustawTresc(null); }}
    >
      {uklad === 'telefon' ? null : <Krawedz id={dolny ? 'dol' : 'prawy'} sterowany={PRAWY} przycisk={PRZYCISK_PRAWEGO} />}
      <Tabs.Root className={css.szczegoly} value={tresc} onValueChange={(v: Panel) => pokazPanel(v)}>
        <Tabs.List className={css.zakladki} aria-label="Szczegóły" activateOnFocus>
          {zakladki.map(({ id, nazwa, Znak }) => <Tabs.Tab key={id} value={id} className={css.zakladka}><Znak strokeWidth={KRESKA} />{nazwa}</Tabs.Tab>)}
        </Tabs.List>
        {zakladki.map(({ id, Tresc }) => (
          <Tabs.Panel key={id} value={id} className={css.trescZakladki} tabIndex={-1}><Granica><Tresc /></Granica></Tabs.Panel>
        ))}
      </Tabs.Root>
    </aside>
  );
}
