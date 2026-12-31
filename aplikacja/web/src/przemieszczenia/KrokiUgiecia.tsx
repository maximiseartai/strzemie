import { memo } from 'react';
import { najwiekszeUgiecie, tex4, wzorClebscha, zRownania, type NiewiadomaClebscha, type RownanieClebscha, type WarunekClebscha } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { Policzona } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { Szeroki } from './KrokiMacierzy.tsx';
import { dana, W4 } from './liczby.ts';
import { Tabela } from './Skladniki.tsx';
import { usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export const SKAD: Record<WarunekClebscha['co'], string> = {
  silaZaKoncem: 'Za prawym końcem nie ma już siły',
  momentZaKoncem: 'Za prawym końcem nie ma już momentu',
  przegub: 'Przegub nie przenosi momentu',
  ugiecie: 'Podpora trzyma w pionie',
  sprezyna: 'Podpora ugina się o R/k',
  obrot: 'Utwierdzenie trzyma obrót',
};

function rownanieTex({ wspolczynniki, prawa }: WarunekClebscha, niewiadome: readonly NiewiadomaClebscha[]): string {
  const wyrazy = wspolczynniki.flatMap((v, i) => (v === 0 ? [] : [{ ujemny: v < 0, tekst: `${Math.abs(v) === 1 ? '' : `${tex4(Math.abs(v))}\\,`}${wymagane(niewiadome[i], 'niewiadoma').symbol}` }]));
  const lewa = wyrazy.map(({ ujemny, tekst }, i) => `${ujemny ? '-' : i > 0 ? '+' : ''} ${tekst}`).join(' ').trim();

  return `${lewa} = ${tex4(prawa)}`;
}

export function warunekTex(co: WarunekClebscha['co'], miejsce: string, poprzeczna: string): string {
  if (co === 'silaZaKoncem') return `${poprzeczna}(${miejsce}^+) = 0`;

  if (co === 'momentZaKoncem') return `M(${miejsce}^+) = 0`;

  if (co === 'przegub') return `M(${miejsce}) = 0`;

  return co === 'obrot' ? `w'(${miejsce}) = \\varphi_0` : co === 'sprezyna' ? `w(${miejsce}) = R/k` : `w(${miejsce}) = w_0`;
}

const JEDNOSTKA: Record<NiewiadomaClebscha['co'], string> = { reakcja: 'kN', moment: 'kNm', zalamanie: 'kNm²', C: 'kNm²', D: 'kNm³' };

const konczySieWczesniej = ({ obciazenia, L }: RownanieClebscha): boolean => obciazenia.some((q) => q.stopien >= 2 && q.a > 1e-9 && q.a < L - 1e-9);

function kroki(rownanie: RownanieClebscha, wynik: Policzona, xPunktu: number, sztywnosc: string, poprzeczna: string): KrokMetody[] {
  const { niewiadome, warunki, EI } = rownanie;
  const C = wymagane(niewiadome.find((n) => n.co === 'C'), 'niewiadoma');
  const D = wymagane(niewiadome.find((n) => n.co === 'D'), 'niewiadoma');
  const zPrzegubem = niewiadome.some((n) => n.co === 'zalamanie');
  const reakcji = niewiadome.filter((n) => n.co === 'reakcja' || n.co === 'moment').length;
  const najdalsze = najwiekszeUgiecie(rownanie);
  const { prety, wezly } = wynik.model;
  const poczatek = wymagane(wezly[wymagane(prety[0], 'pręt').od], 'węzeł').x;

  const miejsca = [
    ...wezly.map((w) => ({ nazwa: w.id, x: w.x - poczatek })).toSorted((a, b) => a.x - b.x),
    { nazwa: 'największe', x: najdalsze.x },
    { nazwa: 'α', x: xPunktu },
  ];

  return [
    {
      id: 'rownanieRozniczkowe',
      tytul: 'Równanie różniczkowe',
      wynik: `${sztywnosc}\\,w'' = -M(x)`,
      tresc: (
        <>
          <Wzor tex={`${sztywnosc}\\,w''(x) = -M(x)`} />
          <p>x biegnie od lewego końca, a w jest dodatnie w dół. Moment rozciągający dół wygina belkę w dół, stąd minus.</p>
        </>
      ),
    },
    {
      id: 'momentClebscha',
      tytul: 'Moment jednym wzorem',
      tresc: (
        <>
          <Szeroki opis="Moment w całej belce" tex={`M(x) = ${wzorClebscha(rownanie, 0, 'symbole')}`} />
          <p>Wyraz w nawiasie ⟨ ⟩ działa dopiero od swojego miejsca. Przed nim jest zerem, więc jeden wzór wystarcza na całą belkę.</p>
          {konczySieWczesniej(rownanie) ? <p>Obciążenie, które kończy się przed końcem belki, przedłuża się do końca. Za miejscem, w którym naprawdę się kończy, dopisuje się takie samo z drugim znakiem.</p> : null}
        </>
      ),
    },
    {
      id: 'calkowanie',
      tytul: 'Dwa całkowania',
      tresc: (
        <>
          <Szeroki opis="Obrót" tex={`${sztywnosc}\\,w'(x) = ${wzorClebscha(rownanie, 1, 'symbole')}`} />
          <Szeroki opis="Ugięcie" tex={`${sztywnosc}\\,w(x) = ${wzorClebscha(rownanie, 2, 'symbole')}`} />
          <p>Nawiasów się nie rozwija. Całkuje się je tak jak samo x, dlatego stałe C i D są te same na całej belce.</p>
          {zPrzegubem ? <p>W przegubie belka się załamuje. Obrót skacze tam o Θ, więc Θ jest jeszcze jedną niewiadomą.</p> : null}
        </>
      ),
    },
    {
      id: 'warunki',
      tytul: 'Warunki',
      wynik: `\\text{${warunki.length} równań, ${niewiadome.length} niewiadomych}`,
      tresc: (
        <>
          <Tabela nazwa="Warunki">
            <thead><tr><th scope="col">Skąd</th><th scope="col">Warunek</th><th scope="col">Równanie</th></tr></thead>
            <tbody>{warunki.map((q, i) => <tr key={i}><th scope="row">{SKAD[q.co]}</th><td><Wzor tex={warunekTex(q.co, tex4(q.x), poprzeczna)} /></td><td><Wzor tex={rownanieTex(q, niewiadome)} /></td></tr>)}</tbody>
          </Tabela>
          <p>{reakcji > 2 + niewiadome.filter((n) => n.co === 'zalamanie').length ? 'Belka jest statycznie niewyznaczalna, więc reakcje wychodzą dopiero razem ze stałymi. Osobna metoda sił nie jest potrzebna.' : 'Pierwsze równania to zwykła równowaga, więc reakcje można policzyć osobno. Podpory dają stałe C i D.'}</p>
        </>
      ),
    },
    {
      id: 'stale',
      tytul: 'Stałe i reakcje',
      wynik: `C = ${tex4(C.wartosc)},\\; D = ${tex4(D.wartosc)}`,
      pytanie: { co: 'C', wartosc: C.wartosc, jednostka: JEDNOSTKA.C },
      tresc: (
        <>
          <ul className={css.litery}>{niewiadome.map((n) => <li key={n.symbol}><Wzor tex={`${n.symbol} = ${tex4(n.wartosc)}\\;\\text{${JEDNOSTKA[n.co]}}`} /></li>)}</ul>
          <p>C to obrót, a D ugięcie lewego końca, oba razy {sztywnosc}.</p>
        </>
      ),
    },
    {
      id: 'wzorUgiecia',
      tytul: 'Linia ugięcia',
      tresc: (
        <>
          <Szeroki opis="Ugięcie z liczbami" tex={`${sztywnosc}\\,w(x) = ${wzorClebscha(rownanie, 2, 'liczby')}`} />
          <Szeroki opis="Obrót z liczbami" tex={`${sztywnosc}\\,w'(x) = ${wzorClebscha(rownanie, 1, 'liczby')}`} />
          <Wzor tex={`${sztywnosc} = ${tex4(EI)}\\;\\text{kNm}^2`} />
        </>
      ),
    },
    {
      id: 'wartosciUgiecia',
      tytul: 'Ugięcie i obrót w punktach',
      wynik: `w_{max} = ${tex4(Math.abs(1000 * najdalsze.ugiecie))}\\;\\text{mm}`,
      pytanie: { co: `w_{max}`, wartosc: Math.abs(1000 * najdalsze.ugiecie), jednostka: 'mm' },
      tresc: (
        <>
          <Tabela nazwa="Ugięcie i obrót w punktach">
            <thead><tr><th scope="col">Punkt</th><th scope="col">x, m</th><th scope="col"><Wzor tex={`${sztywnosc}\\,w`} /></th><th scope="col">w, mm</th><th scope="col">φ, mrad</th></tr></thead>
            <tbody>{miejsca.map(({ nazwa, x }, i) => <tr key={i}><th scope="row">{nazwa}</th><td>{dana(Math.round(x * 1000) / 1000)}</td><td>{W4(zRownania(rownanie, x, 2))}</td><td><b>{W4((1000 * zRownania(rownanie, x, 2)) / EI)}</b></td><td>{W4((1000 * zRownania(rownanie, x, 1)) / EI)}</td></tr>)}</tbody>
          </Tabela>
          <p>Ugięcie jest największe tam, gdzie obrót jest zerem, na końcu belki albo w przegubie.</p>
        </>
      ),
    },
  ];
}

export const KrokiUgiecia = memo(function KrokiUgiecia({ rownanie, wynik, x, innaDroga }: { rownanie: RownanieClebscha; wynik: Policzona; x: number; innaDroga: readonly KrokMetody[] }) {
  const { sztywnosc } = useSymbole();
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);

  return <Kroki kroki={[...kroki(rownanie, wynik, x, sztywnosc, poprzeczna), ...innaDroga]} />;
});
