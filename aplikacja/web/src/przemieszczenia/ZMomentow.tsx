import { Plus, X } from 'lucide-react';
import { momentZWykresu, obciazenieZMomentow, tex4, type ObciazenieZMomentow, type PunktMomentu } from '@strzemie/metody';
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { grot } from '../schemat/ksztalty.ts';
import { PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { ArkuszWlasnychDanych, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { dana, W4 } from './liczby.ts';
import { CoZnam } from './LiniaUgiecia.tsx';
import { lamana } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export interface WykresMomentow {
  punkty: readonly PunktMomentu[];
  wygieciaKNm: readonly number[];
}

const NAJWIECEJ_PUNKTOW = 8;

const NA_ODCINKU = 24;

const [WYS_BELKI, WYS_WYKRESU, POLOWA_WYKRESU] = [96, 104, 34];

const MARGINES = { lewy: 58, prawy: 58 };

const zmien = (zmiana: (w: WykresMomentow) => WykresMomentow): void => ustaw((s) => ({ ugiecie: { ...s.ugiecie, wykresM: zmiana(s.ugiecie.wykresM) } }));

const zmienPunkt = (i: number, zmiana: Partial<PunktMomentu>): void => zmien((w) => ({ ...w, punkty: w.punkty.map((p, k) => (k === i ? { ...p, ...zmiana } : p)) }));

const dopisz = (): void => zmien(({ punkty, wygieciaKNm }) => ({ punkty: [...punkty, { xM: wymagane(punkty.at(-1), 'punkt wykresu').xM + 1, MkNm: 0 }], wygieciaKNm: [...wygieciaKNm, 0] }));

const usunOstatni = (): void => zmien(({ punkty, wygieciaKNm }) => ({ punkty: punkty.slice(0, -1), wygieciaKNm: wygieciaKNm.slice(0, -1) }));

export function ZMomentow({ gora }: PropsWlasnychDanych) {
  const { punkty, wygieciaKNm } = usePrzemieszczenia((s) => s.ugiecie.wykresM);
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);
  const wynik = obciazenieZMomentow(punkty, wygieciaKNm);

  const odpowiedz = (
    <>
      <CoZnam />
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>{wynik ? zdanieObciazenia(wynik) : 'Każdy następny punkt ma leżeć dalej niż poprzedni'}</h1></div>
    </>
  );

  const dane = (
    <section className={css.dane} aria-label="Dany wykres momentów">
      <div className={css.podanaLinia}>
        {punkty.map((p, i) => (
          <fieldset key={i} className={css.punktWykresu}>
            <legend>Punkt {i + 1}</legend>
            <PoleLiczbowe etykieta="Miejsce x" nazwa={`Miejsce punktu ${i + 1}`} jednostka="m" krok={0.5} min={0} max={1000} miejsca={3} wartosc={p.xM} onZmiana={(xM) => zmienPunkt(i, { xM })} />
            <PoleLiczbowe etykieta="Moment M" nazwa={`Moment w punkcie ${i + 1}`} jednostka="kNm" krok={1} min={-1e6} max={1e6} miejsca={3} wartosc={p.MkNm} onZmiana={(MkNm) => zmienPunkt(i, { MkNm })} />
            {i < punkty.length - 1 ? <PoleLiczbowe etykieta="Wygięcie za punktem f" nazwa={`Wygięcie za punktem ${i + 1}`} jednostka="kNm" krok={1} min={-1e6} max={1e6} miejsca={3} wartosc={wygieciaKNm[i] ?? 0} onZmiana={(v) => zmien((w) => ({ ...w, wygieciaKNm: w.punkty.slice(1).map((_, k) => (k === i ? v : (w.wygieciaKNm[k] ?? 0))) }))} /> : null}
          </fieldset>
        ))}
        <Przyciski>
          {punkty.length < NAJWIECEJ_PUNKTOW ? <Przycisk znak={Plus} onClick={dopisz}>Punkt</Przycisk> : null}
          {punkty.length > 2 ? <Przycisk znak={X} onClick={usunOstatni}>Usuń punkt {punkty.length}</Przycisk> : null}
        </Przyciski>
        <p>f to strzałka paraboli: o tyle wykres odchodzi w środku odcinka od prostej między punktami. Zero to odcinek prosty.</p>
      </div>
    </section>
  );

  return (
    <ArkuszWlasnychDanych gora={gora} odpowiedz={odpowiedz} dane={dane}>
      {wynik ? <><Rysunek punkty={punkty} wynik={wynik} poprzeczna={poprzeczna} /><Kroki kroki={kroki(punkty, wynik, poprzeczna)} /></> : null}
    </ArkuszWlasnychDanych>
  );
}

function zdanieObciazenia({ odcinki, silyKN }: ObciazenieZMomentow): string {
  const skala = najwiekszyModul(silyKN.map((s) => s.P));
  const srodkowe = silyKN.slice(1, -1).filter((s) => bezResztek(s.P, skala) !== 0);
  const ciagle = odcinki.filter((q) => q.ciagleKNm !== 0);
  const sily = srodkowe.map((s) => `siła ${W4(Math.abs(s.P))}\u202fkN ${s.P > 0 ? 'w dół' : 'w górę'} w x\u00a0=\u00a0${dana(s.xM, 'm')}`);
  const rozlozone = ciagle.map((q) => `${W4(Math.abs(q.ciagleKNm))}\u202fkN/m ${q.ciagleKNm > 0 ? 'w dół' : 'w górę'} od ${dana(q.odM)} do ${dana(q.doM, 'm')}`);
  const razem = [...sily, ...rozlozone];

  return razem.length === 0 ? 'Między końcami nic nie działa' : `Na belce leży ${razem.join(', ')}`;
}

function Rysunek({ punkty, wynik, poprzeczna }: { punkty: readonly PunktMomentu[]; wynik: ObciazenieZMomentow; poprzeczna: string }) {
  const [ramka, szer] = useSzerokosc(900);
  const { odcinki, silyKN } = wynik;
  const [poczatek, koniec] = [wymagane(punkty[0], 'punkt wykresu').xM, wymagane(punkty.at(-1), 'punkt wykresu').xM];
  const naX = (x: number): number => MARGINES.lewy + ((szer - MARGINES.lewy - MARGINES.prawy) * (x - poczatek)) / (koniec - poczatek);
  const miejsca = odcinki.flatMap((q) => Array.from({ length: NA_ODCINKU + 1 }, (_, i) => q.odM + ((q.doM - q.odM) * i) / NA_ODCINKU));
  const momenty = miejsca.map((x) => momentZWykresu(punkty, wynik, x));
  const poprzeczne = odcinki.flatMap((q) => [[q.odM, q.poprzecznaOdKN], [q.doM, q.poprzecznaDoKN]] as const);
  const [najM, najV] = [najwiekszyModul(momenty) || 1, najwiekszyModul(poprzeczne.map(([, V]) => V)) || 1];
  const osBelki = WYS_BELKI - 26;
  const [osM, osV] = [WYS_BELKI + WYS_WYKRESU / 2, WYS_BELKI + 1.5 * WYS_WYKRESU];
  const skala = najwiekszyModul(silyKN.map((s) => s.P));

  return (
    <div ref={ramka} className={css.plotno}>
      <svg width={szer} height={WYS_BELKI + 2 * WYS_WYKRESU + 8} role="group" aria-label="Obciążenie odczytane z wykresu momentów">
        {odcinki.filter((q) => q.ciagleKNm !== 0).map((q) => (
          <g key={q.odM}>
            <rect className={css.poleLinii} x={naX(q.odM)} y={osBelki - (q.ciagleKNm > 0 ? 16 : 0)} width={naX(q.doM) - naX(q.odM)} height={16} />
            <text className={css.kat} x={(naX(q.odM) + naX(q.doM)) / 2} y={osBelki + (q.ciagleKNm > 0 ? -22 : 32)} textAnchor="middle">{W4(Math.abs(q.ciagleKNm))} kN/m</text>
          </g>
        ))}
        <path className={css.mechanizm} d={lamana([[naX(poczatek), osBelki], [naX(koniec), osBelki]])} />
        {silyKN.filter((s) => bezResztek(s.P, skala) !== 0).map(({ xM, P }) => {
          const [x, zwrot] = [naX(xM), Math.sign(P)];

          return (
            <g key={xM} className={css.odczytanaSila}>
              <path d={lamana([[x, osBelki - zwrot * 40], [x, osBelki - zwrot * 8]])} strokeWidth={2} /><path d={grot(x, osBelki - zwrot * 2, 0, zwrot, 9)} />
              <text x={x} y={osBelki - zwrot * 46 + (zwrot < 0 ? 8 : 0)} textAnchor="middle">{W4(Math.abs(P))} kN</text>
            </g>
          );
        })}
        <Wykres nazwa="M" os={osM} od={naX(poczatek)} dokad={naX(koniec)} krzywa={miejsca.map((x, i) => [naX(x), osM + (wymagane(momenty[i], 'momenty pręta') * POLOWA_WYKRESU) / najM])} napisy={punkty.map((p) => ({ x: naX(p.xM), y: osM + (p.MkNm * POLOWA_WYKRESU) / najM, tekst: W4(p.MkNm) }))} />
        <Wykres nazwa={poprzeczna} os={osV} od={naX(poczatek)} dokad={naX(koniec)} krzywa={poprzeczne.map(([x, V]) => [naX(x), osV - (V * POLOWA_WYKRESU) / najV])} napisy={odcinki.map((q) => ({ x: (naX(q.odM) + naX(q.doM)) / 2, y: osV - (((q.poprzecznaOdKN + q.poprzecznaDoKN) / 2) * POLOWA_WYKRESU) / najV, tekst: q.ciagleKNm === 0 ? W4(q.poprzecznaOdKN) : `${W4(q.poprzecznaOdKN)} do ${W4(q.poprzecznaDoKN)}` }))} />
      </svg>
    </div>
  );
}

function Wykres({ nazwa, os, od, dokad, krzywa, napisy }: { nazwa: string; os: number; od: number; dokad: number; krzywa: readonly (readonly [number, number])[]; napisy: readonly { x: number; y: number; tekst: string }[] }) {
  return (
    <g>
      <path className={css.poleLinii} d={`${lamana([[od, os], ...krzywa, [dokad, os]])}Z`} />
      <path className={css.osKrzywej} d={lamana([[od, os], [dokad, os]])} />
      <path className={css.liniaWplywu} d={lamana(krzywa)} />
      <text className={css.nazwaWezla} x={od - 8} y={os + 4} textAnchor="end">{nazwa}</text>
      {napisy.map((q, i) => <text key={i} className={css.kat} x={q.x} y={q.y + (q.y >= os ? 14 : -6)} textAnchor="middle">{q.tekst}</text>)}
    </g>
  );
}

const nr = (i: number): string => `${i + 1}${i + 2}`;

const zeZnakiem = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

function kroki(punkty: readonly PunktMomentu[], { odcinki, silyKN, momentyKNm }: ObciazenieZMomentow, V: string): KrokMetody[] {
  const skala = najwiekszyModul(silyKN.map((s) => s.P));

  return [
    {
      id: 'poprzecznaZMomentu', tytul: 'Siła poprzeczna to nachylenie wykresu M',
      tresc: (
        <>
          <p>Między dwoma punktami prosty wykres ma jedno nachylenie, więc {V} jest tam stała. Parabola dokłada po 4f/l na końcach, z przeciwnymi znakami.</p>
          <div className={css.uklad}>{odcinki.map((q, i) => <Wzor key={i} tex={`${V}_{${nr(i)}} = \\frac{M_{${i + 2}} - M_{${i + 1}}}{l_{${nr(i)}}}${q.wygiecieKNm === 0 ? '' : ' \\pm \\frac{4f}{l}'} = \\frac{${tex4(wymagane(punkty[i + 1], 'punkt wykresu').MkNm)} - ${zeZnakiem(wymagane(punkty[i], 'punkt wykresu').MkNm)}}{${tex4(q.doM - q.odM)}}${q.wygiecieKNm === 0 ? ` = ${tex4(q.poprzecznaOdKN)}` : ` \\pm \\frac{4 \\cdot ${zeZnakiem(q.wygiecieKNm)}}{${tex4(q.doM - q.odM)}} = ${tex4(q.poprzecznaOdKN)} \\;\\to\\; ${tex4(q.poprzecznaDoKN)}`}\\;\\text{kN}`} />)}</div>
        </>
      ),
    },
    {
      id: 'ciagleZMomentu', tytul: 'Obciążenie rozłożone to wygięcie wykresu M',
      tresc: odcinki.some((q) => q.ciagleKNm !== 0) ? <div className={css.uklad}>{odcinki.map((q, i) => <Wzor key={i} tex={`q_{${nr(i)}} = \\frac{8f}{l^2} = \\frac{8 \\cdot ${zeZnakiem(q.wygiecieKNm)}}{${tex4(q.doM - q.odM)}^2} = ${tex4(q.ciagleKNm)}\\;\\tfrac{\\text{kN}}{\\text{m}}`} />)}</div>
        : <p>Wszystkie odcinki są proste, więc na belce nie leży nic rozłożonego.</p>,
    },
    {
      id: 'silyZMomentu', tytul: `Siły skupione to skoki wykresu ${V}`,
      tresc: (
        <>
          <Tabela nazwa="Siły w punktach">
            <thead><tr><th scope="col">x, m</th><th scope="col">{V} przed</th><th scope="col">{V} za</th><th scope="col">Siła w dół, kN</th></tr></thead>
            <tbody>{silyKN.map((s, i) => <tr key={i}><th scope="row">{dana(s.xM)}</th><td>{i === 0 ? '–' : W4(wymagane(odcinki[i - 1], 'odcinek wykresu').poprzecznaDoKN)}</td><td>{i === odcinki.length ? '–' : W4(wymagane(odcinki[i], 'odcinek wykresu').poprzecznaOdKN)}</td><td><b>{W4(bezResztek(s.P, skala))}</b></td></tr>)}</tbody>
          </Tabela>
          <p>Minus to siła w górę. Na końcach stoi reakcja albo siła z odciętej części belki.</p>
          <Wzor tex={`M_{\\text{lewy koniec}} = ${tex4(momentyKNm.poczatek)}\\;\\text{kNm},\\qquad M_{\\text{prawy koniec}} = ${tex4(momentyKNm.koniec)}\\;\\text{kNm}`} />
          <p>Moment różny od zera na końcu znaczy, że działa tam para sił: utwierdzenie albo dalsza część belki.</p>
        </>
      ),
    },
  ];
}
