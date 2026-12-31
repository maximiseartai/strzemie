import { useLayoutEffect, useMemo } from 'react';
import { rozwiazPlyte, tex4, type BrzegPlyty, type PlytaKolowa, type RozwiazaniePlyty, type StanPlyty, type WynikPlyty } from '@strzemie/metody';
import { pierwszy } from '@strzemie/silnik/wspolne';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { grot, kreskowanie, kreskowanieSciany } from '../schemat/ksztalty.ts';
import { PoleLiczbowe, Segmenty, Wybor } from '../ui/index.tsx';
import { ArkuszWlasnychDanych, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { dana, W4 } from './liczby.ts';
import { lamana, type Punkt } from './rysunek/index.ts';
import { rozsunWRamce } from './rysunek/rozsun-napisy.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const RODZAJE = [{ wartosc: 'pelna', etykieta: 'Pełna' }, { wartosc: 'zOtworem', etykieta: 'Z otworem' }] as const;

const BRZEGI = [{ wartosc: 'utwierdzony', etykieta: 'Utwierdzony' }, { wartosc: 'podparty', etykieta: 'Podparty przegubowo' }, { wartosc: 'swobodny', etykieta: 'Swobodny' }] as const satisfies readonly { wartosc: BrzegPlyty; etykieta: string }[];

const OTWOR_NA_POCZATEK = 0.4;

const zmien = (zmiana: (p: PlytaKolowa) => PlytaKolowa): void => ustaw((s) => ({ plytaKolowa: zmiana(s.plytaKolowa) }));

const wstaw = (zmiana: Partial<PlytaKolowa>): void => zmien((p) => ({ ...p, ...zmiana }));

function Dane({ p }: { p: PlytaKolowa }) {
  const zOtworem = p.promienOtworuM > 0;

  return (
    <section className={css.dane} aria-label="Dane płyty">
      <div className={css.podanaLinia}>
        <Segmenty<'pelna' | 'zOtworem'> nazwa="Kształt płyty" wartosc={zOtworem ? 'zOtworem' : 'pelna'} opcje={RODZAJE} onZmiana={(r) => wstaw({ promienOtworuM: r === 'pelna' ? 0 : OTWOR_NA_POCZATEK * p.promienM })} />
        <PoleLiczbowe etykieta="Promień a" jednostka="m" krok={0.5} min={0.1} max={100} miejsca={3} wartosc={p.promienM} onZmiana={(promienM) => wstaw({ promienM, promienOtworuM: Math.min(p.promienOtworuM, 0.95 * promienM) })} />
        {zOtworem ? <PoleLiczbowe etykieta="Promień otworu b" jednostka="m" krok={0.1} min={0.01} max={0.95 * p.promienM} miejsca={3} wartosc={p.promienOtworuM} onZmiana={(promienOtworuM) => wstaw({ promienOtworuM })} /> : null}
        <PoleLiczbowe etykieta="Grubość h" jednostka="mm" krok={10} min={1} max={5000} miejsca={1} wartosc={p.gruboscMm} onZmiana={(gruboscMm) => wstaw({ gruboscMm })} />
        <PoleLiczbowe etykieta="Moduł E" jednostka="GPa" krok={1} min={0.01} max={1000} miejsca={2} wartosc={p.EGPa} onZmiana={(EGPa) => wstaw({ EGPa })} />
        <PoleLiczbowe etykieta="Poissona ν" jednostka="" krok={0.05} min={0} max={0.49} miejsca={3} wartosc={p.nu} onZmiana={(nu) => wstaw({ nu })} />
        <Wybor nazwa="Brzeg zewnętrzny" wartosc={p.brzegi.zewnetrzny} opcje={BRZEGI} onZmiana={(zewnetrzny) => wstaw({ brzegi: { ...p.brzegi, zewnetrzny } })} />
        {zOtworem ? <Wybor nazwa="Brzeg otworu" wartosc={p.brzegi.wewnetrzny} opcje={BRZEGI} onZmiana={(wewnetrzny) => wstaw({ brzegi: { ...p.brzegi, wewnetrzny } })} /> : null}
        <PoleLiczbowe etykieta="Obciążenie q" jednostka="kN/m²" krok={1} min={-1e5} max={1e5} miejsca={3} wartosc={p.qKNm2} onZmiana={(qKNm2) => wstaw({ qKNm2 })} />
        {zOtworem ? null : <PoleLiczbowe etykieta="Siła w środku P" jednostka="kN" krok={5} min={-1e6} max={1e6} miejsca={3} wartosc={p.silaWSrodkuKN} onZmiana={(silaWSrodkuKN) => wstaw({ silaWSrodkuKN })} />}
        <PoleLiczbowe etykieta="Obciążenie na okręgu p" jednostka="kN/m" krok={1} min={-1e5} max={1e5} miejsca={3} wartosc={p.pierscien.pKNm} onZmiana={(pKNm) => wstaw({ pierscien: { ...p.pierscien, pKNm } })} />
        {p.pierscien.pKNm === 0 ? null : <PoleLiczbowe etykieta="Promień tego okręgu c" jednostka="m" krok={0.1} min={0.01} max={p.promienM} miejsca={3} wartosc={p.pierscien.promienM} onZmiana={(promienM) => wstaw({ pierscien: { ...p.pierscien, promienM } })} />}
        {p.brzegi.zewnetrzny === 'utwierdzony' ? null : <PoleLiczbowe etykieta="Moment na brzegu M" jednostka="kNm/m" krok={1} min={-1e5} max={1e5} miejsca={3} wartosc={p.momentyKNm.zewnetrzny} onZmiana={(zewnetrzny) => wstaw({ momentyKNm: { ...p.momentyKNm, zewnetrzny } })} />}
        {zOtworem && p.brzegi.wewnetrzny !== 'utwierdzony' ? <PoleLiczbowe etykieta="Moment przy otworze" jednostka="kNm/m" krok={1} min={-1e5} max={1e5} miejsca={3} wartosc={p.momentyKNm.wewnetrzny} onZmiana={(wewnetrzny) => wstaw({ momentyKNm: { ...p.momentyKNm, wewnetrzny } })} /> : null}
        <p>Dodatni moment rozciąga dół płyty. Obciążenia dodatnie działają w dół.</p>
      </div>
    </section>
  );
}

const PROBEK = 80;

const PRZY_SILE = 0.03;

const NIEWIDOCZNE = 1e-6;

function promienie(p: PlytaKolowa): number[] {
  const od = p.promienOtworuM > 0 ? p.promienOtworuM : p.silaWSrodkuKN === 0 ? 0 : PRZY_SILE * p.promienM;
  const rowne = Array.from({ length: PROBEK + 1 }, (_, i) => od + ((p.promienM - od) * i) / PROBEK);
  const c = p.pierscien.promienM;

  return p.pierscien.pKNm === 0 || c <= od || c >= p.promienM ? rowne : [...rowne, c, c * (1 + 1e-9)].toSorted((x, y) => x - y);
}

interface Skrajna {
  rM: number;
  v: number;
}

const najwieksza = (rs: readonly number[], v: (r: number) => number): Skrajna => rs.map((rM) => ({ rM, v: v(rM) })).reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) * (1 + 1e-9) ? b : a));

const POWODY: Record<Extract<WynikPlyty, { ok: false }>['powod'], { zdanie: string; opis: string }> = {
  bezPodpory: { zdanie: 'Płyta spadnie', opis: 'Żaden brzeg jej nie trzyma. Podeprzyj brzeg zewnętrzny albo brzeg otworu.' },
  wymiary: { zdanie: 'Otwór jest większy od płyty', opis: 'Promień otworu musi być mniejszy od promienia płyty.' },
};

const gdzie = (r: number): string => (r < 1e-9 ? 'w środku' : `w r = ${W4(r)} m`);

function Odpowiedz({ p, w }: { p: PlytaKolowa; w: WynikPlyty }) {
  if (!w.ok) return <div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>{POWODY[w.powod].zdanie}</h1><p>{POWODY[w.powod].opis}</p></div>;
  const { stan } = w.plyta;
  const rs = promienie(p);
  const [ugiecie, Mr, Mfi] = [najwieksza(rs, (r) => stan(r).ugiecieMm), najwieksza(rs, (r) => stan(r).MrKNm), najwieksza(rs, (r) => stan(r).MfiKNm)];

  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>Największe ugięcie <span className={css.liczba}>{W4(Math.abs(ugiecie.v))} mm</span></h1>
      <p>{ugiecie.v < 0 ? 'Płyta unosi się tak' : 'Płyta ugina się tak'} {gdzie(ugiecie.rM)}.</p>
      <p>M<sub>r</sub> dochodzi do {W4(Mr.v)} kNm/m {gdzie(Mr.rM)}, a M<sub>φ</sub> do {W4(Mfi.v)} kNm/m {gdzie(Mfi.rM)}.</p>
      {p.silaWSrodkuKN === 0 || p.promienOtworuM > 0 ? null : <p>Tuż pod siłą skupioną wzór daje momenty nieskończone, bo punkt nie ma pola. Wykresy zaczynają się {W4(PRZY_SILE * p.promienM)} m od niej.</p>}
    </div>
  );
}

const WYKRESY = [
  { id: 'ugiecieMm', nazwa: 'w, mm', wDol: true }, { id: 'MrKNm', nazwa: 'M_r, kNm/m', wDol: true }, { id: 'MfiKNm', nazwa: 'M_φ, kNm/m', wDol: true }, { id: 'QrKNm', nazwa: 'Q_r, kN/m', wDol: false },
] as const satisfies readonly { id: keyof StanPlyty; nazwa: string; wDol: boolean }[];

const [WYS_PRZEKROJU, WYS_WYKRESU, POLOWA, LEWY, PRAWY, GRUBOSC_PX, SILA_PX] = [150, 92, 30, 84, 40, 12, 34];

function Przekroj({ p, x, y }: { p: PlytaKolowa; x: (r: number) => number; y: number }) {
  const { promienM: a, promienOtworuM: b, brzegi, pierscien, qKNm2, silaWSrodkuKN } = p;
  const strzalka = ({ px, wartosc, dlugosc, klucz }: { px: number; wartosc: number; dlugosc: number; klucz: string }) => <path key={klucz} d={`${lamana([[px, y - dlugosc], [px, y]])}${wartosc > 0 ? grot(px, y, 0, 1, 8) : grot(px, y - dlugosc, 0, -1, 8)}`} />;
  const kawalki = b > 0 ? [[-a, -b], [b, a]] as const : [[-a, a]] as const;
  const strzalekQ = (od: number, dokad: number): number => Math.max(Math.round((x(dokad) - x(od)) / 28), 1);

  const podpora = (r: number, brzeg: BrzegPlyty, naZewnatrz: 1 | -1) => {
    const px = x(r);
    const dol = y + GRUBOSC_PX;

    if (brzeg === 'swobodny') return null;

    return brzeg === 'podparty' ? <path key={r} className={css.podlozeTarcz} d={`M${px} ${dol}l-7 12h14ZM${px - 11} ${dol + 12}h22${kreskowanie(px - 10, px + 10, dol + 12, 6)}`} /> : <path key={r} className={css.podlozeTarcz} d={`M${px} ${y - 10}V${dol + 10}${kreskowanieSciany(px, y - 10, dol + 10, naZewnatrz)}`} />;
  };

  return (
    <g>
      {kawalki.map(([od, dokad]) => <rect key={od} className={css.tarczaPelna} x={x(od)} y={y} width={x(dokad) - x(od)} height={GRUBOSC_PX} />)}
      {[1, -1].map((s) => podpora(s * a, brzegi.zewnetrzny, s > 0 ? 1 : -1))}
      {b > 0 ? [1, -1].map((s) => podpora(s * b, brzegi.wewnetrzny, s > 0 ? -1 : 1)) : null}
      <g className={css.strzalkaSily} strokeWidth={1.25}>
        {qKNm2 === 0 ? null : kawalki.map(([od, dokad]) => <g key={od}><path d={`M${x(od)} ${y - 20}H${x(dokad)}`} />{Array.from({ length: strzalekQ(od, dokad) + 1 }, (_, i) => strzalka({ px: x(od) + ((x(dokad) - x(od)) * i) / strzalekQ(od, dokad), wartosc: qKNm2, dlugosc: 20, klucz: `${od} ${i}` }))}</g>)}
        {pierscien.pKNm === 0 ? null : [1, -1].map((s) => strzalka({ px: x(s * pierscien.promienM), wartosc: pierscien.pKNm, dlugosc: SILA_PX + 14, klucz: `p${s}` }))}
        {silaWSrodkuKN === 0 || b > 0 ? null : strzalka({ px: x(0), wartosc: silaWSrodkuKN, dlugosc: SILA_PX + 22, klucz: 'P' })}
      </g>
      {qKNm2 === 0 ? null : <text className={css.kat} x={x(-a) - 6} y={y - 14} textAnchor="end">q = {dana(Math.abs(qKNm2))}</text>}
      {pierscien.pKNm === 0 ? null : <text className={css.kat} x={x(pierscien.promienM) + 6} y={y - SILA_PX - 8}>p = {dana(Math.abs(pierscien.pKNm))} kN/m</text>}
      {silaWSrodkuKN === 0 || b > 0 ? null : <text className={css.kat} x={x(0) + 6} y={y - SILA_PX - 16}>P = {dana(Math.abs(silaWSrodkuKN))} kN</text>}
    </g>
  );
}

function Rysunek({ p, plyta: { stan } }: { p: PlytaKolowa; plyta: RozwiazaniePlyty }) {
  const [ramka, szer, element] = useSzerokosc(900);
  const x = (r: number): number => LEWY + ((szer - LEWY - PRAWY) * (r + p.promienM)) / (2 * p.promienM);
  const rs = promienie(p);
  const rs0 = pierwszy(rs, 'promień');
  const wyniki = rs.map((r) => ({ r, s: stan(r) }));
  const wys = WYS_PRZEKROJU + WYKRESY.length * WYS_WYKRESU;

  useLayoutEffect(() => rozsunWRamce(element));

  return (
    <div ref={ramka} className={css.plotno}>
      <svg className={css.wykreslny} width={szer} height={wys} role="group" aria-label="Przekrój płyty przez środek, ugięcie, momenty i siła poprzeczna">
        <Przekroj p={p} x={x} y={WYS_PRZEKROJU - 64} />
        {WYKRESY.map(({ id, nazwa, wDol }, nr) => {
          const os = WYS_PRZEKROJU + (nr + 0.5) * WYS_WYKRESU;
          const naj = najwieksza(rs, (r) => stan(r)[id]);
          const y = (v: number): number => os + ((wDol ? 1 : -1) * v * POLOWA) / (Math.abs(naj.v) || 1);
          const krzywa = (s: 1 | -1): Punkt[] => wyniki.map(({ r, s: q }) => [x(s * r), y(q[id])]);
          const podpisy = [...new Set([rs0, p.promienM, naj.rM])].flatMap((r) => (Math.abs(stan(r)[id]) > NIEWIDOCZNE * Math.abs(naj.v) ? [{ r, v: stan(r)[id] }] : []));

          return (
            <g key={id}>
              {([1, -1] as const).map((s) => <path key={s} className={css.poleLinii} d={`${lamana([[x(s * rs0), os], ...krzywa(s), [x(s * p.promienM), os]])}Z`} />)}
              {([1, -1] as const).map((s) => <path key={`l${s}`} className={css.liniaWplywu} d={lamana(krzywa(s))} />)}
              <path className={css.osKrzywej} d={lamana([[x(-p.promienM), os], [x(p.promienM), os]])} />
              <text className={css.nazwaWezla} x={x(-p.promienM) - 8} y={os + 4} textAnchor="end">{nazwa.replace('_r', 'ᵣ').replace('_φ', 'ᵩ').split(',')[0]}</text>
              {podpisy.map(({ r, v }) => <text key={r} className={css.kat} x={x(r)} y={y(v) + ((wDol ? v > 0 : v < 0) ? 15 : -6)} textAnchor={r === p.promienM ? 'end' : 'middle'}>{W4(v)}</text>)}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const WARUNKI: Record<BrzegPlyty, (r: string, M: number) => string> = {
  utwierdzony: (r) => `w(${r}) = 0,\\quad w'(${r}) = 0`, podparty: (r, M) => `w(${r}) = 0,\\quad M_r(${r}) = ${tex4(M)}`, swobodny: (r, M) => `M_r(${r}) = ${tex4(M)},\\quad Q_r(${r}) = 0`,
};

const NA_ILE_CZESCI = 8;

function kroki(p: PlytaKolowa, plyta: RozwiazaniePlyty): KrokMetody[] {
  const { promienM: a, promienOtworuM: b, gruboscMm, EGPa, nu, brzegi, momentyKNm, qKNm2, silaWSrodkuKN, pierscien } = p;
  const { sztywnoscKNm: D, strefy, stan, reakcje, obciazenieKN } = plyta;
  const od = pierwszy(promienie(p), 'promień');
  const miejsca = Array.from({ length: NA_ILE_CZESCI + 1 }, (_, i) => od + ((a - od) * i) / NA_ILE_CZESCI);
  const reakcja = [...(reakcje.zewnetrzna === null ? [] : [`2\\pi \\cdot ${tex4(a)} \\cdot ${tex4(reakcje.zewnetrzna)}`]), ...(reakcje.wewnetrzna === null ? [] : [`2\\pi \\cdot ${tex4(b)} \\cdot ${reakcje.wewnetrzna < 0 ? `(${tex4(reakcje.wewnetrzna)})` : tex4(reakcje.wewnetrzna)}`])].join(' + ');
  const glowna = reakcje.zewnetrzna ?? reakcje.wewnetrzna ?? 0;

  return [
    {
      id: 'sztywnoscPlyty', tytul: 'Sztywność płyty', wynik: `D = ${tex4(D)}\\;\\text{kNm}`, pytanie: { co: 'D', wartosc: D, jednostka: 'kNm' },
      tresc: <><Wzor tex={`D = \\frac{E h^3}{12(1-\\nu^2)} = \\frac{${tex4(EGPa * 1e6)} \\cdot ${tex4(gruboscMm / 1000)}^3}{12(1 - ${tex4(nu)}^2)} = ${tex4(D)}\\;\\text{kNm}`} /><p>To samo co sztywność zginania belki, tylko na metr szerokości. Mianownik jest mniejszy, bo sąsiednie pasma nie pozwalają zwężać się w bok.</p></>,
    },
    {
      id: 'rozwiazaniePlyty', tytul: 'Równanie płyty i jego rozwiązanie',
      tresc: (
        <>
          <Wzor tex="\frac{1}{r}\frac{d}{dr}\left\{r\,\frac{d}{dr}\left[\frac{1}{r}\frac{d}{dr}\left(r\,\frac{dw}{dr}\right)\right]\right\} = \frac{q}{D}" />
          <Wzor tex="w(r) = C_1 + C_2\,\rho^2 + C_3\ln\rho + C_4\,\rho^2\ln\rho + \frac{q\,a^4}{64\,D}\,\rho^4,\qquad \rho = \frac{r}{a}" />
          <p>Obciążenie i podpory są takie same dookoła, więc ugięcie zależy tylko od r. {b > 0 ? 'Płyta z otworem ma cztery stałe, po dwie z każdego brzegu.' : `W pełnej płycie logarytm dałby w środku nieskończone ugięcie, więc C₃ = 0. ${silaWSrodkuKN === 0 ? 'Siły w środku nie ma, więc C₄ też jest zerem.' : 'C₄ wynika z siły w środku.'}`}</p>
        </>
      ),
    },
    {
      id: 'warunkiPlyty', tytul: 'Warunki na brzegach i stałe',
      tresc: (
        <>
          <Wzor tex={WARUNKI[brzegi.zewnetrzny]('a', momentyKNm.zewnetrzny)} />
          {b > 0 ? <Wzor tex={WARUNKI[brzegi.wewnetrzny]('b', momentyKNm.wewnetrzny)} /> : <Wzor tex={`C_3 = 0,\\qquad C_4 = \\frac{P\\,a^2}{8\\pi D} = ${tex4((1000 * silaWSrodkuKN * a ** 2) / (8 * Math.PI * D))}\\;\\text{mm}`} />}
          {strefy.length > 1 ? <p>Na okręgu r = {W4(pierscien.promienM)} m ugięcie, obrót i M<sub>r</sub> są z obu stron takie same, a Q<sub>r</sub> skacze o p. Dlatego każda strefa ma swoje stałe.</p> : null}
          <Tabela nazwa="Stałe rozwiązania">
            <thead><tr><th scope="col">Strefa</th>{[1, 2, 3, 4].map((i) => <th key={i} scope="col">C<sub>{i}</sub>, mm</th>)}</tr></thead>
            <tbody>{strefy.map((s) => <tr key={s.odM}><th scope="row">{W4(s.odM)} do {W4(s.doM)} m</th>{s.C.map((c, i) => <td key={i}>{W4(1000 * c)}</td>)}</tr>)}</tbody>
          </Tabela>
        </>
      ),
    },
    {
      id: 'silyPlyty', tytul: 'Momenty, siła poprzeczna i ugięcie', wynik: `M_r(${tex4(od)}) = ${tex4(stan(od).MrKNm)}\\;\\tfrac{\\text{kNm}}{\\text{m}}`, pytanie: { co: `M_r(${tex4(od)})`, wartosc: stan(od).MrKNm, jednostka: 'kNm/m' },
      tresc: (
        <>
          <Wzor tex="M_r = -D\left(w'' + \frac{\nu}{r}\,w'\right),\qquad M_\varphi = -D\left(\frac{1}{r}\,w' + \nu\,w''\right),\qquad Q_r = -D\,\frac{d}{dr}\left(w'' + \frac{1}{r}\,w'\right)" />
          <Tabela nazwa="Wielkości wzdłuż promienia">
            <thead><tr><th scope="col">r, m</th><th scope="col">w, mm</th><th scope="col">M<sub>r</sub>, kNm/m</th><th scope="col">M<sub>φ</sub>, kNm/m</th><th scope="col">Q<sub>r</sub>, kN/m</th></tr></thead>
            <tbody>{miejsca.map((r) => ({ r, s: stan(r) })).map(({ r, s }) => <tr key={r}><th scope="row">{W4(r)}</th><td>{W4(s.ugiecieMm)}</td><td><b>{W4(s.MrKNm)}</b></td><td><b>{W4(s.MfiKNm)}</b></td><td>{W4(s.QrKNm)}</td></tr>)}</tbody>
          </Tabela>
          <p>M<sub>r</sub> zgina pasmo wzdłuż promienia, a M<sub>φ</sub> pasmo dookoła. W środku pełnej płyty są równe, bo tam każdy kierunek jest promieniem.</p>
        </>
      ),
    },
    {
      id: 'reakcjePlyty', tytul: 'Reakcje i równowaga', wynik: `V = ${tex4(glowna)}\\;\\tfrac{\\text{kN}}{\\text{m}}`, pytanie: { co: 'V', wartosc: glowna, jednostka: 'kN/m' },
      tresc: (
        <>
          <Wzor tex={`G = q\\,\\pi(a^2 - b^2) + P + 2\\pi c\\,p = ${tex4(obciazenieKN)}\\;\\text{kN}`} />
          <Wzor tex={`\\sum V \\cdot 2\\pi r = ${reakcja} = ${tex4(obciazenieKN)}\\;\\text{kN}`} />
          <p>Reakcja na metr brzegu to siła poprzeczna w tym miejscu. Razy obwód ma dać całe obciążenie{qKNm2 === 0 && silaWSrodkuKN === 0 && pierscien.pKNm === 0 ? ', a tu nie ma żadnego' : ''}.</p>
        </>
      ),
    },
  ];
}

export function PlytaKolowaEkran({ gora }: PropsWlasnychDanych) {
  const p = usePrzemieszczenia((s) => s.plytaKolowa);
  const w = useMemo(() => rozwiazPlyte(p), [p]);

  return <ArkuszWlasnychDanych gora={gora} odpowiedz={<Odpowiedz p={p} w={w} />} dane={<Dane p={p} />}>{w.ok ? <><Rysunek p={p} plyta={w.plyta} /><Kroki kroki={kroki(p, w.plyta)} /></> : null}</ArkuszWlasnychDanych>;
}
