/**
 * Arkusz „Rozrysowanie prętów”: belka, pod nią na tej samej osi obwiednia momentów z nośnością, a pod nią wyciągnięte pręty. Koniec pręta
 * chwyta się na rysunku. Belka jest liczona od nowa w tej samej klatce, więc skok linii nośności jedzie razem z ręką.
 */
import { useMemo, useRef, type KeyboardEvent } from 'react';
import { rozrysujPrety, type KoniecGrupy, type Projekt, type SlupyPodpor, type Wykaz, type WynikAnalizy } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';
import { magnesyPretow } from './magnesy.ts';
import { polozenie, ustawPolozenie, type Cel } from '../schemat/gest.ts';
import { useGesty } from '../schemat/useGesty.ts';
import { zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { Obwiednia } from './Obwiednia.tsx';
import css from './arkusz.module.css';
import { Widok, type Wskazywanie } from './Rysunek.tsx';
import { ulozWidok, type Przekroj, type UkladWidoku } from './uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

type Ok = Extract<WynikAnalizy, { ok: true }>;
type Koniec = 'odX' | 'doX';

interface Props {
  wynik: Ok;
  wykaz: Wykaz;
  szerokosc: number;
  przekroje: readonly Przekroj[];
  slupy: SlupyPodpor | undefined;
  wskazywanie: Wskazywanie;
  /** Grupa wskazana na rysunku. */
  grupa: number | null;
}

const WYSOKA = 208;
const NISKA = 160;

export function Arkusz({ wynik, wykaz, szerokosc, przekroje, slupy, wskazywanie, grupa }: Props) {
  const { model, analiza } = wynik;
  const { projekt } = model;
  const r = useMemo(() => rozrysujPrety(model, analiza), [model, analiza]);
  const u = ulozWidok(model, wykaz, { szerokosc, obwiednia: r ? (szerokosc < 560 ? NISKA : WYSOKA) : 0 });
  const svg = useRef<SVGSVGElement>(null);
  const { ruch, chwyc, naSvg } = useGesty({ doPx: u.x }, svg, 'boku', MAGNESY);
  const cel = ruch?.rodzaj === 'polozenie' && ruch.cel.co === 'pret' ? ruch.cel : null;
  // Numery nadaje się od najdłuższego pręta, więc w trakcie ciągnięcia ten sam pręt może dostać inny.
  const ciagniety = cel ? projekt.zbrojenie.prety.findIndex((g) => g.id === cel.id) : null;
  const nrGrupy = (i: number) => wykaz.prety.find((p) => p.indeksGrupy === i)?.nr ?? null;
  const wskazana = ciagniety ?? grupa;
  return (
    <Widok
      model={model} wykaz={wykaz} u={u} przekroje={przekroje} slupy={slupy} wskazywanie={ciagniety === null ? wskazywanie : { ...wskazywanie, nr: nrGrupy(ciagniety), onWskaz: () => undefined }}
      gesty={{ ref: svg, ...naSvg, 'data-ciagnie': cel ? '' : undefined } as object}
    >
      {r && u.obwiednia ? <Obwiednia analiza={analiza} r={r} x={u.x} szerokosc={u.szerokosc} pas={u.obwiednia} wskazana={wskazana} ciagniety={cel?.koniec ?? null} /> : null}
      {konceNaRysunku(u, projekt).map(({ indeksGrupy, koniec, px, py }) => (
        <Uchwyt
          key={`${indeksGrupy}/${koniec}`} projekt={projekt} indeksGrupy={indeksGrupy} koniec={koniec} px={px} py={py} u={u}
          k={r?.konce.find((q) => q.indeksGrupy === indeksGrupy && q.koniec === koniec)} wReku={ciagniety === indeksGrupy && cel?.koniec === koniec}
          magnes={ruch?.rodzaj === 'polozenie' ? ruch.magnes?.opis ?? null : null} onChwyc={(e, c) => chwyc(e, { cel: c, wartosc: null })}
        />
      ))}
    </Widok>
  );
}

/** Pierwszy i ostatni kawałek każdej grupy. Końce przy zakładach i przegubach wynikają z długości prętów i belki, więc się ich nie chwyta. */
function konceNaRysunku(u: UkladWidoku, { zbrojenie }: Projekt): { indeksGrupy: number; koniec: Koniec; px: number; py: number }[] {
  return zbrojenie.prety.flatMap((_, indeksGrupy) => {
    const kawalki = u.wyciagniete.filter((p) => p.indeksGrupy === indeksGrupy);
    if (kawalki.length === 0) return [];
    const [lewy, prawy] = [kawalki.reduce((a, p) => (p.odX < a.odX ? p : a)), kawalki.reduce((a, p) => (p.doX > a.doX ? p : a))];
    return [{ indeksGrupy, koniec: 'odX' as const, px: u.x(lewy.odX), py: lewy.py }, { indeksGrupy, koniec: 'doX' as const, px: u.x(prawy.doX), py: prawy.py }];
  });
}

const MAGNESY = { magnesy: magnesyPretow, zasiegPx: 8 };
const NAZWA_STRONY = { dol: 'dołem', gora: 'górą', bok: 'po bokach' } as const;

interface PropsUchwytu {
  projekt: Projekt;
  indeksGrupy: number;
  koniec: Koniec;
  px: number;
  py: number;
  u: UkladWidoku;
  k: KoniecGrupy | undefined;
  wReku: boolean;
  magnes: string | null;
  onChwyc: (e: React.PointerEvent, cel: Cel) => void;
}

function Uchwyt({ projekt, indeksGrupy, koniec, px, py, u, k, wReku, magnes, onChwyc }: PropsUchwytu) {
  const g = wymagane(projekt.zbrojenie.prety[indeksGrupy], 'pręt');
  const L = projekt.belka.dlugosc;
  const cel: Cel = { co: 'pret', id: g.id, koniec };
  const przesun = (x: number) => zmienProjekt((p) => ustawPolozenie(p, cel, x), `koniec:${g.id}:${koniec}`);
  const klawisz = (e: KeyboardEvent) => {
    const x = wymagane(polozenie(projekt, cel), 'położenie');
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.05;
    if (e.key === 'ArrowLeft') przesun(x - krok);
    else if (e.key === 'ArrowRight') przesun(x + krok);
    else if (e.key === 'Home') przesun(0);
    else if (e.key === 'End') przesun(L);
    else return;
    e.preventDefault();
  };
  const x = g[koniec];
  const znak = koniec === 'odX' ? -1 : 1;
  return (
    <g
      className={css.uchwyt} data-wreku={wReku || undefined} transform={`translate(${px} ${py})`}
      role="slider" tabIndex={0} aria-label={`${koniec === 'odX' ? 'Początek' : 'Koniec'} prętów ${g.liczba}⌀${g.srednica} ${NAZWA_STRONY[g.polozenie]}`}
      aria-valuemin={0} aria-valuemax={L} aria-valuenow={x} aria-valuetext={`${zJednostka(x, 'polozenie')}${k ? `, przestaje być potrzebny w ${zJednostka(k.zbedny.x, 'polozenie')}` : ''}`}
      onPointerDown={(e) => onChwyc(e, cel)} onKeyDown={klawisz} onBlur={zakonczGest}
    >
      <circle className={css.pole} r={16} />
      {wReku && u.obwiednia ? <path className={css.prowadnica} d={`M0 0V${u.obwiednia.gora - py}${k ? `M${u.x(k.zbedny.x) - px} 0V${u.obwiednia.gora - py}` : ''}`} /> : null}
      <circle className={css.kolo} r={5} />
      {wReku ? <Odczyt x={x} k={k} znak={znak} magnes={magnes} px={px} szerokosc={u.szerokosc} /> : null}
    </g>
  );
}

/** Gdzie jest koniec w ręku i ile pręta zostaje za punktem, w którym nie jest już potrzebny. @param znak 1 = prawy koniec pręta */
function Odczyt({ x, k, znak, magnes, px, szerokosc }: { x: number; k: KoniecGrupy | undefined; znak: 1 | -1; magnes: string | null; px: number; szerokosc: number }) {
  const miejsce = zJednostka(x, 'polozenie');
  const zaPunktem = (punkt: number) => znak * (x - punkt) * 1000;
  const dopisek = magnes ?? (!k ? ''
    : zaPunktem(k.najblizej) < -0.5 ? `o ${zapis(-zaPunktem(k.najblizej), 0)} mm za krótko` : `${zapis(zaPunktem(k.zbedny.x), 0)} mm za punktem, pełne zakotwienie ${zapis(k.lbd, 0)}`);
  const szer = szerokoscTekstu(`${miejsce}  ${dopisek}`, PISMO) + 8;
  const poLewej = px + szer > szerokosc && px > szer;
  return <text className={css.odczyt} x={poLewej ? -10 : 10} y={17} textAnchor={poLewej ? 'end' : 'start'}><tspan>{miejsce}</tspan>{dopisek ? `  ${dopisek}` : ''}</text>;
}
