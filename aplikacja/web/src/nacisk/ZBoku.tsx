import { naciskW, type FundamentZBryl, type NaciskFundamentu } from '@strzemie/silnik';
import { grot } from '../schemat/ksztalty.ts';
import { dana, W4 } from '../przemieszczenia/liczby.ts';
import { zmienBryle, zmienSile } from './stan.ts';
import { Uchwyt } from './Uchwyt.tsx';
import css from './nacisk.module.css';

const GORA = 72;

const WYKRES = 74;

const DOL = 34;

const BOK = 46;

const STRZALKA = 40;

const NAJNIZSZA = 0.6;

interface PropsWidoku {
  f: FundamentZBryl;
  w: NaciskFundamentu;
  szer: number;
  wys: number;
  staly: boolean;
}

const wielokat = (punkty: readonly (readonly [number, number])[]): string => `M${punkty.map(([x, y]) => `${x} ${y}`).join('L')}Z`;

function Strzalka({ od: [x0, y0], do: [x1, y1], rodzaj }: { od: readonly [number, number]; do: readonly [number, number]; rodzaj: 'sila' | 'wypadkowa' }) {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;

  return <g className={css.strzalka} data-rodzaj={rodzaj}><path d={`M${x0} ${y0}L${x1} ${y1}`} /><path d={grot(x1, y1, (x1 - x0) / d, (y1 - y0) / d, 9)} /></g>;
}

export function ZBoku({ f, w, szer, wys, staly }: PropsWidoku) {
  const { podstawa, grubosc, bryly, sily } = f;
  const nadZiemia = Math.max(NAJNIZSZA, grubosc + Math.max(0, ...bryly.map((b) => b.wysokosc)), ...sily.map((s) => s.wysokosc));
  const wBok = Math.max(podstawa.L / 2, ...bryly.map((b) => Math.abs(b.srodek.L) + b.szerokosc / 2), ...sily.map((s) => Math.abs(s.gdzie.L)));
  const skala = Math.min((szer - 2 * BOK) / (2 * wBok), (wys - GORA - WYKRES - DOL) / nadZiemia);
  const x = (m: number) => szer / 2 + m * skala;
  const spod = wys - DOL - WYKRES;
  const y = (m: number) => spod - m * skala;
  const [lewa, prawa] = [x(-podstawa.L / 2), x(podstawa.L / 2)];
  const { odpor, N, e } = w;
  const naSrodku = (L: number) => (odpor ? Math.max(0, naciskW(odpor.plaszczyzna, { L, B: 0 })) : 0);
  const najwyzszy = odpor?.max ?? 1;
  const probki = Array.from({ length: 61 }, (_, i) => -podstawa.L / 2 + (podstawa.L * i) / 60);
  const nacisk = (L: number) => spod + (naSrodku(L) / najwyzszy) * (WYKRES - 22);
  const krawedzie = [{ L: -podstawa.L / 2, px: lewa, kotwica: 'start' as const }, { L: podstawa.L / 2, px: prawa, kotwica: 'end' as const }];

  return (
    <svg className={css.rysunek} width={szer} height={wys} role="group" aria-label="Fundament z boku i nacisk na grunt">
      <path className={css.ziemia} d={`M0 ${spod}H${szer}`} />
      <rect className={css.bryla} x={lewa} y={y(grubosc)} width={prawa - lewa} height={spod - y(grubosc)} />
      {bryly.map((b) => <rect key={b.id} className={css.bryla} x={x(b.srodek.L - b.szerokosc / 2)} y={y(grubosc + b.wysokosc)} width={b.szerokosc * skala} height={b.wysokosc * skala} />)}
      {odpor ? (
        <g className={css.nacisk}>
          <path d={wielokat([[lewa, spod], ...probki.map((L) => [x(L), nacisk(L)] as const), [prawa, spod]])} />
          {krawedzie.map(({ L, px, kotwica }) => <text key={L} x={px} y={wys - DOL + 4} textAnchor={kotwica}>{W4(naSrodku(L))} kPa</text>)}
        </g>
      ) : null}
      <path className={css.osPodstawy} d={`M${x(0)} ${y(grubosc)}V${spod + 8}`} />
      {N > 0 && odpor ? (
        <g>
          <Strzalka od={[x(e.L), y(grubosc) - 4]} do={[x(e.L), spod]} rodzaj="wypadkowa" />
          <text className={css.podpis} x={x(e.L)} y={wys - 6} textAnchor="middle">N stoi {dana(Math.abs(e.L), 'm')} od środka</text>
        </g>
      ) : null}
      {sily.map((s, i) => {
        const [sx, sy] = [x(s.gdzie.L), y(s.wysokosc)];
        const wPrawo = Math.sign(s.poziomaKN.L);

        return (
          <g key={s.id}>
            {s.pionowaKN === 0 ? null : <><Strzalka od={[sx, sy - STRZALKA]} do={[sx, sy]} rodzaj="sila" /><text className={css.podpis} x={sx} y={sy - STRZALKA - 12} textAnchor="middle">{dana(s.pionowaKN, 'kN')}</text></>}
            {wPrawo === 0 ? null : <><Strzalka od={[sx - wPrawo * STRZALKA, sy]} do={[sx, sy]} rodzaj="sila" /><text className={css.podpis} x={sx - wPrawo * (STRZALKA + 4)} y={sy + 4} textAnchor={wPrawo > 0 ? 'end' : 'start'}>{dana(Math.abs(s.poziomaKN.L), 'kN')}</text></>}
            {staly || s.pionowaKN === 0 ? null : <Uchwyt nazwa={`Siła ${i + 1}, miejsce`} px={[sx, sy - STRZALKA]} gdzie={s.gdzie} najdalej={{ L: podstawa.L / 2, B: podstawa.B / 2 }} skala={skala} onZmiana={(gdzie) => zmienSile(s.id, { gdzie })} />}
          </g>
        );
      })}
      {staly ? null : bryly.map((b, i) => <Uchwyt key={b.id} nazwa={`Bryła ${i + 1}, miejsce`} px={[x(b.srodek.L), y(grubosc + b.wysokosc / 2)]} gdzie={b.srodek} najdalej={{ L: podstawa.L / 2, B: podstawa.B / 2 }} skala={skala} onZmiana={(srodek) => zmienBryle(b.id, { srodek })} />)}
    </svg>
  );
}
