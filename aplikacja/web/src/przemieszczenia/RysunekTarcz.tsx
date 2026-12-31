import { useLayoutEffect } from 'react';
import { linie, punktWezelka, rozpietosc, skupione, type ObciazenieTarczy, type PodporaTarczy, type PunktSchematu, type ReakcjaPodpory, type RozwiazanieTarcz, type SchematTarcz } from '@strzemie/metody';
import { wymagane } from '@strzemie/silnik/wspolne';
import { doMiejsc } from '@strzemie/silnik/zapis';
import { Uchwyt } from '../przekroj/Uchwyt.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { grot, kreskowanie, kreskowanieSciany, luk as lukGrotu } from '../schemat/ksztalty.ts';
import { dana, W4 } from './liczby.ts';
import { lamana, type Punkt } from './rysunek/index.ts';
import { rozsunWRamce } from './rysunek/rozsun-napisy.ts';
import css from './przemieszczenia.module.css';

const [NAJNIZEJ, NAJWYZEJ, NAD, POD, LEWO, PRAWO] = [440, 660, 74, 104, 132, 132];

const [PRET_PODPORY, POL_PODLOZA, STRZALKA, PASMO, SIATKA_M] = [26, 11, 44, 20, 0.1];

const OCZEK_SIATKI = 14;

interface Rzut {
  x: (m: number) => number;
  y: (m: number) => number;
}

interface RzutSchematu extends Rzut {
  skala: number;
  wys: number;
}

function rzutSchematu({ odstepyPoziomoM, odstepyPionowoM }: SchematTarcz, szer: number, najwyzej: number): RzutSchematu {
  const [Lx, Ly] = [rozpietosc(odstepyPoziomoM), rozpietosc(odstepyPionowoM)];
  const wys = Math.min(Math.max(NAD + POD + ((szer - LEWO - PRAWO) * Ly) / Lx, NAJNIZEJ), najwyzej);
  const skala = Math.min((szer - LEWO - PRAWO) / Lx, (wys - NAD - POD) / Ly);
  const [x0, y0] = [LEWO + (szer - LEWO - PRAWO - Lx * skala) / 2, wys - POD - (wys - NAD - POD - Ly * skala) / 2];

  return { skala, wys, x: (m) => x0 + m * skala, y: (m) => y0 - m * skala };
}

const odOdcinka = ([x, y]: Punkt, [x0, y0]: Punkt, [x1, y1]: Punkt): number => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const t = Math.min(Math.max(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0), 1);

  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
};

const boki = (p: readonly Punkt[]): (readonly [Punkt, Punkt])[] => p.map((a, i) => [a, wymagane(p[(i + 1) % p.length], 'wierzchołek obrysu')]);

const wSrodku = ([x, y]: Punkt, p: readonly Punkt[]): boolean => boki(p).filter(([[x0, y0], [x1, y1]]) => y0 > y !== y1 > y && x < x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)).length % 2 === 1;

function miejsceNazwy(p: readonly Punkt[], otwarta: boolean): Punkt {
  if (otwarta) {
    const [a, b] = boki(p).slice(0, -1).reduce((naj, q) => (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) > Math.hypot(naj[1][0] - naj[0][0], naj[1][1] - naj[0][1]) ? q : naj));

    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }

  const [xs, ys] = [p.map((q) => q[0]), p.map((q) => q[1])];
  const [x0, y0, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const siatka = Array.from({ length: OCZEK_SIATKI ** 2 }, (_, i): Punkt => [x0 + (w * ((i % OCZEK_SIATKI) + 0.5)) / OCZEK_SIATKI, y0 + (h * (Math.floor(i / OCZEK_SIATKI) + 0.5)) / OCZEK_SIATKI]);
  const luz = (q: Punkt): number => (wSrodku(q, p) ? Math.min(...boki(p).map(([a, b]) => odOdcinka(q, a, b))) : -1);

  return siatka.reduce((naj, q) => (luz(q) > luz(naj) + 0.5 ? q : naj));
}

interface Strony {
  wLewo: boolean;
  wGore: boolean;
}

function strony({ odstepyPoziomoM, odstepyPionowoM }: SchematTarcz, { xM, yM }: Pick<PunktSchematu, 'xM' | 'yM'>): Strony {
  const wGore = yM === rozpietosc(odstepyPionowoM);

  return { wGore, wLewo: xM === 0 || (wGore && xM < rozpietosc(odstepyPoziomoM) / 2) };
}

function Podpora({ schemat, rodzaj, punkt, r }: { schemat: SchematTarcz; rodzaj: PodporaTarczy['rodzaj']; punkt: PunktSchematu; r: Rzut }) {
  const [x, y] = [r.x(punkt.xM), r.y(punkt.yM)];
  const { wLewo, wGore } = strony(schemat, punkt);

  if (rodzaj === 'pretPoziomy') {
    const s = wLewo ? -1 : 1;
    const xs = x + s * PRET_PODPORY;

    return <g><path className={css.pretTarcz} d={`M${x} ${y}H${xs}`} /><circle className={css.przegub} cx={xs} cy={y} r={4} /><path className={css.podlozeTarcz} d={`M${xs + 5 * s} ${y - POL_PODLOZA}V${y + POL_PODLOZA}${kreskowanieSciany(xs + 5 * s, y - POL_PODLOZA, y + POL_PODLOZA, s)}`} /></g>;
  }

  if (rodzaj === 'pretPionowy') {
    const s = wGore ? -1 : 1;
    const ys = y + s * PRET_PODPORY;

    return <g><path className={css.pretTarcz} d={`M${x} ${y}V${ys}`} /><circle className={css.przegub} cx={x} cy={ys} r={4} /><path className={css.podlozeTarcz} d={`M${x - POL_PODLOZA} ${ys + 5 * s}H${x + POL_PODLOZA}${kreskowanie(x - POL_PODLOZA, x + POL_PODLOZA, wGore ? ys - 11 : ys + 5, 6)}`} /></g>;
  }

  return <path className={css.podlozeTarcz} d={`M${x} ${y}L${x - 8} ${y + 14}H${x + 8}ZM${x - POL_PODLOZA - 2} ${y + 14}H${x + POL_PODLOZA + 2}${kreskowanie(x - POL_PODLOZA, x + POL_PODLOZA, y + 14, 6)}`} />;
}

function StrzalkaSily({ koniec: [x, y], kierunek: [ux, uy], opis, klasa }: { koniec: Punkt; kierunek: Punkt; opis: string; klasa: string | undefined }) {
  return (
    <g>
      <g className={klasa}><path d={lamana([[x - ux * STRZALKA, y - uy * STRZALKA], [x - ux * 8, y - uy * 8]])} /><path d={grot(x, y, ux, uy, 11)} /></g>
      <text className={css.kat} x={x - ux * (STRZALKA + 10)} y={y - uy * (STRZALKA + 10) + 4} textAnchor={ux > 0.3 ? 'end' : ux < -0.3 ? 'start' : 'middle'}>{opis}</text>
    </g>
  );
}

function RysunekObciazenia({ o, r }: { o: ObciazenieTarczy; r: Rzut }) {
  const [x, y] = [r.x(o.xM), r.y(o.yM)];

  switch (o.rodzaj) {
    case 'sila': {
      const { poziomoKN, pionowoKN } = skupione({ ...o, PkN: 1 });

      return o.PkN === 0 ? null : <StrzalkaSily koniec={[x, y]} kierunek={[poziomoKN, -pionowoKN]} opis={`${dana(o.PkN)} kN`} klasa={css.strzalkaSily} />;
    }

    case 'moment': {
      if (o.MkNm === 0) return null;
      const luk = o.MkNm > 0 ? lukGrotu(x, y, 17, 17, 150, 390, 9) : lukGrotu(x, y, 17, 17, 30, -210, 9);

      return <g><g className={css.strzalkaSily}><path d={luk.linia} fill="none" /><path d={luk.grot} /></g><text className={css.kat} x={x} y={y - 26} textAnchor="middle">{dana(Math.abs(o.MkNm))} kNm</text></g>;
    }

    case 'ciagle': {
      const poziomo = o.kierunek === 'poziomo';
      const koniec: Punkt = poziomo ? [r.x(o.xM + o.dlugoscM), y] : [x, r.y(o.yM + o.dlugoscM)];
      const ile = Math.max(Math.round(Math.hypot(koniec[0] - x, koniec[1] - y) / 22), 1);
      const miejsca = Array.from({ length: ile + 1 }, (_, i): Punkt => [x + ((koniec[0] - x) * i) / ile, y + ((koniec[1] - y) * i) / ile]);
      const [ux, uy] = poziomo ? [0, Math.sign(o.qKNm)] : [Math.sign(o.qKNm), 0];
      const [bx, by] = poziomo ? [0, -PASMO] : [-PASMO, 0];

      return o.qKNm === 0 ? null : (
        <g>
          <g className={css.strzalkaSily}>
            <path fill="none" d={lamana([[x + bx, y + by], [koniec[0] + bx, koniec[1] + by]])} />
            {miejsca.map(([px, py]) => <path key={`${px} ${py}`} d={`${lamana([[px + bx, py + by], [px, py]])}${grot(ux + uy > 0 ? px : px + bx, ux + uy > 0 ? py : py + by, ux, uy, 7)}`} strokeWidth={1.25} />)}
          </g>
          <text className={css.kat} x={poziomo ? (x + koniec[0]) / 2 : x - PASMO - 6} y={poziomo ? y - PASMO - 7 : (y + koniec[1]) / 2 + 4} textAnchor={poziomo ? 'middle' : 'end'}>q = {dana(Math.abs(o.qKNm))} kN/m</text>
        </g>
      );
    }

    default: return o satisfies never;
  }
}

function StrzalkiReakcji({ schemat, reakcja: { punkt, rodzaj, poziomoKN, pionowoKN }, r }: { schemat: SchematTarcz; reakcja: ReakcjaPodpory; r: Rzut }) {
  const [x, y] = [r.x(punkt.xM), r.y(punkt.yM)];
  const { wLewo, wGore } = strony(schemat, punkt);
  const [bok, pion] = [wLewo ? -1 : 1, wGore && rodzaj === 'pretPionowy' ? -1 : 1];
  const [zaBokiem, zaPodpora] = [rodzaj === 'przegub' ? 14 : PRET_PODPORY + 16, rodzaj === 'przegub' ? 26 : PRET_PODPORY + 16];
  const koniecPoziomo = x + bok * (poziomoKN * bok < 0 ? zaBokiem : zaBokiem + STRZALKA);
  const koniecPionowo = y + pion * (pionowoKN * pion > 0 ? zaPodpora : zaPodpora + STRZALKA);

  return (
    <>
      {poziomoKN === 0 ? null : <StrzalkaReakcji koniec={[koniecPoziomo, y]} kierunek={[Math.sign(poziomoKN), 0]} opis={`${W4(Math.abs(poziomoKN))} kN`} naBoku={[x + bok * (zaBokiem + STRZALKA + 6), y + 4, bok < 0 ? 'end' : 'start']} />}
      {pionowoKN === 0 ? null : <StrzalkaReakcji koniec={[x, koniecPionowo]} kierunek={[0, -Math.sign(pionowoKN)]} opis={`${W4(Math.abs(pionowoKN))} kN`} naBoku={[x + 8, y + pion * (zaPodpora + STRZALKA / 2) + 4, 'start']} />}
    </>
  );
}

function StrzalkaReakcji({ koniec: [x, y], kierunek: [ux, uy], opis, naBoku: [tx, ty, kotwica] }: { koniec: Punkt; kierunek: Punkt; opis: string; naBoku: readonly [number, number, 'start' | 'end'] }) {
  return <g><g className={css.strzalkaReakcji}><path d={lamana([[x - ux * STRZALKA, y - uy * STRZALKA], [x - ux * 8, y - uy * 8]])} /><path d={grot(x, y, ux, uy, 11)} /></g><text className={css.kat} x={tx} y={ty} textAnchor={kotwica}>{opis}</text></g>;
}

interface OdstepNaRysunku {
  srodek: number;
  odstep: number;
}

function srodki(odstepyM: readonly number[]): OdstepNaRysunku[] {
  let od = 0;

  return odstepyM.map((odstep) => {
    const srodek = od + odstep / 2;
    od += odstep;

    return { srodek, odstep };
  });
}

function Wymiary({ schemat: { odstepyPoziomoM, odstepyPionowoM }, r }: { schemat: SchematTarcz; r: Rzut }) {
  const [prawo, gora] = [r.x(rozpietosc(odstepyPoziomoM)), r.y(rozpietosc(odstepyPionowoM))];
  const [yLinii, xLinii] = [r.y(0) + 78, prawo + 84];

  return (
    <g className={css.wymiaryTarcz}>
      <path d={`M${r.x(0)} ${yLinii}H${prawo}${linie(odstepyPoziomoM).map((m) => `M${r.x(m) - 4} ${yLinii + 4}l8 -8`).join('')}M${xLinii} ${r.y(0)}V${gora}${linie(odstepyPionowoM).map((m) => `M${xLinii - 4} ${r.y(m) + 4}l8 -8`).join('')}`} />
      {srodki(odstepyPoziomoM).map(({ srodek, odstep }) => <text key={`a${srodek}`} x={r.x(srodek)} y={yLinii + 16} textAnchor="middle">{dana(odstep)}</text>)}
      {srodki(odstepyPionowoM).map(({ srodek, odstep }) => <text key={`b${srodek}`} x={xLinii + 9} y={r.y(srodek) + 4}>{dana(odstep)}</text>)}
    </g>
  );
}

const klasaPreta = (silaKN: number): string | undefined => (silaKN === 0 ? css.pretTarcz : silaKN > 0 ? css.pretRozciaganyTarcz : css.pretSciskanyTarcz);

const NazwaTarczy = ({ nazwa, srodek: [x, y] }: { nazwa: string; srodek: Punkt }) => <g className={css.nazwaTarczy}><circle cx={x} cy={y} r={11} /><text x={x} y={y + 4.5} textAnchor="middle">{nazwa}</text></g>;

const naSiatce = (v: number, dokladnie: boolean): number => doMiejsc(Math.round(v / (dokladnie ? SIATKA_M / 10 : SIATKA_M)) * (dokladnie ? SIATKA_M / 10 : SIATKA_M), 3);

interface Props {
  schemat: SchematTarcz;
  r: RozwiazanieTarcz;
  obciazenia: readonly ObciazenieTarczy[];
  zSilami: boolean;
  onZmiana: ((nr: number, o: ObciazenieTarczy) => void) | null;
}

export function RysunekTarcz({ schemat, r: { punkty, sily }, obciazenia, zSilami, onZmiana }: Props) {
  const [ramka, szer, element] = useSzerokosc(900);
  const r = rzutSchematu(schemat, szer, zSilami ? NAJWYZEJ : NAJNIZEJ);
  const wgKlucza = new Map(punkty.map((p) => [p.klucz, p]));
  const [xs, ys] = [linie(schemat.odstepyPoziomoM), linie(schemat.odstepyPionowoM)];
  const naEkranie = ([pion, poziom]: readonly [number, number]): Punkt => [r.x(wymagane(xs[pion], 'pionowa linia schematu')), r.y(wymagane(ys[poziom], 'pozioma linia schematu'))];

  useLayoutEffect(() => rozsunWRamce(element));

  return (
    <div ref={ramka} className={css.plotno}>
      <svg className={css.wykreslny} width={szer} height={r.wys} role="group" aria-label={zSilami ? 'Rysunek zestawieniowy z reakcjami i siłami w prętach' : `Układ ${schemat.tarcze.length} tarcz z obciążeniem`}>
        <Wymiary schemat={schemat} r={r} />
        {schemat.podpory.map((p) => <Podpora key={`${p.punkt.join(':')} ${p.rodzaj}`} schemat={schemat} rodzaj={p.rodzaj} punkt={punktWezelka(wgKlucza, p.punkt)} r={r} />)}
        {schemat.tarcze.map((t) => {
          const p = t.obrys.map(naEkranie);

          return t.otwarta ? <g key={t.nazwa}><path className={css.tarczaPretowa} d={lamana(p)} /><path className={css.wnetrzeTarczyPretowej} d={lamana(p)} /></g> : <path key={t.nazwa} className={css.tarczaPelna} d={`${lamana(p)}Z`} />;
        })}
        {schemat.prety.map(([a, b], nr) => <path key={`${a.join(':')} ${b.join(':')}`} className={klasaPreta(zSilami ? sily?.prety[nr]?.silaKN ?? 0 : 0)} d={lamana([naEkranie(a), naEkranie(b)])} />)}
        {punkty.map((p) => <circle key={p.klucz} className={css.przegub} cx={r.x(p.xM)} cy={r.y(p.yM)} r={4.5} />)}
        {schemat.tarcze.map((t) => <NazwaTarczy key={t.nazwa} nazwa={t.nazwa} srodek={miejsceNazwy(t.obrys.map(naEkranie), t.otwarta ?? false)} />)}
        {obciazenia.map((o, i) => <RysunekObciazenia key={i} o={o} r={r} />)}
        {zSilami && sily ? (
          <>
            {sily.reakcje.map((q) => <StrzalkiReakcji key={`${q.punkt.nazwa} ${q.rodzaj}`} schemat={schemat} reakcja={q} r={r} />)}
            {sily.prety.map((q) => <text key={`${q.od.nazwa}${q.do.nazwa}`} className={css.kat} x={(r.x(q.od.xM) + r.x(q.do.xM)) / 2 + 8} y={(r.y(q.od.yM) + r.y(q.do.yM)) / 2 - 5}>{W4(q.silaKN)}</text>)}
          </>
        ) : null}
        {punkty.map((p) => <text key={p.nazwa} className={css.kat} x={r.x(p.xM) + 7} y={r.y(p.yM) - 8}>{p.nazwa}</text>)}
        {onZmiana ? obciazenia.map((o, i) => <Uchwyt key={i} x={r.x(o.xM)} y={r.y(o.yM)} co="sila" zapamietaj={() => () => onZmiana(i, o)} onPrzesun={(x, y, dokladnie) => onZmiana(i, { ...o, xM: naSiatce((x - r.x(0)) / r.skala, dokladnie), yM: naSiatce((r.y(0) - y) / r.skala, dokladnie) })}>{null}</Uchwyt>) : null}
      </svg>
    </div>
  );
}
