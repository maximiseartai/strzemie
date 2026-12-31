import type { ReactNode } from 'react';
import { GRUNTY, podlozeStopy, type DaneStopy, type OsiadanieStopy, type ProfilGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { TabelaNaKartki } from '../notka/TabelaNaKartki.tsx';
import notka from '../notka/notka.module.css';
import { zapis } from '../format.ts';
import { kolumnyOsiadania, komorkiWarstewki } from '../stopa/TabelaOsiadania.tsx';

export const opisWody = (woda: number | undefined): string => (woda === undefined ? 'Bez wody.' : `Woda ${zapisKrotko(woda)} m pod terenem.`);

interface CechaGruntu {
  readonly klucz: string;
  readonly naglowek: ReactNode;
  readonly wartosc: (w: WarstwaGruntu) => number | undefined;
  readonly miejsca: number;
}

const CECHY: readonly CechaGruntu[] = [
  { klucz: 'ciezar', naglowek: <>γ, kN/m³</>, wartosc: (w) => w.ciezar, miejsca: 1 },
  { klucz: 'podWoda', naglowek: <>γ′, kN/m³</>, wartosc: (w) => w.ciezarPodWoda, miejsca: 1 },
  { klucz: 'fi', naglowek: <>φ′, °</>, wartosc: (w) => w.fi, miejsca: 1 },
  { klucz: 'c', naglowek: <>c′, kPa</>, wartosc: (w) => w.c, miejsca: 1 },
  { klucz: 'cu', naglowek: <>c<sub>u</sub>, kPa</>, wartosc: (w) => w.cu, miejsca: 1 },
  { klucz: 'M0', naglowek: <>M<sub>0</sub>, MPa</>, wartosc: (w) => w.M0, miejsca: 1 },
];

const BRAK = '–';

export function TabelaGruntu({ warstwy, woda }: ProfilGruntu) {
  const cechy = CECHY.filter((c) => warstwy.some((w) => c.wartosc(w) !== undefined));

  return (
    <TabelaNaKartki
      nazwa="Grunt od terenu w głąb, wartości charakterystyczne"
      naglowek={<tr><th scope="col">Grunt</th><th scope="col">Od, m</th><th scope="col">Do, m</th>{cechy.map((c) => <th key={c.klucz} scope="col">{c.naglowek}</th>)}</tr>}
      wiersze={warstwy.map((w, nr) => (
        <tr key={w.strop}>
          <th scope="row">{GRUNTY[w.rodzaj].nazwa}</th><td>{zapis(w.strop, 2)}</td><td>{warstwy[nr + 1] ? zapis(warstwy[nr + 1]!.strop, 2) : BRAK}</td>
          {cechy.map((c) => { const v = c.wartosc(w);

            return <td key={c.klucz}>{v === undefined ? BRAK : zapis(v, c.miejsca)}</td>; })}
        </tr>
      ))}
      dopisek={opisWody(woda)}
    />
  );
}

const klasaKolumny = (nazwa: string): string | undefined => (nazwa === 'Warstwa' ? notka.doLewej : undefined);

export function WarstewkiNaKartce({ dane, wynik }: { dane: DaneStopy; wynik: OsiadanieStopy }) {
  const { warstwy } = podlozeStopy(dane)!;

  const kolumny = kolumnyOsiadania(wynik);

  return (
    <TabelaNaKartki
      nazwa="Osiadanie warstewka po warstewce"
      naglowek={<tr>{kolumny.map(({ nazwa, indeks = '', jednostka = '' }) => <th key={nazwa + indeks} scope="col" className={klasaKolumny(nazwa)}>{nazwa}{indeks ? <sub>{indeks}</sub> : null}{jednostka ? `, ${jednostka}` : ''}</th>)}</tr>}
      wiersze={wynik.warstewki.map((w) => <tr key={w.od}>{komorkiWarstewki(w, warstwy, wynik).map((v, i) => <td key={i} className={klasaKolumny(kolumny[i]!.nazwa)}>{v}</td>)}</tr>)}
      dopisek={`Razem s = ${zapis(wynik.s, 2)} mm. Głębokość liczy się od terenu.`}
    />
  );
}
