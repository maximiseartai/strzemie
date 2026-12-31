/** Drgania z masami skupionymi na ekranie: masy stawia się i szarpie, a częstość siły przesuwa się w stronę rezonansu. */
import { useMemo, useRef } from 'react';
import { Pause, Play, Plus, Trash2, Weight, Zap } from 'lucide-react';
import { drgania, naRadianyNaSekunde, ocenRezonans, odpowiedz, podatnoscSily, silaRuszaMasy, type Czestosc, type Drgania as Policzone, type Masa, type Punkt, type Wymuszenie } from '@strzemie/metody';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Dodaj, PoleLiczbowe, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { KrokiDrgan } from './KrokiDrgan.tsx';
import { W4, zJednostka } from './liczby.ts';
import { naglowekRezonansu, OpisRezonansu } from './Rezonans.tsx';
import { KrzywaRezonansu, RysunekDrgan, zwolnienie, type Szarpniecie } from './RysunekDrgan.tsx';
import { DaneSily, miejsceObokMas } from './SilaDrgan.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWIECEJ_MAS = 8;

/** Na początek dwie masy w połowie najdłuższych prętów, bo tam konstrukcja ugina się najłatwiej. */
const naStart = (wynik: Policzona): Masa[] => wynik.model.prety.toSorted((a, b) => b.L - a.L).slice(0, 2).sort((a, b) => a.nr - b.nr).map((p) => ({ punkt: { pret: p.dane.id, x: Math.round(10 * p.L) / 20 }, m: 200 }));

export function Drgania({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const { masy: zReki, wymuszenie: w0 } = usePrzemieszczenia();
  const poczatkowe = useMemo(() => naStart(wynik), [wynik]);
  // Masa na pręcie, którego już nie ma, też znika.
  const masy = useMemo(() => { const sa = zReki.filter((m) => 'pret' in m.punkt && wynik.model.numerPreta.has(m.punkt.pret)); return sa.length > 0 ? sa : poczatkowe; }, [zReki, poczatkowe, wynik]);

  const punktSily = useMemo((): Punkt | null => {
    if (w0.masa !== 'obok') return null;

    return w0.punkt && 'pret' in w0.punkt && wynik.model.numerPreta.has(w0.punkt.pret) ? w0.punkt : miejsceObokMas(wynik, masy, w0.kierunek);
  }, [w0, masy, wynik]);

  const gotowe = useMemo(() => drgania(podstawa.uklad, masy, punktSily), [podstawa.uklad, masy, punktSily]);

  const wymuszenie = useMemo((): Wymuszenie => {
    const w = { masa: w0.masa, kierunek: w0.kierunek, P: w0.P, p: naRadianyNaSekunde(w0.czestosc) };

    if (!gotowe.ok || podatnoscSily(gotowe.drgania, w) !== null) return w;
    // Masa nie rusza się w tę stronę, więc siła staje tam, gdzie coś zdziała.
    const s = gotowe.drgania.stopnie.find((q) => q.masa === w.masa) ?? wymagane(gotowe.drgania.stopnie[0], 'stopień swobody');
    return { ...w, masa: s.masa, kierunek: s.kierunek };
  }, [w0, gotowe]);
  const dane = <DaneDrgan masy={masy} d={gotowe.ok ? gotowe.drgania : null} w={wymuszenie} wynik={wynik} />;
  if (!gotowe.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>To nie zadrga</h1><p>{gotowe.powod}</p></div>} />;
  return <Gotowe {...{ podstawa, gora, najwyzej, dane, masy, punktSily, wymuszenie }} czestosc={w0.czestosc} d={gotowe.drgania} />;
}

function Gotowe({ d, masy, punktSily, wymuszenie: w, czestosc, podstawa, gora, najwyzej, dane }: Omit<PropsMetody, 'wynik'> & { d: Policzone; masy: Masa[]; punktSily: Punkt | null; wymuszenie: Wymuszenie; czestosc: Czestosc; dane: React.ReactNode }) {
  const wybrana = usePrzemieszczenia((s) => s.postac);
  const postac = wybrana === null ? null : Math.min(wybrana, d.postacie.length - 1);
  const rysunek = useRef<Szarpniecie>(null);
  return (
    <Arkusz podstawa={podstawa} uwagi={d.uwagi} gora={gora} dane={dane} odpowiedz={<Odpowiedz d={d} w={w} postac={postac} szarpnij={() => { useKolysanie.setState({ gra: true }); rysunek.current?.szarpnij(); }} />}>
      <RysunekDrgan ref={rysunek} podstawa={podstawa} d={d} masy={masy} punktSily={punktSily} wymuszenie={w} postac={postac} najwyzej={najwyzej} />
      <KrzywaRezonansu d={d} wymuszenie={w} jednostka={czestosc.jednostka} />
      <KrokiDrgan d={d} wymuszenie={w} czestosc={czestosc} masy={masy} profile={podstawa.zadanie.profile ?? null} litery={podstawa.litery} />
    </Arkusz>
  );
}

function najwiekszeWychylenie({ stopnie }: Policzone, { masa, kierunek }: Wymuszenie, A: readonly number[]): { masa: number; metry: number } {
  const kandydaci = stopnie.map((s, i) => ({ masa: s.masa, metry: Math.abs(wymagane(A[i], 'wyraz macierzy A')), podSila: s.masa === masa && s.kierunek === kierunek }));

  return kandydaci.find((k) => k.podSila) ?? kandydaci.reduce((a, b) => (b.metry > a.metry ? b : a));
}

function Odpowiedz({ d, w, postac, szarpnij }: { d: Policzone; w: Wymuszenie; postac: number | null; szarpnij: () => void }) {
  const gra = useKolysanie((s) => s.gra);
  const opcje = [...d.postacie.slice(0, 3).map((_, i) => ({ wartosc: String(i), etykieta: `Postać ${i + 1}` })), { wartosc: 'sila', etykieta: 'Siła' }];
  const q = postac === null ? null : wymagane(d.postacie[postac], 'postać drgań');
  const o = q ? null : odpowiedz(d, w);
  const strefa = usePrzemieszczenia((stan) => stan.strefa);
  const { najblizsza } = ocenRezonans(d, w.p, strefa);
  const najdalsza = o ? najwiekszeWychylenie(d, w, o.A) : null;
  const stoi = !silaRuszaMasy(d, w);
  const rezonans = stoi ? 'Siła nie rusza mas' : naglowekRezonansu(o, najblizsza);
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <Segmenty nazwa="Na co patrzeć" wartosc={postac === null ? 'sila' : String(postac)} opcje={opcje} onZmiana={(v) => ustaw({ postac: v === 'sila' ? null : Number(v) })} />
      <h1 className={css.zdanie}>
        {q && postac !== null ? <span className={css.liczba}>ω<sub>{postac + 1}</sub> = {zJednostka(q.omega, 'rad/s')}</span> : rezonans ?? (najdalsza ? <>Masa {najdalsza.masa + 1} wychyla się o <span className={css.liczba}>{zJednostka(1000 * najdalsza.metry, 'mm')}</span></> : null)}
      </h1>
      {q ? <p>To {W4(doCyfr(q.omega / 2 / Math.PI, 3))} Hz. Na ekranie {W4(doCyfr(zwolnienie(q.omega), 2))} razy wolniej.</p> : stoi ? <p>W tę stronę konstrukcja nie może się tu wygiąć. Przesuń siłę albo zmień jej kierunek.</p> : <OpisRezonansu o={o} ocena={najblizsza} strefa={strefa} />}
      <Przyciski>
        <Przycisk znak={Zap} wariant="glowny" onClick={szarpnij}>Szarpnij</Przycisk>
        <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk>
      </Przyciski>
    </div>
  );
}

function DaneDrgan({ masy, d, w, wynik }: { masy: readonly Masa[]; d: Policzone | null; w: Wymuszenie; wynik: Policzona }) {
  const zmien = (nowe: readonly Masa[]) => ustaw({ masy: [...nowe] });
  const dodaj = () => {
    // Nowa masa staje tam, gdzie jeszcze żadnej nie ma: w połowie pierwszego wolnego pręta albo w jego ćwiartce.
    const wolny = wynik.model.prety.find((p) => !masy.some((m) => 'pret' in m.punkt && m.punkt.pret === p.dane.id));
    const p = wolny ?? wymagane(wynik.model.prety[0], 'pręt');
    zmien([...masy, { punkt: { pret: p.dane.id, x: Math.round(20 * p.L * (wolny ? 0.5 : 0.25)) / 20 }, m: 200 }]);
  };
  const razem = masy.reduce((s, m) => s + m.m, 0);
  return (
    <section className={css.dane} aria-label="Masy i siła">
      <WierszDanych znak={Weight} nazwa="Masy" streszczenie={`${masy.length}, razem ${W4(razem)}\u202fkg`}>
        {masy.map((m, i) => (
          <div key={i} className={css.wierszMasy}>
            <PoleLiczbowe etykieta={`Masa ${i + 1}`} jednostka="kg" wartosc={m.m} krok={10} min={1} miejsca={1} onZmiana={(v) => zmien(masy.map((q, k) => (k === i ? { ...q, m: v } : q)))} />
            {masy.length > 1 ? <Przycisk znak={Trash2} ikona={`Usuń masę ${i + 1}`} onClick={() => zmien(masy.filter((_, k) => k !== i))} /> : null}
          </div>
        ))}
        {masy.length < NAJWIECEJ_MAS ? <Przyciski><Przycisk znak={Plus} onClick={dodaj}><span><Dodaj />Masa</span></Przycisk></Przyciski> : null}
      </WierszDanych>
      <DaneSily d={d} w={w} />
    </section>
  );
}
