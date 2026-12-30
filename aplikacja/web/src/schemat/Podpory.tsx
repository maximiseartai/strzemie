/** Podpory, reakcje, granice stref strzemion i wymiary podczas ruchu. Wszystko, co leży pod belką. */
import type { KeyboardEvent, PointerEvent } from 'react';
import type { Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useWidok } from '../stan/widok.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { graniceStref, literaPodpory, podporyOdLewej, zakresPolozenia, type Cel } from './gest.ts';
import { grot, kreskowanie, kreskowanieSciany } from './ksztalty.ts';
import type { Akcje } from './Obciazenia.tsx';
import css from './schemat.module.css';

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
}

export function Podpory({ projekt, os, yGora, yDol, pole, zaznaczone, akcje, onZaznacz, onOtworz }: Props) {
  const podpory = podporyOdLewej(projekt);
  // Belka potrzebuje jednej podpory nieprzesuwnej w poziomie. Jest nią utwierdzenie, a bez niego pierwszy przegub.
  const nieprzesuwna = podpory.find((p) => p.rodzaj === 'utwierdzenie') ?? podpory[0];
  return podpory.map((p, i) => {
    const x = os.doPx(Math.min(p.x, os.L));
    const cel: Cel = { co: 'podpora', id: p.id };
    const { min, max } = zakresPolozenia(projekt, cel);
    const rodzaj = p.rodzaj === 'utwierdzenie' ? 'utwierdzenie' : p === nieprzesuwna ? 'przegub' : 'przegub przesuwny';
    const strona = p.x <= 0 ? -1 : p.x >= os.L ? 1 : null;
    const polSzer = ((p.szerokosc / 2000) * (os.doPx(os.L) - os.doPx(0))) / os.L;
    return (
      <g
        key={p.id}
        role="slider"
        tabIndex={0}
        data-klucz={`podpora:${p.id}`}
        aria-label={`Podpora ${literaPodpory(i)}, ${rodzaj}, położenie`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={p.x}
        aria-valuetext={`${liczba(p.x, 'polozenie')} metra`}
        className={css.podpora}
        data-zaznaczone={p.id === zaznaczone || undefined}
        onFocus={() => onZaznacz(p.id)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return akcje.klawiszPolozenia(e, cel);
          e.preventDefault();
          onOtworz(p.id);
        }}
        onPointerDown={(e: PointerEvent<SVGElement>) => {
          e.currentTarget.focus({ preventScroll: true });
          akcje.chwyc(e, { cel, wartosc: null, klik: () => onOtworz(p.id) });
        }}
      >
        <rect className={css.pole} x={x - pole / 2} y={yDol - 2} width={pole} height={Math.max(24, pole * 0.8)} />
        {p.rodzaj === 'utwierdzenie' && strona ? (
          <>
            <rect className={css.pole} x={x - (strona < 0 ? 16 : 0)} y={yGora - 6} width={16} height={yDol - yGora + 12} />
            <line className={css.sciana} x1={x} x2={x} y1={yGora - 6} y2={yDol + 6} />
            <path className={css.kreskowanie} d={kreskowanieSciany(x + strona, yGora - 5, yDol + 6, strona)} />
          </>
        ) : p.rodzaj === 'utwierdzenie' ? (
          <>
            <path className={css.symbol} d={`M${x - 8} ${yDol + 1}H${x + 8}V${yDol + 10}H${x - 8}Z`} />
            <path className={css.kreskowanie} d={kreskowanie(x - 9, x + 12, yDol + 11, 4)} />
          </>
        ) : (
          <>
            <path className={css.symbol} d={`M${x} ${yDol + 1}L${x + 7} ${yDol + 11}H${x - 7}Z`} />
            {p === nieprzesuwna
              ? <path className={css.kreskowanie} d={kreskowanie(x - 9, x + 12, yDol + 12, 4)} />
              : <line className={css.sciana} x1={x - 9} x2={x + 9} y1={yDol + 14.5} y2={yDol + 14.5} />}
          </>
        )}
        {polSzer > 1 && !(p.rodzaj === 'utwierdzenie' && strona) ? (
          <line className={css.podparcie} x1={x - polSzer} x2={x + polSzer} y1={yDol + 0.5} y2={yDol + 0.5} />
        ) : null}
      </g>
    );
  });
}

export function Reakcje({ projekt, os, yDol }: { projekt: Projekt; os: OsX; yDol: number }) {
  const wynik = useAnaliza();
  const stan = useWidok((s) => s.stan);
  if (!wynik.ok) return null;
  const reakcje = wynik.analiza.reakcje[stan];
  const podpory = podporyOdLewej(projekt);
  return podpory.map((p, i) => {
    const r = reakcje.find((v) => v.idPodpory === p.id);
    if (!r || !Number.isFinite(r.R)) return null;
    const x = os.doPx(p.x);
    const teksty = [
      zJednostka(r.R, 'sila'),
      Math.abs(r.M) >= 0.05 ? `M\u202f${zJednostka(r.M, 'moment')}` : '',
      Math.abs(r.T) >= 0.05 ? `T\u202f${zJednostka(r.T, 'moment')}` : '',
    ].filter(Boolean);
    // Podpis stoi po stronie, po której jest więcej miejsca do sąsiedniej podpory.
    const doLewej = x - (podpory[i - 1] ? os.doPx(podpory[i - 1]!.x) : 0);
    const doPrawej = (podpory[i + 1] ? os.doPx(podpory[i + 1]!.x) : os.szerokosc) - x;
    const wPrawo = doPrawej >= doLewej;
    const miejsce = (wPrawo ? doPrawej : doLewej) - 14;
    while (teksty.length > 1 && szerokoscTekstu(`${literaPodpory(i)} ${teksty.join('  ')}`, PISMO) + 8 > miejsce) teksty.pop();
    const [y0, y1] = r.R >= 0 ? [yDol + 33, yDol + 18] : [yDol + 18, yDol + 33];
    return (
      <g key={p.id} className={css.reakcja}>
        {Math.abs(r.R) >= 0.05 ? (
          <>
            <line x1={x} x2={x} y1={y0} y2={y1 + (r.R >= 0 ? 5 : -5)} />
            <path d={grot(x, y1, 0, r.R >= 0 ? -1 : 1, 7)} />
          </>
        ) : null}
        <text x={x + (wPrawo ? 8 : -8)} y={yDol + 30} textAnchor={wPrawo ? 'start' : 'end'}>
          <tspan className={css.litera}>{literaPodpory(i)}</tspan>
          {teksty.map((t) => <tspan key={t} dx={5}>{t}</tspan>)}
        </text>
      </g>
    );
  });
}

/** Uchwyty na granicach stref strzemion i opis strefy, której dotyczy zaznaczenie. */
export function Strefy({ projekt, os, yDol, pole, akcje, onZaznacz, zaznaczona }: Omit<Props, 'onOtworz' | 'zaznaczone' | 'yGora'> & { zaznaczona: string | null }) {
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
          const dl = brzegi[i + 1]! - brzegi[i]!;
          if (dl > luka.dl) luka = { od: brzegi[i]!, dl };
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
        const strefa = strzemiona.find((s) => s.odX === x) ?? strzemiona.find((s) => s.doX === x)!;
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
        const [a, b] = [os.doPx(punkty[i]!), os.doPx(x)];
        const tekst = zJednostka(x - punkty[i]!, 'polozenie');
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
