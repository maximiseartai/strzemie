/** Pręt z tego przekroju ściskany osiowo: podparcie w dwóch płaszczyznach, wykres σ_kr od smukłości i cała droga do siły krytycznej. */
import { useMemo, useState, type ReactNode } from 'react';
import { GraduationCap } from 'lucide-react';
import { krokiWyboczenia, naprezenieKrytyczne, wyboczenieKlockow, wyprowadzenieEulera, type PretSciskany, type PrzekrojKlockow, type PrzekrojZKlockow, type Wyboczenie } from '@strzemie/silnik';
import { Tok } from '../obliczenia/Slad.tsx';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakSlupa } from '../ui/znaki.tsx';
import { cyfry } from './liczby.ts';
import { PytanieOdwrotne } from './PytanieOdwrotne.tsx';
import { useKlocki, zakonczGest, zmien } from './stan.ts';
import { Wyprowadzenie } from './Wyprowadzenie.tsx';
import css from './klocki.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

type Slup = NonNullable<PrzekrojZKlockow['slup']>;
/** Stal St3S z zadań: granica proporcjonalności 200 MPa. */
const NA_POCZATEK: Slup = { L: 3, miY: 1, miZ: 1, RH: 200 };

const PODPARCIA = [
  { mi: 1, etykieta: 'Dwa przeguby, μ = 1' }, { mi: 0.7, etykieta: 'Utwierdzenie i przegub, μ = 0,7' }, { mi: 0.5, etykieta: 'Dwa utwierdzenia, μ = 0,5' }, { mi: 2, etykieta: 'Wspornik, μ = 2' },
];
const INNE = 'inne';
const OPCJE = [...PODPARCIA.map((p) => ({ wartosc: String(p.mi), etykieta: p.etykieta })), { wartosc: INNE, etykieta: 'Inna μ' }];

export function SlupSciskany({ p }: { p: PrzekrojKlockow }) {
  const slup = useKlocki((s) => s.przekroj.slup);
  const [otwarty, otworz] = useState(slup !== undefined);
  return (
    <section className={css.wklad} aria-label="Ściskanie osiowe">
      <Przyciski><Przycisk znak={ZnakSlupa} aria-expanded={otwarty} onClick={() => { if (!slup) zmien((q) => ({ ...q, slup: NA_POCZATEK })); otworz(!otwarty); }}>Ściskanie i wyboczenie</Przycisk></Przyciski>
      {otwarty ? <Karta p={p} s={slup ?? NA_POCZATEK} /> : null}
    </section>
  );
}

function Karta({ p, s }: { p: PrzekrojKlockow; s: Slup }) {
  const { E, f } = useKlocki((q) => q.przekroj.material);
  const [nauka, uczSie] = useState(false);
  // Granica proporcjonalności powyżej plastyczności nie ma sensu, a przy słabszym materiale tak by wyszło.
  const d = useMemo((): PretSciskany => ({ L: s.L, mi: [s.miY, s.miZ], E, RH: Math.min(s.RH, f), Re: f }), [s, E, f]);
  const cechy = useMemo(() => (s.podane ? { A: 100 * s.podane.poleCm2, Ix: 1e4 * s.podane.IyCm4, Iy: 1e4 * s.podane.IzCm4, Ixy: 0 } : p), [p, s.podane]);
  const w = useMemo(() => wyboczenieKlockow(cechy, d), [cechy, d]);
  const kroki = useMemo(() => krokiWyboczenia(cechy, d, w), [cechy, d, w]);
  const eulera = useMemo(() => wyprowadzenieEulera(cechy, d, w), [cechy, d, w]);
  const ustaw = (zmiana: Partial<Slup>, gest: string | null) => zmien((q) => ({ ...q, slup: { ...NA_POCZATEK, ...q.slup, ...zmiana } }), gest);
  const material = (klucz: 'E' | 'f', v: number) => zmien((q) => ({ ...q, material: { ...q.material, rodzaj: 'wlasny', [klucz]: v } }), `material:${klucz}`);
  const [a, b] = w.plaszczyzny;
  return (
    <>
      <h2>Wyboczy się wokół osi {w.plaszczyzny[w.decyduje].os} przy sile <span className={css.wynik}>{cyfry(w.Fkr)}{'\u202f'}kN</span></h2>
      <div className={css.slup}>
        <div className={css.grupa}>
          <PoleLiczbowe etykieta="Długość L" jednostka="m" wartosc={s.L} krok={0.1} min={0.01} max={1000} miejsca={3} onKoniec={zakonczGest} onZmiana={(L) => ustaw({ L }, 'slup:L')} />
          <Podparcie os={a.os} mi={s.miY} onZmiana={(miY, gest) => ustaw({ miY }, gest && `${gest}Y`)} />
          <Podparcie os={b.os} mi={s.miZ} onZmiana={(miZ, gest) => ustaw({ miZ }, gest && `${gest}Z`)} />
          <PoleLiczbowe etykieta="Sprężystość E" jednostka="GPa" wartosc={E} krok={5} min={0.1} max={10_000} miejsca={2} onKoniec={zakonczGest} onZmiana={(v) => material('E', v)} />
          <PoleLiczbowe etykieta={<>Proporcjonalność R<sub>H</sub></>} nazwa="Granica proporcjonalności" jednostka="MPa" wartosc={d.RH} krok={5} min={0.1} max={f} miejsca={1} onKoniec={zakonczGest} onZmiana={(RH) => ustaw({ RH }, 'slup:RH')} />
          <PoleLiczbowe etykieta={<>Plastyczność R<sub>e</sub></>} nazwa="Granica plastyczności" jednostka="MPa" wartosc={f} krok={5} min={0.1} max={100_000} miejsca={1} onKoniec={zakonczGest} onZmiana={(v) => material('f', v)} />
          <Podane p={p} podane={s.podane} onZmiana={(podane, gest) => ustaw({ podane }, gest)} />
        </div>
        <Wykres d={d} w={w} />
      </div>
      <Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => uczSie(!nauka)}>Krok po kroku</Przycisk></Przyciski>
      <Tok kroki={kroki} nauka={nauka} />
      <Wyprowadzenie tytul="Skąd wzór na σ_kr" kroki={eulera} />
      <PytanieOdwrotne A={cechy.A} zLiczb={s.podane !== undefined} dane={d} wyboczenie={w} onDlugosc={(L) => ustaw({ L }, null)} />
    </>
  );
}

function Podane({ p, podane, onZmiana }: { p: PrzekrojKlockow; podane: Slup['podane']; onZmiana: (podane: Slup['podane'], gest: string | null) => void }) {
  const zPrzekroju = { poleCm2: p.A / 100, IyCm4: p.Ix / 1e4, IzCm4: p.Iy / 1e4 };
  const pole = (etykieta: string, jednostka: string, klucz: keyof typeof zPrzekroju) => (podane ? <PoleLiczbowe etykieta={etykieta} jednostka={jednostka} wartosc={podane[klucz]} krok={1} min={0.001} miejsca={3} onKoniec={zakonczGest} onZmiana={(v) => onZmiana({ ...podane, [klucz]: v }, 'slup:podane')} /> : null);

  return (
    <>
      <Przyciski><Przycisk wariant="cichy" znak={null} aria-pressed={podane !== undefined} onClick={() => onZmiana(podane ? undefined : zPrzekroju, null)}>Pole i momenty z treści zadania</Przycisk></Przyciski>
      {pole('Pole A', 'cm²', 'poleCm2')}
      {pole('Moment I wokół osi y', 'cm⁴', 'IyCm4')}
      {pole('Moment I wokół osi z', 'cm⁴', 'IzCm4')}
    </>
  );
}

/** Jak trzymane są końce, gdy pręt wygina się wokół tej osi. W dwóch płaszczyznach bywa to co innego. */
function Podparcie({ os, mi, onZmiana }: { os: string; mi: number; onZmiana: (mi: number, gest: string | null) => void }) {
  const [inne, ustawInne] = useState(!PODPARCIA.some((q) => q.mi === mi));
  return (
    <>
      <div className={css.podparcie}>
        <span>Końce, wokół osi {os}</span>
        <Wybor nazwa={`Końce, wokół osi ${os}`} wartosc={inne ? INNE : String(mi)} opcje={OPCJE} onZmiana={(v) => { ustawInne(v === INNE); if (v !== INNE) onZmiana(Number(v), null); }} />
      </div>
      {inne ? <PoleLiczbowe etykieta={`μ wokół osi ${os}`} jednostka="" wartosc={mi} krok={0.1} min={0.05} max={10} miejsca={3} onKoniec={zakonczGest} onZmiana={(v) => onZmiana(v, 'slup:mi')} /> : null}
    </>
  );
}

const [SZER, WYS, LEWY, PRAWY, GORA, DOL] = [420, 220, 44, 12, 16, 30];

/** Prosta Tetmajera-Jasińskiego, hiperbola Eulera i dwa punkty: po jednym na płaszczyznę. Euler poniżej λ_gr jest przerywany, bo tam już nie obowiązuje. */
function Wykres({ d, w }: { d: PretSciskany; w: Wyboczenie }) {
  const koniec = 1.15 * Math.max(1.6 * w.lambdaGr, w.plaszczyzny[0].lambda, w.plaszczyzny[1].lambda);
  const najwyzej = 1.25 * d.Re;
  const x = (l: number) => LEWY + ((SZER - LEWY - PRAWY) * l) / koniec;
  const y = (s: number) => WYS - DOL - ((WYS - DOL - GORA) * s) / najwyzej;
  const linia = (od: number, dokad: number, f: (l: number) => number) => `M${Array.from({ length: 49 }, (_, i) => { const l = od + ((dokad - od) * i) / 48; return `${zKropka(x(l))} ${zKropka(y(f(l)))}`; }).join('L')}`;
  const euler = (l: number) => (Math.PI ** 2 * d.E * 1e3) / l ** 2;
  const odGory = Math.PI * Math.sqrt((d.E * 1e3) / najwyzej);
  const os = (tresc: ReactNode, px: number, py: number, kotwica: 'end' | 'middle' | 'start') => <text className={css.opisOsi} x={px} y={py} textAnchor={kotwica}>{tresc}</text>;
  const indeks = (litera: string, dol: string) => <>{litera}<tspan dy="3">{dol}</tspan></>;
  const [a, b] = w.plaszczyzny;
  // Dwie prawie równe smukłości podpisuje się raz, inaczej litery leżałyby na sobie.
  const razem = Math.abs(x(a.lambda) - x(b.lambda)) < 14;
  return (
    <svg className={css.krzywaWyboczenia} viewBox={`0 0 ${SZER} ${WYS}`} role="img" aria-label={`Naprężenie krytyczne zależnie od smukłości. Smukłość ${cyfry(a.lambda)} wokół osi ${a.os} i ${cyfry(b.lambda)} wokół osi ${b.os}, graniczna ${cyfry(w.lambdaGr)}.`}>
      <path className={css.osWykresu} d={`M${LEWY} ${GORA - 8}V${WYS - DOL}H${SZER - PRAWY}`} />
      <path className={css.pomocnicza} d={`M${x(w.lambdaGr)} ${WYS - DOL}V${y(d.RH)}H${LEWY}`} />
      <path className={css.nieObowiazuje} d={linia(odGory, w.lambdaGr, euler)} />
      <path className={css.krzywa} d={`${linia(0, w.lambdaGr, (l) => naprezenieKrytyczne(l, d))}${linia(w.lambdaGr, koniec, euler)}`} />
      {os(indeks('R', 'e'), LEWY - 6, y(d.Re) + 4, 'end')}{d.Re - d.RH > 0.12 * d.Re ? os(indeks('R', 'H'), LEWY - 6, y(d.RH) + 4, 'end') : null}{os(indeks('λ', 'gr'), x(w.lambdaGr), WYS - DOL + 16, 'middle')}{os('λ', SZER - PRAWY, WYS - DOL + 16, 'end')}{os(<>{indeks('σ', 'kr')}<tspan dy="-3">, MPa</tspan></>, LEWY + 8, GORA, 'start')}
      {w.plaszczyzny.map((q, i) => {
        const [px, py] = [x(q.lambda), y(naprezenieKrytyczne(q.lambda, d))];
        return (
          <g key={q.os}>
            <circle className={css.punktWyboczenia} data-decyduje={i === w.decyduje || undefined} cx={px} cy={py} r={5} />
            {razem && i !== w.decyduje ? null : <text className={css.literaPlaszczyzny} x={px + 8} y={py - 8}>{razem ? `${a.os}, ${b.os}` : q.os}</text>}
          </g>
        );
      })}
    </svg>
  );
}
