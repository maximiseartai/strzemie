/**
 * Próba słupa: wszystkie siły rosną od zera. Słup wygina się coraz szybciej, a na krzywej nośności punkt odchodzi od prostej, bo drugi rząd rośnie szybciej
 * niż siła. Suwak, przystanki i przycisk są te same co w próbie belki.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Pause, RotateCcw, Weight } from 'lucide-react';
import { ocenaZestawow, skalujZestaw, zapasSlupa } from '@strzemie/silnik';
import { liczba, wykorzystanie, zJednostka } from '../format.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakPekniecia, ZnakUgiecia, type Znak } from '../ui/znaki.tsx';
import { ksztalt } from './ksztalt.ts';
import { useKierunek, WyborKierunku } from './Nosnosc.tsx';
import { useRozmiar } from './rozmiar.ts';
import { Slup3D } from './Slup3D.tsx';
import { useSlup, type PropsWidoku } from './useSlup.ts';
import { naGranicy, naWykresie, type PoliczonySlup } from './wynik.ts';
import { WykresMN } from './WykresMN.tsx';
import css from './slup.module.css';
import cssProby from './proba.module.css';
import cssDrogi from '../proba/droga.module.css';

/** Tyle osi zajmuje droga do końca nośności, gdy wyboczenie leży dużo dalej. Reszta osi jest kropkowana i ma własną podziałkę. */
const DO_KONCA = 0.62;
/** Droga na wykresie kończy się tuż za krzywą, bo dalej punkt i tak wyszedłby poza rysunek. */
const ZA_KRZYWA = 1.35;
const KROKI = 80;
const CZAS_MS = 4500;

export default function Proba() {
  const widok = useSlup()?.widok;
  const granica = useMemo(() => (widok ? zapasSlupa({ ...widok.w.s.dane, zestawy: [widok.w.s.dane.zestawy[widok.nr]!] }).mnoznik : 0), [widok?.w.s.dane, widok?.nr]);
  if (!widok) return null;
  if (!Number.isFinite(granica)) return <Pusto>Bez sił nie ma czego dokładać.</Pusto>;
  return <Stanowisko {...widok} granica={granica} />;
}

/** Oś obciążenia od zera do wyboczenia. Obie części są równe na swojej długości, a napisy podają prawdziwe procenty. */
function podzialka(granica: number, koniec: number): { naOs: (k: number) => number; zOsi: (t: number) => number } {
  const zgiecie = granica / koniec < DO_KONCA && granica > 0 ? DO_KONCA : granica / koniec;
  return {
    naOs: (k) => (k <= granica ? (k / granica) * zgiecie : zgiecie + ((k - granica) / (koniec - granica)) * (1 - zgiecie)),
    zOsi: (t) => (t <= zgiecie ? (t / zgiecie) * granica : granica + ((t - zgiecie) / (1 - zgiecie)) * (koniec - granica)),
  };
}

function Stanowisko({ w, nr, sam, telefon, granica }: PropsWidoku & { granica: number }) {
  const kierunek = useKierunek(w, nr);
  const { krytyczny } = useMemo(() => ksztalt(w.s, nr), [w.s, nr]);
  // Bardzo smukły słup wybacza się, zanim skończy się jego przekrój.
  const koniec = Math.max(krytyczny ?? 0, ZA_KRZYWA * granica, 1.15);
  const os_ = useMemo(() => podzialka(granica, koniec), [granica, koniec]);
  const [k, ustaw] = useState(0);
  const [gra, ustawGra] = useState(false);
  const mnoznik = Math.min(k, koniec);
  const przy = useMemo(() => { const ocen = ocenaZestawow(w.s.dane); return (m: number) => ocen(skalujZestaw(w.s.dane.zestawy[nr]!, m)); }, [w.s.dane, nr]);
  const teraz = useMemo(() => przy(mnoznik), [przy, mnoznik]);
  const punkt = naWykresie(teraz, kierunek);
  const droga = useMemo(() => {
    const p = Array.from({ length: KROKI + 1 }, (_, i) => naWykresie(przy((Math.min(koniec, ZA_KRZYWA * granica) * i) / KROKI), kierunek));
    const ostatni = p.at(-1)!;
    return { bezDrugiego: [{ M: 0, N: 0 }, { M: ostatni.M0, N: ostatni.N }], zDrugim: p.filter((q) => Number.isFinite(q.MEd)).map((q) => ({ M: q.MEd, N: q.N })) };
  }, [przy, kierunek, koniec, granica]);

  useEffect(() => {
    if (!gra) return;
    let klatka = 0;
    const [od, start] = [k >= granica ? 0 : k, performance.now()];
    const krok = (t: number) => {
      const u = Math.min((t - start) / (CZAS_MS * Math.max(1 - od / granica, 0.1)), 1);
      ustaw(od + (granica - od) * u);
      if (u < 1) klatka = requestAnimationFrame(krok);
      else ustawGra(false);
    };
    klatka = requestAnimationFrame(krok);
    return () => cancelAnimationFrame(klatka);
  }, [gra]);
  const prowadz = (m: number) => { ustawGra(false); ustaw(Math.min(Math.max(m, 0), koniec)); };
  const wyczerpany = mnoznik >= granica * (1 - 1e-6);
  const [refW, wykres] = useRozmiar<HTMLDivElement>();
  const [refO, os] = useRozmiar<HTMLDivElement>();

  const przystanki: Przystanek[] = [{ nazwa: 'Koniec nośności', mnoznik: granica, znak: ZnakPekniecia }, ...(krytyczny !== null ? [{ nazwa: 'Wyboczenie', mnoznik: krytyczny, znak: ZnakUgiecia }] : [])];
  return (
    <div className={cssProby.proba}>
      <div className={css.trojwymiar}>
        <Slup3D w={w} nr={nr} sam={sam} telefon={telefon} proba={{ k: mnoznik, z: teraz }} />
        <section className={`${css.wykres} ${cssProby.wykres}`} aria-label="Droga na krzywej nośności">
          <div className={css.naglowek}><h2>Nośność</h2><WyborKierunku w={w} nr={nr} kierunek={kierunek} /></div>
          <div ref={refW} className={css.poleWykresu}>
            {wykres.szer > 0 && wykres.wys > 0 ? <WykresMN w={w} nr={nr} kierunek={kierunek} szer={wykres.szer} wys={wykres.wys} waski={wykres.szer < 380} onPrzesun={null} droga={{ ...droga, teraz: { M0: punkt.M0, MEd: punkt.MEd, N: punkt.N, zle: wyczerpany, poza: mnoznik > ZA_KRZYWA * granica } }} /> : null}
          </div>
        </section>
      </div>
      <section className={cssProby.sterowanie} aria-label="Obciążenie">
        <div className={cssProby.stan}>
          <Przycisk znak={gra ? Pause : wyczerpany ? RotateCcw : Weight} wariant="glowny" onClick={() => { if (mniejRuchu()) prowadz(wyczerpany ? 0 : granica); else if (gra) ustawGra(false); else { if (wyczerpany) ustaw(0); ustawGra(true); } }}>{gra ? 'Zatrzymaj' : wyczerpany ? 'Od początku' : 'Dokładaj obciążenie'}</Przycisk>
          <div><p><b>{mnoznik < 1e-6 ? 'Słup bez obciążenia' : `${zJednostka(100 * mnoznik, 'procent')} sił, N ${zJednostka(punkt.N, 'sila')}`}</b></p><p data-zle={wyczerpany || undefined}>{zdanie(w, nr, kierunek, mnoznik, granica, krytyczny, punkt)}</p></div>
        </div>
        <div ref={refO}>{os.szer > 0 ? <Os szer={os.szer} k={mnoznik} koniec={koniec} granica={granica} skala={os_} przystanki={przystanki} onProwadz={prowadz} opis={`${zJednostka(100 * mnoznik, 'procent')} sił${wyczerpany ? ', nośność wyczerpana' : ''}`} /> : null}</div>
      </section>
    </div>
  );
}

function zdanie(w: PoliczonySlup, nr: number, kierunek: ReturnType<typeof useKierunek>, k: number, granica: number, krytyczny: number | null, p: ReturnType<typeof naWykresie>): string {
  if (k < 1e-6) return 'Słup jest prosty, na ile pozwala budowa.';
  if (krytyczny !== null && k >= krytyczny * 0.999) return 'Słup się wybacza: wygina się coraz bardziej, choć siła już nie rośnie.';
  if (k > granica * 1.01) return `Przekrój już się wyczerpał. Dalej słup wygina się tylko w rachunku sprężystym${krytyczny === null ? '' : `, aż do wyboczenia przy ${wykorzystanie(krytyczny)} sił`}.`;
  if (k >= granica * (1 - 1e-6)) {
    const stan = naGranicy(w, w.s.wynik.zestawy[nr]!, kierunek, p.N, p.MEd >= 0 ? 1 : -1);
    const jak = !stan ? 'Siła jest za duża dla betonu i prętów.' : stan.opis.epsStali > w.s.dane.stal.fyk / w.e.parametry.gammaS / w.s.dane.stal.Es ? 'Pręty płyną, a potem kruszy się beton.' : 'Beton się kruszy, zanim pręty popłyną.';
    return krytyczny === null ? jak : `${jak} Sprężyście słup wyboczyłby się dopiero przy ${wykorzystanie(krytyczny)} sił.`;
  }
  const [a, b] = [Math.abs(p.M0), Math.abs(p.MEd)];
  return b - a < 0.05 ? `Moment ${zJednostka(b, 'moment')}.` : `Moment z obciążeń ${liczba(a, 'moment')} rośnie do ${zJednostka(b, 'moment')}.`;
}

// ---------------------------------------------------------------- oś obciążenia

interface Przystanek { nazwa: string; mnoznik: number; znak: Znak }
const [GALKA, ODSTEP, POZA_NAZWA] = [8, 8, 46] as const;
const WPISANE = '100% to tyle, ile wpisano';
const naNapis = (t: string): number => Math.ceil(szerokoscTekstu(t, PISMO)) + (t.includes('%') ? 5 : 0);

/** Wygląda i działa jak oś obciążenia belki. */
function Os({ szer, k, koniec, granica, skala, przystanki, onProwadz, opis }: { szer: number; k: number; koniec: number; granica: number; skala: ReturnType<typeof podzialka>; przystanki: readonly Przystanek[]; onProwadz: (m: number) => void; opis: string }) {
  const px = (m: number) => GALKA + Math.min(skala.naOs(m), 1) * (szer - 2 * GALKA);
  const suwak = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { suwak.current!.value = String(100 * skala.naOs(k)); }, [k, skala]);
  const rozmiary = przystanki.map((p) => POZA_NAZWA + naNapis(p.nazwa));
  const srodki = rozsun(przystanki.map((p, i) => ({ srodek: px(p.mnoznik), rozmiar: rozmiary[i]! })), 0, szer, ODSTEP);
  const napisy = [{ t: '0%', x: px(0), waga: 1 }, { t: WPISANE, x: px(1), waga: 1e6 }, { t: zJednostka(100 * granica, 'procent'), x: px(granica), waga: 1 }, ...przystanki.filter((p) => p.mnoznik !== granica).map((p) => ({ t: zJednostka(100 * p.mnoznik, 'procent'), x: px(p.mnoznik), waga: 1 }))].map((n) => ({ ...n, srodek: n.x, rozmiar: naNapis(n.t) + (n.t === WPISANE ? POZA_NAZWA : 0) }));
  const pod = rozsun(napisy, 0, szer, ODSTEP);
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.1 : 0.01;
    const cel = ({ ArrowRight: k + krok, ArrowUp: k + krok, ArrowLeft: k - krok, ArrowDown: k - krok, Home: 0, End: koniec, PageUp: przystanki.find((p) => p.mnoznik > k + 1e-6)?.mnoznik ?? koniec, PageDown: przystanki.findLast((p) => p.mnoznik < k - 1e-6)?.mnoznik ?? 0 } as Partial<Record<string, number>>)[e.key];
    if (cel === undefined) return;
    e.preventDefault();
    onProwadz(cel);
  };
  return (
    <div className={cssDrogi.droga} style={{ '--srodek': `${GALKA}px` } as CSSProperties} data-rysunek="">
      <div className={cssDrogi.przystanki}>
        <svg width={szer} aria-hidden>{przystanki.map((p, i) => { const [x, pol] = [px(p.mnoznik), rozmiary[i]! / 2]; return <line key={p.nazwa} x1={Math.min(Math.max(x, srodki[i]! - pol), srodki[i]! + pol)} y1="0" x2={x} y2="100%" />; })}</svg>
        {przystanki.map((p, i) => <span key={p.nazwa} data-za={k >= p.mnoznik * (1 - 1e-6) || undefined} style={{ left: srodki[i]! - rozmiary[i]! / 2, width: rozmiary[i]! }}><Przycisk znak={p.znak} onClick={() => onProwadz(p.mnoznik)}>{p.nazwa}</Przycisk></span>)}
      </div>
      <div className={cssDrogi.tor}>
        <i className={cssDrogi.calosc} />
        <i className={cssDrogi.doPekniecia} style={{ width: px(granica) - GALKA }} />
        <i className={cssDrogi.przebyta} style={{ transform: `scaleX(${skala.naOs(k)})` }} />
        <i className={cssDrogi.wpisane} style={{ left: px(1) }} />
        {przystanki.map((p) => <i key={p.nazwa} className={cssDrogi.punkt} data-za={k >= p.mnoznik * (1 - 1e-6) || undefined} style={{ left: px(p.mnoznik) }} />)}
        <input ref={suwak} type="range" min={0} max={100} step="any" defaultValue={0} aria-label="Obciążenie" aria-valuetext={opis} onInput={(e) => onProwadz(skala.zOsi(Number(e.currentTarget.value) / 100))} onKeyDown={klawisz} />
      </div>
      <div className={cssDrogi.procenty}>
        {napisy.map((n, i) => {
          const styl = { left: pod[i]! - n.rozmiar / 2 };
          if (n.t === WPISANE) return <span key={n.t} style={styl}><Przycisk znak={ZnakObciazenia} onClick={() => onProwadz(1)}>{n.t}</Przycisk></span>;
          return Math.abs(pod[i]! - Math.min(Math.max(n.x, n.rozmiar / 2), szer - n.rozmiar / 2)) > 10 ? null : <span key={n.t} style={styl}>{n.t}</span>;
        })}
      </div>
    </div>
  );
}
