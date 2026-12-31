/**
 * Masa, którą się szarpie. Konstrukcja idzie za ręką jak pod siłą przyłożoną w tym miejscu, a po puszczeniu drga: wyższe postacie gasną
 * najszybciej i zostaje pierwsza. Pod spodem krzywa wzmocnienia z częstością siły do przesuwania.
 */
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react';
import { osOdksztalcona, type Policzony } from '@strzemie/uklady';
import { naRadianyNaSekunde, ocenRezonans, odpowiedz, samaSila, silyDynamiczne, silyPostaci, stanyJednostkowe, udzialy, type Drgania, type JednostkaCzestosci, type Masa, type Punkt as PunktZadania, type Wymuszenie } from '@strzemie/metody';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { grot } from '../schemat/ksztalty.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { KROK_CZESTOSCI, wZaokragleniu, zapisCzestosci } from './czestosc.ts';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { chwycPalcem, jestBelka, Plotno } from './Plotno.tsx';
import { lamana, najblizszyPunkt, Nazwy, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary, type Punkt, type Rzut } from './rysunek/index.ts';
import { miejscePunktu } from './RysunekPunktu.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

/** Tyle ma na ekranie największa amplituda postaci, przesunięcie od samej siły bez drgań i najdalsze wychylenie w ogóle, px. */
const [POSTAC, BEZ_DRGAN, NAJDALEJ] = [38, 7, 84];
/** Tyle drgań na sekundę widać. Prawdziwe są szybsze i rozmazałyby się na ekranie. */
const NA_SEKUNDE = 0.8;
const TLUMIENIE = 0.05;
const MAGNES = 11;

/** Ile razy wolniej niż naprawdę drga konstrukcja na ekranie. */
export const zwolnienie = (omega: number): number => omega / (2 * Math.PI * NA_SEKUNDE);

/** Kształt konstrukcji od siły 1 w każdej współrzędnej, punkt po punkcie. Każda klatka jest ich sumą, więc nic się w niej nie liczy od nowa. */
interface Ksztalty { linie: Float32Array[][]; masy: { x: number[]; y: number[] }[]; sila: { x: number[]; y: number[] } | null }
const ILE = 24;
function ksztalty(d: Drgania): Ksztalty {
  const { podstawowy } = d;
  const stany = stanyJednostkowe(d).map((id) => podstawowy.stany[podstawowy.model.uklad.przypadki.findIndex((p) => p.id === id)]!);
  const wezel = (nr: number) => ({ x: stany.map((s) => s.ruch[6 * nr]!), y: stany.map((s) => -s.ruch[6 * nr + 1]!) });
  return {
    linie: podstawowy.model.prety.map((_, nr) => stany.map((s) => osOdksztalcona(podstawowy, s, nr, ILE))),
    masy: d.masy.map((m) => wezel(m.nr)), sila: d.wezelSily === null ? null : wezel(d.wezelSily),
  };
}
const suma = (a: readonly number[], F: readonly number[]): number => a.reduce((s, v, i) => s + v * (F[i] ?? 0), 0);

export interface Szarpniecie { szarpnij: () => void }

export function RysunekDrgan({ podstawa, d, masy, punktSily, wymuszenie: w, postac, najwyzej, ref }: { podstawa: Podstawa; d: Drgania; masy: readonly Masa[]; punktSily: PunktZadania | null; wymuszenie: Wymuszenie; postac: number | null; najwyzej: number; ref: Ref<Szarpniecie> }) {
  const { uklad } = podstawa;
  const belka = jestBelka(uklad);
  const boki = belka ? 60 : 110;
  return (
    <Plotno uklad={uklad} margines={{ gora: 90, prawo: boki, dol: belka ? 128 : 78, lewo: boki }} najwyzej={najwyzej} opis="Konstrukcja z masami" poczatkowa={900} svg={{ className: css.glowny }}>
      {(rzut) => (
        <>
          <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} />
          <Nazwy uklad={uklad} rzut={rzut} /><Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 116 : 62, prawo: 70 }} zapis={dana} />
          <Ruch key={d.stopnie.length} {...{ podstawa, d, masy, punktSily, w, postac, rzut, ref }} />
          <Przeguby uklad={uklad} rzut={rzut} />
        </>
      )}
    </Plotno>
  );
}

function Ruch({ podstawa: { uklad, wynik }, d, masy, punktSily, w, postac, rzut, ref }: { podstawa: Podstawa; d: Drgania; masy: readonly Masa[]; punktSily: PunktZadania | null; w: Wymuszenie; postac: number | null; rzut: Rzut; ref: Ref<Szarpniecie> }) {
  const gra = useKolysanie((s) => s.gra);
  const k = useMemo(() => ksztalty(d), [d]);
  const linia = useRef<SVGPathElement>(null);
  const druga = useRef<SVGPathElement>(null);
  const grupy = useRef<(SVGGElement | null)[]>([]);
  const grupaSily = useRef<SVGGElement>(null);
  /** Siły, którym odpowiada to, co widać. Kto łapie masę w ruchu, zaczyna od nich. */
  const widoczne = useRef<number[]>(d.stopnie.map(() => 0));
  const faza = useRef(0);
  const reka = useRef<{ masa: number; x: number; y: number; od: Punkt } | null>(null);
  const [trzymana, ustawTrzymana] = useState<number | null>(null);
  const [puszczone, pusc] = useState<{ F: number[]; kiedy: number } | null>(null);

  // Skala: postać ma stałą wysokość, a drgania wymuszone rosną wobec przesunięcia od tej samej siły bez drgań.
  const pxNaMetr = useMemo(() => {
    const najdalej = (F: readonly number[]) => Math.max(...k.masy.map((m) => Math.hypot(suma(m.x, F), suma(m.y, F))), 1e-12);
    const sila = samaSila(d, w);
    return { postaci: d.postacie.map((p) => POSTAC / najdalej(silyPostaci(d, p))), sily: BEZ_DRGAN / najdalej(sila), reki: POSTAC / najdalej(silyPostaci(d, d.postacie[0]!)) * Math.max(...silyPostaci(d, d.postacie[0]!).map(Math.abs), 1e-9) };
  }, [d, k, w]);
  const o = useMemo(() => odpowiedz(d, w), [d, w]);

  const narysuj = (F: readonly number[], px: number, gdzie = linia.current) => {
    const naj = Math.max(...k.masy.map((m) => px * Math.hypot(suma(m.x, F), suma(m.y, F))), 1e-9);
    // Przy samej częstości własnej amplituda nie ma końca, a na ekranie dochodzi do granicy coraz wolniej.
    const c = px * (naj > NAJDALEJ / 2 ? (NAJDALEJ * (1 - Math.exp(-naj / NAJDALEJ))) / naj : 1);
    gdzie?.setAttribute('d', k.linie.map((stany, nr) => {
      const p = pretNaEkranie(d.uklad, nr, rzut);
      return lamana(Array.from({ length: ILE + 1 }, (_, i) => { const [x, y] = punktPreta(p, (p.L * i) / ILE); let [u, v] = [0, 0]; stany.forEach((s, a) => { u += (F[a] ?? 0) * s[3 * i]!; v += (F[a] ?? 0) * s[3 * i + 1]!; }); return [x + (c * u) / 1000, y - (c * v) / 1000]; }));
    }).join(''));
    if (gdzie !== linia.current) return;
    const przesun = (grupa: SVGGElement | null | undefined, q: { x: number[]; y: number[] }) => grupa?.setAttribute('transform', `translate(${(c * suma(q.x, F)).toFixed(1)} ${(c * suma(q.y, F)).toFixed(1)})`);
    k.masy.forEach((m, i) => przesun(grupy.current[i], m));

    if (k.sila) przesun(grupaSily.current, k.sila);
  };

  useEffect(() => {
    if (trzymana !== null) return;
    druga.current?.setAttribute('d', '');
    const pokaz = (F: readonly number[], px: number) => { widoczne.current = F.map((v) => (v * px) / pxNaMetr.sily); narysuj(F, px); };
    let id = 0;
    if (puszczone && !mniejRuchu() && gra) {
      const poczatek = puszczone.F;
      const u0 = d.delta.map((q) => q.reduce((s, v, i) => s + v.razem * poczatek[i]!, 0));
      const q = udzialy(d, u0);
      const wolniej = zwolnienie(d.postacie[0]!.omega);
      const klatka = (t: number) => {
        const s = Math.max(t - puszczone.kiedy, 0) / 1000 / wolniej;
        const F = d.stopnie.map(() => 0);
        d.postacie.forEach((p, n) => { const c = q[n]! * Math.exp(-TLUMIENIE * p.omega * s) * Math.cos(p.omega * s); silyPostaci(d, p).forEach((v, i) => { F[i]! += c * v; }); });
        pokaz(F, pxNaMetr.sily);
        if (Math.exp(-TLUMIENIE * d.postacie[0]!.omega * s) > 0.02) id = requestAnimationFrame(klatka);
        else pusc(null);
      };
      id = requestAnimationFrame(klatka);
      return () => cancelAnimationFrame(id);
    }
    const p = postac === null ? null : d.postacie[postac]!;
    const F = p ? silyPostaci(d, p) : o ? silyDynamiczne(d, w, o) : silyPostaci(d, d.postacie.reduce((a, b) => (Math.abs(b.omega - w.p) < Math.abs(a.omega - w.p) ? b : a))).map((v) => v * 1e6);
    const px = p ? pxNaMetr.postaci[postac!]! : pxNaMetr.sily;
    if (!gra) {
      // Bez ruchu widać oba skrajne położenia naraz.
      pokaz(F, px);
      narysuj(F.map((v) => -v), px, druga.current);
      return;
    }
    const tempo = p ? 1 : Math.min(Math.max(w.p / d.postacie[0]!.omega, 0.25), 3);
    let poprzednia = performance.now();
    const klatka = (t: number) => {
      // Faza biegnie dalej, gdy zmienia się częstość albo masa, więc ruch nie zaczyna się od nowa przy każdym pikselu suwaka.
      faza.current += (2 * Math.PI * NA_SEKUNDE * tempo * Math.max(t - poprzednia, 0)) / 1000;
      poprzednia = t;
      pokaz(F.map((v) => v * Math.cos(faza.current)), px);
      id = requestAnimationFrame(klatka);
    };
    id = requestAnimationFrame(klatka);
    return () => cancelAnimationFrame(id);
  });

  /** Siły, od których ta masa przesuwa się tak jak ręka. Rusza się tylko tam, gdzie konstrukcja jej pozwala. */
  const zaReka = (masa: number, dx: number, dy: number): number[] => {
    const F = d.stopnie.map(() => 0);
    d.stopnie.forEach((s, i) => { if (s.masa === masa) F[i] = ((s.kierunek === 'x' ? dx : dy) / pxNaMetr.sily) / d.delta[i]![i]!.razem; });
    return F;
  };
  const chwyc = (e: PointerEvent<SVGGElement>, masa: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = [k.masy[masa]!.x, k.masy[masa]!.y].map((t) => pxNaMetr.sily * suma(t, widoczne.current)) as [number, number];
    reka.current = { masa, x: e.clientX, y: e.clientY, od: [x, y] };
    pusc(null);
    ustawTrzymana(masa);
  };
  const prowadz = (e: PointerEvent) => {
    const r = reka.current;
    if (!r) return;
    const F = zaReka(r.masa, r.od[0] + e.clientX - r.x, r.od[1] + e.clientY - r.y);
    widoczne.current = F;
    narysuj(F, pxNaMetr.sily);
  };
  const puscReke = () => { if (!reka.current) return; reka.current = null; pusc({ F: widoczne.current, kiedy: performance.now() }); ustawTrzymana(null); };
  useImperativeHandle(ref, () => ({ szarpnij: () => { const s = d.stopnie[0]!; const F = zaReka(s.masa, s.kierunek === 'x' ? POSTAC : 0, s.kierunek === 'y' ? POSTAC : 0); widoczne.current = F; pusc({ F, kiedy: performance.now() }); } }));

  return (
    <>
      <path ref={druga} pointerEvents="none" className={css.drugieWychylenie} />
      <path ref={linia} pointerEvents="none" className={css.mechanizm} data-drgania="" />
      {masy.map((m, i) => {
        if (!wynik.ok) return null;
        const { nr, x } = miejscePunktu(wynik, m.punkt);
        const p = pretNaEkranie(uklad, nr, rzut);
        const [cx, cy] = punktPreta(p, x);
        const r = Math.min(Math.max(7 + 0.9 * Math.cbrt(m.m), 10), 20);
        const wezel = d.masy.findIndex((q) => { const v = d.uklad.wezly[q.nr]!; const [a, b] = rzut.px(v.x, v.y); return Math.hypot(a - cx, b - cy) < 0.5; });
        const sila = postac === null && w.masa === wezel;
        const chwytany = d.stopnie.some((s) => s.masa === wezel);
        return (
          <g key={i}>
            <Przesuwka nazwa={`Miejsce masy ${i + 1}`} punkt={m.punkt} przestaw={(punkt) => ustaw({ masy: masy.map((q, nrMasy) => (nrMasy === i ? { ...q, punkt } : { ...q })) })} wynik={wynik} rzut={rzut} srodek={[cx, cy]} pret={p} />
            <g ref={(el) => { if (wezel >= 0) grupy.current[wezel] = el; }}>
              {sila ? <StrzalkaSily kierunek={w.kierunek} cx={cx} cy={cy} odstep={r} /> : null}
              <g className={chwytany ? css.silaX : undefined} data-masa={i + 1} data-trzymany={trzymana === wezel || undefined} {...(chwytany ? { onPointerDown: (e: PointerEvent<SVGGElement>) => chwyc(e, wezel), onPointerMove: prowadz, onPointerUp: puscReke, onPointerCancel: puscReke } : {})} data-chwyt="">
                <circle className={css.poleChwytu} cx={cx} cy={cy} r={Math.max(r + 4, 22)} /><circle className={css.masa} cx={cx} cy={cy} r={r} /><text className={css.numerMasy} x={cx} y={cy + 4.5} textAnchor="middle">{i + 1}</text>
              </g>
            </g>
          </g>
        );
      })}
      {punktSily && wynik.ok ? <SilaObokMasy ref={grupaSily} punkt={punktSily} widoczna={postac === null} {...{ uklad, wynik, rzut, kierunek: w.kierunek }} /> : null}
    </>
  );
}

function StrzalkaSily({ kierunek, cx, cy, odstep }: { kierunek: 'x' | 'y'; cx: number; cy: number; odstep: number }) {
  const [ux, uy] = kierunek === 'x' ? [1, 0] : [0, 1];

  return (
    <g pointerEvents="none" className={css.silaWymuszajaca}>
      <path d={lamana([[cx - ux * (odstep + 44), cy - uy * (odstep + 44)], [cx - ux * (odstep + 12), cy - uy * (odstep + 12)]])} />
      <path d={grot(cx - ux * (odstep + 3), cy - uy * (odstep + 3), ux, uy, 11)} />
    </g>
  );
}

function SilaObokMasy({ punkt, kierunek, widoczna, uklad, wynik, rzut, ref }: { punkt: PunktZadania; kierunek: 'x' | 'y'; widoczna: boolean; uklad: Policzony['model']['uklad']; wynik: Policzony; rzut: Rzut; ref: Ref<SVGGElement> }) {
  const { nr, x } = miejscePunktu(wynik, punkt);
  const pret = pretNaEkranie(uklad, nr, rzut);
  const [cx, cy] = punktPreta(pret, x);

  return (
    <g>
      <Przesuwka nazwa="Miejsce siły" punkt={punkt} przestaw={(nowy) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, punkt: nowy } }))} wynik={wynik} rzut={rzut} srodek={[cx, cy]} pret={pret} />
      <g ref={ref}>{widoczna ? <StrzalkaSily kierunek={kierunek} cx={cx} cy={cy} odstep={2} /> : null}</g>
    </g>
  );
}

/** Suwak pod masą. Przesuwa ją po prętach, a przy węźle zatrzymuje się w nim. */
function Przesuwka({ nazwa, punkt, przestaw, wynik, rzut, srodek: [x, y], pret }: { nazwa: string; punkt: PunktZadania; przestaw: (punkt: PunktZadania) => void; wynik: Policzony; rzut: Rzut; srodek: Punkt; pret: ReturnType<typeof pretNaEkranie> }) {
  const [trzymany, ustawTrzymany] = useState(false);
  const { uklad } = wynik.model;
  const { droga } = miejscePunktu(wynik, punkt);
  const calosc = wynik.model.prety.reduce((s, p) => s + p.L, 0);
  const naDrodze = (s: number) => {
    let zostalo = Math.min(Math.max(s, 0), calosc);
    for (const p of wynik.model.prety) { if (zostalo <= p.L + 1e-9) { przestaw({ pret: p.dane.id, x: Math.round(zostalo * 1000) / 1000 }); return; } zostalo -= p.L; }
  };
  const prowadz = (e: PointerEvent<SVGGElement>) => {
    if (!trzymany) return;
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const q = najblizszyPunkt(uklad, rzut, [e.clientX - r.left - ox, e.clientY - r.top - oy]);
    const p = wynik.model.prety[q.pret]!;
    const przy = q.x * rzut.skala < MAGNES ? 0 : (p.L - q.x) * rzut.skala < MAGNES ? p.L : Math.round(q.x * 20) / 20;
    przestaw({ pret: p.dane.id, x: przy });
  };
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : 0.1;
    const nowe = { ArrowRight: droga + krok, ArrowUp: droga + krok, ArrowLeft: droga - krok, ArrowDown: droga - krok, Home: 0, End: calosc }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    naDrodze(nowe);
  };
  // Suwak stoi obok pręta, po stronie dołu przekroju, dalej niż sięga drgająca masa.
  const [ox, oy] = [pret.dol[0] * 62, pret.dol[1] * 62];
  const [cx, cy] = [x + ox, y + oy];
  const [ux, uy] = pret.wzdluz;
  const strzalka = (s: number) => lamana([[cx + ux * s * 7 - uy * 4, cy + uy * s * 7 + ux * 4], [cx + ux * s * 12, cy + uy * s * 12], [cx + ux * s * 7 + uy * 4, cy + uy * s * 7 - ux * 4]]);
  return (
    <g role="slider" tabIndex={0} aria-label={nazwa} aria-valuemin={0} aria-valuemax={calosc} aria-valuenow={Math.round(droga * 1000) / 1000} aria-valuetext={`${dana(Math.round(droga * 1000) / 1000)} m wzdłuż prętów`} className={css.silaX} data-trzymany={trzymany || undefined}
      onPointerDown={(e) => { if (e.button !== 0 || !e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); ustawTrzymany(true); }} onPointerMove={prowadz} onPointerUp={() => ustawTrzymany(false)} onPointerCancel={() => ustawTrzymany(false)} onKeyDown={klawisz}>
      <path className={css.nitka} d={lamana([[x + pret.dol[0] * 4, y + pret.dol[1] * 4], [cx - pret.dol[0] * 9, cy - pret.dol[1] * 9]])} />
      <circle className={css.poleChwytu} cx={cx} cy={cy} r={20} /><circle className={css.kolkoWiezi} cx={cx} cy={cy} r={4} /><path className={css.strzalkiRuchu} d={`${strzalka(1)}${strzalka(-1)}`} />
    </g>
  );
}

// ---------------------------------------------------------------- krzywa wzmocnienia

const [WYS, GORA, DOL, NAJWIEKSZE] = [156, 14, 34, 8];

/** Ile razy drgania są większe od przesunięcia pod tą samą siłą, która nie drga. Przy każdej częstości własnej krzywa ucieka w górę. */
export function KrzywaRezonansu({ d, wymuszenie: w, jednostka }: { d: Drgania; wymuszenie: Wymuszenie; jednostka: JednostkaCzestosci }) {
  const strefaZeZrodla = usePrzemieszczenia((s) => s.strefa);
  const [ramka, szer] = useSzerokosc(900);
  const [trzymany, ustawTrzymany] = useState(false);
  useEffect(() => chwycPalcem(ramka.current!), [ramka]);
  const koniec = Math.max(1.35 * d.postacie[Math.min(d.postacie.length, 3) - 1]!.omega, 1.1 * w.p);
  const [lewy, prawy] = [44, szer - 24];
  const x = (p: number) => lewy + ((prawy - lewy) * p) / koniec;
  // Krzywa wychodzi górą poza wykres, bo w rezonansie nie ma szczytu, a płaski wierzchołek by go udawał.
  const y = (v: number) => WYS - DOL - ((WYS - DOL - GORA) * Math.min(v, 6 * NAJWIEKSZE)) / NAJWIEKSZE;
  const okno = useId();
  const { masa, kierunek, P } = w;
  const krzywa = useMemo(() => Array.from({ length: 361 }, (_, i) => { const p = (koniec * (i + 0.001)) / 360; return { p, v: odpowiedz(d, { masa, kierunek, P, p })?.wzmocnienie ?? NAJWIEKSZE }; }), [d, masa, kierunek, P, koniec]);
  const teraz = odpowiedz(d, w)?.wzmocnienie ?? NAJWIEKSZE;
  const nadaj = (p: number) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, czestosc: wZaokragleniu(Math.min(Math.max(p, 0), koniec), jednostka) }, postac: null }));
  const klawisz = (e: KeyboardEvent) => {
    const krok = naRadianyNaSekunde({ wartosc: KROK_CZESTOSCI[jednostka] * (e.shiftKey ? 10 : 1), jednostka });
    const nowe = { ArrowRight: w.p + krok, ArrowUp: w.p + krok, ArrowLeft: w.p - krok, ArrowDown: w.p - krok, Home: 0 }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    nadaj(nowe);
  };
  return (
    <figure className={css.rezonans}>
      <figcaption><b>Ile razy większe drgania</b> <span>przy tej częstości siły</span></figcaption>
      <div ref={ramka}>
        <svg width={szer} height={WYS} role="group" aria-label="Krzywa wzmocnienia">
          {ocenRezonans(d, w.p, strefaZeZrodla).postacie.map(({ omegaRadNaS, strefaRadNaS: strefa }, i) => (strefa.od < koniec ? (
            <g key={i} pointerEvents="none">
              <rect className={css.strefa} x={x(strefa.od)} width={x(Math.min(strefa.do, koniec)) - x(strefa.od)} y={GORA} height={WYS - DOL - GORA} />
              {omegaRadNaS < koniec ? <><path className={css.graniczna} d={lamana([[x(omegaRadNaS), GORA], [x(omegaRadNaS), WYS - DOL]])} /><text className={css.kat} x={x(omegaRadNaS)} y={11} textAnchor="middle">ω{'₁₂₃₄₅₆₇₈₉'[i] ?? i + 1}</text></> : null}
            </g>
          ) : null))}
          <path className={css.osKrzywej} d={lamana([[lewy, WYS - DOL], [prawy, WYS - DOL]])} />
          {[1, 4, 8].map((v) => <text key={v} className={css.nazwaWezla} x={lewy - 8} y={y(v) + 4} textAnchor="end">{v}</text>)}
          <clipPath id={okno}><rect x={lewy} y={GORA} width={Math.max(prawy - lewy, 1)} height={WYS - DOL - GORA} /></clipPath>
          <path className={css.krzywaRezonansu} clipPath={`url(#${okno})`} d={lamana(krzywa.map(({ p, v }) => [x(p), y(v)]))} />
          <g role="slider" tabIndex={0} aria-label="Częstość siły" aria-valuemin={0} aria-valuemax={wZaokragleniu(koniec, jednostka).wartosc} aria-valuenow={wZaokragleniu(w.p, jednostka).wartosc} aria-valuetext={`${zapisCzestosci(w.p, jednostka)}, ${W4(Number(teraz.toPrecision(3)))} razy większe drgania`} className={css.silaX} data-trzymany={trzymany || undefined}
            onPointerDown={(e) => { if (e.button !== 0 || !e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); ustawTrzymany(true); }} onPointerMove={(e) => { if (trzymany) nadaj(((e.clientX - e.currentTarget.ownerSVGElement!.getBoundingClientRect().left - lewy) / (prawy - lewy)) * koniec); }} onPointerUp={() => ustawTrzymany(false)} onPointerCancel={() => ustawTrzymany(false)} onKeyDown={klawisz}>
            <path className={css.trzonX} strokeWidth={2} d={lamana([[x(w.p), GORA], [x(w.p), WYS - DOL + 6]])} />
            <circle className={css.poleChwytu} cx={x(w.p)} cy={WYS - DOL + 10} r={22} /><circle className={css.uchwyt} cx={x(w.p)} cy={WYS - DOL + 10} r={8} />
          </g>
          <circle className={css.punktKrzywej} pointerEvents="none" cx={x(w.p)} cy={Math.max(y(teraz), GORA)} r={4} />
          <g className={css.nazwaX} pointerEvents="none"><text className={css.kat} x={Math.min(Math.max(x(w.p), lewy + 30), prawy - 40)} y={WYS - 2} textAnchor="middle">{zapisCzestosci(w.p, jednostka)}</text></g>
        </svg>
      </div>
    </figure>
  );
}
