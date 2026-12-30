/** Przemieszczenie punktu z równania pracy wirtualnej, w kolejności z zajęć: siła 1, dwa wykresy, iloczyn, pozostałe przyczyny, tabela. */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { GitBranch } from 'lucide-react';
import type { Policzony } from '@strzemie/uklady';
import {
  KIERUNKI, kierunkiPunktu, liniaUgiecia, NAZWA_PRZYCZYNY, odPrzyczyn, przemieszczenie, przygotujPrzemieszczenie, ruchPunktu, stanJednostkowy, tex4, texNazwy, ukladyPodstawowe, wykresPrzyczyny, wzorLinii,
  type Kierunek, type Praca, type Przyczyna, type Punkt, type ZadaniePrzemieszczenia,
} from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { JEDNOSTKA_RUCHU, LITERA, NAZWA_KIERUNKU, ruch, W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import type { Podstawa } from './obliczenia.ts';
import { glownyIloczyn, maPozostale, pozostaleIloczyny, PozostaleSkladniki, sumaTex } from './Skladniki.tsx';
import type { Rzut } from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

export function KrokiPunktu({ podstawa, wynik, punkt, kierunek }: { podstawa: Podstawa; wynik: Policzony; punkt: Punkt; kierunek: Kierunek }) {
  const { uklad, przyczyny, EI, litery, kratownica } = podstawa;
  const { redukcja, ciecia, oznaczenia } = usePrzemieszczenia(useShallow((s) => ({ redukcja: s.redukcja, ciecia: s.ciecia, oznaczenia: s.oznaczenia })));
  const n = wynik.wyznaczalnosc.stopien;
  const zdjete = useMemo(() => (redukcja && n > 0 ? ukladyPodstawowe(wynik, 1)[0] ?? [] : []), [redukcja, n, wynik]);
  const zadanie = useMemo(() => przygotujPrzemieszczenie(uklad, punkt, zdjete), [uklad, punkt, zdjete]);
  const policzone = useMemo(() => (zadanie.ok ? {
    praca: przemieszczenie(zadanie, przyczyny, kierunek, ciecia), rzeczywisty: odPrzyczyn(zadanie.wynik, przyczyny), jednostkowy: stanJednostkowy(zadanie, kierunek),
  } : null), [zadanie, przyczyny, kierunek, ciecia]);
  if (!zadanie.ok || !policzone) return null;
  const { praca, rzeczywisty, jednostkowy } = policzone;
  const nazwaPunktu = 'wezel' in punkt ? punkt.wezel : kratownica ? punkt.pret : zadanie.wezel;
  const co = `${LITERA[kierunek]}_{${texNazwy(nazwaPunktu)}}`;
  const M = kratownica ? 'N' : 'M';
  const samaPrzyczyna = przyczyny.length === 1 ? przyczyny[0]! : null;
  const nazwaM = n > 0 ? `${M}^{(n)}` : samaPrzyczyna ? wykresPrzyczyny(oznaczenia, M, samaPrzyczyna) : M;
  const nazwaJ = `\\bar{${M}}${n > 0 ? (redukcja ? '^{(0)}' : '^{(n)}') : ''}`;
  const zginanie = glownyIloczyn(praca)?.suma ?? 0;
  // Jeden wzór na całą belkę ma sens tylko przy samych siłach i stałym EI.
  const linia = kierunek !== 'poziomo' && przyczyny.every((p) => p === 'sily') ? liniaUgiecia(rzeczywisty) : null;
  const jednostkowa = kierunek === 'obrot' ? 'Moment 1' : 'Siła 1';

  const kroki: KrokMetody[] = [
    {
      id: 'jednostkowy', tytul: kratownica && 'pret' in punkt ? 'Para sił 1/l na końcach pręta' : `${jednostkowa} w punkcie, ${NAZWA_KIERUNKU[kierunek]}`, wynik: undefined,
      tresc: (
        <>
          <Wzor tex={wzorPracy(praca, M, nazwaM, nazwaJ, co, litery)} />
          {n > 0 ? (
            <Przyciski><Przycisk znak={GitBranch} aria-pressed={redukcja} onClick={() => ustaw({ redukcja: !redukcja, ciecia: [] })}>Twierdzenie redukcyjne</Przycisk></Przyciski>
          ) : null}
          {n > 0 ? <p>{redukcja ? 'Siła 1 stoi na układzie podstawowym, więc jej wykres jest prosty do narysowania. Przemieszczenie wychodzi to samo.' : 'Siła 1 stoi na tym samym układzie, więc jej wykres trzeba by najpierw policzyć metodą sił.'}</p> : null}
        </>
      ),
    },
    {
      id: 'mnozenie', tytul: 'Mnożenie wykresów', wynik: praca.mnozenia.length > 0 ? `\\frac{${tex4(zginanie * EI)}}{${litery}}` : '0',
      pytanie: praca.mnozenia.length > 0 ? { co: `${co} \\cdot ${litery}`, wartosc: zginanie * EI, jednostka: '' } : undefined,
      tresc: (
        <Mnozenie
          rzeczywisty={rzeczywisty} jednostkowy={jednostkowy} praca={praca} EI={EI} litery={litery} nazwy={{ rzeczywisty: nazwaM, jednostkowy: nazwaJ, wynik: co }}
          jednostki={kratownica ? { rzeczywisty: 'kN', jednostkowy: '–' } : { rzeczywisty: 'kNm', jednostkowy: kierunek === 'obrot' ? '–' : 'm' }}
          naJednostkowym={(rzut) => <SilaJeden zadanie={zadanie} kierunek={kierunek} rzut={rzut} />} podzial={{ ciecia, onZmiana: (c) => ustaw({ ciecia: c }) }}
        />
      ),
    },
    ...(maPozostale(praca) ? [{
      id: 'pozostale', tytul: nazwaPozostalych(praca), wynik: tex4(1000 * (praca.razem - zginanie)) + `\\;\\text{${JEDNOSTKA_RUCHU[kierunek]}}`,
      pytanie: { co: 'suma', wartosc: 1000 * (praca.razem - zginanie), jednostka: JEDNOSTKA_RUCHU[kierunek] }, tresc: <PozostaleSkladniki praca={praca} uklad={zadanie.uklad} EI={EI} litery={litery} jednostka={JEDNOSTKA_RUCHU[kierunek]} />,
    }] : []),
    ...(linia ? [{
      id: 'linia', tytul: 'Linia ugięcia całej belki', wynik: undefined,
      tresc: (
        <>
          <Wzor tex={`M(x) = ${wzorLinii(linia, 0)}`} />
          <Wzor tex={`EI\\,\\varphi(x) = C - \\int M\\,dx = ${wzorLinii(linia, 1)}`} />
          <Wzor tex={`EI\\,v(x) = D + C\\,x - \\iint M\\,dx\\,dx = ${wzorLinii(linia, 2)}`} />
          <Wzor tex={`${linia.warunki.slice(0, 2).map((w) => `${w.co === 'obrot' ? '\\varphi' : 'v'}(${tex4(w.x)}) = 0`).join(',\\; ')} \\;\\Rightarrow\\; C = ${tex4(linia.C)},\\; D = ${tex4(Math.abs(linia.D) < 1e-6 * Math.abs(linia.C) ? 0 : linia.D)}`} />
          <p>Wyraz w nawiasie ⟨ ⟩ działa dopiero od swojego miejsca. Przed nim jest zerem.</p>
        </>
      ),
    }] : []),
    {
      id: 'wynik', tytul: 'Przemieszczenie', wynik: `${co} = ${tex4(1000 * praca.razem)}\\;\\text{${JEDNOSTKA_RUCHU[kierunek]}}`, pytanie: { co, wartosc: 1000 * praca.razem, jednostka: JEDNOSTKA_RUCHU[kierunek] },
      tresc: (
        <>
          <Wzor tex={sumaTex(co, praca, EI, litery, JEDNOSTKA_RUCHU[kierunek])} />
          <Tabela zadanie={zadanie} podstawa={podstawa} kierunek={kierunek} />
        </>
      ),
    },
  ];
  return <Kroki kroki={kroki} />;
}

function nazwaPozostalych(p: Praca): string {
  const co = [...(pozostaleIloczyny(p).length > 0 ? ['siły podłużne'] : []), ...(p.sprezyny.length > 0 ? ['sprężyny'] : []), ...(p.ogrzania.length > 0 ? ['temperatura'] : []), ...(p.osiadania.length > 0 ? ['osiadania'] : [])];
  const zdanie = co.length > 1 ? `${co.slice(0, -1).join(', ')} i ${co.at(-1)}` : co[0]!;
  return zdanie[0]!.toUpperCase() + zdanie.slice(1);
}

/** Równanie pracy z tymi składnikami, które w zadaniu naprawdę są. */
export function wzorPracy(p: Praca, M: string, nazwaM: string, nazwaJ: string, co: string, litery: string): string {
  const N = nazwaJ.replace('{M}', '{N}');
  const skladniki = [
    ...(M === 'N' ? [String.raw`\sum \frac{${nazwaJ}\,${nazwaM}\,l}{EA}`] : p.mnozenia.some((m) => m.wielkosc === 'M') || p.ogrzania.length + p.osiadania.length === 0 ? [String.raw`\sum\!\int \frac{${nazwaJ}\,${nazwaM}}{${litery}}\,dx`] : []),
    ...(M !== 'N' && p.mnozenia.some((m) => m.wielkosc === 'N') ? [String.raw`\sum\!\int \frac{${N}\,${nazwaM.replace('M', 'N')}}{EA}\,dx`] : []),
    ...(p.sprezyny.length > 0 ? [String.raw`\sum \frac{\bar{R}\,R}{k}`] : []),
    ...(p.ogrzania.some((o) => o.wielkosc === 'M') ? [String.raw`\sum\!\int \bar{M}\,\frac{\alpha_t\,\Delta t}{h}\,dx`] : []),
    ...(p.ogrzania.some((o) => o.wielkosc === 'N') ? [String.raw`\sum\!\int \bar{N}\,\alpha_t\,t_0\,dx`] : []),
  ];
  return String.raw`\bar{1}\cdot ${co} = ${skladniki.join(' + ') || (p.osiadania.length > 0 ? '' : '0')}${p.osiadania.length > 0 ? String.raw` - \sum \bar{R}\,\Delta` : ''}`;
}

/** Różowe byłoby do chwycenia, a ta siła stoi tam, gdzie punkt na głównym rysunku. */
function SilaJeden({ zadanie, kierunek, rzut }: { zadanie: ZadaniePrzemieszczenia; kierunek: Kierunek; rzut: Rzut }) {
  if (zadanie.uklad.prety.every((p) => p.praca === 'osiowa') && 'pret' in zadanie.punkt) return null;
  const w = zadanie.uklad.wezly.find((q) => q.id === zadanie.wezel)!;
  const [x, y] = rzut.px(w.x, w.y);
  const l = kierunek === 'obrot' ? luk(x, y, 15, 15, 150, 390, 9) : null;
  const [dx, dy] = kierunek === 'poziomo' ? [1, 0] : [0, 1];
  return (
    <g pointerEvents="none" className={css.jedynka}>
      <path className={css.trzonJedynki} d={l ? l.linia : `M${x - dx * 40} ${y - dy * 40}L${x - dx * 12} ${y - dy * 12}`} />
      <path d={l ? l.grot : grot(x - dx * 4, y - dy * 4, dx, dy, 10)} />
      <text x={l ? x + 18 : x - dx * 40 + (dy ? 6 : 0)} y={l ? y - 14 : y - dy * 40 + (dy ? 8 : -6)}>1</text>
    </g>
  );
}

/** Tabela z formularza: przyczyna razy składowa. Klik w liczbę rozpisuje właśnie ją. */
function Tabela({ zadanie, podstawa: { dostepne, wybrana }, kierunek }: { zadanie: ZadaniePrzemieszczenia; podstawa: Podstawa; kierunek: Kierunek }) {
  const mozliwe = KIERUNKI.filter((k) => kierunkiPunktu(zadanie.uklad, zadanie.punkt).includes(k) || zadanie.kierunki.includes(k));
  const wiersze: { id: Przyczyna | 'razem'; nazwa: string; z: Przyczyna[] }[] = [...dostepne.map((p) => ({ id: p, nazwa: NAZWA_PRZYCZYNY[p], z: [p] })), ...(dostepne.length > 1 ? [{ id: 'razem' as const, nazwa: 'Razem', z: dostepne }] : [])];
  const maWypadkowa = mozliwe.includes('poziomo') && mozliwe.includes('pionowo');
  return (
    <table className={css.tabela}>
      <thead><tr><th scope="col">Przyczyna</th>{mozliwe.map((k) => <th key={k} scope="col">{NAZWA_KIERUNKU[k]}</th>)}{maWypadkowa ? <th scope="col">wypadkowa</th> : null}</tr></thead>
      <tbody>
        {wiersze.map(({ id, nazwa, z }) => (
          <tr key={id}>
            <th scope="row">{nazwa}</th>
            {mozliwe.map((k) => {
              const v = ruchPunktu(zadanie, z, k);
              const ta = k === kierunek && (id === wybrana || (dostepne.length === 1 && wybrana === 'razem'));
              return <td key={k}><button type="button" aria-pressed={ta} onClick={() => ustaw({ kierunek: k, przyczyny: id, ciecia: [] })}>{ruch(v, k)}</button></td>;
            })}
            {maWypadkowa ? <td>{W4(1000 * Math.hypot(ruchPunktu(zadanie, z, 'poziomo'), ruchPunktu(zadanie, z, 'pionowo')))}{'\u202f'}mm</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
