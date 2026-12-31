import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Check } from 'lucide-react';
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';
import { gest } from '../ui/gest.ts';
import { Dymek, KRESKA, NAKLADKA } from '../ui/index.tsx';
import { ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { reka } from './ekran.ts';
import { rozmiarZnacznika, WYMIARY_ZNACZNIKA, type MiejsceZnacznika } from './miejsce-znacznika.ts';
import { OSIE_XYZ, WZDLUZ_OSI, type WidokWzdluzOsi } from './osie.ts';
import type { Okno } from './prawo.ts';
import { iloczyn, osieKamery, type Kamera } from './rzut.ts';
import { useUstepuje } from './useUstepuje.ts';
import css from './znacznik.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const ZNAK: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };

const PROG_OBROTU_PX = 4;

interface Props {
  k: Kamera;
  widok: IdWidoku | null;
  patrz: (widok: IdWidoku) => void;
  rysowana?: Os | null;
  wzdluzOsi?: WidokWzdluzOsi;
  okno: Okno;
  miejsce: MiejsceZnacznika;
}

const opis = (id: IdWidoku) => wymagane(WIDOKI_KAMERY.find((w) => w.id === id), 'widok kamery');

type Wymiary = (typeof WYMIARY_ZNACZNIKA)[keyof typeof WYMIARY_ZNACZNIKA];

function naTarczy(k: Kamera, { pole }: Wymiary) {
  const { prawo, gora } = osieKamery(k);

  return (kierunek: Punkt, dlugosc: number): readonly [number, number] => [pole / 2 + dlugosc * iloczyn(kierunek, prawo), pole / 2 - dlugosc * iloczyn(kierunek, gora)];
}

function Rysunek({ k, w, rysowana, wskazana, onSciana }: { k: Kamera; w: Wymiary; rysowana: Os | null; wskazana?: (os: Os) => IdWidoku; onSciana?: (os: Os) => void }) {
  const T = naTarczy(k, w);
  const srodek = w.pole / 2;

  return (
    <svg className={css.tarcza} viewBox={`0 0 ${w.pole} ${w.pole}`} aria-hidden>
      {OSIE_XYZ.map(({ os }) => {
        const [a, b] = OSIE_XYZ.filter((q) => q.os !== os).map((q) => T(q.kierunek, w.sciana));
        const [p, q] = [wymagane(a, 'bok ściany'), wymagane(b, 'bok ściany')];
        const d = `M${srodek} ${srodek}L${p.join(' ')}L${p[0] + q[0] - srodek} ${p[1] + q[1] - srodek}L${q.join(' ')}Z`;

        return <path key={os} className={css.sciana} d={d} data-rysowana={rysowana === os || undefined} data-sciana={wskazana?.(os)} onClick={onSciana ? () => onSciana(os) : undefined} />;
      })}
      {OSIE_XYZ.map(({ litera, kierunek }) => {
        const [x, y] = T(kierunek, w.os);

        return <line key={litera} className={css.os} x1={srodek} y1={srodek} x2={x} y2={y} />;
      })}
    </svg>
  );
}

export const ZnacznikOsi = (props: Props) => (props.okno.szer > 0 && props.okno.wys > 0 ? <NaMiejscu {...props} /> : null);

function NaMiejscu({ okno, miejsce, ...reszta }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const ustepuje = useUstepuje(ref);
  const styl = { left: okno.lewo, bottom: okno.dol + miejsce.nadDolemRysunku } satisfies CSSProperties;

  return <div ref={ref} className={css.miejsce} style={styl} data-znacznik-osi="" data-ustepuje={ustepuje || undefined}>{rozmiarZnacznika(okno, miejsce) === 'maly' ? <Maly {...reszta} /> : <Duzy {...reszta} />}</div>;
}

type Srodek = Omit<Props, 'okno' | 'miejsce'>;

function Duzy({ k, widok, patrz, rysowana = null, wzdluzOsi = WZDLUZ_OSI }: Srodek) {
  const w = WYMIARY_ZNACZNIKA.duzy;
  const nacisniety = useRef<{ x: number; y: number } | null>(null);
  const { oko } = osieKamery(k);
  const T = naTarczy(k, w);
  const przelacz = (id: IdWidoku) => patrz(widok === id ? 'start' : id);

  const wcisnij = (e: PointerEvent) => {
    e.stopPropagation();
    nacisniety.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  };

  const rusz = (e: PointerEvent) => {
    const od = nacisniety.current;

    if (!od || Math.hypot(e.clientX - od.x, e.clientY - od.y) < PROG_OBROTU_PX) return;

    nacisniety.current = null;

    if (reka.przyjmie(e)) reka.poloz(e, 'obrot');
  };

  return (
    <div ref={gest} className={css.znacznik} role="group" aria-label="Skąd patrzysz" onPointerDown={wcisnij} onPointerMove={rusz} onPointerUp={() => { nacisniety.current = null; }} onDoubleClick={(e) => e.stopPropagation()}>
      <Rysunek k={k} w={w} rysowana={rysowana} wskazana={(os) => wzdluzOsi[os]} onSciana={(os) => przelacz(wzdluzOsi[os])} />
      {OSIE_XYZ.toSorted((a, b) => iloczyn(a.kierunek, oko) - iloczyn(b.kierunek, oko)).map(({ litera, os, kierunek }) => {
        const { nazwa, klawisz } = opis(wzdluzOsi[os]);
        const [x, y] = T(kierunek, w.os);

        return (
          <Dymek key={litera} tresc={`${nazwa}, klawisz ${klawisz}`} strona="right">
            <button type="button" className={css.kolo} style={{ left: x, top: y }} aria-label={nazwa} aria-pressed={widok === wzdluzOsi[os]} aria-keyshortcuts={klawisz} onClick={() => przelacz(wzdluzOsi[os])}>{litera}</button>
          </Dymek>
        );
      })}
      <Dymek tresc={`Z ukosa, klawisz ${opis('start').klawisz}`} strona="right">
        <button type="button" className={css.zUkosa} aria-label="Z ukosa" aria-pressed={widok === 'start'} aria-keyshortcuts={opis('start').klawisz} onClick={() => patrz('start')}><ZnakZUkosa strokeWidth={KRESKA} /></button>
      </Dymek>
    </div>
  );
}

function Maly({ k, widok, patrz, rysowana = null }: Srodek) {
  const w = WYMIARY_ZNACZNIKA.maly;
  const T = naTarczy(k, w);

  return (
    <Menu.Root>
      <Menu.Trigger className={css.przycisk} aria-label="Skąd patrzysz, osie XYZ" onPointerDown={(e) => e.stopPropagation()}>
        <Rysunek k={k} w={w} rysowana={rysowana} />
        {OSIE_XYZ.map(({ litera, kierunek }) => {
          const [x, y] = T(kierunek, w.os + w.kolo);

          return <span key={litera} className={css.litera} style={{ left: x, top: y }} aria-hidden>{litera}</span>;
        })}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} side="top" align="start">
          <Menu.Popup className={NAKLADKA.menu}>
            {WIDOKI_KAMERY.map(({ id, nazwa }) => {
              const Z = ZNAK[id];

              return <Menu.Item key={id} className={NAKLADKA.pozycja} onClick={() => patrz(id)}><Z strokeWidth={KRESKA} />{nazwa}{id === widok ? <Check className={NAKLADKA.ptaszek} size={16} /> : null}</Menu.Item>;
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
