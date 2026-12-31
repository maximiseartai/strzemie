import { useId, useMemo, type ReactNode } from 'react';
import { Input } from '@base-ui/react/input';
import { odczytajWielomian, wartoscWielomianu, type Wielomian } from '@strzemie/silnik';
import { pochodneLinii, tex4, type PochodneLinii } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { POLE, PoleLiczbowe } from '../ui/index.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { dana, W4 } from './liczby.ts';
import { CoZnam } from './LiniaUgiecia.tsx';
import { lamana } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';

const PUNKTOW = 80;

const WYSOKOSC_WYKRESU = 74;

const MARGINES = { lewy: 58, prawy: 62 } as const;

const w = (p: Wielomian, x: number): number => wartoscWielomianu(p, [x, 0, 0]);

function wielomianX(p: Wielomian): string {
  const wyrazy = p.map(({ wspolczynnik, potegi: [n] }, i) => {
    const zmienna = n === 0 ? '' : n === 1 ? 'x' : `x^{${n}}`;
    const modul = Math.abs(wspolczynnik);

    return `${wspolczynnik < 0 ? '-' : i > 0 ? '+' : ''} ${modul === 1 && zmienna ? '' : tex4(modul)}${zmienna}`;
  });

  return wyrazy.length === 0 ? '0' : wyrazy.join(' ').trim();
}

const wielkosci = (p: PochodneLinii, sztywnosc: string, poprzeczna: string) => [
  { id: 'w', nazwa: `${sztywnosc}·w`, tex: `${sztywnosc}\\,w`, wielomian: p.ugiecie, jednostka: 'kNm³', wDol: true },
  { id: 'fi', nazwa: `${sztywnosc}·φ`, tex: `${sztywnosc}\\,w'`, wielomian: p.obrot, jednostka: 'kNm²', wDol: true },
  { id: 'M', nazwa: 'M', tex: 'M', wielomian: p.moment, jednostka: 'kNm', wDol: true },
  { id: 'V', nazwa: poprzeczna, tex: poprzeczna, wielomian: p.poprzeczna, jednostka: 'kN', wDol: false },
  { id: 'q', nazwa: 'q', tex: 'q', wielomian: p.obciazenie, jednostka: 'kN/m', wDol: false },
] as const;

type Wielkosci = ReturnType<typeof wielkosci>;

function Wykresy({ lista, L, x }: { lista: Wielkosci; L: number; x: number }) {
  const [ramka, szer] = useSzerokosc(900);
  const naX = (v: number) => MARGINES.lewy + ((szer - MARGINES.lewy - MARGINES.prawy) * v) / L;
  const wys = lista.length * WYSOKOSC_WYKRESU + 16;

  return (
    <div ref={ramka} className={css.plotno}>
      <svg width={szer} height={wys} role="group" aria-label="Kolejne pochodne linii ugięcia">
        {lista.map(({ id, nazwa, wielomian, wDol, jednostka }, nr) => {
          const os = (nr + 0.5) * WYSOKOSC_WYKRESU + 8;
          const punkty = Array.from({ length: PUNKTOW + 1 }, (_, i) => (L * i) / PUNKTOW);
          const naj = Math.max(...punkty.map((v) => Math.abs(w(wielomian, v))), 1e-12);
          const naY = (v: number) => os + ((wDol ? 1 : -1) * w(wielomian, v) * (WYSOKOSC_WYKRESU / 2 - 12)) / naj;
          const krzywa = punkty.map((v) => [naX(v), naY(v)] as const);

          return (
            <g key={id}>
              <path className={css.poleLinii} d={`${lamana([[naX(0), os], ...krzywa, [naX(L), os]])}Z`} />
              <path className={css.osKrzywej} d={lamana([[naX(0), os], [naX(L), os]])} />
              <path className={css.liniaWplywu} d={lamana(krzywa)} />
              <text className={css.nazwaWezla} x={naX(0) - 8} y={os + 4} textAnchor="end">{nazwa}</text>
              <text className={css.kat} x={naX(x) + 6} y={os - WYSOKOSC_WYKRESU / 2 + 14}>{W4(w(wielomian, x))} {jednostka}</text>
            </g>
          );
        })}
        <path className={css.graniczna} d={lamana([[naX(x), 4], [naX(x), wys - 4]])} />
      </svg>
    </div>
  );
}

function kroki(p: PochodneLinii, lista: Wielkosci, sztywnosc: string, poprzeczna: string, x: number, L: number): KrokMetody[] {
  return [
    {
      id: 'odUgieciaDoMomentu',
      tytul: 'Od ugięcia do momentu',
      wynik: `M(x) = ${wielomianX(p.moment)}`,
      tresc: (
        <>
          <Wzor tex={`${sztywnosc}\\,w = ${wielomianX(p.ugiecie)}`} />
          <Wzor tex={`${sztywnosc}\\,w' = ${wielomianX(p.obrot)}`} />
          <Wzor tex={`M = -${sztywnosc}\\,w'' = ${wielomianX(p.moment)}`} />
          <p>To równanie linii ugięcia czytane od drugiej strony: zamiast całkować, liczy się pochodne.</p>
        </>
      ),
    },
    {
      id: 'odMomentuDoObciazenia',
      tytul: 'Od momentu do obciążenia',
      wynik: `q(x) = ${wielomianX(p.obciazenie)}`,
      tresc: (
        <>
          <Wzor tex={`${poprzeczna} = M' = ${wielomianX(p.poprzeczna)}`} />
          <Wzor tex={`q = -${poprzeczna}' = ${wielomianX(p.obciazenie)}\\;\\tfrac{\\text{kN}}{\\text{m}}`} />
          <p>{p.obciazenie.length === 0 ? 'Czwarta pochodna jest zerem, więc na belce nie leży nic rozłożonego.' : 'Plus oznacza obciążenie w dół.'}</p>
        </>
      ),
    },
    {
      id: 'wartosciZLinii',
      tytul: 'Wartości na końcach i w punkcie',
      wynik: `${poprzeczna}(${tex4(x)}) = ${tex4(w(p.poprzeczna, x))}\\;\\text{kN}`,
      pytanie: { co: `${poprzeczna}(${tex4(x)})`, wartosc: w(p.poprzeczna, x), jednostka: 'kN' },
      tresc: (
        <>
          <Tabela nazwa="Wartości na końcach i w punkcie">
            <thead><tr><th scope="col">x, m</th>{lista.map((q) => <th key={q.id} scope="col"><Wzor tex={q.tex} /></th>)}</tr></thead>
            <tbody>{[0, x, L].map((v, i) => <tr key={i}><th scope="row">{dana(v)}</th>{lista.map((q) => <td key={q.id}>{W4(w(q.wielomian, v))}</td>)}</tr>)}</tbody>
          </Tabela>
          <p>Końce mówią, jak belka jest podparta. Ugięcie i moment równe zero to podpora przegubowa, ugięcie i obrót równe zero to utwierdzenie, a M i {poprzeczna} równe zero to swobodny koniec.</p>
        </>
      ),
    },
  ];
}

const zmien = (zmiana: Partial<{ wzor: string; L: number; x: number }>): void => ustaw((s) => ({ ugiecie: { ...s.ugiecie, ...zmiana } }));

export function ZLinii({ gora }: { gora: ReactNode }) {
  const { wzor, L, x: wskazany } = usePrzemieszczenia((s) => s.ugiecie);
  const { sztywnosc } = useSymbole();
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);
  const idBledu = useId();
  const odczytany = useMemo(() => odczytajWielomian(wzor), [wzor]);
  const x = Math.min(wskazany, L);
  const innaZmienna = odczytany.ok && odczytany.wielomian.some((q) => q.potegi[1] !== 0 || q.potegi[2] !== 0);
  const powod = odczytany.ok ? (innaZmienna ? 'Ugięcie belki zależy tylko od x.' : null) : odczytany.powod;
  const p = odczytany.ok && powod === null ? pochodneLinii(odczytany.wielomian) : null;
  const lista = p && wielkosci(p, sztywnosc, poprzeczna);

  const kolumna = (
    <>
      <div className={css.gora}>
        {gora}
        <CoZnam />
        <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
          {p ? (
            <>
              <h1 className={css.zdanie}><Wzor tex={`q(x) = ${wielomianX(p.obciazenie)}\\;\\tfrac{\\text{kN}}{\\text{m}}`} /></h1>
              <p>W x = {dana(x, 'm')} siła poprzeczna {poprzeczna} = {W4(w(p.poprzeczna, x))} kN, a moment M = {W4(w(p.moment, x))} kNm.</p>
            </>
          ) : <h1 className={css.zdanie}>Popraw wzór</h1>}
        </div>
      </div>
      <section className={css.dane} aria-label="Dana linia ugięcia">
        <div className={css.podanaLinia}>
          <label className={css.poleWzoru}>
            <span>{sztywnosc}·w(x), kNm³</span>
            <span className={POLE.ramka} data-blad={powod === null ? undefined : ''}>
              <Input className={POLE.wejscie} value={wzor} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={powod !== null || undefined} aria-describedby={powod === null ? undefined : idBledu} onValueChange={(v) => zmien({ wzor: String(v) })} />
            </span>
            {powod === null ? <small>Pisz tak: x^4 - 3x^3 + 2x. To, co w zadaniu stoi przed kreską ułamka z {sztywnosc}.</small> : <small id={idBledu} data-blad="">{powod}</small>}
          </label>
          <PoleLiczbowe etykieta="Długość belki" jednostka="m" krok={0.5} min={0.01} miejsca={3} wartosc={L} onZmiana={(v) => zmien({ L: v })} />
          <PoleLiczbowe etykieta="Miejsce x" jednostka="m" krok={0.5} min={0} max={L} miejsca={3} wartosc={x} onZmiana={(v) => zmien({ x: v })} />
        </div>
      </section>
    </>
  );

  return (
    <ZPaskami strona srodek="dokument" kolumna={kolumna}>
      <div className={css.arkusz}>
        {p && lista ? <><Wykresy lista={lista} L={L} x={x} /><Kroki kroki={kroki(p, lista, sztywnosc, poprzeczna, x, L)} /></> : null}
      </div>
    </ZPaskami>
  );
}
