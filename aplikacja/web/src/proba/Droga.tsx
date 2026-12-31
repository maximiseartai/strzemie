/** Droga obciążenia: od zera, przez nazwane przystanki, do pęknięcia. */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { zJednostka } from '../format.ts';
import type { Pokaz } from '../stan/pokaz.ts';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { Przycisk } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakPekniecia, ZnakPlyniecia, ZnakRys, type Znak } from '../ui/znaki.tsx';
import { suwak as suwakZKoncem } from '../gest/bez-ruchu.ts';
import css from './droga.module.css';
import type { Prowadzenie } from './prowadzenie.ts';
import type { Przystanek, RodzajPrzystanku } from './zdarzenia.ts';
import { zszyj } from '../zszyj.ts';

/** Połowa gałki. Oś zaczyna się tam, gdzie stoi jej środek przy zerze, px. */
const GALKA = 8;
/** Między sąsiednimi podpisami, px. */
const ODSTEP = 8;
/** To, co przycisk ma poza nazwą: znak, odstęp i brzegi, px. Rysunek ma stałe pismo, więc i te wymiary są stałe. */
const POZA_NAZWA = 20 + 8 + 8 + 10;
const ZNAK: Record<RodzajPrzystanku, Znak> = { rysa: ZnakRys, plyniecie: ZnakPlyniecia, pekniecie: ZnakPekniecia };
/** Szacunek w `szerokoscTekstu` nie zna znaku procentu, a jest on szeroki jak półtorej litery. */
const szerokoscNapisu = (tekst: string): number => Math.ceil(szerokoscTekstu(tekst, PISMO)) + (tekst.includes('%') ? 5 : 0);
/** Podpis liczby nie może stać dalej od swojego miejsca, bo wyglądałby na podpis czegoś innego, px. */
const NAJDALEJ = 10;

/** Położenie na osi obciążenia, px. Wspólne dla suwaka, przystanków i ugięcia, więc kropki stoją jedna pod drugą. */
export const naOsi = (szerokosc: number, koniec: number) => (mnoznik: number): number => GALKA + Math.min(mnoznik / koniec, 1) * (szerokosc - 2 * GALKA);

interface Props {
  pokaz: Pokaz;
  przystanki: readonly Przystanek[];
  prowadzenie: Prowadzenie;
  szerokosc: number;
  /** Co czyta czytnik ekranu. */
  opis: () => string;
}

export function Droga({ pokaz, przystanki, prowadzenie, szerokosc, opis }: Props) {
  const { koniecOsi: koniec } = prowadzenie;
  const px = naOsi(szerokosc, koniec);
  const suwak = useRef<HTMLInputElement>(null);
  const przebyta = useRef<HTMLElement>(null);
  const tekst = useSyncExternalStore(pokaz.sluchaj, opis);
  const zaNami = useSyncExternalStore(pokaz.sluchaj, () => (pokaz.t >= 0 ? przystanki.length : przystanki.filter((p) => p.mnoznik <= pokaz.mnoznik).length));
  useLayoutEffect(() => {
    const ustaw = () => {
      if (suwak.current) suwak.current.value = String(100 * pokaz.mnoznik);
      if (przebyta.current) przebyta.current.style.transform = `scaleX(${pokaz.mnoznik / koniec})`;
    };
    ustaw();
    return pokaz.sluchaj(ustaw);
  }, [pokaz, koniec]);
  return (
    <div className={css.droga} style={{ '--srodek': `${GALKA}px` }} data-rysunek="">
      <Przystanki przystanki={przystanki} zaNami={zaNami} px={px} szerokosc={szerokosc} onWybor={prowadzenie.idzDo} />
      <div className={css.tor}>
        <i className={css.calosc} />
        <i className={css.doPekniecia} style={{ width: px(pokaz.proba.mnoznikGraniczny) - GALKA }} />
        <i ref={przebyta} className={css.przebyta} />
        <i className={css.wpisane} style={{ left: px(1) }} />
        {przystanki.map((p, i) => <i key={p.nazwa} className={css.punkt} data-za={i < zaNami || undefined} style={{ left: px(p.mnoznik) }} />)}
        <input
          ref={suwak} type="range" min={0} max={100 * koniec} step="any" defaultValue={0} aria-label="Obciążenie" aria-valuetext={tekst}
          onPointerDown={suwakZKoncem(prowadzenie.chwyc, prowadzenie.pusc)}
          onInput={(e) => prowadzenie.prowadz(Number(e.currentTarget.value) / 100)} onKeyDown={prowadzenie.klawisz}
        />
      </div>
      <Procenty mnoznikGraniczny={pokaz.proba.mnoznikGraniczny} px={px} szerokosc={szerokosc} onWpisane={() => prowadzenie.idzNa(1)} />
    </div>
  );
}

interface PropsPrzystankow {
  przystanki: readonly Przystanek[];
  zaNami: number;
  px: (mnoznik: number) => number;
  szerokosc: number;
  onWybor: (p: Przystanek) => void;
}

/** Nazwy stoją jak najbliżej swoich miejsc. Gdy muszą się rozsunąć, kreska pokazuje, która do czego należy. */
function Przystanki({ przystanki, zaNami, px, szerokosc, onWybor }: PropsPrzystankow) {
  const napisy = przystanki.map((p) => ({ p, srodek: px(p.mnoznik), rozmiar: POZA_NAZWA + szerokoscNapisu(p.nazwa) }));
  const ustawione = zszyj(napisy, rozsun(napisy, 0, szerokosc, ODSTEP), 'miejsce napisu');

  return (
    <div className={css.przystanki}>
      <svg width={szerokosc} aria-hidden>
        {ustawione.map(([{ p, srodek: x, rozmiar }, srodek], i) => (
          <line key={p.nazwa} data-za={i < zaNami || undefined} x1={Math.min(Math.max(x, srodek - rozmiar / 2), srodek + rozmiar / 2)} y1="0" x2={x} y2="100%" />
        ))}
      </svg>
      {ustawione.map(([{ p, rozmiar }, srodek], i) => (
        <span key={p.nazwa} data-za={i < zaNami || undefined} style={{ left: srodek - rozmiar / 2, width: rozmiar }}>
          <Przycisk znak={ZNAK[p.rodzaj]} onClick={() => onWybor(p)}>{p.nazwa}</Przycisk>
        </span>
      ))}
    </div>
  );
}

const WPISANE = '100% to tyle, ile wpisano';

/** Skala pod osią: zero, obciążenie z projektu i pęknięcie. Odległość dwóch ostatnich to zapas. */
function Procenty({ mnoznikGraniczny, px, szerokosc, onWpisane }: { mnoznikGraniczny: number; px: (mnoznik: number) => number; szerokosc: number; onWpisane: () => void }) {
  const napisy = [{ tekst: '0%', x: px(0), waga: 1 }, { tekst: WPISANE, x: px(1), waga: 1e6 }, { tekst: zJednostka(100 * mnoznikGraniczny, 'procent'), x: px(mnoznikGraniczny), waga: 1 }]
    .map((n) => ({ ...n, srodek: n.x, rozmiar: szerokoscNapisu(n.tekst) + (n.tekst === WPISANE ? POZA_NAZWA : 0) }));
  const ustawione = zszyj(napisy, rozsun(napisy, 0, szerokosc, ODSTEP), 'miejsce napisu');

  return (
    <div className={css.procenty}>
      {ustawione.map(([n, srodek]) => {
        const styl = { left: srodek - n.rozmiar / 2 };
        if (n.tekst === WPISANE) return <span key={n.tekst} style={styl}><Przycisk znak={ZnakObciazenia} onClick={onWpisane}>{n.tekst}</Przycisk></span>;
        const przyBrzegu = Math.min(Math.max(n.x, n.rozmiar / 2), szerokosc - n.rozmiar / 2);
        return Math.abs(srodek - przyBrzegu) > NAJDALEJ ? null : <span key={n.tekst} style={styl}>{n.tekst}</span>;
      })}
    </div>
  );
}
