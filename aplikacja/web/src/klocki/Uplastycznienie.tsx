import { useDeferredValue, useId, useMemo, useState } from 'react';
import { UnfoldVertical } from 'lucide-react';
import {
  krokiUplastycznienia, momentPrzekroju, obrysObszaru, rdzenSprezysty, sigmaUplastyczniona, uplastycznienie,
  type BrakUplastycznienia, type PrzekrojKlockow, type RdzenSprezysty, type Uplastycznienie as Uplastyczniony,
} from '@strzemie/silnik';
import { doMiejsc, zapisKrotko } from '@strzemie/silnik/zapis';
import { Tok } from '../obliczenia/Slad.tsx';
import { lamana } from '../przemieszczenia/rysunek/geometria.ts';
import { PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { cm, cyfry, mpa } from './liczby.ts';
import { rzut, sciezka } from './rzut.ts';
import { useKlocki } from './stan.ts';
import tabele from '../przekroj/przekroj.module.css';
import css from './klocki.module.css';

const POWODY: Record<BrakUplastycznienia, string> = {
  zachodza: 'Klocki zachodzą na siebie albo wycięcie wychodzi poza materiał. Popraw układ, a program policzy moment graniczny.',
  ukosnie: 'Ten przekrój nie ma osi symetrii, więc pionowa siła zgina go na ukos. Jednym momentem w pionie nie da się go tu uplastycznić.',
};

const [SZER, WYS, GORA, DOL, PRZEKROJ_DO, SRODEK_SIGMY, POLOWA_SIGMY] = [420, 250, 26, 26, 210, 320, 58];

export function Uplastycznienie({ p }: { p: PrzekrojKlockow }) {
  const [otwarte, otworz] = useState(false);

  return (
    <section className={css.wklad} aria-label="Moment graniczny">
      <Przyciski><Przycisk znak={UnfoldVertical} aria-expanded={otwarte} onClick={() => otworz(!otwarte)}>Strefa sprężysta i moment graniczny</Przycisk></Przyciski>
      {otwarte ? <Otwarte naPlanszy={p} /> : null}
    </section>
  );
}

function Otwarte({ naPlanszy }: { naPlanszy: PrzekrojKlockow }) {
  const p = useDeferredValue(naPlanszy);
  const f = useKlocki((s) => s.przekroj.material.f);
  const wynik = useMemo(() => uplastycznienie(p), [p]);

  return wynik.ok ? <Policzone p={p} u={wynik.wynik} f={f} /> : <p role="status">{POWODY[wynik.powod]}</p>;
}

function zdanie(u: Uplastyczniony, r: RdzenSprezysty | null, { M, Mel, M0 }: { M: number; Mel: number; M0: number }): string {
  if (!r) return `Tyle ten przekrój nie przeniesie. Najwięcej to M₀ = ${cyfry(M0)} kNm.`;

  if (r.polowaMm === 0) return 'Płynie cały przekrój. Większego momentu już nie przeniesie.';

  if (M <= Mel) return `Cały przekrój jest sprężysty. Pierwsze włókno popłynie przy ${cyfry(Mel)} kNm.`;
  const wysokoscMm = r.doMm - r.odMm;

  return `Sprężysta zostaje strefa o wysokości ${cm(wysokoscMm)} cm, czyli ${zapisKrotko((100 * wysokoscMm) / (u.goraMm - u.dolMm), 1)}% wysokości przekroju.`;
}

const DZIALEK = 200;

function Policzone({ p, u, f }: { p: PrzekrojKlockow; u: Uplastyczniony; f: number }) {
  const { klocki, material, sily: { M: wpisany } } = useKlocki((s) => s.przekroj);
  const [ustawiony, ustaw] = useState<number | null>(null);
  const [Mel, M0] = [momentPrzekroju(u.WelCm3, f), momentPrzekroju(u.WplCm3, f)];
  const wPrzedziale = Math.abs(wpisany) > Mel && Math.abs(wpisany) < M0;
  const M = ustawiony ?? (wPrzedziale ? Math.abs(wpisany) : doMiejsc((Mel + M0) / 2, 3));
  const znak = wpisany < 0 ? -1 : 1;
  const r = useMemo(() => rdzenSprezysty(p, u, f, M), [p, u, f, M]);
  const kroki = useMemo(() => krokiUplastycznienia({ klocki, material }), [klocki, material]);

  return (
    <div className={css.cienkie}>
      <p role="status" className={css.skutek}>{zdanie(u, r, { M, Mel, M0 })}</p>
      <div className={css.grupa}>
        <PoleLiczbowe etykieta="Moment zginający" jednostka="kNm" wartosc={M} krok={1} min={0} max={1e9} miejsca={3} onZmiana={ustaw} />
        <label className={css.suwakMomentu}>
          <span>Od zera do M₀</span>
          <input type="range" min={0} max={DZIALEK} step={1} value={Math.round((DZIALEK * Math.min(M, M0)) / M0)} aria-valuetext={`${cyfry(M)} kNm`} onChange={(e) => ustaw(Number(e.target.value) === DZIALEK ? M0 : doMiejsc((M0 * Number(e.target.value)) / DZIALEK, 3))} />
        </label>
      </div>
      {r ? <RysunekStref p={p} u={u} r={r} f={f} MKNm={znak * M} /> : null}
      <p>Liczy się samo zginanie w pionie, bez siły podłużnej i poprzecznej. Naprężenie nie rośnie ponad f, a włókna, które już płyną, dalej je trzymają.</p>
      <Tok kroki={kroki} nauka={false} />
    </div>
  );
}

function RysunekStref({ p, u: { dolMm, goraMm }, r, f, MKNm }: { p: PrzekrojKlockow; u: Uplastyczniony; r: RdzenSprezysty; f: number; MKNm: number }) {
  const id = useId();
  const obrys = useMemo(() => obrysObszaru(p.obszar), [p]);
  const brzegi = p.sprezysty.otoczka.map((q) => -q.z);
  const [x0, x1] = [Math.min(...brzegi), Math.max(...brzegi)];
  const skala = Math.min((WYS - GORA - DOL) / (goraMm - dolMm), (PRZEKROJ_DO - 20) / (x1 - x0));
  const rz = rzut({ skala, x0: PRZEKROJ_DO / 2 - ((x0 + x1) / 2) * skala, y0: (WYS + GORA - DOL) / 2 + ((dolMm + goraMm) / 2) * skala, szer: SZER, wys: WYS });
  const d = sciezka(obrys, rz);
  const sigma = sigmaUplastyczniona(r, f, MKNm);
  const px = (y: number): number => SRODEK_SIGMY + (sigma(y) * POLOWA_SIGMY) / f;
  const zero = Math.min(Math.max(r.osMm, dolMm), goraMm);
  const [gora, dol] = MKNm > 0 ? ['Sciskana', 'Rozciagana'] as const : ['Rozciagana', 'Sciskana'] as const;
  const pas = (od: number, dokad: number, klasa: string | undefined) => (dokad - od > 1e-9 ? <rect x={0} width={PRZEKROJ_DO} y={rz.y(dokad)} height={(dokad - od) * skala} className={klasa} /> : null);
  const poleWykresu = (punkty: readonly number[]): string => `${lamana([[SRODEK_SIGMY, rz.y(Math.max(...punkty))], ...punkty.map((y) => [px(y), rz.y(y)] as const), [SRODEK_SIGMY, rz.y(Math.min(...punkty))]])}Z`;
  const plynie = r.odMm > dolMm + 1e-6 || r.doMm < goraMm - 1e-6;

  return (
    <svg className={`${tabele.rysunek} ${css.rysunekStref}`} viewBox={`0 0 ${SZER} ${WYS}`} role="img" aria-label={`Strefa sprężysta od ${cm(r.odMm - dolMm)} do ${cm(r.doMm - dolMm)} cm od spodu, naprężenia od ${mpa(sigma(goraMm))} do ${mpa(sigma(dolMm))} MPa`}>
      <defs><clipPath id={id}><path d={d} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        {pas(r.doMm, goraMm, tabele[`strefa${gora}`])}
        {pas(zero, r.doMm, css[`rdzen${gora}`])}
        {pas(r.odMm, zero, css[`rdzen${dol}`])}
        {pas(dolMm, r.odMm, tabele[`strefa${dol}`])}
      </g>
      <path d={d} className={tabele.obrys} />
      {plynie ? <path className={tabele.wymiar} d={[r.odMm, r.doMm].map((y) => `M8 ${rz.y(y)}H${SRODEK_SIGMY + POLOWA_SIGMY + 8}`).join('')} strokeDasharray="3 3" /> : null}
      <path className={MKNm > 0 ? tabele.poleSciskania : tabele.poleRozciagania} d={poleWykresu([goraMm, r.doMm, zero])} />
      <path className={MKNm > 0 ? tabele.poleRozciagania : tabele.poleSciskania} d={poleWykresu([zero, r.odMm, dolMm])} />
      <path className={tabele.zero} d={`M${SRODEK_SIGMY} ${rz.y(goraMm)}V${rz.y(dolMm)}`} />
      <text className={tabele.podpis} x={SRODEK_SIGMY} y={11} textAnchor="middle">σ, MPa</text>
      <text className={tabele.wartosc} x={px(goraMm)} y={rz.y(goraMm) - 5} textAnchor="middle">{mpa(sigma(goraMm))}</text>
      <text className={tabele.wartosc} x={px(dolMm)} y={rz.y(dolMm) + 15} textAnchor="middle">{mpa(sigma(dolMm))}</text>
    </svg>
  );
}
