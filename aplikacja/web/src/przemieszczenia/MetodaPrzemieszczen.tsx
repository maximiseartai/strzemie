/** Metoda przemieszczeń na ekranie: blokady do ręki, zdanie z równaniem, które żyje razem z rysunkiem, i kroki. */
import { useMemo } from 'react';
import { Link2, Unlock } from 'lucide-react';
import { metodaPrzemieszczen, reakcjeBlokad, rownaniaPrzemieszczen, symbole, tex4, type MetodaPrzemieszczen, type Oznaczenia } from '@strzemie/metody';
import { bezResztek } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakWykresow } from '../ui/znaki.tsx';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { otworzKrok } from './Krok.tsx';
import { KrokiBlokad, rownanieBlokady } from './KrokiBlokad.tsx';
import { razem, zPlusem } from './KrokiSil.tsx';
import { zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { usePlynnie } from './plynnie.ts';
import { RysunekBlokad, wReku } from './RysunekBlokad.tsx';
import { otworzZadanie, ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function Przemieszczen({ podstawa, gora, najwyzej }: PropsMetody) {
  const gotowa = useMemo(() => metodaPrzemieszczen(podstawa.uklad), [podstawa.uklad]);
  const zReki = usePrzemieszczenia((s) => s.z);
  const oznaczenia = usePrzemieszczenia((s) => s.oznaczenia);
  if (!gotowa.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>Ta metoda tu nie pasuje</h1><p>{gotowa.powod}</p></div>} />;
  const { metoda } = gotowa;
  const z = wReku(metoda, zReki);
  return (
    <Arkusz podstawa={podstawa} uwagi={metoda.uwagi} gora={gora} odpowiedz={<Odpowiedz m={metoda} podstawa={podstawa} z={z} o={oznaczenia} />}>
      <RysunekBlokad podstawa={podstawa} metoda={metoda} z={z} najwyzej={najwyzej} />
      <KrokiBlokad podstawa={podstawa} metoda={metoda} />
    </Arkusz>
  );
}

/** Tyle równań mieści się obok rysunku, a przy większej liczbie niewiadomych żadne nie jest już do przeczytania. Wszystkie są w krokach. */
const ileRownan = (n: number): number => (n > 4 ? 0 : Math.min(n, 3));

function Odpowiedz({ m, podstawa: { przyczyny }, z, o }: { m: MetodaPrzemieszczen; podstawa: Podstawa; z: readonly number[]; o: Oznaczenia }) {
  const zwolnij = usePlynnie((s) => wReku(m, s.z), (nowe) => ustaw({ z: nowe }));
  const n = m.niewiadome.length;
  if (n === 0) {
    return (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Tu nie ma czego blokować</h1>
        <p>{symbole(o).stopienKinematyczny} = 0. Momenty na końcach prętów są od razu z tablic albo z równowagi.</p>
        <Przyciski><Przycisk znak={Link2} wariant="glowny" onClick={() => otworzZadanie('belka')}>Pokaż na belce z trzema podporami</Przycisk></Przyciski>
      </div>
    );
  }
  const { r, wolne, z: cel } = rownaniaPrzemieszczen(m, przyczyny);
  const R = reakcjeBlokad(m, przyczyny, z);
  const skala = Math.max(...wolne.map(Math.abs), ...reakcjeBlokad(m, przyczyny, z.map(() => 0)).map(Math.abs), 1e-9);
  const zostaje = R.map((v) => bezResztek(v, skala));
  const puste = zostaje.every((v) => v === 0);
  const naj = R.reduce((a, v, i) => (Math.abs(v) > Math.abs(wymagane(R[a], 'reakcja')) ? i : a), 0);
  const q = wymagane(m.niewiadome[naj], 'niewiadoma');
  const indeks = razem(o, przyczyny, 'przemieszczenia');
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>
        {puste ? (n > 1 ? 'Blokady nic już nie trzymają' : 'Blokada nic już nie trzyma') : q.co === 'obrot' ? <>Blokada w {q.wezel} trzyma <span className={css.liczba}>{zJednostka(Math.abs(wymagane(R[naj], 'reakcja')), 'kNm')}</span></> : <>Dodana podpora trzyma <span className={css.liczba}>{zJednostka(Math.abs(wymagane(R[naj], 'reakcja')), 'kN')}</span></>}
      </h1>
      <div className={css.zywe} data-kilka={n > 1 || undefined}>
        {m.niewiadome.slice(0, ileRownan(n)).map((_, i) => (
          <div key={i}>
            <Wzor tex={rownanieBlokady(m, { r, wolne, z: cel }, i, 'litery', indeks, symbole(o)).replace('= 0', `= R_{${i + 1}}`)} />
            <Wzor tex={`${zPlusem([...z.map((v, k) => { const c = v * m.EI; return `${tex4(wymagane(r[i]?.[k], 'współczynnik r') / m.EI)} \\cdot ${c < 0 ? `(${tex4(c)})` : tex4(c)}`; }), tex4(wymagane(wolne[i], 'wyraz wolny'))])} = ${tex4(wymagane(zostaje[i], 'pozostały stopień'))}`} />
          </div>
        ))}
        <p>{ileRownan(n) === 0 ? `Równań jest ${n}. Są w krokach poniżej.` : `${n > ileRownan(n) ? `Pierwsze ${ileRownan(n)} z ${n} równań. ` : ''}Przemieszczenia z pomnożone przez ${symbole(o).sztywnosc}.`}</p>
      </div>
      <Przyciski>
        {puste ? <Przycisk znak={ZnakWykresow} wariant="glowny" onClick={() => otworzKrok('momenty')}>Pokaż momenty</Przycisk> : <Przycisk znak={Unlock} wariant="glowny" onClick={() => zwolnij(cel)}>{n > 1 ? 'Zwolnij blokady' : 'Zwolnij blokadę'}</Przycisk>}
      </Przyciski>
    </div>
  );
}
