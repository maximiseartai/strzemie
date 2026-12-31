/** Drgania z masami skupionymi na ekranie: masy stawia się i szarpie, a częstość siły przesuwa się w stronę rezonansu. */
import { useMemo, useRef } from 'react';
import { Pause, Play, Plus, Trash2, Weight, Zap } from 'lucide-react';
import { drgania, odpowiedz, stopienSily, zObrotow, type Drgania as Policzone, type Masa, type Wymuszenie } from '@strzemie/metody';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Dodaj, PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { KrokiDrgan } from './KrokiDrgan.tsx';
import { W4, zJednostka } from './liczby.ts';
import { KrzywaRezonansu, RysunekDrgan, zwolnienie, type Szarpniecie } from './RysunekDrgan.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const NAJWIECEJ_MAS = 4;

/** Na początek dwie masy w połowie najdłuższych prętów, bo tam konstrukcja ugina się najłatwiej. */
const naStart = (wynik: Policzona): Masa[] => wynik.model.prety.toSorted((a, b) => b.L - a.L).slice(0, 2).sort((a, b) => a.nr - b.nr).map((p) => ({ punkt: { pret: p.dane.id, x: Math.round(10 * p.L) / 20 }, m: 200 }));

export function Drgania({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const { masy: zReki, wymuszenie: w0 } = usePrzemieszczenia();
  const poczatkowe = useMemo(() => naStart(wynik), [wynik]);
  // Masa na pręcie, którego już nie ma, też znika.
  const masy = useMemo(() => { const sa = zReki.filter((m) => 'pret' in m.punkt && wynik.model.numerPreta.has(m.punkt.pret)); return sa.length > 0 ? sa : poczatkowe; }, [zReki, poczatkowe, wynik]);
  const gotowe = useMemo(() => drgania(podstawa.uklad, masy), [podstawa.uklad, masy]);
  const wymuszenie = useMemo((): Wymuszenie => {
    const w = { masa: w0.masa, kierunek: w0.kierunek, P: w0.P, p: zObrotow(w0.obroty) };
    if (!gotowe.ok || stopienSily(gotowe.drgania, w) !== null) return w;
    // Masa nie rusza się w tę stronę, więc siła staje tam, gdzie coś zdziała.
    const s = gotowe.drgania.stopnie.find((q) => q.masa === w.masa) ?? gotowe.drgania.stopnie[0]!;
    return { ...w, masa: s.masa, kierunek: s.kierunek };
  }, [w0, gotowe]);
  const dane = <DaneDrgan masy={masy} d={gotowe.ok ? gotowe.drgania : null} w={wymuszenie} obroty={w0.obroty} wynik={wynik} />;
  if (!gotowe.ok) return <Arkusz podstawa={podstawa} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>To nie zadrga</h1><p>{gotowe.powod}</p></div>} />;
  return <Gotowe {...{ podstawa, gora, najwyzej, dane, masy, wymuszenie }} d={gotowe.drgania} />;
}

function Gotowe({ d, masy, wymuszenie: w, podstawa, gora, najwyzej, dane }: Omit<PropsMetody, 'wynik'> & { d: Policzone; masy: Masa[]; wymuszenie: Wymuszenie; dane: React.ReactNode }) {
  const wybrana = usePrzemieszczenia((s) => s.postac);
  const postac = wybrana === null ? null : Math.min(wybrana, d.postacie.length - 1);
  const rysunek = useRef<Szarpniecie>(null);
  return (
    <Arkusz podstawa={podstawa} gora={gora} dane={dane} odpowiedz={<Odpowiedz d={d} w={w} postac={postac} szarpnij={() => { useKolysanie.setState({ gra: true }); rysunek.current?.szarpnij(); }} />}>
      <RysunekDrgan ref={rysunek} podstawa={podstawa} d={d} masy={masy} wymuszenie={w} postac={postac} najwyzej={najwyzej} />
      <KrzywaRezonansu d={d} wymuszenie={w} />
      <KrokiDrgan d={d} wymuszenie={w} masy={masy} />
    </Arkusz>
  );
}

function Odpowiedz({ d, w, postac, szarpnij }: { d: Policzone; w: Wymuszenie; postac: number | null; szarpnij: () => void }) {
  const gra = useKolysanie((s) => s.gra);
  const opcje = [...d.postacie.slice(0, 3).map((_, i) => ({ wartosc: String(i), etykieta: `Postać ${i + 1}` })), { wartosc: 'sila', etykieta: 'Siła' }];
  const q = postac === null ? null : d.postacie[postac]!;
  const o = q ? null : odpowiedz(d, w);
  const s = stopienSily(d, w)!;
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <Segmenty nazwa="Na co patrzeć" wartosc={postac === null ? 'sila' : String(postac)} opcje={opcje} onZmiana={(v) => ustaw({ postac: v === 'sila' ? null : Number(v) })} />
      <h1 className={css.zdanie}>
        {q ? <span className={css.liczba}>ω<sub>{postac! + 1}</sub> = {zJednostka(q.omega, 'rad/s')}</span> : !o || o.rezonans ? 'Rezonans' : <>Masa {w.masa + 1} wychyla się o <span className={css.liczba}>{zJednostka(Math.abs(1000 * o.A[s]!), 'mm')}</span></>}
      </h1>
      <p>{q ? `To ${W4(Number((q.omega / 2 / Math.PI).toPrecision(3)))} Hz. Na ekranie ${W4(Number(zwolnienie(q.omega).toPrecision(2)))} razy wolniej.`
        : !o ? 'Siła trafia dokładnie w częstość własną. Bez tłumienia amplituda rośnie bez końca.'
          : o.rezonans ? `Siła jest za blisko częstości własnej ${W4(o.najblizsza)} rad/s. Drgania są ${W4(Number(o.wzmocnienie.toPrecision(3)))} razy większe niż od tej samej siły bez drgań.` : `${W4(Number(o.wzmocnienie.toPrecision(3)))} razy tyle, co od tej samej siły bez drgań.`}</p>
      <Przyciski>
        <Przycisk znak={Zap} wariant="glowny" onClick={szarpnij}>Szarpnij</Przycisk>
        <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk>
      </Przyciski>
    </div>
  );
}

function DaneDrgan({ masy, d, w, obroty, wynik }: { masy: readonly Masa[]; d: Policzone | null; w: Wymuszenie; obroty: number; wynik: Policzona }) {
  const zmien = (nowe: readonly Masa[]) => ustaw({ masy: [...nowe] });
  const dodaj = () => {
    // Nowa masa staje tam, gdzie jeszcze żadnej nie ma: w połowie pierwszego wolnego pręta albo w jego ćwiartce.
    const wolny = wynik.model.prety.find((p) => !masy.some((m) => 'pret' in m.punkt && m.punkt.pret === p.dane.id));
    const p = wolny ?? wynik.model.prety[0]!;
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
      <WierszDanych znak={Zap} nazwa="Siła wymuszająca" streszczenie={`${W4(w.P)}\u202fkN, ${W4(obroty)}\u202fobr/min`}>
        {d ? <Wybor nazwa="Gdzie działa siła" wartosc={`${w.masa}${w.kierunek}`} opcje={d.stopnie.map((s) => ({ wartosc: `${s.masa}${s.kierunek}`, etykieta: `Masa ${s.masa + 1}, ${s.kierunek === 'x' ? 'w poziomie' : 'w pionie'}` }))} onZmiana={(v) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, masa: Number(v.slice(0, -1)), kierunek: v.at(-1) as 'x' | 'y' } }))} /> : null}
        <PoleLiczbowe etykieta="Amplituda" jednostka="kN" wartosc={w.P} krok={0.5} min={0.01} miejsca={3} onZmiana={(P) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, P } }))} />
        <PoleLiczbowe etykieta="Obroty maszyny" jednostka="obr/min" wartosc={obroty} krok={10} min={1} miejsca={0} onZmiana={(v) => ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, obroty: v }, postac: null }))} />
      </WierszDanych>
    </section>
  );
}
