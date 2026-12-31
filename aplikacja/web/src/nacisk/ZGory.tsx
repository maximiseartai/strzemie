import { naciskW, type FundamentZBryl, type NaciskFundamentu, type PunktRzutu } from '@strzemie/silnik';
import { dana, W4 } from '../przemieszczenia/liczby.ts';
import { zmienBryle, zmienSile } from './stan.ts';
import { Uchwyt } from './Uchwyt.tsx';
import css from './nacisk.module.css';

const MARGINES = 46;

const NAJDALEJ_ZA_KRAWEDZIA = 14;

const wielokat = (punkty: readonly (readonly [number, number])[]): string => (punkty.length === 0 ? '' : `M${punkty.map(([x, y]) => `${x} ${y}`).join('L')}Z`);

export function ZGory({ f, w, szer, wys, staly }: { f: FundamentZBryl; w: NaciskFundamentu; szer: number; wys: number; staly: boolean }) {
  const { podstawa: { L, B }, bryly, sily } = f;
  const skala = Math.min((szer - 2 * MARGINES) / L, (wys - 2 * MARGINES) / B);
  const px = (q: PunktRzutu) => [szer / 2 + q.L * skala, wys / 2 - q.B * skala] as const;
  const [lewy, gorny] = px({ L: -L / 2, B: B / 2 });
  const najdalej = { L: L / 2, B: B / 2 };
  const { odpor, e } = w;

  const naroza = [
    { L: -L / 2, B: -B / 2, dy: 16, kotwica: 'start' as const }, { L: L / 2, B: -B / 2, dy: 16, kotwica: 'end' as const },
    { L: L / 2, B: B / 2, dy: -7, kotwica: 'end' as const }, { L: -L / 2, B: B / 2, dy: -7, kotwica: 'start' as const },
  ];

  const naRysunku = (v: number, polowa: number) => Math.min(Math.max(v, -polowa - NAJDALEJ_ZA_KRAWEDZIA / skala), polowa + NAJDALEJ_ZA_KRAWEDZIA / skala);
  const [nx, ny] = px({ L: naRysunku(e.L, L / 2), B: naRysunku(e.B, B / 2) });

  return (
    <svg className={css.rysunek} width={szer} height={wys} role="group" aria-label="Podstawa z góry: rdzeń, siła i część, która dociska">
      <rect className={css.podstawa} x={lewy} y={gorny} width={L * skala} height={B * skala} />
      {odpor ? <path className={css.dociskana} d={wielokat(odpor.docisk.map(px))} /> : null}
      <path className={css.rdzen} d={wielokat([{ L: L / 6, B: 0 }, { L: 0, B: B / 6 }, { L: -L / 6, B: 0 }, { L: 0, B: -B / 6 }].map(px))} />
      {bryly.map((b) => {
        const [x, y] = px({ L: b.srodek.L - b.szerokosc / 2, B: b.srodek.B + (b.dlugosc ?? B) / 2 });

        return <rect key={b.id} className={css.obrysBryly} x={x} y={y} width={b.szerokosc * skala} height={(b.dlugosc ?? B) * skala} />;
      })}
      {odpor ? naroza.map((q) => <text key={`${q.L} ${q.B}`} className={css.podpis} x={px(q)[0]} y={px(q)[1] + q.dy} textAnchor={q.kotwica}>{W4(Math.max(0, naciskW(odpor.plaszczyzna, q)))}</text>) : null}
      <g className={css.wypadkowa} data-za-rdzeniem={!w.wRdzeniu || undefined}><path d={`M${nx - 7} ${ny}H${nx + 7}M${nx} ${ny - 7}V${ny + 7}`} /><text className={css.podpis} x={nx + 10} y={ny - 6}>N</text></g>
      <text className={css.podpis} x={szer / 2} y={wys - 6} textAnchor="middle">b = {dana(L, 'm')}, l = {dana(B, 'm')}. Naroża w kPa.</text>
      {staly ? null : bryly.map((b, i) => (b.dlugosc === null ? null : <Uchwyt key={b.id} nazwa={`Bryła ${i + 1}, miejsce w rzucie`} px={px(b.srodek)} gdzie={b.srodek} najdalej={najdalej} skala={skala} wPoprzek onZmiana={(srodek) => zmienBryle(b.id, { srodek })} />))}
      {staly ? null : sily.map((s, i) => (s.pionowaKN === 0 ? null : <Uchwyt key={s.id} nazwa={`Siła ${i + 1}, miejsce w rzucie`} px={px(s.gdzie)} gdzie={s.gdzie} najdalej={najdalej} skala={skala} wPoprzek onZmiana={(gdzie) => zmienSile(s.id, { gdzie })} />))}
    </svg>
  );
}
