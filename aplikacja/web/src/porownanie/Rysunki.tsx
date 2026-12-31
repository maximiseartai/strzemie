/** Dwa przekroje w jednej skali, a obok na tej samej wysokości naprężenia. Obecna belka jest przerywaną linią, druga ciągłą. */
import { useMemo } from 'react';
import type { StanPrzekroju, WynikAnalizy } from '@strzemie/silnik';
import { liczba, zapis } from '../format.ts';
import { gladkiRozklad } from '../przekroj/odczyt.ts';
import { obrysWSkali, strzemionaWSkali, utworzRzut, zbrojeniePolek, type Rzut } from '../przekroj/uklad.ts';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { najmocniejObciazone } from './wykresy.ts';
import css from './porownanie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Ok = Extract<WynikAnalizy, { ok: true }>;

const NAD = 40;
const POD = 8;
const BRZEG = 12;

export default function Rysunki({ a, b, szerokosc, waski }: { a: Ok; b: Ok; szerokosc: number; waski: boolean }) {
  const kolumna = waski ? szerokosc / 2 : szerokosc * 0.3;
  const kolumnaWykresu = waski ? szerokosc / 2 : szerokosc * 0.2;
  const wysokosc = waski ? 160 : 220;
  const [ga, gb] = [a.model.geometria, b.model.geometria];
  const szer = (g: typeof ga) => g.szerokoscCalkowita.do - g.szerokoscCalkowita.od;
  const skala = Math.min(wysokosc / Math.max(ga.h, gb.h), (kolumna - 2 * BRZEG) / Math.max(szer(ga), szer(gb)));
  const gora = Math.max(ga.h, gb.h) * skala;
  const dol = NAD + gora;
  const pa = useMemo(() => najmocniejObciazone(a), [a]);
  const pb = useMemo(() => najmocniejObciazone(b), [b]);
  const rzut = utworzRzut({ skala, x0: 0, dol });
  return (
    <div className={css.rysunki} data-waski={waski || undefined}>
      <svg width={2 * kolumna} height={waski ? dol + POD - NAD / 2 : dol + POD} viewBox={`0 ${waski ? NAD / 2 : 0} ${2 * kolumna} ${waski ? dol + POD - NAD / 2 : dol + POD}`} aria-hidden>
        <Beton wynik={a} skala={skala} srodek={kolumna / 2} dol={dol} />
        <Beton wynik={b} skala={skala} srodek={1.5 * kolumna} dol={dol} />
      </svg>
      <svg width={2 * kolumnaWykresu} height={dol + POD} role="img" aria-label={opisNaprezen(pa, pb)}>
        <Wykres
          tytul="σ betonu, MPa" od={BRZEG} do={kolumnaWykresu - BRZEG} rzut={rzut} zapis={(v) => liczba(v, 'sigmaBetonu')} rodzaj="sigma"
          a={pa.zginanie.beton.map((p) => ({ y: p.y, v: p.sigma }))} b={pb.zginanie.beton.map((p) => ({ y: p.y, v: p.sigma }))}
        />
        <Wykres
          tytul="τ, MPa" od={kolumnaWykresu + BRZEG} do={2 * kolumnaWykresu - BRZEG} rzut={rzut} zapis={(v) => zapis(v, 2)} rodzaj="tau"
          a={gladkiRozklad(pa.scinanie.tau.rozklad).map((p) => ({ y: p.y, v: p.tau }))} b={gladkiRozklad(pb.scinanie.tau.rozklad).map((p) => ({ y: p.y, v: p.tau }))}
        />
      </svg>
    </div>
  );
}

const sciskanie = (p: StanPrzekroju): string => zapis(p.beton.reduce((m, q) => Math.max(m, -q.sigma), 0), 1);
const opisNaprezen = (a: { zginanie: StanPrzekroju; scinanie: StanPrzekroju }, b: typeof a): string =>
  `Największe ściskanie betonu ${sciskanie(a.zginanie)} i ${sciskanie(b.zginanie)} MPa, największe naprężenie styczne ${zapis(a.scinanie.tau.najwieksze.tau, 2)} i ${zapis(b.scinanie.tau.najwieksze.tau, 2)} MPa.`;

function Beton({ wynik: { model }, skala, srodek, dol }: { wynik: Ok; skala: number; srodek: number; dol: number }) {
  const { geometria, prety, projekt: { zbrojenie } } = model;
  const { od, do: dokad } = geometria.szerokoscCalkowita;
  const rzut = utworzRzut({ skala, x0: srodek + ((od + dokad) / 2) * skala, dol });
  const strzemie = zbrojenie.strzemiona[0];
  return (
    <>
      <path d={obrysWSkali(geometria, rzut)} className={css.beton} />
      {strzemie ? <path d={strzemionaWSkali(geometria, rzut, zbrojenie.otulina, strzemie.srednica) + zbrojeniePolek(geometria, rzut, zbrojenie)} className={css.strzemie} /> : null}
      {prety.flat().map((p) => <circle key={`${p.indeksGrupy}/${p.nr}`} cx={rzut.z(p.z)} cy={rzut.y(p.y)} r={Math.max((p.srednica * skala) / 2, 1.5)} className={css.pret} />)}
    </>
  );
}

interface Punkt {
  y: number;
  v: number;
}

/** Obie krzywe na jednej osi. Wartości skrajne stoją nad wykresem, każda nad swoją krzywą. */
function Wykres({ tytul, od, do: dokad, rzut, a, b, zapis: zapisz, rodzaj }: {
  tytul: string; od: number; do: number; rzut: Rzut; a: readonly Punkt[]; b: readonly Punkt[]; zapis: (v: number) => string; rodzaj: 'sigma' | 'tau';
}) {
  const wszystkie = [...a, ...b].map((p) => p.v).filter(Number.isFinite);
  const [min, max] = [Math.min(...wszystkie, 0), Math.max(...wszystkie, 0)];
  const px = (dokad - od) / Math.max(max - min, 1e-9);
  // Na lewo od zera jest ściskanie.
  const zero = od - min * px;
  const linia = (punkty: readonly Punkt[]) => `M${punkty.map((p) => `${n(zero + p.v * px)} ${n(rzut.y(p.y))}`).join('L')}`;
  const pole = (punkty: readonly Punkt[], znak: 1 | -1) => {
    const [pierwszy, ostatni] = [wymagane(punkty[0], 'punkt wykresu'), wymagane(punkty.at(-1), 'punkt wykresu')];
    return `M${n(zero)} ${n(rzut.y(pierwszy.y))}L${punkty.map((p) => `${n(zero + (p.v * znak > 0 ? p.v * px : 0))} ${n(rzut.y(p.y))}`).join('L')}L${n(zero)} ${n(rzut.y(ostatni.y))}Z`;
  };
  const skrajna = (punkty: readonly Punkt[]) => punkty.reduce((m, p) => (rodzaj === 'sigma' ? p.v < m : p.v > m) ? p.v : m, 0);
  const podpisy = [skrajna(a), skrajna(b)];
  const miejsca = rozsun(podpisy.map((v) => ({ srodek: zero + v * px, rozmiar: szerokoscTekstu(zapisz(v), PISMO) })), od - BRZEG, dokad + BRZEG, 6);
  const h = Math.max(wymagane(a.at(-1), 'wartość').y, wymagane(b.at(-1), 'wartość').y);
  return (
    <>
      <text x={(od + dokad) / 2} y="12" className={css.podpis} textAnchor="middle">{tytul}</text>
      {rodzaj === 'sigma' ? (
        <>
          <path d={pole(b, -1)} className={css.sciskanie} />
          {b.some((p) => p.v > 0) ? <path d={pole(b, 1)} className={css.rozciaganie} /> : null}
        </>
      ) : <path d={pole(b, 1)} className={css.styczne} />}
      <line x1={zero} x2={zero} y1={rzut.y(h)} y2={rzut.y(0)} className={css.zero} />
      <path d={linia(a)} className={css.wzor} />
      <text x={miejsca[0]} y={rzut.y(h) - 8} className={css.podpis} textAnchor="middle">{zapisz(wymagane(podpisy[0], 'podpis'))}</text>
      <text x={miejsca[1]} y={rzut.y(h) - 8} className={css.wartosc} textAnchor="middle">{zapisz(wymagane(podpisy[1], 'podpis'))}</text>
    </>
  );
}

const n = (v: number): number => Math.round(v * 10) / 10;
