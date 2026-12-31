/** Drgania w kolejności z zajęć: stopnie swobody, podatności, problem własny, postacie, rezonans, amplitudy i momenty dynamiczne. */
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  amplitudyPostaci, czteryCyfry, naRadianyNaSekunde, ocenRezonans, odpowiedz, odPrzypadku, podatnoscSily, silyDynamiczne, silyPostaci, stanSil, stopienSily, tex4, wPunkcie, wykresJednostkowy, type Czestosc, type Drgania, type LiterySztywnosci, type Masa, type Oznaczenia, type Postac, type Praca, type ProfilePretow, type StopienSwobody, type Wymuszenie,
} from '@strzemie/metody';
import { bezResztek } from '@strzemie/uklady';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { macierzTex, podatnosciTex, Szeroki, wektorTex } from './KrokiMacierzy.tsx';
import { krokJedynek, SilyBezwladnosci } from './KrokiJedynek.tsx';
import { krokOrtogonalnosci, krokPostaci } from './KrokiPostaci.tsx';
import { W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import { krokNaprezenDrgan } from './NaprezeniaDrgan.tsx';
import { jestBelka, Plotno } from './Plotno.tsx';
import { dobierzPowiekszenie, Odksztalcona, Podpory, przesuniecieWezla, Schemat, skalaWykresu, Wykres } from './rysunek/index.ts';
import { TabelaRezonansu } from './Rezonans.tsx';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { doMiejsc } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

const strona = (s: StopienSwobody): string => (s.kierunek === 'x' ? 'w prawo' : 'w dół');
const opisStopnia = (s: StopienSwobody): string => `masa ${s.masa + 1} ${strona(s)}`;

export const KrokiDrgan = memo(function KrokiDrgan({ d, wymuszenie: w, czestosc, masy, profile, litery }: { d: Drgania; wymuszenie: Wymuszenie; czestosc: Czestosc; masy: readonly Masa[]; profile: ProfilePretow | null; litery: LiterySztywnosci }) {
  const { o, para, strefa, skala } = usePrzemieszczenia(useShallow((s) => ({ o: s.oznaczenia, para: s.para, strefa: s.strefa, skala: s.skalaPostaci })));
  const n = d.stopnie.length;
  const { EI, m0 } = d;
  // Macierz [B] z zeszytu: podatności razy masy, w wielokrotnościach EI i masy porównawczej.
  const B = d.delta.map((q) => wymagane(d.M[0], 'moment').map((_, k) => q.reduce((s, v, j) => s + (v.razem * EI * wymagane(d.M[j]?.[k], 'moment')) / m0, 0)));
  const jeden = B.map((q, i) => q.map((_, k) => Number(i === k)));
  const wynik = useMemo(() => odpowiedz(d, w), [d, w]);
  const s = stopienSily(d, w);
  const obokMasy = w.masa === 'obok' ? d.podSila?.[w.kierunek] ?? null : null;
  const beta = (m0 * w.p ** 2) / EI;
  const kroki: KrokMetody[] = [
    {
      id: 'stopnie', tytul: 'Stopnie swobody dynamicznej', wynik: `\\text{SSD} = ${n}`, pytanie: { co: '\\text{SSD}', wartosc: n, jednostka: '' },
      tresc: (
        <>
          <ul className={css.litery}>{d.stopnie.map((q, i) => <li key={i}><Wzor tex={`q_{${i + 1}}`} /> <span>{opisStopnia(q)}</span></li>)}</ul>
          {n < 2 * d.masy.length ? <p>Pręty się nie wydłużają, więc masy ruszają się tylko tam, gdzie konstrukcja może się wygiąć.</p> : null}
          <SilyBezwladnosci d={d} />
          <p>W każdej masie stoi siła bezwładności: masa razy przyspieszenie, skierowana przeciwnie do niego. Konstrukcja wygina się od tych sił jak od zwykłego obciążenia.</p>
          {n <= 3 ? d.stopnie.map((_, i) => <Wzor key={i} tex={rownanieRuchuTex(d, i)} />) : <Wzor tex={`q_i(t) = \\Sigma_k\\, \\delta_{ik}\\,\\bigl[-m_k \\ddot q_k(t)\\bigr]`} />}
        </>
      ),
    },
    ...krokJedynek(d, o),
    {
      id: 'podatnosci', tytul: 'Współczynniki podatności', pytanie: { co: `\\delta_{11}\\cdot ${litery}`, wartosc: wymagane(d.delta[0]?.[0], 'współczynnik δ').razem * EI, jednostka: '' },
      tresc: <Podatnosci d={d} para={para} o={o} litery={litery} obokMasy={obokMasy} kierunekSily={w.kierunek} />,
    },
    {
      id: 'wlasny', tytul: 'Częstości drgań własnych', wynik: d.postacie.slice(0, 3).map((q, i) => `\\omega_{${i + 1}} = ${tex4(q.omega)}`).join(',\\; '), pytanie: { co: '\\omega_1', wartosc: wymagane(d.postacie[0], 'postać drgań').omega, jednostka: 'rad/s' },
      tresc: (
        <>
          <Wzor tex={`q_i = A_i\\cos\\omega t, \\qquad \\lambda = \\frac{m\\omega^2}{${litery}}, \\qquad m = ${tex4(1000 * m0)}\\;\\text{kg}`} />
          <Szeroki opis="Problem własny" tex={`\\left(${macierzTex(jeden, 1)} - \\lambda\\,${podatnosciTex(B, 1)}\\right)${wektorTex(d.stopnie.map((_, i) => `A_{${i + 1}}`))} = \\mathbf 0`} />
          <Wzor tex={`\\det\\bigl(${n === 1 ? `1 - ${tex4(wymagane(B[0]?.[0], 'wyraz macierzy B'))}\\lambda` : '\\mathbf 1 - \\lambda\\,\\mathbf B'}\\bigr) = 0 \\;\\Rightarrow\\; ${d.postacie.slice(0, 3).map((q, i) => `\\lambda_{${i + 1}} = ${tex4(q.lambda)}`).join(',\\; ')}`} />
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Częstość</th><th scope="col"><Wzor tex="\lambda" /></th><th scope="col">rad/s</th><th scope="col">Hz</th><th scope="col">Okres, s</th></tr></thead>
            <tbody>{d.postacie.map((q, i) => <tr key={i}><th scope="row"><Wzor tex={`\\omega_{${i + 1}}`} /></th><td>{W4(q.lambda)}</td><td><b>{W4(q.omega)}</b></td><td>{W4(q.omega / (2 * Math.PI))}</td><td>{W4((2 * Math.PI) / q.omega)}</td></tr>)}</tbody>
          </table>
          <Wzor tex={`\\omega_1 = \\sqrt{\\frac{\\lambda_1\\,${litery}}{m}} = \\sqrt{\\frac{${tex4(wymagane(d.postacie[0], 'postać drgań').lambda)} \\cdot ${tex4(1000 * EI)}}{${tex4(1000 * m0)}}} = ${tex4(wymagane(d.postacie[0], 'postać drgań').omega)}\\;\\tfrac{\\text{rad}}{\\text{s}}`} />
          <p>{litery} wchodzi tu w {litery === 'EA' ? 'N' : 'Nm²'}, a masa w kg. Pomyłka w tej zamianie psuje ω przy dobrym λ.</p>
        </>
      ),
    },
    krokPostaci(d, B, skala, <div className={css.wybory} role="group" aria-label="Postacie drgań">{d.postacie.map((q, i) => <MiniaturaPostaci key={i} d={d} q={q} i={i} amplitudy={amplitudyPostaci(q, skala)} />)}</div>),
    ...krokOrtogonalnosci(d, skala),
    {
      id: 'rezonans', tytul: 'Czy grozi rezonans', wynik: `p = ${tex4(w.p)}\\;\\tfrac{\\text{rad}}{\\text{s}}`,
      tresc: (
        <>
          <Wzor tex={czestoscTex(czestosc)} />
          <TabelaRezonansu ocena={ocenRezonans(d, w.p, strefa)} strefa={strefa} />
        </>
      ),
    },
    {
      id: 'amplitudy', tytul: 'Amplitudy i siły bezwładności', pytanie: wynik ? { co: 'A_1', wartosc: 1000 * wymagane(wynik.A[0], 'wyraz macierzy A'), jednostka: 'mm' } : undefined,
      tresc: wynik ? (
        <>
          <Wzor tex={`\\beta = \\frac{m p^2}{${litery}} = ${tex4(beta)}, \\qquad P_0 = ${tex4(w.P)}\\;\\text{kN}`} />
          <Szeroki opis="Równania drgań wymuszonych" tex={`${macierzTex(B.map((q, i) => q.map((v, k) => Number(i === k) - beta * v)), 1)}${wektorTex(d.stopnie.map((_, i) => `A_{${i + 1}}`))} = ${wektorTex(wymagane(podatnoscSily(d, w), 'podatność').map((q) => q.razem * EI * w.P))}\\frac{1}{${litery}}`} />
          <Tabela nazwa="Amplitudy">
            <thead><tr><th scope="col">Współrzędna</th><th scope="col">A, mm</th><th scope="col">Bez drgań, mm</th><th scope="col"><Pojecie tytul="Siła bezwładności" tresc="Masa razy p² razy amplituda. Działa w tę stronę, w którą masa jest akurat wychylona.">B = p²·m·A, kN</Pojecie></th>{obokMasy ? null : <th scope="col"><Pojecie tytul="Siła dynamiczna" tresc="Siła bezwładności razem z siłą wymuszającą, jeśli działa na tę masę. Tymi siłami obciąża się konstrukcję.">B + P, kN</Pojecie></th>}</tr></thead>
            <tbody>{d.stopnie.map((q, i) => <tr key={i}><th scope="row"><Wzor tex={`q_{${i + 1}}`} /> <small>{opisStopnia(q)}</small></th><td><b>{W4(1000 * wymagane(wynik.A[i], 'wyraz macierzy A'))}</b></td><td>{W4(1000 * wymagane(wynik.statyczne[i], 'siły statyczne'))}</td><td>{W4(wymagane(wynik.B[i], 'wyraz macierzy B'))}</td>{obokMasy ? null : <td>{W4(wymagane(silyDynamiczne(d, w, wynik)[i], 'siły dynamiczne'))}</td>}</tr>)}</tbody>
          </Tabela>
          {obokMasy ? <p>Siła działa obok masy, więc na konstrukcję działa osobno: {W4(w.P)} kN w swoim punkcie i B na każdej masie.</p> : null}
          {s !== null && wymagane(wynik.A[s], 'wyraz macierzy A') < 0 ? <p>Minus przy masie z siłą znaczy, że masa idzie w lewo, gdy siła pcha w prawo. Tak jest powyżej częstości własnej.</p> : null}
        </>
      ) : <p>Przy samej częstości własnej amplituda bez tłumienia nie ma końca.</p>,
    },
    { id: 'momenty', tytul: 'Obwiednia momentów dynamicznych', tresc: wynik ? <Obwiednia d={d} F={silyDynamiczne(d, w, wynik)} masy={masy} /> : <p>W rezonansie nie ma skończonych momentów.</p> },
    ...(wynik ? [krokNaprezenDrgan(d, silyDynamiczne(d, w, wynik), profile)] : []),
  ];

  return <Kroki kroki={kroki} />;
});

function rownanieRuchuTex({ stopnie, M }: Drgania, i: number): string {
  const bezwladnosc = M.map((wiersz) => wiersz.flatMap((masaTon, k) => (masaTon === 0 ? [] : [`-${tex4(1000 * masaTon)}\\,\\ddot q_{${k + 1}}(t)`])).join(' '));

  return `q_{${i + 1}}(t) = ${stopnie.map((_, k) => `\\delta_{${i + 1}${k + 1}}\\,\\bigl[${wymagane(bezwladnosc[k], 'siła bezwładności')}\\bigr]`).join(' + ')}`;
}

function czestoscTex(czestosc: Czestosc): string {
  const { wartosc, jednostka } = czestosc;
  const p = `${tex4(naRadianyNaSekunde(czestosc))}\\;\\tfrac{\\text{rad}}{\\text{s}}`;

  if (jednostka === 'obr/min') return `p = \\frac{2\\pi n}{60} = \\frac{2\\pi \\cdot ${tex4(wartosc)}}{60} = ${p}`;

  return jednostka === 'Hz' ? `p = 2\\pi f = 2\\pi \\cdot ${tex4(wartosc)} = ${p}` : `p = ${p}`;
}

const indeks = (q: number | 'P'): string => (q === 'P' ? 'P' : String(q + 1));

const stopienZKoncem = (d: Drgania, k: number | 'P', kierunekSily: 'x' | 'y') => (k === 'P' ? `dobok${kierunekSily}` : `d${wymagane(d.stopnie[k], 'stopień swobody').masa}${wymagane(d.stopnie[k], 'stopień swobody').kierunek}`);

function Podatnosci({ d, para, o, litery, obokMasy, kierunekSily }: { d: Drgania; para: string; o: Oznaczenia; litery: LiterySztywnosci; obokMasy: readonly Praca[] | null; kierunekSily: 'x' | 'y' }) {
  const pary: { id: string; i: number; k: number | 'P'; praca: Praca }[] = [
    ...d.stopnie.flatMap((_, i) => d.stopnie.slice(i).map((_q, j) => ({ id: `${i + 1},${i + j + 1}`, i, k: i + j, praca: wymagane(d.delta[i]?.[i + j], 'współczynnik δ') }))),
    ...(obokMasy ?? []).map((praca, i) => ({ id: `${i + 1},P`, i, k: 'P' as const, praca })),
  ];
  const { id, i, k, praca } = pary.find((p) => p.id === para) ?? wymagane(pary[0], 'para');
  const stan = (q: number | 'P') => odPrzypadku(d.podstawowy, stopienZKoncem(d, q, kierunekSily));
  return (
    <>
      <p>Siła 1 stoi po kolei w każdej współrzędnej. Dalej jest to samo mnożenie wykresów co w metodzie sił.</p>
      <div className={css.pary} role="group" aria-label="Współczynnik do rozpisania">
        {pary.map((p) => <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => ustaw({ para: p.id })}><span className="tylko-czytnik">{`δ${p.i + 1}${indeks(p.k)} = ${W4(p.praca.razem * d.EI)} przez ${litery}`}</span><span aria-hidden><Wzor tex={`\\delta_{${p.i + 1}${indeks(p.k)}} = \\frac{${tex4(p.praca.razem * d.EI)}}{${litery}}`} /></span></button>)}
      </div>
      <Mnozenie key={id} rzeczywisty={stan(k)} jednostkowy={stan(i)} praca={praca} EI={d.EI} litery={litery} nazwy={{ rzeczywisty: k === 'P' ? 'M_P' : wykresJednostkowy(o, 'M', k + 1), jednostkowy: wykresJednostkowy(o, 'M', i + 1), wynik: `\\delta_{${i + 1}${indeks(k)}}` }} jednostki={{ rzeczywisty: 'm', jednostkowy: 'm' }} />
    </>
  );
}

function MiniaturaPostaci({ d, q, i, amplitudy }: { d: Drgania; q: Postac; i: number; amplitudy: readonly number[] }) {
  const wybrana = usePrzemieszczenia((s) => s.postac === i);
  const r = useMemo(() => stanSil(d, silyPostaci(d, q)), [d, q]);
  const { uklad } = d;
  return (
    <button type="button" aria-pressed={wybrana} onClick={() => ustaw({ postac: i })}>
      <Plotno uklad={uklad} margines={{ gora: 34, prawo: 26, dol: 34, lewo: 26 }} najwyzej={130} opis="" poczatkowa={200} svg={{ 'aria-hidden': true }}>
        {(rzut) => {
          const razy = dobierzPowiekszenie(r.wynik, r.stan, rzut, 20);
          return (
            <>
              <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} /><Odksztalcona wynik={r.wynik} stan={r.stan} rzut={rzut} powiekszenie={razy} cienka />
              {d.masy.map((m) => { const w = wymagane(uklad.wezly[m.nr], 'węzeł'); const [x, y] = rzut.px(w.x, w.y); const [dx, dy] = przesuniecieWezla(r.stan, m.nr, rzut, razy); return <circle key={m.wezel} className={css.przegubMaly} cx={x + dx} cy={y + dy} r={4.5} />; })}
            </>
          );
        }}
      </Plotno>
      <span><Wzor tex={`\\omega_{${i + 1}} = ${tex4(q.omega)}`} /></span><br /><small>{amplitudy.map((v) => czteryCyfry(doMiejsc(v, 3))).join(' : ')}</small>
    </button>
  );
}

/** Momenty w obu skrajnych chwilach, a do tego stały moment od ciężaru mas. */
function Obwiednia({ d, F, masy }: { d: Drgania; F: readonly number[]; masy: readonly Masa[] }) {
  const { uklad } = d;
  const belka = jestBelka(uklad);
  const { plus, minus, ciezar } = useMemo(() => ({ plus: stanSil(d, F), minus: stanSil(d, F.map((v) => -v)), ciezar: stanSil(d, [], 1) }), [d, F]);
  const wiersze = uklad.prety.flatMap((p, nr) => ([['od', 0], ['do', wymagane(d.podstawowy.model.prety[nr], 'pręt').L]] as const).map(([k, x]) => ({ gdzie: `${p[k]}, pręt ${p.id}`, dyn: Math.abs(wPunkcie(plus, nr, 'M', x)), stat: wPunkcie(ciezar, nr, 'M', x) })));
  const naj = Math.max(...wiersze.map((v) => Math.max(v.dyn, Math.abs(v.stat))), 1e-9);
  return (
    <>
      <p>Siły bezwładności i siła wymuszająca zmieniają zwrot dwa razy na okres, więc moment leży raz po jednej, raz po drugiej stronie. Ciężar mas ({masy.map((m) => W4(m.m)).join(', ')} kg, g = 10 m/s²) działa cały czas.</p>
      <div className={css.stany} data-belka={belka || undefined}>
        {[{ nazwa: 'M_d\\;[\\text{kNm}]', opis: 'Obwiednia momentów dynamicznych', stany: [plus, minus] }, { nazwa: 'M_{st}\\;[\\text{kNm}]', opis: 'Momenty od ciężaru mas', stany: [ciezar] }].map(({ nazwa, opis, stany }) => (
          <figure key={opis}>
            <figcaption><Wzor tex={nazwa} /></figcaption>
            <Plotno uklad={uklad} margines={belka ? { gora: 60, prawo: 40, dol: 62, lewo: 40 } : { gora: 54, prawo: 92, dol: 46, lewo: 88 }} najwyzej={belka ? 140 : 270} opis={opis} poczatkowa={340}>
              {(rzut) => <><Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} />{stany.map((r, i) => <Wykres key={i} wynik={r.wynik} stan={r.stan} wielkosc="M" rzut={rzut} skala={skalaWykresu(r.wynik, r.stan, 'M', 38)} {...(i === 0 && { zapis: W4 })} />)}</>}
            </Plotno>
          </figure>
        ))}
      </div>
      <Tabela nazwa="Momenty dynamiczne i od ciężaru">
        <thead><tr><th scope="col">Miejsce</th><th scope="col">Dynamiczny, kNm</th><th scope="col">Od ciężaru, kNm</th><th scope="col">Najwięcej razem</th></tr></thead>
        <tbody>{wiersze.filter((v) => Math.max(v.dyn, Math.abs(v.stat)) > 1e-6 * naj).map((v) => <tr key={v.gdzie}><th scope="row">{v.gdzie}</th><td>± {W4(v.dyn)}</td><td>{W4(bezResztek(v.stat, naj))}</td><td><b>{W4(v.dyn + Math.abs(v.stat))}</b></td></tr>)}</tbody>
      </Tabela>
      <p>Bez współczynników obciążenia. Te dochodzą dopiero przy naprężeniach.</p>
    </>
  );
}
