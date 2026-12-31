import { useMemo } from 'react';
import { ArrowDownToLine, Plus, RotateCw, Ruler, Trash2 } from 'lucide-react';
import {
  nazwaCialaTarcz, niezmiennosc, rozpietosc, rozwiazTarcze, SCHEMATY_TARCZ, skupione, tarczeJakoPrety, tex4,
  type ObciazenieTarczy, type RozwiazanieTarcz, type SchematTarcz,
} from '@strzemie/metody';
import { pierwszy, wymagane } from '@strzemie/silnik/wspolne';
import { doMiejsc } from '@strzemie/silnik/zapis';
import { policzBezOstrzezen } from '@strzemie/uklady';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakSil } from '../ui/znaki.tsx';
import { ArkuszWlasnychDanych, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import { dana, W4 } from './liczby.ts';
import { RysunekTarcz } from './RysunekTarcz.tsx';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { schematNr, zadanieTarcz, type ZadanieTarcz } from './zadanie-tarcz.ts';
import css from './przemieszczenia.module.css';

const zmien = (zmiana: (z: ZadanieTarcz) => ZadanieTarcz): void => ustaw((s) => ({ ukladTarcz: zmiana(s.ukladTarcz) }));

const zmienObciazenie = (i: number, nowe: ObciazenieTarczy): void => zmien((z) => ({ ...z, obciazenia: z.obciazenia.map((o, k) => (k === i ? nowe : o)) }));

const doloz = (o: ObciazenieTarczy): void => zmien((z) => ({ ...z, obciazenia: [...z.obciazenia, o] }));

const podmien = (lista: readonly number[], i: number, v: number): number[] => lista.map((o, k) => (k === i ? v : o));

const SCHEMATY = SCHEMATY_TARCZ.map((s, i) => ({ wartosc: String(i), etykieta: `Schemat ${i + 1}, ${s.tarcze.length} tarcze` }));

const KIERUNKI = [{ wartosc: 'poziomo', etykieta: 'Poziomy odcinek, w dół' }, { wartosc: 'pionowo', etykieta: 'Pionowy odcinek, w prawo' }] as const;

const INDEKSY = '₁₂₃₄₅₆₇₈₉';

const zIndeksem = (litera: string, i: number): string => `${litera}${INDEKSY.charAt(i)}`;

const NAZWY: Record<ObciazenieTarczy['rodzaj'], string> = { sila: 'Siła', moment: 'Moment', ciagle: 'Obciążenie ciągłe' };

function streszczenie(o: ObciazenieTarczy): string {
  switch (o.rodzaj) {
    case 'sila': return `${dana(o.PkN)}\u202fkN, ${dana(o.katStopnie)}°`;
    case 'moment': return `${dana(o.MkNm)}\u202fkNm`;
    case 'ciagle': return `${dana(o.qKNm)}\u202fkN/m`;
    default: return o satisfies never;
  }
}

function PolaObciazenia({ o, nr, tarcze }: { o: ObciazenieTarczy; nr: number; tarcze: SchematTarcz['tarcze'] }) {
  const czyje = `${NAZWY[o.rodzaj]} ${nr + 1}`;
  const pole = (etykieta: string, jednostka: string, krok: number, wartosc: number, onZmiana: (v: number) => void, min = -1e4, max = 1e4) => <PoleLiczbowe etykieta={etykieta} nazwa={`${czyje}, ${etykieta}`} jednostka={jednostka} krok={krok} min={min} max={max} miejsca={3} wartosc={wartosc} onZmiana={onZmiana} />;

  return (
    <>
      <Wybor nazwa={`${czyje}, na tarczy`} wartosc={String(o.tarcza)} opcje={tarcze.map((t, i) => ({ wartosc: String(i), etykieta: `Tarcza ${t.nazwa}` }))} onZmiana={(t) => zmienObciazenie(nr, { ...o, tarcza: Number(t) })} />
      {o.rodzaj === 'sila' ? <>{pole('Wartość', 'kN', 1, o.PkN, (PkN) => zmienObciazenie(nr, { ...o, PkN }), 0)}{pole('Kąt α', '°', 5, o.katStopnie, (katStopnie) => zmienObciazenie(nr, { ...o, katStopnie }), -360, 360)}</> : null}
      {o.rodzaj === 'moment' ? pole('Wartość', 'kNm', 1, o.MkNm, (MkNm) => zmienObciazenie(nr, { ...o, MkNm })) : null}
      {o.rodzaj === 'ciagle' ? (
        <>
          <Wybor nazwa={`${czyje}, kierunek`} wartosc={o.kierunek} opcje={KIERUNKI} onZmiana={(kierunek) => zmienObciazenie(nr, { ...o, kierunek })} />
          {pole('Wartość q', 'kN/m', 1, o.qKNm, (qKNm) => zmienObciazenie(nr, { ...o, qKNm }))}
          {pole('Długość', 'm', 0.5, o.dlugoscM, (dlugoscM) => zmienObciazenie(nr, { ...o, dlugoscM }), 0.01)}
        </>
      ) : null}
      {pole(o.rodzaj === 'ciagle' ? 'Początek x' : 'Miejsce x', 'm', 0.5, o.xM, (xM) => zmienObciazenie(nr, { ...o, xM }))}
      {pole(o.rodzaj === 'ciagle' ? 'Początek y' : 'Miejsce y', 'm', 0.5, o.yM, (yM) => zmienObciazenie(nr, { ...o, yM }))}
      <Przyciski><Przycisk znak={Trash2} onClick={() => zmien((z) => ({ ...z, obciazenia: z.obciazenia.filter((_, k) => k !== nr) }))}>Usuń</Przycisk></Przyciski>
    </>
  );
}

function Odstepy({ nazwa, litera, odstepy, onZmiana }: { nazwa: string; litera: string; odstepy: readonly number[]; onZmiana: (o: number[]) => void }) {
  return (
    <WierszDanych znak={Ruler} nazwa={nazwa} streszczenie={`razem ${dana(doMiejsc(odstepy.reduce((s, v) => s + v, 0), 3))}\u202fm`}>
      {odstepy.map((o, i) => <PoleLiczbowe key={i} etykieta={zIndeksem(litera, i)} jednostka="m" krok={0.5} min={0.05} max={1000} miejsca={3} wartosc={o} onZmiana={(v) => onZmiana(podmien(odstepy, i, v))} />)}
    </WierszDanych>
  );
}

const NAJWIECEJ_OBCIAZEN = 6;

function Dane({ zadanie: { odstepyPoziomoM, odstepyPionowoM, obciazenia }, schemat }: { zadanie: ZadanieTarcz; schemat: SchematTarcz }) {
  const pierwszyOdstepM = pierwszy(odstepyPoziomoM, 'wymiar w poziomie');
  const [xM, yM] = [doMiejsc(pierwszyOdstepM / 2, 2), rozpietosc(odstepyPionowoM)];

  return (
    <section className={css.dane} aria-label="Dane układu tarcz">
      <Odstepy nazwa="Wymiary w poziomie" litera="a" odstepy={odstepyPoziomoM} onZmiana={(o) => zmien((z) => ({ ...z, odstepyPoziomoM: o }))} />
      <Odstepy nazwa="Wymiary w pionie" litera="b" odstepy={odstepyPionowoM} onZmiana={(o) => zmien((z) => ({ ...z, odstepyPionowoM: o }))} />
      {obciazenia.map((o, i) => <WierszDanych key={i} znak={o.rodzaj === 'moment' ? RotateCw : o.rodzaj === 'ciagle' ? ArrowDownToLine : ZnakSil} nazwa={`${NAZWY[o.rodzaj]} ${i + 1}`} streszczenie={streszczenie(o)}><PolaObciazenia o={o} nr={i} tarcze={schemat.tarcze} /></WierszDanych>)}
      <div className={css.podanaLinia}>
        {obciazenia.length < NAJWIECEJ_OBCIAZEN ? (
          <Przyciski>
            <Przycisk znak={Plus} onClick={() => doloz({ rodzaj: 'sila', tarcza: 0, xM, yM, PkN: 5, katStopnie: -90 })}>Siła</Przycisk>
            <Przycisk znak={Plus} onClick={() => doloz({ rodzaj: 'ciagle', tarcza: 0, xM: 0, yM, dlugoscM: pierwszyOdstepM, kierunek: 'poziomo', qKNm: 4 })}>Ciągłe</Przycisk>
            <Przycisk znak={Plus} onClick={() => doloz({ rodzaj: 'moment', tarcza: 0, xM, yM, MkNm: 5 })}>Moment</Przycisk>
          </Przyciski>
        ) : null}
        <p>x i y liczy się od lewego dolnego rogu schematu. Kąt 0° to w prawo, a −90° w dół. Siłę i jej miejsce można też przesunąć na rysunku.</p>
      </div>
    </section>
  );
}

function Odpowiedz({ r: { stan, liczba: { wiezi, stopniSwobody } } }: { r: RozwiazanieTarcz }) {
  const tresc = {
    wyznaczalny: { zdanie: 'Układ jest geometrycznie niezmienny', opis: `Więzi jest ${wiezi}, tyle co stopni swobody, i stoją we właściwych miejscach. Siły w nich wynikają z samej równowagi.` },
    chwiejny: { zdanie: 'Układ jest chwiejny', opis: wiezi < stopniSwobody ? `Więzi jest ${wiezi}, a stopni swobody ${stopniSwobody}, więc coś może się ruszyć.` : `Więzi jest dość, ale stoją tak, że układ może się ruszyć: kierunki trzech więzi przecinają się w jednym punkcie albo są równoległe. Zmień wymiary.` },
    przesztywniony: { zdanie: 'Więzi jest za dużo', opis: `Więzi jest ${wiezi}, a stopni swobody ${stopniSwobody}. Sama równowaga nie wystarczy, żeby policzyć siły.` },
  }[stan];

  return <div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>{tresc.zdanie}</h1><p>{tresc.opis}</p></div>;
}

function krokLiczby({ liczba: { tarcz, wezlow, prety, przeguby, podpory, wiezi, stopniSwobody } }: RozwiazanieTarcz): KrokMetody {
  const swoboda = wezlow > 0 ? `3 \\cdot ${tarcz} + 2 \\cdot ${wezlow}` : `3 \\cdot ${tarcz}`;

  return {
    id: 'liczbaWiezi', tytul: 'Ile jest więzi, a ile potrzeba', wynik: `e = ${wiezi},\\; s = ${stopniSwobody}`, pytanie: { co: 'e', wartosc: wiezi, jednostka: '' },
    tresc: (
      <>
        <Wzor tex={`e = ${prety} + ${przeguby} + ${podpory} = ${wiezi}`} />
        <Tabela nazwa="Więzi układu">
          <thead><tr><th scope="col">Więź</th><th scope="col">Zabiera ruchów</th></tr></thead>
          <tbody><tr><th scope="row">Pręty między tarczami</th><td>{prety}</td></tr><tr><th scope="row">Przeguby między tarczami, po dwa</th><td>{przeguby}</td></tr><tr><th scope="row">Podpory</th><td>{podpory}</td></tr></tbody>
        </Tabela>
        <Wzor tex={`s = ${swoboda} = ${stopniSwobody}`} />
        <p>Tarcza na płaszczyźnie ma trzy ruchy: dwa przesunięcia i obrót. {wezlow > 0 ? 'Punkt, w którym schodzą się same pręty, ma dwa. ' : ''}Równa liczba więzi to warunek konieczny, ale jeszcze nie wystarczający.</p>
      </>
    ),
  };
}

function krokDowodu(schemat: SchematTarcz, { stan }: RozwiazanieTarcz): KrokMetody {
  const wynik = stan === 'wyznaczalny' ? policzBezOstrzezen(tarczeJakoPrety(schemat, [])) : null;
  const opis = wynik?.ok ? niezmiennosc(wynik.model, nazwaCialaTarcz) : null;

  return {
    id: 'niezmiennoscTarcz', tytul: 'Niezmienność geometryczna', czeka: stan === 'wyznaczalny' ? undefined : 'układ się rusza albo ma za dużo więzi',
    tresc: opis ? (
      <>
        <p>Dokłada się po kolei to, co na pewno jest nieruchome. Dwie tarcze trzyma przegub i pręt albo trzy pręty, a trzy tarcze trzy przeguby, które nie leżą na jednej prostej.</p>
        <ol className={css.krokiTarcz}>{opis.kroki.map((k) => <li key={k.opis}>{k.opis}</li>)}</ol>
        <p>{opis.dowiedziona ? 'Wszystko trzyma się podłoża, więc układ jest geometrycznie niezmienny.' : 'Układ stoi, co program sprawdził rachunkiem. Regułami dwóch i trzech tarcz nie da się tego pokazać do końca.'}</p>
      </>
    ) : null,
  };
}

type Sily = NonNullable<RozwiazanieTarcz['sily']>;

const wyraz = (v: number): string => (v === 0 ? '' : tex4(v));

const wNawiasie = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

const niezerowe = (wyrazy: readonly string[]): string => zPlusem(wyrazy.filter(Boolean)) || '0';

function RownaniaTarczy({ nr, nazwa, wiezi, obciazenia }: { nr: number; nazwa: string; wiezi: Sily['naTarcze'][number]; obciazenia: readonly ObciazenieTarczy[] }) {
  const swoje = obciazenia.flatMap((o) => (o.tarcza === nr ? [skupione(o)] : []));
  const biegun = pierwszy(wiezi, 'więź tarczy').punkt;
  const symbol = (litera: 'H' | 'V', punkt: string): string => `${litera}_{${punkt}}^{${nazwa}}`;

  const momenty = wiezi.flatMap(({ punkt }) => {
    const [dx, dy] = [doMiejsc(punkt.xM - biegun.xM, 6), doMiejsc(punkt.yM - biegun.yM, 6)];

    return [dy === 0 ? '' : `${symbol('H', punkt.nazwa)} \\cdot ${wNawiasie(dy)}`, dx === 0 ? '' : `-${symbol('V', punkt.nazwa)} \\cdot ${wNawiasie(dx)}`];
  });

  const odObciazen = swoje.reduce((s, q) => s + q.poziomoKN * (q.yM - biegun.yM) - q.pionowoKN * (q.xM - biegun.xM) + q.momentKNm, 0);

  return (
    <section className={css.rownaniaTarczy} aria-label={`Tarcza ${nazwa}`}>
      <h4>Tarcza {nazwa}</h4>
      <Wzor tex={`\\sum X = ${niezerowe([...wiezi.map((q) => symbol('H', q.punkt.nazwa)), wyraz(swoje.reduce((s, q) => s + q.poziomoKN, 0))])} = 0`} />
      <Wzor tex={`\\sum Y = ${niezerowe([...wiezi.map((q) => symbol('V', q.punkt.nazwa)), wyraz(swoje.reduce((s, q) => s + q.pionowoKN, 0))])} = 0`} />
      <Wzor tex={`\\sum M_{${biegun.nazwa}} = ${niezerowe([...momenty, wyraz(odObciazen)])} = 0`} />
      <p>{wiezi.map((q) => `${q.punkt.nazwa}: ${W4(q.poziomoKN)} i ${W4(q.pionowoKN)}`).join('; ')} kN, najpierw w prawo, potem w górę.</p>
    </section>
  );
}

const zwrot = (v: number, dodatnie: string, ujemne: string): string => (v === 0 ? '' : v > 0 ? dodatnie : ujemne);

function krokiSil(schemat: SchematTarcz, zadanie: ZadanieTarcz, r: RozwiazanieTarcz): KrokMetody[] {
  const { sily } = r;
  const czeka = sily ? undefined : 'najpierw układ niezmienny, bez zbędnych więzi';
  const pierwsza = sily?.reakcje[0];

  return [
    {
      id: 'rownaniaTarcz', tytul: 'Równania równowagi każdej tarczy', czeka,
      tresc: sily ? (
        <>
          <p>Każdą tarczę wycina się z układu, a w miejscu więzi stawia siły H w prawo i V w górę. {3 * schemat.tarcze.length} równań wystarcza, bo pręt przenosi tylko siłę wzdłuż siebie, a sąsiednie tarcze działają na siebie przeciwnie. Zacznij od tarczy z najmniejszą liczbą niewiadomych.</p>
          {schemat.tarcze.map((t, nr) => <RownaniaTarczy key={t.nazwa} nr={nr} nazwa={t.nazwa} wiezi={wymagane(sily.naTarcze[nr], `siły na tarczę ${t.nazwa}`)} obciazenia={zadanie.obciazenia} />)}
          <p>Moment zgodny z zegarem jest dodatni.</p>
        </>
      ) : null,
    },
    {
      id: 'silyTarcz', tytul: 'Siły w więzach', czeka, pytanie: pierwsza ? (pierwsza.rodzaj === 'pretPionowy' ? { co: `V_${pierwsza.punkt.nazwa}`, wartosc: pierwsza.pionowoKN, jednostka: 'kN' } : { co: `H_${pierwsza.punkt.nazwa}`, wartosc: pierwsza.poziomoKN, jednostka: 'kN' }) : undefined,
      tresc: sily ? (
        <>
          <Tabela nazwa="Reakcje podpór">
            <thead><tr><th scope="col">Podpora</th><th scope="col">Poziomo, kN</th><th scope="col">Pionowo, kN</th></tr></thead>
            <tbody>{sily.reakcje.map((q) => <tr key={`${q.punkt.nazwa} ${q.rodzaj}`}><th scope="row">{q.punkt.nazwa}</th><td>{q.rodzaj === 'pretPionowy' ? '' : <><b>{W4(Math.abs(q.poziomoKN))}</b> {zwrot(q.poziomoKN, 'w prawo', 'w lewo')}</>}</td><td>{q.rodzaj === 'pretPoziomy' ? '' : <><b>{W4(Math.abs(q.pionowoKN))}</b> {zwrot(q.pionowoKN, 'w górę', 'w dół')}</>}</td></tr>)}</tbody>
          </Tabela>
          {sily.prety.length > 0 ? (
            <Tabela nazwa="Siły w prętach">
              <thead><tr><th scope="col">Pręt</th><th scope="col">Siła, kN</th><th scope="col">Co robi</th></tr></thead>
              <tbody>{sily.prety.map((q) => <tr key={`${q.od.nazwa}${q.do.nazwa}`}><th scope="row">{q.od.nazwa}{q.do.nazwa}</th><td><b>{W4(q.silaKN)}</b></td><td>{q.silaKN === 0 ? 'nic nie przenosi' : q.silaKN > 0 ? 'rozciągany' : 'ściskany'}</td></tr>)}</tbody>
            </Tabela>
          ) : null}
        </>
      ) : null,
    },
    { id: 'zestawienieTarcz', tytul: 'Rysunek zestawieniowy', czeka, tresc: sily ? <><p>Schemat, obciążenie i reakcje z prawdziwymi zwrotami. Przy prętach stoi siła, plus to rozciąganie.</p><RysunekTarcz schemat={schemat} r={r} obciazenia={zadanie.obciazenia} zSilami onZmiana={null} /></> : null },
  ];
}

export function UkladTarczSztywnych({ gora }: PropsWlasnychDanych) {
  const zadanie = usePrzemieszczenia((s) => s.ukladTarcz);
  const { nr, odstepyPoziomoM, odstepyPionowoM, obciazenia } = zadanie;
  const schemat = useMemo(() => ({ ...schematNr(nr), odstepyPoziomoM, odstepyPionowoM }), [nr, odstepyPoziomoM, odstepyPionowoM]);
  const r = useMemo(() => rozwiazTarcze(schemat, obciazenia), [schemat, obciazenia]);
  const dowod = useMemo(() => krokDowodu(schemat, r), [schemat, r]);
  const odpowiedz = <><Wybor nazwa="Schemat" wartosc={String(nr)} opcje={SCHEMATY} onZmiana={(wybrany) => ustaw({ ukladTarcz: zadanieTarcz(Number(wybrany)) })} /><Odpowiedz r={r} /></>;

  return (
    <ArkuszWlasnychDanych gora={gora} odpowiedz={odpowiedz} dane={<Dane zadanie={zadanie} schemat={schemat} />}>
      <RysunekTarcz schemat={schemat} r={r} obciazenia={obciazenia} zSilami={false} onZmiana={zmienObciazenie} />
      <Kroki kroki={[krokLiczby(r), dowod, ...krokiSil(schemat, zadanie, r)]} />
    </ArkuszWlasnychDanych>
  );
}
