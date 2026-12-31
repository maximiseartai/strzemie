import type { ReactNode } from 'react';
import type { DaneSlupa, DaneStopy, GeometriaSlupa, WynikStopy } from '@strzemie/silnik';
import { rzutTeczki, siatkaRzutu, type Rzut } from '@strzemie/strop';
import { liczba, zapis, zJednostka } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import type { OpisStropu } from './tresc.ts';
import css from './opis.module.css';

type Px = readonly [number, number];
export const n = (v: number): string => (Math.round(v * 10) / 10).toString();
export const odcinek = ([x1, y1]: Px, [x2, y2]: Px): string => `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;

interface PropsLancucha {
  punkty: readonly number[];
  naPx: (v: number) => number;
  stala: number;
  pion?: boolean;
  podpis: (dlugosc: number) => string;
}

export function Lancuch({ punkty, naPx, stala, pion = false, podpis }: PropsLancucha) {
  const px = (v: number): Px => (pion ? [stala, naPx(v)] : [naPx(v), stala]);
  const kreska = (v: number): string => { const [x, y] = px(v); return `M${n(x - 4)} ${n(y + 4)}L${n(x + 4)} ${n(y - 4)}`; };
  const przesla = punkty.slice(1).map((v, i) => ({ od: punkty[i]!, do: v }));
  return (
    <g className={css.wymiary}>
      <path d={odcinek(px(punkty[0]!), px(punkty.at(-1)!)) + punkty.map(kreska).join('')} />
      {przesla.map((p) => {
        const [x, y] = px((p.od + p.do) / 2);
        const tekst = podpis(p.do - p.od);
        const miesci = Math.abs(naPx(p.do) - naPx(p.od)) > (pion ? PISMO + 2 : szerokoscTekstu(tekst, PISMO) + 6);
        return miesci ? <text key={p.od} x={n(pion ? x - 7 : x)} y={n(pion ? y + 4 : y - 6)} textAnchor={pion ? 'end' : 'middle'}>{tekst}</text> : null;
      })}
    </g>
  );
}

const metry = (v: number): string => zapis(v, 2);
const MARGINES = { lewy: 116, prawy: 12, gora: 86, dol: 8 } as const;
const NAJWYZEJ = 280;
const KOLKO = 12;

export function RzutStropu({ o, szerokosc }: { o: OpisStropu; szerokosc: number }) {
  const r = rzutTeczki(o.t);
  return r ? <Rzut_ o={o} rzut={r.rzut} szerokosc={szerokosc} /> : null;
}

function Rzut_({ o, rzut, szerokosc }: { o: OpisStropu; rzut: Rzut; szerokosc: number }) {
  const s = siatkaRzutu(rzut);
  const wzdluz = rzut.podciagi === 'dlugosc';
  const skala = Math.min((szerokosc - MARGINES.lewy - MARGINES.prawy) / rzut.dlugosc, NAJWYZEJ / rzut.szerokosc);
  const [poziomo, pionowo] = [(v: number) => MARGINES.lewy + v * skala, (v: number) => MARGINES.gora + v * skala];
  const p = (x: number, z: number): Px => (wzdluz ? [poziomo(x), pionowo(z)] : [poziomo(z), pionowo(x)]);
  const nr = (id: string): number | undefined => o.pozycje.find((q) => q.element.id === id)?.nr;
  const wysokosc = MARGINES.gora + rzut.szerokosc * skala + MARGINES.dol;
  const [lewoGora, prawoDol] = [p(0, 0), p(s.Lx, s.Lz)];
  const osie = [
    { linie: s.podciag.slice(1, -1), nazwa: (i: number) => String(i + 1), pion: !wzdluz },
    { linie: s.zebro.slice(1, -1), nazwa: (i: number) => String.fromCharCode(65 + i), pion: wzdluz },
  ];
  const lancuchy = [{ punkty: s.plyta, pion: !wzdluz }, { punkty: s.podciag, pion: !wzdluz, dalej: true }, { punkty: s.zebro, pion: wzdluz }];
  const podpisy: { tekst: string; w: Px }[] = [];
  const podpisz = (tekst: string | null, w: Px) => { if (tekst) podpisy.push({ tekst, w }); };
  const poz = (...ids: string[]): string | null => { const nry = ids.map(nr).filter((q) => q !== undefined); return nry.length > 0 ? `Poz. ${nry.join(' i ')}` : null; };
  const srodek = (lista: readonly number[], i: number): number => (lista[i]! + lista[i + 1]!) / 2;
  podpisz(poz('plyta'), p(srodek(s.plyta, 0), srodek(s.zebro, 0)));
  if (s.zebra.length > 0) podpisz(poz('zebro'), p(s.zebra[Math.min(1, s.zebra.length - 1)]!, srodek(s.zebro, s.zebro.length - 2)));
  if (s.podciagi.length > 0) podpisz(poz('podciag'), p(srodek(s.plyta, s.plyta.length - 2), s.podciagi[0]!));
  if (s.podciagi.length > 0 && s.slupy.length > 0) {
    const [x, y] = p(s.slupy[0]!, s.podciagi.at(-1)!);
    podpisz(poz('slup', 'stopa'), [x + 34, y - 14]);
  }
  return (
    <svg className={css.rysunek} width={szerokosc} height={wysokosc} viewBox={`0 0 ${szerokosc} ${n(wysokosc)}`} role="img" aria-label={`Rzut stropu ${metry(rzut.dlugosc)} na ${metry(rzut.szerokosc)} m`}>
      <rect className={css.obrys} data-sciana={rzut.brzeg === 'sciany' || undefined} x={n(lewoGora[0])} y={n(lewoGora[1])} width={n(prawoDol[0] - lewoGora[0])} height={n(prawoDol[1] - lewoGora[1])} />
      <path className={css.zebra} d={s.zebra.map((x) => odcinek(p(x, 0), p(x, s.Lz))).join('')} />
      <path className={css.podciagi} d={s.podciagi.map((z) => odcinek(p(0, z), p(s.Lx, z))).join('')} />
      {s.podciagi.flatMap((z) => s.slupy.map((x) => { const [a, b] = p(x, z); return <rect key={`${x}-${z}`} className={css.slup} x={n(a - 4)} y={n(b - 4)} width={8} height={8} />; }))}
      {osie.flatMap(({ linie, nazwa, pion }) => linie.map((v, i) => {
        const [x, y] = pion ? [KOLKO + 1, pionowo(v)] : [poziomo(v), KOLKO + 1];
        const doRysunku = pion ? odcinek([x + KOLKO, y], [MARGINES.lewy, y]) : odcinek([x, y + KOLKO], [x, MARGINES.gora]);
        return <g key={nazwa(i)} className={css.os}><path d={doRysunku} /><circle cx={n(x)} cy={n(y)} r={KOLKO} /><text x={n(x)} y={n(y + 4.5)} textAnchor="middle">{nazwa(i)}</text></g>;
      }))}
      {lancuchy.map(({ punkty, pion, dalej }, i) => <Lancuch key={i} punkty={punkty} naPx={pion ? pionowo : poziomo} pion={pion} stala={pion ? MARGINES.lewy - (dalej ? 54 : 14) : MARGINES.gora - (dalej ? 34 : 12)} podpis={metry} />)}
      {podpisy.map(({ tekst, w: [x, y] }) => {
        const szer = szerokoscTekstu(tekst, PISMO) + 8;
        return <g key={tekst}><rect className={css.tloPodpisu} x={n(x - szer / 2)} y={n(y - 9)} width={n(szer)} height={18} /><text className={css.podpis} x={n(x)} y={n(y + 4.5)} textAnchor="middle">{tekst}</text></g>;
      })}
    </svg>
  );
}

const Rysunek = ({ szerokosc, wysokosc, opis, children }: { szerokosc: number; wysokosc: number; opis: string; children: ReactNode }) =>
  <svg className={css.rysunek} width={szerokosc} height={wysokosc} viewBox={`0 0 ${szerokosc} ${wysokosc}`} role="img" aria-label={opis}>{children}</svg>;

export function PrzekrojSlupa({ dane: { przekroj, zbrojenie: z }, geometria: g }: { dane: DaneSlupa; geometria: GeometriaSlupa }) {
  const bok = 150;
  const skala = bok / Math.max(g.b, g.h);
  const [x0, y0] = [52, 8];
  const [szer, wys] = [g.b * skala, g.h * skala];
  const c = (z.otulina + z.strzemiona.srednica / 2) * skala;
  const kolo = przekroj.ksztalt === 'kolo';
  return (
    <Rysunek szerokosc={210} wysokosc={y0 + wys + 32} opis="Przekrój słupa">
      {kolo ? <><circle className={css.beton} cx={x0 + szer / 2} cy={y0 + wys / 2} r={szer / 2} /><circle className={css.strzemie} cx={x0 + szer / 2} cy={y0 + wys / 2} r={szer / 2 - c} /></>
        : <><rect className={css.beton} x={x0} y={y0} width={szer} height={wys} /><rect className={css.strzemie} x={x0 + c} y={y0 + c} width={szer - 2 * c} height={wys - 2 * c} rx={3} /></>}
      {g.prety.map((p, i) => <circle key={i} className={css.pret} cx={n(x0 + szer / 2 + p.z * skala)} cy={n(y0 + wys - p.y * skala)} r={n(Math.max(2, (p.srednica / 2) * skala))} />)}
      <Lancuch punkty={[0, g.b]} naPx={(v) => x0 + v * skala} stala={y0 + wys + 24} podpis={(v) => liczba(v, 'wymiar')} />
      <Lancuch pion punkty={[0, g.h]} naPx={(v) => y0 + v * skala} stala={x0 - 14} podpis={(v) => liczba(v, 'wymiar')} />
    </Rysunek>
  );
}

export function PrzekrojStopy({ dane: { stopa }, wynik: { prety } }: { dane: DaneStopy; wynik: WynikStopy }) {
  const [podstawa] = stopa.stopnie as [DaneStopy['stopa']['stopnie'][number]];
  const h = stopa.stopnie.reduce((s, p) => s + p.h, 0);
  const slup = stopa.slup.ksztalt === 'kolo' ? stopa.slup.srednica / 1000 : stopa.slup.B / 1000;
  const skala = Math.min(250 / podstawa.B, 90 / h);
  const [x0, y0, trzon] = [58, 40, 32];
  const x = (v: number): number => x0 + (podstawa.B / 2 + v) * skala;
  const ySpodu = y0 + h * skala;
  let spod = ySpodu;
  const stopnie = stopa.stopnie.map((s) => { spod -= s.h * skala; return { x: x(-s.B / 2), y: spod, width: s.B * skala, height: s.h * skala }; });
  const osX = stopa.przesuniecie.B;
  const [wzdluz, wPoprzek] = [prety.B, prety.L];
  const yPretow = (a: number): number => ySpodu - (a / 1000) * skala;
  const pierwszy = -podstawa.B / 2 + (stopa.zbrojenie.otulina + wPoprzek.srednica / 2) / 1000;
  return (
    <Rysunek szerokosc={Math.ceil(x(podstawa.B / 2)) + 8} wysokosc={ySpodu + 34} opis="Przekrój stopy wzdłuż podciągu">
      <rect className={css.beton} x={x(osX - slup / 2)} y={y0 - trzon} width={slup * skala} height={trzon} />
      {stopnie.map((s, i) => <rect key={i} className={css.beton} {...s} />)}
      <path className={css.pretWzdluz} d={odcinek([x(-podstawa.B / 2 + stopa.zbrojenie.otulina / 1000), yPretow(wzdluz.a)], [x(podstawa.B / 2 - stopa.zbrojenie.otulina / 1000), yPretow(wzdluz.a)])} />
      {Array.from({ length: wPoprzek.liczba }, (_, i) => <circle key={i} className={css.pret} cx={n(x(pierwszy + (i * wPoprzek.rozstaw) / 1000))} cy={n(yPretow(wPoprzek.a))} r={2} />)}
      <Lancuch punkty={[-podstawa.B / 2, podstawa.B / 2]} naPx={x} stala={ySpodu + 26} podpis={(v) => zJednostka(v, 'polozenie')} />
      <Lancuch pion punkty={[0, h]} naPx={(v) => ySpodu - v * skala} stala={x0 - 14} podpis={metry} />
    </Rysunek>
  );
}
