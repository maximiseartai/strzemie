/** Nieruchomy wykres do druku. Dane, skala i ścieżki są te same co na ekranie, zmienia się tylko opis: wszystko stoi na papierze, nic pod kursorem. */
import type { IdStanu, Podpora, Tablica } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { linia, pole, przekroczenia, sciezkaPrzekroczenia, staleOdcinki, type Skala } from '../wykresy/sciezki.ts';
import { ekstremum, NAZWA_SKUTKU, type DaneWykresu, type Ekstremum } from '../wykresy/serie.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import css from './notka.module.css';
import { element, wPare, wymagane } from '@strzemie/silnik/krotki';

const MARGINES = 18;
/** Granica dużo dalsza od skutku spłaszczyłaby wykres, więc wtedy mówi o niej tylko opis. */
const NAJDALSZA_GRANICA = 2.5;

interface Strona {
  znak: 1 | -1;
  skutek: Tablica;
  granica: Tablica | null;
  szczyt: Ekstremum;
}

export function Wykres({ dane, stan, os, wysokosc, podpory }: { dane: DaneWykresu; stan: IdStanu; os: OsX; wysokosc: number; podpory: readonly number[] }) {
  const { opis } = dane;
  const strony = ([[1, dane.max, dane.granicaPlus], [-1, dane.min, dane.granicaMinus]] as const).flatMap(([znak, skutek, granica]): Strona[] => {
    const szczyt = ekstremum(dane.x, skutek, znak);
    return szczyt ? [{ znak, skutek, granica, szczyt }] : [];
  });
  const najwiekszy = Math.max(0, ...strony.map((s) => Math.abs(s.szczyt.wartosc)));
  const uzyte = strony.filter((s) => Math.abs(s.szczyt.wartosc) >= 0.02 * najwiekszy).map((s) => {
    const max = s.granica ? skonczone(s.granica).reduce((a, b) => Math.max(a, b), 0) : 0;
    return { ...s, naWykresie: max > 0 && max <= NAJDALSZA_GRANICA * Math.abs(s.szczyt.wartosc), max };
  });
  const siega = (s: (typeof uzyte)[number]) => Math.max(Math.abs(s.szczyt.wartosc), s.naWykresie ? s.max : 0);
  const zakres = ladnyZakres(
    -Math.max(0, ...uzyte.filter((s) => s.znak < 0).map(siega)),
    Math.max(0, ...uzyte.filter((s) => s.znak > 0).map(siega)),
    Math.max(Math.floor(wysokosc / 40), 2),
  );
  const skala = (wysokosc - 2 * MARGINES) / (zakres.max - zakres.min);
  const py: Skala = opis.wDol ? (v) => MARGINES + (v - zakres.min) * skala : (v) => MARGINES + (zakres.max - v) * skala;
  const przekroczone = uzyte.flatMap(({ znak, skutek, granica }) => (granica ? przekroczenia(dane.x, porownywany(skutek, znak, dane.zredukowany), granica, znak) : []));
  const [lewy, prawy] = [os.doPx(0), os.doPx(os.L)];
  const poza = uzyte.filter((s) => s.max > 0 && !s.naWykresie && s.granica);

  const szczyty = uzyte.map((s) => {
    const [x, y] = [os.doPx(s.szczyt.x), py(s.szczyt.wartosc)];
    const yGranicy = s.naWykresie ? py(wymagane(s.granica?.[s.szczyt.i], 'granica') * s.znak) : Number.NaN;
    const ciasnoPrzyGranicy = Math.abs(yGranicy - y) < 16;
    const nadPunktem = ciasnoPrzyGranicy !== py(s.znak) < py(0);
    const tekst = `${zJednostka(s.szczyt.wartosc, opis.format)} w ${zJednostka(s.szczyt.x, 'polozenie')}`;

    return { x, y, tekst, yPodpisu: y + (nadPunktem ? -7 : 15), rozmiar: szerokoscTekstu(tekst, PISMO) + 8 };
  });

  const wJednymWierszu = szczyty.length === 2 && Math.abs(wymagane(szczyty[0], 'szczyt').yPodpisu - wymagane(szczyty[1], 'szczyt').yPodpisu) < PISMO + 4;
  const wZakresie = (grupa: typeof szczyty): number[] => rozsun(grupa.map((q) => ({ srodek: q.x, rozmiar: q.rozmiar })), lewy, prawy, 0);
  const xPodpisu = wJednymWierszu ? wZakresie(szczyty) : szczyty.flatMap((q) => wZakresie([q]));

  return (
    <figure className={css.wykres}>
      <figcaption>
        <strong>{opis.nazwa} <Symbol>{opis.symbol}</Symbol>, {opis.jednostka}</strong>
        <span>{NAZWA_SKUTKU[stan]}{dane.obwiednia ? ', obwiednia' : ''}</span>
        {uzyte.some((s) => s.naWykresie) ? <span><Probka /> {opis.granica}</span> : null}
        {poza.length > 0 ? <span>{opis.granica} {zakresLiczb(poza.flatMap((s) => (s.granica ? skonczone(s.granica) : [])), dane)}, poza wykresem</span> : null}
        {przekroczone.length > 0 ? <span className={css.zle}>przekroczenie {przekroczone.map((p) => `od ${liczba(p.od, 'polozenie')} do ${zJednostka(p.do, 'polozenie')}`).join(', ')}</span> : null}
      </figcaption>
      <svg width={os.szerokosc} height={wysokosc} role="img" aria-label={opis.nazwa} data-naglowek={`${opis.nazwa}, ${opis.jednostka}`}>
        {podzialki(zakres).map((v) => (
          <g key={v}>
            <line className={css.siatka} x1={lewy} x2={prawy} y1={py(v)} y2={py(v)} />
            <text className={css.podzialka} x={lewy - 6} y={py(v) + 4} textAnchor="end">{liczba(v, Number.isInteger(zakres.krok) ? 'wymiar' : zakres.krok >= 0.1 ? 'sila' : 'bezwymiarowa')}</text>
          </g>
        ))}
        {podpory.map((x) => <line key={x} className={css.siatka} x1={os.doPx(x)} x2={os.doPx(x)} y1={0} y2={wysokosc} />)}
        <g>
          <path className={css.wypelnienie} d={pole(dane.x, dane.max, dane.obwiednia ? dane.min : null, os.doPx, py)} />
          {przekroczone.map((p) => <path key={p.od} className={css.przekroczenie} d={sciezkaPrzekroczenia(p, os.doPx, py)} />)}
          <line className={css.zero} x1={lewy} x2={prawy} y1={py(0)} y2={py(0)} />
          {uzyte.map((s) => (s.naWykresie && s.granica ? <path key={s.znak} className={css.granica} d={linia(dane.x, s.granica, os.doPx, (v) => py(v * s.znak))} /> : null))}
          <path className={css.skutek} d={linia(dane.x, dane.max, os.doPx, py)} />
          {dane.obwiednia ? <path className={css.skutek} d={linia(dane.x, dane.min, os.doPx, py)} /> : null}
        </g>
        {uzyte.map((s, nr) => {
          const kierunek = Math.sign(py(s.znak) - py(0));
          const { x, y, tekst } = wymagane(szczyty[nr], 'szczyt');
          const odcinki = s.naWykresie && s.granica ? staleOdcinki(dane.x, s.granica) : [];
          return (
            <g key={s.znak}>
              {odcinki.map((o) => {
                const [t, dl] = [liczba(o.wartosc, opis.format), os.doPx(o.do) - os.doPx(o.od)];
                return szerokoscTekstu(t, PISMO) + 8 > dl ? null : (
                  <text key={o.od} className={css.podpisGranicy} x={(os.doPx(o.od) + os.doPx(o.do)) / 2} y={py(o.wartosc * s.znak) + (kierunek < 0 ? -4 : 12)}>{t}</text>
                );
              })}
              <circle className={css.szczyt} cx={x} cy={y} r={3.5} />
              <text className={css.podpisSzczytu} x={xPodpisu[nr]} y={wymagane(szczyty[nr], 'szczyt').yPodpisu}>{tekst}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Przy podporze norma porównuje z nośnością siłę mniejszą niż w obwiedni. */
const porownywany = (skutek: Tablica, znak: 1 | -1, zredukowany: Tablica | null): Tablica =>
  zredukowany ? skutek.map((v, i) => znak * Math.min(v * znak, element(zredukowany, i))) : skutek;

const skonczone = (t: Tablica): number[] => Array.from(t).filter(Number.isFinite);

function zakresLiczb(wartosci: readonly number[], { opis: { format } }: DaneWykresu): string {
  const [min, max] = wPare([Math.min(...wartosci), Math.max(...wartosci)], (v) => liczba(v, format));

  return min === max ? min : `od ${min} do ${max}`;
}

const Probka = () => <svg width={18} height={8} aria-hidden><line className={css.granica} x1={0} x2={18} y1={4} y2={4} /></svg>;

export function OsPozioma({ os, podpory }: { os: OsX; podpory: readonly Podpora[] }) {
  const { krok } = ladnyZakres(0, os.L, 10);
  return (
    <svg className={css.os} width={os.szerokosc} height={36} role="img" data-os="" aria-label="Położenie wzdłuż belki, m">
      {podzialki({ min: 0, max: os.L + 1e-9, krok }).map((x) => <text key={x} className={css.podzialka} x={os.doPx(x)} y={12} textAnchor="middle">{liczba(x, krok < 0.1 ? 'polozenie' : 'sila')}</text>)}
      <text className={css.podzialka} x={os.doPx(0) - 24} y={12} textAnchor="end">x, m</text>
      {podpory.map((p) => <text key={p.id} className={css.podpisSzczytu} x={os.doPx(p.x)} y={29}>{p.id}</text>)}
    </svg>
  );
}
