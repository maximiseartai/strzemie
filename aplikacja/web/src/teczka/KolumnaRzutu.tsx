/** Lewy pasek rzutu: dwa warianty obok siebie, z rozpiętościami i betonem, a pod nimi hala, liczba linii i obciążenie podłogi. */
import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { betonStropu, dwaWarianty, policzWariant, przesla, rzutTeczki, siatkaRzutu, teczkaZRzutu, type Rzut, type RzutTeczki, type Teczka, type Zalozenia } from '@strzemie/strop';
import { liczba, zapis } from '../format.ts';
import { useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { useWidok } from '../stan/widok.ts';
import { PoleLiczbowe, Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { BOK_HALI_M, polaMiedzySlupami, ustawHale, ustawLiczbe, wymiarHali } from '@strzemie/edycja/linie';
import { zmienRzut } from './NakladkaRzutu.tsx';
import { element } from './opisy.ts';
import { postawSile, silyStropu, strop, ustaw, useSily, useStrop } from './stan.ts';
import css from './kolumna.module.css';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

const m3 = (v: number): string => `${zapis(v, 1)}\u202fm³`;
const NAZWA: Record<Rzut['podciagi'], string> = { dlugosc: 'Wzdłuż hali', szerokosc: 'W poprzek hali' };

/** Środek najbardziej typowego pola: tam siła rozchodzi się na kilka żeber, więc widać, o co chodzi. */
export function silaNaStart(t: Teczka): { x: number; z: number } | null {
  const plyta = t.elementy.find((e) => e.rodzaj === 'plyta');
  if (plyta?.rodzaj !== 'plyta') return null;
  const osie = plyta.plyta.belka.podpory.map((p) => p.x);
  const zebro = t.elementy.find((e) => e.id === t.polaczenia.find((p) => p.z.element === plyta.id)?.do.element);
  const wzdluz = zebro?.rodzaj === 'belka' ? zebro.projekt.belka.podpory.map((p) => p.x) : [0, 1];
  const i = Math.max(1, Math.floor((osie.length - 1) / 2));
  const [a, b] = [osie[i - 1]!, osie[i] ?? plyta.plyta.belka.dlugosc];
  const k = Math.min(1, wzdluz.length - 2);
  return { x: Math.round((a + 0.7 * (b - a)) * 100) / 100, z: Math.round((wzdluz[k]! + 0.35 * (wzdluz[k + 1]! - wzdluz[k]!)) * 100) / 100 };
}

export function KolumnaRzutu() {
  const t = useTeczka((s) => s.teczka)!;
  const r = rzutTeczki(t);
  if (!r) {
    return (
      <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
        <h1 className={cssOdpowiedzi.zdanie}>Ten strop nie ma linii do przesuwania</h1>
        <Pusto przyciski={<Przycisk znak={ArrowRight} wariant="glowny" onClick={() => useWidok.setState({ widok: '3d' })}>Pokaż w 3D</Przycisk>}>Jego elementy połączono ręcznie, a nie z rzutu hali. Zmienia się je w 3D.</Pusto>
      </section>
    );
  }
  return <ZRzutem t={t} r={r} />;
}

function ZRzutem({ t, r }: { t: Teczka; r: RzutTeczki }) {
  const { rzut, zalozenia } = r;
  const wariant = useMemo(() => policzWariant(rzut, zalozenia), [rzut, zalozenia]);
  const beton = betonStropu(t, useSily());
  const doSily = () => {
    useWidok.setState({ widok: '3d' });
    if (!strop().sila) przelaczSile();
  };
  return (
    <>
      <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
        <div className={cssPaska.zdania}>
          <h1 className={cssOdpowiedzi.zdanie}>Podciągi {NAZWA[rzut.podciagi].toLowerCase()}: {beton ? m3(beton.strop) : '–'} betonu</h1>
          {wariant.uwagi[0] ? <p className={cssPaska.podZdaniem}>{wariant.uwagi[0]}</p> : null}
        </div>
      </section>
      <section className={cssPaska.pasek} aria-label="Rzut stropu">
        <div className={cssPaska.krok} data-krok=""><Przycisk znak={ArrowRight} wariant="glowny" onClick={doSily}>Pokaż drogę siły</Przycisk></div>
        <Warianty t={t} rzut={rzut} zalozenia={zalozenia} beton={beton?.strop ?? wariant.beton.strop} />
        <PolaHali t={t} rzut={rzut} />
      </section>
    </>
  );
}

// ---------------------------------------------------------------- warianty

const taSamaHala = (a: Rzut, b: Rzut): boolean => a.dlugosc === b.dlugosc && a.szerokosc === b.szerokosc && a.brzeg === b.brzeg;

function Warianty({ t, rzut, zalozenia, beton }: { t: Teczka; rzut: Rzut; zalozenia: Zalozenia; beton: number }) {
  const zapamietany = useStrop((s) => s.drugi);
  // Do wariantu, w którym ktoś już coś ustawił, wraca się w takim stanie, w jakim go zostawiono. Inna hala to inne linie.
  const pamietany = zapamietany && zapamietany.rzut.podciagi !== rzut.podciagi && taSamaHala(zapamietany.rzut, rzut) ? zapamietany : null;
  const inny = useMemo(() => pamietany?.rzut ?? dwaWarianty(rzut).find((q) => q.podciagi !== rzut.podciagi)!, [pamietany, rzut.dlugosc, rzut.szerokosc, rzut.brzeg, rzut.podciagi]);
  const innyBeton = useMemo(() => {
    if (pamietany) return betonStropu(pamietany.teczka, silyStropu(pamietany.teczka))?.strop ?? 0;
    return policzWariant(inny, zalozenia).beton.strop;
  }, [pamietany, inny, zalozenia]);
  const zamien = () => {
    ustaw({ drugi: { rzut, teczka: t } });
    zmienTeczke((q) => ({ ...(pamietany?.teczka ?? teczkaZRzutu(inny, zalozenia)), nazwa: q.nazwa, ustawienia: q.ustawienia }));
    zakonczGestTeczki();
  };
  const lista = [{ q: rzut, beton }, { q: inny, beton: innyBeton }].toSorted((a, b) => (a.q.podciagi < b.q.podciagi ? -1 : 1));
  return (
    <fieldset className={css.warianty}>
      <legend className="tylko-czytnik">Wariant stropu</legend>
      {lista.map(({ q, beton: ile }) => (
        <label key={q.podciagi} className={css.wariant}>
          <input type="radio" name="wariant" className="tylko-czytnik" checked={q === rzut} onChange={zamien} />
          <MalyRzut r={q} />
          <b>{NAZWA[q.podciagi]}</b>
          <Rozpietosci r={q} beton={ile} />
        </label>
      ))}
    </fieldset>
  );
}

function Rozpietosci({ r, beton }: { r: Rzut; beton: number }) {
  const s = siatkaRzutu(r);
  const naj = (osie: number[]) => liczba(Math.max(...przesla(osie)), 'polozenie');
  return (
    <dl>
      <dt>Płyta</dt><dd>{naj(s.plyta)} m</dd><dt>Żebro</dt><dd>{naj(s.zebro)} m</dd>{s.podciagi.length > 0 ? <><dt>Podciąg</dt><dd>{naj(s.podciag)} m</dd></> : null}<dt>Beton</dt><dd>{m3(beton)}</dd>
    </dl>
  );
}

/** Wariant w miniaturze, dłuższym bokiem hali w poziomie, tak jak na dużym rzucie. */
function MalyRzut({ r }: { r: Rzut }) {
  const s = siatkaRzutu(r);
  const wzdluz = r.podciagi === 'dlugosc';
  const skala = Math.min(120 / r.dlugosc, 62 / r.szerokosc);
  const [w, h] = [r.dlugosc * skala, r.szerokosc * skala];
  const P = (x: number, z: number) => (wzdluz ? [x * skala, z * skala] : [z * skala, h - x * skala]) as [number, number];
  const linia = (a: [number, number], b: [number, number]) => `M${zKropka(a[0])} ${zKropka(a[1])}L${zKropka(b[0])} ${zKropka(b[1])}`;
  return (
    <svg viewBox={`-3 -3 ${w + 6} ${h + 6}`} aria-hidden>
      <path className={css.zebro} d={s.zebra.map((x) => linia(P(x, 0), P(x, s.Lz))).join('')} />
      <path className={css.podciag} d={s.podciagi.map((z) => linia(P(0, z), P(s.Lx, z))).join('')} />
      <rect className={css.sciana} width={w} height={h} />
      {s.podciagi.flatMap((z) => s.slupy.map((x) => { const [a, b] = P(x, z); return <rect key={`${x}-${z}`} className={css.slup} x={a - 3} y={b - 3} width={6} height={6} />; }))}
    </svg>
  );
}

// ---------------------------------------------------------------- pola

const koniec = zakonczGestTeczki;

function PolaHali({ t, rzut }: { t: Teczka; rzut: Rzut }) {
  const [osD, osS] = rzut.podciagi === 'dlugosc' ? (['x', 'z'] as const) : (['z', 'x'] as const);
  const ile = (etykieta: string, wartosc: number, max: number, co: 'podciagi' | 'slupy' | 'zebra') => (
    <PoleLiczbowe etykieta={etykieta} jednostka="" wartosc={wartosc} krok={1} krokMaly={1} krokDuzy={1} miejsca={0} min={co === 'podciagi' ? 1 : 0} max={max} onKoniec={koniec} onZmiana={(v) => zmienRzut((r) => ustawLiczbe(r, co, Math.round(v)), `ile:${co}`)} />
  );
  return (
    <div className={css.pola}>
      <PoleLiczbowe etykieta="Długość hali" jednostka="m" wartosc={wymiarHali(rzut, osD)} krok={0.5} miejsca={2} min={rzut.szerokosc} max={BOK_HALI_M.max} onKoniec={koniec} onZmiana={(v) => zmienRzut((r) => ustawHale(r, osD, v), 'hala')} />
      <PoleLiczbowe etykieta="Szerokość hali" jednostka="m" wartosc={wymiarHali(rzut, osS)} krok={0.5} miejsca={2} min={BOK_HALI_M.min} max={rzut.dlugosc} onKoniec={koniec} onZmiana={(v) => zmienRzut((r) => ustawHale(r, osS, v), 'hala')} />
      {ile('Podciągi', rzut.osiePodciagow.length, 6, 'podciagi')}
      {ile('Słupy pod podciągiem', rzut.osieSlupow.length, 6, 'slupy')}
      {ile('Żebra między słupami', polaMiedzySlupami(rzut) - 1, 6, 'zebra')}
      <Segmenty nazwa="Na brzegu hali" wartosc={rzut.brzeg} opcje={[{ wartosc: 'sciany', etykieta: 'Ściany na brzegu' }, { wartosc: 'slupy', etykieta: 'Słupy na brzegu' }]} onZmiana={(brzeg) => { zmienRzut((r) => ({ ...r, brzeg })); koniec(); }} />
      <Obciazenia t={t} />
    </div>
  );
}

/** Obciążenie całej podłogi. Gdy płyta ma ich więcej, zmienia się je w płycie, bo jedno pole nie wie, o które chodzi. */
function Obciazenia({ t }: { t: Teczka }) {
  const plyta = element(t, 'plyta');
  if (plyta?.rodzaj !== 'plyta') return null;
  const { obciazenia } = plyta.plyta;
  const jedno = (stale: boolean) => { const q = obciazenia.filter((o) => (o.dzialanie === 'G') === stale); return q.length === 1 && q[0]!.rodzaj === 'liniowe' && q[0]!.q1 === q[0]!.q2 ? q[0]! : null; };
  const pole = (etykieta: string, o: ReturnType<typeof jedno>) => (o?.rodzaj !== 'liniowe' ? null : (
    <PoleLiczbowe key={o.id} etykieta={etykieta} jednostka="kN/m²" wartosc={o.q1} krok={0.5} miejsca={2} min={0} max={50} onKoniec={koniec} onZmiana={(q) => zmienTeczke((s) => ({
      ...s, elementy: s.elementy.map((e) => (e.id === plyta.id && e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, obciazenia: e.plyta.obciazenia.map((w) => (w.id === o.id ? { ...w, q1: q, q2: q } : w)) as typeof obciazenia } } : e)),
    }), `q:${o.id}`)} />
  ));
  return <>{pole('Warstwy podłogi', jedno(true))}{pole('Użytkowe', jedno(false))}</>;
}

/** Skrót: gdy siła jeszcze nie stoi, staje w typowym polu. */
export function przelaczSile(): void {
  const t = useTeczka.getState().teczka;
  const sila = t && !strop().sila ? silaNaStart(t) : null;
  if (sila) postawSile(sila);
}
