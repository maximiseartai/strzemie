import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Weight } from 'lucide-react';
import { drganiaZMasa, grupaPreta, podzielPrety, pretCalosci, ruchElementu, tex4, type DrganiaZMasa, type Element, type MasaElementu, type PostacDrgan, type ProfilePretow, type WyrazMasy } from '@strzemie/metody';
import { pierwszy, wymagane } from '@strzemie/silnik/wspolne';
import { doCyfr } from '@strzemie/silnik/zapis';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { KOLYSANIE_MS, useKolysanie } from '../stan/kolysanie.ts';
import { PoleLiczbowe, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { macierzTex, Szeroki, symbolPrzemieszczenia, wektorTex, WyborElementu } from './KrokiMacierzy.tsx';
import { W4, zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { lamana, Nazwy, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, type Punkt, type Rzut } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const MASA_NA_POCZATEK = 30;

const KG_NA_M_Z_CM2_STALI = 0.785;

const masaNaStart = (profile: ProfilePretow | null | undefined, pret: string): number => (profile ? KG_NA_M_Z_CM2_STALI * wymagane(profile.grupy[grupaPreta(profile, pret)], `profil pręta ${pret}`).profil.A : MASA_NA_POCZATEK);

const [POKAZANE_POSTACIE, NAJDALEJ_PX, PROBEK, GESTY_PODZIAL] = [3, 46, 24, 8];

const wybranaPostac = (d: DrganiaZMasa, nr: number): PostacDrgan => wymagane(d.postacie[nr], `postać ${nr + 1}`);

const nazwaPostaci = (nr: number): string => `Postać ${nr + 1}`;

export function MasaPretow({ podstawa, gora, najwyzej }: PropsMetody) {
  const masy = usePrzemieszczenia((s) => s.masyPretow);
  const { uklad } = podstawa;
  const { profile } = podstawa.zadanie;

  const masa = useMemo(() => (czesc: string): number => {
    const pret = pretCalosci(czesc);

    return masy[pret] ?? masaNaStart(profile, pret);
  }, [masy, profile]);

  const wynik = useMemo(() => drganiaZMasa(uklad, masa), [uklad, masa]);
  const dane = <DaneMasy prety={uklad.prety.map((p) => p.id)} masa={masa} />;

  if (!wynik.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>To nie zadrga</h1><p>{wynik.powod}</p></div>} />;

  return <Policzone {...{ podstawa, gora, najwyzej, dane, masa }} d={wynik.drgania} />;
}

function DaneMasy({ prety, masa }: { prety: readonly string[]; masa: (pret: string) => number }) {
  const wartosci = [...new Set(prety.map(masa))];

  return (
    <section className={css.dane} aria-label="Masa prętów">
      <WierszDanych znak={Weight} nazwa="Masa prętów" streszczenie={wartosci.length === 1 ? `${W4(pierwszy(wartosci, 'masa pręta'))}\u202fkg/m` : 'różna'}>
        {prety.map((id) => <PoleLiczbowe key={id} etykieta={`Pręt ${id}`} jednostka="kg/m" krok={5} min={0.1} max={1e5} miejsca={2} wartosc={doCyfr(masa(id), 5)} onZmiana={(v) => ustaw((s) => ({ masyPretow: { ...s.masyPretow, [id]: v } }))} />)}
      </WierszDanych>
    </section>
  );
}

function Policzone({ d, masa, podstawa, gora, najwyzej, dane }: Omit<PropsMetody, 'wynik'> & { d: DrganiaZMasa; masa: (pret: string) => number; dane: React.ReactNode }) {
  const wybrana = Math.min(usePrzemieszczenia((s) => s.postac) ?? 0, Math.min(d.postacie.length, POKAZANE_POSTACIE) - 1);
  const gra = useKolysanie((s) => s.gra);
  const postac = wybranaPostac(d, wybrana);

  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      {d.postacie.length > 1 ? <Segmenty nazwa="Postać drgań" wartosc={String(wybrana)} opcje={d.postacie.slice(0, POKAZANE_POSTACIE).map((_, i) => ({ wartosc: String(i), etykieta: nazwaPostaci(i) }))} onZmiana={(v) => ustaw({ postac: Number(v) })} /> : null}
      <h1 className={css.zdanie}><span className={css.liczba}>ω<sub>{wybrana + 1}</sub> = {zJednostka(postac.omega, 'rad/s')}</span></h1>
      <p>To {W4(doCyfr(postac.omega / 2 / Math.PI, 3))} Hz. Drga sama konstrukcja, która waży {W4(1000 * d.masaT)} kg.</p>
      <Przyciski><Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk></Przyciski>
    </div>
  );

  return (
    <Arkusz podstawa={podstawa} uwagi={d.uwagi} gora={gora} dane={dane} odpowiedz={odpowiedz}>
      <RysunekPostaci podstawa={podstawa} d={d} wybrana={wybrana} najwyzej={najwyzej} />
      <KrokiMasy podstawa={podstawa} d={d} wybrana={wybrana} masa={masa} />
    </Arkusz>
  );
}

function RysunekPostaci({ podstawa: { uklad }, d, wybrana, najwyzej }: { podstawa: Podstawa; d: DrganiaZMasa; wybrana: number; najwyzej: number }) {
  const belka = jestBelka(uklad);
  const boki = belka ? 60 : 110;

  return (
    <Plotno uklad={uklad} margines={{ gora: 80, prawo: boki, dol: 80, lewo: boki }} najwyzej={najwyzej} opis={`${nazwaPostaci(wybrana)} drgań konstrukcji z masą prętów`} poczatkowa={900}>
      {(rzut) => (
        <>
          <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} /><Nazwy uklad={uklad} rzut={rzut} />
          <RuchPostaci d={d} wybrana={wybrana} rzut={rzut} />
          <Przeguby uklad={uklad} rzut={rzut} />
        </>
      )}
    </Plotno>
  );
}

function liniePostaci(d: DrganiaZMasa, wybrana: number, rzut: Rzut): (ile: number) => string {
  const { elementy, uklad } = d.metoda;

  const punkty = elementy.map((e) => {
    const p = pretNaEkranie(uklad, e.nr, rzut);
    const ruch = ruchElementu(e, wybranaPostac(d, wybrana).q);

    return Array.from({ length: PROBEK + 1 }, (_, i) => {
      const x = (e.L * i) / PROBEK;
      const { u, v } = ruch(x);

      return { na: punktPreta(p, x), dx: u * p.wzdluz[0] + v * p.dol[0], dy: u * p.wzdluz[1] + v * p.dol[1] };
    });
  });

  const najdalej = Math.max(...punkty.flat().map((q) => Math.hypot(q.dx, q.dy)), 1e-12);

  return (ile) => punkty.map((pret) => lamana(pret.map(({ na: [x, y], dx, dy }): Punkt => [x + (ile * NAJDALEJ_PX * dx) / najdalej, y + (ile * NAJDALEJ_PX * dy) / najdalej]))).join('');
}

function RuchPostaci({ d, wybrana, rzut }: { d: DrganiaZMasa; wybrana: number; rzut: Rzut }) {
  const gra = useKolysanie((s) => s.gra);
  const linia = useRef<SVGPathElement>(null);
  const [poczatek] = useState(() => performance.now());
  const narysuj = useMemo(() => liniePostaci(d, wybrana, rzut), [d, wybrana, rzut]);

  useEffect(() => {
    if (!gra) {
      linia.current?.setAttribute('d', narysuj(1));

      return;
    }

    let id = 0;

    const klatka = (t: number): void => {
      linia.current?.setAttribute('d', narysuj(Math.cos((2 * Math.PI * (t - poczatek)) / KOLYSANIE_MS)));
      id = requestAnimationFrame(klatka);
    };

    id = requestAnimationFrame(klatka);

    return () => cancelAnimationFrame(id);
  }, [gra, narysuj, poczatek]);

  return <g pointerEvents="none"><path className={css.graniczna} d={narysuj(-1)} /><path ref={linia} className={css.liniaWplywu} data-postac={wybrana + 1} /></g>;
}

const wyrazMasyTex = (w: WyrazMasy | null): string => (w === null ? '0' : `${tex4(w.k)}${w.potegaL === 0 ? '' : w.potegaL === 1 ? 'l' : 'l^2'}`);

function MacierzMas({ d, e, m }: { d: DrganiaZMasa; e: Element; m: MasaElementu }) {
  const nr = e.nr + 1;
  const obrocony = e.T.some((w, i) => w.some((v, j) => Math.abs(v - Number(i === j)) > 1e-9));

  return (
    <>
      <WyborElementu m={d.metoda} e={e} />
      <p>Pręt {e.id}, l = {W4(e.L)} m, μ = {W4(m.miKgM)} kg/m. Tablica bierze się z tych samych funkcji kształtu co macierz sztywności, więc zależy od tego, gdzie jest przegub.</p>
      <Szeroki opis={`Macierz mas elementu ${nr} na literach`} tex={`\\mathbf m_{${nr}} = \\frac{\\mu l}{420}\\begin{bmatrix}${m.wyrazy.map((w) => w.map(wyrazMasyTex).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`} />
      <Szeroki opis={`Macierz mas elementu ${nr} w kilogramach`} tex={`\\mathbf ${obrocony ? 'm' : 'M'}_{${nr}} = ${macierzTex(m.lokalna, 0.001)}\\;\\text{kg}`} />
      {obrocony ? <Szeroki opis={`Macierz mas elementu ${nr} po obrocie`} tex={`\\mathbf M_{${nr}} = \\mathbf T^T \\mathbf m_{${nr}}\\,\\mathbf T = ${macierzTex(m.M, 0.001)}\\;\\text{kg}`} /> : null}
    </>
  );
}

const MIEJSC_NA_PRECIE = 5;

function PostacNaPrecie({ d, e, wybrana }: { d: DrganiaZMasa; e: Element; wybrana: number }) {
  const ruch = ruchElementu(e, wybranaPostac(d, wybrana).q);

  return (
    <>
      <WyborElementu m={d.metoda} e={e} />
      <Wzor tex="v(x) = N_1 v_1 + N_2\varphi_1 + N_3 v_2 + N_4\varphi_2,\qquad u(x) = \left(1 - \tfrac{x}{l}\right)u_1 + \tfrac{x}{l}\,u_2" />
      <Tabela nazwa={`Ruch pręta ${e.id} w postaci ${wybrana + 1}`}>
        <thead><tr><th scope="col">x, m</th><th scope="col">wzdłuż u</th><th scope="col">w poprzek v</th></tr></thead>
        <tbody>{Array.from({ length: MIEJSC_NA_PRECIE + 1 }, (_, i) => (e.L * i) / MIEJSC_NA_PRECIE).map((x) => ({ x, ...ruch(x) })).map(({ x, u, v }) => <tr key={x}><th scope="row">{W4(x)}</th><td>{W4(doCyfr(u, 4))}</td><td><b>{W4(doCyfr(v, 4))}</b></td></tr>)}</tbody>
      </Tabela>
      <p>Postać mówi, kto porusza się więcej, a nie o ile. Największe przesunięcie węzła jest tu równe 1.</p>
    </>
  );
}

function KrokiMasy({ podstawa, d, wybrana, masa }: { podstawa: Podstawa; d: DrganiaZMasa; wybrana: number; masa: (pret: string) => number }) {
  const element = usePrzemieszczenia((s) => s.element);
  const { metoda: m } = d;
  const macierz = d.elementy.find((k) => k.element.nr === element) ?? pierwszy(d.elementy, 'pręt');
  const e = macierz.element;

  const gesto = useMemo(() => {
    const w = drganiaZMasa(podzielPrety(podstawa.uklad, GESTY_PODZIAL), masa, POKAZANE_POSTACIE);

    return w.ok ? w.drgania.postacie : [];
  }, [podstawa.uklad, masa]);

  const nieznane = m.wolne.map((i) => symbolPrzemieszczenia(wymagane(m.przemieszczenia[i], 'przemieszczenie węzła')));
  const postac = wybranaPostac(d, wybrana);

  const kroki: KrokMetody[] = [
    {
      id: 'stopnieMasy', tytul: 'Przemieszczenia węzłów', wynik: `n = ${m.wolne.length}`, pytanie: { co: 'n', wartosc: m.wolne.length, jednostka: '' },
      tresc: <><p>Jeden pręt to jeden element, a niewiadome to przemieszczenia węzłów, których nie trzyma podpora. Ile niewiadomych, tyle częstości.</p><Szeroki opis="Niewiadome przemieszczenia" tex={`\\mathbf q = ${wektorTex(nieznane)}`} /></>,
    },
    { id: 'macierzMas', tytul: 'Macierze mas prętów', tresc: <MacierzMas d={d} e={e} m={macierz} /> },
    {
      id: 'macierzeUkladu', tytul: 'Macierze całej konstrukcji',
      tresc: (
        <>
          <p>Obie składa się tak samo: każdy pręt dokłada swoje w polach o numerach swoich węzłów, a wiersze i kolumny podpór znikają.</p>
          <Szeroki opis="Macierz sztywności po skreśleniu podpór" tex={`\\mathbf K = ${macierzTex(d.K, 1)}`} />
          <Szeroki opis="Macierz mas po skreśleniu podpór" tex={`\\mathbf M = ${macierzTex(d.M, 0.001)}\\;\\text{kg}`} />
          {m.przyjeteEA === null ? null : <p>Zadanie nie podaje EA, a drgania wzdłuż prętów od niego zależą. Przyjęte jest {m.przyjeteEA} razy sztywność zginania, jak w dwuteowniku 240.</p>}
        </>
      ),
    },
    {
      id: 'czestosciMasy', tytul: 'Częstości drgań własnych', wynik: `\\omega_1 = ${tex4(d.postacie[0].omega)}\\;\\tfrac{\\text{rad}}{\\text{s}}`, pytanie: { co: '\\omega_1', wartosc: d.postacie[0].omega, jednostka: 'rad/s' },
      tresc: (
        <>
          <Wzor tex="\left(\mathbf K - \omega^2\mathbf M\right)\mathbf q = \mathbf 0 \quad\Rightarrow\quad \det\left(\mathbf K - \omega^2\mathbf M\right) = 0" />
          <Tabela nazwa="Częstości drgań własnych">
            <thead><tr><th scope="col">Postać</th><th scope="col">ω, rad/s</th><th scope="col">f, Hz</th><th scope="col">T, s</th></tr></thead>
            <tbody>{d.postacie.map((p, i) => <tr key={i}><th scope="row">{i + 1}</th><td><b>{W4(p.omega)}</b></td><td>{W4(p.omega / 2 / Math.PI)}</td><td>{W4((2 * Math.PI) / p.omega)}</td></tr>)}</tbody>
          </Tabela>
          <Szeroki opis={`Wektor własny postaci ${wybrana + 1}`} tex={`\\mathbf q_{${wybrana + 1}} = ${wektorTex(m.wolne.map((i) => wymagane(postac.q[i], 'amplituda')))}`} />
        </>
      ),
    },
    { id: 'ksztaltPostaci', tytul: `Kształt postaci ${wybrana + 1} między węzłami`, tresc: <PostacNaPrecie d={d} e={e} wybrana={wybrana} /> },
    ...(gesto.length > 0 ? [{
      id: 'bladPodzialu', tytul: 'Ile kosztuje jeden element na pręt',
      tresc: (
        <>
          <Tabela nazwa="Jeden element na pręt i gęsty podział">
            <thead><tr><th scope="col">Postać</th><th scope="col">1 element</th><th scope="col">{GESTY_PODZIAL} elementów</th><th scope="col">Za dużo o</th></tr></thead>
            <tbody>{d.postacie.slice(0, POKAZANE_POSTACIE).map((p, i) => ({ rzadko: p.omega, gesto: wymagane(gesto[i], 'postać przy gęstym podziale').omega })).map((p, i) => <tr key={i}><th scope="row">{i + 1}</th><td>{W4(p.rzadko)}</td><td>{W4(p.gesto)}</td><td><b>{W4(doCyfr(100 * (p.rzadko / p.gesto - 1), 2))}%</b></td></tr>)}</tbody>
          </Tabela>
          <p>Kształt pręta jest tu narzucony przez jego końce, więc konstrukcja wydaje się sztywniejsza i drga szybciej. Pierwsza postać wychodzi dobrze, a wyższe coraz gorzej.</p>
        </>
      ),
    } satisfies KrokMetody] : []),
  ];

  return <Kroki kroki={kroki} />;
}
