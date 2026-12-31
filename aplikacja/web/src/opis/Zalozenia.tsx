import { OPIS_UZYTKOWANIA, PARAMETRY_PL, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import { ileSztuk, materialyStropu, type Element } from '@strzemie/strop';
import { OPCJE_EKSPOZYCJI } from '../dane/opisy.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { Kawalki } from '../notka/Strony.tsx';
import { wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { metry } from '../stopa/opis.ts';
import { MODELE_MATERIALOW, opisBetonu, opisStali } from './materialy.ts';
import { RzutStropu } from './Rysunki.tsx';
import { kategoria, wykorzystaniePozycji, type OpisStropu } from './tresc.ts';

export function wymiaryElementu(e: Element): string {
  switch (e.rodzaj) {
    case 'plyta': return `h = ${zJednostka(e.plyta.grubosc, 'wymiar')}`;
    case 'belka': { const s = e.projekt.przekroj; return s.ksztalt === 'teowy' ? `${liczba(s.bw, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}` : wymiaryZewnetrzne(s); }
    case 'slup': { const s = e.slup.przekroj; return s.ksztalt === 'kolo' ? `⌀${zJednostka(s.srednica, 'wymiar')}` : `${liczba(s.b, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}`; }
    case 'stopa': return `${metry(e.stopa.B)} × ${metry(e.stopa.L)} × ${metry(e.stopa.wysokosc)}\u202fm`;
    default: return e satisfies never;
  }
}

export const decydujacy = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie | undefined => sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && s.grupa !== 'konstrukcja').toSorted((a, b) => b.wytezenie - a.wytezenie)[0];

function wspolne({ pozycje }: OpisStropu): Pick<Projekt, 'srodowisko' | 'parametry'> | null {
  const e = pozycje.find((p) => p.element.rodzaj === 'plyta' || p.element.rodzaj === 'belka')?.element;
  return e?.rodzaj === 'plyta' ? e.plyta : e?.rodzaj === 'belka' ? e.projekt : null;
}

function uzytkowanie({ pozycje }: OpisStropu): string {
  const zmienne = pozycje.flatMap((p) => (p.element.rodzaj === 'plyta' ? p.element.plyta.obciazenia.filter((o) => o.dzialanie !== 'G') : []));
  return [...new Set(zmienne.map((o) => `${o.rodzaj === 'liniowe' && o.zeStropu ? `${OPIS_UZYTKOWANIA[o.zeStropu.strop.uzytkowanie].nazwa}, ` : ''}${kategoria(o.dzialanie)}${'q1' in o ? `, ${zapis(o.q1, 2)}\u202fkN/m²` : ''}`))].join('; ');
}

type Wiersze = (readonly [string, string])[];

const Spis = ({ nazwa, wiersze }: { nazwa: string; wiersze: Wiersze }) =>
  <div><h3>{nazwa}</h3><dl className={notka.dane}>{wiersze.map(([co, tekst]) => <div key={co}><dt>{co}</dt><dd>{indeksy(tekst)}</dd></div>)}</dl></div>;

export function Zalozenia({ o, szerokosc }: { o: OpisStropu; szerokosc: number }) {
  const { t, pozycje } = o;
  const m = materialyStropu(t);
  const w = wspolne(o);
  const { droga, skladanie } = t.ustawienia;

  const materialy: Wiersze = [
    ['Beton', opisBetonu(m.beton, w?.parametry ?? PARAMETRY_PL)],
    ['Stal', opisStali(m.stalPodluzna, w?.parametry ?? PARAMETRY_PL)],
    MODELE_MATERIALOW,
    ...(w ? [
      ['Środowisko', `${w.srodowisko.ekspozycja}, ${OPCJE_EKSPOZYCJI.find((q) => q.wartosc === w.srodowisko.ekspozycja)!.opis}`],
      ['Okres użytkowania', `${w.srodowisko.okresUzytkowania ?? 50} lat, klasa konstrukcji S${(w.srodowisko.okresUzytkowania ?? 50) === 100 ? 6 : 4} przed zmianami z tablicy 4.3N`],
    ] satisfies Wiersze : []),
  ];

  const obliczenia: Wiersze = [
    ...(w ? [
      ['Współczynniki', `γ_C = ${zapis(w.parametry.gammaC, 2)}, γ_S = ${zapis(w.parametry.gammaS, 2)}, γ_G = ${zapis(w.parametry.gammaGsup, 2)}, γ_Q = ${zapis(w.parametry.gammaQ, 2)}, kombinacja ${w.parametry.kombinacja === '6.10' ? '(6.10)' : `(6.10a) i (6.10b), ξ = ${zapis(w.parametry.ksi, 2)}`}`],
    ] satisfies Wiersze : []),
    ['Odporność ogniowa', t.ustawienia.odpornosc === undefined ? 'nie wybrano klasy, więc pożaru nie sprawdzono' : `REI ${t.ustawienia.odpornosc}`],
    ['Użytkowanie', uzytkowanie(o) || 'bez obciążenia zmiennego'],
    ['Siły między pozycjami', `${droga === 'pasmo' ? 'z pasma, po połowie przęsła z każdej strony' : 'reakcje belek ciągłych'}, ${skladanie === 'uklad' ? 'z jednego układu obciążeń' : 'na każdym styku największa reakcja'}`],
    ['Zaokrąglenia', 'dopiero w zapisie, więc iloczyn liczb z kartki może się różnić na ostatnim miejscu'],
  ];
  return (
    <Kawalki>
      <RzutStropu o={o} szerokosc={szerokosc} />
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Poz.</th><th scope="col" className={notka.doLewej}>Element</th><th scope="col">Sztuk</th><th scope="col">Wymiary</th><th scope="col">Wykorzystanie</th><th scope="col" className={notka.doLewej}>Decyduje</th></tr></thead>
        <tbody>
          {pozycje.map((p) => (
            <tr key={p.nr} data-status={p.zle ? 'przekroczone' : undefined}>
              <td>{p.nr}</td><th scope="row" className={notka.doLewej}>{p.nazwa}</th><td>{ileSztuk(p.element)}</td><td>{wymiaryElementu(p.element)}</td><td><b>{wykorzystaniePozycji(p)}</b></td><td className={notka.doLewej}>{decydujacy(p.sprawdzenia)?.nazwa ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Spis nazwa="Materiały" wiersze={materialy} />
      <Spis nazwa="Obliczenia" wiersze={obliczenia} />
    </Kawalki>
  );
}

const indeksy = (tekst: string) => tekst.split(/_(\w+)/).map((q, i) => (i % 2 === 1 ? <sub key={i}>{q}</sub> : q));
