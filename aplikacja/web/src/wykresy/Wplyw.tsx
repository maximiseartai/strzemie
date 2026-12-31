/**
 * Linia wpływu: siłę 1 kN prowadzi się po belce, a linia stoi. Wysokość linii pod siłą to zawsze ta sama liczba, którą widać w przekroju
 * albo przy podporze, i zmienia się w tej samej klatce, w której rusza się ręka.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDownToLine } from 'lucide-react';
import { najgorszeUstawienie, podSilaJednostkowa, rzedna, type LiniaWplywu, type Model, type Podpora, type Projekt, type Ustawienie } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { useOsX, type OsX } from '../os-x.ts';
import { grot, ksztaltPasma, strzalkiPasma } from '../schemat/ksztalty.ts';
import { stronaPodpory, znakPodpory, znakPrzegubu } from '../schemat/symbole.ts';
import { useXPrzekroju } from '../stan/analiza.ts';
import { przypnijX, wskazX } from '../stan/widok.ts';
import { PISMO, PLYTKA, szerokoscTekstu } from '../ui/etykiety.ts';
import { Przycisk, Wybor } from '../ui/index.tsx';
import { Kursor, miejsceKursora } from '../ui/kursor.tsx';
import { ZnakObciazenia } from '../ui/znaki.tsx';
import { gestWBok } from '../ui/gest.ts';
import { Os } from './Os.tsx';
import { podzialki, utrzymajZakres, type Zakres } from './skala.ts';
import { gdzieRozlozone, gdzieSila, miejscaRzednej, opisyWplywu, policzLinie, punktyLinii, useWplyw, zapiszWynikSily, type OpisWplywu } from './wplyw.ts';
import { WYS_OSI } from './wysokosci.ts';
import wspolne from './wykresy.module.css';
import css from './wplyw.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

/** Pas z belką nad wykresem: siła stoi na belce, a pod nią są podpory i wynik. */
const PAS = { wysokosc: 100, uchwyt: 22, belka: 58, wynik: 88 } as const;
/** Nad i pod linią, na liczbę przy jej szczycie. */
const MARGINES = 18;
const NAGLOWEK = 48;
/** Dwa wiersze ustawień razem z odstępem. */
const POD_WYKRESEM = 136;
const [NAJMNIEJ, NAJWIECEJ] = [150, 600];

export function Wplyw({ projekt, model, miejsce, zamiast }: { projekt: Projekt; model: Model; miejsce: number; zamiast: ReactNode }) {
  const os = useOsX();
  const x0 = useXPrzekroju();
  const { klucz, sila, rozlozone } = useWplyw();
  const opisy = useMemo(() => opisyWplywu(projekt), [projekt]);
  const opis = opisy.find((o) => o.klucz === klucz) ?? wymagane(opisy[0], 'opis');
  const wPrzekroju = opis.idPodpory === null;
  const linia = useMemo(() => wymagane(policzLinie(model, opis, x0), 'linia wpływu'), [model, opis, x0]);
  const [plus, minus] = useMemo(() => [najgorszeUstawienie(linia, 1), najgorszeUstawienie(linia, -1)] as const, [linia]);
  const x = Math.min(sila ?? Math.round(os.L * 25) / 100, os.L);
  const wysokosc = Math.min(Math.max(miejsce - NAGLOWEK - PAS.wysokosc - WYS_OSI - POD_WYKRESEM, NAJMNIEJ), NAJWIECEJ);

  // Skala zależy od linii i od największych momentów, jakie siła może dać gdziekolwiek, a nie od jej miejsca, więc podczas prowadzenia stoi.
  const momenty = useMemo(() => (opis.rodzaj === 'M' ? zakresMomentow(model) : [0, 0] as const), [model, opis.rodzaj]);
  const [min, max] = [minus?.sila.rzedna ?? 0, plus?.sila.rzedna ?? 0];
  const najdalej = NAJDALSZY_MOMENT * Math.max(max, -min);
  const ilePodzialek = Math.max(Math.floor(wysokosc / 40), 2);
  const [poprzedni, zapamietaj] = useState<{ klucz: string; zakres: Zakres } | null>(null);
  const zakres = utrzymajZakres(poprzedni?.klucz === opis.klucz ? poprzedni.zakres : null, Math.min(min, Math.max(momenty[0], -najdalej)), Math.max(max, Math.min(momenty[1], najdalej)), ilePodzialek);
  if (zakres !== poprzedni?.zakres) zapamietaj({ klucz: opis.klucz, zakres });
  const miejsca = miejscaRzednej(Math.max(max, -min));
  // Dodatnie w dół, jak w materiałach Politechniki Poznańskiej. Linia ma wtedy kształt belki, która poddaje się sile.
  const py = (v: number) => PAS.wysokosc + MARGINES + ((v - zakres.min) / (zakres.max - zakres.min)) * (wysokosc - 2 * MARGINES);
  const dol = PAS.wysokosc + wysokosc;

  const pole = useRef<HTMLDivElement>(null);
  useEffect(() => gestWBok(pole.current), []);
  const uchwyt = useRef<SVGGElement>(null);
  const znacznik = useRef<HTMLDivElement>(null);
  const [trzymana, ustawTrzymana] = useState<'sila' | 'przekroj' | null>(null);
  const magnesy = useMemo(() => [...projekt.belka.podpory, ...(projekt.belka.przeguby ?? [])].map((p) => p.x), [projekt.belka]);
  useEffect(() => () => wskazX(null), []);

  const prowadz = (e: PointerEvent, co: 'sila' | 'przekroj') => {
    const px = e.clientX - wymagane(pole.current, 'pole').getBoundingClientRect().left;
    const gdzie = miejsceKursora(os, px, co === 'sila' && wPrzekroju ? [...magnesy, x0] : magnesy);
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    flushSync(() => (co === 'sila' ? useWplyw.setState({ sila: gdzie, rozlozone: null }) : przypnijX(gdzie)));
  };
  const chwyc = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Znacznik przekroju stoi na osi pod wykresem. Wszystko powyżej należy do siły.
    const co = wPrzekroju && e.clientY - wymagane(pole.current, 'pole').getBoundingClientRect().top > dol ? 'przekroj' : 'sila';
    ustawTrzymana(co);
    (co === 'sila' ? uchwyt : znacznik).current?.focus({ preventScroll: true });
    prowadz(e, co);
  };
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.05;
    const nowe = { ArrowLeft: x - krok, ArrowRight: x + krok, Home: 0, End: os.L }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    useWplyw.setState({ sila: Math.min(Math.max(Math.round(nowe * 1000) / 1000, 0), os.L), rozlozone: null });
  };

  const { lewa, prawa } = rzedna(linia, x);
  const skok = Math.abs(lewa - prawa) > 1e-9;
  const ustawione = rozlozone === 1 ? plus : rozlozone === -1 ? minus : null;
  const wynik = ustawione ? zapiszWynikSily(ustawione.pole, miejsca, opis.wynik)
    : skok ? `${zapis(lewa, miejsca)} | ${zapiszWynikSily(prawa, miejsca, opis.wynik)}` : zapiszWynikSily(prawa, miejsca, opis.wynik);
  const xWyniku = wPrzekroju ? x0 : wymagane(projekt.belka.podpory.find((p) => p.id === opis.idPodpory), 'podpora').x;

  return (
    <div className={wspolne.zestaw}>
      <header className={css.naglowek}>
        <h3>Linia wpływu</h3>
        <div className={css.wybor}><Wybor nazwa="Linia wpływu" wartosc={opis.klucz} opcje={opisy.map((o) => ({ wartosc: o.klucz, etykieta: o.etykieta }))} onZmiana={(k) => useWplyw.setState({ klucz: k, rozlozone: null })} /></div>
        {zamiast}
        <p className={css.legenda}>
          <span><svg width="24" height="8" aria-hidden><path d="M0 4h24" className={wspolne.skutek} /></svg>
          <Pojecie tytul="Linia wpływu, litera eta (η)" tresc={`Wysokość linii w danym miejscu to wynik, gdy siła 1 kN stoi właśnie tam. ${wPrzekroju ? 'Przekrój stoi, a rusza się siła.' : 'Podpora stoi, a rusza się siła.'}`}>
            linia wpływu
          </Pojecie></span>
          {opis.rodzaj === 'M' ? (
            <span><svg width="24" height="8" aria-hidden><path d="M0 4h24" className={css.moment} /></svg>
            <Pojecie tytul="Wykres momentów od siły 1 kN" tresc="Zwykły wykres dla siły, która stoi tam, gdzie teraz. Rusza się razem z nią, a w przekroju ma zawsze tę samą wartość co linia wpływu pod siłą.">
              wykres momentów od tej siły
            </Pojecie></span>
          ) : null}
        </p>
      </header>
      <div
        ref={pole} className={`${wspolne.pole} ${css.pole}`} data-trzymana={trzymana ?? undefined}
        // Przeglądarka pokazuje obrys także po fokusie ustawionym z kodu, a przy chwytaniu myszą wystarcza kolor.
        onPointerDownCapture={() => { wymagane(pole.current, 'pole').dataset.mysz = ''; }}
        onKeyDownCapture={() => { delete wymagane(pole.current, 'pole').dataset.mysz; }}
        onPointerDown={chwyc}
        onPointerMove={(e) => { if (trzymana) prowadz(e, trzymana); }}
        onPointerUp={(e) => { if (trzymana) prowadz(e, trzymana); ustawTrzymana(null); }}
        onPointerCancel={() => ustawTrzymana(null)}
        onMouseDown={(e) => e.preventDefault()}
      >
        <svg className={wspolne.wykres} width={os.szerokosc} height={dol} role="group" aria-label={`Linia wpływu. ${opis.etykieta}. ${[plus, minus].flatMap((u) => (u ? [`${zapiszWynikSily(u.sila.rzedna, miejsca, opis.wynik)}, gdy siła 1 kN stoi ${gdzieSila(u.sila)}`] : [])).join('. ')}.`}>
          <Siatka zakres={zakres} os={os} py={py} miejsca={miejsca} gora={PAS.wysokosc} dol={dol} podpory={projekt.belka.podpory.map((p) => p.x)} />
          <Linia linia={linia} os={os} py={py} rozlozone={rozlozone} />
          {opis.rodzaj === 'M' && !ustawione ? <OdSily model={model} x={x} x0={x0} rzedna={prawa} os={os} py={py} dol={dol} /> : null}
          <Szczyty ustawienia={[plus, minus]} os={os} py={py} miejsca={miejsca} zajete={ustawione ? null : os.doPx(x)} />
          <Belka projekt={projekt} os={os} reakcja={opis.rodzaj === 'R' ? opis.idPodpory : null} wGore={(ustawione?.pole ?? prawa) >= 0} />
          {ustawione ? <Rozlozone odcinki={ustawione.odcinki} os={os} /> : (
            <Sila
              ref={uchwyt} x={x} os={os} linia={linia} unikaj={opis.rodzaj === 'M' ? Math.sign(x0 - x) : 0} przekroj={wPrzekroju ? os.doPx(x0) : null} trzymana={trzymana === 'sila'} onKlawisz={klawisz} rzedne={skok ? [lewa, prawa] : [prawa]} py={py} miejsca={miejsca}
              opis={`${zJednostka(x, 'polozenie')}, ${opis.etykieta} ${wynik}`}
            />
          )}
          <Wynik opis={opis} x={os.doPx(xWyniku)} tekst={wynik} szerokosc={os.szerokosc} omin={ustawione ? null : os.doPx(x)} />
        </svg>
        <Os os={os} wysokosc={WYS_OSI} {...(wPrzekroju ? {} : { bezKursora: true })} />
        {wPrzekroju ? <Kursor os={os} znacznik={znacznik} opis={(v) => `przekrój w ${zJednostka(v, 'polozenie')}`} maksimum={() => null} zawszePodpis /> : null}
      </div>
      <Ustawienia opis={opis} plus={plus} minus={minus} miejsca={miejsca} x={ustawione ? null : x} rozlozone={rozlozone} />
    </div>
  );
}

/** Wykres momentów wielokrotnie większy od linii spłaszczyłby ją, więc wtedy wychodzi poza rysunek. */
const NAJDALSZY_MOMENT = 2.5;
/** Najmniejszy i największy moment od siły 1 kN, która przejeżdża całą belkę. */
function zakresMomentow(model: Model): readonly [number, number] {
  const L = model.projekt.belka.dlugosc;
  const wartosci = Array.from({ length: 41 }, (_, i) => podSilaJednostkowa(model, (i * L) / 40)?.M ?? []).flat().map(([, v]) => v);
  return [Math.min(0, ...wartosci), Math.max(0, ...wartosci)];
}

type Skala = (v: number) => number;
const lamana = (punkty: readonly (readonly [number, number])[], os: OsX, py: Skala): string =>
  punkty.map(([x, v], i) => `${i === 0 ? 'M' : 'L'}${zKropka(os.doPx(x))} ${zKropka(py(v))}`).join('');

function Siatka({ zakres, os, py, miejsca, gora, dol, podpory }: { zakres: Zakres; os: OsX; py: Skala; miejsca: number; gora: number; dol: number; podpory: readonly number[] }) {
  const [lewy, prawy] = [os.doPx(0), os.doPx(os.L)];
  const cyfry = Math.min(Math.max(-Math.floor(Math.log10(zakres.krok) + 1e-9), 0) + (zakres.krok / 10 ** Math.floor(Math.log10(zakres.krok) + 1e-9) === 2.5 ? 1 : 0), miejsca);
  return (
    <>
      {podzialki(zakres).map((v) => (
        <g key={v}>
          <line className={v === 0 ? wspolne.zero : wspolne.siatka} x1={lewy} x2={prawy} y1={py(v)} y2={py(v)} />
          <text className={wspolne.podzialka} x={lewy - 8} y={py(v) + 4} textAnchor="end">{zapis(v, v === 0 ? 0 : cyfry)}</text>
        </g>
      ))}
      {podpory.map((x) => <line key={x} className={wspolne.siatka} x1={os.doPx(x)} x2={os.doPx(x)} y1={gora} y2={dol} />)}
    </>
  );
}

function Linia({ linia, os, py, rozlozone }: { linia: LiniaWplywu; os: OsX; py: Skala; rozlozone: 1 | -1 | null }) {
  const punkty = useMemo(() => punktyLinii(linia), [linia]);
  const d = lamana(punkty, os, py);
  /** Pole jednego znaku: druga strona zera jest ścięta do zera. */
  const pole = (znak: 1 | -1) => `${lamana([[0, 0], ...punkty.map(([x, v]) => [x, znak * Math.max(0, znak * v)] as const), [os.L, 0]], os, py)}Z`;
  return (
    <>
      {([1, -1] as const).map((znak) => <path key={znak} className={css.pasmo} data-wybrane={rozlozone === znak || undefined} data-inne={rozlozone === -znak || undefined} d={pole(znak)} />)}
      <path className={wspolne.skutek} d={d} />
    </>
  );
}

/** Wykres momentów od siły i kreska, która łączy przekrój z miejscem pod siłą, bo w obu jest ta sama wartość. */
function OdSily({ model, x, x0, rzedna: v, os, py, dol }: { model: Model; x: number; x0: number; rzedna: number; os: OsX; py: Skala; dol: number }) {
  const pod = podSilaJednostkowa(model, x);
  if (!pod) return null;
  return (
    <g pointerEvents="none">
      <svg x={0} y={PAS.wysokosc} width={os.szerokosc} height={dol - PAS.wysokosc}>
        <g transform={`translate(0 ${-PAS.wysokosc})`}><path className={css.moment} d={lamana(pod.M, os, py)} /></g>
      </svg>
      <line className={css.laczy} x1={os.doPx(x)} x2={os.doPx(x0)} y1={py(v)} y2={py(v)} />
      <circle className={css.kropkaPrzekroju} cx={os.doPx(x0)} cy={py(v)} r={4} />
    </g>
  );
}

/** Największa rzędna każdego znaku. Podpis ustępuje, gdy stoi tam siła ze swoją liczbą. */
function Szczyty({ ustawienia, os, py, miejsca, zajete }: { ustawienia: readonly (Ustawienie | null)[]; os: OsX; py: Skala; miejsca: number; zajete: number | null }) {
  return ustawienia.map((u, i) => {
    if (!u) return null;
    const [px, y, tekst] = [os.doPx(u.sila.x), py(u.sila.rzedna), zapis(u.sila.rzedna, miejsca)];
    const szer = szerokoscTekstu(tekst, PISMO);
    if (zajete !== null && Math.abs(zajete - px) < szer + 24) return null;
    // Na zewnątrz linii i obok przekroju, a na brzegu do środka.
    const wLewo = px + 8 + szer > os.szerokosc - 4;
    return (
      <g key={i} pointerEvents="none">
        <circle className={wspolne.kropka} cx={px} cy={y} r={4} />
        <text className={wspolne.szczyt} x={px + (wLewo ? -8 : 8)} y={y + (i === 0 ? 15 : -6)} textAnchor={wLewo ? 'end' : 'start'}>{tekst}</text>
      </g>
    );
  });
}

/** Schemat statyczny: kreska, podpory i przeguby. Podporę, o którą pytamy, zastępuje jej siła. */
function Belka({ projekt: { belka }, os, reakcja, wGore }: { projekt: Projekt; os: OsX; reakcja: string | null; wGore: boolean }) {
  const y = PAS.belka;
  return (
    <g pointerEvents="none">
      {belka.podpory.map((p) => {
        const x = os.doPx(p.x);
        if (p.id === reakcja) {
          const [od, dokad] = wGore ? [PAS.wynik + 6, y + 4] : [y + 4, PAS.wynik + 6];
          return <g key={p.id}><line className={css.reakcja} x1={x} x2={x} y1={od} y2={dokad + (wGore ? 6 : -6)} /><path className={css.grotReakcji} d={grot(x, dokad, 0, wGore ? -1 : 1, 9)} /></g>;
        }
        return <ZnakPodpory key={p.id} p={p} x={x} L={belka.dlugosc} />;
      })}
      <line className={css.belka} x1={os.doPx(0)} x2={os.doPx(os.L)} y1={y} y2={y} />
      {(belka.przeguby ?? []).map((g) => {
        const z = znakPrzegubu(g, { x: os.doPx(g.x), yGora: y - 7, yDol: y + 7 });
        return <g key={g.id}><path className={css.przerwa} d={z.przerwa} /><path className={css.podpora} d={z.kreski} /><path className={css.podpora} d={z.bryly} /></g>;
      })}
    </g>
  );
}

/** Ten sam znak co na schemacie i przy wyborze podpory. Belka jest tu kreską, więc ściana i spirala dostają wysokość, jakiej potrzebują. */
function ZnakPodpory({ p, x, L }: { p: Podpora; x: number; L: number }) {
  const strona = stronaPodpory(p.x, L);
  const przy = (pol: number) => ({ x, yGora: PAS.belka - pol, yDol: PAS.belka + pol, strona });
  const z = znakPodpory(p, przy(strona !== 0 && p.wiezy.obrot === 'zablokowany' ? 7 : 2));
  const spirala = typeof p.wiezy.obrot === 'object' ? znakPodpory({ wiezy: { pion: 'wolny', wzdluz: 'wolny', obrot: p.wiezy.obrot } }, przy(10)).kreski : '';
  return (
    <>
      <path className={css.podloze} d={z.podloze} />
      <path className={css.podpora} d={z.kreski + z.naBelce + spirala} />
      <path className={css.podpora} d={z.bryly} />
    </>
  );
}

function Sila({ ref, x, os, linia, unikaj, przekroj, trzymana, onKlawisz, rzedne, py, miejsca, opis }: {
  ref: Ref<SVGGElement>; x: number; os: OsX; linia: LiniaWplywu;
  /** Strona, po której kreska prowadzi do przekroju: 1 = prawa. 0 = nie ma jej. */
  unikaj: number;
  /** Linia przekroju, px, której nazwa siły ustępuje miejsca. */
  przekroj: number | null;
  trzymana: boolean; onKlawisz: (e: KeyboardEvent) => void; rzedne: readonly number[]; py: Skala; miejsca: number; opis: string;
}) {
  const px = os.doPx(x);
  const naZerze = rzedne.map(py);
  const etykieta = '1\u202fkN';
  const tekst = `η = ${rzedne.map((v) => zapis(v, miejsca)).join(' | ')}`;
  const szer = szerokoscTekstu(tekst, PISMO) + 10;
  const yLiczby = naZerze.reduce((s, v) => s + v, 0) / naZerze.length;
  /** Ile miejsca ma liczba po tej stronie, zanim dotknie linii. */
  const miejsce = (strona: 1 | -1) => {
    const srodek = px + strona * (9 + szer / 2);
    if (srodek + szer / 2 > os.szerokosc || srodek - szer / 2 < 0) return -Infinity;
    return Math.abs(py(rzedna(linia, os.doX(srodek)).prawa) - yLiczby) - (unikaj === strona ? 1000 : 0);
  };
  const lewa = miejsce(1) >= miejsce(-1) ? px + 9 : px - 9 - szer;
  const nazwaZPrawej = px + 48 < os.szerokosc && !(przekroj !== null && przekroj > px && przekroj < px + 48);
  return (
    <g ref={ref} role="slider" tabIndex={0} aria-label="Siła 1 kN na belce" aria-valuemin={0} aria-valuemax={os.L} aria-valuenow={x} aria-valuetext={opis} className={css.sila} data-trzymana={trzymana || undefined} data-sila="" onKeyDown={onKlawisz}>
      <line className={css.podSila} x1={px} x2={px} y1={PAS.belka} y2={Math.max(...naZerze, py(0))} />
      <line className={css.rzedna} x1={px} x2={px} y1={py(0)} y2={naZerze.at(-1)} />
      <rect className={css.poleChwytu} x={px - 22} y={0} width={44} height={PAS.belka} />
      <line className={css.trzon} x1={px} x2={px} y1={PAS.uchwyt} y2={PAS.belka - 9} />
      <path className={css.grot} d={grot(px, PAS.belka - 2, 0, 1, 11)} />
      <circle className={css.uchwyt} cx={px} cy={PAS.uchwyt} r={8} />
      <text className={css.nazwaSily} x={px + (nazwaZPrawej ? 14 : -14)} y={PAS.uchwyt + 4.5} textAnchor={nazwaZPrawej ? 'start' : 'end'}>{etykieta}</text>
      {naZerze.map((y) => <circle key={y} className={wspolne.kropka} cx={px} cy={y} r={5} />)}
      <rect className={wspolne.plytka} x={lewa} y={yLiczby - PLYTKA.wysokosc / 2} width={szer} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
      <text className={wspolne.odczyt} x={lewa + szer / 2} y={yLiczby + 4.5} textAnchor="middle">{tekst}</text>
    </g>
  );
}

/** 1 kN/m na tych odcinkach, na których powiększa wynik. */
function Rozlozone({ odcinki, os }: { odcinki: readonly { od: number; do: number }[]; os: OsX }) {
  const [y, h] = [PAS.belka - 3, 26];
  return (
    <g pointerEvents="none">
      {odcinki.map((o) => {
        const [a, b] = [os.doPx(o.od), os.doPx(o.do)];
        return <g key={o.od}><path className={css.obciazenie} d={ksztaltPasma(a, b, y, h, h)} /><path className={css.strzalki} d={strzalkiPasma(a, b, y, h, h)} /></g>;
      })}
      <text className={css.nazwaObciazenia} x={(os.doPx(wymagane(odcinki[0], 'odcinek wykresu').od) + os.doPx(wymagane(odcinki[0], 'odcinek wykresu').do)) / 2} y={PAS.uchwyt + 2} textAnchor="middle">{'1\u202fkN/m'}</text>
    </g>
  );
}

/** Liczba stoi przy tym, czego dotyczy: przy linii przekroju albo przy strzałce reakcji. */
function Wynik({ opis, x, tekst, szerokosc, omin }: { opis: OpisWplywu; x: number; tekst: string; szerokosc: number; omin: number | null }) {
  const [litera, indeks] = [wymagane(opis.symbol.split('_')[0], 'symbol'), opis.symbol.split('_')[1]];
  const szer = szerokoscTekstu(`${litera}${indeks ?? ''} = ${tekst}`, PISMO) + 12;
  // Siła stoi nad belką, a jej linia schodzi obok. Liczba ustawia się po drugiej stronie.
  const wolneZPrawej = x + 6 + szer < szerokosc && !(omin !== null && omin > x && omin < x + szer + 6);
  const lewa = wolneZPrawej || x - 6 - szer < 0 ? x + 6 : x - 6 - szer;
  return (
    <g pointerEvents="none">
      <rect className={wspolne.plytka} x={lewa} y={PAS.wynik - PLYTKA.wysokosc / 2} width={szer} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
      <text className={wspolne.odczyt} x={lewa + 6} y={PAS.wynik + 4.5} data-wynik="">{litera}{indeks ? <tspan dy={2.5} className="indeks">{indeks}</tspan> : null}<tspan {...(indeks ? { dy: -2.5 } : {})}> = {tekst}</tspan></text>
    </g>
  );
}

/** Gdzie postawić obciążenie, żeby wynik był największy. Przycisk stawia je tam na rysunku. */
function Ustawienia({ opis, plus, minus, miejsca, x, rozlozone }: {
  opis: OpisWplywu; plus: Ustawienie | null; minus: Ustawienie | null; miejsca: number; x: number | null; rozlozone: 1 | -1 | null;
}) {
  const wiersze = ([[1, plus, opis.plus], [-1, minus, opis.minus]] as const).flatMap(([znak, u, nazwa]) => (u ? [{ znak, u, nazwa }] : []));
  return (
    <dl className={css.ustawienia} aria-label="Najgorsze ustawienie obciążenia">
      {wiersze.map(({ znak, u, nazwa }) => (
        <div key={znak}>
          <dt>{nazwa}</dt>
          <dd>
            <Przycisk znak={ArrowDownToLine} aria-pressed={x === u.sila.x} onClick={() => useWplyw.setState({ sila: u.sila.x, rozlozone: null })}>
              <span>siła {gdzieSila(u.sila)}: <strong>{zapiszWynikSily(u.sila.rzedna, miejsca, opis.wynik)}</strong></span>
            </Przycisk>
            <Przycisk znak={ZnakObciazenia} aria-pressed={rozlozone === znak} onClick={() => useWplyw.setState({ rozlozone: rozlozone === znak ? null : znak })}>
              <span>{'1\u202fkN/m'} na {gdzieRozlozone(u.odcinki)}: <strong>{zapiszWynikSily(u.pole, miejsca, opis.wynik)}</strong></span>
            </Przycisk>
          </dd>
        </div>
      ))}
    </dl>
  );
}
