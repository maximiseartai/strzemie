/** Przewidziane w poziomie, zmierzone w pionie. Skala jest logarytmiczna, bo największa belka niosła kilkaset razy więcej od najmniejszej. Na przekątnej program trafił. */
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Popover } from '@base-ui/react/popover';
import { scaleLog } from 'd3-scale';
import { FolderOpen } from 'lucide-react';
import { zapis } from '../format.ts';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import { gestWBok } from '../ui/gest.ts';
import { Odnosnik } from './Czesci.tsx';
import { otworzBelke } from './otworz.ts';
import { projektBelki } from './projekt.ts';
import type { BelkaZbadana, DaneSprawdzenia } from './typy.ts';
import { jednostka, para, podpis, roznicaBadania } from './zapis.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { najechanie } from '../gest/najechanie.ts';
import { useCiagniecie } from '../gest/useCiagniecie.ts';
import css from './sprawdzenie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Dane = DaneSprawdzenia['laboratoria'];

const PODZIALKI = [0.3, 1, 3, 10, 30, 100, 300, 1000, 3000];
/** Nad wykresem i pod podziałką jest miejsce na nazwy osi. */
const BRZEG = { lewy: 40, prawy: 8, gora: 28, dol: 44 } as const;
/** Tak daleko od punktu wskaźnik jeszcze go łapie, px. */
const ZASIEG = 24;

interface Punkt { b: BelkaZbadana; x: number; y: number; wybor: boolean }
interface Wskazany { punkt: Punkt; przypiety: boolean }

interface Props {
  dane: Dane;
  belki: readonly BelkaZbadana[];
  osie: { pekla: string; przewidziana: string };
  blad: number;
}

export function Wykres({ dane, belki, osie, blad }: Props) {
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  useEffect(() => gestWBok(ref.current), [ref]);
  const [wskazany, wskaz] = useState<Wskazany | null>(null);
  const kotwica = useRef<HTMLSpanElement>(null);
  const karta = useRef<HTMLDivElement>(null);
  const [zKlawiatury, ustawZKlawiatury] = useState(false);

  const { x, y, punkty } = useMemo(() => {
    const wartosci = belki.flatMap((b) => [b.model, b.zmierzone]);
    const zakres = [Math.min(...wartosci) / 1.25, Math.max(...wartosci) * 1.25] as const;
    const osX = scaleLog(zakres, [BRZEG.lewy, Math.max(szer - BRZEG.prawy, BRZEG.lewy + 1)]);
    const osY = scaleLog(zakres, [Math.max(wys - BRZEG.dol, BRZEG.gora + 1), BRZEG.gora]);
    const wybor = new Set(dane.grupy.flatMap((g) => (g.wyborModelu ? [g.id] : [])));
    // Niezależnych belek jest mniej, więc rysujemy je na wierzchu.
    const lista = belki.map((b): Punkt => ({ b, x: osX(b.model), y: osY(b.zmierzone), wybor: wybor.has(b.grupa) })).sort((a, b) => Number(b.wybor) - Number(a.wybor));
    return { x: osX, y: osY, punkty: lista };
  }, [dane.grupy, belki, szer, wys]);
  const kolejno = useMemo(() => [...punkty].sort((a, b) => a.x - b.x || a.y - b.y), [punkty]);

  const najblizszy = (e: { readonly clientX: number; readonly clientY: number; readonly currentTarget: HTMLElement }): Punkt | null => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - left, e.clientY - top];
    let wynik: Punkt | null = null;
    let odleglosc = ZASIEG;
    for (const p of punkty) {
      const d = Math.hypot(p.x - px, p.y - py);
      if (d <= odleglosc) [wynik, odleglosc] = [p, d];
    }
    return wynik;
  };

  const podswietl = (e: PointerEvent<HTMLElement>) => {
    if (wskazany?.przypiety) return;
    ustawZKlawiatury(false);
    const punkt = najblizszy(e);

    if (punkt !== (wskazany?.punkt ?? null)) wskaz(punkt && { punkt, przypiety: false });
  };

  const { onPointerDown } = useCiagniecie<HTMLDivElement>({
    zacznij: () => () => undefined,
    rusz: () => undefined,
    pusc: (e) => { const punkt = najblizszy(e); wskaz(punkt && { punkt, przypiety: true }); },
  });

  const klawisz = (e: KeyboardEvent) => {
    const krok = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (krok) {
      e.preventDefault();
      const i = wskazany ? kolejno.indexOf(wskazany.punkt) + krok : krok > 0 ? 0 : kolejno.length - 1;
      const punkt = kolejno[Math.min(Math.max(i, 0), kolejno.length - 1)];
      if (punkt) wskaz({ punkt, przypiety: false });
      ustawZKlawiatury(true);
    } else if (e.key === 'Enter' && wskazany && e.target === e.currentTarget) {
      wskaz({ ...wskazany, przypiety: true });
      // Odnośnik pojawia się dopiero w przypiętej karcie, więc fokus idzie do niego po narysowaniu.
      requestAnimationFrame(() => karta.current?.querySelector<HTMLElement>('a, button')?.focus());
    }
  };
  const zamknij = () => {
    wskaz(null);
    if (zKlawiatury) ref.current?.focus();
  };

  const [nowe, uzyte] = [punkty.some((p) => !p.wybor), punkty.some((p) => p.wybor)];
  return (
    <>
    <ul className={css.legenda}>
      {nowe ? <li><span className={css.znak} />Belki nowe dla programu</li> : null}
      {uzyte ? <li><span className={css.znak} data-wybor="" />Belki użyte przy doborze wzoru</li> : null}
      <li><span className={css.znakLinii} />Program trafił</li>
      <li><span className={css.znakPasma} />Różnica do {zapis(blad * 100, 0)}%</li>
    </ul>
    <div
      ref={podlacz} className={css.wykres} role="group" tabIndex={0}
      aria-label={`${belki.length} belek. W pionie: ${osie.pekla}. W poziomie: ${osie.przewidziana}. Strzałki przechodzą po belkach, Enter otwiera szczegóły.`}
      {...najechanie(podswietl, () => { if (!wskazany?.przypiety) wskaz(null); })}
      onPointerDown={onPointerDown}
      onKeyDown={klawisz}
    >
      {szer > 0 ? (
        <svg width={szer} height={wys} aria-hidden data-wskazany={wskazany ? '' : undefined}>
          <Tlo x={x} y={y} szer={szer} wys={wys} blad={blad} osie={osie} />
          <Punkty punkty={punkty} />
          {wskazany ? <circle className={css.wskazany} cx={wskazany.punkt.x} cy={wskazany.punkt.y} r={6} /> : null}
        </svg>
      ) : null}
      <span className="tylko-czytnik" aria-live="polite">{zKlawiatury && wskazany ? opis(wskazany.punkt.b, dane.zbiory) : ''}</span>
      <span ref={kotwica} className={css.kotwica} style={wskazany ? { left: wskazany.punkt.x, top: wskazany.punkt.y } : undefined} />
      <Popover.Root open={wskazany !== null} onOpenChange={(o, { reason }) => { if (!o && (reason === 'escape-key' || wskazany?.przypiety)) zamknij(); }}>
        <Popover.Portal>
          <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.karta}`} anchor={kotwica} side="top" sideOffset={12} collisionPadding={8} data-przypieta={wskazany?.przypiety || undefined}>
            <Popover.Popup ref={karta} className={NAKLADKA.dymek} initialFocus={false} finalFocus={false}>
              {wskazany ? <Karta b={wskazany.punkt.b} zbiory={dane.zbiory} przypieta={wskazany.przypiety} /> : null}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
    </>
  );
}

type Skala = ReturnType<typeof scaleLog<number, number>>;

function Tlo({ x, y, szer, wys, blad, osie }: { x: Skala; y: Skala; szer: number; wys: number; blad: number; osie: Props['osie'] }) {
  const [min = 1, max = 1] = x.domain();
  const dol = wys - BRZEG.dol;
  const prawa = szer - BRZEG.prawy;
  // Różnica liczy się od wartości zmierzonej, więc pasmo nie jest symetryczne: zmierzone = obliczone / (1 ± błąd).
  const brzeg = (b: number) => [`${x(min)},${y(min / (1 + b))}`, `${x(max)},${y(max / (1 + b))}`];
  const pasmo = [...brzeg(blad), ...brzeg(-blad).reverse()].join(' ');
  return (
    <g>
      <clipPath id="pole-wykresu"><rect x={BRZEG.lewy} y={BRZEG.gora} width={prawa - BRZEG.lewy} height={dol - BRZEG.gora} /></clipPath>
      {PODZIALKI.filter((v) => v >= min && v <= max).map((v) => (
        <g key={v}>
          <path className={css.siatka} d={`M${x(v)} ${BRZEG.gora}V${dol}M${BRZEG.lewy} ${y(v)}H${prawa}`} />
          <text x={x(v)} y={dol + 16} textAnchor="middle">{zapis(v, v < 1 ? 1 : 0)}</text>
          <text x={BRZEG.lewy - 8} y={y(v)} dy="0.35em" textAnchor="end">{zapis(v, v < 1 ? 1 : 0)}</text>
        </g>
      ))}
      <g clipPath="url(#pole-wykresu)">
        <polygon className={css.pasmo} points={pasmo} />
        <path className={css.zgodnosc} d={`M${x(min)} ${y(min)}L${x(max)} ${y(max)}`} />
      </g>
      <text className={css.nazwaOsi} x={0} y={14}>{osie.pekla}</text>
      <text className={css.nazwaOsi} x={prawa} y={wys - 6} textAnchor="end">{osie.przewidziana}</text>
      <text className={css.strona} x={BRZEG.lewy + 12} y={BRZEG.gora + 22}>wytrzymała więcej</text>
      <text className={css.strona} x={prawa - 12} y={dol - 14} textAnchor="end">pękła wcześniej</text>
    </g>
  );
}

/** Ponad tysiąc kółek. Rysują się raz, wskazanie tylko dokłada jedno na wierzchu. */
const Punkty = memo(function Punkty({ punkty }: { punkty: readonly Punkt[] }) {
  return <g>{punkty.map((p) => <circle key={p.b.id} className={css.punkt} data-wybor={p.wybor || undefined} cx={p.x} cy={p.y} r={p.wybor ? 2.5 : 3.5} />)}</g>;
});

function opis(b: BelkaZbadana, zbiory: Dane['zbiory']): string {
  const [zmierzone, model] = para(b.zmierzone, b.model);
  return `${podpis(b, zbiory)}: pękła przy ${zmierzone}, program przewidział ${model} ${jednostka(b)}`;
}

function Karta({ b, zbiory, przypieta }: { b: BelkaZbadana; zbiory: Dane['zbiory']; przypieta: boolean }) {
  const nazwa = podpis(b, zbiory);
  const [zmierzone, model] = para(b.zmierzone, b.model);
  const [, norma] = para(b.zmierzone, b.norma);
  const { belka } = b;
  const wiersz = (co: string, ile: string, r: number | null) => <><dt>{co}</dt><dd>{ile} {jednostka(b)}</dd><dd>{r === null ? '' : roznicaBadania(r)}</dd></>;
  return (
    <div className={css.trescKarty}>
      <strong>{nazwa}</strong>
      <dl>
        {wiersz('Pękła przy', zmierzone, null)}
        {wiersz('Program przewidział', model, b.model / b.zmierzone - 1)}
        {przypieta ? wiersz('Wzór normy', norma, b.norma / b.zmierzone - 1) : null}
      </dl>
      {przypieta ? <Odnosnik url={wymagane(zbiory[b.zbior], 'zbiór').url}>Skąd te dane</Odnosnik> : null}
      {przypieta && belka ? <Przycisk znak={FolderOpen} wariant="glowny" onClick={() => void otworzBelke(wymagane(projektBelki(belka, nazwa), 'projekt belki'))}>Otwórz belkę</Przycisk> : null}
    </div>
  );
}
