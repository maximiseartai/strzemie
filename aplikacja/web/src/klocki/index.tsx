/** Dowolny przekrój, bez belki: układa się go z klocków, a potem ogląda jego rdzeń i naprężenia. Każde spojrzenie ma w lewym pasku swoje pytanie. */
import { useMemo, useRef, useState } from 'react';
import { obszarKlockow, przekrojKlockow, type Klocek, type PrzekrojKlockow } from '@strzemie/silnik';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useUklad } from '../powloka/uklad.ts';
import { Dymki, utworzUchwyt } from '../przekroj/Dymki.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { oddajRysunek, type Sposob } from '../druk/zapis.ts';
import { ZapisRysunku } from '../przekroj/ZapisRysunku.tsx';
import { Przyciski, Segmenty } from '../ui/index.tsx';
import { cm } from './liczby.ts';
import { Lista } from './Lista.tsx';
import { PlanszaNaprezen, PunktZBliska, SilyIMaterial, TabelaPunktow, usePunkty } from './Naprezenia.tsx';
import { Plansza } from './Plansza.tsx';
import { DrogaRdzenia, PlanszaRdzenia, SilaRdzenia, useKroki } from './Rdzen.tsx';
import { useKlocki, type Spojrzenie } from './stan.ts';
import { najgorszy } from './naprezenia.ts';
import { odRogu } from '@strzemie/edycja/klocki-przekroju';
import { SlupSciskany } from './Wyboczenie.tsx';
import { Charakterystyki, Droga, useSkrecanie, Wklady } from './Wyniki.tsx';
import { PytaniaOPrzekroj } from './PytaniaOPrzekroj.tsx';
import { Uplastycznienie } from './Uplastycznienie.tsx';
import css from './klocki.module.css';

const SPOJRZENIA = [{ wartosc: 'klocki', etykieta: 'Klocki' }, { wartosc: 'rdzen', etykieta: 'Rdzeń' }, { wartosc: 'naprezenia', etykieta: 'Naprężenia' }] as const;
const PLIKI: Record<Spojrzenie, string> = { klocki: 'Przekrój z klocków', rdzen: 'Przekrój z klocków, rdzeń', naprezenia: 'Przekrój z klocków, naprężenia' };

export default function Klocki() {
  const { klocki } = useKlocki((s) => s.przekroj);
  const spojrzenie = useKlocki((s) => s.spojrzenie);
  const telefon = useUklad() === 'telefon';
  const [uchwyt] = useState(utworzUchwyt);
  const [ramka, szerokosc] = useSzerokosc(telefon ? 358 : 720);
  const rysunek = useRef<SVGSVGElement>(null);
  /** Punkt oglądany z bliska. null = najgorszy, dopóki nikt nie wybrał innego. */
  const [wybrany, wybierz] = useState<number | null>(null);

  // Rysunek trzyma położenia z planszy, a liczby liczą się od rogu przekroju, tak jak na kartce.
  const p = useMemo(() => przekrojKlockow(klocki), [klocki]);
  const odRoguPrzekroju = useMemo(() => przekrojKlockow(odRogu(klocki)), [klocki]);
  const lista = usePunkty(spojrzenie === 'naprezenia' ? p : null);
  const skrecanie = useSkrecanie(spojrzenie === 'naprezenia' ? p : null);
  const { krok, onSposob, onKrok } = useKroki(spojrzenie === 'rdzen' ? p : null);
  const zly = najgorszy(lista, useKlocki((s) => s.hipoteza));
  const nr = Math.min(wybrany ?? (zly ? lista.indexOf(zly) : 0), Math.max(lista.length - 1, 0));

  const wysokosc = telefon ? 300 : 440;
  const zapisz = (sposob: Sposob) => void oddajRysunek({ svg: rysunek.current!, naglowek: podpis(p), plik: PLIKI[spojrzenie] }, sposob);
  const wspolne = { ref: rysunek, szerokosc, wysokosc };
  const uwagi = useMemo(() => uwagiKlockow(klocki, p), [klocki, p]);

  const pytanie = spojrzenie === 'klocki' || !p ? <Lista /> : spojrzenie === 'rdzen' ? <SilaRdzenia p={p} /> : <SilyIMaterial p={p} lista={lista} />;
  const obok = !p || !odRoguPrzekroju ? null
    : spojrzenie === 'naprezenia' ? <TabelaPunktow p={p} lista={lista} wybrany={nr} onWybierz={wybierz} uchwyt={uchwyt} />
      : <Charakterystyki p={odRoguPrzekroju} uchwyt={uchwyt} />;
  const nizej = !p || !odRoguPrzekroju ? null
    : spojrzenie === 'klocki' ? <><Wklady p={odRoguPrzekroju} /><Droga p={odRoguPrzekroju} /><SlupSciskany p={odRoguPrzekroju} /><PytaniaOPrzekroj p={odRoguPrzekroju} /></>
      : spojrzenie === 'rdzen' ? <DrogaRdzenia p={p} krok={krok} onSposob={onSposob} onKrok={onKrok} />
        : <>{lista[nr] ? <PunktZBliska p={p} q={lista[nr]} uchwyt={uchwyt} szerokosc={szerokosc} /> : null}<Uplastycznienie p={p} /></>;
  // Na telefonie kroki rdzenia stoją przed charakterystykami, bo to ich dotyczy rysunek nad nimi.
  const liczby = <div className={css.liczby}>{spojrzenie === 'rdzen' ? <>{nizej}{obok}</> : <>{obok}{nizej}</>}{p ? <Przyciski><ZapisRysunku onZapisz={zapisz} /></Przyciski> : null}</div>;

  return (
    <ZPaskami
      strona srodek="dokument"
      kolumna={(
        <>
          <div className={css.spojrzenia}><Segmenty<Spojrzenie> nazwa="Na co patrzę" wartosc={spojrzenie} opcje={SPOJRZENIA} onZmiana={(s) => useKlocki.setState({ spojrzenie: s })} /></div>
          {pytanie}
          {telefon ? liczby : null}
        </>
      )}
    >
      <div className={css.dokument} data-przyklejony={telefon || undefined}>
        {/* W naprężeniach nagłówkiem jest odpowiedź w lewym pasku. */}
        {spojrzenie === 'naprezenia' && p ? null : <h1 className="tylko-czytnik">Dowolny przekrój</h1>}
        <section className={css.gora} aria-label="Rysunek przekroju">
          <div ref={ramka} className={css.pole}>
            {!p || spojrzenie === 'klocki' ? <Plansza {...wspolne} zlozony={p} />
              : spojrzenie === 'rdzen' ? <PlanszaRdzenia {...wspolne} p={p} uchwyt={uchwyt} krok={krok} />
                : <PlanszaNaprezen {...wspolne} p={p} uchwyt={uchwyt} lista={lista} wybrany={nr} onWybierz={wybierz} skrecanie={skrecanie} />}
            <div className={css.uwagi} role="status">{uwagi.map((u) => <p key={u}>{u}</p>)}</div>
          </div>
          {telefon ? null : obok ? <div className={css.kolumna}>{obok}</div> : null}
        </section>
        {telefon || !p ? null : <>{nizej}<Przyciski><ZapisRysunku onZapisz={zapisz} /></Przyciski></>}
      </div>
      <Dymki uchwyt={uchwyt} />
    </ZPaskami>
  );
}

const podpis = (p: PrzekrojKlockow | null): string => (p ? `A = ${cm(p.A, 2)} cm², I_y = ${cm(p.Ix, 4)} cm⁴, I_z = ${cm(p.Iy, 4)} cm⁴` : 'Przekrój');

/** Co w układzie sprawia, że liczby znaczą coś innego, niż widać na rysunku. */
export function uwagiKlockow(klocki: readonly Klocek[], p: PrzekrojKlockow | null): string[] {
  if (klocki.length === 0) return ['Dołóż pierwszy klocek albo weź gotowy układ.'];
  const obszar = p?.obszar ?? obszarKlockow(klocki);
  const pole = (A: number) => `${cm(A, 2)} cm²`;
  return [
    ...(p ? [] : ['Wycięcia zabrały za dużo, więc nie ma czego policzyć.']),
    ...obszar.zachodza.map(({ a, b, A }) => `Klocki ${a + 1} i ${b + 1} zachodzą na siebie. Wspólne ${pole(A)} liczy się dwa razy.`),
    ...obszar.wPustym.map(({ klocek, A }) => `Wycięcie ${klocek + 1} wychodzi poza materiał. Odejmuje też ${pole(A)}, których tam nie ma.`),
    ...(p && obszar.czesci > 1 ? ['Klocki się nie stykają. Liczby zakładają, że coś łączy je w jeden pręt.'] : []),
  ];
}
