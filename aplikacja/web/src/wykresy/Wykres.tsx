/** Jeden wykres na wspólnej osi x. Kursora słucha tylko `WartosciKursora`, więc najechanie nie przerysowuje ścieżek. */
import { memo, useMemo, useState, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { Tablica } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { useAnaliza, useRzut, useXPrzekroju } from '../stan/analiza.ts';
import { useWidok } from '../stan/widok.ts';
import { PISMO, PLYTKA, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { Dymek } from '../ui/index.tsx';
import { ekstremum, wartosciW, WIELKOSCI, type DaneWykresu, type Ekstremum } from './serie.ts';
import { linia, pole, prostyOdcinek, przekroczenia, sciezkaPrzekroczenia, sciezkaSkutku, staleOdcinki, type Przekroczenie, type Skala } from './sciezki.ts';
import { podzialki, utrzymajZakres, type Zakres } from './skala.ts';
import { podpisyNadPodporami, sciezkaWOsi, type PodpisPodpory } from './podporowe.ts';
import { SchematUkladu, szerokoscUkladu, ukladWMiejscu } from './UkladPrzesel.tsx';
import css from './wykresy.module.css';
import { element, wymagane } from '@strzemie/silnik/krotki';

const MARGINES = 7;

/** Granica dużo dalsza od skutku spłaszczyłaby wykres, więc wtedy zostaje poza nim i mówi o niej podpis. */
const NAJDALSZA_GRANICA = 2.5;

interface Props {
  dane: DaneWykresu;
  os: OsX;
  wysokosc: number;
  /** Położenia podpór, przez które biegną pionowe linie pomocnicze. */
  podpory: readonly number[];
  /** Zaraz za tytułem. */
  wybor?: ReactNode;
  /** Na końcu nagłówka. */
  dodatek?: ReactNode;
}

interface Strona {
  znak: 1 | -1;
  skutek: Tablica;
  granica: Tablica | null;
  szczyt: Ekstremum;
}

function strony(d: DaneWykresu): Strona[] {
  const plus = ekstremum(d.x, d.max, 1);
  const minus = ekstremum(d.x, d.min, -1);
  const prog = 0.02 * Math.max(plus?.wartosc ?? 0, -(minus?.wartosc ?? 0));
  const wynik: Strona[] = [];

  if (plus && plus.wartosc >= prog) wynik.push({ znak: 1, skutek: d.max, granica: d.granicaPlus, szczyt: plus });

  if (minus && -minus.wartosc >= prog) wynik.push({ znak: -1, skutek: d.min, granica: d.granicaMinus, szczyt: minus });

  return wynik;
}

/** To, co warunek naprawdę porównuje z nośnością: moment z odcinka a_l w obie strony, a siłę poprzeczną zmniejszoną przy podporze. */
const porownywany = ({ skutek, znak }: Strona, { zredukowany, przesunieta }: DaneWykresu): Tablica =>
  przesunieta ? (znak > 0 ? przesunieta.max : przesunieta.min) : zredukowany ? skutek.map((v, i) => znak * Math.min(v * znak, element(zredukowany, i))) : skutek;

/** Zakres danych do pokazania: skutek i ta część granicy, która leży blisko niego. */
function zakresDanych(d: DaneWykresu, uzyte: readonly Strona[]): [number, number] {
  let [min, max] = [0, 0];

  for (const { znak, szczyt, granica } of uzyte) {
    let naj = Math.abs(szczyt.wartosc);
    const prog = naj * NAJDALSZA_GRANICA;

    for (const r of granica ?? []) if (r <= prog && r > naj) naj = r;

    if (znak > 0) max = naj;
    else min = -naj;
  }

  for (const v of d.przesunieta?.max ?? []) if (v > max) max = v;

  for (const v of d.przesunieta?.min ?? []) if (v < min) min = v;

  for (const p of d.nadPodporami?.podpory ?? []) if (-p.wOsi < min) min = -p.wOsi;

  return [min, max];
}

const pusta = (y: Tablica, { min, max }: Zakres): boolean => y.every((v) => !(Math.abs(v) > 0.01 * (max - min)));

/** Nikt nie wskazał ani nie przypiął miejsca: kursor stoi w miejscu miarodajnym i tylko powtarzałby największą wartość. */
const useSpoczynek = (): boolean => useWidok((s) => s.x === null && s.xPrzypiety === null);

const podpisPodzialki = (v: number, krok: number): string =>
  liczba(v, krok >= 1 && Number.isInteger(krok) ? 'wymiar' : krok >= 0.1 ? 'sila' : 'bezwymiarowa');

export const Wykres = memo(function Wykres({ dane, os, wysokosc, podpory, wybor, dodatek }: Props) {
  const { opis } = dane;
  const uzyte = useMemo(() => strony(dane), [dane]);
  const [min, max] = useMemo(() => zakresDanych(dane, uzyte), [dane, uzyte]);
  const ilePodzialek = Math.max(Math.floor(wysokosc / 34), 2);
  const [poprzedni, ustawZakres] = useState<Zakres | null>(null);
  const zakres = utrzymajZakres(poprzedni, min, max, ilePodzialek);

  if (zakres !== poprzedni) ustawZakres(zakres);

  const py = useMemo((): Skala => {
    const skala = (wysokosc - 2 * MARGINES) / (zakres.max - zakres.min);

    return opis.wDol ? (v) => MARGINES + (v - zakres.min) * skala : (v) => MARGINES + (zakres.max - v) * skala;
  }, [zakres, wysokosc, opis.wDol]);

  // Obwiednia, która z jednej strony leży na zerze, nie potrzebuje drugiej linii.
  const zMin = dane.obwiednia && uzyte.length > 0 && !pusta(dane.min, zakres);
  const przekroczone = uzyte.flatMap((s) => (s.granica ? przekroczenia(dane.x, porownywany(s, dane), s.granica, s.znak) : []));
  const [lewy, prawy] = [os.doPx(0), os.doPx(os.L)];
  const nadPodporami = useMemo(() => podpisyNadPodporami(dane, os, py, wysokosc), [dane, os, py, wysokosc]);
  const zPrzyciskami = (wybor || dodatek) ? '' : undefined;

  const naglowek = (
    <h3 className={css.tytul}>
      <Dymek tresc={opis.umowa}><b tabIndex={0}>{opis.nazwa} <span>{opis.jednostka}</span></b></Dymek>
    </h3>
  );

  if (!dane.max.some(Number.isFinite)) {
    return (
      <section className={css.sekcja}>
        <header className={css.naglowek} data-przyciski={zPrzyciskami}>{naglowek}{wybor}{dodatek}</header>
        <p className={css.brakLinii} style={{ height: wysokosc }}>Program nie policzył tej wielkości dla obecnych danych.</p>
      </section>
    );
  }

  return (
    <section className={css.sekcja}>
      <header className={css.naglowek} data-przyciski={zPrzyciskami}>
        {naglowek}
        {wybor}
        {przekroczone.length ? (
          <span className={css.ostrzezenie}><TriangleAlert size={16} aria-hidden /><span className="tylko-czytnik">Przekroczone: </span>{gdziePrzekroczone(przekroczone, os.szerokosc < 1160 ? 1 : 2)}</span>
        ) : null}
        {dodatek}
      </header>
      <svg
        className={css.wykres} width={os.szerokosc} height={wysokosc} role="img"
        aria-label={`${opis.nazwa}. ${opis.umowa} ${uzyte.map((s) => `${s.znak > 0 ? 'Największa wartość dodatnia' : 'Największa wartość ujemna'} ${zJednostka(s.szczyt.wartosc, opis.format)} w ${zJednostka(s.szczyt.x, 'polozenie')}`).join('. ') || 'Wszędzie zero'}.`}
      >
        {podzialki(zakres).map((v) => (
          <g key={v}>
            <line className={css.siatka} x1={lewy} x2={prawy} y1={py(v)} y2={py(v)} />
            <Podzialka tekst={podpisPodzialki(v, zakres.krok)} miejsce={lewy - 8} y={py(v) + 4} />
          </g>
        ))}
        {podpory.map((x) => <line key={x} className={css.siatka} x1={os.doPx(x)} x2={os.doPx(x)} y1={0} y2={wysokosc} />)}
        <g>
          <path className={css.wypelnienie} d={pole(dane.x, dane.max, dane.obwiednia ? dane.min : null, os.doPx, py)} />
          {przekroczone.map((p) => <path key={`${p.od}`} className={css.przekroczenie} d={sciezkaPrzekroczenia(p, os.doPx, py)} />)}
          <line className={css.zero} x1={lewy} x2={prawy} y1={py(0)} y2={py(0)} />
          {dane.przesunieta ? (
            <>
              <path className={css.przesunieta} d={linia(dane.x, dane.przesunieta.max, os.doPx, py)} />
              <path className={css.przesunieta} d={linia(dane.x, dane.przesunieta.min, os.doPx, py)} />
            </>
          ) : null}
          {uzyte.map((s) => s.granica ? (
            <path key={s.znak} className={css.granica} d={linia(dane.x, s.granica, os.doPx, (v) => py(v * s.znak))} />
          ) : null)}
          <path className={css.skutek} d={linia(dane.x, dane.max, os.doPx, py)} />
          {zMin ? <path className={css.skutek} d={linia(dane.x, dane.min, os.doPx, py)} /> : null}
          {przekroczone.map((p) => <path key={p.od} className={css.przekroczonySkutek} d={sciezkaSkutku(p, os.doPx, py)} />)}
          <path className={css.wOsi} d={sciezkaWOsi(dane, os.doPx, py)} />
        </g>
        <PodpisyGranicy dane={dane} uzyte={uzyte} os={os} py={py} wysokosc={wysokosc} zajete={nadPodporami} />
        <PodpisPrzesunietej dane={dane} uzyte={uzyte} os={os} py={py} />
        {nadPodporami.map((p) => <PodpisNadPodpora key={`${p.x}:${p.y}`} p={p} os={os} />)}
        {uzyte.map((s) => (s.znak < 0 && nadPodporami.length > 0 ? null : <Szczyt key={s.znak} strona={s} dane={dane} os={os} py={py} wysokosc={wysokosc} />))}
        <WartosciKursora dane={dane} zMin={zMin} uzyte={uzyte} os={os} py={py} wysokosc={wysokosc} />
      </svg>
    </section>
  );
});

function srodekPodpisuSzczytu({ znak, szczyt, granica }: Strona, py: Skala, wysokosc: number): number {
  const y = py(szczyt.wartosc);
  const kierunek = Math.sign(py(znak) - py(0));
  const yGranicy = granica ? py(wymagane(granica[szczyt.i], 'granica') * znak) : Number.NaN;
  const naZewnatrz = y + kierunek * 14;
  const zajete = Math.abs(yGranicy - naZewnatrz) < 11;
  const miesciSie = naZewnatrz > 7 && naZewnatrz < wysokosc - 5;

  return miesciSie && !zajete ? naZewnatrz : y - kierunek * 13;
}

/** Podpis największej wartości: na zewnątrz linii, a gdy tam nie ma miejsca albo biegnie granica, po stronie zera. */
function Szczyt({ strona, dane, os, py, wysokosc }: {
  strona: Strona; dane: DaneWykresu; os: OsX; py: Skala; wysokosc: number;
}) {
  const { opis } = dane;
  const { szczyt } = strona;
  const kursor = os.doPx(useXPrzekroju());
  const spoczynek = useSpoczynek();
  const [x, y] = [os.doPx(szczyt.x), py(szczyt.wartosc)];
  const tekst = liczba(szczyt.wartosc, opis.format);
  const szer = szerokoscTekstu(tekst, PISMO);
  const yTekstu = srodekPodpisuSzczytu(strona, py, wysokosc) + 4;
  const wBelce = (v: number) => Math.min(Math.max(v, os.doPx(0) + szer / 2 + 6), os.doPx(os.L) - szer / 2 - 6);
  // Podpis ustępuje miejsca linii kursora i liczbom przy niej, a gdy kursor stoi dokładnie w szczycie, one go zastępują.
  const zaKursorem = spoczynek ? 6 : 56;
  const nachodza = wBelce(x) + szer / 2 > kursor - 6 && wBelce(x) - szer / 2 < kursor + zaKursorem;
  const xTekstu = wBelce(!nachodza ? x : x - kursor > zaKursorem - 16 ? kursor + zaKursorem + 4 + szer / 2 : kursor - 8 - szer / 2);

  return (
    <g>
      <circle className={css.kropka} cx={x} cy={y} r={4} />
      {!spoczynek && Math.abs(x - kursor) < 1 ? null : <text className={css.szczyt} x={xTekstu} y={yTekstu} textAnchor="middle">{tekst}</text>}
    </g>
  );
}

/**
 * Liczba przy stałym odcinku granicy, w miejscu, którego nie przecina linia skutku. Nazwa stoi raz, na najdłuższym odcinku,
 * a prawie takiej samej liczby nie powtarzamy.
 */
function PodpisyGranicy({ dane, uzyte, os, py, wysokosc, zajete }: { dane: DaneWykresu; uzyte: readonly Strona[]; os: OsX; py: Skala; wysokosc: number; zajete: readonly PodpisPodpory[] }) {
  const { opis } = dane;
  const symetryczna = dane.granicaPlus === dane.granicaMinus && uzyte.length === 2;
  const podpisy: { x: number; y: number; tekst: string; wartosc: number }[] = [];

  const odcinki = uzyte
    .flatMap((s) => (s.granica ? staleOdcinki(dane.x, s.granica).map((o) => ({ ...s, o })) : []))
    .sort((a, b) => (b.o.do - b.o.od) - (a.o.do - a.o.od));

  for (const { znak, skutek, o } of odcinki) {
    const kierunek = Math.sign(py(znak) - py(0));
    const [od, doo] = [os.doPx(o.od), os.doPx(o.do)];
    const srodek = (o.od + o.do) / 2;

    // Ta sama nośność po obu stronach zera: podpis stoi tam, gdzie na tym odcinku jest większy skutek.
    if (symetryczna) {
      const [p, m] = [wartosciW(dane.x, dane.max, srodek).prawa, -wartosciW(dane.x, dane.min, srodek).prawa];

      if (znak > 0 !== p >= m) continue;
    }

    if (podpisy.some((p) => Math.abs(p.wartosc - o.wartosc) < 0.02 * o.wartosc)) continue;
    const y = py(o.wartosc * znak);
    const poza = y < 2 || y > wysokosc - 2;
    const yLinii = poza ? (kierunek < 0 ? -4 : wysokosc + 1) : y;
    const liczbowo = liczba(o.wartosc, opis.format);
    const strzalka = poza ? (kierunek < 0 ? '↑ ' : '↓ ') : '';

    const tekst = [...(podpisy.length && !poza ? [] : [`${strzalka}${opis.granica} ${liczbowo}`]), `${strzalka}${liczbowo}`]
      .find((t) => szerokoscTekstu(t, PISMO) + 12 <= doo - od);

    if (!tekst) continue;
    const szer = szerokoscTekstu(tekst, PISMO);

    const wolne = (x: number, yy: number) => {
      // Pod linią pisma są jeszcze ogonki liter.
      if (yy < 6 || yy > wysokosc - 8) return false;

      if (zajete.some((p) => Math.abs(p.x + p.szer / 2 - x) < (p.szer + szer) / 2 + 8 && Math.abs(p.y - yy) < 16)) return false;

      if (uzyte.some((s) => Math.abs(os.doPx(s.szczyt.x) - x) < szer / 2 + 50 && (Math.abs(py(s.szczyt.wartosc) - yy) < 22 || Math.abs(srodekPodpisuSzczytu(s, py, wysokosc) - yy) < PISMO + 2))) return false;

      for (let k = 0; k <= 4; k++) {
        const v = wartosciW(dane.x, skutek, os.doX(x - szer / 2 + (szer * k) / 4)).prawa;

        if (Math.abs(py(v) - yy) < 10) return false;
      }

      return true;
    };

    const miejsca = [doo - szer / 2 - 6, od + szer / 2 + 6, (od + doo) / 2]
      .flatMap((x) => [yLinii + kierunek * 9, yLinii - kierunek * 9].map((yy) => ({ x, y: yy })));

    const miejsce = miejsca.find((m) => wolne(m.x, m.y));

    if (miejsce) podpisy.push({ ...miejsce, tekst, wartosc: o.wartosc });
  }

  // Nośność przy kierunku, który zmienia się wzdłuż belki, ma mało stałych odcinków. Podpis bez liczby mówi wtedy tylko, co to za linia.
  const nazwana = podpisy.some((p) => p.tekst.includes(opis.granica));
  const zmienna = nazwana || (odcinki.length > 0 && opis.granica === WIELKOSCI[dane.wielkosc].granica) ? undefined : uzyte.find((s) => s.granica);

  if (zmienna?.granica) {
    const { granica, znak } = zmienna;
    const szer = szerokoscTekstu(opis.granica, PISMO);
    const kierunek = Math.sign(py(zmienna.znak) - py(0));

    const naLinii = (x: number, y: number) => [0, 0.25, 0.5, 0.75, 1].some((u) => {
      const xw = os.doX(x - szer / 2 + szer * u);

      return [dane.max, dane.min].some((t) => Math.abs(py(wartosciW(dane.x, t, xw).prawa) - y) < 10) || Math.abs(py(wartosciW(dane.x, granica, xw).prawa * znak) - y) < 8;
    });

    const miejsce = [0.8, 0.2, 0.5, 0.65, 0.35].map((u) => Math.min(Math.max(os.doPx(u * os.L), os.doPx(0) + szer / 2 + 4), os.doPx(os.L) - szer / 2 - 4))
      .flatMap((x) => [11, -11].map((d) => ({ x, y: py(wartosciW(dane.x, granica, os.doX(x)).prawa * znak) + kierunek * d })))
      .find((m) => m.y > 6 && m.y < wysokosc - 8 && !naLinii(m.x, m.y) && !podpisy.some((p) => Math.abs(p.x - m.x) < szer / 2 + 30 && Math.abs(p.y - m.y) < 16) && !uzyte.some(({ szczyt }) => Math.abs(os.doPx(szczyt.x) - m.x) < szer / 2 + 30 && Math.abs(py(szczyt.wartosc) - m.y) < 22));

    if (miejsce) podpisy.push({ ...miejsce, tekst: opis.granica, wartosc: 0 });
  }

  return podpisy.map((p) => <PodpisGranicy key={`${p.x}:${p.y}`} {...p} os={os} />);
}

/** Moment w osi podpory i ten, na który wymiaruje się belkę. Ustępują liczbom przy kursorze tak jak podpis nośności. */
function PodpisNadPodpora({ p: { x, y, szer, nazwa, liczba: wartosc, glowny }, os }: { p: PodpisPodpory; os: OsX }) {
  const kursor = os.doPx(useXPrzekroju());
  const spoczynek = useSpoczynek();

  if (!spoczynek && x + szer > kursor - 4 && x < kursor + 56) return null;

  return (
    <g>
      {/* Obok szczytu biegnie zwykle linia nośności, a przekreślonej liczby nie da się przeczytać. */}
      <rect className={css.plytka} x={x - 3} y={y - 8} width={szer + 4} height={16} />
      <text className={css.podpisGranicy} x={x} y={y + 4}>{nazwa} <tspan className={glowny ? css.glowna : undefined}>{wartosc}</tspan></text>
    </g>
  );
}

/** Znika, gdy w tym samym miejscu stoi liczba przy kursorze. */
function PodpisGranicy({ x, y, tekst, os }: { x: number; y: number; tekst: string; os: OsX }) {
  const kursor = os.doPx(useXPrzekroju());
  const spoczynek = useSpoczynek();
  const pol = szerokoscTekstu(tekst, PISMO) / 2;

  if (!spoczynek && x + pol > kursor - 4 && x - pol < kursor + 56) return null;

  return <text className={css.podpisGranicy} x={x} y={y + 4} textAnchor="middle">{tekst}</text>;
}

/** Podpis stoi po zewnętrznej stronie przesuniętej obwiedni, wzdłuż pierwszego odcinka, na którym linia jest prawie prosta. */
function PodpisPrzesunietej({ dane: { x, przesunieta }, uzyte, os, py }: { dane: DaneWykresu; uzyte: readonly Strona[]; os: OsX; py: Skala }) {
  const [strona] = uzyte.toSorted((a, b) => Math.abs(b.szczyt.wartosc) - Math.abs(a.szczyt.wartosc));

  if (!przesunieta || !strona) return null;
  const y = strona.znak > 0 ? przesunieta.max : przesunieta.min;
  const szer = szerokoscTekstu('przesunięta o al', PISMO);
  const odcinek = prostyOdcinek(Array.from(x, (v, i) => [os.doPx(v), py(wymagane(y[i], 'rzędna'))] as const), szer + 8);

  if (!odcinek) return null;
  const [[x1, y1], [x2, y2]] = odcinek;
  const kat = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

  return (
    <text
      className={css.podpisGranicy} textAnchor="middle" dy={py(strona.znak) > py(0) ? 15 : -7}
      transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${kat})`}
    >
      przesunięta o a<tspan dy={2.5} className="indeks">l</tspan>
    </text>
  );
}

/** Kropki i liczby na liniach we wskazanym miejscu. Jedyna część wykresu, która zmienia się z x. */
function WartosciKursora({ dane, zMin, uzyte, os, py, wysokosc }: {
  dane: DaneWykresu; zMin: boolean; uzyte: readonly Strona[]; os: OsX; py: Skala; wysokosc: number;
}) {
  const x = useXPrzekroju();
  const spoczynek = useSpoczynek();
  const { opis } = dane;
  const wynik = useAnaliza();
  const zBoku = useRzut() === 'boku';

  if (spoczynek) return null;
  const px = os.doPx(x);
  const odczyty: { klucz: string; tekst: string; punkty: number[]; glowny: boolean; uklad: ReturnType<typeof ukladWMiejscu> }[] = [];
  /** Przy liczbie z obwiedni od razu widać, w którym układzie obciążeń powstała. */
  const sila = dane.obwiednia && zBoku && wynik.ok && (dane.wielkosc === 'M' || dane.wielkosc === 'V') ? dane.wielkosc : null;

  const dodaj = (klucz: string, y: Tablica, znak: 1 | -1, glowny: boolean) => {
    const { lewa, prawa } = wartosciW(dane.x, y, x);

    if (!Number.isFinite(lewa) || !Number.isFinite(prawa)) return;
    const [a, b] = [liczba(lewa * znak, opis.format), liczba(prawa * znak, opis.format)];
    const skok = a !== liczba(prawa * znak, opis.format);
    odczyty.push({
      klucz, glowny, uklad: glowny && sila && wynik.ok ? ukladWMiejscu(wynik.model, sila, x, klucz === 'max' ? 1 : -1) : null,
      // W miejscu skoku są dwie wartości: tuż przed nim i tuż za nim.
      tekst: skok ? `${a} | ${b}` : b,
      punkty: skok ? [py(lewa * znak), py(prawa * znak)] : [py(prawa * znak)],
    });
  };

  dodaj('max', dane.max, 1, true);

  if (zMin) {
    const przed = odczyty.at(-1)?.tekst;
    dodaj('min', dane.min, 1, true);

    if (odczyty.length > 1 && wymagane(odczyty.at(-1), 'odczyt').tekst === przed) odczyty.pop();
  }

  for (const s of uzyte) {
    if (!s.granica || (uzyte.length > 1 && wartosciW(dane.x, s.skutek, x).prawa * s.znak <= 0)) continue;
    dodaj(`granica${s.znak}`, s.granica, s.znak, false);
  }

  const wOknie = odczyty.filter((o) => o.punkty.some((y) => y > -2 && y < wysokosc + 2));
  const srednia = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  const y = rozsun(wOknie.map((o) => ({ srodek: srednia(o.punkty), rozmiar: PLYTKA.wysokosc, waga: o.glowny ? 4 : 1 })), 1, wysokosc - 1, 1);
  const liczby = wOknie.map((o) => szerokoscTekstu(o.tekst, PISMO) + 10);
  const szerokosci = wOknie.map((o, i) => wymagane(liczby[i], 'liczba') + (o.uklad ? szerokoscUkladu(o.uklad) + 6 : 0));
  const poPrawej = px + 8 + Math.max(...szerokosci, 0) < os.szerokosc;

  return (
    <g pointerEvents="none">
      {wOknie.map((o, i) => {
        const szer = wymagane(szerokosci[i], 'szerokość');
        const lewa = poPrawej ? px + 8 : px - 8 - szer;

        return (
          <g key={o.klucz}>
            {o.punkty.map((yp) => (
              <circle key={yp} className={o.glowny ? css.kropka : `${css.kropka} ${css.kropkaGranicy}`} cx={px} cy={yp} r={o.glowny ? 4 : 3} />
            ))}
            <rect className={css.plytka} x={lewa} y={wymagane(y[i], 'rzędna') - PLYTKA.wysokosc / 2} width={szer} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
            <text className={o.glowny ? css.odczyt : css.odczytGranicy} x={lewa + wymagane(liczby[i], 'liczba') / 2} y={wymagane(y[i], 'rzędna') + 4.5} textAnchor="middle">{o.tekst}</text>
            {o.uklad ? <SchematUkladu przesla={o.uklad} x={lewa + wymagane(liczby[i], 'liczba')} y={wymagane(y[i], 'rzędna')} /> : null}
          </g>
        );
      })}
    </g>
  );
}

/** @param najwyzej tyle odcinków mieści się obok tytułu */
const gdziePrzekroczone = (odcinki: readonly Przekroczenie[], najwyzej: number): string => (odcinki.length > najwyzej
  ? `w ${odcinki.length} miejscach`
  : odcinki.map((o) => `${liczba(o.od, 'polozenie')}–${zJednostka(o.do, 'polozenie')}`).join(' i '));

/** Najszersza cyfra podziałki, px. */
const SZER_CYFRY = 7;

/** Liczba kończy się przy osi. Gdy jest dłuższa niż miejsce obok, zaczyna się od brzegu i wchodzi na wykres, zamiast tracić początek. */
function Podzialka({ tekst, miejsce, y }: { tekst: string; miejsce: number; y: number }) {
  const zaDluga = tekst.length * SZER_CYFRY > miejsce;

  return <text className={css.podzialka} x={zaDluga ? 2 : miejsce} y={y} textAnchor={zaDluga ? 'start' : 'end'}>{tekst}</text>;
}
