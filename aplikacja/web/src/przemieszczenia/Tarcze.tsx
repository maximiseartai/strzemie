import { useMemo } from 'react';
import { niezmiennosc, silyWPrzegubach, stopienNiewyznaczalnosci, symbolStopnia, tex4, type Niezmiennosc, type Oznaczenia } from '@strzemie/metody';
import type { Policzony, Rachunek, Uklad } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { zJednostka } from './liczby.ts';
import { Plotno } from './Plotno.tsx';
import { Nazwy, Podpory, pretNaEkranie, Przeguby, Schemat, type Rzut } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';

const MARGINES = { gora: 44, prawo: 56, dol: 52, lewo: 56 };

const ODSUNIECIE = 0.36;

function NazwyTarcz({ uklad, tarcze, rzut }: { uklad: Uklad; tarcze: Niezmiennosc['tarcze']; rzut: Rzut }) {
  return tarcze.map(({ nazwa, prety }) => {
    const osie = uklad.prety.flatMap((p, nr) => {
      if (!prety.includes(p.id)) return [];

      const { a, b } = pretNaEkranie(uklad, nr, rzut);

      return [{ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }];
    });

    const { a, b } = osie.reduce((naj, o) => (o.L > naj.L + 1 ? o : naj));
    const [x, y] = [a[0] + (b[0] - a[0]) * ODSUNIECIE, a[1] + (b[1] - a[1]) * ODSUNIECIE];

    return (
      <g key={nazwa} className={css.nazwaTarczy}>
        <circle cx={x} cy={y} r={12} />
        <text x={x} y={y + 4.5} textAnchor="middle">{nazwa}</text>
      </g>
    );
  });
}

function TrescNiezmiennosci({ wynik, opis: { tarcze, kroki, dowiedziona }, oznaczenia }: { wynik: Policzony; opis: Niezmiennosc; oznaczenia: Oznaczenia }) {
  const { uklad } = wynik.model;
  const { stopien: n } = wynik.wyznaczalnosc;
  const symbol = symbolStopnia(stopienNiewyznaczalnosci(wynik, oznaczenia.uczelnia)?.symbol ?? 'n_h');

  return (
    <>
      <p>Więzi jest dość: <Wzor tex={`${symbol} = ${n} \\ge 0`} />. Muszą jeszcze stać we właściwych miejscach.</p>
      <Plotno uklad={uklad} margines={MARGINES} najwyzej={260} opis={`Tarcze: ${tarcze.map((t) => `${t.nazwa} z prętów ${t.prety.join(', ')}`).join('; ')}`} poczatkowa={420}>
        {(rzut) => (
          <>
            <Schemat uklad={uklad} rzut={rzut} />
            <Podpory uklad={uklad} rzut={rzut} />
            <Przeguby uklad={uklad} rzut={rzut} />
            <Nazwy uklad={uklad} rzut={rzut} />
            <NazwyTarcz uklad={uklad} tarcze={tarcze} rzut={rzut} />
          </>
        )}
      </Plotno>
      <ol className={css.krokiTarcz}>{kroki.map((k) => <li key={k.opis}>{k.opis}</li>)}</ol>
      <p>
        {dowiedziona
          ? 'Wszystkie części trzymają się podłoża, więc układ jest geometrycznie niezmienny.'
          : 'Układ stoi, co program sprawdził rachunkiem. Regułami dwóch i trzech tarcz nie da się tego pokazać do końca.'}
        {n > 0 ? ` Więzi ponad potrzebę: ${n}.` : ''}
      </p>
    </>
  );
}

export function krokNiezmiennosci(wynik: Policzony, oznaczenia: Oznaczenia): KrokMetody[] {
  const opis = niezmiennosc(wynik.model);

  return opis ? [{ id: 'niezmiennosc', tytul: 'Niezmienność geometryczna', tresc: <TrescNiezmiennosci wynik={wynik} opis={opis} oznaczenia={oznaczenia} /> }] : [];
}

function SilyWWiezach({ rachunek }: { rachunek: Rachunek }) {
  const sily = useMemo(() => silyWPrzegubach(rachunek), [rachunek]);

  return (
    <>
      <p>Tarcze przecięte w przegubach. Każda dostaje siły od sąsiedniej, a w jednym przegubie ich suma to siła przyłożona w węźle.</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Siły w przegubach">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Przegub</th><th scope="col">Działa na tarczę</th><th scope="col">W prawo</th><th scope="col">W górę</th></tr></thead>
          <tbody>
            {sily.map((s) => (
              <tr key={`${s.wezel}-${s.tarcza}`}>
                <th scope="row">{s.wezel}</th><td>{s.tarcza}</td>
                <td><Wzor tex={`${s.symbole.H} = ${tex4(s.H)}`} /><span className="tylko-czytnik"> {zJednostka(s.H, 'kN')}</span></td>
                <td><Wzor tex={`${s.symbole.V} = ${tex4(s.V)}`} /><span className="tylko-czytnik"> {zJednostka(s.V, 'kN')}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function krokSilWPrzegubach(rachunek: Rachunek, kratownica: boolean): KrokMetody[] {
  const opis = kratownica ? null : niezmiennosc(rachunek.wynik.model);

  return opis && opis.tarcze.length > 1 ? [{ id: 'wPrzegubach', tytul: 'Siły w przegubach między tarczami', tresc: <SilyWWiezach rachunek={rachunek} /> }] : [];
}
