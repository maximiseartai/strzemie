import {
  katLuku, momentNaLuku, momentOdJedynki, odksztalconyLuk, przemieszczenieKonca, punktLuku, rozwiazLuk, tex4,
  type CalkaLuku, type FunkcjaKata, type KierunekNaLuku, type Luk, type MomentLuku, type RozwiazanieLuku, type SilyNaKoncu,
} from '@strzemie/metody';
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { grot, luk as lukGrotu } from '../schemat/ksztalty.ts';
import { PoleLiczbowe, Segmenty, Wybor } from '../ui/index.tsx';
import { ArkuszWlasnychDanych, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import { W4 } from './liczby.ts';
import { lamana } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const SZUKANE = [{ wartosc: 'poziomo', etykieta: 'Poziomo' }, { wartosc: 'pionowo', etykieta: 'Pionowo' }, { wartosc: 'obrot', etykieta: 'Obrót' }] as const;

const KONCE = [{ wartosc: 'zBoku', etykieta: 'Z boku' }, { wartosc: 'naGorze', etykieta: 'Na górze' }] as const;

const PODPORY = [{ wartosc: 'brak', etykieta: 'Bez podpory' }, { wartosc: 'pionowo', etykieta: 'Podpora trzyma w pionie' }, { wartosc: 'poziomo', etykieta: 'Podpora trzyma w poziomie' }] as const;

const STRONY = { poziomo: ['w prawo', 'w lewo'], pionowo: ['w dół', 'w górę'], obrot: ['zgodnie z zegarem', 'przeciwnie do zegara'] } as const;

const SYMBOL = { poziomo: 'u', pionowo: 'v', obrot: '\\varphi_K' } as const;

const FUNKCJA_TEX: Record<FunkcjaKata, string> = { 1: '1', sin: '\\sin\\varphi', cos: '\\cos\\varphi', sin2: '\\sin^2\\varphi', cos2: '\\cos^2\\varphi', sincos: '\\sin\\varphi\\cos\\varphi' };

const [WYSOKOSC, MARGINES, PROBEK, NAJWIEKSZE_UGIECIE_PX, NAJWIEKSZY_MOMENT_PX] = [360, 70, 60, 34, 40];

const zmien = (zmiana: Partial<Luk>): void => ustaw((s) => ({ luk: { ...s.luk, ...zmiana } }));

const zmienSile = (zmiana: Partial<SilyNaKoncu>): void => ustaw((s) => ({ luk: { ...s.luk, sily: { ...s.luk.sily, ...zmiana } } }));

const tysieczne = (calka: CalkaLuku, EI: number): number => (1000 * calka.razyEI) / EI;

const jednostka = (k: KierunekNaLuku): string => (k === 'obrot' ? 'mrad' : 'mm');

function zdanie(luk: Luk, r: RozwiazanieLuku, k: KierunekNaLuku): string {
  const v = tysieczne(przemieszczenieKonca(luk, r, k), luk.EI);

  if (v === 0) return k === 'obrot' ? 'Koniec łuku się nie obróci' : 'Koniec łuku nie ruszy się w tym kierunku';

  return `Koniec łuku ${k === 'obrot' ? 'obróci się' : 'przesunie się'} o ${W4(Math.abs(v))}\u202f${jednostka(k)} ${STRONY[k][v > 0 ? 0 : 1]}`;
}

export function LukKolowy({ gora }: PropsWlasnychDanych) {
  const luk = usePrzemieszczenia((s) => s.luk);
  const szukane = usePrzemieszczenia((s) => s.szukaneNaLuku);
  const { sztywnosc } = useSymbole();
  const r = rozwiazLuk(luk);
  const { sily } = luk;

  const odpowiedz = (
    <>
      <Segmenty<KierunekNaLuku> nazwa="Czego szukam" wartosc={szukane} opcje={SZUKANE} onZmiana={(szukaneNaLuku) => ustaw({ szukaneNaLuku })} />
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>{zdanie(luk, r, szukane)}</h1></div>
    </>
  );

  const dane = (
    <section className={css.dane} aria-label="Dane łuku">
      <div className={css.podanaLinia}>
        <Segmenty<Luk['wolnyKoniec']> nazwa="Gdzie jest wolny koniec" wartosc={luk.wolnyKoniec} opcje={KONCE} onZmiana={(wolnyKoniec) => zmien({ wolnyKoniec })} />
        <PoleLiczbowe etykieta="Promień R" jednostka="m" krok={0.5} min={0.1} max={1000} miejsca={3} wartosc={luk.promienM} onZmiana={(promienM) => zmien({ promienM })} />
        <PoleLiczbowe etykieta="Kąt łuku α" jednostka="°" krok={15} min={5} max={180} miejsca={2} wartosc={luk.katStopnie} onZmiana={(katStopnie) => zmien({ katStopnie })} />
        <PoleLiczbowe etykieta={`Sztywność ${sztywnosc}`} jednostka="kNm²" krok={1000} min={1} max={1e9} miejsca={1} wartosc={luk.EI} onZmiana={(EI) => zmien({ EI })} />
        <PoleLiczbowe etykieta="Siła w prawo H" jednostka="kN" krok={5} min={-1e6} max={1e6} miejsca={3} wartosc={sily.poziomoKN} onZmiana={(poziomoKN) => zmienSile({ poziomoKN })} />
        <PoleLiczbowe etykieta="Siła w dół P" jednostka="kN" krok={5} min={-1e6} max={1e6} miejsca={3} wartosc={sily.pionowoKN} onZmiana={(pionowoKN) => zmienSile({ pionowoKN })} />
        <PoleLiczbowe etykieta="Moment M" jednostka="kNm" krok={5} min={-1e6} max={1e6} miejsca={3} wartosc={sily.momentKNm} onZmiana={(momentKNm) => zmienSile({ momentKNm })} />
        <Wybor nazwa="Podpora na końcu" wartosc={luk.podpartyNaKoncu ?? 'brak'} opcje={PODPORY} onZmiana={(v) => zmien({ podpartyNaKoncu: v === 'brak' ? null : v })} />
      </div>
    </section>
  );

  return <ArkuszWlasnychDanych gora={gora} odpowiedz={odpowiedz} dane={dane}><Rysunek luk={luk} r={r} /><Kroki kroki={kroki(luk, r, szukane, sztywnosc)} /></ArkuszWlasnychDanych>;
}

type Px = readonly [number, number];

function Rysunek({ luk, r }: { luk: Luk; r: RozwiazanieLuku }) {
  const [ramka, szer] = useSzerokosc(900);
  const alfa = katLuku(luk);
  const punkty = Array.from({ length: PROBEK + 1 }, (_, i) => punktLuku(luk, (alfa * i) / PROBEK));
  const zeSrodkiem = [...punkty, { x: 0, y: 0 }];
  const [x0, x1, y0, y1] = [Math.min(...zeSrodkiem.map((p) => p.x)), Math.max(...zeSrodkiem.map((p) => p.x)), Math.min(...zeSrodkiem.map((p) => p.y)), Math.max(...zeSrodkiem.map((p) => p.y))];
  const skala = Math.min((szer - 2 * MARGINES) / (x1 - x0), (WYSOKOSC - 2 * MARGINES) / (y1 - y0));
  const px = (x: number, y: number): Px => [szer / 2 + (x - (x0 + x1) / 2) * skala, WYSOKOSC / 2 - (y - (y0 + y1) / 2) * skala];
  const ugiety = odksztalconyLuk(luk, r, PROBEK);
  const najdalej = Math.max(...ugiety.map((q) => Math.hypot(q.u, q.v)), 1e-12);
  const najM = Math.max(...punkty.map((q) => Math.abs(momentNaLuku(r.ostateczny, q.fi))), 1e-9);
  const os = punkty.map((q) => px(q.x, q.y));

  const wykres = punkty.map((q): Px => {
    const [x, y] = px(q.x, q.y);
    const naZewnatrz = [q.x / luk.promienM, -q.y / luk.promienM] as const;
    const h = (momentNaLuku(r.ostateczny, q.fi) * NAJWIEKSZY_MOMENT_PX) / najM;

    return [x - h * naZewnatrz[0], y - h * naZewnatrz[1]];
  });

  const ugietaOs = ugiety.map((q, i): Px => {
    const [x, y] = wymagane(os[i], 'oś');

    return [x + (q.u * NAJWIEKSZE_UGIECIE_PX) / najdalej, y + (q.v * NAJWIEKSZE_UGIECIE_PX) / najdalej];
  });

  const [srodek, koniec, utwierdzenie] = [px(0, 0), wymagane(os[0], 'oś'), wymagane(os.at(-1), 'oś')];
  const polowa = punktLuku(luk, alfa / 3);
  const promien = [(utwierdzenie[0] - srodek[0]) / (luk.promienM * skala), (utwierdzenie[1] - srodek[1]) / (luk.promienM * skala)] as const;

  return (
    <div ref={ramka} className={css.plotno}>
      <svg className={css.lukKolowy} width={szer} height={WYSOKOSC} role="group" aria-label="Łuk kołowy z wykresem momentów i odkształceniem">
        <path className={css.promien} d={`${lamana([srodek, koniec])}${lamana([srodek, px(polowa.x, polowa.y)])}`} />
        <text className={css.kat} x={(srodek[0] + koniec[0]) / 2} y={(srodek[1] + koniec[1]) / 2 - 6}>R</text>
        <text className={css.kat} x={srodek[0] + (px(polowa.x, polowa.y)[0] - srodek[0]) * 0.45 + 10} y={srodek[1] + (px(polowa.x, polowa.y)[1] - srodek[1]) * 0.45}>φ</text>
        <path className={css.poleLinii} d={`${lamana([...os, ...wykres.toReversed()])}Z`} />
        <path className={css.liniaWplywu} d={lamana(wykres)} />
        <path className={css.lukBelki} d={lamana(os)} />
        <path className={css.lukUgiety} d={lamana(ugietaOs)} />
        <path className={css.lukBelki} d={lamana([[utwierdzenie[0] - 16 * promien[0], utwierdzenie[1] - 16 * promien[1]], [utwierdzenie[0] + 16 * promien[0], utwierdzenie[1] + 16 * promien[1]]])} />
        <SilyKonca luk={luk} koniec={koniec} />
        <text className={css.kat} x={wymagane(wykres.at(-1), 'wykres')[0] - 14 * promien[0]} y={wymagane(wykres.at(-1), 'wykres')[1] - 14 * promien[1] + 16} textAnchor="middle">{W4(Math.abs(momentNaLuku(r.ostateczny, alfa)))} kNm</text>
      </svg>
    </div>
  );
}

function SilyKonca({ luk: { wolnyKoniec, sily: { poziomoKN: H, pionowoKN: V, momentKNm: M }, podpartyNaKoncu }, koniec: [x, y] }: { luk: Luk; koniec: Px }) {
  const strzalka = (dx: number, dy: number, tekst: string) => {
    const naZewnatrz = wolnyKoniec === 'zBoku' ? dy > 0 : dx < 0;
    const [poczatek, ostrze, podpis] = naZewnatrz ? [8, 52, 66] : [-50, -6, -58];

    return (
      <g key={tekst}>
        <path d={lamana([[x + poczatek * dx, y + poczatek * dy], [x + (ostrze - 8) * dx, y + (ostrze - 8) * dy]])} strokeWidth={2} /><path d={grot(x + ostrze * dx, y + ostrze * dy, dx, dy, 10)} />
        <text x={x + podpis * dx} y={y + podpis * dy + 4} textAnchor={dx === 0 ? 'middle' : podpis * dx < 0 ? 'end' : 'start'}>{tekst}</text>
      </g>
    );
  };

  const moment = M > 0 ? lukGrotu(x, y, 22, 22, 150, 390, 9) : lukGrotu(x, y, 22, 22, 30, -210, 9);

  return (
    <g className={css.odczytanaSila} pointerEvents="none">
      {H === 0 ? null : strzalka(Math.sign(H), 0, `H = ${W4(Math.abs(H))} kN`)}
      {V === 0 ? null : strzalka(0, Math.sign(V), `P = ${W4(Math.abs(V))} kN`)}
      {M === 0 ? null : <><path className={css.momentKonca} d={moment.linia} /><path d={moment.grot} /><text x={x + 28} y={y - 20}>M = {W4(Math.abs(M))} kNm</text></>}
      {podpartyNaKoncu === null ? null : <circle className={css.przegub} cx={podpartyNaKoncu === 'poziomo' ? x + 9 : x} cy={podpartyNaKoncu === 'pionowo' ? y + 9 : y} r={6} />}
    </g>
  );
}

const minus = (znak: number): string => (znak < 0 ? '-' : '');

const sameJedynki = (k: KierunekNaLuku): SilyNaKoncu => ({ poziomoKN: Number(k === 'poziomo'), pionowoKN: Number(k === 'pionowo'), momentKNm: Number(k === 'obrot') });

function wzorMomentu({ wolnyKoniec, promienM: R }: Luk, { poziomoKN: H, pionowoKN: V, momentKNm: M }: SilyNaKoncu, jedynka: boolean): string {
  const ramie = { H: wolnyKoniec === 'zBoku' ? 'R\\sin\\varphi' : 'R(1-\\cos\\varphi)', P: wolnyKoniec === 'zBoku' ? 'R(1-\\cos\\varphi)' : 'R\\sin\\varphi' };
  const [zH, zP, zM] = wolnyKoniec === 'zBoku' ? [1, -1, -1] : [1, -1, 1];

  const wyrazy = [{ v: V, znak: zP, litera: 'P', razy: ramie.P }, { v: H, znak: zH, litera: 'H', razy: ramie.H }, { v: M, znak: zM, litera: 'M', razy: '' }].filter((q) => q.v !== 0);
  const literami = zPlusem(wyrazy.map((q) => `${minus(q.znak)}${jedynka ? (q.razy === '' ? '1' : `1 \\cdot ${q.razy}`) : `${q.litera}\\,${q.razy}`}`));
  const liczbami = zPlusem(wyrazy.map((q) => `${minus(q.znak * Math.sign(q.v))}${tex4(Math.abs(q.v))}${q.razy === '' ? '' : ` \\cdot ${q.razy.replace('R', tex4(R))}`}`));

  return wyrazy.length === 0 ? '0' : jedynka ? literami : `${literami} = ${liczbami}`;
}

function postac({ stala, sinus, cosinus }: MomentLuku): string {
  const skala = najwiekszyModul([stala, sinus, cosinus]);
  const wyrazy = [{ v: stala, funkcja: '' }, { v: sinus, funkcja: '\\,\\sin\\varphi' }, { v: cosinus, funkcja: '\\,\\cos\\varphi' }];

  return zPlusem(wyrazy.flatMap(({ v, funkcja }) => (bezResztek(v, skala) === 0 ? [] : [`${tex4(v)}${funkcja}`]))) || '0';
}

function Calka({ calka, alfa }: { calka: CalkaLuku; alfa: string }) {
  if (calka.wyrazy.length === 0) return <p>Jeden z momentów jest wszędzie zerem, więc całka też.</p>;

  return (
    <Tabela nazwa="Całki po kącie">
      <thead><tr><th scope="col">Funkcja</th><th scope="col">Współczynnik</th><th scope="col"><Wzor tex={`\\int_0^{${alfa}}`} /></th><th scope="col">Iloczyn</th></tr></thead>
      <tbody>{calka.wyrazy.map((q) => <tr key={q.funkcja}><th scope="row"><Wzor tex={FUNKCJA_TEX[q.funkcja]} /></th><td>{W4(q.wspolczynnik)}</td><td>{W4(q.calka)}</td><td><b>{W4(q.wspolczynnik * q.calka)}</b></td></tr>)}</tbody>
    </Tabela>
  );
}

function kroki(luk: Luk, r: RozwiazanieLuku, szukane: KierunekNaLuku, sztywnosc: string): KrokMetody[] {
  const { promienM: R, wolnyKoniec, EI, katStopnie } = luk;
  const alfa = `${tex4(katStopnie)}^\\circ`;
  const jedynka = momentOdJedynki(luk, szukane);
  const calka = przemieszczenieKonca(luk, r, szukane);
  const [x, y] = wolnyKoniec === 'zBoku' ? ['R\\cos\\varphi', 'R\\sin\\varphi'] : ['R\\sin\\varphi', 'R\\cos\\varphi'];
  const suma = (c: CalkaLuku): string => tex4(c.razyEI / R);
  const wynik = tysieczne(calka, EI);

  return [
    {
      id: 'geometriaLuku', tytul: 'Łuk w funkcji kąta',
      tresc: (
        <>
          <Wzor tex={`x = ${x},\\qquad y = ${y},\\qquad ds = R\\,d\\varphi`} />
          <p>Kąt φ liczy się od wolnego końca, więc moment w przekroju dają tylko siły z tego końca, bez reakcji. x i y mierzy się od środka koła.</p>
        </>
      ),
    },
    {
      id: 'momentyLuku', tytul: 'Momenty w przekroju φ',
      tresc: (
        <>
          <Wzor tex={`M_P(\\varphi) = ${wzorMomentu(luk, luk.sily, false)}`} />
          <Wzor tex={`\\bar M(\\varphi) = ${wzorMomentu(luk, sameJedynki(szukane), true)}`} />
          <p>Plus oznacza rozciąganie od strony środka koła. Jedynka stoi na wolnym końcu w szukanym kierunku.</p>
        </>
      ),
    },
    ...(r.nadliczbowa && luk.podpartyNaKoncu ? [{
      id: 'nadliczbowaLuku', tytul: 'Podpora na końcu z metody sił', wynik: `X_1 = ${tex4(r.nadliczbowa.X)}\\;\\text{kN}`, pytanie: { co: 'X_1', wartosc: r.nadliczbowa.X, jednostka: 'kN' },
      tresc: (
        <>
          <Wzor tex={`M_1(\\varphi) = ${wzorMomentu(luk, sameJedynki(luk.podpartyNaKoncu), true)}`} />
          <Wzor tex={`\\delta_{11} = \\frac{R}{${sztywnosc}} \\int_0^{${alfa}} M_1^2\\,d\\varphi = \\frac{${tex4(r.nadliczbowa.delta11.razyEI)}}{${sztywnosc}},\\qquad \\delta_{1P} = \\frac{R}{${sztywnosc}} \\int_0^{${alfa}} M_1 M_P\\,d\\varphi = \\frac{${tex4(r.nadliczbowa.delta1P.razyEI)}}{${sztywnosc}}`} />
          <Wzor tex={`X_1 = -\\frac{\\delta_{1P}}{\\delta_{11}} = ${tex4(r.nadliczbowa.X)}\\;\\text{kN}`} />
          <Wzor tex={`M(\\varphi) = M_P + X_1 M_1 = ${postac(r.ostateczny)}`} />
          <p>Podpora działa {STRONY[luk.podpartyNaKoncu][r.nadliczbowa.X > 0 ? 0 : 1]}. Siłę 1 można teraz postawić na łuku bez podpory, bo tak mówi twierdzenie redukcyjne.</p>
        </>
      ),
    } satisfies KrokMetody] : []),
    {
      id: 'calkaLuku', tytul: 'Całka po kącie', wynik: `${SYMBOL[szukane]} = ${tex4(wynik)}\\;\\text{${jednostka(szukane)}}`, pytanie: { co: SYMBOL[szukane], wartosc: wynik, jednostka: jednostka(szukane) },
      tresc: (
        <>
          <Wzor tex={`${SYMBOL[szukane]} = \\int \\frac{M \\bar M}{${sztywnosc}}\\,ds = \\frac{R}{${sztywnosc}} \\int_0^{${alfa}} M(\\varphi)\\,\\bar M(\\varphi)\\,d\\varphi`} />
          <div className={css.uklad}><Wzor tex={`M = ${postac(r.ostateczny)}`} /><Wzor tex={`\\bar M = ${postac(jedynka)}`} /></div>
          <Calka calka={calka} alfa={alfa} />
          <Wzor tex={`${SYMBOL[szukane]} = \\frac{${tex4(R)}}{${tex4(EI)}} \\cdot ${calka.razyEI < 0 ? `(${suma(calka)})` : suma(calka)} = ${tex4(wynik)}\\;\\text{${jednostka(szukane)}}`} />
          <p>Plus to {STRONY[szukane][0]}, a minus {STRONY[szukane][1]}. Liczy się samo zginanie, bo w smukłym łuku reszta jest dużo mniejsza.</p>
        </>
      ),
    },
  ];
}
