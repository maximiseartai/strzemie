import { useMemo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { prawaStronaNaLiterach, ramaNaLiterach, tex4, type Jednomian, type LiteraRamy, type MetodaMacierzowa, type MetodaPrzemieszczen, type OpcjeMacierzy, type PretNaLiterach, type SumaLiter, type Symbole } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Litery {
  dlugosci: readonly LiteraRamy[];
  obciazenia: readonly LiteraRamy[];
}

const potega = (litera: string, n: number): string => (n === 1 ? litera : `${litera}^{${n}}`);

function jednomianTex({ wspolczynnik: { licznik, mianownik }, sztywnosc, dlugosc, obciazenie }: Jednomian, { dlugosci, obciazenia }: Litery, EI: string): string {
  const modul = licznik < 0n ? -licznik : licznik;
  const l = dlugosc && { litera: wymagane(dlugosci[dlugosc.litera], 'długość').symbol, n: dlugosc.potega };
  const gora = [...(sztywnosc ? [EI] : []), ...(obciazenie === null ? [] : [wymagane(obciazenia[obciazenie], 'obciążenie').symbol]), ...(l && l.n > 0 ? [potega(l.litera, l.n)] : [])];
  const dol = [...(mianownik === 1n ? [] : [String(mianownik)]), ...(l && l.n < 0 ? [potega(l.litera, -l.n)] : [])];
  const licznikTex = [...(modul === 1n && gora.length > 0 ? [] : [String(modul)]), ...gora].join('\\,');

  return `${licznik < 0n ? '-' : ''}${dol.length === 0 ? licznikTex : `\\frac{${licznikTex}}{${dol.join('\\,')}}`}`;
}

const sumaTex = (s: SumaLiter, litery: Litery, EI: string): string => zPlusem(s.map((q) => jednomianTex(q, litery, EI))) || '0';

const wNawiasie = (s: SumaLiter, tex: string): string => (s.length > 1 ? `\\left(${tex}\\right)` : tex);

function Legenda({ dlugosci, obciazenia }: Litery) {
  return (
    <>
      <p>Litery dobrał program: każda długość pręta i każde obciążenie ma swoją. Wzory są prawdziwe także dla innych liczb, dopóki schemat jest ten sam, a siły stoją w tych samych częściach prętów.</p>
      <Wzor tex={[...dlugosci, ...obciazenia].map((q) => `${q.symbol} = ${tex4(q.wartosc)}\\;\\text{${q.jednostka}}`).join(',\\quad ')} />
    </>
  );
}

function koncePreta({ konce: [a, b] }: PretNaLiterach, koniec: 'od' | 'do'): string {
  const [x, y] = koniec === 'od' ? [a, b] : [b, a];

  return x.length + y.length > 2 ? `\\text{${x}–${y}}` : `${x}${y}`;
}

interface PropsRamy {
  m: MetodaPrzemieszczen;
  uklad: Uklad;
  symbole: Symbole;
  poprzeczna: string;
  indeks: string;
}

export const krokRamyNaLiterach = (props: PropsRamy): KrokMetody => ({ id: 'literyRamy', tytul: 'To samo na literach', tresc: <RamaNaLiterach {...props} /> });

function RamaNaLiterach({ m, uklad, symbole: { sztywnosc: EI, wBlokadzie }, poprzeczna: T, indeks }: PropsRamy) {
  const wynik = useMemo(() => ramaNaLiterach(m, uklad), [m, uklad]);

  if (!wynik.ok) return <p>{wynik.powod}</p>;

  const { rama } = wynik;
  const { r, wolne, prety, dlugosci } = rama;
  const [r11, R1] = [r[0]?.[0], wolne[0]];

  const moment = (p: PretNaLiterach, k: 'od' | 'do'): string => {
    const { odRuchu, odObciazen } = p.momenty[k];
    const zRuchu = odRuchu.flatMap((s, i) => (s.length === 0 ? [] : [`${wNawiasie(s, sumaTex(s, rama, EI))}\\,z_{${i + 1}}`]));

    return zPlusem([...zRuchu, ...odObciazen.map((q) => jednomianTex(q, rama, EI))]) || '0';
  };

  const poprzeczna = (p: PretNaLiterach, k: 'od' | 'do'): string => zPlusem([...p.poprzecznaOdObciazen[k].map((q) => jednomianTex(q, rama, EI)), `-\\frac{M_{${koncePreta(p, 'od')}} + M_{${koncePreta(p, 'do')}}}{${wymagane(dlugosci[p.dlugosc], 'długość').symbol}}`]);

  return (
    <>
      <Legenda {...rama} />
      <div className={css.uklad}>
        {r.flatMap((wiersz, i) => wiersz.slice(i).map((s, j) => <Wzor key={`${i}-${j}`} tex={`r_{${i + 1}${i + j + 1}} = ${sumaTex(s, rama, EI)}`} />))}
        {wolne.map((s, i) => <Wzor key={i} tex={`${wBlokadzie}_{${i + 1}${indeks}} = ${sumaTex(s, rama, EI)}`} />)}
      </div>
      {r.length === 1 && r11 && R1 ? <Wzor tex={`z_1 = -\\frac{${wBlokadzie}_{1${indeks}}}{r_{11}} = -\\frac{${sumaTex(R1, rama, EI)}}{${sumaTex(r11, rama, EI)}}`} /> : <p>Przy kilku niewiadomych z wychodzą z układu równań z tymi współczynnikami. Liczby są w poprzednich krokach.</p>}
      <h4>Momenty na końcach prętów</h4>
      <div className={css.uklad}>{prety.flatMap((p) => (['od', 'do'] as const).map((k) => <Wzor key={`${p.id}-${k}`} tex={`M_{${koncePreta(p, k)}} = ${moment(p, k)}`} />))}</div>
      <h4>Siły poprzeczne</h4>
      <div className={css.uklad}>{prety.flatMap((p) => (['od', 'do'] as const).map((k) => <Wzor key={`${p.id}-${k}`} tex={`${T}_{${koncePreta(p, k)}} = ${poprzeczna(p, k)}`} />))}</div>
      <p>Siły podłużne wychodzą z równowagi węzłów: siła poprzeczna jednego pręta jest podłużną drugiego.</p>
    </>
  );
}

const OSIE = { u: 'przesuw w prawo', v: 'przesuw w dół', fi: 'obrót' } as const;

export const krokPrawejStrony = (m: MetodaMacierzowa, uklad: Uklad, opcje: OpcjeMacierzy, sztywnosc: string): KrokMetody => ({ id: 'prawaStrona', tytul: 'Prawa strona na literach', tresc: <PrawaStrona m={m} uklad={uklad} redukcja={opcje.redukcja ?? true} sztywnosc={sztywnosc} /> });

function PrawaStrona({ m, uklad, redukcja, sztywnosc: EI }: { m: MetodaMacierzowa; uklad: Uklad; redukcja: boolean; sztywnosc: string }) {
  const wynik = useMemo(() => prawaStronaNaLiterach(m, uklad, { redukcja }), [m, uklad, redukcja]);

  if (!wynik.ok) return <p>{wynik.powod}</p>;

  const { strona } = wynik;
  const wektor = (v: readonly SumaLiter[]): string => `\\begin{bmatrix}${v.map((s) => sumaTex(s, strona, EI)).join('\\\\[4pt]')}\\end{bmatrix}`;

  return (
    <>
      <Legenda {...strona} />
      <p>W wektorze P stoją siły przyłożone w węzłach, a w R₀ siły, którymi zablokowane węzły trzymają obciążone pręty. Kolejność jest taka jak w numeracji.</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Wektor prawej strony na literach"><Wzor tex={`\\mathbf P = \\mathbf P_w - \\mathbf R_0 = ${wektor(strona.wWezlach)} - ${wektor(strona.odPretow)} = ${wektor(strona.razem)}`} /></div>
      <ul className={css.litery}>{m.przemieszczenia.map((q, i) => <li key={i}><Wzor tex={`P_{${i + 1}}`} /> <span>{OSIE[q.co]}, węzeł {q.wezel}{q.podpora === 'zablokowane' ? ', skreślony przez podporę' : ''}</span></li>)}</ul>
    </>
  );
}
