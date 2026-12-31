import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { RotateCcw, Rotate3d } from 'lucide-react';
import {
  dlugosc,
  glowne,
  hipotezaHubera,
  hipotezaTreski,
  naPlaszczyznie,
  odksztalceniaZPola,
  OSIE_UKLADU,
  osiePomiedzy,
  rownaniaRownowagi,
  tensorWPunkcie,
  wOsiach,
  type Tensor,
} from '@strzemie/silnik';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import cssMetod from '../przemieszczenia/przemieszczenia.module.css';
import { W4 } from '../przemieszczenia/liczby.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { DaneNaprezenia, DanePrzemieszczen, DaneRownowagi, MacierzDanych } from './Dane.tsx';
import { Kostka, KostkaZPlaszczyzna } from './Kostka.tsx';
import { KrokiNaprezen } from './KrokiNaprezen.tsx';
import { KrokiPrzemieszczen, KrokiRownowagi, odczytanyTensor, odczytanyWektor } from './KrokiPol.tsx';
import { punktyScian, TrzyKola } from './Mohr.tsx';
import { naprezeniaZeStanu, osieKostki, razyKazda, ustawTensor, useTensor, type StanTensora, type Zadanie } from './stan.ts';
import css from './tensor.module.css';

const ZADANIA: { wartosc: Zadanie; etykieta: string }[] = [
  { wartosc: 'naprezenie', etykieta: 'Stan naprężenia w punkcie' },
  { wartosc: 'przemieszczenia', etykieta: 'Odkształcenia z przemieszczeń' },
  { wartosc: 'rownowaga', etykieta: 'Równania równowagi' },
];

const SPOJRZENIA: { wartosc: StanTensora['spojrzenie']; etykieta: string }[] = [
  { wartosc: 'kostka', etykieta: 'Kostka' },
  { wartosc: 'plaszczyzna', etykieta: 'Płaszczyzna' },
];

const CZAS_OBROTU_MS = 900;

const WYSOKOSC_RYSUNKU = 350;

export default function StanNaprezenia() {
  const zadanie = useTensor((s) => s.zadanie);

  return { naprezenie: <Naprezenie />, przemieszczenia: <Przemieszczenia />, rownowaga: <Rownowaga /> }[zadanie];
}

function Uklad({ odpowiedz, dane, children }: { odpowiedz: ReactNode; dane: ReactNode; children: ReactNode }) {
  const zadanie = useTensor((s) => s.zadanie);

  const kolumna = (
    <>
      <div className={cssMetod.gora}>
        <section className={cssMetod.pytanie} aria-label="Zadanie">
          <Wybor nazwa="Zadanie" wartosc={zadanie} opcje={ZADANIA} onZmiana={(wybrane) => ustawTensor({ zadanie: wybrane })} />
        </section>
        <div className={cssMetod.odpowiedz} role="region" aria-label="Odpowiedź">{odpowiedz}</div>
      </div>
      <div className={cssMetod.dane}>{dane}</div>
    </>
  );

  return <ZPaskami strona srodek="dokument" kolumna={kolumna}><div className={cssMetod.arkusz}>{children}</div></ZPaskami>;
}

function ocenaSlowami({ huber, treska, granicaMPa }: { huber: number; treska: number; granicaMPa: number }): string {
  if (treska <= granicaMPa) return `Oba są mniejsze od f = ${W4(granicaMPa)} MPa, więc materiał wytrzyma.`;

  return huber <= granicaMPa ? `Przy f = ${W4(granicaMPa)} MPa materiał wytrzyma według Hubera, ale według Treski już nie.` : `Oba przekraczają f = ${W4(granicaMPa)} MPa, więc materiał nie wytrzyma.`;
}

function Naprezenie() {
  const s = useTensor();
  const t = useMemo(() => naprezeniaZeStanu(s), [s]);
  const { wartosci } = useMemo(() => glowne(t), [t]);
  const [huber, treska] = [hipotezaHubera(t), hipotezaTreski(t)];

  const odpowiedz = (
    <>
      <h1 className={cssMetod.zdanie}>σ<sub>1</sub> = <span className={cssMetod.liczba}>{W4(wartosci[0])} MPa</span></h1>
      <p>Pozostałe naprężenia główne to σ₂ = {W4(wartosci[1])} MPa i σ₃ = {W4(wartosci[2])} MPa.</p>
      <p>Huber daje {W4(huber)} MPa, a Treska {W4(treska)} MPa. {ocenaSlowami({ huber, treska, granicaMPa: s.granicaMPa })}</p>
    </>
  );

  return (
    <Uklad odpowiedz={odpowiedz} dane={<><MacierzDanych /><DaneNaprezenia /></>}>
      <Rysunki t={t} s={s} />
      <KrokiNaprezen t={t} />
    </Uklad>
  );
}

function useObrotDoGlownych(): (dokad: 0 | 1) => void {
  const klatka = useRef(0);

  useEffect(() => () => cancelAnimationFrame(klatka.current), []);

  return (dokad) => {
    cancelAnimationFrame(klatka.current);
    const od = useTensor.getState().drogaDoGlownych ?? 0;

    if (mniejRuchu() || od === dokad) {
      ustawTensor({ drogaDoGlownych: dokad });

      return;
    }

    const start = performance.now();

    const rysuj = (teraz: number) => {
      const u = Math.min(Math.max(teraz - start, 0) / CZAS_OBROTU_MS, 1);
      ustawTensor({ drogaDoGlownych: od + (dokad - od) * u * u * (3 - 2 * u) });

      if (u < 1) klatka.current = requestAnimationFrame(rysuj);
    };

    klatka.current = requestAnimationFrame(rysuj);
  };
}

function Rysunki({ t, s }: { t: Tensor; s: StanTensora }) {
  const [ramka, szer] = useSzerokosc(900);
  const obroc = useObrotDoGlownych();
  const osie = osieKostki(t, s);
  const { wartosci } = glowne(t);
  const obok = szer >= 640;
  const wys = WYSOKOSC_RYSUNKU;
  const szerRysunku = obok ? Math.floor((szer - 24) / 2) : szer;
  const kostka = s.spojrzenie === 'kostka';
  const q = naPlaszczyznie(t, s.normalna);
  const punkty = kostka ? punktyScian(wOsiach(t, osie)) : q ? [{ nazwa: 'n', sigma: q.sigma, tau: q.tau }] : [];

  return (
    <section className={css.rysunki} aria-label="Rysunek">
      <Segmenty nazwa="Co pokazać" wartosc={s.spojrzenie} opcje={SPOJRZENIA} onZmiana={(spojrzenie) => ustawTensor({ spojrzenie })} />
      <div ref={ramka} className={css.dwa} data-obok={obok || undefined}>
        <figure>
          {kostka ? <Kostka sigma={t} osie={osie} szer={szerRysunku} wys={wys} /> : <KostkaZPlaszczyzna sigma={t} normalna={s.normalna} szer={szerRysunku} wys={wys} />}
          <figcaption>
            {kostka ? (
              <>
                <label className={css.suwak}>
                  <span>Obrót do kierunków głównych</span>
                  <input type="range" min={0} max={100} step={1} value={Math.round(100 * (s.drogaDoGlownych ?? 0))} aria-valuetext={s.drogaDoGlownych === null ? 'obrócona ręką' : `${Math.round(100 * s.drogaDoGlownych)}%`} onChange={(e) => ustawTensor({ drogaDoGlownych: Number(e.target.value) / 100 })} />
                </label>
                <Przyciski>
                  <Przycisk znak={Rotate3d} wariant="glowny" onClick={() => obroc(1)}>Usuń ścinanie</Przycisk>
                  <Przycisk znak={RotateCcw} onClick={() => obroc(0)}>Wróć do osi</Przycisk>
                </Przyciski>
              </>
            ) : <p>{q ? `Na tej płaszczyźnie σ = ${W4(q.sigma)} MPa, a τ = ${W4(q.tau)} MPa. Razem dają wektor f o długości ${W4(dlugosc(q.wektor))} MPa.` : 'Wpisz wektor normalny różny od zera.'}</p>}
          </figcaption>
        </figure>
        <figure>
          <TrzyKola glowne={wartosci} punkty={punkty} szer={szerRysunku} wys={wys - 30} />
          <figcaption><p>{kostka ? 'Punkty 1, 2 i 3 to ścianki kostki. Gdy ścinanie znika, schodzą na oś σ.' : 'Punkt n to ta płaszczyzna. Zawsze leży między kołami.'}</p></figcaption>
        </figure>
      </div>
    </section>
  );
}

const doLiczenia = (eps: Tensor): void => {
  ustawTensor({ zadanie: 'naprezenie', wpisane: 'odksztalcenia', odksztalceniaPromile: razyKazda(eps, 1), spojrzenie: 'kostka', drogaDoGlownych: 0, osieZReki: osiePomiedzy(OSIE_UKLADU, OSIE_UKLADU, 0) });
};

function Przemieszczenia() {
  const { przemieszczenia, punkt } = useTensor();
  const u = useMemo(() => odczytanyWektor(przemieszczenia), [przemieszczenia]);
  const eps = u && odksztalceniaZPola(u);
  const wPunkcie = eps && tensorWPunkcie(eps, punkt);

  const odpowiedz = wPunkcie ? (
    <>
      <h1 className={cssMetod.zdanie}>ε<sub>12</sub> = <span className={cssMetod.liczba}>{W4(wPunkcie['12'])}</span></h1>
      <p>Tyle wynosi odkształcenie postaciowe w punkcie ({punkt.map(W4).join('; ')}). Kąt γ₁₂ jest dwa razy większy.</p>
      <Przyciski><Przycisk znak={Rotate3d} onClick={() => doLiczenia(wPunkcie)}>Policz naprężenia, gdy ε jest w promilach</Przycisk></Przyciski>
    </>
  ) : <h1 className={cssMetod.zdanie}>Popraw wzór</h1>;

  return <Uklad odpowiedz={odpowiedz} dane={<DanePrzemieszczen />}>{u && eps && wPunkcie ? <KrokiPrzemieszczen u={u} eps={eps} wPunkcie={wPunkcie} punkt={punkt} /> : null}</Uklad>;
}

function Rownowaga() {
  const { poleNaprezen, silyObjetosciowe } = useTensor();
  const [sigma, G] = useMemo(() => [odczytanyTensor(poleNaprezen), odczytanyWektor(silyObjetosciowe)], [poleNaprezen, silyObjetosciowe]);
  const rownania = sigma && G && rownaniaRownowagi(sigma, G);
  const zle = rownania ? rownania.flatMap((r, i) => (r.suma.length > 0 ? [i + 1] : [])) : [];

  const odpowiedz = !rownania ? <h1 className={cssMetod.zdanie}>Popraw wzór</h1> : (
    <>
      <h1 className={cssMetod.zdanie}>{zle.length === 0 ? 'Równowaga jest spełniona' : 'Równowaga nie jest spełniona'}</h1>
      <p>{zle.length === 0 ? 'We wszystkich trzech kierunkach suma sił jest zerem w każdym punkcie.' : `Suma sił nie jest zerem w ${zle.length === 1 ? 'kierunku' : 'kierunkach'} ${zle.join(', ')}.`}</p>
    </>
  );

  return <Uklad odpowiedz={odpowiedz} dane={<DaneRownowagi />}>{rownania ? <KrokiRownowagi rownania={rownania} /> : null}</Uklad>;
}
