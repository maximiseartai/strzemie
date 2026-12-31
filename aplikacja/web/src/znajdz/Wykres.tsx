/**
 * Chmura dobrych belek: w poziomie wysokość, w pionie koszt albo masa stali. Każdy punkt to jeden przekrój z najlepszym zbrojeniem, jakie
 * w nim wystarcza. Po chmurze jeździ się wskaźnikiem albo strzałkami, a różową kreską przycina się wysokość.
 */
import { useMemo, useState, type KeyboardEvent } from 'react';
import { ladnaLiczba, podzialki, type Zakres } from '../wykresy/skala.ts';
import { zapis } from '../format.ts';
import { gest, gestWBok } from '../ui/gest.ts';
import { NAJWYZSZA, SZEROKOSCI, WYSOKOSCI } from '@strzemie/edycja/znajdz/siatka';
import { ocenaWariantu } from './praca.ts';
import { RysunekPrzekroju } from './RysunekPrzekroju.tsx';
import { klasa, wartosc, wymiary } from './slowa.ts';
import { ogranicz, useZnajdz, type Kryterium, type Ograniczenia, type Wskazany } from './stan.ts';
import { klucz, type Punkt } from '@strzemie/edycja/znajdz/wybor';
import { useRozmiar } from '../ui/rozmiar.ts';
import { najechanie } from '../gest/najechanie.ts';
import { useCiagniecie, type Ruch } from '../gest/useCiagniecie.ts';
import css from './wykres.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

const BRZEG = { lewy: 56, prawy: 16, gora: 40, dol: 48 } as const;
const NAJNIZSZA = wymagane(WYSOKOSCI[0], 'wysokość');
const KROK = 50;
/** Dalej niż tyle od punktu kursor niczego nie wskazuje, px. */
const ZASIEG = 28;
const SKALA_RYSUNKU = 0.12;
/** Tyle miejsca zajmuje tytuł osi pionowej, px. */
const TYTUL_OSI = 168;

/** Ładne liczby na osi. Poprzedni zakres zostaje, dopóki dane go wypełniają co najmniej w połowie, więc podziałka nie skacze przy ciąganiu. */
export function osWartosci(poprzedni: Zakres | null, wartosci: readonly number[]): Zakres {
  if (wartosci.length === 0) return poprzedni ?? { min: 0, max: 1000, krok: 500 };
  const [min, max] = [Math.min(...wartosci), Math.max(...wartosci)];
  const krok = ladnaLiczba(Math.max(max - min, 1) / 5);
  const nowy = { min: Math.floor(min / krok) * krok, max: Math.ceil(max / krok) * krok, krok };
  const zostaje = poprzedni && min >= poprzedni.min && max <= poprzedni.max && nowy.max - nowy.min >= (poprzedni.max - poprzedni.min) / 2;
  return zostaje ? poprzedni : nowy;
}

interface Props {
  punkty: readonly Punkt[];
  /** Czy belka mieści się w ograniczeniach i silnik jej nie odrzucił. Pozostałe zostają szare i nie da się ich wybrać. */
  dostepna: (p: Punkt) => boolean;
  kryterium: Kryterium;
  ograniczenia: Ograniczenia;
  /** Czy koszt jest liczony z cen, których nikt nie zmienił. */
  przykladowe: boolean;
  brzeg: readonly Punkt[];
  wybrany: Punkt | null;
}

/** Dokładna wartość z wykazu stali, gdy silnik już sprawdził tę belkę, a przedtem szacunek przeglądu. */
function ile(p: Punkt, kryterium: Kryterium): { slownie: string; liczba: string } {
  const o = ocenaWariantu(p.wariant);
  const y = o ? (kryterium === 'stal' ? o.stal : o.koszt) : p.y;
  return { slownie: `${o ? '' : 'około '}${wartosc(y, kryterium)}`, liczba: zapis(y, 0) };
}

const kropki = (t: readonly { x: number; y: number }[]): string => t.map(({ x, y }) => `M${zKropka(x)} ${zKropka(y)}h.01`).join('');
const wskaz = (p: Punkt): void => useZnajdz.setState({ wskazany: klucz(p) });

const PRZED_POMIAREM = { szer: 800, wys: 480 };

type Wskazujacy = Pick<Ruch, 'clientX' | 'clientY' | 'pointerType'>;

export default function Wykres({ punkty, dostepna, kryterium, ograniczenia, przykladowe, brzeg, wybrany }: Props) {
  const [podlacz, { szer: w, wys: h }, ref] = useRozmiar(PRZED_POMIAREM);
  const [zakresy, ustawZakresy] = useState<Partial<Record<Kryterium, Zakres>>>({});
  const zakres = useMemo(() => osWartosci(zakresy[kryterium] ?? null, punkty.map((p) => p.y)), [punkty, kryterium, zakresy]);
  if (zakresy[kryterium] !== zakres) ustawZakresy({ ...zakresy, [kryterium]: zakres });
  const [podKursorem, najedz] = useState<Wskazany | null>(null);
  const [ciagnieta, ciagnij] = useState<number | null>(null);

  const pasmo = (w - BRZEG.lewy - BRZEG.prawy) / WYSOKOSCI.length;
  const dol = h - BRZEG.dol;
  const px = (wys: number): number => BRZEG.lewy + ((wys - NAJNIZSZA) / KROK + 0.5) * pasmo;
  const py = (v: number): number => dol - ((v - zakres.min) / (zakres.max - zakres.min)) * (dol - BRZEG.gora);
  const miejsce = (p: Punkt) => ({ x: px(p.h) + (((p.b - wymagane(SZEROKOSCI[0], 'szerokość')) / KROK + 0.5) / SZEROKOSCI.length - 0.5) * pasmo * 0.86, y: py(p.y) });

  const rozmiar = [w, h, zakres] as const;
  const naEkranie = useMemo(() => punkty.map((p) => ({ p, ...miejsce(p), widoczny: dostepna(p) })), [punkty, dostepna, ...rozmiar]);
  const [wZakresie, odciete] = useMemo(() => [kropki(naEkranie.filter((q) => q.widoczny)), kropki(naEkranie.filter((q) => !q.widoczny))], [naEkranie]);
  const srednica = Math.max(4, Math.min(7, pasmo / 9));

  const najblizszy = (e: Wskazujacy): Punkt | null => {
    const r = wymagane(ref.current, 'element strony').getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let naj: Punkt | null = null;
    let odleglosc = e.pointerType === 'touch' ? Infinity : ZASIEG ** 2;
    for (const q of naEkranie) {
      const d = (q.x - x) ** 2 + (q.y - y) ** 2;
      if (q.widoczny && d < odleglosc) [naj, odleglosc] = [q.p, d];
    }
    return naj;
  };

  const przesun = (e: Wskazujacy) => najedz(((p) => p && klucz(p))(najblizszy(e)));

  /** W lewo i w prawo na najlepszą belkę innej wysokości, w górę i w dół po belkach tej samej. */
  const klawisz = (e: KeyboardEvent) => {
    const widoczne = naEkranie.filter((q) => q.widoczny).map((q) => q.p).sort((a, b) => a.h - b.h || a.y - b.y);
    if (!wybrany || widoczne.length === 0) return;
    const najlepszeWKolumnie = widoczne.filter((p, i) => widoczne[i - 1]?.h !== p.h);
    const kolumna = widoczne.filter((p) => p.h === wybrany.h);
    const [t, i, krok] = e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? [najlepszeWKolumnie, najlepszeWKolumnie.findIndex((p) => p.h === wybrany.h), e.key === 'ArrowRight' ? 1 : -1]
      : e.key === 'ArrowUp' || e.key === 'ArrowDown' ? [kolumna, kolumna.findIndex((p) => klucz(p) === klucz(wybrany)), e.key === 'ArrowUp' ? 1 : -1]
        : e.key === 'Home' ? [najlepszeWKolumnie, 0, 0] : e.key === 'End' ? [najlepszeWKolumnie, najlepszeWKolumnie.length - 1, 0] : [[], 0, 0];
    if (t.length === 0) return;
    e.preventDefault();
    wskaz(wymagane(t[Math.min(Math.max(i + krok, 0), t.length - 1)], 'wartość'));
  };

  const pod = podKursorem === null ? null : naEkranie.find((q) => klucz(q.p) === podKursorem && q.widoczny) ?? null;
  // Szukamy jej w bieżącej chmurze, bo wybór ustala się chwilę po niej i ma jeszcze stare współrzędne.
  const zaznaczony = (wybrany && naEkranie.find((q) => q.widoczny && klucz(q.p) === klucz(wybrany))) ?? null;
  const linia = ciagnieta ?? px(ograniczenia.h + KROK / 2);

  const wysokoscPod = (x: number): number => {
    const i = Math.round((x - BRZEG.lewy) / pasmo) - 1;
    return wymagane(WYSOKOSCI[Math.min(Math.max(i, 0), WYSOKOSCI.length - 1)], 'wysokość');
  };

  const wybieranie = useCiagniecie<HTMLDivElement>({
    zacznij: (e) => {
      przesun(e);

      return () => najedz(null);
    },
    rusz: przesun,
    pusc: (e) => {
      const p = najblizszy(e);

      if (p) wskaz(p);

      if (e.pointerType === 'touch') najedz(null);
    },
  });

  const granica = useCiagniecie<HTMLDivElement>({
    zacznij: () => {
      const { h: przedtem } = ograniczenia;
      najedz(null);

      return () => {
        ciagnij(null);
        ogranicz({ h: przedtem });
      };
    },
    rusz: (e) => {
      const x = Math.min(Math.max(e.clientX - wymagane(ref.current, 'element strony').getBoundingClientRect().left, BRZEG.lewy + pasmo), w - BRZEG.prawy);
      ciagnij(x);
      ogranicz({ h: wysokoscPod(x) });
    },
    pusc: () => ciagnij(null),
  });

  const klawiszLinii = (e: KeyboardEvent) => {
    const nowa = { ArrowLeft: ograniczenia.h - KROK, ArrowDown: ograniczenia.h - KROK, ArrowRight: ograniczenia.h + KROK, ArrowUp: ograniczenia.h + KROK, Home: NAJNIZSZA, End: NAJWYZSZA }[e.key];
    if (nowa === undefined) return;
    e.preventDefault();
    ogranicz({ h: Math.min(Math.max(nowa, NAJNIZSZA), NAJWYZSZA) });
  };

  return (
    <div ref={podlacz} className={css.wykres}>
      <svg width={w} height={h} role="img" aria-label={opis(brzeg, kryterium)}>
        {podzialki(zakres).map((v) => (
          <g key={v}>
            <line className={css.siatka} x1={BRZEG.lewy} x2={w - BRZEG.prawy} y1={py(v)} y2={py(v)} />
            <text x={BRZEG.lewy - 8} y={py(v) + 4} textAnchor="end">{zapis(v, 0)}</text>
          </g>
        ))}
        {WYSOKOSCI.filter((wys) => wys % (pasmo < 32 ? 200 : 100) === 0).map((wys) => <text key={wys} x={px(wys)} y={dol + 20} textAnchor="middle">{wys}</text>)}
        <text x={0} y={16}>{kryterium === 'stal' ? 'Stal w kg' : `Koszt w zł${przykladowe ? ', ceny przykładowe' : ''}`}</text>
        <text x={w - BRZEG.prawy} y={h - 6} textAnchor="end">Wysokość belki w mm</text>
        <path className={css.odciete} d={odciete} strokeWidth={srednica} />
        <path className={css.dobre} d={wZakresie} strokeWidth={srednica} />
        <polyline className={css.brzeg} points={brzeg.map((p) => { const { x, y } = miejsce(p); return `${x},${y}`; }).join(' ')} />
        <path className={css.najlepsze} d={kropki(brzeg.map(miejsce))} strokeWidth={srednica + 3} />
        {pasmo < 32 ? null : brzeg.map((p) => { const { x, y } = miejsce(p); return <text key={klucz(p)} className={css.wartosc} x={x} y={y + 20} textAnchor="middle">{ile(p, kryterium).liczba}</text>; })}
        {pod ? <circle className={css.pod} cx={pod.x} cy={pod.y} r={srednica / 2 + 3} /> : null}
        {zaznaczony ? <circle className={css.wybrany} cx={zaznaczony.x} cy={zaznaczony.y} r={srednica / 2 + 4} /> : null}
      </svg>
      <div
        ref={gestWBok} className={css.pole} role="slider" tabIndex={0} aria-label="Belka na wykresie" aria-valuemin={NAJNIZSZA} aria-valuemax={NAJWYZSZA} aria-valuenow={wybrany?.h ?? NAJNIZSZA}
        aria-valuetext={wybrany ? `${wymiary(wybrany)}, ${klasa(wybrany.fck)}, ${ile(wybrany, kryterium).slownie}` : 'żadna'}
        onKeyDown={klawisz} {...najechanie(przesun, () => najedz(null))} onPointerDown={wybieranie.onPointerDown}
      />
      <div
        ref={gest} className={css.granica} role="slider" tabIndex={0} aria-label="Nie wyższa niż" aria-orientation="horizontal"
        aria-valuemin={NAJNIZSZA} aria-valuemax={NAJWYZSZA} aria-valuenow={ograniczenia.h} aria-valuetext={`${ograniczenia.h} mm`}
        data-wreku={ciagnieta !== null || undefined} style={{ transform: `translateX(${linia}px)`, top: BRZEG.gora - 8, bottom: BRZEG.dol }}
        onKeyDown={klawiszLinii} onPointerDown={granica.onPointerDown}
      />
      {/* Z lewej stoi tytuł osi, więc blisko niego podpis przechodzi na drugą stronę kreski. */}
      <span className={css.podpisGranicy} style={linia > 320 || linia > w / 2 ? { right: w - linia } : { left: Math.max(linia, TYTUL_OSI) }}>najwyżej {ograniczenia.h} mm</span>
      {pod ? (
        <div className={css.dymek} style={{ left: pod.x, top: pod.y }} data-lewo={pod.x > w - 240 || undefined} data-dol={pod.y < 140 || undefined} aria-hidden>
          <RysunekPrzekroju belka={pod.p.wariant.belka} skala={SKALA_RYSUNKU} />
          <div>
            <b>{wymiary(pod.p)}</b>
            <span>{klasa(pod.p.fck)}, {pod.p.wariant.belka.nDol}⌀{pod.p.wariant.belka.fiDol}</span>
            <span>{ile(pod.p, kryterium).slownie}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function opis(brzeg: readonly Punkt[], kryterium: Kryterium): string {
  const [pierwszy, ostatni] = [brzeg[0], brzeg.at(-1)];
  if (!pierwszy || !ostatni) return 'Wykres dobrych belek jest pusty.';
  const co = (p: Punkt): string => `${p.h} mm wysokości i ${ile(p, kryterium).slownie}${kryterium === 'stal' ? ' stali' : ''}`;
  return `Dobre belki. Najniższa ma ${co(pierwszy)}, a ${kryterium === 'stal' ? 'najlżej zbrojona' : 'najtańsza'} ${co(ostatni)}.`;
}
