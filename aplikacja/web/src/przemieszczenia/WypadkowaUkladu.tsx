import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { LocateFixed, Plus, Trash2 } from 'lucide-react';
import { bladWzglednyProcent, tex4, wypadkowaSil, wykreslnie, type PunktM, type SilaWPunkcie, type WypadkowaSil, type Wykreslnie } from '@strzemie/metody';
import { ostatni, pierwszy } from '@strzemie/silnik/wspolne';
import { doCyfr, doMiejsc } from '@strzemie/silnik/zapis';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Uchwyt } from '../przekroj/Uchwyt.tsx';
import { grot, luk as lukGrotu } from '../schemat/ksztalty.ts';
import { POLE, PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakSil } from '../ui/znaki.tsx';
import { ArkuszWlasnychDanych, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { dana, W4 } from './liczby.ts';
import { lamana, type Punkt } from './rysunek/index.ts';
import { rozsunWRamce } from './rysunek/rozsun-napisy.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia, zapamietaj } from './stan.ts';
import css from './przemieszczenia.module.css';

export interface SilaNaRysunku extends SilaWPunkcie {
  grotWPunkcie: boolean;
}

export interface UkladSil {
  sily: readonly SilaNaRysunku[];
  A: PunktM;
}

const NAJWIECEJ_SIL = 8;

const INDEKSY = '₁₂₃₄₅₆₇₈';

const NA_STOPNIE = 180 / Math.PI;

const [WYSOKOSC, ZAPAS_M] = [460, 0.25];

const MARGINES = { poziomo: 136, pionowo: 100 };

const [NAJKROTSZA_PX, NAJDLUZSZA_PX, WYPADKOWA_PX, ZA_GROTEM_PX, UCHWYT_PX] = [36, 76, 104, 16, 9];

const PODPIS_RAMIENIA_PX = 14;

const [SIATKA_M, SIATKA_DOKLADNA_M, SIATKA_KATA] = [0.1, 0.01, 5];

const zmien = (zmiana: (u: UkladSil) => UkladSil): void => ustaw((s) => ({ ukladSil: zmiana(s.ukladSil) }));

const zmienSile = (i: number, zmiana: Partial<SilaNaRysunku>): void => zmien((u) => ({ ...u, sily: u.sily.map((s, k) => (k === i ? { ...s, ...zmiana } : s)) }));

const dolozSile = (): void => zmien((u) => {
  const wzor = ostatni(u.sily, 'siła');

  return { ...u, sily: [...u.sily, { ...wzor, xM: wzor.xM + 1 }] };
});

const nazwa = (i: number): string => `P${INDEKSY.charAt(i)}`;

const stopnie = (kat: number): string => `${W4(doCyfr(kat, 4))}°`;

function strona({ razem: { poziomoKN, pionowoKN } }: WypadkowaSil): string {
  const czesci = [poziomoKN === 0 ? '' : poziomoKN > 0 ? 'w prawo' : 'w lewo', pionowoKN === 0 ? '' : pionowoKN > 0 ? 'w górę' : 'w dół'];

  return czesci.filter(Boolean).join(' i ');
}

const zwrot = (momentKNm: number): string => (momentKNm > 0 ? 'zgodnie z zegarem' : 'przeciwnie do zegara');

const katDoPoziomu = ({ razem: { poziomoKN, pionowoKN } }: WypadkowaSil): number => Math.atan2(Math.abs(pionowoKN), Math.abs(poziomoKN)) * NA_STOPNIE;

function Odpowiedz({ w }: { w: WypadkowaSil }) {
  const tresc: Record<WypadkowaSil['rodzaj'], { zdanie: string; opis: string }> = {
    sila: { zdanie: `Wypadkowa ${W4(w.WkN)}\u202fkN`, opis: `Działa ${strona(w)}, pod kątem ${stopnie(katDoPoziomu(w))} do poziomu. ${w.ramieM === 0 ? 'Przechodzi przez punkt A.' : `Jej prosta mija punkt A o ${W4(w.ramieM)}\u202fm i kręci wokół niego ${zwrot(w.razem.momentKNm)}.`}` },
    para: { zdanie: `Para sił ${W4(Math.abs(w.razem.momentKNm))}\u202fkNm`, opis: `Siły się znoszą, ale układ kręci ${zwrot(w.razem.momentKNm)}. Moment pary jest taki sam względem każdego punktu.` },
    rownowaga: { zdanie: 'Układ jest w równowadze', opis: 'Suma sił i suma momentów są zerem, więc wypadkowej nie ma.' },
  };

  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>{tresc[w.rodzaj].zdanie}</h1>
      <p>{tresc[w.rodzaj].opis}</p>
    </div>
  );
}

interface OpisPola {
  etykieta: string;
  jednostka: string;
  krok: number;
  zakres?: readonly [number, number];
}

const [WARTOSC, KAT, MIEJSCE_X, MIEJSCE_Y] = [
  { etykieta: 'Wartość', jednostka: 'kN', krok: 1, zakres: [0, 1e4] }, { etykieta: 'Kąt α', jednostka: '°', krok: SIATKA_KATA, zakres: [-360, 360] }, { etykieta: 'Miejsce x', jednostka: 'm', krok: 0.5 }, { etykieta: 'Miejsce y', jednostka: 'm', krok: 0.5 },
] as const satisfies readonly OpisPola[];

const pole = (czyja: string, { etykieta, jednostka, krok, zakres: [min, max] = [-1e4, 1e4] }: OpisPola, wartosc: number, onZmiana: (v: number) => void) => <PoleLiczbowe etykieta={etykieta} nazwa={`${czyja}, ${etykieta}`} jednostka={jednostka} krok={krok} min={min} max={max} miejsca={3} wartosc={wartosc} onZmiana={onZmiana} />;

function Dane({ uklad: { sily, A } }: { uklad: UkladSil }) {
  return (
    <section className={css.dane} aria-label="Dane układu sił">
      {sily.map((s, i) => (
        <WierszDanych key={i} znak={ZnakSil} nazwa={nazwa(i)} streszczenie={`${dana(s.PkN)}\u202fkN, ${dana(s.katStopnie)}°`}>
          {pole(nazwa(i), WARTOSC, s.PkN, (PkN) => zmienSile(i, { PkN }))}
          {pole(nazwa(i), KAT, s.katStopnie, (katStopnie) => zmienSile(i, { katStopnie }))}
          {pole(nazwa(i), MIEJSCE_X, s.xM, (xM) => zmienSile(i, { xM }))}
          {pole(nazwa(i), MIEJSCE_Y, s.yM, (yM) => zmienSile(i, { yM }))}
          {sily.length > 1 ? <Przyciski><Przycisk znak={Trash2} onClick={() => zmien((u) => ({ ...u, sily: u.sily.filter((_, k) => k !== i) }))}>Usuń {nazwa(i)}</Przycisk></Przyciski> : null}
        </WierszDanych>
      ))}
      <WierszDanych znak={LocateFixed} nazwa="Punkt A" streszczenie={`x = ${dana(A.xM)}, y = ${dana(A.yM)}\u202fm`}>
        {pole('Punkt A', MIEJSCE_X, A.xM, (xM) => zmien((u) => ({ ...u, A: { ...u.A, xM } })))}
        {pole('Punkt A', MIEJSCE_Y, A.yM, (yM) => zmien((u) => ({ ...u, A: { ...u.A, yM } })))}
      </WierszDanych>
      <div className={css.podanaLinia}>
        {sily.length < NAJWIECEJ_SIL ? <Przyciski><Przycisk znak={Plus} onClick={dolozSile}>Siła</Przycisk></Przyciski> : null}
        <p>Kąt liczy się od osi x: 0° to w prawo, 90° w górę, a −90° w dół. Siłę można chwycić na rysunku, a jej kierunek zmienić za drugi koniec.</p>
      </div>
    </section>
  );
}

interface Kadr {
  skala: number;
  px: (p: PunktM) => Punkt;
  naMetry: (x: number, y: number) => PunktM;
}

function kadr(punkty: readonly PunktM[], szer: number, wys: number, margines: { poziomo: number; pionowo: number }): Kadr {
  const [xs, ys] = [punkty.map((p) => p.xM), punkty.map((p) => p.yM)];
  const [x0, x1, y0, y1] = [Math.floor(2 * (Math.min(...xs) - ZAPAS_M)) / 2, Math.ceil(2 * (Math.max(...xs) + ZAPAS_M)) / 2, Math.floor(2 * (Math.min(...ys) - ZAPAS_M)) / 2, Math.ceil(2 * (Math.max(...ys) + ZAPAS_M)) / 2];
  const skala = Math.min((szer - 2 * margines.poziomo) / (x1 - x0), (wys - 2 * margines.pionowo) / (y1 - y0));
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];

  return {
    skala, px: ({ xM, yM }) => [szer / 2 + (xM - cx) * skala, wys / 2 - (yM - cy) * skala],
    naMetry: (x, y) => ({ xM: cx + (x - szer / 2) / skala, yM: cy - (y - wys / 2) / skala }),
  };
}

const kierunekNaEkranie = (katStopnie: number): Punkt => [Math.cos(katStopnie / NA_STOPNIE), -Math.sin(katStopnie / NA_STOPNIE)];

const dalej = ([x, y]: Punkt, [ux, uy]: Punkt, o: number): Punkt => [x + ux * o, y + uy * o];

function Strzalka({ od, kierunek, dlugosc, gruba = false }: { od: Punkt; kierunek: Punkt; dlugosc: number; gruba?: boolean }) {
  const koniec = dalej(od, kierunek, dlugosc);

  return (
    <g className={gruba ? css.strzalkaWypadkowejSil : css.strzalkaSily}>
      <path d={lamana([od, dalej(koniec, kierunek, -9)])} /><path d={grot(koniec[0], koniec[1], kierunek[0], kierunek[1], gruba ? 14 : 11)} />
    </g>
  );
}

const najblizszaSiatka = (v: number, krok: number): number => doMiejsc(Math.round(v / krok) * krok, 3);

const naSiatce = ({ xM, yM }: PunktM, krok: number): PunktM => ({ xM: najblizszaSiatka(xM, krok), yM: najblizszaSiatka(yM, krok) });

function Plan({ uklad: { sily, A }, w }: { uklad: UkladSil; w: WypadkowaSil }) {
  const [ramka, szer, element] = useSzerokosc(900);
  const { px, naMetry, skala } = kadr([...sily, A, ...(w.rodzaj === 'sila' && w.ramieM < 20 ? [w.najblizejA] : [])], szer, WYSOKOSC, MARGINES);
  const najwieksza = Math.max(...sily.map((s) => s.PkN), 1e-9);
  const a = px(A);
  const stopa = px(w.najblizejA);
  const kierunek = kierunekNaEkranie(w.katStopnie);
  const srodekSil = px({ xM: sily.reduce((s, q) => s + q.xM, 0) / sily.length, yM: sily.reduce((s, q) => s + q.yM, 0) / sily.length });
  const doSrodka = (srodekSil[0] - stopa[0]) * kierunek[0] + (srodekSil[1] - stopa[1]) * kierunek[1];
  const poczatek = dalej(stopa, kierunek, doSrodka - WYPADKOWA_PX / 2);
  const podpisRamienia = dalej([(a[0] + stopa[0]) / 2, (a[1] + stopa[1]) / 2], kierunek, doSrodka > 0 ? -PODPIS_RAMIENIA_PX : PODPIS_RAMIENIA_PX);
  const obokStrzalki = (a[0] - stopa[0]) * -kierunek[1] + (a[1] - stopa[1]) * kierunek[0] > 0 ? -PODPIS_RAMIENIA_PX : PODPIS_RAMIENIA_PX;
  const podpisW = dalej(dalej(poczatek, kierunek, WYPADKOWA_PX / 2), [-kierunek[1], kierunek[0]], obokStrzalki);
  const ruch = (x: number, y: number, dokladnie: boolean): PunktM => naSiatce(naMetry(x, y), dokladnie ? SIATKA_DOKLADNA_M : SIATKA_M);
  const obrot = lukGrotu(a[0], a[1], 30, 30, w.razem.momentKNm > 0 ? 200 : 340, w.razem.momentKNm > 0 ? 440 : 100, 10);

  useLayoutEffect(() => rozsunWRamce(element));

  return (
    <div ref={ramka} className={css.plotno}>
      <svg className={css.planSil} width={szer} height={WYSOKOSC} role="group" aria-label={`Układ ${sily.length} sił, punkt A i wypadkowa`}>
        {w.rodzaj === 'sila' ? (
          <g pointerEvents="none">
            <path className={css.prostaSily} d={calaProsta(stopa, kierunek, 2 * szer)} />
            {w.ramieM * skala > 4 ? <><path className={css.ramieSily} d={lamana([a, stopa])} /><text className={css.kat} x={podpisRamienia[0]} y={podpisRamienia[1] + 4} textAnchor="middle">r = {W4(w.ramieM)} m</text></> : null}
            <Strzalka od={poczatek} kierunek={kierunek} dlugosc={WYPADKOWA_PX} gruba />
            <text className={css.nazwaWypadkowejSil} x={podpisW[0]} y={podpisW[1] + 5} textAnchor="middle">W</text>
          </g>
        ) : w.rodzaj === 'para' ? <g pointerEvents="none" className={css.strzalkaWypadkowejSil}><path d={obrot.linia} fill="none" /><path d={obrot.grot} /></g> : null}
        {sily.map((s, i) => {
          const [punkt, u] = [px(s), kierunekNaEkranie(s.katStopnie)];
          const naZewnatrz: Punkt = s.grotWPunkcie ? [-u[0], -u[1]] : u;
          const dlugosc = NAJKROTSZA_PX + ((NAJDLUZSZA_PX - NAJKROTSZA_PX) * s.PkN) / najwieksza;
          const poczatekSily = s.grotWPunkcie ? dalej(punkt, naZewnatrz, dlugosc + UCHWYT_PX) : punkt;
          const [zaKoncem, podpis] = [dalej(punkt, naZewnatrz, dlugosc + 2 * UCHWYT_PX), dalej(punkt, naZewnatrz, dlugosc + 2 * UCHWYT_PX + ZA_GROTEM_PX)];
          const obroc = (x: number, y: number, dokladnie: boolean) => { const zwrotSily = s.grotWPunkcie ? -1 : 1; zmienSile(i, { katStopnie: najblizszaSiatka(Math.atan2(zwrotSily * (punkt[1] - y), zwrotSily * (x - punkt[0])) * NA_STOPNIE, dokladnie ? 1 : SIATKA_KATA) }); };

          return (
            <g key={i}>
              <Strzalka od={poczatekSily} kierunek={u} dlugosc={dlugosc} />
              <Uchwyt x={punkt[0]} y={punkt[1]} co="punkt" zapamietaj={zapamietaj} onPrzesun={(x, y, dokladnie) => zmienSile(i, ruch(x, y, dokladnie))}>{null}</Uchwyt>
              <Uchwyt x={zaKoncem[0]} y={zaKoncem[1]} co="sila" zapamietaj={zapamietaj} onPrzesun={obroc}>{null}</Uchwyt>
              <text className={css.kat} x={podpis[0]} y={podpis[1] + 4} textAnchor={naZewnatrz[0] > 0.3 ? 'start' : naZewnatrz[0] < -0.3 ? 'end' : 'middle'} pointerEvents="none">{nazwa(i)} = {dana(s.PkN)} kN</text>
            </g>
          );
        })}
        <Uchwyt x={a[0]} y={a[1]} co="punkt" zapamietaj={zapamietaj} onPrzesun={(x, y, dokladnie) => zmien((u) => ({ ...u, A: ruch(x, y, dokladnie) }))}><text className={css.literaUchwytu} y="4.5" textAnchor="middle">A</text></Uchwyt>
      </svg>
    </div>
  );
}

const [WYS_WYKRESLNIE, NAJDALEJ_M, BOK_PLANU_SIL] = [300, 40, 10];

const MARGINES_WYKRESLNIE = { poziomo: 28, pionowo: 28 };

const wSkali = ([x, y]: Punkt, zakres: number): PunktM => ({ xM: (BOK_PLANU_SIL * x) / zakres, yM: (BOK_PLANU_SIL * y) / zakres });

const kierunekDo = ([x0, y0]: Punkt, [x1, y1]: Punkt): Punkt => {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;

  return [(x1 - x0) / d, (y1 - y0) / d];
};

const calaProsta = (p: Punkt, u: Punkt, daleko: number): string => lamana([dalej(p, u, -daleko), dalej(p, u, daleko)]);

function SilaMiedzy({ od, dokad, podpis, zDalaOd }: { od: Punkt; dokad: Punkt; podpis: string | null; zDalaOd: Punkt }) {
  const u = kierunekDo(od, dokad);
  const [sx, sy] = [(od[0] + dokad[0]) / 2, (od[1] + dokad[1]) / 2];
  const obok = -u[1] * (zDalaOd[0] - sx) + u[0] * (zDalaOd[1] - sy) > 0 ? -1 : 1;

  return (
    <g>
      <Strzalka od={od} kierunek={u} dlugosc={Math.hypot(dokad[0] - od[0], dokad[1] - od[1])} gruba={podpis === null} />
      {podpis === null ? null : <text className={css.kat} x={sx - obok * PODPIS_RAMIENIA_PX * u[1]} y={sy + obok * PODPIS_RAMIENIA_PX * u[0] + 4} textAnchor="middle">{podpis}</text>}
    </g>
  );
}

function LiniaSily({ od, kierunek, podpis, daleko }: { od: Punkt; kierunek: Punkt; podpis: string; daleko: number }) {
  const [x, y] = dalej(od, kierunek, 46);

  return <g><path className={css.prostaSily} d={calaProsta(od, kierunek, daleko)} /><Strzalka od={od} kierunek={kierunek} dlugosc={34} /><text className={css.kat} x={x} y={y + 4} textAnchor="middle">{podpis}</text></g>;
}

function RysunekWykreslny({ uklad: { sily }, g, w }: { uklad: UkladSil; g: Wykreslnie; w: WypadkowaSil }) {
  const [ramkaPlanu, szerPlanu] = useSzerokosc(460);
  const [ramkaSil, szerSil] = useSzerokosc(320);
  const dzialajace = sily.flatMap((s, i) => (s.PkN > 0 ? [{ s, i }] : []));
  const zalamania = g.sznur.flatMap((b) => (b.do ? [b.do] : []));
  const punktPierwszej = pierwszy(sily, 'siła');
  const plan = kadr([...sily, ...[...zalamania, ...(g.naWypadkowej ? [g.naWypadkowej] : [])].filter((p) => Math.hypot(p.xM - punktPierwszej.xM, p.yM - punktPierwszej.yM) < NAJDALEJ_M)], szerPlanu, WYS_WYKRESLNIE, MARGINES_WYKRESLNIE);
  const zakres = Math.max(...g.wielobokSil.flat().map(Math.abs), ...g.biegun.map(Math.abs), 1e-9);
  const wskali = kadr([...g.wielobokSil, g.biegun].map((q) => wSkali(q, zakres)), szerSil, WYS_WYKRESLNIE, MARGINES_WYKRESLNIE);
  const sil = (q: Punkt): Punkt => wskali.px(wSkali(q, zakres));
  const O = sil(g.biegun);
  const daleko = 2 * szerPlanu;
  const naProstejW = g.naWypadkowej && w.rodzaj === 'sila' ? plan.px(g.naWypadkowej) : null;

  const bok = ({ od, kierunek, do: dokad }: Wykreslnie['sznur'][number], nr: number): string =>
    (dokad && nr > 0 && nr < g.sznur.length - 1 ? lamana([plan.px(od), plan.px(dokad)]) : calaProsta(plan.px(od), kierunekDo([0, 0], [kierunek[0], -kierunek[1]]), daleko));

  return (
    <div className={css.dwaPlany}>
      <figure>
        <figcaption>Linie sił i wielobok sznurowy</figcaption>
        <div ref={ramkaPlanu} className={css.plotno}>
          <svg className={css.wykreslny} width={szerPlanu} height={WYS_WYKRESLNIE} role="img" aria-label="Linie działania sił i wielobok sznurowy">
            {dzialajace.map(({ s, i }) => <LiniaSily key={i} od={plan.px(s)} kierunek={kierunekNaEkranie(s.katStopnie)} podpis={nazwa(i)} daleko={daleko} />)}
            {g.sznur.map((b, nr) => <path key={nr} className={css.sznur} data-skrajny={nr === 0 || nr === g.sznur.length - 1 || undefined} d={bok(b, nr)} />)}
            {naProstejW ? <g><path className={css.prostaWypadkowej} d={calaProsta(naProstejW, kierunekNaEkranie(w.katStopnie), daleko)} /><circle className={css.poczatekWypadkowej} cx={naProstejW[0]} cy={naProstejW[1]} r={5} /></g> : null}
          </svg>
        </div>
      </figure>
      <figure>
        <figcaption>Wielobok sił i biegun O</figcaption>
        <div ref={ramkaSil} className={css.plotno}>
          <svg className={css.wykreslny} width={szerSil} height={WYS_WYKRESLNIE} role="img" aria-label={`Wielobok sił, ${w.rodzaj === 'sila' ? `bok zamykający to wypadkowa ${W4(w.WkN)} kN` : 'zamknięty'}`}>
            {g.wielobokSil.map((q, nr) => <path key={nr} className={css.sznur} data-skrajny={nr === 0 || nr === g.wielobokSil.length - 1 || undefined} d={lamana([O, sil(q)])} />)}
            {g.bokiSil.map((b, nr) => <SilaMiedzy key={nr} od={sil(b.od)} dokad={sil(b.do)} podpis={nazwa(dzialajace[nr]?.i ?? nr)} zDalaOd={O} />)}
            {w.rodzaj === 'sila' ? <SilaMiedzy od={sil([0, 0])} dokad={sil(g.zamykajacy)} podpis={null} zDalaOd={O} /> : null}
            <circle className={css.poczatekWypadkowej} cx={O[0]} cy={O[1]} r={4} /><text className={css.kat} x={O[0] + 9} y={O[1] - 7}>O</text>
          </svg>
        </div>
      </figure>
    </div>
  );
}

function Odczyt({ etykieta, jednostka, zRachunku }: { etykieta: string; jednostka: string; zRachunku: number }) {
  const [zRysunku, ustawOdczyt] = useState<number | null>(null);
  const blad = zRysunku === null ? null : bladWzglednyProcent(zRysunku, zRachunku);

  return (
    <tr>
      <th scope="row">{etykieta}</th><td>{W4(zRachunku)} {jednostka}</td>
      <td>
        <NumberField.Root value={zRysunku} onValueChange={ustawOdczyt} locale="pl-PL" min={0} format={{ maximumFractionDigits: 4 }}>
          <NumberField.Group className={POLE.ramka}><NumberField.Input className={POLE.wejscie} aria-label={`${etykieta} z Twojego rysunku`} /><span className={POLE.jednostka}>{jednostka}</span></NumberField.Group>
        </NumberField.Root>
      </td>
      <td>{blad === null ? '' : <b>{W4(doCyfr(blad, 3))}%</b>}</td>
    </tr>
  );
}

const wNawiasie = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

function krokMomentow({ A }: UkladSil, w: WypadkowaSil): KrokMetody {
  return {
    id: 'momentyUkladu', tytul: 'Moment układu względem A', wynik: `M_A = ${tex4(w.razem.momentKNm)}\\;\\text{kNm}`, pytanie: { co: 'M_A', wartosc: w.razem.momentKNm, jednostka: 'kNm' },
    tresc: (
      <>
        <Wzor tex="M_A = \sum \left[P_{x,i}\,(y_i - y_A) - P_{y,i}\,(x_i - x_A)\right]" />
        <Tabela nazwa="Momenty sił względem punktu A">
          <thead><tr><th scope="col">Siła</th><th scope="col">x − x<sub>A</sub>, m</th><th scope="col">y − y<sub>A</sub>, m</th><th scope="col">Moment, kNm</th></tr></thead>
          <tbody>
            {w.sily.map((s, i) => <tr key={i}><th scope="row">{nazwa(i)}</th><td>{W4(s.sila.xM - A.xM)}</td><td>{W4(s.sila.yM - A.yM)}</td><td><b>{W4(s.momentKNm)}</b></td></tr>)}
            <tr><th scope="row">Suma</th><td /><td /><td><b>{W4(w.razem.momentKNm)}</b></td></tr>
          </tbody>
        </Tabela>
        <p>Plus to obrót zgodny z zegarem.</p>
      </>
    ),
  };
}

function krokRamienia(w: WypadkowaSil): KrokMetody {
  const rownosc = w.razem.momentKNm < 0 ? '-W\\,r' : 'W\\,r';

  return {
    id: 'ramieWypadkowej', tytul: 'Gdzie leży wypadkowa', wynik: `r = ${tex4(w.ramieM)}\\;\\text{m}`, pytanie: { co: 'r', wartosc: w.ramieM, jednostka: 'm' },
    tresc: (
      <>
        <Wzor tex={`r = \\frac{|M_A|}{W} = \\frac{${tex4(Math.abs(w.razem.momentKNm))}}{${tex4(w.WkN)}} = ${tex4(w.ramieM)}\\;\\text{m}`} />
        <Wzor tex={`M_A(W) = ${rownosc} = ${w.razem.momentKNm < 0 ? '-' : ''}${tex4(w.WkN)} \\cdot ${tex4(w.ramieM)} = ${tex4(w.razem.momentKNm)}\\;\\text{kNm}`} />
        <p>Moment wypadkowej jest równy momentowi całego układu. {w.ramieM === 0 ? 'Tu oba są zerem, bo wypadkowa przechodzi przez A.' : `Kręci ${zwrot(w.razem.momentKNm)}, więc wiadomo, po której stronie A leży jej prosta. Najbliżej A przechodzi przez punkt x = ${W4(w.najblizejA.xM)} m, y = ${W4(w.najblizejA.yM)} m.`}</p>
      </>
    ),
  };
}

function kroki(uklad: UkladSil, w: WypadkowaSil, g: Wykreslnie | null): KrokMetody[] {
  const { razem: { poziomoKN: Wx, pionowoKN: Wy } } = w;
  const jestSila = w.rodzaj === 'sila';

  return [
    {
      id: 'rzutySil', tytul: 'Rzuty sił na osie', wynik: `W_x = ${tex4(Wx)},\\; W_y = ${tex4(Wy)}\\;\\text{kN}`, pytanie: { co: 'W_x', wartosc: Wx, jednostka: 'kN' },
      tresc: (
        <>
          <Wzor tex="P_{x,i} = P_i\cos\alpha_i,\qquad P_{y,i} = P_i\sin\alpha_i" />
          <Tabela nazwa="Rzuty sił">
            <thead><tr><th scope="col">Siła</th><th scope="col">P, kN</th><th scope="col">α</th><th scope="col">P<sub>x</sub>, kN</th><th scope="col">P<sub>y</sub>, kN</th></tr></thead>
            <tbody>
              {w.sily.map((s, i) => <tr key={i}><th scope="row">{nazwa(i)}</th><td>{dana(s.sila.PkN)}</td><td>{dana(s.sila.katStopnie)}°</td><td><b>{W4(s.poziomoKN)}</b></td><td><b>{W4(s.pionowoKN)}</b></td></tr>)}
              <tr><th scope="row">Suma</th><td /><td /><td><b>{W4(Wx)}</b></td><td><b>{W4(Wy)}</b></td></tr>
            </tbody>
          </Tabela>
          <p>x rośnie w prawo, a y w górę.</p>
        </>
      ),
    },
    {
      id: 'wartoscWypadkowej', tytul: 'Wartość i kierunek', wynik: `W = ${tex4(w.WkN)}\\;\\text{kN}`, pytanie: { co: 'W', wartosc: w.WkN, jednostka: 'kN' },
      tresc: (
        <>
          <Wzor tex={`W = \\sqrt{W_x^2 + W_y^2} = \\sqrt{${wNawiasie(Wx)}^2 + ${wNawiasie(Wy)}^2} = ${tex4(w.WkN)}\\;\\text{kN}`} />
          {jestSila && Wx !== 0 ? <Wzor tex={`\\operatorname{tg}\\alpha = \\frac{|W_y|}{|W_x|} = \\frac{${tex4(Math.abs(Wy))}}{${tex4(Math.abs(Wx))}} \\;\\Rightarrow\\; \\alpha = ${tex4(katDoPoziomu(w))}^\\circ`} /> : null}
          <p>{jestSila ? `Wypadkowa działa ${strona(w)}. Mówią o tym znaki obu rzutów, a nie sam kąt.` : w.rodzaj === 'para' ? 'Suma sił jest zerem, więc zostaje sam moment. To para sił.' : 'Suma sił jest zerem.'}</p>
        </>
      ),
    },
    krokMomentow(uklad, w),
    ...(jestSila ? [krokRamienia(w)] : []),
    ...(g ? [{
      id: 'wykreslnie', tytul: 'Sposób wykreślny',
      tresc: (
        <>
          <p>W wieloboku sił rysuje się siły jedna za drugą, w skali. {jestSila ? 'Bok od początku pierwszej do końca ostatniej to wypadkowa.' : 'Tu się zamyka, więc wypadkowej siły nie ma.'} Z bieguna O idą promienie do wierzchołków, a boki sznura są do nich równoległe i załamują się na liniach sił.</p>
          <RysunekWykreslny uklad={uklad} g={g} w={w} />
          <p>{g.naWypadkowej ? 'Pierwszy i ostatni bok sznura przecinają się w punkcie, przez który przechodzi wypadkowa. Biegun można wybrać dowolnie, a ta prosta wyjdzie ta sama.' : w.rodzaj === 'para' ? 'Pierwszy i ostatni bok sznura są równoległe, więc się nie przetną. Tak wygląda para sił.' : 'Pierwszy i ostatni bok sznura leżą na jednej prostej. Tak wygląda równowaga.'}</p>
        </>
      ),
    } satisfies KrokMetody] : []),
    ...(jestSila ? [{
      id: 'bladRysunku', tytul: 'Porównanie z Twoim rysunkiem',
      tresc: (
        <>
          <Wzor tex="\delta = \frac{|W_{rys} - W|}{W} \cdot 100\%" />
          <Tabela nazwa="Rachunek i odczyt z rysunku">
            <thead><tr><th scope="col">Co</th><th scope="col">Z rachunku</th><th scope="col">Z Twojego rysunku</th><th scope="col">Błąd</th></tr></thead>
            <tbody><Odczyt etykieta="Wypadkowa" jednostka="kN" zRachunku={w.WkN} />{w.ramieM > 0 ? <Odczyt etykieta="Ramię względem A" jednostka="m" zRachunku={w.ramieM} /> : null}</tbody>
          </Tabela>
          <p>Zmierz linijką na swojej kartce i pomnóż przez skalę.</p>
        </>
      ),
    } satisfies KrokMetody] : []),
  ];
}

export function WypadkowaUkladu({ gora }: PropsWlasnychDanych): ReactNode {
  const uklad = usePrzemieszczenia((s) => s.ukladSil);
  const w = useMemo(() => wypadkowaSil(uklad.sily, uklad.A), [uklad]);
  const g = useMemo(() => wykreslnie(uklad.sily), [uklad.sily]);

  return <ArkuszWlasnychDanych gora={gora} odpowiedz={<Odpowiedz w={w} />} dane={<Dane uklad={uklad} />}><Plan uklad={uklad} w={w} /><Kroki kroki={kroki(uklad, w, g)} /></ArkuszWlasnychDanych>;
}
