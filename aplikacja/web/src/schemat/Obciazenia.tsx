/** Obciążenia: rysunek, pola chwytania i podpisy z wartością. */
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { polozenie, wartosc, zakresPolozenia, type Cel, type KtoraWartosc } from './gest.ts';
import { grot, ksztaltPasma, luk, obrysOdcinkow, petlePasma, strzalkiOdcinkow, strzalkiPasma, strzalkiWzdluz } from './ksztalty.ts';
import { promienMomentu, tekstWartosci, type Pasmo, type PasmoRazem, type PodpisObciazenia, type Punktowe, type Uklad } from './uklad.ts';
import type { AdresWartosci, Chwyt } from './useGesty.ts';
import { PLYTKA } from '../ui/etykiety.ts';
import { otworzGrupe } from '../stan/widok.ts';
import css from './schemat.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Akcje {
  chwyc: (e: PointerEvent, chwyt: Chwyt) => void;
  zaznacz: (id: string) => void;
  otworz: (id: string) => void;
  edytuj: (adres: AdresWartosci) => void;
  klawiszPolozenia: (e: KeyboardEvent, cel: Cel) => void;
  klawiszWartosci: (e: KeyboardEvent, adres: AdresWartosci) => void;
}

interface Props {
  projekt: Projekt;
  os: OsX;
  uklad: Uklad;
  zaznaczone: string | null;
  edycja: AdresWartosci | null;
  /** Najmniejsze pole chwytania, px. Większe na ekranie dotykowym. */
  pole: number;
  akcje: Akcje;
}

const RODZAJ: Record<Obciazenie['rodzaj'], string> = {
  sila: 'siła', liniowe: 'obciążenie liniowe', moment: 'moment', skrecajacy: 'moment skręcający',
  skrecajace_liniowe: 'skręcanie rozłożone', pojazd: 'pojazd', temperatura: 'temperatura',
};

const CZESC: Record<KtoraWartosc, string> = { cala: 'wartość', poczatek: 'wartość na początku', koniec: 'wartość na końcu' };

export const nazwaObciazenia = (o: Obciazenie): string =>
  o.nazwa.toLowerCase().startsWith(RODZAJ[o.rodzaj]) ? o.nazwa : `${o.nazwa}, ${RODZAJ[o.rodzaj]}`;

export function Obciazenia(props: Props) {
  const { uklad } = props;

  const grupa = (id: string, rysunek: ReactNode) => (
    <g key={id} className={css.obciazenie} data-zaznaczone={id === props.zaznaczone || undefined}>{rysunek}</g>
  );

  // Siły rysują się na obciążeniach rozłożonych, inaczej pasmo zasłoniłoby groty.
  return (
    <>
      {uklad.pasma.map((p) => grupa(p.o.id, <RysunekPasma {...props} pasmo={p} />))}
      {uklad.razem ? <RysunekRazem razem={uklad.razem} /> : null}
      <LiniePodpisow podpisy={uklad.podpisy} />
      {uklad.punktowe.map((p) => grupa(p.o.id, <RysunekPunktowy {...props} punktowe={p} />))}
    </>
  );
}

/** Suwak położenia: strzałki przesuwają, wskaźnik chwyta. */
function suwak({ projekt, akcje }: Props, o: Obciazenie, cel: Cel & { co: 'obciazenie' }, nazwa: string) {
  const { min, max } = zakresPolozenia(projekt, cel);
  const x = polozenie(projekt, cel) ?? 0;

  return {
    role: 'slider',
    tabIndex: 0,
    'data-klucz': `${o.id}:${cel.czesc}`,
    'aria-label': `${nazwaObciazenia(o)}, ${nazwa}`,
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': x,
    'aria-valuetext': 'x1' in o && cel.czesc === 'calosc'
      ? `od ${liczba(o.x1, 'polozenie')} do ${liczba(o.x2, 'polozenie')} metra`
      : `${liczba(x, 'polozenie')} metra`,
    onFocus: () => akcje.zaznacz(o.id),
    onKeyDown: (e: KeyboardEvent) => akcje.klawiszPolozenia(e, cel),
    onPointerDown: (e: PointerEvent<SVGElement>) => {
      e.currentTarget.focus({ preventScroll: true });
      akcje.chwyc(e, { cel, wartosc: null, klik: () => akcje.otworz(o.id) });
    },
  } as const;
}

function RysunekPasma(props: Props & { pasmo: Pasmo }) {
  const { pasmo: { o, x1, x2, yBaza, tor, h1, h2, wzdluz }, pole } = props;
  const wys = Math.max(tor, Math.min(pole, 24));
  const y = yBaza - tor / 2 - wys / 2;
  const szerKrawedzi = Math.min(Math.max(pole * 0.6, 14), Math.max((x2 - x1) / 3, 10) + pole / 3);

  const krawedz = (czesc: 'poczatek' | 'koniec', x: number, na: number) => {
    const lewa = czesc === 'poczatek' ? x - szerKrawedzi * 0.6 : x - szerKrawedzi * 0.4;

    return (
      <g {...suwak(props, o, { co: 'obciazenie', id: o.id, czesc }, czesc === 'poczatek' ? 'początek' : 'koniec')} className={css.krawedz}>
        <rect className={css.pole} x={lewa} y={y} width={szerKrawedzi} height={wys} />
        <line className={css.kreskaKrawedzi} x1={x} x2={x} y1={yBaza - Math.max(Math.abs(na), 6)} y2={yBaza} />
        <rect className={css.uchwyt} x={x - 2.5} y={yBaza - tor / 2 - 5} width={5} height={10} rx={2.5} />
      </g>
    );
  };

  return (
    <>
      <g {...suwak(props, o, { co: 'obciazenie', id: o.id, czesc: 'calosc' }, 'położenie')} className={css.srodekPasma}>
        <rect className={css.pole} x={x1} y={y} width={Math.max(x2 - x1, 1)} height={wys} />
        <path className={css.pasmo} d={ksztaltPasma(x1, x2, yBaza, h1, h2)} />
        <path className={css.strzalkiPasma} d={wzdluz ? strzalkiWzdluz(x1, x2, yBaza, h1, h2, wzdluz) : (o.rodzaj === 'liniowe' ? strzalkiPasma : petlePasma)(x1, x2, yBaza, h1, h2)} />
      </g>
      {krawedz('poczatek', x1, h1)}
      {krawedz('koniec', x2, h2)}
    </>
  );
}

function RysunekPunktowy(props: Props & { punktowe: Punktowe }) {
  const { punktowe: { o, strzalki, kotwica }, uklad: { yGora, yDol }, os, pole } = props;
  const yOsi = (yGora + yDol) / 2;

  if (o.rodzaj === 'temperatura') {
    const y = o.roznica < 0 ? yDol + 2 : yGora - 2;

    return <line className={css.temperatura} x1={os.doPx(0)} x2={os.doPx(os.L)} y1={y} y2={y} />;
  }

  const cel = { co: 'obciazenie', id: o.id, czesc: 'calosc' } as const;

  if (o.rodzaj === 'moment' || o.rodzaj === 'skrecajacy') {
    const r = promienMomentu(yDol - yGora);
    const zegar = wartosc(o, 'cala') >= 0;

    const { linia, grot: g } = o.rodzaj === 'moment'
      ? luk(kotwica.x, yOsi, r, r, zegar ? 135 : 45, zegar ? 405 : -225, 9)
      : luk(kotwica.x, yOsi, 7, (yDol - yGora) / 2 + 5, zegar ? -125 : 125, zegar ? 115 : -115, 8);

    return (
      <g {...suwak(props, o, cel, 'położenie')} className={css.punkt}>
        <rect className={css.pole} x={kotwica.x - pole / 2} y={yOsi - Math.max(r, pole / 2)} width={pole} height={2 * Math.max(r, pole / 2)} />
        {o.rodzaj === 'moment' ? <circle className={css.kropka} cx={kotwica.x} cy={yOsi} r={2.5} /> : null}
        <path className={css.halo} d={linia} />
        <path className={css.trzon} d={linia} />
        <path className={css.grot} d={g} />
      </g>
    );
  }

  const yOgona = Math.min(...strzalki.map((s) => Math.min(s.yOd, s.yDo)));

  if (strzalki.some((s) => s.xOd !== s.x)) return <Pochylona {...props} s={wymagane(strzalki[0], 'strzałka')} />;
  const pierwsza = wymagane(strzalki[0], 'strzałka');
  const ostatnia = wymagane(strzalki.at(-1), 'strzałka');

  return (
    <g {...suwak(props, o, cel, 'położenie')} className={css.punkt}>
      {o.rodzaj === 'pojazd' ? (
        <line className={css.rama} x1={pierwsza.x - 4} x2={ostatnia.x + 4} y1={yOgona} y2={yOgona} />
      ) : null}
      {strzalki.map((s, i) => {
        const lewa = Math.max(s.x - pole / 2, s.polOd);
        const prawa = Math.min(s.x + pole / 2, s.polDo);
        const pozaBelka = s.x < os.doPx(0) - 0.5 || s.x > os.doPx(os.L) + 0.5;
        const kier = s.yDo > s.yOd ? 1 : -1;

        return (
          <g key={i} data-poza={pozaBelka || undefined}>
            <rect className={css.pole} x={lewa} y={yOgona - 4} width={Math.max(prawa - lewa, 4)} height={yGora - yOgona + 10} />
            <line className={css.halo} x1={s.x} x2={s.x} y1={s.yOd} y2={s.yDo - kier * 2} />
            <line className={css.trzon} x1={s.x} x2={s.x} y1={s.yOd} y2={s.yDo - kier * 7} />
            <path className={css.grot} d={grot(s.x, s.yDo, 0, kier, 10)} />
            {o.rodzaj === 'sila' ? <circle className={css.uchwyt} cx={s.x} cy={yOgona} r={4} /> : null}
          </g>
        );
      })}
    </g>
  );
}

/** Siła, która działa też wzdłuż belki. */
function Pochylona(props: Props & { punktowe: Punktowe; s: Punktowe['strzalki'][number] }) {
  const { punktowe: { o }, pole, s: { x, xOd, yOd, yDo } } = props;
  const [dx, dy] = [x - xOd, yDo - yOd];
  const dl = Math.hypot(dx, dy) || 1;

  return (
    <g {...suwak(props, o, { co: 'obciazenie', id: o.id, czesc: 'calosc' }, 'położenie')} className={css.punkt}>
      <rect className={css.pole} x={Math.min(x, xOd) - pole / 4} y={Math.min(yOd, yDo) - pole / 4} width={Math.abs(dx) + pole / 2} height={Math.abs(dy) + pole / 2} />
      <line className={css.halo} x1={xOd} y1={yOd} x2={x - (dx / dl) * 2} y2={yDo - (dy / dl) * 2} />
      <line className={css.trzon} x1={xOd} y1={yOd} x2={x - (dx / dl) * 7} y2={yDo - (dy / dl) * 7} />
      <path className={css.grot} d={grot(x, yDo, dx, dy, 10)} />
      <circle className={css.uchwyt} cx={xOd} cy={yOd} r={4} />
    </g>
  );
}

function LiniePodpisow({ podpisy }: { podpisy: readonly PodpisObciazenia[] }) {
  return podpisy.map((p) =>
    p.drogaOdRysunku ? <path key={`${p.id}:${p.ktora}`} pointerEvents="none" className={css.liniaPodpisu} d={`M${p.drogaOdRysunku.map((q) => `${zKropka(q.x)} ${zKropka(q.y)}`).join('L')}`} /> : null);
}

const otworzListe = () => otworzGrupe('obciazenia');

function RysunekRazem({ razem: { odcinki, yBaza, tor } }: { razem: PasmoRazem }) {
  const [x1, x2] = [wymagane(odcinki[0], 'odcinek wykresu').x1, wymagane(odcinki.at(-1), 'odcinek wykresu').x2];

  return (
    <g className={css.razem} onClick={otworzListe}>
      <rect className={css.pole} x={x1} y={yBaza - tor} width={x2 - x1} height={tor} />
      <path className={css.pasmo} d={obrysOdcinkow(odcinki, yBaza)} />
      <path className={css.strzalkiPasma} d={strzalkiOdcinkow(odcinki, yBaza)} />
    </g>
  );
}

function PodpisRazem({ razem: { opis, nazwa, wartosc: tekst, x, y, szerokosc }, pole }: { razem: PasmoRazem; pole: number }) {
  return (
    <g
      role="button" tabIndex={0} className={css.razem} aria-label={`${opis}, ${tekst}. Pokaż na liście`}
      onClick={otworzListe}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        otworzListe();
      }}
    >
      <rect className={css.pole} x={x - szerokosc / 2 - 2} y={y - pole / 2} width={szerokosc + 4} height={pole} />
      <rect className={css.plytka} x={x - szerokosc / 2} y={y - PLYTKA.wysokosc / 2} width={szerokosc} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
      <text x={x} y={y + 4.5} textAnchor="middle">
        <tspan className={css.nazwa}>{nazwa}</tspan>
        <tspan className={css.wartosc} dx={6}>{tekst}</tspan>
      </text>
    </g>
  );
}

export function Podpisy(props: Props) {
  const { projekt, uklad, zaznaczone, edycja, akcje } = props;

  const podpisy = uklad.podpisy.map((p) => {
    const o = wymagane(projekt.obciazenia.find((v) => v.id === p.id), 'obciążenie');
    const adres = { id: p.id, ktora: p.ktora };

    const cel: Cel | null = o.rodzaj === 'temperatura' ? null
      : { co: 'obciazenie', id: p.id, czesc: p.ktora === 'cala' ? 'calosc' : p.ktora };

    const w = wartosc(o, p.ktora);
    const lewa = p.x - p.szerokosc / 2;
    const edytowany = edycja?.id === p.id && edycja.ktora === p.ktora;

    return (
      <g
        key={`${p.id}:${p.ktora}`}
        role="slider"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={`${nazwaObciazenia(o)}, ${CZESC[p.ktora]}`}
        aria-valuemin={Math.min(-1000, w)}
        aria-valuemax={Math.max(1000, w)}
        aria-valuenow={w}
        aria-valuetext={tekstWartosci(o, p.ktora)}
        data-klucz={`${p.id}:${p.ktora}:wartosc`}
        data-zaznaczone={p.id === zaznaczone || undefined}
        className={css.podpis}
        style={edytowany ? { visibility: 'hidden' } : undefined}
        onFocus={() => akcje.zaznacz(p.id)}
        onKeyDown={(e) => akcje.klawiszWartosci(e, adres)}
        onPointerDown={(e) => {
          e.currentTarget.focus({ preventScroll: true });
          akcje.chwyc(e, { cel, wartosc: adres, klik: () => akcje.edytuj(adres) });
        }}
      >
        <rect className={css.pole} x={lewa - 2} y={p.y - props.pole / 2} width={p.szerokosc + 4} height={props.pole} />
        <rect className={css.plytka} x={lewa} y={p.y - PLYTKA.wysokosc / 2} width={p.szerokosc} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
        <text x={p.x} y={p.y + 4.5} textAnchor="middle">
          {p.nazwa ? <tspan className={css.nazwa}>{p.nazwa}</tspan> : null}
          <tspan className={css.wartosc} dx={p.nazwa ? 6 : 0}>{p.wartosc}</tspan>
          {p.dopisek ? <tspan className={css.nazwa} dx={6}>{p.dopisek}</tspan> : null}
        </text>
      </g>
    );
  });

  return <>{podpisy}{uklad.razem ? <PodpisRazem razem={uklad.razem} pole={props.pole} /> : null}</>;
}

export const opisPolozenia = (o: Obciazenie, cel: Cel & { co: 'obciazenie' }): string => {
  if (!('x1' in o)) return o.rodzaj === 'temperatura' ? '' : `x ${zJednostka(o.x, 'polozenie')}`;

  if (cel.czesc === 'poczatek') return `od ${zJednostka(o.x1, 'polozenie')}`;

  if (cel.czesc === 'koniec') return `do ${zJednostka(o.x2, 'polozenie')}`;

  return `${liczba(o.x1, 'polozenie')} do ${zJednostka(o.x2, 'polozenie')}`;
};
