/** Podpory, reakcje, granice stref strzemion i wymiary podczas ruchu. Wszystko, co leży pod belką. */
import type { KeyboardEvent, PointerEvent } from 'react';
import { oparcieWProjekcie, podporaWBok, rodzajPodpory, rodzajPrzegubu, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, trzyma, zamocowana, type Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { useAnaliza } from '../stan/analiza.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import { useWidok } from '../stan/widok.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { reakcjePodpor, stanReakcji, type ReakcjaPodpory } from '../wykresy/reakcje.ts';
import { graniceStref, podporyOdLewej, zakresPolozenia, type Cel } from './gest.ts';
import { grot } from './ksztalty.ts';
import type { Akcje } from './Obciazenia.tsx';
import { stronaPodpory, znakPodpory, znakPrzegubu } from './symbole.ts';
import css from './schemat.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  projekt: Projekt;
  os: OsX;
  yGora: number;
  yDol: number;
  pole: number;
  zaznaczone: string | null;
  akcje: Pick<Akcje, 'chwyc' | 'klawiszPolozenia'>;
  onZaznacz: (id: string) => void;
  onOtworz: (id: string) => void;
  /** Wskaźnik nad podporą. null = odszedł. */
  onWskaz: (id: string | null) => void;
}

export function Podpory({ projekt, os, yGora, yDol, pole, zaznaczone, akcje, onZaznacz, onOtworz, onWskaz }: Props) {
  const naMetr = (os.doPx(os.L) - os.doPx(0)) / os.L;

  return podporyOdLewej(projekt).map((p) => {
    const x = os.doPx(Math.min(p.x, os.L));
    const cel: Cel = { co: 'podpora', id: p.id };
    const id = rodzajPodpory(p);
    const strona = stronaPodpory(p.x, os.L);
    const znak = znakPodpory(p, { x, yGora, yDol, strona });
    const zBoku = zamocowana(p) && strona !== 0;
    const [lewa, prawa] = oparcieWProjekcie(projekt, p).krawedzie_m.map((v) => x + (v - p.x) * naMetr) as [number, number];

    return (
      <g
        key={p.id}
        {...suwak({ projekt, cel, x: p.x, nazwa: `Podpora ${p.id}, ${id ? RODZAJE_PODPOR[id].nazwa.toLowerCase() : 'własny zestaw'}`, akcje, onZaznacz, onOtworz })}
        className={css.podpora}
        data-zaznaczone={p.id === zaznaczone || undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') onWskaz(p.id); }}
        onPointerLeave={() => onWskaz(null)}
      >
        <rect className={css.pole} x={x - pole / 2} y={yDol - 2} width={pole} height={Math.max(24, pole * 0.8)} />
        {zBoku ? <rect className={css.pole} x={x - (strona < 0 ? 18 : 0)} y={yGora - 8} width={18} height={yDol - yGora + 16} /> : null}
        <path className={css.kreskowanie} d={znak.podloze} />
        <path className={css.sciana} d={znak.kreski + znak.naBelce} />
        <path className={css.symbol} d={znak.bryly} />
        {prawa - lewa > 2 && !zBoku ? <line className={css.podparcie} x1={lewa} x2={prawa} y1={yDol + 0.5} y2={yDol + 0.5} /> : null}
      </g>
    );
  });
}

/** Wszystko, co ma rzecz do przesuwania wzdłuż belki: strzałki, Enter, Delete, chwytanie i nazwa dla czytnika. */
function suwak({ projekt, cel, x, nazwa, akcje, onZaznacz, onOtworz }: {
  projekt: Projekt; cel: Cel & { id: string }; x: number; nazwa: string;
} & Pick<Props, 'akcje' | 'onZaznacz' | 'onOtworz'>) {
  const { min, max } = zakresPolozenia(projekt, cel);

  return {
    role: 'slider',
    tabIndex: 0,
    'data-klucz': `${cel.co}:${cel.id}`,
    'aria-label': `${nazwa}, położenie`,
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': x,
    'aria-valuetext': `${liczba(x, 'polozenie')} metra`,
    onFocus: () => onZaznacz(cel.id),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return akcje.klawiszPolozenia(e, cel);
      e.preventDefault();
      onOtworz(cel.id);
    },
    onPointerDown: (e: PointerEvent<SVGElement>) => {
      e.currentTarget.focus({ preventScroll: true });
      akcje.chwyc(e, { cel, wartosc: null, klik: () => onOtworz(cel.id) });
    },
  } as const;
}

/** Przeguby leżą na belce i przesuwa się je tak samo jak podpory. Szczelina pokazuje, że belka jest tu przecięta. */
export function Przeguby({ projekt, os, yGora, yDol, pole, zaznaczony, akcje, onZaznacz, onOtworz }: Omit<Props, 'zaznaczone' | 'onWskaz'> & { zaznaczony: string | null }) {
  return (projekt.belka.przeguby ?? []).map((g) => {
    const x = os.doPx(Math.min(g.x, os.L));
    const rodzaj = rodzajPrzegubu(g);
    const znak = znakPrzegubu(g, { x, yGora, yDol });
    const nazwa = rodzaj ? RODZAJE_PRZEGUBOW[rodzaj].nazwa.toLowerCase() : 'przecięcie';

    return (
      <g
        key={g.id} className={css.podpora} data-zaznaczone={g.id === zaznaczony || undefined}
        {...suwak({ projekt, cel: { co: 'przegub', id: g.id }, x: g.x, nazwa: `Przegub ${g.id}, ${nazwa}`, akcje, onZaznacz, onOtworz })}
      >
        <path className={css.przerwa} d={znak.przerwa} />
        <path className={css.krawedzPrzerwy} d={znak.krawedzie} />
        <path className={css.sciana} d={znak.kreski} />
        <path className={css.symbol} d={znak.bryly} />
        <rect className={css.pole} x={x - pole / 2} y={yGora - 4} width={pole} height={yDol - yGora + 8} />
      </g>
    );
  });
}

/** Od najpełniejszego napisu do najkrótszego. Stoi pierwszy, który się mieści. */
function napisyReakcji({ podpora, zakres: r, przytrzymaj, odrywaSie }: ReakcjaPodpory, wskazana: boolean, rzut: Rzut): string[] {
  const zakresem = (min: number, max: number, w: 'sila' | 'moment') => (liczba(min, w) === liczba(max, w) ? zJednostka(max, w) : `${liczba(min, w)} do ${zJednostka(max, w)}`);
  const wPoprzek = trzyma(rzut === 'gory' ? podporaWBok(podpora).przesuw : podpora.wiezy.pion);

  if (wskazana && wPoprzek) {
    const R = zakresem(r.Rmin, r.Rmax, 'sila');
    const M = Math.max(Math.abs(r.Mmin), Math.abs(r.Mmax)) >= 0.05 ? `\u2002M\u202f${zakresem(r.Mmin, r.Mmax, 'moment')}` : '';
    const T = Math.max(Math.abs(r.Tmin), Math.abs(r.Tmax)) >= 0.05 ? `\u2002T\u202f${zakresem(r.Tmin, r.Tmax, 'moment')}` : '';
    const kotwa = podpora.kotwa && !odrywaSie ? `, kotwa ${zJednostka(podpora.kotwa, 'sila')}` : '';

    return [`${R}${kotwa}${M}${T}`, `${R}${M}${T}`, `${R}${M}`, R];
  }

  if (odrywaSie) {
    const sila = zJednostka(Math.ceil(przytrzymaj * 10 - 1e-9) / 10, 'sila');

    return [`odrywa się, przytrzymaj ${sila}`, `przytrzymaj ${sila}`, `\u2212${sila}`];
  }

  const M = Math.max(Math.abs(r.Mmin), Math.abs(r.Mmax));
  const moment = M >= 0.05 ? `M do ${zJednostka(M, 'moment')}` : '';

  // Łyżwa puszcza w poprzek belki, więc zostaje jej sam moment.
  if (!wPoprzek) return moment ? [moment, zJednostka(M, 'moment')] : [''];
  // W bok podpora trzyma belkę tak samo z obu stron, więc liczy się większa siła, bez znaku.
  const naj = rzut === 'gory' ? Math.max(Math.abs(r.Rmin), Math.abs(r.Rmax)) : r.Rmax;

  return [...(moment ? [`do ${zJednostka(naj, 'sila')}, ${moment}`] : []), `do ${zJednostka(naj, 'sila')}`, zJednostka(naj, 'sila'), liczba(naj, 'sila')];
}

/** Największa siła, na którą trzeba zaprojektować podporę. Po wskazaniu także najmniejsza. */
export function Reakcje({ projekt, os, yDol, wskazana, rzut }: { projekt: Projekt; os: OsX; yDol: number; wskazana: string | null; rzut: Rzut }) {
  const wynik = useAnaliza();
  const stan = useWidok((s) => s.stan);

  if (!wynik.ok) return null;
  const reakcje = reakcjePodpor(projekt, wynik.analiza, stanReakcji(stan), rzut).filter((r) => Number.isFinite(r.zakres.Rmax));
  const x = reakcje.map((r) => os.doPx(r.podpora.x));
  const doLewej = (i: number) => wymagane(x[i], 'położenie') - (x[i - 1] ?? 0);
  const doPrawej = (i: number) => (x[i + 1] ?? os.szerokosc) - wymagane(x[i], 'położenie');
  // Podpis stoi po stronie, po której jest więcej miejsca do sąsiedniej podpory.
  const wPrawo = reakcje.map((_, i) => doPrawej(i) >= doLewej(i));
  const nrWskazanej = reakcje.findIndex((r) => r.podpora.id === wskazana);

  const podpisy = reakcje.map((r, i) => {
    const prawo = wymagane(wPrawo[i], 'wartość');
    const sasiad = prawo ? i + 1 : i - 1;
    const razem = reakcje[sasiad] !== undefined && wPrawo[sasiad] !== prawo;
    const luka = prawo ? doPrawej(i) : doLewej(i);
    // Dwa podpisy w jednej luce dzielą ją na pół. Wskazany bierze całą, a drugi na ten czas znika.
    const napisy = napisyReakcji(r, i === nrWskazanej, rzut);
    const szer = (t: string) => szerokoscTekstu(t, PISMO) + 8;
    const zLitera = (t: string) => szer(`${r.podpora.id} ${t}`);
    const miejsce = razem ? luka / 2 - 4 : luka - 14;
    const obok = napisy.find((t) => zLitera(t) <= miejsce);
    const pelny = i === nrWskazanej && razem && obok !== napisy[0];
    // Na wąskim ekranie liczba jest ważniejsza od litery, więc litera przechodzi wyżej, obok znaku podpory.
    const tekst = pelny ? napisy.find((t) => zLitera(t) <= luka - 14) ?? wymagane(napisy.at(-1), 'napis') : obok ?? napisy.find((t) => szer(t) <= miejsce) ?? '';

    return { r, x: wymagane(x[i], 'położenie'), prawo, tekst, literaWyzej: !pelny && obok === undefined, zaslania: pelny ? sasiad : -1 };
  });

  return podpisy.map(({ r, x: xs, prawo, tekst, literaWyzej }, i) => {
    if (podpisy.some((p) => p.zaslania === i)) return null;
    const wGore = !r.odrywaSie;
    const [y0, y1] = wGore ? [yDol + 33, yDol + 18] : [yDol + 18, yDol + 33];

    return (
      <g key={r.podpora.id} className={css.reakcja} data-zle={r.odrywaSie || undefined}>
        {r.odrywaSie || r.zakres.Rmax >= 0.05 || (rzut === 'gory' && r.zakres.Rmin <= -0.05) ? (
          <>
            <line x1={xs} x2={xs} y1={y0} y2={y1 + (wGore ? 5 : -5)} />
            <path d={grot(xs, y1, 0, wGore ? -1 : 1, 7)} />
          </>
        ) : null}
        {literaWyzej ? <text className={css.litera} x={xs + (prawo ? 12 : -12)} y={yDol + 13} textAnchor={prawo ? 'start' : 'end'}>{r.podpora.id}</text> : null}
        <text x={xs + (prawo ? 8 : -8)} y={yDol + 30} textAnchor={prawo ? 'start' : 'end'}>
          {literaWyzej ? null : <tspan className={css.litera}>{r.podpora.id}</tspan>}
          <tspan dx={literaWyzej ? 0 : 5}>{tekst}</tspan>
        </text>
      </g>
    );
  });
}

/** Uchwyty na granicach stref strzemion i opis strefy, której dotyczy zaznaczenie. */
export function Strefy({ projekt, os, yDol, pole, akcje, onZaznacz, zaznaczona }: Omit<Props, 'onOtworz' | 'onWskaz' | 'zaznaczone' | 'yGora'> & { zaznaczona: string | null }) {
  const granice = graniceStref(projekt);
  const { strzemiona } = projekt.zbrojenie;
  const przeszkody = projekt.belka.podpory.map((p) => os.doPx(p.x));

  return (
    <>
      {strzemiona.filter((s) => s.id === zaznaczona).map((s) => {
        const [od, doo] = [Math.max(os.doPx(s.odX), os.lewy) + 8, os.doPx(Math.min(s.doX, os.L)) - 8];
        const wewnatrz = przeszkody.filter((x) => x > od - 12 && x < doo + 12).sort((a, b) => a - b);
        const brzegi = [od, ...wewnatrz.flatMap((x) => [x - 13, x + 13]), doo];
        let luka = { od: 0, dl: 0 };

        for (let i = 0; i < brzegi.length; i += 2) {
          const dl = wymagane(brzegi[i + 1], 'brzeg') - wymagane(brzegi[i], 'brzeg');

          if (dl > luka.dl) luka = { od: wymagane(brzegi[i], 'brzeg'), dl };
        }

        const srednica = liczba(s.srednica, 'wymiar');
        const rozstaw = liczba(s.rozstaw, 'wymiar');
        const tekst = [`⌀${srednica} co ${rozstaw} mm`, `⌀${srednica}/${rozstaw}`].find((t) => szerokoscTekstu(t, PISMO) <= luka.dl);

        return tekst ? <text key={s.id} className={css.opisStrefy} x={luka.od + luka.dl / 2} y={yDol + 13} textAnchor="middle">{tekst}</text> : null;
      })}
      {granice.map((x, nr) => {
        const cel: Cel = { co: 'granica', nr };
        const { min, max } = zakresPolozenia(projekt, cel);
        const px = os.doPx(x);
        const strefa = strzemiona.find((s) => s.odX === x) ?? wymagane(strzemiona.find((s) => s.doX === x), 'strefa strzemion');

        return (
          <g
            key={nr}
            role="slider"
            tabIndex={0}
            data-klucz={`granica:${nr}`}
            aria-label={`Granica stref strzemion ${nr + 1}, położenie`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={x}
            aria-valuetext={`${liczba(x, 'polozenie')} metra`}
            className={css.granica}
            onFocus={() => onZaznacz(strefa.id)}
            onKeyDown={(e) => akcje.klawiszPolozenia(e, cel)}
            onPointerDown={(e) => {
              e.currentTarget.focus({ preventScroll: true });
              akcje.chwyc(e, { cel, wartosc: null });
            }}
          >
            <rect className={css.pole} x={px - pole / 2} y={yDol - 8} width={pole} height={Math.max(20, pole * 0.7)} />
            <rect className={css.uchwyt} x={px - 2} y={yDol - 4} width={4} height={10} rx={2} />
          </g>
        );
      })}
    </>
  );
}

/** Łańcuch wymiarów pod belką: odległości od podpór do przesuwanej rzeczy. */
export function Wymiary({ punkty, os, y }: { punkty: readonly number[]; os: OsX; y: number }) {
  return (
    <g className={css.wymiary}>
      {punkty.slice(1).map((x, i) => {
        const [a, b] = [os.doPx(wymagane(punkty[i], 'punkt wykresu')), os.doPx(x)];
        const tekst = zJednostka(x - wymagane(punkty[i], 'punkt wykresu'), 'polozenie');
        const szer = szerokoscTekstu(tekst, PISMO) + 8;
        const srodek = (a + b) / 2;

        return (
          <g key={i}>
            <path d={`M${a} ${y - 4}V${y + 4}M${b} ${y - 4}V${y + 4}M${a} ${y}H${b}`} />
            {szer < b - a - 4 ? (
              <>
                <rect x={srodek - szer / 2} y={y - 8} width={szer} height={16} />
                <text x={srodek} y={y + 4} textAnchor="middle">{tekst}</text>
              </>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
