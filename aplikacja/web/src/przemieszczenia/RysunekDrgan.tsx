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
import { gestWBok } from '../ui/gest.ts';
import { KROK_CZESTOSCI, wZaokragleniu, zapisCzestosci } from './czestosc.ts';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { lamana, Nazwy, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary, type Punkt, type Rzut } from './rysunek/index.ts';
import { Przesuwka } from './Przesuwka.tsx';
import { miejscePunktu } from './RysunekPunktu.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { doCyfr, zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

/** Tyle ma na ekranie największa amplituda postaci, przesunięcie od samej siły bez drgań i najdalsze wychylenie w ogóle, px. */
const [POSTAC, BEZ_DRGAN, NAJDALEJ] = [38, 7, 84];
/** Tyle drgań na sekundę widać. Prawdziwe są szybsze i rozmazałyby się na ekranie. */
const NA_SEKUNDE = 0.8;
const TLUMIENIE = 0.05;

/** Ile razy wolniej niż naprawdę drga konstrukcja na ekranie. */
export const zwolnienie = (omega: number): number => omega / (2 * Math.PI * NA_SEKUNDE);

/** Kształt konstrukcji od siły 1 w każdej współrzędnej, punkt po punkcie. Każda klatka jest ich sumą, więc nic się w niej nie liczy od nowa. */
interface Ksztalty { linie: Float32Array[][]; masy: { x: number[]; y: number[] }[]; sila: { x: number[]; y: number[] } | null }
const ILE = 24;
function ksztalty(d: Drgania): Ksztalty {
  const { podstawowy } = d;
  const stany = stanyJednostkowe(d).map((id) => wymagane(podstawowy.stany[podstawowy.model.uklad.przypadki.findIndex((p) => p.id === id)], 'stan'));
  const wezel = (nr: number) => ({ x: stany.map((s) => wymagane(s.ruch[6 * nr], 'ruch')), y: stany.map((s) => -wymagane(s.ruch[6 * nr + 1], 'ruch')) });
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
    <Plotno uklad={uklad} margines={{ gora: 90, prawo: boki, dol: belka ? 128 : 78, lewo: boki }} najwyzej={najwyzej} opis="Konstrukcja z masami" poczatkowa={900}>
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
    return { postaci: d.postacie.map((p) => POSTAC / najdalej(silyPostaci(d, p))), sily: BEZ_DRGAN / najdalej(sila), reki: POSTAC / najdalej(silyPostaci(d, wymagane(d.postacie[0], 'postać drgań'))) * Math.max(...silyPostaci(d, wymagane(d.postacie[0], 'postać drgań')).map(Math.abs), 1e-9) };
  }, [d, k, w]);
  const o = useMemo(() => odpowiedz(d, w), [d, w]);

  const narysuj = (F: readonly number[], px: number, gdzie = linia.current) => {
    const naj = Math.max(...k.masy.map((m) => px * Math.hypot(suma(m.x, F), suma(m.y, F))), 1e-9);
    // Przy samej częstości własnej amplituda nie ma końca, a na ekranie dochodzi do granicy coraz wolniej.
    const c = px * (naj > NAJDALEJ / 2 ? (NAJDALEJ * (1 - Math.exp(-naj / NAJDALEJ))) / naj : 1);
    gdzie?.setAttribute('d', k.linie.map((stany, nr) => {
      const p = pretNaEkranie(d.uklad, nr, rzut);
      return lamana(Array.from({ length: ILE + 1 }, (_, i) => { const [x, y] = punktPreta(p, (p.L * i) / ILE); let [u, v] = [0, 0]; stany.forEach((s, a) => { u += (F[a] ?? 0) * wymagane(s[3 * i], 'odcinek'); v += (F[a] ?? 0) * wymagane(s[3 * i + 1], 'odcinek'); }); return [x + (c * u) / 1000, y - (c * v) / 1000]; }));
    }).join(''));
    if (gdzie !== linia.current) return;
    const przesun = (grupa: SVGGElement | null | undefined, q: { x: number[]; y: number[] }) => grupa?.setAttribute('transform', `translate(${zKropka(c * suma(q.x, F))} ${zKropka(c * suma(q.y, F))})`);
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
      const u0 = d.delta.map((q) => q.reduce((s, v, i) => s + v.razem * wymagane(poczatek[i], 'początek'), 0));
      const q = udzialy(d, u0);
      const wolniej = zwolnienie(wymagane(d.postacie[0], 'postać drgań').omega);
      const klatka = (t: number) => {
        const s = Math.max(t - puszczone.kiedy, 0) / 1000 / wolniej;
        const F = d.stopnie.map(() => 0);
        d.postacie.forEach((p, n) => { const c = wymagane(q[n], 'wartość') * Math.exp(-TLUMIENIE * p.omega * s) * Math.cos(p.omega * s); silyPostaci(d, p).forEach((v, i) => { F[i] = (F[i] ?? 0) + c * v; }); });
        pokaz(F, pxNaMetr.sily);
        if (Math.exp(-TLUMIENIE * wymagane(d.postacie[0], 'postać drgań').omega * s) > 0.02) id = requestAnimationFrame(klatka);
        else pusc(null);
      };
      id = requestAnimationFrame(klatka);
      return () => cancelAnimationFrame(id);
    }
    const p = postac === null ? null : wymagane(d.postacie[postac], 'postać drgań');
    const F = p ? silyPostaci(d, p) : o ? silyDynamiczne(d, w, o) : silyPostaci(d, d.postacie.reduce((a, b) => (Math.abs(b.omega - w.p) < Math.abs(a.omega - w.p) ? b : a))).map((v) => v * 1e6);
    const px = p ? wymagane(pxNaMetr.postaci[postac!], 'postać') : pxNaMetr.sily;
    if (!gra) {
      // Bez ruchu widać oba skrajne położenia naraz.
      pokaz(F, px);
      narysuj(F.map((v) => -v), px, druga.current);
      return;
    }
    const tempo = p ? 1 : Math.min(Math.max(w.p / wymagane(d.postacie[0], 'postać drgań').omega, 0.25), 3);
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
    d.stopnie.forEach((s, i) => { if (s.masa === masa) F[i] = ((s.kierunek === 'x' ? dx : dy) / pxNaMetr.sily) / wymagane(d.delta[i]?.[i], 'współczynnik δ').razem; });
    return F;
  };
  const chwyc = (e: PointerEvent<SVGGElement>, masa: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = [wymagane(k.masy[masa], 'masa').x, wymagane(k.masy[masa], 'masa').y].map((t) => pxNaMetr.sily * suma(t, widoczne.current)) as [number, number];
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
  useImperativeHandle(ref, () => ({ szarpnij: () => { const s = wymagane(d.stopnie[0], 'stopień swobody'); const F = zaReka(s.masa, s.kierunek === 'x' ? POSTAC : 0, s.kierunek === 'y' ? POSTAC : 0); widoczne.current = F; pusc({ F, kiedy: performance.now() }); } }));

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
        const wezel = d.masy.findIndex((q) => { const v = wymagane(d.uklad.wezly[q.nr], 'węzeł'); const [a, b] = rzut.px(v.x, v.y); return Math.hypot(a - cx, b - cy) < 0.5; });
        const sila = postac === null && w.masa === wezel;
        const chwytany = d.stopnie.some((s) => s.masa === wezel);
        return (
          <g key={i}>
            <Przesuwka nazwa={`Miejsce masy ${i + 1}`} miejsce={{ pret: wymagane(uklad.prety[nr], 'pręt').id, x }} onZmiana={(punkt) => ustaw({ masy: masy.map((q, nrMasy) => (nrMasy === i ? { ...q, punkt } : { ...q })) })} wynik={wynik} rzut={rzut} />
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
      <Przesuwka nazwa="Miejsce siły" miejsce={{ pret: wymagane(uklad.prety[nr], 'pręt').id, x }} onZmiana={(nowy) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, punkt: nowy } }))} wynik={wynik} rzut={rzut} />
      <g ref={ref}>{widoczna ? <StrzalkaSily kierunek={kierunek} cx={cx} cy={cy} odstep={2} /> : null}</g>
    </g>
  );
}

// ---------------------------------------------------------------- krzywa wzmocnienia

const [WYS, GORA, DOL, NAJWIEKSZE] = [156, 14, 34, 8];

/** Ile razy drgania są większe od przesunięcia pod tą samą siłą, która nie drga. Przy każdej częstości własnej krzywa ucieka w górę. */
export function KrzywaRezonansu({ d, wymuszenie: w, jednostka }: { d: Drgania; wymuszenie: Wymuszenie; jednostka: JednostkaCzestosci }) {
  const strefaZeZrodla = usePrzemieszczenia((s) => s.strefa);
  const [podlacz, szer, ramka] = useSzerokosc(900);
  const [trzymany, ustawTrzymany] = useState(false);
  useEffect(() => gestWBok(ramka.current), [ramka]);
  const koniec = Math.max(1.35 * wymagane(d.postacie[Math.min(d.postacie.length, 3) - 1], 'postać drgań').omega, 1.1 * w.p);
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
      <div ref={podlacz}>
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
          <g role="slider" tabIndex={0} aria-label="Częstość siły" aria-valuemin={0} aria-valuemax={wZaokragleniu(koniec, jednostka).wartosc} aria-valuenow={wZaokragleniu(w.p, jednostka).wartosc} aria-valuetext={`${zapisCzestosci(w.p, jednostka)}, ${W4(doCyfr(teraz, 3))} razy większe drgania`} className={css.silaX} data-trzymany={trzymany || undefined}
            onPointerDown={(e) => { if (e.button !== 0 || !e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); ustawTrzymany(true); }} onPointerMove={(e) => { if (trzymany) nadaj(((e.clientX - ramkaRysunku(e).left - lewy) / (prawy - lewy)) * koniec); }} onPointerUp={() => ustawTrzymany(false)} onPointerCancel={() => ustawTrzymany(false)} onKeyDown={klawisz}>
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
