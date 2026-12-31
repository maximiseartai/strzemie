/** Galeria gotowych belek: rysunek i nazwa. Czego uczy belka, widać po wskazaniu, a na ekranie dotykowym po stuknięciu. */
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Popover } from '@base-ui/react/popover';
import { PRZYKLADY, przestrzenBelki, type Projekt, type Przyklad } from '@strzemie/silnik';
import { FolderOpen } from 'lucide-react';
import { zamknijOkno } from '../api/zapis.ts';
import { zebro } from '../roznica/podciag.ts';
import { rzutBelki } from '@strzemie/edycja/kierunki';
import { useWidok } from '../stan/widok.ts';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import { Schemat } from './Schemat.tsx';
import { PRZYKLADY_TRZY_OSIE } from './trzy-osie.ts';
import { PRZYKLADY_ZE_STUDIOW } from './ze-studiow.ts';
import css from './przyklady.module.css';

const WSZYSTKIE = [...PRZYKLADY, ...PRZYKLADY_ZE_STUDIOW, ...PRZYKLADY_TRZY_OSIE];

/** Belka z pytaniem, na które odpowiada osobna strona z suwakiem. */
const NA_PODCIAGU = zebro(23_000);

/** Pierwsze zatrzymanie wskaźnika, a nie samo przejechanie nad galerią. */
const NAMYSL_MS = 120;

interface Wskazany {
  p: Przyklad;
  element: HTMLElement;
  /** Palec nie ma stanu „nad”, więc pierwsze stuknięcie pokazuje opis, a belkę otwiera przycisk w opisie. */
  dotyk: boolean;
}

export function Galeria({ otwarty, onWybierz }: { otwarty: Projekt; onWybierz: (projekt: Projekt) => void }) {
  const [wskazany, wskaz] = useState<Wskazany | null>(null);
  const zegar = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wskaznik = useRef('');
  const idOpisu = useId();
  useEffect(() => () => clearTimeout(zegar.current), []);
  const schowaj = () => {
    clearTimeout(zegar.current);
    wskaz(null);
  };
  return (
    <>
      <ul className={css.lista}>
        {WSZYSTKIE.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={css.belka}
              aria-current={p.projekt === otwarty || undefined}
              aria-describedby={wskazany?.p === p ? idOpisu : undefined}
              onPointerDown={(e) => { wskaznik.current = e.pointerType; }}
              onPointerEnter={(e: PointerEvent<HTMLButtonElement>) => {
                if (e.pointerType !== 'mouse') return;
                const element = e.currentTarget;
                clearTimeout(zegar.current);
                // Gdy opis jest już otwarty, przechodzi na sąsiednią belkę od razu.
                if (wskazany) wskaz({ p, element, dotyk: false });
                else zegar.current = setTimeout(() => wskaz({ p, element, dotyk: false }), NAMYSL_MS);
              }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') schowaj(); }}
              onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) wskaz({ p, element: e.currentTarget, dotyk: false }); }}
              onBlur={() => { if (!wskazany?.dotyk) schowaj(); }}
              onClick={(e) => {
                // Naciśnięcie klawisza nie ma wskaźnika i liczy się jak kliknięcie myszą.
                if (e.detail > 0 && wskaznik.current === 'touch') wskaz({ p, element: e.currentTarget, dotyk: true });
                else onWybierz(p.projekt);
              }}
            >
              <Schemat projekt={rzutBelki(p.projekt, 'boku')} szerokosc={248} prostopadle={przestrzenBelki(p.projekt) ? rzutBelki(p.projekt, 'gory').obciazenia : []} />
              <span>{p.projekt.nazwa}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={css.belka} onClick={() => { zamknijOkno(); useWidok.setState({ strona: 'podciag' }); }}>
            <Schemat projekt={NA_PODCIAGU} szerokosc={248} />
            <span>Dlaczego w Robocie zniknął moment nad podciągiem?</span>
          </button>
        </li>
      </ul>
      <Popover.Root open={wskazany !== null} onOpenChange={(o) => { if (!o) schowaj(); }}>
        <Popover.Portal>
          <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.warstwa}`} anchor={wskazany?.element ?? null} side="bottom" sideOffset={-6} collisionPadding={8} data-dotyk={wskazany?.dotyk || undefined}>
            <Popover.Popup id={idOpisu} className={`${NAKLADKA.dymek} ${css.opis}`} aria-label={wskazany?.p.projekt.nazwa} initialFocus={false} finalFocus={false}>
              {wskazany ? (
                <>
                  <p>{wskazany.p.pokazuje}</p>
                  {wskazany.p.uwagi.map((u) => <p key={u}>{u}</p>)}
                  {wskazany.dotyk ? <Przycisk znak={FolderOpen} wariant="glowny" onClick={() => onWybierz(wskazany.p.projekt)}>Otwórz belkę</Przycisk> : null}
                </>
              ) : null}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
