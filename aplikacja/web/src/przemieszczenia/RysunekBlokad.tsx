/**
 * Układ podstawowy metody przemieszczeń do ręki. W węźle stoi blokada z ramieniem: obraca się razem z ręką, a pręty wyginają się za nią.
 * Łuk przy węźle to moment, którym blokada go trzyma. Maleje, w miarę jak węzeł dochodzi do swojego położenia, i znika.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Uklad } from '@strzemie/uklady';
import { kierunekPodpory, przyczynaObciazenia, reakcjeBlokad, rownaniaPrzemieszczen, stanPrzy, type MetodaPrzemieszczen } from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { dana, zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { PodpisyPretow } from './Podpisy.tsx';
import { Powiekszenie } from './Powiekszenie.tsx';
import {
  dobierzPowiekszenie, lamana, Nazwy, Obciazenia, Odksztalcona, okragle, Podpis, Podpory, pretNaEkranie, przesuniecieWezla, Schemat, Wymiary, wysokoscPieter, type Punkt, type Rzut,
} from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

/** Ramię blokady i odległość uchwytu dodanej podpory od węzła, px. */
const RAMIE = 66;
const DO_UCHWYTU = 54;
/** Tyle ma na ekranie największe przemieszczenie i tyle najwyżej obraca się blokada, rad. */
const NAJDALEJ = 84;
const NAJWIECEJ_OBROTU = 0.55;
/** Blokada zatrzaskuje się tam, gdzie przestaje trzymać, gdy brakuje do tego tyle px. */
const ZAPADKA = 3;

const INDEKSY = '₁₂₃₄₅₆₇₈₉';
export const nazwaZ = (i: number): string => `z${INDEKSY[i] ?? i + 1}`;

/** Przy tylu blokadach napisy jeszcze się mieszczą. W większej ramie ma go tylko ta, która trzyma najwięcej, i ta w ręku. */
const Z_NAPISAMI = 6;

/** Obroty i przesuwy z rysunku, a gdy zadanie się zmieniło i liczba niewiadomych jest inna, zera. */
export const wReku = (m: MetodaPrzemieszczen, z: readonly number[]): readonly number[] => (z.length === m.niewiadome.length ? z : m.niewiadome.map(() => 0));

export function RysunekBlokad({ podstawa, metoda: m, z, najwyzej }: { podstawa: Podstawa; metoda: MetodaPrzemieszczen; z: readonly number[]; najwyzej: number }) {
  const { uklad, przyczyny } = podstawa;
  const mnoznik = usePrzemieszczenia((s) => s.powiekszenie);
  const belka = jestBelka(uklad);
  const boki = belka ? 90 : 150;
  const margines = { gora: (96) + wysokoscPieter(uklad), prawo: belka ? boki : 190, dol: belka ? 140 : 78, lewo: boki };
  const cel = useMemo(() => rownaniaPrzemieszczen(m, przyczyny).z, [m, przyczyny]);
  const [naStart, naKoncu] = useMemo(() => [stanPrzy(m, przyczyny, cel.map(() => 0)), stanPrzy(m, przyczyny, cel)], [m, przyczyny, cel]);
  const teraz = useMemo(() => stanPrzy(m, przyczyny, z), [m, przyczyny, z]);
  // Skala zależy od początku i od wyniku, więc podczas ciągnięcia stoi.
  const powiekszenie = (rzut: Rzut) => {
    const obrot = Math.max(...cel.map((v, i) => (wymagane(m.niewiadome[i], 'niewiadoma').co === 'obrot' ? Math.abs(v) : 0)), 1e-12);
    return Math.min(okragle(NAJWIECEJ_OBROTU / obrot), ...[naStart, naKoncu].map((r) => (r.stan.ruch.every((v) => v === 0) && r === naStart ? Infinity : dobierzPowiekszenie(r.wynik, r.stan, rzut, NAJDALEJ)))) * mnoznik;
  };
  const R = reakcjeBlokad(m, przyczyny, z);
  const skale = useMemo(() => { const R0 = reakcjeBlokad(m, przyczyny, cel.map(() => 0)); return (['obrot', 'przesuw'] as const).map((co) => Math.max(...R0.map((v, i) => (wymagane(m.niewiadome[i], 'niewiadoma').co === co ? Math.abs(v) : 0)), 1e-9)); }, [m, przyczyny, cel]);
  const czesci = R.map((v, i) => v / wymagane(skale[wymagane(m.niewiadome[i], 'niewiadoma').co === 'obrot' ? 0 : 1], 'skala'));
  const najwieksza = czesci.reduce((n, c, i) => (Math.abs(c) > Math.abs(wymagane(czesci[n], 'część')) + 1e-6 ? i : n), 0);
  return (
    <Plotno uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Układ podstawowy z blokadami" poczatkowa={900} nad={(rzut) => <Powiekszenie razy={powiekszenie(rzut)} />}>
      {(rzut, { szer }) => {
        const razy = powiekszenie(rzut);
        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien />
            <Podpory uklad={uklad} rzut={rzut} />
            <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />
            <Odksztalcona wynik={teraz.wynik} stan={teraz.stan} rzut={rzut} powiekszenie={razy} />
            <PodpisyPretow podstawa={podstawa} rzut={rzut} /><Nazwy uklad={uklad} rzut={rzut} />
            <Wymiary {...({})} uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 128 : 62, prawo: 158 }} zapis={dana} />
            {m.niewiadome.map((_, i) => (
              <Blokada key={i} {...{ i, m, z, rzut, szer }} R={wymagane(R[i], 'reakcja')} czesc={wymagane(czesci[i], 'część')} zNapisem={m.niewiadome.length <= Z_NAPISAMI || i === najwieksza} powiekszenie={razy} przesuniecie={przesuniecieWezla(teraz.stan, wymagane(m.podstawowy.model.numerWezla.get(wymagane(m.niewiadome[i], 'niewiadoma').wezel), 'numer węzła'), rzut, razy)} />
            ))}
          </>
        );
      }}
    </Plotno>
  );
}

/** Kierunek, w którym z węzła wychodzi najmniej prętów. Ramię blokady stoi wtedy w wolnym miejscu, najchętniej nad konstrukcją. */
function wolnyKierunek({ uklad, niewiadome }: Pick<MetodaPrzemieszczen, 'uklad' | 'niewiadome'>, wezel: string, rzut: Rzut): Punkt {
  const prety = uklad.prety.flatMap((p, nr) => {
    const { wzdluz } = pretNaEkranie(uklad, nr, rzut);
    return p.od === wezel ? [wzdluz] : p.do === wezel ? [[-wzdluz[0], -wzdluz[1]] as const] : [];
  });
  const w = wymagane(uklad.wezly.find((q) => q.id === wezel), 'węzeł');
  if (w.podpora) prety.push([0, 1]);
  // Dodana podpora w tym samym węźle ma swój uchwyt, więc ramię blokady omija także jego.
  for (const q of niewiadome) if (q.co === 'przesuw' && q.wezel === wezel) { const d = kierunekPodpory(uklad, uklad.wezly.indexOf(w), q.ruch); const s = stronaUchwytu(uklad, w, d); prety.push([d[0] * s, d[1] * s]); }
  const kierunki = [-90, -45, -135, 0, 180, 45, 135, 90].map((k): Punkt => [Math.cos((k * Math.PI) / 180), Math.sin((k * Math.PI) / 180)]);
  const blisko = (d: Punkt) => Math.max(-1, ...prety.map((p) => p[0] * d[0] + p[1] * d[1]));
  return kierunki.reduce((a, b) => (blisko(b) < blisko(a) - 0.05 ? b : a));
}

function Blokada({ i, m, z, R, czesc, zNapisem, rzut, szer, powiekszenie, przesuniecie }: {
  i: number; zNapisem: boolean; m: MetodaPrzemieszczen; z: readonly number[]; R: number; czesc: number; rzut: Rzut; szer: number; powiekszenie: number; przesuniecie: Punkt;
}) {
  const niewiadoma = wymagane(m.niewiadome[i], 'niewiadoma');
  const { uklad } = m;
  const [trzymany, ustawTrzymany] = useState(false);
  const start = useRef<{ x: number; y: number; z: number; kat: number } | null>(null);
  const nr = uklad.wezly.findIndex((w) => w.id === niewiadoma.wezel);
  const wezel = wymagane(uklad.wezly[nr], 'węzeł');
  const obrot = niewiadoma.co === 'obrot';
  const poczatek = rzut.px(wezel.x, wezel.y);
  const srodek: Punkt = [poczatek[0] + przesuniecie[0], poczatek[1] + przesuniecie[1]];
  const wolny = useMemo(() => wolnyKierunek(m, niewiadoma.wezel, rzut), [m, niewiadoma.wezel, rzut]);
  const v = wymagane(z[i], 'niewiadoma');
  /** Bez tej reakcji węzeł stanąłby tutaj, gdyby pozostałe blokady zostały na miejscu. */
  const puszcza = v - R / wymagane(m.r[i]?.[i], 'współczynnik r');

  // Obrót na ekranie jest tyle razy większy, ile całe przemieszczenie, więc ramię zostaje styczne do wygiętego pręta.
  const alfa = obrot ? Math.atan(v * powiekszenie) : 0;
  const kierunek: Punkt = obrot ? [0, 0] : kierunekPodpory(uklad, nr, niewiadoma.ruch);
  const pxNa = powiekszenie * (obrot ? RAMIE : rzut.skala);
  const bok = obrot ? 1 : stronaUchwytu(uklad, wezel, kierunek);
  const uchwyt: Punkt = obrot
    ? [srodek[0] + RAMIE * (wolny[0] * Math.cos(alfa) - wolny[1] * Math.sin(alfa)), srodek[1] + RAMIE * (wolny[0] * Math.sin(alfa) + wolny[1] * Math.cos(alfa))]
    : [srodek[0] + bok * kierunek[0] * DO_UCHWYTU, srodek[1] + bok * kierunek[1] * DO_UCHWYTU];

  const nadaj = (nowe: number) => flushSync(() => ustaw({ z: z.map((q, k) => (k === i ? nowe : q)) }));
  /** Zatrzaskuje się tylko pod ręką. Krok z klawiatury jest mniejszy od zapadki i nigdy by z niej nie wyszedł. */
  const zZapadka = (nowe: number) => nadaj(Math.abs((nowe - puszcza) * pxNa) < ZAPADKA ? puszcza : nowe);
  const kat = (e: PointerEvent<SVGGElement>) => { const r = ramkaRysunku(e); return Math.atan2(e.clientY - r.top - srodek[1], e.clientX - r.left - srodek[0]); };
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    start.current = { x: e.clientX, y: e.clientY, z: v, kat: kat(e) - alfa };
    ustawTrzymany(true);
  };
  const prowadz = (e: PointerEvent<SVGGElement>) => {
    const s = start.current;
    if (!s) return;
    if (!obrot) { zZapadka(s.z + ((e.clientX - s.x) * kierunek[0] + (e.clientY - s.y) * kierunek[1]) / pxNa); return; }
    const nowy = Math.atan2(Math.sin(kat(e) - s.kat), Math.cos(kat(e) - s.kat));
    zZapadka(Math.tan(Math.min(Math.max(nowy, -1.2), 1.2)) / powiekszenie);
  };
  const pusc = () => { start.current = null; ustawTrzymany(false); };
  // Ostatni ruch palca bywa dostarczony dopiero razem z puszczeniem.
  const odloz = (e: PointerEvent<SVGGElement>) => { prowadz(e); pusc(); };
  const klawisz = (e: KeyboardEvent) => {
    const krok = (e.shiftKey ? 10 : 1) / pxNa;
    const nowe = { ArrowRight: v + krok, ArrowDown: v + krok, ArrowLeft: v - krok, ArrowUp: v - krok, Home: 0, End: puszcza }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    nadaj(nowe);
  };

  const nic = Math.abs(czesc) < 1e-6;
  const podpisana = zNapisem || trzymany;
  const tekst = `${nazwaZ(i)} = ${zJednostka(1000 * v, obrot ? 'mrad' : 'mm')}`;
  const trzyma = nic ? 'nic nie trzyma' : `trzyma ${zJednostka(Math.abs(R), obrot ? 'kNm' : 'kN')}`;
  // Napis stoi po tej stronie uchwytu, po której się mieści.
  const miejsca = 18 + Math.max(szerokoscTekstu(trzyma, PISMO), szerokoscTekstu(tekst, PISMO));
  const wLewo = obrot ? wolny[0] < -0.1 : bok * kierunek[0] < -0.1;
  const zLewej = wLewo ? uchwyt[0] - miejsca > 0 : uchwyt[0] + miejsca > szer;
  // Poziomy uchwyt bez miejsca za sobą dostaje napis pod ramieniem, bo obok leży już konstrukcja.
  const pod = !obrot && Math.abs(kierunek[0]) > 0.5 && zLewej !== wLewo;
  const napis = pod ? { x: Math.min(uchwyt[0] + 8, szer - 2), kotwica: 'end' as const, dy: 36 } : { x: uchwyt[0] + (zLewej ? -14 : 14), kotwica: zLewej ? 'end' as const : 'start' as const, dy: 0 };
  return (
    <g>
      {nic ? <circle className={css.zamknieta} cx={srodek[0]} cy={srodek[1]} r={obrot ? 7 : 10} pointerEvents="none" /> : obrot ? <LukMomentu srodek={srodek} kierunek={wezel.podpora ? wolny : [-wolny[0], -wolny[1]]} czesc={czesc} /> : <SilaPodpory srodek={srodek} kierunek={kierunek} bok={bok} czesc={czesc} />}
      <g
        role="slider" tabIndex={0} aria-label={obrot ? `Blokada obrotu w ${niewiadoma.wezel}` : `Dodana podpora w ${niewiadoma.wezel}`} aria-valuemin={-1e6} aria-valuemax={1e6} aria-valuenow={Math.round(v * 1e6) / 1e3}
        aria-valuetext={`${tekst}, ${trzyma}`} className={css.silaX} data-trzymany={trzymany || undefined} onPointerDown={chwyc} onPointerMove={prowadz} onPointerUp={odloz} onPointerCancel={pusc} onKeyDown={klawisz}
      >
        {obrot ? <Klin srodek={srodek} uchwyt={uchwyt} /> : <DodanaPodpora srodek={srodek} uchwyt={uchwyt} kierunek={kierunek} bok={bok} />}
        <circle className={css.poleChwytu} cx={uchwyt[0]} cy={uchwyt[1]} r={22} />
        <circle className={css.uchwyt} cx={uchwyt[0]} cy={uchwyt[1]} r={8} />
      </g>
      {podpisana ? <><g className={css.nazwaX}><Podpis x={napis.x} kotwica={napis.kotwica} y={uchwyt[1] - 2 + napis.dy} tekst={tekst} mocny /></g><Podpis x={napis.x} kotwica={napis.kotwica} y={uchwyt[1] + 13 + napis.dy} tekst={trzyma} /></> : null}
    </g>
  );
}

/** Blokady i dodane podpory do obejrzenia, na małych rysunkach. */
export function BlokadyNaRysunku({ m, rzut }: { m: MetodaPrzemieszczen; rzut: Rzut }) {
  return (
    <g pointerEvents="none" className={css.blokadyRysunku}>
      {m.niewiadome.map((q, i) => {
        const nr = m.uklad.wezly.findIndex((w) => w.id === q.wezel);
        const w = wymagane(m.uklad.wezly[nr], 'węzeł');
        const srodek = rzut.px(w.x, w.y);
        if (q.co === 'obrot') { const d = wolnyKierunek(m, q.wezel, rzut); return <Klin key={i} srodek={srodek} uchwyt={[srodek[0] + d[0] * 20, srodek[1] + d[1] * 20]} />; }
        const kierunek = kierunekPodpory(m.uklad, nr, q.ruch);
        const bok = stronaUchwytu(m.uklad, w, kierunek);
        return <DodanaPodpora key={i} srodek={srodek} uchwyt={[srodek[0] + kierunek[0] * bok * 14, srodek[1] + kierunek[1] * bok * 14]} kierunek={kierunek} bok={bok} />;
      })}
    </g>
  );
}

/** Uchwyt przesuwu stoi na zewnątrz konstrukcji, a przy pionowym pod nią, bo nad nią są obciążenia. */
function stronaUchwytu(uklad: Uklad, wezel: Uklad['wezly'][number], [dx, dy]: Punkt): 1 | -1 {
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? 1 : -1;
  const srodek = uklad.wezly.reduce((s, w) => s + w.x / uklad.wezly.length, 0);
  return (wezel.x - srodek) * dx >= -1e-9 ? 1 : -1;
}

/** Blokada z zeszytu: klin, który wchodzi wierzchołkiem w węzeł, na ramieniu do chwycenia. */
function Klin({ srodek: [x, y], uchwyt }: { srodek: Punkt; uchwyt: Punkt }) {
  const d = Math.hypot(uchwyt[0] - x, uchwyt[1] - y);
  const [ux, uy] = [(uchwyt[0] - x) / d, (uchwyt[1] - y) / d];
  const [DL, SZ] = [20, 7];
  return (
    <>
      <path className={css.grotX} d={`${lamana([[x, y], [x + ux * DL - uy * SZ, y + uy * DL + ux * SZ], [x + ux * DL + uy * SZ, y + uy * DL - ux * SZ]])}Z`} />
      <path className={css.trzonX} d={lamana([[x + ux * DL, y + uy * DL], uchwyt])} />
    </>
  );
}

/** Podpora dodana do łańcucha: wałek oparty o ścianę, która idzie za ręką. */
function DodanaPodpora({ srodek: [x, y], uchwyt, kierunek: [dx, dy], bok }: { srodek: Punkt; uchwyt: Punkt; kierunek: Punkt; bok: 1 | -1 }) {
  const [ux, uy] = [dx * bok, dy * bok];
  const sciana = (od: number, pol: number) => lamana([[x + ux * od - uy * pol, y + uy * od + ux * pol], [x + ux * od + uy * pol, y + uy * od - ux * pol]]);
  return <path className={css.trzonX} d={`${sciana(9, 9)}${sciana(14, 9)}${lamana([[x + ux * 14, y + uy * 14], uchwyt])}`} />;
}

/** Moment w blokadzie. Długość łuku i grubość kreski maleją razem z nim, a przy zerze nie ma nic. @param kierunek środek łuku: tam, gdzie nie stoi ramię, a nad podporą razem z nim */
function LukMomentu({ srodek: [x, y], kierunek, czesc }: { srodek: Punkt; kierunek: Punkt; czesc: number }) {
  const ile = Math.min(Math.abs(czesc), 1.4);
  const srodekLuku = (Math.atan2(kierunek[1], kierunek[0]) * 180) / Math.PI;
  const pol = 16 + 64 * Math.min(ile, 1);
  const l = luk(x, y, 30, 30, srodekLuku - Math.sign(czesc) * pol, srodekLuku + Math.sign(czesc) * pol, 5 + 6 * ile);
  return <g pointerEvents="none" className={css.trzyma}><path d={l.linia} strokeWidth={1.25 + 1.75 * ile} /><path d={l.grot} /></g>;
}

/** Siła, którą dodana podpora działa na węzeł. */
function SilaPodpory({ srodek: [x, y], kierunek: [dx, dy], bok, czesc }: { srodek: Punkt; kierunek: Punkt; bok: 1 | -1; czesc: number }) {
  const ile = Math.min(Math.abs(czesc), 1.4);
  const s = Math.sign(czesc);
  const dl = 8 + 30 * ile;
  // Strzałka leży obok ramienia, żeby było widać oba.
  const [px, py] = [x + dx * bok * 24 - Math.abs(dy) * 13, y + dy * bok * 24 + Math.abs(dx) * 13];
  const [a, b]: [Punkt, Punkt] = s === bok ? [[px, py], [px + dx * s * dl, py + dy * s * dl]] : [[px - dx * s * dl, py - dy * s * dl], [px, py]];
  return <g pointerEvents="none" className={css.trzyma}><path d={lamana([a, b])} strokeWidth={1.25 + 1.75 * ile} /><path d={grot(b[0] + dx * s * 6, b[1] + dy * s * 6, dx * s, dy * s, 6 + 5 * ile)} /></g>;
}
