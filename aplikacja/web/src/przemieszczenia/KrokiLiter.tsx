import { memo } from 'react';
import { MIARA_NIEWIADOMEJ, MIARY, naLiterach, naLiterachTex, przedzialyNaLiterach, ulamekZLiczby, warunekNaLiterachTex, wielokrotnoscTex, wielomianNaLiterachTex, wzorNaLiterach, type BelkaNaLiterach, type Ulamek } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { Policzona } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { Szeroki } from './KrokiMacierzy.tsx';
import { SKAD, warunekTex } from './KrokiUgiecia.tsx';
import { Tabela } from './Skladniki.tsx';
import { usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const odcinekTex = (od: Ulamek, dokad: Ulamek): string => `${wielokrotnoscTex(od, 'L')} \\le x \\le ${wielokrotnoscTex(dokad, 'L')}`;

function kroki(belka: BelkaNaLiterach, wynik: Policzona, x: Ulamek, sztywnosc: string, poprzeczna: string): KrokMetody[] {
  const { niewiadome, warunki, metrowWL } = belka;
  const grzana = belka.obciazenia.some((q) => q.litera === 'krzywizna');
  const zPrzegubem = niewiadome.some((n) => n.co === 'zalamanie');
  const [C, D] = [wymagane(niewiadome.find((n) => n.co === 'C'), 'niewiadoma'), wymagane(niewiadome.find((n) => n.co === 'D'), 'niewiadoma')];
  const { prety, wezly } = wynik.model;
  const poczatek = wymagane(wezly[wymagane(prety[0], 'pręt').od], 'węzeł').x;

  const miejsca = [
    ...wezly.toSorted((a, b) => a.x - b.x).map((w) => ({ nazwa: w.id, x: ulamekZLiczby((w.x - poczatek) / metrowWL) })),
    { nazwa: 'α', x },
  ];

  return [
    {
      id: 'rownanieRozniczkowe',
      tytul: 'Równanie różniczkowe',
      wynik: `${sztywnosc}\\,w'' = -M(x)`,
      tresc: (
        <>
          <Wzor tex={grzana ? `${sztywnosc}\\,w''(x) = -M(x) + ${sztywnosc}\\,\\frac{\\alpha_t\\,(t_g - t_d)}{h}` : `${sztywnosc}\\,w''(x) = -M(x)`} />
          <p>x biegnie od lewego końca, a w jest dodatnie w dół.</p>
          {grzana ? <p>Belka cieplejsza od góry wygina się w górę także bez żadnej siły, stąd drugi wyraz.</p> : null}
        </>
      ),
    },
    {
      id: 'momentClebscha',
      tytul: 'Moment jednym wzorem',
      tresc: <><Szeroki opis="Moment w całej belce" tex={`M(x) = ${wzorNaLiterach(belka, 0, 'symbole', sztywnosc)}`} /><p>Wyraz w nawiasie ⟨ ⟩ działa dopiero od swojego miejsca. Przed nim jest zerem.</p></>,
    },
    {
      id: 'calkowanie',
      tytul: 'Dwa całkowania',
      tresc: (
        <>
          <Szeroki opis="Obrót" tex={`${sztywnosc}\\,w'(x) = ${wzorNaLiterach(belka, 1, 'symbole', sztywnosc)}`} />
          <Szeroki opis="Ugięcie" tex={`${sztywnosc}\\,w(x) = ${wzorNaLiterach(belka, 2, 'symbole', sztywnosc)}`} />
          {zPrzegubem ? <p>W przegubie belka się załamuje. Obrót skacze tam o Θ, więc Θ jest jeszcze jedną niewiadomą.</p> : null}
        </>
      ),
    },
    {
      id: 'warunki',
      tytul: 'Warunki',
      wynik: `\\text{${warunki.length} równań, ${niewiadome.length} niewiadomych}`,
      tresc: (
        <Tabela nazwa="Warunki">
          <thead><tr><th scope="col">Skąd</th><th scope="col">Warunek</th><th scope="col">Równanie</th></tr></thead>
          <tbody>{warunki.map((q, i) => <tr key={i}><th scope="row">{SKAD[q.co]}</th><td><Wzor tex={warunekTex(q.co, wielokrotnoscTex(q.x, 'L'), poprzeczna)} /></td><td><Wzor tex={warunekNaLiterachTex(q, niewiadome, sztywnosc)} /></td></tr>)}</tbody>
        </Tabela>
      ),
    },
    {
      id: 'stale',
      tytul: 'Stałe i reakcje',
      wynik: `C = ${naLiterachTex(C.wartosc, MIARY.obrotRazyEI, sztywnosc)},\\; D = ${naLiterachTex(D.wartosc, MIARY.ugiecieRazyEI, sztywnosc)}`,
      tresc: <ul className={css.litery}>{niewiadome.map((n) => <li key={n.symbol}><Wzor tex={`${n.symbol} = ${naLiterachTex(n.wartosc, MIARA_NIEWIADOMEJ[n.co], sztywnosc)}`} /></li>)}</ul>,
    },
    {
      id: 'wPrzedzialach',
      tytul: 'Siły w przedziałach',
      tresc: (
        <Tabela nazwa="Siły w przedziałach">
          <thead><tr><th scope="col">Przedział</th><th scope="col">M(x)</th><th scope="col">{poprzeczna}(x)</th></tr></thead>
          <tbody>{przedzialyNaLiterach(belka).map((q, i) => <tr key={i}><th scope="row"><Wzor tex={odcinekTex(q.od, q.do)} /></th><td><Wzor tex={wielomianNaLiterachTex(q.moment, 0, sztywnosc)} /></td><td><Wzor tex={wielomianNaLiterachTex(q.moment, 1, sztywnosc)} /></td></tr>)}</tbody>
        </Tabela>
      ),
    },
    {
      id: 'wzorUgiecia',
      tytul: 'Linia ugięcia',
      tresc: (
        <>
          <Szeroki opis="Ugięcie na literach" tex={`${sztywnosc}\\,w(x) = ${wzorNaLiterach(belka, 2, 'wartosci', sztywnosc)}`} />
          <Szeroki opis="Obrót na literach" tex={`${sztywnosc}\\,w'(x) = ${wzorNaLiterach(belka, 1, 'wartosci', sztywnosc)}`} />
        </>
      ),
    },
    {
      id: 'wartosciUgiecia',
      tytul: 'Ugięcie i obrót w punktach',
      wynik: `w_\\alpha = ${naLiterachTex(naLiterach(belka, x, 2), MIARY.ugiecie, sztywnosc)}`,
      tresc: (
        <Tabela nazwa="Ugięcie i obrót w punktach">
          <thead><tr><th scope="col">Punkt</th><th scope="col">x</th><th scope="col">w</th><th scope="col">φ</th><th scope="col">M</th></tr></thead>
          <tbody>{miejsca.map((q, i) => <tr key={i}><th scope="row">{q.nazwa}</th><td><Wzor tex={wielokrotnoscTex(q.x, 'L')} /></td><td><Wzor tex={naLiterachTex(naLiterach(belka, q.x, 2), MIARY.ugiecie, sztywnosc)} /></td><td><Wzor tex={naLiterachTex(naLiterach(belka, q.x, 1), MIARY.obrot, sztywnosc)} /></td><td><Wzor tex={naLiterachTex(naLiterach(belka, q.x, 0), MIARY.moment, sztywnosc)} /></td></tr>)}</tbody>
        </Tabela>
      ),
    },
  ];
}

export const KrokiLiter = memo(function KrokiLiter({ belka, wynik, x }: { belka: BelkaNaLiterach; wynik: Policzona; x: Ulamek }) {
  const { sztywnosc } = useSymbole();
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);

  return <Kroki kroki={kroki(belka, wynik, x, sztywnosc, poprzeczna)} />;
});
