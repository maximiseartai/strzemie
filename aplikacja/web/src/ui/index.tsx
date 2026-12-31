/** Małe komponenty wspólne dla wszystkich widoków. Zachowanie i dostępność daje Base UI. */
import { useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { Button } from '@base-ui/react/button';
import { NumberField } from '@base-ui/react/number-field';
import { Select } from '@base-ui/react/select';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Tooltip } from '@base-ui/react/tooltip';
import { Check, ChevronDown, ChevronsUpDown } from 'lucide-react';
import type { Znak } from './znaki.tsx';
import css from './ui.module.css';
import { zaznaczPoKliku } from './zaznacz.ts';

/**
 * Wygląd menu, list i dymków, które moduły składają same z Base UI. Każda nakładka ma `positionMethod="fixed"`: liczona względem okna nigdy
 * nie poszerza strony, także w chwili, zanim znajdzie swoje miejsce.
 */
export const NAKLADKA = {
  warstwa: css.warstwa, menu: css.lista, pozycja: css.pozycja, ptaszek: css.ptaszek, przerwa: css.przerwa, tytul: css.tytulGrupy, dymek: css.dymek,
} as const;

/** Wygląd pola do wpisywania, dla pól składanych poza tym plikiem. */
export const POLE = { ramka: css.wejscieRama, wejscie: css.wejscie, jednostka: css.jednostka } as const;

interface PropsPrzycisku extends Omit<ComponentProps<typeof Button>, 'className'> {
  /** Każdy przycisk ma znak, a słowo stoi w środku. null tylko tam, gdzie przyciskiem jest nazwa własna. */
  znak: Znak | null;
  /** `zwykly` ma szare tło, `glowny` to jeden najważniejszy krok na ekranie, `cichy` stoi w pasku, w którym przyciskiem jest wszystko. */
  wariant?: 'zwykly' | 'glowny' | 'cichy';
  /** Strzałka za słowem: przycisk otwiera menu albo odsłania coś pod sobą. */
  rozwija?: boolean;
  /** Przycisk z samym znakiem. Nazwa dla czytnika, pokazywana też w dymku. */
  ikona?: string;
}

export function Przycisk({ znak: Znak, wariant = 'zwykly', rozwija = false, ikona, children, ...reszta }: PropsPrzycisku) {
  const przycisk = (
    <Button {...reszta} className={css.przycisk} data-wariant={wariant} {...(children === undefined ? { 'data-ikona': '' } : {})} {...(ikona ? { 'aria-label': ikona } : {})}>
      {Znak ? <Znak className={css.znak} strokeWidth={KRESKA} /> : null}
      {children}
      {rozwija ? <ChevronDown className={css.strzalka} size={16} /> : null}
    </Button>
  );
  return ikona ? <Dymek tresc={ikona}>{przycisk}</Dymek> : przycisk;
}

/** Kreska znaku obok pisma 16 px. W siatce 24 daje tyle, ile ma litera. */
export const KRESKA = 1.75;

/** Przyciski obok siebie, z tym samym odstępem na każdym ekranie. */
export const Przyciski = ({ children }: { children: ReactNode }) => <div className={css.przyciski}>{children}</div>;

/** Na przycisku z plusem widać sam rzeczownik, a czytnik mówi też, co się stanie. */
export const Dodaj = () => <span className="tylko-czytnik">Dodaj: </span>;

/** Podpowiedź przy najechaniu i fokusie. Kolejne dymki obok pojawiają się natychmiast. */
export function Dymek({ tresc, strona, children }: { tresc: ReactNode; strona?: 'top' | 'left' | 'right'; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner positionMethod="fixed" sideOffset={6} className={css.warstwa} {...(strona ? { side: strona } : {})}>
          <Tooltip.Popup className={css.dymek}>{tresc}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const DostawcaDymkow = Tooltip.Provider;

/** Miejsce, w którym nie ma czego pokazać: jedno zdanie, a pod nim to, co można zrobić. Wszędzie wygląda tak samo. */
export const Pusto = ({ children, przyciski }: { children: ReactNode; przyciski?: ReactNode }) => (
  <div className={css.pusto} role="status">
    <p>{children}</p>
    {przyciski ? <Przyciski>{przyciski}</Przyciski> : null}
  </div>
);

interface PropsSegmentow<T extends string> {
  nazwa: string;
  wartosc: T;
  /** `dymek` mówi więcej niż etykieta. */
  opcje: readonly { wartosc: T; etykieta: ReactNode; dymek?: string }[];
  onZmiana: (wartosc: T) => void;
}

export function Segmenty<T extends string>({ nazwa, wartosc, opcje, onZmiana }: PropsSegmentow<T>) {
  return (
    <ToggleGroup
      aria-label={nazwa}
      className={css.segmenty}
      value={[wartosc]}
      onValueChange={(wybrane) => {
        // Ponowne kliknięcie wybranego segmentu nie może zostawić grupy bez wyboru.
        const [nowa] = wybrane as T[];
        if (nowa !== undefined) onZmiana(nowa);
      }}
    >
      {opcje.map((o) => {
        const segment = <Toggle key={o.wartosc} value={o.wartosc} className={css.segment}>{o.etykieta}</Toggle>;
        return o.dymek ? <Dymek key={o.wartosc} tresc={o.dymek}>{segment}</Dymek> : segment;
      })}
    </ToggleGroup>
  );
}

interface PropsPola {
  etykieta: ReactNode;
  /** Nazwa dla czytnika, gdy etykieta ma indeks albo znak. */
  nazwa?: string;
  jednostka: string;
  wartosc: number;
  onZmiana: (wartosc: number) => void;
  /** Koniec przeciągania lub edycji. Tu zamykamy krok cofania. */
  onKoniec?: () => void;
  krok: number;
  krokMaly?: number;
  krokDuzy?: number;
  min?: number;
  max?: number;
  miejsca: number;
  /** Zawsze pokazuj wszystkie miejsca, np. 3,00 m. Dla położeń, które zmieniają się na żywo. */
  stale?: boolean;
  blad?: string | undefined;
}

/** Pole liczbowe. Przyjmuje przecinek i kropkę, etykietę można przeciągać w poziomie. */
export function PoleLiczbowe({
  etykieta, nazwa = typeof etykieta === 'string' ? etykieta : undefined, jednostka, wartosc, onZmiana, onKoniec, krok, krokMaly = krok / 10, krokDuzy = krok * 10, min, max, miejsca, stale = false, blad,
}: PropsPola) {
  const idBledu = useId();
  return (
    <NumberField.Root
      className={css.pole}
      value={wartosc}
      onValueChange={(v) => v !== null && onZmiana(v)}
      onValueCommitted={() => onKoniec?.()}
      step={krok}
      smallStep={krokMaly}
      largeStep={krokDuzy}
      {...(min === undefined ? {} : { min })}
      {...(max === undefined ? {} : { max })}
      locale="pl-PL"
      format={{ minimumFractionDigits: stale ? miejsca : 0, maximumFractionDigits: miejsca }}
    >
      <NumberField.ScrubArea className={css.etykieta} pixelSensitivity={4}>
        <span>{etykieta}</span>
      </NumberField.ScrubArea>
      <NumberField.Group className={css.wejscieRama} {...(blad ? { 'data-blad': '' } : {})}>
        <NumberField.Input
          className={css.wejscie}
          aria-label={nazwa === undefined ? undefined : `${nazwa}, ${jednostka}`}
          aria-invalid={blad ? true : undefined}
          aria-describedby={blad ? idBledu : undefined}
          {...zaznaczPoKliku}
        />
        <span className={css.jednostka}>{jednostka}</span>
      </NumberField.Group>
      {blad ? <span id={idBledu} className="tylko-czytnik">{blad}</span> : null}
    </NumberField.Root>
  );
}

interface PropsWyboru<T extends string> {
  nazwa: string;
  wartosc: T;
  opcje: readonly OpcjaWyboru<T>[];
  onZmiana: (wartosc: T) => void;
  /** Długie opisy stoją pod nazwami, a nie obok nich. */
  opisyPod?: boolean;
}

export interface OpcjaWyboru<T extends string> {
  wartosc: T;
  etykieta: string;
  opis?: string;
  /** Rysunek przy nazwie, gdy sama nazwa nie wystarcza, na przykład przy widokach przekroju. */
  znak?: Znak;
}

export function Wybor<T extends string>({ nazwa, wartosc, opcje, onZmiana, opisyPod = false }: PropsWyboru<T>) {
  const Wybrany = opcje.find((o) => o.wartosc === wartosc)?.znak;
  return (
    <Select.Root
      items={opcje.map((o) => ({ value: o.wartosc, label: o.etykieta }))}
      value={wartosc}
      onValueChange={(v) => v !== null && onZmiana(v as T)}
    >
      <Select.Trigger className={css.wybor} aria-label={nazwa}>
        {Wybrany ? <Wybrany className={css.znak} strokeWidth={KRESKA} /> : null}
        <Select.Value />
        <Select.Icon><ChevronsUpDown size={16} aria-hidden /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner positionMethod="fixed" className={css.warstwa} sideOffset={4} alignItemWithTrigger={false}>
          <Select.Popup className={`${css.lista} ${css.listaWyboru}`} data-opisy-pod={opisyPod || undefined}>
            {opcje.map(({ wartosc: w, etykieta, opis, znak: Rysunek }) => (
              <Select.Item key={w} value={w} className={css.pozycja}>
                <span className={css.ptaszek}><Select.ItemIndicator><Check size={16} aria-hidden /></Select.ItemIndicator></span>
                {Rysunek ? <Rysunek className={css.znak} strokeWidth={KRESKA} /> : null}
                <Select.ItemText>{etykieta}</Select.ItemText>
                {opis ? <span className={css.pozycjaOpis}>{opis}</span> : null}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
