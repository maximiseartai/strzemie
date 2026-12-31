import { useMemo } from 'react';
import { przekrojRittera, type PrzekrojRittera, type Rachunek, type Uklad } from '@strzemie/uklady';
import { reakcjePodpor } from '@strzemie/metody';
import { Kroki as KrokiRownan } from '../obliczenia/Slad.tsx';
import { grot } from '../schemat/ksztalty.ts';
import { dana } from './liczby.ts';
import { Plotno } from './Plotno.tsx';
import { Nazwy, Obciazenia, Podpis, Podpory, pretNaEkranie, Przeguby, Schemat, type Rzut } from './rysunek/index.ts';
import { ReakcjeNaRysunku } from './RysunekPrzekroju.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Px = readonly [number, number];

const MARGINES = { gora: 64, prawo: 70, dol: 74, lewo: 70 };

const ZA_PRETEM = 22;

const NAJDLUZSZA_STRZALKA = 34;

const ODSTEP_PODPISU = 18;

const lamana = (punkty: readonly Px[]): string => punkty.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

interface PrzecietyPret {
  id: string;
  srodek: Px;
  wezel: Px;
  naZewnatrz: Px;
  strzalka: number;
}

function przecietePrety(uklad: Uklad, przekroj: PrzekrojRittera, rzut: Rzut): PrzecietyPret[] {
  return przekroj.ciecie.map((id) => {
    const nr = uklad.prety.findIndex((p) => p.id === id);
    const { a, b } = pretNaEkranie(uklad, nr, rzut);
    const [wezel, drugi] = przekroj.czesc.wezly.includes(wymagane(uklad.prety[nr], 'pręt').od) ? [a, b] : [b, a];
    const [dx, dy] = [drugi[0] - wezel[0], drugi[1] - wezel[1]];
    const L = Math.hypot(dx, dy);

    return { id, wezel, srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], naZewnatrz: [dx / L, dy / L], strzalka: Math.min(NAJDLUZSZA_STRZALKA, 0.34 * L) };
  });
}

function liniaCiecia(prety: readonly PrzecietyPret[]): string {
  const srodki = prety.map((p) => p.srodek).toSorted((a, b) => a[1] - b[1]);
  const [pierwszy, ostatni] = [wymagane(srodki[0], 'środek'), wymagane(srodki.at(-1), 'środek')];
  const [dx, dy] = [ostatni[0] - pierwszy[0], ostatni[1] - pierwszy[1]];
  const L = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [(dx / L) * ZA_PRETEM, (dy / L) * ZA_PRETEM];

  return lamana([[pierwszy[0] - ux, pierwszy[1] - uy], ...srodki, [ostatni[0] + ux, ostatni[1] + uy]]);
}

function SilaPreta({ pret: { wezel, srodek: [x, y], naZewnatrz: [ux, uy], strzalka }, szukany }: { pret: PrzecietyPret; szukany: boolean }) {
  const [kx, ky] = [x + ux * strzalka, y + uy * strzalka];

  return (
    <g className={css.silaRittera} data-szukana={szukany || undefined}>
      <path className={css.pretRittera} d={lamana([wezel, [x, y]])} />
      <path className={css.trzonRittera} d={lamana([[x, y], [kx - ux * 8, ky - uy * 8]])} />
      <path className={css.grotRittera} d={grot(kx, ky, ux, uy, 10)} />
    </g>
  );
}

function PodpisSzukanej({ prety: [szukany, ...inne] }: { prety: readonly PrzecietyPret[] }) {
  const { id, srodek: [x, y], naZewnatrz: [ux, uy], strzalka } = wymagane(szukany, 'szukany pręt');
  const [ox, oy] = [inne.reduce((s, p) => s + p.srodek[0], 0) / inne.length, inne.reduce((s, p) => s + p.srodek[1], 0) / inne.length];
  const strona = (ox - x) * -uy + (oy - y) * ux > 0 ? -1 : 1;
  const [px, py] = [x + (ux * strzalka) / 2 - uy * strona * ODSTEP_PODPISU, y + (uy * strzalka) / 2 + ux * strona * ODSTEP_PODPISU];

  return <Podpis x={px} y={py + 4} tekst={`N ${id}`} kotwica="middle" mocny />;
}

function jestBlisko({ wezly }: Uklad, { x, y }: { x: number; y: number }): boolean {
  const [xs, ys] = [wezly.map((w) => w.x), wezly.map((w) => w.y)];
  const [lewy, prawy, dolny, gorny] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zapas = (prawy - lewy) / 2;

  return x >= lewy - zapas && x <= prawy + zapas && y >= dolny - zapas && y <= gorny + zapas;
}

function PunktMomentow({ uklad, punkt, rzut }: { uklad: Uklad; punkt: { x: number; y: number }; rzut: Rzut }) {
  const [x, y] = rzut.px(punkt.x, punkt.y);
  const wezel = uklad.wezly.some((w) => Math.hypot(w.x - punkt.x, w.y - punkt.y) < 1e-6);

  return (
    <g className={css.punktRittera}>
      <circle cx={x} cy={y} r={9} />
      {wezel ? null : <Podpis x={x + 14} y={y + 4} tekst="R" kotwica="start" mocny />}
    </g>
  );
}

function RysunekRittera({ uklad, rachunek, przekroj }: { uklad: Uklad; rachunek: Rachunek; przekroj: PrzekrojRittera }) {
  const reakcje = useMemo(() => reakcjePodpor(rachunek), [rachunek]);
  const { czesc } = przekroj;
  const punkt = useMemo(() => (przekroj.punkt && jestBlisko(uklad, przekroj.punkt) ? przekroj.punkt : null), [uklad, przekroj]);
  const zostaje = useMemo(() => ({ ...uklad, prety: uklad.prety.filter((p) => czesc.prety.includes(p.id)) }), [uklad, czesc]);
  const pole = useMemo(() => (punkt ? { ...uklad, wezly: [...uklad.wezly, { id: 'R', ...punkt, z: 0 }] } : uklad), [uklad, punkt]);

  return (
    <Plotno uklad={pole} margines={MARGINES} najwyzej={320} opis={`${czesc.nazwa}. Zostaje część z węzłami ${czesc.wezly.join(', ')}.`}>
      {(rzut) => {
        const prety = przecietePrety(uklad, przekroj, rzut);

        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien />
            <Schemat uklad={zostaje} rzut={rzut} />
            {prety.map((p, i) => <SilaPreta key={p.id} pret={p} szukany={i === 0} />)}
            <path className={css.liniaRittera} d={liniaCiecia(prety)} />
            <Podpory uklad={uklad} rzut={rzut} />
            <Przeguby uklad={uklad} rzut={rzut} />
            <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} />
            <ReakcjeNaRysunku uklad={uklad} reakcje={reakcje} rzut={rzut} wCzesci={(id) => czesc.wezly.includes(id)} />
            <Nazwy uklad={uklad} rzut={rzut} />
            <PodpisSzukanej prety={prety} />
            {punkt ? <PunktMomentow uklad={uklad} punkt={punkt} rzut={rzut} /> : null}
          </>
        );
      }}
    </Plotno>
  );
}

export function Ritter({ uklad, rachunek }: { uklad: Uklad; rachunek: Rachunek }) {
  const wybrany = usePrzemieszczenia((s) => s.pretRittera);
  const pierwszy = useMemo(() => uklad.prety.find((p) => 'ciecie' in przekrojRittera(rachunek, p.id))?.id ?? wymagane(uklad.prety[0], 'pręt').id, [uklad, rachunek]);
  const id = uklad.prety.find((p) => p.id === wybrany)?.id ?? pierwszy;
  const przekroj = useMemo(() => przekrojRittera(rachunek, id), [rachunek, id]);

  return (
    <>
      <div className={css.pary} role="group" aria-label="Pręt, którego siły szukamy">
        {uklad.prety.map((p) => <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => ustaw({ pretRittera: p.id })}>{p.id}</button>)}
      </div>
      {'powod' in przekroj ? <p>{przekroj.powod}</p> : (
        <>
          <RysunekRittera uklad={uklad} rachunek={rachunek} przekroj={przekroj} />
          {przekroj.czesc.kroki.map((k) => <p key={k.symbol}>{k.opis}</p>)}
          <KrokiRownan kroki={przekroj.czesc.kroki} odsloniete={przekroj.czesc.kroki.length} />
        </>
      )}
    </>
  );
}
